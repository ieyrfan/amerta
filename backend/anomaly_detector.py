import json
import os
import time
import uuid
import boto3
from decimal import Decimal

dynamodb = boto3.resource('dynamodb')
ssm = boto3.client('ssm')
sns = boto3.client('sns')

pipeline_status_table = dynamodb.Table(os.environ.get('PIPELINE_STATUS_TABLE', 'amerta_pipeline_status'))
alert_history_table = dynamodb.Table(os.environ.get('ALERT_HISTORY_TABLE', 'amerta_alert_history'))

def get_thresholds():
    try:
        response = ssm.get_parameters_by_path(
            Path='/amerta/pipelines/thresholds/',
            WithDecryption=True
        )
        thresholds = {}
        for param in response['Parameters']:
            key = param['Name'].split('/')[-1]
            thresholds[key] = float(param['Value'])
        return thresholds
    except Exception as e:
        print(f"Failed to fetch thresholds: {e}")
        # Fallback defaults to keep system running if SSM fails
        return {
            'pressure_bar_max': 95.0,
            'pressure_bar_min': 15.0,
            'temperature_c_max': 78.0,
            'flow_rate_lpm_min': 180.0,
            'vibration_index_max': 65.0
        }

def get_config(key, default):
    try:
        response = ssm.get_parameter(Name=f'/amerta/config/{key}', WithDecryption=True)
        return response['Parameter']['Value']
    except Exception:
        return default

def publish_alert(topic_arn, subject, message):
    try:
        sns.publish(
            TopicArn=topic_arn,
            Subject=subject,
            Message=message
        )
    except Exception as e:
        print(f"Failed to publish SNS alert: {e}")

def lambda_handler(event, context):
    thresholds = get_thresholds()
    sns_topic_arn = get_config('sns_topic_arn', os.environ.get('SNS_TOPIC_ARN'))
    
    # 1. Scan pipeline status
    response = pipeline_status_table.scan()
    pipelines = response.get('Items', [])
    
    now = int(time.time())
    
    for pipe in pipelines:
        pid = pipe['pipeline_id']
        alerts_to_fire = []
        
        # Check conditions
        p = float(pipe.get('last_pressure', 0))
        t = float(pipe.get('last_temperature', 0))
        f = float(pipe.get('last_flow_rate', 0))
        v = float(pipe.get('last_vibration', 0))
        
        if p > thresholds['pressure_bar_max']:
            alerts_to_fire.append({'type': 'HIGH_PRESSURE', 'reading': p, 'thresh': f"{thresholds['pressure_bar_max']} max", 'sev': 'CRITICAL'})
        elif p < thresholds['pressure_bar_min']:
            alerts_to_fire.append({'type': 'LOW_PRESSURE', 'reading': p, 'thresh': f"{thresholds['pressure_bar_min']} min", 'sev': 'WARNING'})
            
        if t > thresholds['temperature_c_max']:
            alerts_to_fire.append({'type': 'OVER_TEMP', 'reading': t, 'thresh': f"{thresholds['temperature_c_max']} max", 'sev': 'CRITICAL'})
            
        if f < thresholds['flow_rate_lpm_min']:
            alerts_to_fire.append({'type': 'LOW_FLOW', 'reading': f, 'thresh': f"{thresholds['flow_rate_lpm_min']} min", 'sev': 'WARNING'})
            
        if v > thresholds['vibration_index_max']:
            alerts_to_fire.append({'type': 'HIGH_VIBRATION', 'reading': v, 'thresh': f"{thresholds['vibration_index_max']} max", 'sev': 'WARNING'})
            
        if not alerts_to_fire:
            # If no alerts, check if we need to auto-recover
            if pipe.get('current_status') != 'OPERATIONAL':
                pipeline_status_table.update_item(
                    Key={'pipeline_id': pid},
                    UpdateExpression="SET current_status=:op, active_alerts_count=:zero",
                    ExpressionAttributeValues={':op': 'OPERATIONAL', ':zero': 0}
                )
            continue
            
        # Determine overall severity (matrix)
        has_critical = any(a['sev'] == 'CRITICAL' for a in alerts_to_fire)
        overall_severity = 'CRITICAL' if has_critical or len(alerts_to_fire) >= 2 else 'WARNING'
        notification_channel = 'Email + SMS' if overall_severity == 'CRITICAL' else 'Email only'
        
        # We only want to fire alerts if the state changed, but for simplicity in this lab we'll just log it.
        # In a real system, we'd check if an alert for this condition is already active to prevent spam.
        
        for alert in alerts_to_fire:
            alert_id = str(uuid.uuid4())
            msg = f"{overall_severity} - {alert['type'].replace('_', ' ')} ({alert['reading']})"
            
            # Write to history
            alert_history_table.put_item(Item={
                'alert_id': alert_id,
                'timestamp_epoch': now,
                'pipeline_id': pid,
                'severity': overall_severity,
                'alert_type': alert['type'],
                'threshold_breached': alert['thresh'],
                'actual_reading': str(alert['reading']),
                'alert_message': msg,
                'notification_channel': notification_channel,
                'acknowledged': False
            })
            
            # Send SNS
            if sns_topic_arn:
                publish_alert(sns_topic_arn, f"Amerta Alert: {pid}", f"Pipeline: {pid}\nTime: {now}\nAlert: {msg}\nThreshold: {alert['thresh']}")
                
        # Update pipeline status
        pipeline_status_table.update_item(
            Key={'pipeline_id': pid},
            UpdateExpression="SET current_status=:sev, active_alerts_count=:cnt",
            ExpressionAttributeValues={':sev': overall_severity, ':cnt': pipe.get('active_alerts_count', 0) + len(alerts_to_fire)}
        )

    return {
        'statusCode': 200,
        'body': json.dumps('Anomaly detection complete')
    }
