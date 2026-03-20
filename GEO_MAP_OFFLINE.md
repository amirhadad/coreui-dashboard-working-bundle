# Geo map: Mapbox + offline notes

## What works without the internet

- **Vendored files** in `vendor/mapbox-gl/` (`mapbox-gl.js`, `.css`, `mapbox-gl-csp-worker.js`) load from your disk — no CDN required for the library.

- **SVG fallback** (corridors + hubs) shows automatically when:
  - `GEO_MAP_FORCE_OFFLINE` is `true` in `js/app/mapbox-config.js`, or
  - the browser reports `navigator.onLine === false`, or
  - `MAPBOX_ACCESS_TOKEN` is empty / invalid, or
  - the Mapbox map fails to load (network, CORS, blocked WebGL, etc.).

## Mapbox tiles and “full offline”

Mapbox GL pulls **styles, tiles, and fonts** from Mapbox servers (`mapbox://` URLs). Those requests need network access (and a valid token). The web SDK does **not** ship a full world cache in the browser like the mobile offline packs.

To go further offline you can:

1. **Air‑gapped demo** — set `GEO_MAP_FORCE_OFFLINE = true` and rely on the SVG map only.
2. **Progressive caching** — add a **Service Worker** that caches Mapbox responses after an online session (complex; respect Mapbox Terms of Service).
3. **Self‑hosted tiles** — serve raster/vector tiles yourself and point `style` at a **fully local** style JSON (advanced; often MapLibre + PMTiles/MBTiles).

## Local preview (recommended)

Use the **bundled Node server** so the Geo tab and Mapbox GL worker load reliably:

```bash
cd /path/to/coreui_dashboard_working_bundle
npm install
npm start
```

Then open **http://127.0.0.1:8787/** (redirects to `coreui_admin_dashboard_modular.html`).

- Change port: `PORT=9000 npm start`
- Bind all interfaces (e.g. LAN): `HOST=0.0.0.0 npm start`

This server only serves **your static files** from the repo root. **Map tiles** still come from Mapbox’s APIs when a `pk.` token is set (there is no open-source “Mapbox tile server” for their hosted styles).

### Alternative (no Node)

```bash
python3 -m http.server 8080
# open http://localhost:8080/coreui_admin_dashboard_modular.html
```

Avoid opening the HTML via **`file://`** — Mapbox GL’s Web Worker often fails there.

## Token

Put your **public** token in `js/app/mapbox-config.js` on the **STEP 3** line:

```js
window.MAPBOX_ACCESS_TOKEN = window.MAPBOX_ACCESS_TOKEN || 'pk.eyJ1...your-token...';
```

Create one at: **https://account.mapbox.com/access-tokens/**

If you prefer **not** to use Mapbox at all, set `window.GEO_MAP_FORCE_OFFLINE = true` in the same file — the Geo tab will use the SVG map and skip the token prompt.
