// Installing the game as an app, and picking up new versions.
const inst = document.getElementById('inst'), upd = document.getElementById('upd');
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; inst.hidden = false; });
inst.addEventListener('click', async () => {
  if (!ask) return;
  const a = ask; ask = null; inst.hidden = true;
  await a.prompt();
});
addEventListener('appinstalled', () => { inst.hidden = true; });

if ('serviceWorker' in navigator) {
  let reloading = false;
  const offer = reg => {
    // on a first visit there is nothing older to replace
    if (!reg.waiting || !navigator.serviceWorker.controller) return;
    upd.hidden = false;
    upd.onclick = () => { reloading = true; reg.waiting?.postMessage('update-now'); };
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    offer(reg);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => offer(reg)); });
    // a long play session still hears about new versions
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch(e => console.warn('Offline copy not available: ' + e.message));
}
