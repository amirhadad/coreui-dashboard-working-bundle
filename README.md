# Insight Console (CoreUI dashboard bundle)

Static SPA dashboard with search grid, Mapbox geo map, and local dev server.

## Run locally

```bash
npm install
npm start
```

Open http://127.0.0.1:8787/ — see `GEO_MAP_OFFLINE.md` for Mapbox token setup.

**Secrets:** Do not commit Mapbox tokens. Either edit `js/app/mapbox-config.js` locally (keep uncommitted) or add `js/app/mapbox-config.local.js` (gitignored) and load it before `mapbox-config.js` in the HTML.

## License

Project-specific assets: use as needed. Third-party libraries (CoreUI, Bootstrap, Mapbox GL JS in `vendor/`) follow their respective licenses.
