// Sur Android (Capacitor), expose la même API window.umbra que la version PC.
(() => {
  const C = window.Capacitor;
  if (window.umbra || !C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const P = C.registerPlugin('Umbra');
  window.umbra = {
    models: async () => (await P.models()).files,
    download: (url) => P.download({ url }),
    importFile: async () => ({ ok: false }),
    start: (model, ctx, threads) => P.start({ model, ctx, threads }),
    stop: () => P.stop(),
    sizes: async () => (await P.sizes()).files,
    remove: (name) => P.remove({ name }),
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
