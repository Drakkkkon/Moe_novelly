const { app, BrowserWindow, ipcMain, dialog, net, safeStorage, Menu, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { createStore } = require('./store');
const { createCloud } = require('./cloud');

if (process.env.NOVELLY_DATA) app.setPath('userData', process.env.NOVELLY_DATA); // для тестов
let win = null, updater = null, manualCheck = false;

if (!app.requestSingleInstanceLock()) app.quit();
else app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const seal = (text) => (safeStorage.isEncryptionAvailable() ? 'e:' + safeStorage.encryptString(text).toString('base64') : 'p:' + text);
const open = (v) => (v.startsWith('e:') ? safeStorage.decryptString(Buffer.from(v.slice(2), 'base64')) : v.slice(2));

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 840, minWidth: 1000, minHeight: 640, title: 'Мое_новеллы', backgroundColor: '#17141f',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

const tell = (text, ready) => { if (win) win.webContents.send('update', { text, ready: !!ready }); };

/* Обновление из GitHub Releases. */
function setupUpdater() {
  if (!app.isPackaged) return;
  updater = require('electron-updater').autoUpdater;
  updater.autoDownload = true;
  updater.on('update-available', (i) => tell('Скачивается версия ' + i.version + '…'));
  updater.on('download-progress', (p) => tell('Скачивается обновление: ' + Math.round(p.percent) + '%'));
  updater.on('update-downloaded', (i) => tell('Готова версия ' + i.version, true));
  updater.on('update-not-available', () => { if (manualCheck) tell('У вас последняя версия.'); });
  updater.on('error', () => { if (manualCheck) tell('Не удалось проверить обновления. Проверьте интернет.'); });
  const check = () => { manualCheck = false; updater.checkForUpdates().catch(() => {}); };
  setTimeout(check, 4000);
  setInterval(check, 6 * 3600 * 1000);
}

function register(store, cloud) {
  const handle = (name, fn) => ipcMain.handle(name, async (_e, ...args) => {
    try { return await fn(...args); } catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('info', () => ({ version: app.getVersion(), account: cloud.account() }));
  ipcMain.handle('load', () => store.list());
  const keepOwner = (p) => { const old = store.get(p.id); if (!p.owner && old && old.owner) p.owner = old.owner; return p; };
  handle('save', (p) => { store.save(keepOwner(p)); return { ok: true }; });
  ipcMain.on('save-now', (e, p) => { try { store.save(keepOwner(p)); } catch (err) { console.error(err); } e.returnValue = true; });
  handle('remove', (id) => { store.remove(id); return { ok: true }; });

  handle('pickImages', async (type) => {
    const r = await dialog.showOpenDialog(win, {
      title: type === 'bg' ? 'Выберите фон' : 'Выберите персонажа', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Картинки', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
    });
    const files = r.canceled ? [] : r.filePaths.slice(0, 20).map((f) => {
      if (fs.statSync(f).size > 25 * 1024 * 1024) throw new Error('Картинка больше 25 МБ: ' + path.basename(f));
      const ext = path.extname(f).slice(1).toLowerCase();
      const mime = ext === 'jpg' ? 'jpeg' : ext;
      return { name: path.basename(f, path.extname(f)), dataUrl: 'data:image/' + mime + ';base64,' + fs.readFileSync(f).toString('base64') };
    });
    return { ok: true, files };
  });
  handle('importFile', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Новелла', extensions: ['novella', 'json'] }] });
    if (r.canceled) return { ok: true, data: null };
    if (fs.statSync(r.filePaths[0]).size > 60 * 1024 * 1024) throw new Error('Файл слишком большой.');
    try { return { ok: true, data: JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')) }; }
    catch (e) { throw new Error('Это не файл новеллы'); }
  });
  handle('exportFile', async (p) => {
    const name = String(p.name).replace(/[\\/:*?"<>|]/g, '_') || 'novella';
    const r = await dialog.showSaveDialog(win, { defaultPath: name + '.novella', filters: [{ name: 'Новелла', extensions: ['novella'] }] });
    if (!r.canceled) fs.writeFileSync(r.filePath, JSON.stringify(Object.assign({}, p, { owner: null })));
    return { ok: true };
  });

  handle('auth', async (action, email, password) => ({ ok: true, account: await cloud.auth(action, email, password) }));
  handle('signOut', () => { cloud.signOut(); return { ok: true }; });
  handle('sync', async () => Object.assign({ ok: true }, await cloud.sync()));

  handle('checkUpdate', () => {
    if (!updater) { tell('Проверка обновлений работает в установленной программе.'); return { ok: true }; }
    manualCheck = true; tell('Проверяю обновления…');
    updater.checkForUpdates().catch(() => {});
    return { ok: true };
  });
  handle('installUpdate', () => { if (updater) updater.quitAndInstall(true, true); return { ok: true }; });
}

app.whenReady().then(() => {
  const store = createStore(app.getPath('userData'));
  const config = process.env.NOVELLY_CONFIG && !app.isPackaged ? JSON.parse(process.env.NOVELLY_CONFIG) : undefined; // подмена сервера в тестах
  const cloud = createCloud({ store, fetch: (u, o) => net.fetch(u, o), seal, open, config });
  register(store, cloud);
  createWindow();
  setupUpdater();
});
app.on('window-all-closed', () => app.quit());
