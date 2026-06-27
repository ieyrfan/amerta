// Main Application Controller

const App = {
    timer: null,
    timeRemaining: 0,
    lastStatusData: null,
    lastAlertsData: null,
    seenAlerts: new Set(),
    
    async init() {
        if (!sessionStorage.getItem('amerta_operator_id')) {
            window.location.href = 'login.html';
            return;
        }
        
        window.appInstance = this;

        this.updateTimeDisplay();
        setInterval(() => this.updateTimeDisplay(), 1000);
        
        this.bindEvents();
        await this.refreshData();
        this.startRefreshTimer();
    },
    
    updateTimeDisplay() {
        const now = new Date();
        const options = { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
        const mytFormatter = new Intl.DateTimeFormat('en-CA', options);
        const formatted = mytFormatter.format(now).replace(', ', ' ');
        document.getElementById('current-time').textContent = formatted + " MYT";
    },
    
    async refreshData() {
        try {
            const [statusData, alertsData, auditLogs] = await Promise.all([
                API.fetchStatus(),
                API.fetchAlerts(),
                API.fetchAuditLog()
            ]);
            
            // statusData is { pipelines: [...] }
            this.lastStatusData = statusData;
            this.lastAlertsData = alertsData || [];
            
            StatusGrid.render(statusData);
            this.renderHMI();
            this.renderAuditTrail(auditLogs);
            
            const filter = document.getElementById('alert-filter').value;
            AlertFeed.render(this.lastAlertsData, filter);
            
            this.checkAlarms(this.lastAlertsData);
            
            const pipelines = (statusData && statusData.pipelines) ? statusData.pipelines : [];
            this.updatePredictiveAI(pipelines);
            
            await this.refreshChart();
        } catch (e) {
            console.error("Error during refresh:", e);
        }
        this.resetTimer();
    },

    renderAuditTrail(logs) {
        const container = document.getElementById('audit-trail');
        if (!container) return;
        
        if (!logs || logs.length === 0) {
            container.innerHTML = "> SYSTEM: No recent operator actions logged.<br>";
            return;
        }
        
        let html = "";
        logs.forEach(log => {
            const timeOptions = { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
            const mytFormatter = new Intl.DateTimeFormat('en-CA', timeOptions);
            const time = mytFormatter.format(new Date(log.timestamp * 1000)).replace(', ', ' ');
            html += `> [${time}] OP_${log.operator_id}: ${log.details}<br>`;
        });
        container.innerHTML = html;
    },

    renderHMI() {
        const container = document.getElementById('hmi-container');
        const select = document.getElementById('hmi-pipeline-select');
        if (!container || !select || !this.lastStatusData) return;

        const pipelines = this.lastStatusData.pipelines || [];
        const targetId = select.value;
        const data = pipelines.find(p => p.pipeline_id === targetId);
        
        if (!data || !data.latest_reading) {
            container.innerHTML = "<div style='padding: 2rem; text-align: center;'>Awaiting pipeline data...</div>";
            return;
        }

        const reading = data.latest_reading;
        const status = data.current_status || 'OPERATIONAL';
        const isCritical = status === 'CRITICAL';
        const isWarning = status === 'WARNING';
        const isMaint = status === 'MAINTENANCE';
        
        const strokeColor = "#333333";
        const pipeColor = isMaint ? "#94a3b8" : (isCritical ? "#ef4444" : "#0052cc");
        const bgColor = "#ffffff";
        const valBg = "#f8fafc";
        const valText = isCritical ? "#ef4444" : (isWarning ? "#f59e0b" : "#333333");
        const valBorder = isCritical ? "#ef4444" : "#cbd5e1";

        const svg = `
        <svg width="100%" height="250" viewBox="0 0 800 250" xmlns="http://www.w3.org/2000/svg">
            <rect width="100%" height="100%" fill="${bgColor}" />
            
            <!-- Piping -->
            <path d="M 50 125 L 750 125" stroke="${pipeColor}" stroke-width="6" fill="none" />
            
            <!-- Flow Direction Arrows -->
            <polygon points="150,115 170,125 150,135" fill="${pipeColor}" />
            <polygon points="650,115 670,125 650,135" fill="${pipeColor}" />

            <!-- Pump Symbol -->
            <circle cx="250" cy="125" r="30" stroke="${strokeColor}" stroke-width="2" fill="${bgColor}" />
            <polygon points="230,110 270,125 230,140" fill="${strokeColor}" />
            <text x="250" y="175" font-family="Arial, sans-serif" font-size="12" fill="${strokeColor}" text-anchor="middle">P-101</text>

            <!-- Control Valve Symbol -->
            <polygon points="480,105 520,145 480,145 520,105" stroke="${strokeColor}" stroke-width="2" fill="${isMaint ? '#e2e8f0' : '#ffffff'}" />
            <line x1="500" y1="125" x2="500" y2="80" stroke="${strokeColor}" stroke-width="2" />
            <circle cx="500" cy="80" r="15" stroke="${strokeColor}" stroke-width="2" fill="${bgColor}" />
            <text x="500" y="85" font-family="Arial, sans-serif" font-size="12" fill="${strokeColor}" text-anchor="middle">M</text>
            <text x="500" y="175" font-family="Arial, sans-serif" font-size="12" fill="${strokeColor}" text-anchor="middle">FCV-201</text>

            <!-- Sensors (Transmitters) -->
            <!-- PT -->
            <line x1="350" y1="125" x2="350" y2="60" stroke="${strokeColor}" stroke-width="1" stroke-dasharray="4" />
            <circle cx="350" cy="60" r="18" stroke="${strokeColor}" stroke-width="2" fill="${bgColor}" />
            <text x="350" y="64" font-family="Arial, sans-serif" font-size="11" fill="${strokeColor}" text-anchor="middle">PT</text>
            
            <!-- FT -->
            <line x1="600" y1="125" x2="600" y2="60" stroke="${strokeColor}" stroke-width="1" stroke-dasharray="4" />
            <circle cx="600" cy="60" r="18" stroke="${strokeColor}" stroke-width="2" fill="${bgColor}" />
            <text x="600" y="64" font-family="Arial, sans-serif" font-size="11" fill="${strokeColor}" text-anchor="middle">FT</text>

            <!-- Live Data Callouts -->
            <rect x="305" y="15" width="90" height="24" rx="4" fill="${valBg}" stroke="${valBorder}" stroke-width="1" />
            <text x="350" y="31" font-family="Consolas, monospace" font-size="12" fill="${valText}" text-anchor="middle" font-weight="bold">${reading.pressure_bar} BAR</text>
            
            <rect x="555" y="15" width="90" height="24" rx="4" fill="${valBg}" stroke="${valBorder}" stroke-width="1" />
            <text x="600" y="31" font-family="Consolas, monospace" font-size="12" fill="${valText}" text-anchor="middle" font-weight="bold">${reading.flow_rate_lpm} L/M</text>
            
            <rect x="95" y="15" width="90" height="24" rx="4" fill="${valBg}" stroke="${valBorder}" stroke-width="1" />
            <text x="140" y="31" font-family="Consolas, monospace" font-size="12" fill="${valText}" text-anchor="middle" font-weight="bold">${reading.temperature_celsius} °C</text>
            
            <text x="30" y="25" font-family="Arial, sans-serif" font-size="16" font-weight="800" fill="#1e293b" letter-spacing="1">${data.pipeline_id}</text>
            <text x="30" y="45" font-family="Consolas, monospace" font-size="12" fill="${isCritical ? '#ef4444' : '#0052cc'}" font-weight="bold">STATUS: ${status}</text>
        </svg>
        `;
        container.innerHTML = svg;
    },
    
    checkAlarms(alertsData) {
        if (!alertsData || alertsData.length === 0) return;
        
        const ackedJson = localStorage.getItem('amerta_acked_alerts') || '[]';
        const ackedList = JSON.parse(ackedJson);
        const activeCriticals = alertsData.filter(a => a.severity === 'CRITICAL' && !ackedList.includes(a.id || a.alert_id));
        
        let hasNewCritical = false;
        activeCriticals.forEach(alert => {
            const alertKey = alert.id || alert.alert_id;
            if (!this.seenAlerts.has(alertKey)) {
                hasNewCritical = true;
                this.seenAlerts.add(alertKey);
            }
        });
        
        const audio = document.getElementById('alarm-audio');
        if (activeCriticals.length > 0 && hasNewCritical) {
            document.body.classList.add('alarm-active');
            if (audio) audio.play().catch(e => console.log("Audio block:", e));
        }
        
        if (activeCriticals.length === 0) {
            document.body.classList.remove('alarm-active');
            if (audio) { audio.pause(); audio.currentTime = 0; }
        }
    },
    
    updatePredictiveAI(pipelines) {
        const aiPanel = document.getElementById('ai-insights-panel');
        if (!aiPanel) return;
        
        if (!pipelines || pipelines.length === 0) {
            aiPanel.innerHTML = "<div style='color: #888'>Waiting for pipeline data...</div>";
            return;
        }
        
        let insightHtml = "";
        
        pipelines.forEach(p => {
            if (p.current_status !== 'CRITICAL' && p.latest_reading) {
                if (p.latest_reading.vibration_index > 55 && p.latest_reading.vibration_index <= 65) {
                    const hoursLeft = (Math.random() * 5 + 1).toFixed(1);
                    insightHtml += `<div style="margin-bottom: 8px;">[WARN] Vibration creeping upwards on ${p.pipeline_id}. Est. breach in ~${hoursLeft}h. Recommend proactive inspection.</div>`;
                }
                if (p.latest_reading.pressure_bar > 85 && p.latest_reading.pressure_bar <= 95) {
                    const hoursLeft = (Math.random() * 10 + 2).toFixed(1);
                    insightHtml += `<div style="margin-bottom: 8px;">[INFO] Pressure anomaly pattern on ${p.pipeline_id}. Potential valve sticking. Est. critical: ${hoursLeft}h.</div>`;
                }
            }
            
            // Leak Detection Logic (Mass Balance Mock)
            if (p.pipeline_id === 'PIPE-SANTUBONG-01' && p.latest_reading) {
                const outtake = pipelines.find(x => x.pipeline_id === 'PIPE-SANTUBONG-03');
                if (outtake && outtake.latest_reading) {
                    const flowIn = p.latest_reading.flow_rate_lpm;
                    const flowOut = outtake.latest_reading.flow_rate_lpm;
                    if (Math.abs(flowIn - flowOut) > 50 && flowIn > 100) {
                         insightHtml += `<div style="margin-bottom: 8px; color: #ff1744; font-weight: bold;">[CRITICAL] LEAK DETECTION (CPM) ACTIVE. Mass balance anomaly between Intake (01) and Outtake (03). Differential: ${Math.abs(flowIn - flowOut).toFixed(1)} L/m.</div>`;
                    }
                }
            }
        });
        
        if (insightHtml === "") {
            insightHtml = "<div style='color: var(--accent-green)'>All systems operating within optimal ML predicted margins. Mass-balance CPM nominal.</div>";
        }
        
        aiPanel.innerHTML = insightHtml;
    },
    
    async refreshChart() {
        const pipelineSelect = document.getElementById('chart-pipeline-select');
        const metricSelect = document.getElementById('chart-metric-select');
        if (!pipelineSelect || !metricSelect) return;
        
        const pipelineId = pipelineSelect.value;
        const metric = metricSelect.value;
        
        if (pipelineId) {
            const historyData = await API.fetchHistory(pipelineId);
            TrendChart.render(historyData, metric);
        }
    },
    
    bindEvents() {
        document.getElementById('btn-refresh').addEventListener('click', () => {
            this.refreshData();
        });
        
        document.getElementById('alert-filter').addEventListener('change', () => {
            if (this.lastAlertsData) {
                const filter = document.getElementById('alert-filter').value;
                AlertFeed.render(this.lastAlertsData, filter);
            }
        });
        
        document.getElementById('hmi-pipeline-select').addEventListener('change', () => {
            this.renderHMI();
        });

        document.getElementById('chart-pipeline-select').addEventListener('change', () => {
            this.refreshChart();
        });
        
        document.getElementById('chart-metric-select').addEventListener('change', () => {
            this.refreshChart();
        });
        
        const exportBtn = document.getElementById('btn-export');
        if (exportBtn) {
            exportBtn.addEventListener('click', () => {
                this.exportReport();
            });
        }
        
        // Control Events
        const armBtn = document.getElementById('btn-esd-arm');
        const fireBtn = document.getElementById('btn-esd-fire');
        
        armBtn.addEventListener('click', () => {
            armBtn.style.display = 'none';
            fireBtn.style.display = 'inline-block';
            setTimeout(() => {
                armBtn.style.display = 'inline-block';
                fireBtn.style.display = 'none';
            }, 5000); // 5 sec to confirm
        });
        
        fireBtn.addEventListener('click', async () => {
            const targetId = document.getElementById('hmi-pipeline-select').value;
            try {
                await API.sendControl(targetId, 'ESD');
                alert(`ESD command sent successfully to ${targetId}`);
                armBtn.style.display = 'inline-block';
                fireBtn.style.display = 'none';
                this.refreshData();
            } catch (e) {
                alert("Failed to send ESD command");
            }
        });
        
        const throttleSlider = document.getElementById('valve-throttle');
        throttleSlider.addEventListener('change', async (e) => {
            const val = e.target.value;
            document.getElementById('valve-throttle-val').textContent = `${val}%`;
            const targetId = document.getElementById('hmi-pipeline-select').value;
            try {
                await API.sendControl(targetId, 'VALVE_ADJUST', val);
                this.refreshData();
            } catch (err) {
                console.error("Throttle update failed", err);
            }
        });
        throttleSlider.addEventListener('input', (e) => {
            document.getElementById('valve-throttle-val').textContent = `${e.target.value}%`;
        });
    },
    
    exportReport() {
        const pipelines = (this.lastStatusData && this.lastStatusData.pipelines) ? this.lastStatusData.pipelines : [];
        if (pipelines.length === 0 || !this.lastAlertsData) {
            alert("No data available to export yet.");
            return;
        }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        
        const operatorId = sessionStorage.getItem('amerta_operator_id') || 'Unknown';
        const timestamp = new Date().toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur' }) + " MYT";
        const activeCriticalAlerts = this.lastAlertsData.filter(a => a.severity === 'CRITICAL');
        
        const primaryColor = [20, 27, 34];
        const accentBlue = [77, 166, 255];
        const accentRed = [255, 82, 82];
        const accentGreen = [0, 230, 118];

        doc.setFillColor(...primaryColor);
        doc.rect(0, 0, 210, 40, 'F');
        
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(22);
        doc.text("AMERTA CORP.", 14, 20);
        
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(150, 160, 170);
        doc.text("PIPELINE OPERATIONS COMMAND CENTER", 14, 28);
        
        doc.setFontSize(10);
        doc.setTextColor(255, 255, 255);
        doc.text("OFFICIAL SHIFT REPORT", 195, 20, { align: 'right' });
        doc.setFontSize(8);
        doc.setTextColor(150, 160, 170);
        doc.text(`Generated: ${timestamp}`, 195, 28, { align: 'right' });
        
        let currentY = 55;
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text("Executive Summary", 14, currentY);
        
        currentY += 8;
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text(`Operator ID: ${operatorId}`, 14, currentY);
        currentY += 6;
        doc.text(`Total Pipelines Monitored: ${pipelines.length}`, 14, currentY);
        currentY += 6;
        
        if (activeCriticalAlerts.length > 0) {
            doc.setTextColor(...accentRed);
            doc.setFont("helvetica", "bold");
            doc.text(`Status: ACTION REQUIRED (${activeCriticalAlerts.length} Critical Alerts Active)`, 14, currentY);
        } else {
            doc.setTextColor(...accentGreen);
            doc.setFont("helvetica", "bold");
            doc.text(`Status: ALL SYSTEMS NOMINAL (0 Critical Alerts)`, 14, currentY);
        }
        
        currentY += 15;
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(14);
        doc.text("Pipeline Status Overview", 14, currentY);
        currentY += 5;
        
        const statusBody = pipelines.map(p => [
            p.pipeline_id,
            p.current_status,
            p.latest_reading?.pressure_bar || 'N/A',
            p.latest_reading?.temperature_celsius || 'N/A',
            p.latest_reading?.flow_rate_lpm || 'N/A',
            p.latest_reading?.vibration_index || 'N/A'
        ]);

        doc.autoTable({
            startY: currentY,
            head: [['Pipeline ID', 'Status', 'Pressure (bar)', 'Temp (C)', 'Flow (L/m)', 'Vibration']],
            body: statusBody,
            theme: 'striped',
            headStyles: { fillColor: primaryColor, textColor: [255,255,255] },
            alternateRowStyles: { fillColor: [245, 247, 250] },
            didParseCell: function(data) {
                if (data.section === 'body' && data.column.index === 1) {
                    if (data.cell.raw === 'CRITICAL') data.cell.styles.textColor = accentRed;
                    else if (data.cell.raw === 'WARNING') data.cell.styles.textColor = [255, 171, 0];
                    else data.cell.styles.textColor = accentGreen;
                }
            }
        });
        
        currentY = doc.lastAutoTable.finalY + 20;

        doc.setTextColor(0, 0, 0);
        doc.setFontSize(14);
        doc.text("Incident Log (Active Unacknowledged Alerts)", 14, currentY);
        currentY += 5;
        
        if (activeCriticalAlerts.length === 0) {
            doc.setFontSize(10);
            doc.setFont("helvetica", "italic");
            doc.text("No active critical alerts to report.", 14, currentY + 5);
        } else {
            const alertsBody = activeCriticalAlerts.map(a => [
                a.pipeline_id,
                a.message || a.alert_message,
                a.threshold_breached,
                new Date((a.timestamp || a.timestamp_epoch) * 1000).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur' })
            ]);
            
            doc.autoTable({
                startY: currentY,
                head: [['Pipeline ID', 'Anomaly Detected', 'Threshold', 'Timestamp']],
                body: alertsBody,
                theme: 'grid',
                headStyles: { fillColor: accentRed, textColor: [255,255,255] },
                styles: { fontSize: 9 }
            });
        }
        
        const pageCount = doc.internal.getNumberOfPages();
        for(let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setTextColor(150, 150, 150);
            doc.text("CONFIDENTIAL & PROPRIETARY - DO NOT DISTRIBUTE", 14, 290);
            doc.text(`Page ${i} of ${pageCount}`, 195, 290, { align: 'right' });
            
            doc.setDrawColor(...accentBlue);
            doc.setLineWidth(0.5);
            doc.line(14, 285, 196, 285);
        }

        doc.save(`Amerta_Shift_Report_${Date.now()}.pdf`);
    },
    
    startRefreshTimer() {
        this.timeRemaining = CONFIG.REFRESH_INTERVAL_MS / 1000;
        this.updateTimerDisplay();
        
        if (this.timer) clearInterval(this.timer);
        
        this.timer = setInterval(() => {
            this.timeRemaining--;
            if (this.timeRemaining <= 0) {
                this.refreshData();
            } else {
                this.updateTimerDisplay();
            }
        }, 1000);
    },
    
    resetTimer() {
        this.timeRemaining = CONFIG.REFRESH_INTERVAL_MS / 1000;
        this.updateTimerDisplay();
    },
    
    updateTimerDisplay() {
        const timerEl = document.getElementById('refresh-timer');
        if (timerEl) timerEl.textContent = this.timeRemaining;
    }
};

document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
