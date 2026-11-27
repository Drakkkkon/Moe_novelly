const { contextBridge, ipcRenderer } = require('electron');
const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
contextBridge.exposeInMainWorld('api', {
  info: call('info'), load: call('load'), save: call('save'), remove: call('remove'),
  saveNow: (p) => ipcRenderer.sendSync('save-now', p),
  pickImages: call('pickImages'), importFile: call('importFile'), exportFile: call('exportFile'),
  auth: call('auth'), signOut: call('signOut'), sync: call('sync'),
  checkUpdate: call('checkUpdate'), installUpdate: call('installUpdate'),
  onUpdate: (fn) => ipcRenderer.on('update', (_e, data) => fn(data))
});
