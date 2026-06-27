// Handles rendering of the alert feed

const AlertFeed = {
    render(alertsData, filter = 'ALL') {
        const feed = document.getElementById('alert-feed');
        feed.innerHTML = '';
        
        if (!alertsData || alertsData.length === 0) {
            feed.innerHTML = '<div style="color: var(--text-secondary); text-align: center; padding: 2rem;">No recent alerts</div>';
            return;
        }

        let filteredAlerts = alertsData;
        if (filter === 'CRITICAL') {
            filteredAlerts = alertsData.filter(a => a.severity === 'CRITICAL');
        }

        if (filteredAlerts.length === 0) {
             feed.innerHTML = '<div style="color: var(--text-secondary); text-align: center; padding: 2rem;">No alerts matching filter</div>';
             return;
        }

        filteredAlerts.forEach(alert => {
            const item = document.createElement('div');
            const severityClass = (alert.severity || 'CRITICAL').toLowerCase();
            const icon = alert.severity === 'CRITICAL' ? '🔴' : alert.severity === 'WARNING' ? '🟡' : 'ℹ️';
            
            // alert object may have alert.timestamp or alert.timestamp_epoch depending on data mapping in api.js
            const timestamp = alert.timestamp || alert.timestamp_epoch || Math.floor(Date.now() / 1000);
            
            const time = new Date(timestamp * 1000).toLocaleTimeString('en-MY', {
                timeZone: 'Asia/Kuala_Lumpur', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit'
            });

            item.className = `alert-item ${severityClass}`;
            
            // Flex container for header
            const headerDiv = document.createElement('div');
            headerDiv.style.display = 'flex';
            headerDiv.style.justifyContent = 'space-between';
            headerDiv.style.alignItems = 'flex-start';
            
            // Left side of header
            const titleEl = document.createElement('div');
            titleEl.className = 'alert-title';
            titleEl.textContent = `${icon} ${time} ${alert.pipeline_id || 'UNKNOWN-PIPELINE'}`;
            
            // Right side of header (ACK button)
            const ackBtn = document.createElement('button');
            ackBtn.className = 'btn';
            ackBtn.style.fontSize = '0.7rem';
            ackBtn.style.padding = '2px 6px';
            ackBtn.textContent = 'ACK';
            ackBtn.onclick = () => {
                API.acknowledgeAlert(alert.id || alert.alert_id);
                // Trigger global refresh to remove it from feed
                if (window.appInstance) {
                    window.appInstance.refreshData();
                }
            };
            
            headerDiv.appendChild(titleEl);
            headerDiv.appendChild(ackBtn);
            
            const msgEl = document.createElement('div');
            msgEl.className = 'alert-desc';
            msgEl.textContent = alert.message || alert.alert_message || 'Anomaly detected';
            
            const threshEl = document.createElement('div');
            threshEl.className = 'alert-desc';
            threshEl.textContent = `Threshold: ${alert.threshold_breached || 'N/A'}`;
            
            const notifEl = document.createElement('div');
            notifEl.className = 'alert-desc';
            notifEl.style.color = 'var(--text-secondary)';
            notifEl.textContent = `Notified: ${alert.notification_channel || 'SNS'}`;

            item.appendChild(headerDiv);
            item.appendChild(msgEl);
            item.appendChild(threshEl);
            item.appendChild(notifEl);
            
            feed.appendChild(item);
        });
    },
    
    filterAlerts(filter) {
        if (window.appInstance && window.appInstance.lastAlertsData) {
            this.render(window.appInstance.lastAlertsData, filter);
        }
    }
};
