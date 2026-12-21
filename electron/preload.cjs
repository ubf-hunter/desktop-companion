// Pont minimal et explicite entre la page et le processus principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('companion', {
  getPack: () => ipcRenderer.invoke('pack:get'),
  setOverCharacter: (over) => ipcRenderer.send('mouse:over-character', over),
  dragStart: (pos) => ipcRenderer.send('drag:start', pos),
  dragMove: (pos) => ipcRenderer.send('drag:move', pos),
  dragEnd: () => ipcRenderer.send('drag:end'),
});
