import json
import os
import re
import time
import uuid
import boto3
from decimal import Decimal

# Initialize DynamoDB resource
dynamodb = boto3.resource('dynamodb')
sensor_data_table = dynamodb.Table(os.environ.get('SENSOR_DATA_TABLE', 'amerta_sensor_data'))
pipeline_status_table = dynamodb.Table(os.environ.get('PIPELINE_STATUS_TABLE', 'amerta_pipeline_status'))

def sanitize_string(s):
    if not isinstance(s, str): return ""
    # Strip basic HTML tags
    s = re.sub(r'<[^>]*>', '', s)
    # Remove unicode control characters
    s = re.sub(r'[\x00-\x1F\x7F-\x9F]', '', s)
    return s.strip()

def validate_input(payload):
    errors = []
    
    pipeline_id = payload.get('pipeline_id')
    if not isinstance(pipeline_id, str) or not re.match(r'^PIPE-[A-Z]{2,15}-[0-9]{2,4}$', pipeline_id):
        errors.append("Invalid pipeline_id format.")
        
    station_id = payload.get('station_id')
    if not isinstance(station_id, str) or not re.match(r'^STN-[A-Z]{2,15}-[0-9]{2,4}$', station_id):
        errors.append("Invalid station_id format.")
        
    operator_id = payload.get('operator_id')
    if not isinstance(operator_id, str) or not re.match(r'^[A-Z0-9_-]{3,20}$', operator_id):
        errors.append("Invalid operator_id format.")
        
    timestamp = payload.get('timestamp_epoch')
    now = int(time.time())
    if not isinstance(timestamp, int) or abs(now - timestamp) > 60:
        errors.append("Timestamp must be within 60 seconds of current time (replay protection).")
        
    readings = payload.get('readings', {})
    
    pressure = readings.get('pressure_bar')
    if not isinstance(pressure, (int, float)) or not (0.0 <= pressure <= 500.0):
        errors.append("Invalid pressure_bar.")
        
    temp = readings.get('temperature_celsius')
    if not isinstance(temp, (int, float)) or not (-50.0 <= temp <= 200.0):
        errors.append("Invalid temperature_celsius.")
        
    flow = readings.get('flow_rate_lpm')
    if not isinstance(flow, (int, float)) or not (0.0 <= flow <= 50000.0):
        errors.append("Invalid flow_rate_lpm.")
        
    vib = readings.get('vibration_index')
    if not isinstance(vib, int) or not (0 <= vib <= 100):
        errors.append("Invalid vibration_index.")
        
    return errors

def lambda_handler(event, context):
    try:
        if 'body' not in event:
            return {'statusCode': 400, 'body': 'Missing request body'}
            
        payload = json.loads(event['body'])
        
        errors = validate_input(payload)
        if errors:
            print(f"Validation failed: {json.dumps(errors)}")
            return {
                'statusCode': 422,
                'body': json.dumps({'error': 'Validation failed', 'details': errors})
            }
            
        pipeline_id = sanitize_string(payload['pipeline_id']).upper()
        station_id = sanitize_string(payload['station_id']).upper()
        operator_id = sanitize_string(payload['operator_id'])
        timestamp = int(payload['timestamp_epoch'])
        readings = payload['readings']
        
        # Idempotency key
        idempotency_key = str(uuid.uuid5(uuid.NAMESPACE_OID, f"{pipeline_id}-{timestamp}"))
        
        # 1. Write to Sensor Data Table
        item = {
            'pipeline_id': pipeline_id,
            'timestamp': timestamp,
            'pressure_bar': Decimal(str(readings['pressure_bar'])),
            'temperature_celsius': Decimal(str(readings['temperature_celsius'])),
            'flow_rate_lpm': Decimal(str(readings['flow_rate_lpm'])),
            'vibration_index': Decimal(str(readings['vibration_index'])),
            'station_id': station_id,
            'operator_id': operator_id,
            'data_source': 'SCADA_GATEWAY',
            'ingest_idempotency_key': idempotency_key
        }
        
        # ConditionExpression prevents overwriting if exact same data already sent (idempotency by timestamp)
        try:
            sensor_data_table.put_item(
                Item=item,
                ConditionExpression="attribute_not_exists(pipeline_id) AND attribute_not_exists(#ts)",
                ExpressionAttributeNames={"#ts": "timestamp"}
            )
        except dynamodb.meta.client.exceptions.ConditionalCheckFailedException:
            # Duplicate data point, ignore
            print(f"Duplicate data point for {pipeline_id} at {timestamp}")
            pass

        # 2. Update Pipeline Status Table
        pipeline_status_table.update_item(
            Key={'pipeline_id': pipeline_id},
            UpdateExpression="SET last_pressure=:p, last_temperature=:t, last_flow_rate=:f, last_vibration=:v, last_update_epoch=:ts, station_id=:s, #stat=if_not_exists(#stat, :op), active_alerts_count=if_not_exists(active_alerts_count, :zero)",
            ExpressionAttributeValues={
                ':p': Decimal(str(readings['pressure_bar'])),
                ':t': Decimal(str(readings['temperature_celsius'])),
                ':f': Decimal(str(readings['flow_rate_lpm'])),
                ':v': Decimal(str(readings['vibration_index'])),
                ':ts': timestamp,
                ':s': station_id,
                ':op': 'OPERATIONAL',
                ':zero': 0
            },
            ExpressionAttributeNames={
                '#stat': 'current_status'
            }
        )
        
        return {
            'statusCode': 201,
            'headers': {'Content-Type': 'application/json'},
            'body': json.dumps({
                'status': 'accepted',
                'pipeline_id': pipeline_id,
                'dynamodb_write_success': True
            })
        }
        
    except json.JSONDecodeError:
        return {'statusCode': 400, 'body': 'Invalid JSON'}
    except Exception as e:
        print(f"Error processing telemetry: {str(e)}")
        return {'statusCode': 500, 'body': 'Internal server error'}
