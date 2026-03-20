/**
 * Local static server for the dashboard bundle.
 *
 * Mapbox GL requires a real HTTP origin (not file://) so the Web Worker
 * (vendor/mapbox-gl/mapbox-gl-csp-worker.js) and canvas sizing work reliably.
 *
 * Map tiles/styles still load from Mapbox APIs when you set MAPBOX_ACCESS_TOKEN
 * in js/app/mapbox-config.js — this process does not host Mapbox tiles.
 */
'use strict';

var path = require('path');
var express = require('express');

var ROOT = path.join(__dirname, '..');
var PORT = parseInt(process.env.PORT, 10) || 8787;
var HOST = process.env.HOST || '127.0.0.1';

var app = express();

app.disable('x-powered-by');

app.get('/', function (req, res) {
  res.redirect(302, '/coreui_admin_dashboard_modular.html');
});

app.use(
  express.static(ROOT, {
    index: false,
    etag: true,
    lastModified: true,
    maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
    setHeaders: function (res, filePath) {
      if (/\.(js|mjs)$/i.test(filePath)) {
        res.setHeader('Content-Type', 'application/javascript; charset=UTF-8');
      }
    }
  })
);

app.listen(PORT, HOST, function () {
  var base = 'http://' + HOST + ':' + PORT;
  console.log('');
  console.log('  Insight dashboard (static + Mapbox-friendly)');
  console.log('  → Open: ' + base + '/coreui_admin_dashboard_modular.html');
  console.log('  → Root redirects to the same page.');
  console.log('');
  console.log('  Set MAPBOX_ACCESS_TOKEN in js/app/mapbox-config.js for the Geo tab.');
  console.log('  Stop: Ctrl+C');
  console.log('');
});
