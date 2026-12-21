// Pont minimal et explicite entre la page et le processus principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('companion', {
  getPack: () => ipcRenderer.invoke('pack:get'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  onSettings: (fn) => ipcRenderer.on('settings', (_e, s) => fn(s)),
  wander: () => ipcRenderer.invoke('wander'),
  setOverCharacter: (over) => ipcRenderer.send('mouse:over-character', over),
  dragStart: (pos) => ipcRenderer.send('drag:start', pos),
  dragMove: (pos) => ipcRenderer.send('drag:move', pos),
  dragEnd: () => ipcRenderer.send('drag:end'),
});
