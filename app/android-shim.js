// Sur Android (Capacitor), expose la même API window.umbra que la version PC.
// Robuste : l'objet existe tout de suite, et le pont natif est cherché de trois façons
// (Capacitor.Plugins, registerPlugin, nativePromise) en attendant qu'il soit prêt.
(() => {
  if (window.umbra) return;
  const native = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  if (!native && !/Android.*; wv\)/.test(navigator.userAgent)) return;
  let registered = null;
  const bridge = () => {
    const c = window.Capacitor;
    if (!c) return null;
    if (c.Plugins && c.Plugins.Umbra) return (k, a) => c.Plugins.Umbra[k](...a);
    if (c.registerPlugin) { registered = registered || c.registerPlugin('Umbra'); return (k, a) => registered[k](...a); }
    if (c.nativePromise) return (k, a) => (k === 'addListener'
      ? Promise.resolve(c.nativeCallback('Umbra', 'addListener', { eventName: a[0] }, a[1]))
      : c.nativePromise('Umbra', k, a[0] || {}));
    return null;
  };
  const why = () => {
    const c = window.Capacitor;
    return 'pont Capacitor indisponible — Capacitor : ' + (c ? Object.keys(c).slice(0, 12).join(',') : 'absent') +
      ' | plugins : ' + (c && c.Plugins ? Object.keys(c.Plugins).join(',') || 'aucun' : 'aucun');
  };
  const ready = () => new Promise((res, rej) => {
    const t0 = Date.now();
    const t = () => (bridge() ? res() : Date.now() - t0 > 8000 ? rej(new Error(why())) : setTimeout(t, 50));
    t();
  });
  const quick = ['models', 'device', 'stop', 'battery'];
  const P = new Proxy({}, { get: (_, k) => async (...a) => {
    await ready();
    const r = bridge()(k, a);
    return quick.includes(k)
      ? Promise.race([r, new Promise((_, rej) => setTimeout(() => rej(new Error('le moteur natif ne répond pas (' + k + ')')), 8000))])
      : r;
  } });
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
