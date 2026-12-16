// Sur Android (Capacitor), expose la même API window.umbra que la version PC.
// Robuste : l'objet existe tout de suite (WebView Android), et attend Capacitor au premier appel.
(() => {
  if (window.umbra) return;
  const native = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  if (!native && !/Android.*; wv\)/.test(navigator.userAgent)) return;
  let plugin = null;
  const ready = () => new Promise((res, rej) => { const t0 = Date.now(); const t = () => (window.Capacitor && window.Capacitor.registerPlugin ? res() : Date.now() - t0 > 8000 ? rej(new Error('Capacitor indisponible')) : setTimeout(t, 50)); t(); });
  const quick = ['models', 'device', 'stop', 'battery'];
  const P = new Proxy({}, { get: (_, k) => async (...a) => { await ready(); plugin = plugin || window.Capacitor.registerPlugin('Umbra'); const r = plugin[k](...a); return quick.includes(k) ? Promise.race([r, new Promise((_, rej) => setTimeout(() => rej(new Error('le moteur natif ne répond pas (' + k + ')')), 8000))]) : r; } });
  window.umbra = {
    models: async () => (await P.models()).files,
    download: (url) => P.download({ url }),
    importFile: async () => ({ ok: false }),
    start: (model, ctx, threads) => P.start({ model, ctx, threads }),
    stop: () => P.stop(),
    modelInfo: async () => (await P.models()).files.map(name => ({ name, size: 0 })),
    deleteModel: (name) => P.remove({ name }),
    wipe: async () => { for (const name of (await P.models()).files) await P.remove({ name }); return { ok: true }; },
    onProgress: (cb) => P.addListener('progress', cb),
    device: async () => {
      const d = await P.device();
      const catalog = await (await fetch('catalog.json')).json();
      return { ...d, catalog, platform: 'Android' };
    },
  };
})();
