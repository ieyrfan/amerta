import json
import os
import decimal
import boto3
from boto3.dynamodb.conditions import Key

dynamodb = boto3.resource('dynamodb')
pipeline_status_table = dynamodb.Table(os.environ.get('PIPELINE_STATUS_TABLE', 'amerta_pipeline_status'))
alert_history_table = dynamodb.Table(os.environ.get('ALERT_HISTORY_TABLE', 'amerta_alert_history'))
sensor_data_table = dynamodb.Table(os.environ.get('SENSOR_DATA_TABLE', 'amerta_sensor_data'))

# Helper class to convert a DynamoDB item to JSON.
class DecimalEncoder(json.JSONEncoder):
    def default(self, o):
        if isinstance(o, decimal.Decimal):
            if o % 1 > 0:
                return float(o)
            else:
                return int(o)
        return super(DecimalEncoder, self).default(o)

def create_response(status_code, body):
    return {
        'statusCode': status_code,
        'headers': {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key'
        },
        'body': json.dumps(body, cls=DecimalEncoder)
    }

def get_status():
    try:
        response = pipeline_status_table.scan()
        pipelines = response.get('Items', [])
        
        # Build a list that includes last readings in a shape the frontend expects
        pipeline_list = []
        for p in pipelines:
            entry = {
                'pipeline_id': p.get('pipeline_id', ''),
                'current_status': p.get('current_status', 'OPERATIONAL'),
                'last_pressure': p.get('last_pressure', 0),
                'last_temperature': p.get('last_temperature', 0),
                'last_flow_rate': p.get('last_flow_rate', 0),
                'last_vibration': p.get('last_vibration', 0),
                'last_update_epoch': p.get('last_update_epoch', 0),
                'station_id': p.get('station_id', ''),
                'active_alerts_count': p.get('active_alerts_count', 0),
                'latest_reading': {
                    'pressure_bar': p.get('last_pressure', 0),
                    'temperature_celsius': p.get('last_temperature', 0),
                    'flow_rate_lpm': p.get('last_flow_rate', 0),
                    'vibration_index': p.get('last_vibration', 0),
                }
            }
            pipeline_list.append(entry)
        
        return create_response(200, {
            'pipelines': pipeline_list
        })
    except Exception as e:
        print(f"Error fetching status: {e}")
        return create_response(500, {'error': 'Internal Server Error'})

def get_alerts(event):
    try:
        response = alert_history_table.scan()
        alerts = response.get('Items', [])
        
        # Sort descending by timestamp
        alerts.sort(key=lambda x: x.get('timestamp_epoch', 0), reverse=True)
        
        # Apply filters if present in query string
        qps = event.get('queryStringParameters') or {}
        if 'severity' in qps:
            sev = qps['severity'].upper()
            alerts = [a for a in alerts if a.get('severity') == sev]
            
        # Limit
        alerts = alerts[:100]
        
        return create_response(200, alerts)
    except Exception as e:
        print(f"Error fetching alerts: {e}")
        return create_response(500, {'error': 'Internal Server Error'})

def get_history(event, pipeline_id):
    try:
        if not pipeline_id:
             return create_response(400, {'error': 'Missing pipeline_id'})
             
        import time
        now = int(time.time())
        one_hour_ago = now - 3600
        
        response = sensor_data_table.query(
            KeyConditionExpression=Key('pipeline_id').eq(pipeline_id) & Key('timestamp').gte(one_hour_ago)
        )
        
        return create_response(200, response.get('Items', []))
        
    except Exception as e:
        print(f"Error fetching history: {e}")
        return create_response(500, {'error': 'Internal Server Error'})

def lambda_handler(event, context):
    path = event.get('path', '')
    method = event.get('httpMethod', 'GET')
    
    # Handle OPTIONS preflight
    if method == 'OPTIONS':
        return create_response(200, {})
    
    if path.endswith('/status'):
        return get_status()
    elif path.endswith('/alerts'):
        return get_alerts(event)
    elif '/pipeline/' in path and path.endswith('/history'):
        # Extract pipeline ID from path: /prod/dashboard/pipeline/{id}/history
        parts = path.split('/')
        try:
            idx = parts.index('pipeline')
            pipeline_id = parts[idx + 1]
            return get_history(event, pipeline_id)
        except (ValueError, IndexError):
            return create_response(400, {'error': 'Invalid path format'})
            
    return create_response(404, {'error': 'Not Found'})
