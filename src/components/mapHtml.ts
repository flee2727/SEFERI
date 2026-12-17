import type { MapMarker } from '../types';

export type MapPayload = {
  markers: MapMarker[];
  path?: Array<[number, number]>;
  center?: [number, number];
  mode?: 'driver' | 'fleet';
};

export function buildMapHtml(payload: MapPayload): string {
  const initial = JSON.stringify(payload).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="" />
<style>
  html, body, #map { width: 100%; height: 100%; margin: 0; padding: 0; overflow: hidden; background: #eaf4f6; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
  #map { min-height: 220px; }
  .vehicle-marker { width: 38px; height: 38px; border: 3px solid #fff; border-radius: 50% 50% 50% 8px; transform: rotate(-45deg); display: grid; place-items: center; box-shadow: 0 2px 12px rgba(5, 40, 55, .28); }
  .vehicle-marker span { transform: rotate(45deg); color: #fff; font-size: 17px; line-height: 1; }
  .vehicle-marker.turquoise { background: #0799a9; }
  .vehicle-marker.warning { background: #d97706; }
  .vehicle-marker.danger { background: #dc2626; }
  .vehicle-marker.ice { background: #64748b; }
  .vehicle-marker.selected { outline: 4px solid rgba(23, 201, 216, .25); }
  .leaflet-popup-content-wrapper { border-radius: 12px; }
  .leaflet-popup-content { margin: 10px 13px; font-size: 12px; line-height: 1.5; }
  .map-status { position: absolute; z-index: 1000; left: 10px; bottom: 10px; max-width: calc(100% - 20px); padding: 6px 9px; border-radius: 8px; background: rgba(255,255,255,.92); color: #38545c; font-size: 10px; box-shadow: 0 1px 5px rgba(0,0,0,.12); pointer-events: none; }
</style>
</head>
<body>
<div id="map" role="application" aria-label="SEFERÎ canlı filo haritası"></div>
<div id="map-status" class="map-status">Harita yükleniyor…</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
<script>
(function () {
  var payload = ${initial};
  var status = document.getElementById('map-status');
  if (typeof L === 'undefined') {
    status.textContent = 'Harita servisi yüklenemedi. İnternet bağlantısını kontrol edin.';
    return;
  }

  var map = L.map('map', { zoomControl: true, attributionControl: true, preferCanvas: true });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıda bulunanlar',
  }).addTo(map);

  var markerLayer = L.layerGroup().addTo(map);
  var routeLayer = L.layerGroup().addTo(map);
  var hasInitialView = false;
  var lastMarkerCount = -1;

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function post(data) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(data));
    } else if (window.parent !== window) {
      window.parent.postMessage(data, '*');
    }
  }

  function render(next) {
    payload = next || payload || { markers: [] };
    var markers = Array.isArray(payload.markers) ? payload.markers : [];
    markerLayer.clearLayers();
    routeLayer.clearLayers();
    var bounds = [];

    markers.forEach(function (marker) {
      var lat = Number(marker.latitude);
      var lng = Number(marker.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
      var tone = ['danger', 'warning', 'ice'].indexOf(marker.tone) >= 0 ? marker.tone : 'turquoise';
      var icon = L.divIcon({
        className: '',
        html: '<div class="vehicle-marker ' + tone + (marker.selected ? ' selected' : '') + '"><span>▣</span></div>',
        iconSize: [38, 38],
        iconAnchor: [19, 34],
        popupAnchor: [0, -30],
      });
      var vehicle = L.marker([lat, lng], { icon: icon, title: marker.label || 'Araç' }).addTo(markerLayer);
      var popup = '<strong>' + escapeHtml(marker.label || 'Araç') + '</strong>' +
        (marker.sublabel ? '<br>' + escapeHtml(marker.sublabel) : '') +
        (Number.isFinite(Number(marker.speedKmh)) ? '<br>Hız: ' + Math.round(Number(marker.speedKmh)) + ' km/s' : '');
      vehicle.bindPopup(popup);
      vehicle.on('click', function () { post({ type: 'markerPress', id: marker.id }); });
      bounds.push([lat, lng]);
    });

    var path = Array.isArray(payload.path) ? payload.path.filter(function (point) {
      return Array.isArray(point) && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])) &&
        Math.abs(Number(point[0])) <= 90 && Math.abs(Number(point[1])) <= 180;
    }).map(function (point) { return [Number(point[0]), Number(point[1])]; }) : [];
    if (path.length > 1) {
      L.polyline(path, { color: '#0799a9', weight: 5, opacity: 0.85, lineCap: 'round' }).addTo(routeLayer);
      path.forEach(function (point) { bounds.push(point); });
    }

    if (!hasInitialView || lastMarkerCount !== markers.length) {
      if (bounds.length > 1) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
      else if (bounds.length === 1) map.setView(bounds[0], 13);
      else map.setView(payload.center || [39.0, 35.0], 6);
      hasInitialView = true;
      lastMarkerCount = markers.length;
    }
    status.textContent = markers.length
      ? markers.length + ' araç konumu • Son alınan GPS kayıtları'
      : 'Henüz canlı GPS kaydı yok';
  }

  window.updateMapData = function (next) {
    render(typeof next === 'string' ? JSON.parse(next) : next);
    return true;
  };
  window.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'seferi:update') render(event.data.payload);
  });
  render(payload);
  setTimeout(function () { map.invalidateSize(); }, 150);
})();
</script>
</body>
</html>`;
}
