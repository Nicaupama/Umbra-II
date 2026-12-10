// Sur Android (Capacitor), expose la même API window.umbra que la version PC.
(() => {
  const C = window.Capacitor;
  if (window.umbra || !C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const P = C.registerPlugin('Umbra');
  window.umbra = {
    models: async () => (await P.models()).files,
    download: (url) => P.download({ url }),
    importFile: async () => ({ ok: false }),
    start: (model, ctx) => P.start({ model, ctx }),
    stop: () => P.stop(),
    onProgress: (cb) => P.addListener('progress', cb),
    device: async () => {
      const { ramGb } = await P.device();
      const catalog = await (await fetch('catalog.json')).json();
      const pick = (catalog.find(m => m.minRam <= ramGb) || catalog[catalog.length - 1]).id;
      return { ramGb, pick, catalog, platform: 'Android' };
    },
  };
})();
