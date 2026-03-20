/**
 * Mapbox — Geo tab (interactive map)
 * =====================================
 *
 * If you see: "Add a Mapbox public token (pk.…)…"
 *   → Paste a real token on the line marked STEP 3 below, save, refresh the browser.
 *
 * Steps:
 *   1. https://account.mapbox.com/ — sign up (free) or log in
 *   2. https://account.mapbox.com/access-tokens/ — Create a token
 *      (default “public” scopes are enough for this demo)
 *   3. Copy the token. It always starts with: pk.eyJ
 *   4. Put it in STEP 3 — inside the quotes, no spaces.
 *
 * No token / don’t want Mapbox?
 *   → Set GEO_MAP_FORCE_OFFLINE = true (line below STEP 3). Geo tab will use the SVG map only
 *     and won’t show the token hint.
 *
 * Docs: GEO_MAP_OFFLINE.md
 */

// ---------------------------------------------------------------------------
// STEP 3 — Paste your Mapbox *public* token between the quotes:
// ---------------------------------------------------------------------------
window.MAPBOX_ACCESS_TOKEN =
  window.MAPBOX_ACCESS_TOKEN ||
  '';

/**
 * true = never load Mapbox; always use the built-in SVG map (no token needed).
 */
window.GEO_MAP_FORCE_OFFLINE = window.GEO_MAP_FORCE_OFFLINE === true;
