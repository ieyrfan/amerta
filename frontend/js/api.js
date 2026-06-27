// Centralized API integration layer for AMERTA

const API = {
    // Utility to handle fetch calls and errors
    async _fetch(endpoint, options = {}) {
        const idToken = sessionStorage.getItem('amerta_id_token');
        
        const headers = {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        };
        
        if (idToken) {
            headers['Authorization'] = idToken;
        }

        try {
            const response = await fetch(`${CONFIG.API_BASE_URL}${endpoint}`, {
                ...options,
                headers
            });

            if (response.status === 401 || response.status === 403) {
                console.error("Authentication failed. Redirecting to login...");
                sessionStorage.removeItem('amerta_id_token');
                sessionStorage.removeItem('amerta_operator_id');
                window.location.href = 'login.html';
                return null;
            }

            if (!response.ok) {
                throw new Error(`API Error: ${response.status} ${response.statusText}`);
            }
            return await response.json();
        } catch (error) {
            console.error(`Error fetching ${endpoint}:`, error);
            throw error;
        }
    },

    // Fetch the high-level status of all pipelines
    async fetchStatus() {
        try {
            return await this._fetch('/status');
        } catch (error) {
            console.error("Failed to fetch pipeline status:", error);
            return null;
        }
    },

    // Fetch the recent alert feed
    async fetchAlerts() {
        try {
            return await this._fetch('/alerts');
        } catch (error) {
            console.error("Failed to fetch alerts:", error);
            return [];
        }
    },
    
    // Fetch historical data for trend charts
    async fetchHistory(pipelineId) {
        try {
            return await this._fetch(`/pipeline/${pipelineId}/history`);
        } catch (error) {
            console.error(`Failed to fetch history for ${pipelineId}:`, error);
            return [];
        }
    },

    // Send a control command (ESD or Valve)
    async sendControl(pipelineId, action, value = null) {
        try {
            const operatorId = sessionStorage.getItem('amerta_operator_id') || 'Unknown';
            const payload = {
                pipeline_id: pipelineId,
                operator_id: operatorId,
                action: action,
                value: value
            };
            
            return await this._fetch('/control', {
                method: 'POST',
                body: JSON.stringify(payload)
            });
        } catch (error) {
            console.error("Failed to send control command:", error);
            throw error;
        }
    },
    
    // Fetch recent audit logs
    async fetchAuditLog() {
        try {
            return await this._fetch('/audit');
        } catch (error) {
            console.error("Failed to fetch audit logs:", error);
            return [];
        }
    },

    // Acknowledge an alert
    async acknowledgeAlert(alertId) {
        console.log(`Alert ${alertId} acknowledged.`);
        return { success: true };
    }
};
