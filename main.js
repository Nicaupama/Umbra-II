const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const { spawn, execFileSync } = require('child_process');
const { once } = require('events');
const os = require('os'), fs = require('fs'), path = require('path');
let win, srv;
const dir = () => { const d = path.join(app.getPath('userData'), 'models'); fs.mkdirSync(d, { recursive: true }); return d; };
const bin = () => path.join(app.isPackaged ? process.resourcesPath : __dirname, 'bin', process.platform === 'win32' ? 'llama-server.exe' : 'llama-server');
const list = () => fs.readdirSync(dir()).filter(f => f.endsWith('.gguf'));
const stop = () => { if (srv) { srv.kill(); srv = null; } };
// Batterie : niveau, charge, santé (capacité actuelle / d'origine) quand le système la donne.
function battery() {
  try {
    if (process.platform === 'linux') {
      const d = '/sys/class/power_supply/', b = fs.readdirSync(d).find(n => /^BAT/.test(n));
      if (!b) return { present: false };
      const r = f => { try { return fs.readFileSync(d + b + '/' + f, 'utf8').trim(); } catch { return null; } };
      const full = +(r('energy_full') || r('charge_full')), des = +(r('energy_full_design') || r('charge_full_design'));
      return { present: true, level: +r('capacity'), charging: r('status') !== 'Discharging', health: full && des ? Math.round(100 * full / des) : null, tempC: null };
    }
    if (process.platform === 'win32') {
      const ps = `$b=Get-CimInstance Win32_Battery|Select -First 1;if(!$b){'{"present":false}';exit};$f=(Get-CimInstance -Namespace root/wmi -ClassName BatteryFullChargedCapacity -EA 0|Select -First 1).FullChargedCapacity;$d=(Get-CimInstance -Namespace root/wmi -ClassName BatteryStaticData -EA 0|Select -First 1).DesignedCapacity;@{present=$true;level=$b.EstimatedChargeRemaining;charging=($b.BatteryStatus -ne 1);health=$(if($f -and $d){[int](100*$f/$d)}else{$null})}|ConvertTo-Json -Compress`;
      return JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', timeout: 8000 }));
    }
    if (process.platform === 'darwin') {
      const o = execFileSync('pmset', ['-g', 'batt'], { encoding: 'utf8', timeout: 5000 });
      const m = o.match(/(\d+)%;\s*([a-z ]+)/i);
      if (!m) return { present: false };
      let health = null;
      try {
        const s = execFileSync('system_profiler', ['SPPowerDataType'], { encoding: 'utf8', timeout: 10000 }).match(/Maximum Capacity:\s*(\d+)%/);
        if (s) health = +s[1];
      } catch (e) {}
      return { present: true, level: +m[1], charging: !/discharging/i.test(m[2]), health, tempC: null };
    }
  } catch (e) {}
  return { present: false };
}
ipcMain.handle('net:bin', async (_, url) => {
  try {
    if (!/^https?:\/\//.test(url)) return '';
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) return '';
    return 'data:' + (r.headers.get('content-type') || 'image/png') + ';base64,' + Buffer.from(await r.arrayBuffer()).toString('base64');
  } catch { return ''; }
});
ipcMain.handle('net:get', async (_, url) => {
  try {
    if (!/^https?:\/\//.test(url)) return '';
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(9000),
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Accept-Language': 'fr,en;q=0.8' } });
    return r.ok ? (await r.text()).slice(0, 600000) : '';
  } catch { return ''; }
});
const srcFile = () => path.join(app.getPath('userData'), 'sources.json');
const srcDefault = () => path.join(__dirname, 'app', 'sources.json');
const ensureSrc = () => { if (!fs.existsSync(srcFile())) fs.copyFileSync(srcDefault(), srcFile()); return srcFile(); };
ipcMain.handle('sources:get', () => { try { return JSON.parse(fs.readFileSync(ensureSrc(), 'utf8')); } catch (e) { return JSON.parse(fs.readFileSync(srcDefault(), 'utf8')); } });
ipcMain.handle('sources:open', () => shell.openPath(ensureSrc()));
ipcMain.handle('model:list', list);
ipcMain.handle('engine:stop', stop);
ipcMain.handle('device:info', () => {
  const b = battery();
  return { ramGb: Math.round(os.totalmem() / 2 ** 30), cores: os.cpus().length, battery: b, type: b.present ? 'laptop' : 'desktop',
    catalog: JSON.parse(fs.readFileSync(path.join(__dirname, 'catalog.json'), 'utf8')),
    platform: { win32: 'Windows', linux: 'Linux', darwin: 'Mac' }[process.platform] || process.platform };
});
ipcMain.handle('engine:start', (_, model, ctx = 4096, threads = 0) => {
  stop();
  if (!fs.existsSync(bin())) return { ok: false, error: 'llama-server introuvable dans le dossier bin/' };
  srv = spawn(bin(), ['-m', path.join(dir(), model), '--host', '127.0.0.1', '--port', '8080', '-c', String(ctx), ...(threads ? ['-t', String(threads)] : [])], { windowsHide: true });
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
    if (!r.ok) return { ok: false, error: [401, 403, 404].includes(r.status) ? 'lien introuvable ou modèle protégé (HTTP ' + r.status + ')' : 'HTTP ' + r.status };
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
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });
});
app.on('before-quit', stop);
app.on('window-all-closed', () => app.quit());
