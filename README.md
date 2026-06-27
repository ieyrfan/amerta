# AMERTA Pipeline Command Center

<div align="center">

![AMERTA Banner](https://img.shields.io/badge/AMERTA-Pipeline%20Command%20Center-0052cc?style=for-the-badge&logo=amazonaws&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-Serverless-FF9900?style=for-the-badge&logo=amazonaws&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?style=for-the-badge&logo=python&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

**Real-time SCADA-grade pipeline monitoring & control system built on AWS serverless infrastructure.**

</div>

---

## Overview

AMERTA Pipeline Command Center is an enterprise-grade **Supervisory Control & Data Acquisition (SCADA)** web application designed for monitoring and managing oil & gas pipeline networks across Malaysia. It provides real-time telemetry ingestion, anomaly detection, predictive diagnostics, and operator-driven emergency controls — all hosted on a fully serverless AWS stack.

The system monitors **16 pipeline nodes** across key O&G locations in Malaysia:
- **Peninsular Malaysia**: Kerteh, Pengerang, Melaka, Port Dickson, Kemaman
- **Sabah**: Kimanis, Labuan
- **Sarawak**: Bintulu, Miri, Santubong

---

## Architecture

```
                         ┌─────────────────────────────────────────┐
                         │          AWS CLOUD (us-east-1)           │
                         │                                         │
  ┌───────────┐          │  ┌──────────────┐   ┌───────────────┐  │
  │ Simulator │──POST──► │  │  IngestAPI   │──►│ TelemetryIngest│ │
  │ (Python)  │  x-api-key│  │ (API Gateway)│   │   (Lambda)    │  │
  └───────────┘          │  └──────────────┘   └───────┬───────┘  │
                         │                             │           │
  ┌───────────┐          │  ┌──────────────┐   ┌───────▼───────┐  │
  │  Browser  │◄──GET───►│  │ DashboardAPI │   │   DynamoDB    │  │
  │(Operator) │  Cognito │  │ (API Gateway)│   │   Tables (5)  │  │
  └───────────┘   Token  │  └──────┬───────┘   └───────┬───────┘  │
                         │         │           ┌────────▼──────┐   │
                         │  ┌──────▼───────┐  │AnomalyDetector│   │
                         │  │DashboardAPI  │  │  (Lambda/1min) │   │
                         │  │   (Lambda)   │  └───────┬───────┘   │
                         │  └──────────────┘          │           │
                         │                    ┌────────▼──────┐   │
                         │  ┌──────────────┐  │  SNS Alerts   │   │
                         │  │  ControlAPI  │  │   (Topic)     │   │
                         │  │   (Lambda)   │  └───────────────┘   │
                         │  └──────────────┘                       │
                         │                                         │
                         │  ┌──────────────┐  ┌───────────────┐   │
                         │  │  Cognito     │  │  S3 Bucket    │   │
                         │  │  User Pool   │  │  (Frontend)   │   │
                         │  └──────────────┘  └───────────────┘   │
                         └─────────────────────────────────────────┘
```

### AWS Services Used

| Service | Purpose |
|---|---|
| **API Gateway** | Two separate APIs: `IngestAPI` (API key auth) and `DashboardAPI` (Cognito JWT auth) |
| **Lambda (Python 3.11)** | 4 functions: Telemetry Ingest, Dashboard API, Anomaly Detector, Control API |
| **DynamoDB** | 5 tables: sensor data, pipeline status, alert history, control state, audit trail |
| **Cognito User Pool** | Operator authentication with JWT ID tokens |
| **SNS** | Alert notifications topic |
| **SSM Parameter Store** | Configurable operational thresholds (pressure, temp, flow, vibration) |
| **S3** | Static website hosting for the frontend dashboard |
| **CloudFormation (SAM)** | Full infrastructure-as-code deployment |

---

## Features

### Dashboard
- **Real-time Network Overview** — Live status cards for all 16 pipelines with pressure, temperature, flow rate, and vibration readings
- **SCADA HMI Panel** — P&ID (Piping & Instrumentation Diagram) style schematic with live sensor callouts
- **Historical Telemetry Charts** — 1-hour trend graphs with UCL/LCL threshold lines (powered by Chart.js)
- **Active Incident Feed** — Real-time alert stream with severity badges (CRITICAL/WARNING) and operator ACK
- **Predictive AI Diagnostics** — Mass-balance Continuous Pipeline Monitoring (CPM) leak detection + vibration/pressure trend forecasting
- **System Audit Trail** — Full operator action log in a terminal-style interface
- **PDF Shift Report Export** — One-click professional PDF report generation (jsPDF + AutoTable)
- **MYT Clock** — All timestamps displayed in Malaysian Standard Time (UTC+8)

### Security (Enterprise-grade)
- **Authentication**: AWS Cognito User Pool with JWT-based ID token flow
- **Dual API Architecture**: Simulator uses `x-api-key` (IngestAPI); Dashboard uses Cognito JWT (DashboardAPI)
- **Input Validation**: Server-side regex validation on all telemetry fields (pipeline_id, station_id, operator_id formats, timestamp replay protection within 60s)
- **Input Sanitisation**: HTML tag stripping and unicode control character removal on all string fields
- **Idempotency**: Duplicate telemetry data points are rejected via DynamoDB conditional expressions
- **Decimal precision**: All float values handled as `Decimal` types to prevent DynamoDB precision issues

### SCADA Controls
- **Emergency Shutdown (ESD)** — Two-step ARM → CONFIRM flow with 5-second confirmation window
- **Manual Valve Throttle** — Real-time slider control (0–100%) with live HMI feedback
- **Control State Persistence** — Commands written to DynamoDB; simulator polls and reacts in real-time
- **Full Audit Trail** — Every ESD and valve command is logged with operator ID, timestamp, and target pipeline

### Anomaly Detection (Runs every 1 minute via EventBridge)
- Pressure breach (high/low) against SSM-configurable thresholds
- Temperature exceedance
- Flow rate drop-off
- Vibration index spike
- Auto-creates alerts in DynamoDB and publishes to SNS

---

## Project Structure

```
amerta-pipeline/
├── backend/                        # Lambda function source code
│   ├── telemetry_ingest.py         # Validates & ingests SCADA telemetry → DynamoDB
│   ├── dashboard_api.py            # REST API: /status, /alerts, /pipeline/{id}/history
│   ├── control_api.py              # REST API: GET/POST /control, GET /audit
│   └── anomaly_detector.py         # EventBridge-triggered anomaly scanning & alerting
│
├── frontend/                       # Static web dashboard (hosted on S3)
│   ├── index.html                  # Main SCADA dashboard
│   ├── login.html                  # Operator login page (Cognito auth)
│   ├── css/
│   │   └── command.css             # Full dashboard stylesheet
│   └── js/
│       ├── config.js               # API endpoints, thresholds, refresh intervals
│       ├── api.js                  # Centralised API fetch layer (auth headers, error handling)
│       ├── app.js                  # Main application controller
│       ├── status-grid.js          # Pipeline status card renderer
│       ├── alert-feed.js           # Active incident feed renderer
│       ├── trend-chart.js          # Chart.js historical telemetry graph
│       ├── login.js                # Cognito SRP authentication flow
│       └── map.js                  # (Optional) Geographic map integration
│
├── template.yaml                   # AWS SAM infrastructure-as-code template
├── simulator.py                    # SCADA data simulator (pushes live telemetry)
├── seed_history.py                 # One-time historical data seeder for DynamoDB
├── .gitignore
└── README.md
```

---

## Prerequisites

- **AWS Account** with admin access (or a LabRole with DynamoDB, Lambda, API Gateway, Cognito, SNS, SSM, S3, CloudFormation permissions)
- **AWS CLI** configured (`aws configure`)
- **AWS SAM CLI** installed (`pip install aws-sam-cli`)
- **Python 3.11+** (for simulator and seed scripts)
- **Node.js** (optional, for local frontend dev)

---

## Deployment Guide

### 1. Clone the Repository

```bash
git clone https://github.com/<your-username>/amerta-pipeline.git
cd amerta-pipeline
```

### 2. Deploy the AWS Infrastructure

```bash
# Package the SAM template (uploads Lambda code to S3)
aws cloudformation package \
  --template-file template.yaml \
  --s3-bucket <your-s3-deployment-bucket> \
  --output-template-file packaged.yaml

# Deploy the full stack
aws cloudformation deploy \
  --template-file packaged.yaml \
  --stack-name amerta-pipeline \
  --capabilities CAPABILITY_IAM
```

> After deployment, retrieve the outputs:
> ```bash
> aws cloudformation describe-stacks --stack-name amerta-pipeline --query "Stacks[0].Outputs"
> ```

Note the following values from the outputs:
- `DashboardURL` — Your S3 website URL
- `IngestApiUrl` — Simulator endpoint
- `DashboardApiUrl` — Frontend API base URL
- `UserPoolId` — For creating operator accounts
- `UserPoolClientId` — For the login frontend

### 3. Configure the Frontend

Edit `frontend/js/config.js` with your stack outputs:

```javascript
const CONFIG = {
    API_BASE_URL: 'https://<your-dashboard-api-id>.execute-api.us-east-1.amazonaws.com/prod',
    COGNITO_CLIENT_ID: '<your-user-pool-client-id>',
    COGNITO_REGION: 'us-east-1',
    REFRESH_INTERVAL_MS: 12000,
    // ...
};
```

### 4. Upload the Frontend to S3

```bash
aws s3 sync frontend/ s3://<your-dashboard-bucket-name>
```

### 5. Create an Operator Account in Cognito

```bash
aws cognito-idp sign-up \
  --client-id <UserPoolClientId> \
  --username operator@yourcompany.com \
  --password "YourP@ssw0rd!" \
  --user-attributes Name=email,Value=operator@yourcompany.com

# Confirm the account (admin confirm, no email verification needed)
aws cognito-idp admin-confirm-sign-up \
  --user-pool-id <UserPoolId> \
  --username operator@yourcompany.com
```

### 6. Configure the Simulator

Edit `simulator.py` and set your API endpoints and API key:

```python
INGEST_URL = "https://<your-ingest-api-id>.execute-api.us-east-1.amazonaws.com/prod/telemetry"
# x-api-key is already hardcoded in template.yaml as 'TelemetryApiKey'
```

Then run the simulator:

```bash
python simulator.py
```

### 7. (Optional) Seed Historical Data

To pre-populate 1 hour of historical telemetry for the trend charts:

```bash
python seed_history.py
```

---

## Telemetry Payload Format

The simulator sends the following JSON to the IngestAPI every 5 seconds per pipeline:

```json
{
  "pipeline_id": "PIPE-KERTEH-01",
  "station_id": "STN-KERTEH-01",
  "operator_id": "SYS-SIM",
  "timestamp_epoch": 1751054000,
  "readings": {
    "pressure_bar": 98.5,
    "temperature_celsius": 42.3,
    "flow_rate_lpm": 780.2,
    "vibration_index": 18
  }
}
```

### Validation Rules
| Field | Format | Range |
|---|---|---|
| `pipeline_id` | `PIPE-[A-Z]{2,15}-[0-9]{2,4}` | — |
| `station_id` | `STN-[A-Z]{2,15}-[0-9]{2,4}` | — |
| `operator_id` | `[A-Z0-9_-]{3,20}` | — |
| `timestamp_epoch` | Unix epoch (int) | Within ±60s of server time (replay protection) |
| `pressure_bar` | float | 0.0 – 500.0 |
| `temperature_celsius` | float | -50.0 – 200.0 |
| `flow_rate_lpm` | float | 0.0 – 50000.0 |
| `vibration_index` | int | 0 – 100 |

---

## Operational Thresholds

Configurable via AWS SSM Parameter Store (no redeployment needed):

| Parameter | Path | Default |
|---|---|---|
| Max Pressure | `/amerta/pipelines/thresholds/pressure_bar_max` | 95.0 bar |
| Min Pressure | `/amerta/pipelines/thresholds/pressure_bar_min` | 15.0 bar |
| Max Temperature | `/amerta/pipelines/thresholds/temperature_c_max` | 78.0 °C |
| Min Flow Rate | `/amerta/pipelines/thresholds/flow_rate_lpm_min` | 180.0 L/m |
| Max Vibration | `/amerta/pipelines/thresholds/vibration_index_max` | 65.0 |

To update a threshold:
```bash
aws ssm put-parameter \
  --name "/amerta/pipelines/thresholds/pressure_bar_max" \
  --value "100.0" \
  --overwrite
```

---

## Monitored Pipelines

| Pipeline ID | Location | Region |
|---|---|---|
| PIPE-KERTEH-01 / 02 | Kerteh, Terengganu | Peninsular |
| PIPE-PENGERANG-01 / 02 | Pengerang, Johor | Peninsular |
| PIPE-MELAKA-01 | Melaka | Peninsular |
| PIPE-PORTDICKSON-01 | Port Dickson, N. Sembilan | Peninsular |
| PIPE-KEMAMAN-01 | Kemaman, Terengganu | Peninsular |
| PIPE-BINTULU-01 / 02 | Bintulu, Sarawak | Sarawak |
| PIPE-MIRI-01 / 02 | Miri, Sarawak | Sarawak |
| PIPE-SANTUBONG-01 / 02 / 03 | Santubong, Sarawak | Sarawak |
| PIPE-LABUAN-01 | Labuan | Sabah |
| PIPE-KIMANIS-01 | Kimanis, Sabah | Sabah |

---

## Security Notes

> ⚠️ **Before deploying to production, ensure you:**
> - Rotate the hardcoded `x-api-key` in `template.yaml` and use AWS Secrets Manager
> - Restrict the S3 bucket CORS policy to your domain only
> - Enable Cognito MFA for operator accounts
> - Set up WAF rules on the API Gateway
> - Enable CloudTrail for full audit logging
> - Use VPC endpoints for DynamoDB access from Lambda

---

## License

This project is for demonstration and educational purposes.

---

<div align="center">
Built with ☁️ on AWS Serverless | AMERTA Pipeline Operations
</div>
