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
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  :root {
    --ink: #0C3B48;
    --teal: #0B9BB0;
    --turquoise: #17C9D8;
    --sky: #8FE7F2;
    --paper: #ECFBFF;
    --line: rgba(22, 126, 145, 0.14);
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #DDF8FC; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
  #map {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 220px;
    overflow: hidden;
    background: linear-gradient(152deg, #E8FCFF 0%, #C8F4F8 42%, #9DE8F0 100%);
  }
  .water {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 55% 38% at 92% 2%, rgba(80, 196, 218, 0.55), transparent 70%),
      radial-gradient(ellipse 34% 30% at 4% 100%, rgba(84, 202, 220, 0.48), transparent 70%);
  }
  .sun {
    position: absolute;
    top: -70px;
    right: -40px;
    width: 220px;
    height: 220px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 255, 255, 0.74), rgba(255, 255, 255, 0) 68%);
  }
  .grid {
    position: absolute;
    inset: 0;
    opacity: 0.55;
    background-image:
      linear-gradient(rgba(23, 140, 160, 0.07) 1px, transparent 1px),
      linear-gradient(90deg, rgba(23, 140, 160, 0.07) 1px, transparent 1px);
    background-size: 44px 44px;
    mask-image: linear-gradient(to bottom, black, transparent 120%);
  }
  svg.roads { position: absolute; inset: 0; width: 100%; height: 100%; }
  .road-shadow { fill: none; stroke: rgba(32, 128, 146, 0.15); stroke-width: 15; stroke-linecap: round; }
  .road { fill: none; stroke: rgba(255, 255, 255, 0.88); stroke-width: 10; stroke-linecap: round; }
  .road-inner { fill: none; stroke: rgba(255, 255, 255, 0.72); stroke-width: 10; stroke-linecap: round; }
  .river { fill: none; stroke: rgba(71, 190, 215, 0.34); stroke-width: 19; stroke-linecap: round; }
  .river-inner { fill: none; stroke: rgba(224, 252, 255, 0.46); stroke-width: 8; stroke-linecap: round; }
  .block {
    fill: rgba(255, 255, 255, 0.24);
    stroke: rgba(58, 159, 177, 0.16);
    stroke-width: 1;
  }
  .district {
    position: absolute;
    color: rgba(17, 91, 106, 0.48);
    font-size: 8px;
    font-weight: 800;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    pointer-events: none;
    white-space: nowrap;
  }
  .route-layer { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .route-line {
    fill: none;
    stroke: #06AEC5;
    stroke-width: 4;
    stroke-linecap: round;
    stroke-dasharray: 7 8;
    filter: drop-shadow(0 2px 4px rgba(6, 174, 197, 0.3));
    animation: dashMove 14s linear infinite;
  }
  @keyframes dashMove { to { stroke-dashoffset: -120; } }
  .marker {
    position: absolute;
    transform: translate(-50%, -50%);
    z-index: 12;
    cursor: pointer;
    transition: left 1.2s cubic-bezier(.22,.8,.3,1), top 1.2s cubic-bezier(.22,.8,.3,1), transform .2s ease;
  }
  .marker .pulse {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 52px;
    height: 52px;
    margin: -26px 0 0 -26px;
    border-radius: 50%;
    border: 1px solid rgba(255, 255, 255, 0.7);
    background: rgba(255, 255, 255, 0.18);
    box-shadow: 0 0 0 8px rgba(23, 201, 216, 0.10);
    animation: pulse 2.8s ease-out infinite;
  }
  @keyframes pulse {
    0% { opacity: .75; transform: scale(.58); }
    70% { opacity: 0; transform: scale(1.55); }
    100% { opacity: 0; transform: scale(1.55); }
  }
  .marker .pin {
    width: 36px;
    height: 36px;
    border-radius: 13px;
    background: linear-gradient(145deg, #1AD4E0, #0793AA);
    border: 2.5px solid rgba(255, 255, 255, 0.92);
    box-shadow: 0 7px 18px rgba(9, 98, 114, 0.34);
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }
  .marker .pin svg { width: 20px; height: 20px; fill: #ffffff; }
  .marker.selected { transform: translate(-50%, -50%) scale(1.16); z-index: 15; }
  .marker.selected .pin {
    background: linear-gradient(145deg, #F7D27A, #E9A43C);
    box-shadow: 0 9px 24px rgba(93, 69, 11, 0.34), 0 0 0 4px rgba(255, 237, 186, 0.38);
  }
  .marker.danger .pin { background: linear-gradient(145deg, #FF9AAE, #E54B6C); }
  .marker .tag {
    position: absolute;
    left: 50%;
    top: 44px;
    transform: translateX(-50%);
    background: rgba(6, 55, 68, 0.94);
    border: 1px solid rgba(255, 255, 255, 0.26);
    color: #F0FCFF;
    border-radius: 8px;
    padding: 4px 8px 4px 7px;
    white-space: nowrap;
    display: flex;
    align-items: center;
    gap: 5px;
    box-shadow: 0 4px 10px rgba(4, 42, 52, 0.18);
  }
  .marker .tag b { font-size: 9px; font-weight: 800; letter-spacing: .3px; }
  .marker .tag span { font-size: 8px; font-weight: 700; color: #7EE9F1; }
  .marker .tag i {
    width: 4px; height: 4px; border-radius: 50%; background: #5CF0E8;
    box-shadow: 0 0 6px #5CF0E8;
  }
  .hud {
    position: absolute;
    left: 12px;
    top: 12px;
    display: flex;
    align-items: center;
    gap: 7px;
    background: rgba(255, 255, 255, 0.64);
    border: 1px solid rgba(255, 255, 255, 0.7);
    backdrop-filter: blur(11px);
    -webkit-backdrop-filter: blur(11px);
    padding: 7px 10px;
    border-radius: 10px;
    box-shadow: 0 3px 12px rgba(17, 105, 120, 0.09);
    z-index: 20;
  }
  .hud .dot {
    width: 6px; height: 6px; border-radius: 50%; background: #00B48F;
    box-shadow: 0 0 0 4px rgba(0, 180, 143, 0.14);
    animation: live 1.8s ease-in-out infinite;
  }
  @keyframes live { 50% { opacity: .45; } }
  .hud span { color: #0B6474; font-size: 8px; font-weight: 900; letter-spacing: 1.2px; }
  .compass {
    position: absolute;
    right: 12px;
    top: 12px;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.60);
    border: 1px solid rgba(255, 255, 255, 0.7);
    color: #0B6D7E;
    font-size: 9px;
    font-weight: 900;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 20;
  }
  .compass::after {
    content: '';
    position: absolute;
    top: 4px;
    width: 0; height: 0;
    border-left: 3px solid transparent;
    border-right: 3px solid transparent;
    border-bottom: 5px solid #1399AD;
  }
  .footer {
    position: absolute;
    right: 12px;
    bottom: 10px;
    display: flex;
    align-items: center;
    gap: 5px;
    color: rgba(8, 87, 101, 0.52);
    font-size: 7px;
    font-weight: 800;
    letter-spacing: 1.1px;
    z-index: 20;
  }
  .footer b { color: #0D8498; letter-spacing: 1.5px; }
  .scale {
    position: absolute;
    left: 12px;
    bottom: 12px;
    width: 52px;
    height: 4px;
    border-left: 1px solid rgba(8, 99, 115, 0.5);
    border-right: 1px solid rgba(8, 99, 115, 0.5);
    border-bottom: 1px solid rgba(8, 99, 115, 0.5);
    color: rgba(8, 87, 101, 0.56);
    font-size: 7px;
    font-weight: 800;
    text-align: center;
    padding-top: 2px;
    z-index: 20;
  }
</style>
</head>
<body>
<div id="map">
  <div class="sun"></div>
  <div class="water"></div>
  <div class="grid"></div>
  <svg class="roads" viewBox="0 0 400 300" preserveAspectRatio="none">
    <path class="river" d="M -30 226 C 70 208, 94 264, 182 240 S 330 206, 440 250"/>
    <path class="river-inner" d="M -30 226 C 70 208, 94 264, 182 240 S 330 206, 440 250"/>
    <path class="road-shadow" d="M -40 110 C 80 86, 148 124, 220 88 S 340 32, 456 62"/>
    <path class="road" d="M -40 110 C 80 86, 148 124, 220 88 S 340 32, 456 62"/>
    <path class="road-shadow" d="M 66 -30 C 92 58, 70 128, 118 182 S 174 248, 154 330"/>
    <path class="road" d="M 66 -30 C 92 58, 70 128, 118 182 S 174 248, 154 330"/>
    <path class="road-shadow" d="M 300 -20 C 272 44, 292 112, 336 166 S 380 242, 356 330"/>
    <path class="road" d="M 300 -20 C 272 44, 292 112, 336 166 S 380 242, 356 330"/>
    <path class="road-shadow" d="M -30 182 C 72 166, 146 198, 222 174 S 358 140, 446 164"/>
    <path class="road" d="M -30 182 C 72 166, 146 198, 222 174 S 358 140, 446 164"/>
    <path class="road-shadow" d="M -20 52 C 110 70, 190 42, 260 72 S 356 114, 440 98"/>
    <path class="road" d="M -20 52 C 110 70, 190 42, 260 72 S 356 114, 440 98"/>
    <path class="block" d="M 180 30 h 42 v 28 h -42 z"/>
    <path class="block" d="M 232 108 h 53 v 38 h -53 z"/>
    <path class="block" d="M 62 210 h 41 v 25 h -41 z"/>
    <path class="block" d="M 296 206 h 32 v 38 h -32 z"/>
  </svg>
  <div class="district" style="left: 24%; top: 19%;">Hadımköy</div>
  <div class="district" style="left: 57%; top: 42%;">Gebze</div>
  <div class="district" style="left: 38%; top: 71%;">Bursa</div>
  <div class="district" style="left: 72%; top: 76%;">Sapanca</div>
  <div class="district" style="left: 14%; top: 49%;">Silivri</div>
  <svg class="route-layer" viewBox="0 0 100 100" preserveAspectRatio="none" id="route-layer">
    <path class="route-line" id="route-line" d="" />
  </svg>
  <div class="compass">K</div>
  <div class="scale">20 km</div>
  <div class="footer"><b>SEFERÎ</b> FİLO HARİTASI</div>
  <div id="markers"></div>
</div>
<script>
  var payload = ${initial};
  var markerLayer = document.getElementById('markers');
  var routeLine = document.getElementById('route-line');

  function project(markers) {
    if (!markers || !markers.length) {
      return { minLat: 40.6, maxLat: 41.2, minLng: 28.6, maxLng: 29.8 };
    }
    var lats = markers.map(function (m) { return Number(m.latitude) || 0; });
    var lngs = markers.map(function (m) { return Number(m.longitude) || 0; });
    var minLat = Math.min.apply(null, lats);
    var maxLat = Math.max.apply(null, lats);
    var minLng = Math.min.apply(null, lngs);
    var maxLng = Math.max.apply(null, lngs);
    var padLat = Math.max((maxLat - minLat) * 0.55, 0.075);
    var padLng = Math.max((maxLng - minLng) * 0.55, 0.10);
    return {
      minLat: minLat - padLat,
      maxLat: maxLat + padLat,
      minLng: minLng - padLng,
      maxLng: maxLng + padLng
    };
  }

  function xPct(lng, box) {
    return 12 + ((lng - box.minLng) / (box.maxLng - box.minLng)) * 76;
  }
  function yPct(lat, box) {
    return 14 + ((box.maxLat - lat) / (box.maxLat - box.minLat)) * 68;
  }

  var truckSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 8h-3V4H3C1.9 4 1 4.9 1 6v11h2c0 1.7 1.3 3 3 3s3-1.3 3-3h6c0 1.7 1.3 3 3 3s3-1.3 3-3h2v-5l-3-4zM6 18.5c-.8 0-1.5-.7-1.5-1.5S5.2 15.5 6 15.5s1.5.7 1.5 1.5-.7 1.5-1.5 1.5zM18 18.5c-.8 0-1.5-.7-1.5-1.5s.7-1.5 1.5-1.5 1.5.7 1.5 1.5-.7 1.5-1.5 1.5zM17 12V9.5h2.5l1.8 2.5H17z"/></svg>';

  function render(next) {
    payload = next || payload || { markers: [] };
    var markers = payload.markers || [];
    var all = markers.slice();
    if (payload.path && payload.path.length) {
      var placeholderMarkers = payload.path.map(function (p) { return { latitude: p[0], longitude: p[1] }; });
      all = all.concat(placeholderMarkers);
    }
    var box = project(all);
    markerLayer.innerHTML = '';
    markers.forEach(function (marker) {
      var el = document.createElement('div');
      var tone = marker.tone === 'danger' || (marker.speedKmh && marker.speedKmh > 104) ? ' danger' : '';
      el.className = 'marker' + (marker.selected ? ' selected' : '') + tone;
      el.style.left = xPct(Number(marker.longitude), box) + '%';
      el.style.top = yPct(Number(marker.latitude), box) + '%';
      el.setAttribute('data-id', marker.id || '');
      var speed = marker.speedKmh != null ? Math.round(marker.speedKmh) + ' km/s' : '';
      el.innerHTML =
        '<div class="pulse"></div>' +
        '<div class="pin">' + truckSvg + '</div>' +
        '<div class="tag"><i></i><b>' + escapeHtml(marker.label || '') + '</b>' +
        (speed ? '<span>' + speed + '</span>' : '') + '</div>';
      el.addEventListener('click', function () {
        post({ type: 'markerPress', id: marker.id });
      });
      markerLayer.appendChild(el);
    });

    var path = payload.path || [];
    if (path.length > 1) {
      var d = path.map(function (p, i) {
        var x = xPct(Number(p[1]), box);
        var y = yPct(Number(p[0]), box);
        return (i === 0 ? 'M ' : 'L ') + x + ' ' + y;
      }).join(' ');
      routeLine.setAttribute('d', d);
      routeLine.style.display = 'block';
    } else {
      routeLine.setAttribute('d', '');
      routeLine.style.display = 'none';
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function post(data) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(data));
    } else if (window.parent !== window) {
      window.parent.postMessage(data, '*');
    }
  }

  window.updateMapData = function (next) {
    render(typeof next === 'string' ? JSON.parse(next) : next);
    return true;
  };

  window.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'seferi:update') {
      render(event.data.payload);
    }
  });

  render(payload);
</script>
</body>
</html>`;
}
