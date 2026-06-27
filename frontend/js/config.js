const CONFIG = {
    // API Gateway endpoints
    API_BASE_URL: 'https://85pbd466c1.execute-api.us-east-1.amazonaws.com/prod',
    COGNITO_CLIENT_ID: '4kfuuv4jgr17qbhsatn3sn85st',
    COGNITO_REGION: 'us-east-1',
    
    // Refresh interval for dashboard data (milliseconds)
    REFRESH_INTERVAL_MS: 12000,
    
    // Alarm threshold for charts
    UCL_MULTIPLIER: 1.15,
    LCL_MULTIPLIER: 0.85,

    // Threshold limits used by status-grid and trend-chart
    THRESHOLDS: {
        pressure_bar: { min: 15.0, max: 95.0 },
        temperature_celsius: { max: 78.0 },
        flow_rate_lpm: { min: 180.0 },
        vibration_index: { max: 65.0 }
    },

    // CSS class map used by status-grid cards
    SEVERITY_CLASSES: {
        OPERATIONAL: 'status-operational',
        WARNING: 'status-warning',
        CRITICAL: 'status-critical',
        MAINTENANCE: 'status-maintenance'
    }
};
