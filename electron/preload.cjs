// Pont minimal et explicite entre la page et le processus principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('companion', {
  getPack: () => ipcRenderer.invoke('pack:get'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  onSettings: (fn) => ipcRenderer.on('settings', (_e, s) => fn(s)),
  getPlace: () => ipcRenderer.invoke('place:get'),
  savePlace: (cx) => ipcRenderer.send('place:save', cx),
  onPlaceReset: (fn) => ipcRenderer.on('place:reset', () => fn()),
  onReminder: (fn) => ipcRenderer.on('reminder:show', (_e, r) => fn(r)),
  answerReminder: (key, action) => ipcRenderer.send('reminder:answer', { key, action }),
  getReminders: () => ipcRenderer.invoke('reminders:get'),
  saveReminders: (config) => ipcRenderer.invoke('reminders:save', config),
  setOverCharacter: (over) => ipcRenderer.send('mouse:over-character', over),
  dragStart: (pos) => ipcRenderer.send('drag:start', pos),
  dragMove: (pos) => ipcRenderer.send('drag:move', pos),
  dragEnd: () => ipcRenderer.send('drag:end'),
});
