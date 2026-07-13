import { contextBridge, ipcRenderer } from 'electron'

// 暴露给渲染进程的 API
const api = {
  // ========== ADB ==========
  adb: {
    getDevices: () => ipcRenderer.invoke('adb:get-devices'),
    connect: (address: string) => ipcRenderer.invoke('adb:connect', address),
    pair: (address: string, pairingCode: string) => ipcRenderer.invoke('adb:pair', address, pairingCode),
    getDeviceInfo: (serial: string) => ipcRenderer.invoke('adb:get-device-info', serial),
    listFiles: (serial: string, path: string) => ipcRenderer.invoke('adb:list-files', serial, path),
    pushFile: (localPath: string, remotePath: string, serial: string) =>
      ipcRenderer.invoke('adb:push-file', localPath, remotePath, serial),
    pullFile: (remotePath: string, localPath: string, serial: string) =>
      ipcRenderer.invoke('adb:pull-file', remotePath, localPath, serial),
    installApk: (localPath: string, serial: string) =>
      ipcRenderer.invoke('adb:install-apk', localPath, serial),
    mkdir: (serial: string, remotePath: string) =>
      ipcRenderer.invoke('adb:mkdir', serial, remotePath),
    deleteFile: (serial: string, remotePath: string) =>
      ipcRenderer.invoke('adb:delete-file', serial, remotePath),
    renameFile: (serial: string, oldPath: string, newName: string) =>
      ipcRenderer.invoke('adb:rename-file', serial, oldPath, newName),
    onDeviceConnected: (callback: (device: any) => void) => {
      ipcRenderer.on('adb:device-connected', (_, device) => callback(device))
    },
    onDeviceDisconnected: (callback: (serial: string) => void) => {
      ipcRenderer.on('adb:device-disconnected', (_, serial) => callback(serial))
    },
    onTransferProgress: (callback: (data: { serial: string; direction: string; progress: number }) => void) => {
      ipcRenderer.on('adb:transfer-progress', (_, data) => callback(data))
    },
  },

  // ========== scrcpy ==========
  scrcpy: {
    start: (options: any) => ipcRenderer.invoke('scrcpy:start', options),
    stop: (serial: string) => ipcRenderer.invoke('scrcpy:stop', serial),
    getRunning: () => ipcRenderer.invoke('scrcpy:get-running'),
    findWindow: (title: string) => ipcRenderer.invoke('scrcpy:find-window', title),
    embedWindow: (parentHandle: number, childHandle: number) =>
      ipcRenderer.invoke('scrcpy:embed-window', parentHandle, childHandle),
    resizeWindow: (childHandle: number, x: number, y: number, w: number, h: number) =>
      ipcRenderer.invoke('scrcpy:resize-window', childHandle, x, y, w, h),
    detachWindow: (childHandle: number) => ipcRenderer.invoke('scrcpy:detach-window', childHandle),
    onClosed: (callback: (serial: string, code: number) => void) => {
      ipcRenderer.on('scrcpy:closed', (_, serial, code) => callback(serial, code))
    },
    onError: (callback: (serial: string, message: string) => void) => {
      ipcRenderer.on('scrcpy:error', (_, serial, message) => callback(serial, message))
    },
  },

  // ========== 会话 ==========
  session: {
    getAll: () => ipcRenderer.invoke('session:get-all'),
    create: (data: any) => ipcRenderer.invoke('session:create', data),
    update: (id: string, data: any) => ipcRenderer.invoke('session:update', id, data),
    delete: (id: string) => ipcRenderer.invoke('session:delete', id),
    renameCategory: (oldName: string, newName: string) =>
      ipcRenderer.invoke('session:rename-category', oldName, newName),
  },

  // ========== 对话框 ==========
  dialog: {
    openFile: (options?: any) => ipcRenderer.invoke('dialog:open-file', options),
    openDirectory: () => ipcRenderer.invoke('dialog:open-directory'),
  },

  // ========== 本地文件 ==========
  fs: {
    getDesktopPath: () => ipcRenderer.invoke('fs:get-desktop-path'),
    listFiles: (dirPath: string) => ipcRenderer.invoke('fs:list-files', dirPath),
    mkdir: (dirPath: string) => ipcRenderer.invoke('fs:mkdir', dirPath),
    delete: (filePath: string) => ipcRenderer.invoke('fs:delete', filePath),
    rename: (oldPath: string, newName: string) => ipcRenderer.invoke('fs:rename', oldPath, newName),
  },

  // ========== 窗口管理 ==========
  window: {
    openDevice: (serial: string, options?: any) =>
      ipcRenderer.invoke('window:open-device', serial, options),
    closeDevice: (serial: string) =>
      ipcRenderer.invoke('window:close-device', serial),
    listDevices: () => ipcRenderer.invoke('window:list-devices'),
  },
}

contextBridge.exposeInMainWorld('api', api)

// 类型声明
export type ElectronApi = typeof api
