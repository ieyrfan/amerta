import urllib.request
import urllib.parse
import json
import time
import random

# API Endpoints
INGEST_URL = "https://87eag9yz8i.execute-api.us-east-1.amazonaws.com/prod/telemetry"
CONTROL_URL = "https://85pbd466c1.execute-api.us-east-1.amazonaws.com/prod/control"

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

# Initial baseline values
state = {}
for pid in PIPELINES:
    state[pid] = {
        'pressure': 100.0,
        'temp': 25.0,
        'flow': 500.0,
        'vib': 10.0,
        'anomaly_type': None,
        'anomaly_time': 0,
        'valve_throttle': 100
    }

# Track active controls applied by the Dashboard
active_controls = {}

print("Starting AMERTA Pipeline Simulator (GOD-TIER O&G EDITION)...")
print(f"Targeting: {INGEST_URL}")
print("Press Ctrl+C to stop.")

def fetch_controls():
    global active_controls
    try:
        req = urllib.request.Request(CONTROL_URL, headers={'Content-Type': 'application/json'})
        with urllib.request.urlopen(req) as response:
            if response.status == 200:
                controls = json.loads(response.read().decode())
                # Map controls by pipeline_id
                active_controls = {c['pipeline_id']: c for c in controls}
    except Exception as e:
        print(f"[{time.strftime('%H:%M:%S')}] Failed to fetch control state: {e}")

def generate_payload(pipeline_id):
    s = state[pipeline_id]
    control = active_controls.get(pipeline_id)
    
    if control and control.get('action') == 'ESD':
        # Emergency Shutdown Activated! Force flow to 0 and pressure to ambient
        s["flow"] = 0
        s["pressure"] = 14.7 # atmospheric pressure
        s["temp"] = max(25, s["temp"] - 1) # Slowly cool down
        s["vib"] = 0 # No vibration when shut down
        print(f"[{time.strftime('%H:%M:%S')}] [SCADA] {pipeline_id} is in EMERGENCY SHUTDOWN (ESD).")
    
    elif control and control.get('action') == 'VALVE_ADJUST':
        # Manual Valve throttling
        valve_pct = int(control.get('value', 100))
        target_flow = 1200 * (valve_pct / 100.0)
        # Move flow towards target
        s["flow"] += (target_flow - s["flow"]) * 0.1
        # Adjust pressure inversely (closing valve increases upstream pressure)
        s["pressure"] += (100 - valve_pct) * 0.05
        
        # Still apply small random walk for realism
        s["pressure"] += random.uniform(-0.5, 0.5)
        s["temp"] += random.uniform(-0.2, 0.2)
        s["vib"] += random.uniform(-0.2, 0.2)
        
    else:
        # Normal Operational Mode
        # Introduce random walk
        s["pressure"] += random.uniform(-1, 1)
        s["temp"] += random.uniform(-0.5, 0.5)
        s["flow"] += random.uniform(-10, 10)
        s["vib"] += random.uniform(-0.5, 0.5)
        
        # Occasional anomaly injection (5% chance)
        if random.random() < 0.05:
            anomaly_type = random.choice(["pressure", "vib", "temp"])
            if anomaly_type == "pressure":
                s["pressure"] += random.uniform(20, 30) # Spike
                print(f"[*] INJECTED PRESSURE ANOMALY ON {pipeline_id}!")
            elif anomaly_type == "vib":
                s["vib"] += random.uniform(40, 50) # Spike
                print(f"[*] INJECTED VIBRATION ANOMALY ON {pipeline_id}!")
            elif anomaly_type == "temp":
                s["temp"] += random.uniform(30, 40) # Spike
                print(f"[*] INJECTED TEMPERATURE ANOMALY ON {pipeline_id}!")

    # Keep values somewhat bounded unless anomalous
    s["vib"] = max(0, s["vib"])
    s["flow"] = max(0, s["flow"])
    
    return {
        "pipeline_id": pipeline_id,
        "station_id": "STN-" + "-".join(pipeline_id.split("-")[1:]),
        "operator_id": "SYS-SIM",
        "timestamp_epoch": int(time.time()),
        "readings": {
            "pressure_bar": round(s["pressure"], 2),
            "temperature_celsius": round(s["temp"], 2),
            "flow_rate_lpm": round(s["flow"], 2),
            "vibration_index": int(s["vib"])
        }
    }

while True:
    # 1. Fetch remote SCADA controls
    fetch_controls()
    
    # 2. Push Telemetry
    for pid in PIPELINES:
        payload = generate_payload(pid)
        data = json.dumps(payload).encode('utf-8')
        req = urllib.request.Request(INGEST_URL, data=data, headers={'Content-Type': 'application/json', 'x-api-key': 'fQc71L9f4b4OqU2T601c38C757G6i769F8vB5f0R'})
        
        try:
            with urllib.request.urlopen(req) as response:
                if response.status in (200, 201):
                    pass # Success - silencing to avoid spam, anomalies and ESDs are logged above
                else:
                    print(f"[{time.strftime('%H:%M:%S')}] Error sending for {pid}: {response.status}")
        except Exception as e:
            print(f"[{time.strftime('%H:%M:%S')}] Request failed for {pid}: {e}")
            
    # Wait before next tick (simulate real-time but accelerated for demo)
    time.sleep(5)
