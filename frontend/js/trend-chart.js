// Handles rendering of the Chart.js trend graph

let trendChartInstance = null;

const TrendChart = {
    render(historyData, metric) {
        const ctx = document.getElementById('trendChart').getContext('2d');
        
        if (trendChartInstance) {
            trendChartInstance.destroy();
        }

        if (!historyData || historyData.length === 0) {
            return;
        }

        // Sort data chronologically
        historyData.sort((a, b) => a.timestamp - b.timestamp);

        const labels = historyData.map(d => {
            const date = new Date(d.timestamp * 1000);
            return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
        });

        const dataPoints = historyData.map(d => d[metric]);
        const thresholds = CONFIG.THRESHOLDS[metric] || {};
        
        const datasets = [{
            label: `Actual ${metric}`,
            data: dataPoints,
            borderColor: '#0052cc', // Corporate Blue
            backgroundColor: 'rgba(0, 82, 204, 0.1)',
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 5,
            tension: 0.2,
            fill: true
        }];
        
        if (thresholds.max) {
             datasets.push({
                 label: 'UPPER LIMIT',
                 data: Array(dataPoints.length).fill(thresholds.max),
                 borderColor: '#ef4444',
                 borderWidth: 2,
                 borderDash: [5, 5],
                 pointRadius: 0,
                 fill: false
             });
        }
        
        if (thresholds.min) {
             datasets.push({
                 label: 'LOWER LIMIT',
                 data: Array(dataPoints.length).fill(thresholds.min),
                 borderColor: '#ef4444',
                 borderWidth: 2,
                 borderDash: [5, 5],
                 pointRadius: 0,
                 fill: false
             });
        }

        trendChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: {
                    mode: 'index',
                    intersect: false,
                },
                scales: {
                    x: {
                        grid: { color: '#e2e8f0', drawBorder: false },
                        ticks: { color: '#64748b', maxTicksLimit: 12, font: { family: "'Segoe UI', Arial, sans-serif" } }
                    },
                    y: {
                        grid: { color: '#e2e8f0', drawBorder: false },
                        ticks: { color: '#64748b', font: { family: "'Segoe UI', Arial, sans-serif" } }
                    }
                },
                plugins: {
                    legend: {
                        labels: { color: '#1e293b', font: { family: "'Segoe UI', Arial, sans-serif" } }
                    },
                    tooltip: {
                        backgroundColor: '#ffffff',
                        titleColor: '#0052cc',
                        bodyColor: '#1e293b',
                        borderColor: '#e2e8f0',
                        borderWidth: 1,
                        titleFont: { family: "'Segoe UI', Arial, sans-serif" },
                        bodyFont: { family: "'Segoe UI', Arial, sans-serif" }
                    }
                }
            }
        });
    }
};
