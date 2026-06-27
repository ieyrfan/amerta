import json
import os
import time
import uuid
import boto3
from decimal import Decimal

dynamodb = boto3.resource('dynamodb')
control_table = dynamodb.Table(os.environ['CONTROL_STATE_TABLE'])
audit_table = dynamodb.Table(os.environ['AUDIT_TRAIL_TABLE'])
status_table = dynamodb.Table(os.environ['PIPELINE_STATUS_TABLE'])

class DecimalEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, Decimal):
            if obj % 1 == 0:
                return int(obj)
            return float(obj)
        return super(DecimalEncoder, self).default(obj)

def respond(status_code, body):
    return {
        'statusCode': status_code,
        'headers': {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
        },
        'body': json.dumps(body, cls=DecimalEncoder)
    }

def lambda_handler(event, context):
    path = event.get('path', '')
    method = event.get('httpMethod', '')

    try:
        if path == '/control' and method == 'GET':
            # Get control states for simulator
            response = control_table.scan()
            return respond(200, response.get('Items', []))

        elif path == '/control' and method == 'POST':
            # Handle incoming control command (e.g. ESD or Valve override)
            body = json.loads(event.get('body', '{}'))
            pipeline_id = body.get('pipeline_id')
            action = body.get('action')
            operator_id = body.get('operator_id', 'SYSTEM')
            value = body.get('value', None)

            if not pipeline_id or not action:
                return respond(400, {'error': 'Missing pipeline_id or action'})

            timestamp = int(time.time())
            
            # 1. Update Control State
            control_state = {
                'pipeline_id': pipeline_id,
                'action': action,
                'value': value,
                'timestamp': timestamp,
                'operator_id': operator_id
            }
            control_table.put_item(Item=control_state)

            # 2. Write to Audit Trail
            log_id = str(uuid.uuid4())
            audit_log = {
                'log_id': log_id,
                'timestamp': timestamp,
                'pipeline_id': pipeline_id,
                'operator_id': operator_id,
                'action_taken': action,
                'details': f"Operator {operator_id} triggered {action} on {pipeline_id}"
            }
            if value is not None:
                audit_log['details'] += f" with value {value}"
            audit_table.put_item(Item=audit_log)
            
            # 3. If ESD, update PipelineStatusTable immediately to MAINTENANCE
            if action == 'ESD':
                status_table.update_item(
                    Key={'pipeline_id': pipeline_id},
                    UpdateExpression='SET #s = :s',
                    ExpressionAttributeNames={'#s': 'status'},
                    ExpressionAttributeValues={':s': 'MAINTENANCE'}
                )

            return respond(200, {'message': f'Control action {action} applied to {pipeline_id}'})

        elif path == '/audit' and method == 'GET':
            # Get latest audit logs
            response = audit_table.scan()
            items = response.get('Items', [])
            # Sort descending by timestamp
            items.sort(key=lambda x: x.get('timestamp', 0), reverse=True)
            return respond(200, items[:50])

    except Exception as e:
        print(f"Error: {str(e)}")
        return respond(500, {'error': 'Internal server error'})

    return respond(404, {'error': 'Not found'})
