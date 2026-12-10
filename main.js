const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { spawn } = require('child_process');
const { once } = require('events');
const os = require('os'), fs = require('fs'), path = require('path');
let win, srv;
const dir = () => { const d = path.join(app.getPath('userData'), 'models'); fs.mkdirSync(d, { recursive: true }); return d; };
const bin = () => path.join(app.isPackaged ? process.resourcesPath : __dirname, 'bin', process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
const list = () => fs.readdirSync(dir()).filter(f => f.endsWith('.gguf'));
const stop = () => { if (srv) { srv.kill(); srv = null; } };
ipcMain.handle('model:list', list);
ipcMain.handle('engine:stop', stop);
ipcMain.handle('device:info', () => {
  const ramGb = Math.round(os.totalmem() / 2 ** 30);
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'catalog.json'), 'utf8'));
  const pick = (catalog.find(m => m.minRam <= ramGb) || catalog[catalog.length - 1]).id;
  return { ramGb, pick, catalog, platform: { win32: 'Windows', linux: 'Linux', darwin: 'Mac' }[process.platform] || process.platform };
});
ipcMain.handle('engine:start', (_, model, ctx = 4096) => {
  stop();
  if (!fs.existsSync(bin())) return { ok: false, error: 'llama-server introuvable dans le dossier bin/' };
  srv = spawn(bin(), ['-m', path.join(dir(), model), '--host', '127.0.0.1', '--port', '8080', '-c', String(ctx)], { windowsHide: true });
  srv.on('exit', () => { srv = null; });
  return { ok: true };
});
ipcMain.handle('model:import', async () => {
  const r = await dialog.showOpenDialog(win, { filters: [{ name: 'GGUF', extensions: ['gguf'] }], properties: ['openFile'] });
  if (r.canceled) return { ok: false };
  const name = path.basename(r.filePaths[0]);
  fs.copyFileSync(r.filePaths[0], path.join(dir(), name));
  return { ok: true, name };
});
// Téléchargement avec reprise (Range) : relancer continue le fichier .part
ipcMain.handle('model:download', async (_, url) => {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop());
    if (!name.endsWith('.gguf')) return { ok: false, error: "L'URL doit pointer vers un fichier .gguf" };
    const tmp = path.join(dir(), name + '.part');
    const have = fs.existsSync(tmp) ? fs.statSync(tmp).size : 0;
    const r = await fetch(url, { headers: have ? { Range: 'bytes=' + have + '-' } : {} });
    if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
    const resumed = r.status === 206, start = resumed ? have : 0;
    const total = start + (+r.headers.get('content-length') || 0);
    const f = fs.createWriteStream(tmp, { flags: resumed ? 'a' : 'w' }), rd = r.body.getReader();
    let got = start;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      if (!f.write(value)) await once(f, 'drain');
      got += value.length;
      win.webContents.send('model:progress', { name, got, total });
    }
    await new Promise(res => f.end(res));
    fs.renameSync(tmp, path.join(dir(), name));
    return { ok: true, name };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
});
app.whenReady().then(() => {
  win = new BrowserWindow({ width: 1180, height: 780, backgroundColor: '#060d10', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true } });
  win.loadFile('app/index.html');
});
app.on('before-quit', stop);
app.on('window-all-closed', () => app.quit());
