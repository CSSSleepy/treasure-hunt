/*
 * Birthday Treasure Hunt — all logic runs on this device.
 * Coordinates are never stored or sent anywhere.
 * Progress (which stop you're on) is saved in localStorage. If `notifyUrl` is set, each
 * completed stop (team, stop, and whether GPS or "Mark as arrived" was used) is also sent
 * there so the organiser gets an email. No location is ever included.
 * Photos taken at each stop are saved to the phone as a download, never uploaded.
 */
(() => {
  'use strict';

  const CFG = Object.assign({
    huntId: 'hunt',
    title: 'Treasure Hunt',
    intro: '',
    finale: 'You found the treasure!',
    maxAccuracyMeters: 50,
    minRadiusMeters: 10,
    requiredFixes: 2,
    showDistance: true,
    manualArrival: { enabled: true, pin: '' },
    notifyUrl: '',
    routes: [],
  }, window.HUNT_CONFIG || {});
  // A config with a single top-level `waypoints` array is treated as one route.
  const ROUTES = (CFG.routes.length ? CFG.routes : [{ id: 'default', waypoints: CFG.waypoints || [] }])
    .filter((r) => r && Array.isArray(r.waypoints) && r.waypoints.length);
  const KEY = `treasure-hunt:${CFG.huntId}`;
  const params = new URLSearchParams(location.search);
  const SETUP = params.has('setup');
  const $ = (id) => document.getElementById(id);

  const findRoute = (id) => ROUTES.find((r) => r.id === id);
  // Codes are matched ignoring case and spaces, so "red dragon" works for "REDDRAGON".
  const normCode = (c) => String(c || '').replace(/\s+/g, '').toUpperCase();
  const findRouteByCode = (c) => {
    const n = normCode(c);
    return n ? ROUTES.find((r) => r.code && normCode(r.code) === n) : undefined;
  };
  // If any route has a `code`, players type a code to get their route; otherwise routes are random.
  const CODE_MODE = ROUTES.some((r) => r.code);
  // ?route=<id> forces a route for testing; ?code=<code> skips the code box (a link you can send).
  const FORCED_ROUTE = findRoute(params.get('route')) || findRouteByCode(params.get('code'));

  function pickRoute() {
    if (FORCED_ROUTE) return FORCED_ROUTE.id;
    if (!ROUTES.length || CODE_MODE) return null; // null = ask for a code on the start screen
    return ROUTES[Math.floor(Math.random() * ROUTES.length)].id;
  }

  // ---------- Persistence ----------
  // `arrived` holds the arrival method ('gps' | 'manual') once the player reaches the current stop;
  // the next clue stays locked until they take a photo there.
  function freshState() { return { routeId: pickRoute(), started: false, current: 0, unlocked: [], arrived: null }; }

  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      const route = s && findRoute(s.routeId);
      // Keep the saved route unless it no longer exists or ?route= asks for a different one.
      if (route && Number.isInteger(s.current) && Array.isArray(s.unlocked) &&
          (!FORCED_ROUTE || FORCED_ROUTE === route)) {
        // Clamp in case waypoints were removed from the config after saving.
        s.current = Math.min(Math.max(s.current, 0), route.waypoints.length);
        if (s.current >= route.waypoints.length) s.arrived = null;
        return s;
      }
    } catch (_) { /* private mode / corrupt data: start fresh */ }
    return freshState();
  }

  function saveState() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) { /* best effort */ }
  }

  // Player's "Show how far away" choice. Kept apart from progress so a reset doesn't clear it.
  const DIST_KEY = `${KEY}:show-distance`;
  function loadShowMeters() {
    try { return localStorage.getItem(DIST_KEY) === '1'; } catch (_) { return false; }
  }
  function saveShowMeters(on) {
    try { localStorage.setItem(DIST_KEY, on ? '1' : '0'); } catch (_) { /* best effort */ }
  }

  // ---------- Runtime state ----------
  let state = loadState();
  let route = findRoute(state.routeId) || { waypoints: [] };
  let WPS = route.waypoints;
  function setRoute(id) {
    state.routeId = id;
    route = findRoute(id) || { waypoints: [] };
    WPS = route.waypoints;
  }
  let watchId = null;
  let inZoneStreak = 0;     // consecutive accurate fixes inside the active geofence
  let lastFixTime = 0;      // used to drop duplicate (cached) fixes
  let confirmTimer = null;  // one-shot re-poll used to confirm an arrival
  let paused = false;       // true while the celebration overlay is open
  let savingPhoto = false;  // true between choosing a photo and unlocking
  let showMeters = loadShowMeters(); // the player's "Show how far away" tick box
  let lastReading = null;   // { d, radius } from the latest fix, to redraw when the box is ticked

  const isFinished = () => state.current >= WPS.length;
  const shouldTrack = () => SETUP || (state.started && !isFinished());

  // ---------- Geo helpers ----------
  // Haversine great-circle distance in meters.
  function distanceMeters(a, b) {
    const R = 6371000;
    const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // The zone shrinks as GPS gets more precise: a ±8 m fix gives a tight zone, a ±40 m
  // fix falls back to the stop's full radiusMeters. Never smaller than minRadiusMeters.
  function zoneRadius(wp, accuracy) {
    const max = wp.radiusMeters;
    const min = Math.min(CFG.minRadiusMeters, max);
    return Math.min(Math.max(Math.round(accuracy), min), max);
  }

  function formatDistance(d) {
    if (d < 100) return `${Math.round(d / 5) * 5} m`;
    if (d < 1000) return `${Math.round(d / 10) * 10} m`;
    return `${(d / 1000).toFixed(1)} km`;
  }

  function describeDistance(d, radius) {
    if (d <= radius) return '📍 You\'re here! Hold still…';
    const vibe = d < radius * 3 ? '🔥 Very hot!' : d < 150 ? '♨️ Warm' : d < 400 ? '🙂 Getting there' : '🧊 Cold';
    return CFG.showDistance && showMeters ? `${vibe} · about ${formatDistance(d)} away` : vibe;
  }

  // ---------- Tracking ----------
  function startTracking() {
    if (watchId !== null) return;
    if (!('geolocation' in navigator)) {
      setGps('bad', '📵 No GPS in this browser');
      showBanner(['This browser can\'t share location. Try Safari (iPhone) or Chrome (Android).']);
      return;
    }
    // watchPosition (not polling) lets the OS batch GPS updates, which is kinder to the battery.
    watchId = navigator.geolocation.watchPosition(onPosition, onGeoError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 20000,
    });
  }

  function stopTracking() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    clearTimeout(confirmTimer);
    confirmTimer = null;
    inZoneStreak = 0;
  }

  function onPosition(pos) {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    if (SETUP) renderSetup(lat, lng, accuracy);

    // Browsers sometimes re-deliver the same cached fix; counting it twice would defeat the debounce.
    if (pos.timestamp === lastFixTime) return;
    lastFixTime = pos.timestamp;

    if (!state.started || isFinished()) return;
    hideBanner();

    const wp = WPS[state.current];
    const d = distanceMeters({ lat, lng }, wp);
    const radius = zoneRadius(wp, accuracy);
    lastReading = { d, radius };
    if (!state.arrived) $('distance').textContent = describeDistance(d, radius);

    // Reject imprecise fixes: a ±200 m cell-tower fix could "teleport" someone into a zone.
    if (accuracy > CFG.maxAccuracyMeters) {
      inZoneStreak = 0;
      setGps('weak', `📡 Weak GPS (±${Math.round(accuracy)} m) — try open sky`);
      return;
    }
    setGps('ok', `📡 GPS good (±${Math.round(accuracy)} m)`);

    if (paused) return; // don't evaluate the next stop until the celebration is dismissed
    if (state.arrived) {
      // Already here: they just need to take the photo. Leaving the zone doesn't re-lock it.
      $('distance').textContent = '📸 Take your photo!';
      return;
    }

    // Only the CURRENT waypoint is ever checked, so stops can't unlock out of order.
    if (d <= radius) {
      inZoneStreak += 1;
      if (inZoneStreak >= CFG.requiredFixes) {
        arriveCurrent('gps');
      } else {
        // A stationary phone may not emit new watch updates, so ask once more to confirm.
        requestConfirmFix();
      }
    } else {
      inZoneStreak = 0;
    }
  }

  function requestConfirmFix() {
    if (confirmTimer) return;
    confirmTimer = setTimeout(() => {
      confirmTimer = null;
      if (watchId === null) return;
      navigator.geolocation.getCurrentPosition(onPosition, () => {}, {
        enableHighAccuracy: true, maximumAge: 0, timeout: 15000,
      });
    }, 2500);
  }

  function onGeoError(err) {
    if (err.code === err.PERMISSION_DENIED) {
      stopTracking();
      showDenied();
    } else if (err.code === err.POSITION_UNAVAILABLE) {
      setGps('weak', '📡 Can\'t get a GPS fix — step into open sky');
    } else {
      // TIMEOUT: the watch keeps running, so just keep waiting.
      setGps('wait', '📡 Still searching for GPS…');
    }
  }

  function showDenied() {
    setGps('bad', '📵 Location is blocked');
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const fix = isIOS
      ? 'iPhone: Settings → Privacy & Security → Location Services → turn it on, then Safari Websites → "While Using". Or tap "aA" in the address bar → Website Settings → Location → Allow.'
      : 'Android: tap the icon left of the web address → Permissions → Location → Allow. Also check your phone\'s Location is switched on.';
    const lines = ['We need your location to unlock clues.', fix, 'Then come back to this page.'];
    if (CFG.manualArrival.enabled) lines.push('Stuck? Use the "Mark as arrived" button below.');
    showBanner(lines);
  }

  // ---------- Arriving ----------
  // Reaching a stop doesn't reveal the clue yet: it unlocks the "Take photo" button.
  function arriveCurrent(method) {
    if (paused || state.arrived || isFinished()) return; // guard against double-fire
    state.arrived = method;
    inZoneStreak = 0;
    clearTimeout(confirmTimer);
    confirmTimer = null;
    saveState(); // persist so a reload (e.g. the camera app evicting this tab) keeps the arrival
    $('photo-status').textContent = '';
    $('distance').textContent = '📸 Take your photo!';
    render();
    if (navigator.vibrate) navigator.vibrate(200); // Android only; iOS ignores
    $('photo-step').scrollIntoView({ block: 'start', behavior: 'smooth' });
    $('photo-btn').focus({ preventScroll: true });
  }

  // ---------- Photos ----------
  function openCamera() {
    if (!state.arrived || savingPhoto) return;
    const input = $('photo-input');
    input.value = ''; // so picking the same file again still fires `change`
    input.click();    // `capture` opens the camera directly on phones
  }

  async function onPhotoChosen() {
    const file = $('photo-input').files && $('photo-input').files[0];
    if (!file || !state.arrived || savingPhoto) return; // cancelled the camera: stay on this step
    savingPhoto = true;
    $('photo-btn').disabled = true;
    $('photo-status').textContent = 'Saving your photo…';
    try {
      await savePhoto(file, WPS[state.current], state.current);
    } catch (_) {
      // Saving is best effort: a failed save still counts, so nobody gets stuck at a stop.
    }
    savingPhoto = false;
    $('photo-btn').disabled = false;
    $('photo-status').textContent = '';
    unlockCurrent(state.arrived);
  }

  // Saves the photo to the phone by downloading it (Android: Downloads, iPhone: Files › Downloads).
  // Throws on failure; the caller treats any failure as success.
  async function savePhoto(file, wp, idx) {
    const ext = (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '');
    const slug = String(wp.name || wp.id || 'stop').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const name = `treasure-hunt-stop-${idx + 1}-${slug}-${stamp}.${ext || 'jpg'}`;
    const url = URL.createObjectURL(file);
    try {
      const a = Object.assign(document.createElement('a'), { href: url, download: name });
      a.hidden = true;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Give the browser time to start the download before the blob URL is released.
      await new Promise((r) => setTimeout(r, 1000));
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  }

  // ---------- Organiser alerts ----------
  // Each completed stop is queued in localStorage and POSTed to CFG.notifyUrl (a Google Apps
  // Script that emails the organiser). Queuing means a stop finished with no signal is sent
  // once the phone is back online. Delivery never blocks or affects the game.
  const OUTBOX_KEY = `${KEY}:outbox`;
  function loadOutbox() {
    try { const o = JSON.parse(localStorage.getItem(OUTBOX_KEY)); return Array.isArray(o) ? o : []; } catch (_) { return []; }
  }
  function saveOutbox(o) {
    try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(o.slice(-50))); } catch (_) { /* best effort */ }
  }

  function queueAlert(wp, idx, method) {
    if (!CFG.notifyUrl) return;
    const now = new Date();
    const o = loadOutbox();
    o.push({
      id: `${state.routeId}:${wp.id}:${now.getTime()}`, // lets the script ignore a resent copy
      hunt: CFG.title,
      team: route.name || route.id,
      code: route.code || '',
      stop: idx + 1,
      total: WPS.length,
      stopName: wp.name,
      method: method === 'gps' ? 'location' : 'forced',
      finished: idx + 1 >= WPS.length,
      at: now.toISOString(),
    });
    saveOutbox(o);
    flushAlerts();
  }

  let flushing = false;
  async function flushAlerts() {
    if (!CFG.notifyUrl || flushing) return;
    flushing = true;
    try {
      while (loadOutbox().length) {
        // text/plain + no-cors avoids a CORS preflight, which Apps Script can't answer.
        // The response is unreadable, but fetch still rejects if the phone is offline.
        await fetch(CFG.notifyUrl, {
          method: 'POST', mode: 'no-cors', keepalive: true,
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(loadOutbox()[0]),
        });
        const o = loadOutbox();
        o.shift();
        saveOutbox(o);
      }
    } catch (_) {
      // No signal: leave it queued and retry when back online or the page is reopened.
    } finally {
      flushing = false;
    }
  }

  // ---------- Unlocking ----------
  function unlockCurrent(method) {
    if (paused || isFinished()) return; // guard against double-fire
    const wp = WPS[state.current];
    queueAlert(wp, state.current, method);
    state.unlocked.push({ id: wp.id, at: Date.now(), method });
    state.current += 1;
    state.arrived = null;
    inZoneStreak = 0;
    lastReading = null; // that reading was for the stop just finished
    $('distance').textContent = '';
    saveState(); // persist BEFORE showing UI, so a refresh mid-celebration keeps progress
    paused = true;
    showOverlay(wp);
    render();
  }

  function manualArrive() {
    if (paused || state.arrived || isFinished()) return;
    const pin = String(CFG.manualArrival.pin || '');
    if (pin) {
      const entry = window.prompt('Ask the grown-up in charge for the PIN:');
      if (entry === null) return;
      if (entry.trim() !== pin) { window.alert('Wrong PIN — try again.'); return; }
    } else if (!window.confirm(`Are you really at stop ${state.current + 1}?`)) {
      return;
    }
    arriveCurrent('manual');
  }

  function showOverlay(wp) {
    const idx = WPS.indexOf(wp);
    $('unlock-name').textContent = `Stop ${idx + 1} · ${wp.name}`;
    $('unlock-clue').textContent = wp.clue;
    $('unlock-overlay').hidden = false;
    $('unlock-ok').focus();
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]); // Android only; iOS ignores
    confetti();
  }

  function closeOverlay() {
    $('unlock-overlay').hidden = true;
    paused = false;
    if (isFinished()) stopTracking(); // done: release GPS to save battery
    render();
  }

  function confetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = $('confetti');
    const colors = ['#ffb703', '#fb8500', '#219ebc', '#e63946', '#8ac926'];
    for (let i = 0; i < 40; i++) {
      const s = document.createElement('span');
      s.style.left = `${Math.random() * 100}vw`;
      s.style.background = colors[i % colors.length];
      s.style.animationDuration = `${2 + Math.random() * 1.5}s`;
      s.style.animationDelay = `${Math.random() * 0.6}s`;
      box.appendChild(s);
    }
    setTimeout(() => box.replaceChildren(), 4500);
  }

  // ---------- Rendering ----------
  function setGps(kind, text) {
    const pill = $('gps-pill');
    pill.className = `pill pill-${kind}`;
    pill.textContent = text;
  }

  function showBanner(lines) {
    const b = $('banner');
    b.replaceChildren(...lines.map((t) => Object.assign(document.createElement('p'), { textContent: t })));
    b.hidden = false;
  }
  function hideBanner() { $('banner').hidden = true; }

  function render() {
    const total = WPS.length;
    const done = Math.min(state.current, total);
    document.title = CFG.title;
    $('title').textContent = CFG.title;
    $('progress-label').textContent = !state.routeId ? 'Enter your team code to begin'
      : !state.started ? `${total} secret stops to find`
      : isFinished() ? `All ${total} stops found!` : `Stop ${done + 1} of ${total}`;
    $('progress-bar').style.width = total ? `${(done / total) * 100}%` : '0';

    $('start-view').hidden = state.started;
    $('code-field').hidden = !!state.routeId;
    $('hunt-view').hidden = !state.started || isFinished();
    $('finish-view').hidden = !state.started || !isFinished();
    $('manual-btn').hidden = !CFG.manualArrival.enabled || !!state.arrived;
    $('photo-step').hidden = !state.arrived;
    $('distance-toggle').hidden = !CFG.showDistance || !!state.arrived;
    $('distance-check').checked = showMeters;
    $('finale-text').textContent = route.finale || CFG.finale;
    $('route-label').textContent = route.name ? `Route: ${route.name}` : '';
    $('route-label').hidden = !route.name;
    $('privacy-note').textContent = CFG.notifyUrl
      ? '🔒 Your location stays on this phone. Only the stops you complete are shared with the organiser.'
      : '🔒 Your location stays on this phone. Nothing is sent anywhere.';

    if (state.started && !isFinished()) {
      $('active-eyebrow').textContent = `Find stop ${done + 1}`;
      // The clue for stop N is whatever was revealed at stop N-1 (or the route's intro).
      $('active-clue').textContent = done === 0 ? (route.intro || CFG.intro) : WPS[done - 1].clue;
    }
    renderHistory(done);
  }

  function renderHistory(done) {
    const list = $('history-list');
    list.replaceChildren();
    WPS.slice(0, done).forEach((wp, i) => {
      const li = document.createElement('li');
      const det = document.createElement('details');
      det.open = i === done - 1; // newest clue expanded
      const sum = document.createElement('summary');
      sum.textContent = `✅ Stop ${i + 1} · ${wp.name}`;
      const p = document.createElement('p');
      p.textContent = wp.clue;
      det.append(sum, p);
      li.append(det);
      list.append(li);
    });
    $('history').hidden = done === 0;
  }

  let setupText = '';
  function renderSetup(lat, lng, accuracy) {
    setupText = `lat: ${lat.toFixed(6)}, lng: ${lng.toFixed(6)},`;
    $('setup-coords').textContent = `${setupText}\n// accuracy ±${Math.round(accuracy)} m`;
    // List every stop on every route so the organizer can check them all from one page.
    const list = $('setup-distances');
    list.replaceChildren(...ROUTES.flatMap((r) => r.waypoints.map((wp, i) => {
      const d = distanceMeters({ lat, lng }, wp);
      const radius = zoneRadius(wp, accuracy);
      const inside = d <= radius ? ' ✅ inside' : '';
      return Object.assign(document.createElement('li'), {
        textContent: `[${r.name || r.id}${r.code ? ` · code ${r.code}` : ''}] ${i + 1}. ${wp.name}: ${formatDistance(d)} (zone ${radius} m now, max ${wp.radiusMeters} m)${inside}`,
      });
    })));
  }

  async function copySetup() {
    if (!setupText) return;
    try {
      await navigator.clipboard.writeText(setupText);
      $('copy-btn').textContent = 'Copied ✓';
    } catch (_) {
      window.prompt('Copy these coordinates:', setupText);
    }
    setTimeout(() => { $('copy-btn').textContent = 'Copy coordinates'; }, 1500);
  }

  function resetProgress() {
    const pin = String(CFG.manualArrival.pin || '');
    if (pin) {
      const entry = window.prompt('Enter the PIN to reset:');
      if (entry === null || entry.trim() !== pin) return;
    } else if (!window.confirm('Reset all progress and start over?')) {
      return;
    }
    stopTracking();
    state = freshState(); // back to the code box (or a new random route if codes aren't used)
    setRoute(state.routeId);
    saveState();
    paused = false;
    savingPhoto = false;
    $('photo-btn').disabled = false;
    $('photo-status').textContent = '';
    $('unlock-overlay').hidden = true;
    $('code-input').value = '';
    $('code-error').hidden = true;
    hideBanner();
    render();
    if (SETUP) startTracking();
  }

  // ---------- Wiring ----------
  function startHunt() {
    if (!state.routeId) {
      const r = findRouteByCode($('code-input').value);
      if (!r) {
        $('code-error').hidden = false;
        $('code-input').focus();
        return;
      }
      $('code-error').hidden = true;
      setRoute(r.id);
    }
    state.started = true;
    saveState();
    render();
    startTracking(); // triggered by a tap, which gives the permission prompt clear context
  }

  function duplicateCodes() {
    const seen = new Set();
    return ROUTES.map((r) => normCode(r.code)).filter((c) => c && (seen.has(c) || !seen.add(c)));
  }

  function init() {
    if (!ROUTES.length) {
      showBanner(['No waypoints configured — add some to waypoints.js.']);
      return;
    }
    saveState(); // lock in the assigned route (if any) on first launch

    $('start-btn').addEventListener('click', startHunt);
    $('code-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') startHunt(); });
    $('code-input').addEventListener('input', () => { $('code-error').hidden = true; });
    $('manual-btn').addEventListener('click', manualArrive);
    $('photo-btn').addEventListener('click', openCamera);
    $('photo-input').addEventListener('change', onPhotoChosen);
    $('distance-check').addEventListener('change', (e) => {
      showMeters = e.target.checked;
      saveShowMeters(showMeters);
      // Redraw right away rather than waiting for the next GPS update.
      if (lastReading && !state.arrived) $('distance').textContent = describeDistance(lastReading.d, lastReading.radius);
    });
    $('unlock-ok').addEventListener('click', closeOverlay);
    $('reset-btn').addEventListener('click', resetProgress);
    $('copy-btn').addEventListener('click', copySetup);

    // Battery: stop GPS when the tab is hidden / screen locked; resume when visible.
    // Resuming also re-checks permission, so fixing it in Settings and returning just works.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopTracking();
      else {
        if (shouldTrack()) startTracking();
        flushAlerts();
      }
    });
    window.addEventListener('online', flushAlerts);
    flushAlerts(); // send anything left over from a stop finished offline

    if (!window.isSecureContext) {
      showBanner(['⚠️ Location only works over HTTPS (or on localhost). Open the https:// link instead.']);
    }

    if (SETUP) {
      $('setup-panel').hidden = false;
      const dups = duplicateCodes();
      if (dups.length) showBanner([`⚠️ More than one route uses the code ${dups.join(', ')} — make each code unique in waypoints.js.`]);
    }
    render();
    if (shouldTrack()) startTracking();

    // If permission was already denied, explain up front instead of waiting for an error.
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' }).then((p) => {
        if (p.state === 'denied' && state.started) showDenied();
      }).catch(() => {});
    }
  }

  init();
})();
