/**
 * Mapbox GL integration for Geo map with SVG fallback when offline / no token / error.
 */
window.GeoMapbox = (function () {
  var HUB_LNG_LAT = {
    nyc: [-74.006, 40.7128],
    lon: [-0.1276, 51.5074],
    dxb: [55.2708, 25.2048],
    fra: [8.6821, 50.1109],
    sin: [103.8198, 1.3521],
    syd: [151.2093, -33.8688],
    tyo: [139.6917, 35.6895],
    gru: [-46.6333, -23.5505]
  };

  var HUB_COLORS = {
    nyc: '#f472b6',
    lon: '#a78bfa',
    dxb: '#f59e0b',
    fra: '#94a3b8',
    sin: '#34d399',
    syd: '#fbbf24',
    tyo: '#22d3ee',
    gru: '#fb923c'
  };

  var map = null;
  var markers = {};
  var inited = false;
  var activeMode = 'none'; // 'mapbox' | 'fallback' | 'none'
  var containerEl;
  var fallbackEl;
  var statusEl;
  var loadWatchTimer = null;

  function clearLoadTimer() {
    if (loadWatchTimer !== null) {
      clearTimeout(loadWatchTimer);
      loadWatchTimer = null;
    }
  }

  /** Worker must resolve next to mapbox-gl.js or Mapbox stays blank. */
  function resolveWorkerUrl() {
    var scripts = document.getElementsByTagName('script');
    var i;
    for (i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].src || '';
      if (src.indexOf('mapbox-gl.js') !== -1) {
        return src.replace(/mapbox-gl\.js(\?[^#]*)?$/i, 'mapbox-gl-csp-worker.js');
      }
    }
    try {
      return new URL('vendor/mapbox-gl/mapbox-gl-csp-worker.js', window.location.href).href;
    } catch (e) {
      return 'vendor/mapbox-gl/mapbox-gl-csp-worker.js';
    }
  }

  function getToken() {
    return String(window.MAPBOX_ACCESS_TOKEN || '').trim();
  }

  function tokenLooksValid(tok) {
    return tok.length > 20 && tok.indexOf('pk.') === 0;
  }

  function shouldForceFallback() {
    if (window.GEO_MAP_FORCE_OFFLINE === true) {
      return { reason: 'forced', detail: 'GEO_MAP_FORCE_OFFLINE is enabled — using bundled SVG map.' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { reason: 'offline', detail: 'No network — using bundled SVG map.' };
    }
    var tok = getToken();
    if (!tok || !tokenLooksValid(tok)) {
      return {
        reason: 'token',
        detail: 'Add a Mapbox public token (pk.…) in js/app/mapbox-config.js for the interactive map.'
      };
    }
    return null;
  }

  function setStatus(msg, isError) {
    if (!statusEl) {
      return;
    }
    statusEl.textContent = msg || '';
    statusEl.classList.toggle('geo-map-status--warn', Boolean(isError));
    statusEl.hidden = !msg;
  }

  function showFallbackUi(reasonObj) {
    activeMode = 'fallback';
    if (containerEl) {
      containerEl.classList.add('d-none');
      containerEl.setAttribute('aria-hidden', 'true');
    }
    if (fallbackEl) {
      fallbackEl.classList.remove('d-none');
      fallbackEl.setAttribute('aria-hidden', 'false');
    }
    if (reasonObj && reasonObj.detail) {
      setStatus(reasonObj.detail, reasonObj.reason === 'token');
    } else {
      setStatus('', false);
    }
  }

  function showMapUi() {
    activeMode = 'mapbox';
    if (fallbackEl) {
      fallbackEl.classList.add('d-none');
      fallbackEl.setAttribute('aria-hidden', 'true');
    }
    if (containerEl) {
      containerEl.classList.remove('d-none');
      containerEl.setAttribute('aria-hidden', 'false');
    }
    setStatus('Mapbox — pan & zoom. Tiles require network + valid token.', false);
  }

  function makeMarkerEl(hub) {
    var el = document.createElement('div');
    el.className = 'geo-mbx-marker';
    el.setAttribute('data-hub', hub);
    el.title = hub.toUpperCase();
    var color = HUB_COLORS[hub] || '#38bdf8';
    el.innerHTML =
      '<span class="geo-mbx-marker__ring"></span><span class="geo-mbx-marker__dot"></span>';
    el.style.setProperty('--hub', color);
    return el;
  }

  function clearMarkers() {
    var k;
    for (k in markers) {
      if (Object.prototype.hasOwnProperty.call(markers, k) && markers[k]) {
        markers[k].remove();
        markers[k] = null;
      }
    }
    markers = {};
  }

  function addMarkers() {
    clearMarkers();
    var hub;
    for (hub in HUB_LNG_LAT) {
      if (!Object.prototype.hasOwnProperty.call(HUB_LNG_LAT, hub)) {
        continue;
      }
      var el = makeMarkerEl(hub);
      var mk = new mapboxgl.Marker({ element: el, anchor: 'center' })
        .setLngLat(HUB_LNG_LAT[hub])
        .addTo(map);
      markers[hub] = mk;
    }
  }

  function tryInitMapbox() {
    if (typeof mapboxgl === 'undefined') {
      showFallbackUi({
        reason: 'lib',
        detail: 'Mapbox GL library not loaded — using SVG map.'
      });
      return;
    }

    try {
      mapboxgl.workerUrl = resolveWorkerUrl();
    } catch (e) {
      /* ignore */
    }

    mapboxgl.accessToken = getToken();

    try {
      map = new mapboxgl.Map({
        container: containerEl,
        style: 'mapbox://styles/mapbox/dark-v11',
        center: [20, 20],
        zoom: 1.25,
        minZoom: 0.5,
        maxZoom: 14,
        attributionControl: true,
        failIfMajorPerformanceCaveat: false,
        trackResize: true
      });

      map.addControl(new mapboxgl.NavigationControl({ showCompass: true }), 'top-right');

      var loadWorked = false;
      clearLoadTimer();
      loadWatchTimer = setTimeout(function () {
        loadWatchTimer = null;
        if (!loadWorked) {
          destroyMap();
          showFallbackUi({
            reason: 'map',
            detail: 'Mapbox timed out — check token, CORS, and use http://localhost (not file://). Showing SVG map.'
          });
        }
      }, 18000);

      map.once('load', function () {
        loadWorked = true;
        clearLoadTimer();
        addMarkers();
        showMapUi();
        resizeSoon();
        setTimeout(resizeSoon, 120);
        setTimeout(resizeSoon, 400);
      });

      map.once('error', function () {
        if (!loadWorked) {
          destroyMap();
          showFallbackUi({
            reason: 'map',
            detail: 'Map failed to load — using SVG map (check token & network).'
          });
        }
      });

      map.on('webglcontextlost', function () {
        if (!loadWorked) {
          destroyMap();
          showFallbackUi({
            reason: 'webgl',
            detail: 'WebGL context lost — using SVG map.'
          });
        }
      });
    } catch (err) {
      destroyMap();
      showFallbackUi({
        reason: 'map',
        detail: 'Could not start Mapbox — using SVG map. Use a local HTTP server, not file://.'
      });
    }
  }

  function destroyMap() {
    clearLoadTimer();
    if (map) {
      try {
        map.remove();
      } catch (e) {
        /* ignore */
      }
      map = null;
    }
    clearMarkers();
  }

  function resizeSoon() {
    if (!map) {
      return;
    }
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        try {
          map.resize();
        } catch (e) {
          /* ignore */
        }
      });
    });
  }

  /**
   * Call when Geo map view is shown (first time or again).
   */
  function ensureReady() {
    if (!containerEl || !fallbackEl) {
      containerEl = document.getElementById('geoMapboxContainer');
      fallbackEl = document.getElementById('geoMapFallback');
      statusEl = document.getElementById('geoMapStatus');
    }
    if (!containerEl || !fallbackEl) {
      return;
    }

    var forced = shouldForceFallback();
    if (forced) {
      destroyMap();
      showFallbackUi(forced);
      inited = true;
      return;
    }

    if (!inited) {
      inited = true;
      containerEl.innerHTML = '';
      containerEl.classList.remove('d-none');
      containerEl.setAttribute('aria-hidden', 'false');
      /* Keep SVG visible underneath until Mapbox fires "load" (avoids blank panel). */
      fallbackEl.classList.remove('d-none');
      fallbackEl.setAttribute('aria-hidden', 'false');
      setStatus('Loading Mapbox (tiles require network + token)…', false);
      tryInitMapbox();
    } else if (activeMode === 'mapbox' && map) {
      showMapUi();
      resizeSoon();
    }
  }

  function isMapboxActive() {
    return activeMode === 'mapbox' && map !== null;
  }

  function markerElement(m) {
    if (!m) {
      return null;
    }
    if (typeof m.getElement === 'function') {
      return m.getElement();
    }
    return m._element || null;
  }

  function setMarkerActive(hubKeys, active) {
    var i;
    for (i = 0; i < hubKeys.length; i += 1) {
      var key = hubKeys[i].trim();
      var elNode = markerElement(markers[key]);
      if (elNode) {
        elNode.classList.toggle('geo-mbx-marker--active', active);
      }
    }
  }

  var lastHoverKeys = [];

  function clearCorridorHighlight() {
    if (lastHoverKeys.length && isMapboxActive()) {
      setMarkerActive(lastHoverKeys, false);
    }
    lastHoverKeys = [];
  }

  /**
   * @param {string} commaHubs e.g. "nyc,lon"
   */
  function setCorridorHighlight(commaHubs) {
    clearCorridorHighlight();
    if (!commaHubs || !isMapboxActive()) {
      return;
    }
    var keys = commaHubs.split(',');
    lastHoverKeys = keys;
    setMarkerActive(keys, true);

    var bounds = new mapboxgl.LngLatBounds();
    var j;
    var any = false;
    for (j = 0; j < keys.length; j += 1) {
      var k = keys[j].trim();
      if (HUB_LNG_LAT[k]) {
        bounds.extend(HUB_LNG_LAT[k]);
        any = true;
      }
    }
    if (any && map) {
      try {
        map.fitBounds(bounds, { padding: 100, maxZoom: 5.5, duration: 550 });
      } catch (e) {
        /* ignore */
      }
    }
  }

  function onOnlineStatus() {
    if (!document.getElementById('geo-map') || !document.getElementById('geo-map').classList.contains('active')) {
      return;
    }
    var forced = shouldForceFallback();
    if (!forced && activeMode === 'fallback' && getToken() && tokenLooksValid(getToken())) {
      destroyMap();
      inited = false;
      activeMode = 'none';
      ensureReady();
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnlineStatus);
  }

  function hardRefreshMapLayout() {
    resizeSoon();
    setTimeout(resizeSoon, 100);
    setTimeout(resizeSoon, 350);
  }

  return {
    ensureReady: ensureReady,
    resize: resizeSoon,
    hardRefreshMapLayout: hardRefreshMapLayout,
    isActive: isMapboxActive,
    setCorridorHighlight: setCorridorHighlight,
    clearCorridorHighlight: clearCorridorHighlight
  };
})();
