// Map handling using Leaflet.js

let amertaMap = null;
let markers = {};

const MapManager = {
    init() {
        // Initialize map centered roughly on East Malaysia (Sarawak/Bintulu area)
        amertaMap = L.map('pipeline-map', {
            zoomControl: false,
            attributionControl: false
        }).setView([3.17, 113.04], 6);

        // Add standard OSM tiles (will be inverted in CSS for dark mode)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19
        }).addTo(amertaMap);

        // Map pipeline IDs to approximate coordinates
        this.locations = {
            'PIPE-SANTUBONG-01': [1.75, 110.32],
            'PIPE-SANTUBONG-02': [1.80, 110.35],
            'PIPE-SANTUBONG-03': [1.85, 110.40],
            'PIPE-BINTULU-01': [3.17, 113.04]
        };
    },

    update(statusData) {
        if (!amertaMap) return;

        statusData.forEach(p => {
            const coords = this.locations[p.pipeline_id];
            if (!coords) return;

            // Determine color based on status
            let color = '#00e676'; // Operational
            let pulsing = false;

            if (p.status === 'CRITICAL') {
                color = '#ff1744';
                pulsing = true;
            } else if (p.status === 'WARNING') {
                color = '#ffab00';
            }

            // Create custom icon
            const iconHtml = `
                <div style="
                    width: 14px; 
                    height: 14px; 
                    background-color: ${color}; 
                    border-radius: 50%;
                    border: 2px solid white;
                    box-shadow: 0 0 10px ${color};
                    ${pulsing ? 'animation: pulse 1s infinite;' : ''}
                "></div>
            `;

            const customIcon = L.divIcon({
                html: iconHtml,
                className: '',
                iconSize: [14, 14],
                iconAnchor: [7, 7]
            });

            if (markers[p.pipeline_id]) {
                // Update existing marker
                markers[p.pipeline_id].setIcon(customIcon);
            } else {
                // Create new marker
                markers[p.pipeline_id] = L.marker(coords, { icon: customIcon })
                    .addTo(amertaMap)
                    .bindPopup(`<b>${p.pipeline_id}</b><br>Status: ${p.status}`);
            }
        });
    }
};
