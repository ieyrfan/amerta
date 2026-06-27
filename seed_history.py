import boto3
import time
import random
import sys
from decimal import Decimal

print("Initializing DynamoDB...")
dynamodb = boto3.resource('dynamodb', region_name='us-east-1')
table = dynamodb.Table('amerta_sensor_data')

PIPELINES = [
    'PIPE-KERTEH-01', 'PIPE-KERTEH-02', 
    'PIPE-PENGERANG-01', 'PIPE-PENGERANG-02', 
    'PIPE-BINTULU-01', 'PIPE-BINTULU-02', 
    'PIPE-MIRI-01', 'PIPE-MIRI-02',
    'PIPE-LABUAN-01', 
    'PIPE-KIMANIS-01', 
    'PIPE-MELAKA-01', 
    'PIPE-PORTDICKSON-01', 
    'PIPE-KEMAMAN-01', 
    'PIPE-SANTUBONG-01', 'PIPE-SANTUBONG-02', 'PIPE-SANTUBONG-03'
]

now = int(time.time())
one_hour_ago = now - 3600
interval = 5  # 5 seconds per data point

print("Generating fake historical data for the last 1 hour...")

try:
    with table.batch_writer() as batch:
        for pid in PIPELINES:
            print(f"Seeding {pid}...")
            
            # initial state
            pressure = 100.0
            temp = 25.0
            flow = 500.0
            vib = 10.0
            
            for t in range(one_hour_ago, now, interval):
                # random walk
                pressure += random.uniform(-1, 1)
                temp += random.uniform(-0.5, 0.5)
                flow += random.uniform(-10, 10)
                vib += random.uniform(-0.5, 0.5)
                
                vib = max(0, vib)
                flow = max(0, flow)
                
                item = {
                    'pipeline_id': pid,
                    'timestamp': t,
                    'pressure_bar': Decimal(str(round(pressure, 2))),
                    'temperature_celsius': Decimal(str(round(temp, 2))),
                    'flow_rate_lpm': Decimal(str(round(flow, 2))),
                    'vibration_index': Decimal(str(round(vib, 2)))
                }
                batch.put_item(Item=item)
                
    print("Done! All fake data has been inserted.")
except Exception as e:
    print(f"Error seeding data: {e}")
