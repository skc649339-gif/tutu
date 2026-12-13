// The layout owns only geometry. Never re-mount the wizard or restart work on resize.
function updateSegments() {
  const root = document.documentElement;
  let segments;
  try {
    segments = window.viewport?.segments ?? window.visualViewport?.segments ?? window.getWindowSegments?.();
  } catch {
    /* unsupported or restricted embedding: use the width breakpoints */
  }
  const pair = segments?.length === 2 ? Array.from(segments) : [];
  let fold = '';
  for (const [name, start, end, limit] of [
    ['columns', 'left', 'right', innerWidth],
    ['rows', 'top', 'bottom', innerHeight],
  ]) {
    if (!pair.length) break;
    const [a, b] = pair.sort((a, b) => a[start] - b[start]);
    if (a[end] <= b[start] && a[end] > 0 && b[start] < limit) {
      fold = name;
      root.style.setProperty('--fold-start', a[end] + 'px');
      root.style.setProperty('--fold-end', b[start] + 'px');
      break;
    }
  }
  if (fold) root.dataset.fold = fold;
  else delete root.dataset.fold;
}
let frame;
function scheduleLayout() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(updateSegments);
}
window.addEventListener('resize', scheduleLayout);
window.addEventListener('pageshow', scheduleLayout);
window.visualViewport?.addEventListener('resize', scheduleLayout);
screen.orientation?.addEventListener?.('change', scheduleLayout);
navigator.devicePosture?.addEventListener?.('change', scheduleLayout);
for (const axis of ['horizontal', 'vertical'])
  matchMedia('(' + axis + '-viewport-segments: 2)').addEventListener?.('change', scheduleLayout);
updateSegments();

const offline = document.getElementById('offline');
async function register() {
  if (!('serviceWorker' in navigator)) {
    offline.textContent = '浏览器不支持离线缓存';
    return;
  }
  const base = new URL('../', import.meta.url);
  const registration = await navigator.serviceWorker.register(new URL('sw.js', base), {
    scope: base.pathname,
    updateViaCache: 'none',
  });
  const report = () => {
    offline.textContent = registration.waiting ? '新版已就绪，关闭所有图图页面后重开' : '可离线打开';
  };
  function track() {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.active)
        offline.textContent = '离线资源校验未通过，请联网刷新';
      else if (registration.active) report();
    });
  }
  registration.addEventListener('updatefound', track);
  track();
  await navigator.serviceWorker.ready;
  report();
}
register().catch(() => (offline.textContent = '离线缓存未就绪，请联网重开'));
import('./app.js').catch(() => {
  const alert = document.getElementById('toast');
  alert.hidden = false;
  alert.textContent = '启动失败，请检查浏览器存储权限和网络后刷新';
});
