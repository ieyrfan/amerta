// Handles rendering of the pipeline status grid

const StatusGrid = {
    render(statusData) {
        const grid = document.getElementById('status-grid');
        grid.innerHTML = ''; // Clear current

        if (!statusData || !statusData.pipelines) return;

        statusData.pipelines.forEach(pipeline => {
            const card = document.createElement('div');
            const statusClass = CONFIG.SEVERITY_CLASSES[pipeline.current_status] || '';
            card.className = `pipeline-card ${statusClass}`;

            const updateTime = new Date(pipeline.last_update_epoch * 1000).toLocaleTimeString('en-US', {
                hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit'
            });

            // Helper to add arrows for threshold breaches
            const getTrend = (val, metric) => {
                if (!val) return '';
                if (CONFIG.THRESHOLDS[metric]) {
                    if (CONFIG.THRESHOLDS[metric].max && val > CONFIG.THRESHOLDS[metric].max) return '<span class="trend-up">▲</span>';
                    if (CONFIG.THRESHOLDS[metric].min && val < CONFIG.THRESHOLDS[metric].min) return '<span class="trend-down">▼</span>';
                }
                return '';
            };

            card.innerHTML = `
                <div class="card-header">
                    <span>${pipeline.pipeline_id}</span>
                </div>
                <div class="card-status">
                    <span style="color: var(${pipeline.current_status === 'OPERATIONAL' ? '--accent-green' : pipeline.current_status === 'CRITICAL' ? '--accent-red' : '--accent-amber'})">
                        ● ${pipeline.current_status}
                    </span>
                </div>
                <div style="border-top: 1px solid var(--border-subtle); margin: 0.25rem 0;"></div>
                
                <div class="metric-row">
                    <span class="metric-label">Pressure</span>
                    <span class="metric-value">${pipeline.last_pressure.toFixed(1)} bar ${getTrend(pipeline.last_pressure, 'pressure_bar')}</span>
                </div>
                <div class="metric-row">
                    <span class="metric-label">Temp</span>
                    <span class="metric-value">${pipeline.last_temperature.toFixed(1)}°C ${getTrend(pipeline.last_temperature, 'temperature_celsius')}</span>
                </div>
                <div class="metric-row">
                    <span class="metric-label">Flow</span>
                    <span class="metric-value">${pipeline.last_flow_rate.toFixed(1)} L/m ${getTrend(pipeline.last_flow_rate, 'flow_rate_lpm')}</span>
                </div>
                <div class="metric-row">
                    <span class="metric-label">Vibration</span>
                    <span class="metric-value">${pipeline.last_vibration}/100 ${getTrend(pipeline.last_vibration, 'vibration_index')}</span>
                </div>
                
                <div style="border-top: 1px solid var(--border-subtle); margin: 0.25rem 0;"></div>
                <div class="card-footer">
                    <span>${pipeline.station_id}</span>
                </div>
                <div class="card-footer">
                    <span>Updated: ${updateTime}</span>
                    <span>Alerts: ${pipeline.active_alerts_count} active</span>
                </div>
            `;
            grid.appendChild(card);
        });
        
        this.updateHeaderDropdowns(statusData.pipelines);
    },
    
    updateHeaderDropdowns(pipelines) {
        const selects = ['chart-pipeline-select', 'hmi-pipeline-select'];
        
        selects.forEach(selectId => {
            const select = document.getElementById(selectId);
            if (!select) return;
            
            const currentVal = select.value;
            select.innerHTML = '';
            
            pipelines.forEach(p => {
                const opt = document.createElement('option');
                opt.value = p.pipeline_id;
                opt.textContent = p.pipeline_id;
                select.appendChild(opt);
            });
            
            if (currentVal && Array.from(select.options).some(o => o.value === currentVal)) {
                select.value = currentVal;
            } else if (pipelines.length > 0) {
                 select.value = pipelines[0].pipeline_id;
            }
        });
    }
};
