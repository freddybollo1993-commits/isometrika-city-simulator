/**
 * SERVICE WORKER DE ISOMETRICA (aplicación instalable)
 * Guarda una copia del juego en el dispositivo para que se abra también sin conexión. Siempre pide
 * primero a la red, así cada versión publicada llega al momento; la copia guardada solo se usa si no
 * hay red. Al instalarse descarga de una vez todo el juego (la lista la escribe
 * scripts/stamp-version.js en cada despliegue, junto con la versión, que da nombre a la caché).
 */

// <precache> (lo rellena scripts/stamp-version.js: no editar a mano)
const BUILD = '20270101-0312';
const PRECACHE = [
  '/',
  '/css/finance-hud.css',
  '/css/management-hub.css',
  '/css/panel.css',
  '/css/panels.css',
  '/css/style.css',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/js/audio/director.js',
  '/js/audio/forge/city.js',
  '/js/audio/forge/dsp.js',
  '/js/audio/forge/nature.js',
  '/js/audio/forge/play.js',
  '/js/audio/forge/recipes.js',
  '/js/audio/forge/worker.js',
  '/js/audio/mixer.js',
  '/js/audio/music.js',
  '/js/audio/recordings.js',
  '/js/audio/scene.js',
  '/js/audio/studio.js',
  '/js/engine/ambient-life.js',
  '/js/engine/atlas.js',
  '/js/engine/bake-queue.js',
  '/js/engine/behavior.js',
  '/js/engine/camera.js',
  '/js/engine/city-life.js',
  '/js/engine/convoy.js',
  '/js/engine/creatures.js',
  '/js/engine/dangers.js',
  '/js/engine/depth.js',
  '/js/engine/figure-desk.js',
  '/js/engine/iso.js',
  '/js/engine/occlusion.js',
  '/js/engine/parking.js',
  '/js/engine/pixel/agro-art.js',
  '/js/engine/pixel/bake-worker.js',
  '/js/engine/pixel/boulevard-art.js',
  '/js/engine/pixel/car-model.js',
  '/js/engine/pixel/cityhall-art.js',
  '/js/engine/pixel/civic-kit.js',
  '/js/engine/pixel/components-art.js',
  '/js/engine/pixel/creature-forms.js',
  '/js/engine/pixel/creature-model.js',
  '/js/engine/pixel/detail-kit.js',
  '/js/engine/pixel/diorama-kit.js',
  '/js/engine/pixel/dress-kit.js',
  '/js/engine/pixel/effects-art.js',
  '/js/engine/pixel/enlarge.js',
  '/js/engine/pixel/factory-art.js',
  '/js/engine/pixel/farm-art.js',
  '/js/engine/pixel/fine-kit.js',
  '/js/engine/pixel/fire-art.js',
  '/js/engine/pixel/garden-kit.js',
  '/js/engine/pixel/ground-hd.js',
  '/js/engine/pixel/hi-bit.js',
  '/js/engine/pixel/hospital-art.js',
  '/js/engine/pixel/house-art.js',
  '/js/engine/pixel/infra-art.js',
  '/js/engine/pixel/landscape.js',
  '/js/engine/pixel/life-kit.js',
  '/js/engine/pixel/light-kit.js',
  '/js/engine/pixel/livestock-art.js',
  '/js/engine/pixel/logistics-art.js',
  '/js/engine/pixel/lot-kit.js',
  '/js/engine/pixel/maintenance-art.js',
  '/js/engine/pixel/market-art.js',
  '/js/engine/pixel/night-glow.js',
  '/js/engine/pixel/office-art.js',
  '/js/engine/pixel/outskirts.js',
  '/js/engine/pixel/park-art.js',
  '/js/engine/pixel/park-kit.js',
  '/js/engine/pixel/parking-plan.js',
  '/js/engine/pixel/people-art.js',
  '/js/engine/pixel/pixel-buildings.js',
  '/js/engine/pixel/pixel-canvas.js',
  '/js/engine/pixel/police-art.js',
  '/js/engine/pixel/props-hd.js',
  '/js/engine/pixel/quarry-art.js',
  '/js/engine/pixel/research-art.js',
  '/js/engine/pixel/rich-kit.js',
  '/js/engine/pixel/road-art.js',
  '/js/engine/pixel/scenery-art.js',
  '/js/engine/pixel/school-art.js',
  '/js/engine/pixel/shield-art.js',
  '/js/engine/pixel/shop-art.js',
  '/js/engine/pixel/site-art.js',
  '/js/engine/pixel/site-kit.js',
  '/js/engine/pixel/solid-kit.js',
  '/js/engine/pixel/squad-art.js',
  '/js/engine/pixel/stall-art.js',
  '/js/engine/pixel/super-art.js',
  '/js/engine/pixel/tech-art.js',
  '/js/engine/pixel/terminal-art.js',
  '/js/engine/pixel/terrain-art.js',
  '/js/engine/pixel/threat-art.js',
  '/js/engine/pixel/title-art.js',
  '/js/engine/pixel/tower-art.js',
  '/js/engine/pixel/trees-hd.js',
  '/js/engine/pixel/university-art.js',
  '/js/engine/pixel/utility-art.js',
  '/js/engine/pixel/vehicle-art.js',
  '/js/engine/pixel/walker-portrait.js',
  '/js/engine/pixel/weather-art.js',
  '/js/engine/pixel/wreck-art.js',
  '/js/engine/pixi-renderer.js',
  '/js/engine/portraits.js',
  '/js/engine/renderer.js',
  '/js/engine/rescue.js',
  '/js/engine/road-access.js',
  '/js/engine/signals.js',
  '/js/engine/squads.js',
  '/js/engine/street-light.js',
  '/js/engine/terrain-baker.js',
  '/js/engine/terrain-hd.js',
  '/js/engine/threat-markers.js',
  '/js/engine/title-scene.js',
  '/js/engine/traffic.js',
  '/js/engine/weather-canvas.js',
  '/js/engine/weather-pixi.js',
  '/js/engine/weather-view.js',
  '/js/engine/wreck-life.js',
  '/js/game/activity.js',
  '/js/game/area-planner.js',
  '/js/game/audio.js',
  '/js/game/build-catalog.js',
  '/js/game/building-card.js',
  '/js/game/calendar.js',
  '/js/game/citizens.js',
  '/js/game/city-dialog.js',
  '/js/game/city-hub.js',
  '/js/game/cloud-hub.js',
  '/js/game/cloud.js',
  '/js/game/collection-hub.js',
  '/js/game/collection.js',
  '/js/game/config.js',
  '/js/game/corporations.js',
  '/js/game/crisis-config.js',
  '/js/game/crisis-panel.js',
  '/js/game/crisis.js',
  '/js/game/demands.js',
  '/js/game/diagnostics.js',
  '/js/game/difficulty.js',
  '/js/game/disasters.js',
  '/js/game/dispatch.js',
  '/js/game/economy.js',
  '/js/game/finance-hub.js',
  '/js/game/finance-hud.js',
  '/js/game/format.js',
  '/js/game/fullscreen-hub.js',
  '/js/game/grid.js',
  '/js/game/guide.js',
  '/js/game/hours.js',
  '/js/game/initial-town.js',
  '/js/game/inspection-section.js',
  '/js/game/install.js',
  '/js/game/ledger.js',
  '/js/game/loading.js',
  '/js/game/maintenance.js',
  '/js/game/management-hub.js',
  '/js/game/missions-hub.js',
  '/js/game/missions.js',
  '/js/game/phenomena.js',
  '/js/game/player-profile.js',
  '/js/game/preferences.js',
  '/js/game/recovery.js',
  '/js/game/recreation-zone.js',
  '/js/game/regional-economy.js',
  '/js/game/remains.js',
  '/js/game/repairs.js',
  '/js/game/report.js',
  '/js/game/research.js',
  '/js/game/settings-hub.js',
  '/js/game/simulation.js',
  '/js/game/storage.js',
  '/js/game/supply-chain.js',
  '/js/game/threat-panel.js',
  '/js/game/threats.js',
  '/js/game/ui.js',
  '/js/game/weather-panel.js',
  '/js/game/weather.js',
  '/js/main.js',
  '/js/panel.js',
  '/js/vendor/pixi.min.mjs',
  '/js/version.js',
  '/manifest.webmanifest'
];
// </precache>

const CACHE = `isometrica-${BUILD}`;

self.addEventListener('install', (event) => {
  // si falta algún archivo no se bloquea la instalación: se guardará la próxima vez que se pida
  event.waitUntil(caches.open(CACHE)
    .then((cache) => Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => null))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('isometrica-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // partidas y actividad: siempre del servidor, nunca de la copia
  // se guarda por ruta, sin parámetros (las comprobaciones de versión añaden ?t=…)
  const key = url.origin + url.pathname;
  event.respondWith(fetch(req).then((res) => {
    if (res.ok && res.type === 'basic' && !res.redirected) {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(key, copy)).catch(() => null);
    }
    return res;
  }).catch(async () => {
    const hit = (await caches.match(key)) || (req.mode === 'navigate' ? await caches.match(url.origin + '/') : undefined);
    return hit || Response.error();
  }));
});
