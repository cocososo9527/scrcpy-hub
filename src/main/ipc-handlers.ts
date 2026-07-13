import { BrowserWindow, ipcMain, dialog, app } from 'electron'
import { AdbService } from './adb-service'
import { ScrcpyManager, ScrcpyOptions } from './scrcpy-manager'
import { SessionStore, Session } from './session-store'
import { WindowManager } from './window-manager'

export function registerIpcHandlers(
  mainWindow: BrowserWindow,
  adbService: AdbService,
  scrcpyManager: ScrcpyManager,
  sessionStore: SessionStore,
  windowManager: WindowManager,
  devServerUrl?: string
) {
  // ========== 本地文件相关 ==========

  // 获取桌面路径
  ipcMain.handle('fs:get-desktop-path', async () => {
    return app.getPath('desktop')
  })

  // 创建本地文件夹
  ipcMain.handle('fs:mkdir', async (_, dirPath: string) => {
    const fs = require('fs')
    try {
      fs.mkdirSync(dirPath, { recursive: true })
      return true
    } catch (err: any) {
      throw new Error(err.message)
    }
  })

  // 删除本地文件/文件夹
  ipcMain.handle('fs:delete', async (_, filePath: string) => {
    const fs = require('fs')
    try {
      const stat = fs.statSync(filePath)
      if (stat.isDirectory()) {
        fs.rmSync(filePath, { recursive: true, force: true })
      } else {
        fs.unlinkSync(filePath)
      }
      return true
    } catch (err: any) {
      throw new Error(err.message)
    }
  })

  // 重命名本地文件/文件夹
  ipcMain.handle('fs:rename', async (_, oldPath: string, newName: string) => {
    const fs = require('fs')
    const path = require('path')
    try {
      const dir = path.dirname(oldPath)
      const newPath = path.join(dir, newName)
      fs.renameSync(oldPath, newPath)
      return true
    } catch (err: any) {
      throw new Error(err.message)
    }
  })

  // 列出本地文件
  ipcMain.handle('fs:list-files', async (_, dirPath: string) => {
    const fs = require('fs')
    const path = require('path')
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true })
      const result: Array<{ name: string; isDir: boolean; size: number }> = []
      for (const e of entries) {
        if (e.name.startsWith('.')) continue
        const isDir = e.isDirectory()
        let size = 0
        if (!isDir) {
          try {
            size = fs.statSync(path.join(dirPath, e.name)).size
          } catch {
            size = 0
          }
        }
        result.push({ name: e.name, isDir, size })
      }
      result.sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
        return a.name.localeCompare(b.name)
      })
      return result
    } catch (err: any) {
      console.error('fs:list-files error:', err)
      return []
    }
  })

  // ========== 设备相关 ==========

  // 获取设备列表
  ipcMain.handle('adb:get-devices', async () => {
    return adbService.getDevices()
  })

  // 通过 IP:端口 连接无线设备
  ipcMain.handle('adb:connect', async (_, address: string) => {
    return adbService.connect(address)
  })

  // 配对无线设备
  ipcMain.handle('adb:pair', async (_, address: string, pairingCode: string) => {
    return adbService.pair(address, pairingCode)
  })

  // 获取设备详细信息
  ipcMain.handle('adb:get-device-info', async (_, serial: string) => {
    return adbService.getDeviceInfo(serial)
  })

  // 列出设备文件
  ipcMain.handle('adb:list-files', async (_, serial: string, path: string) => {
    return adbService.listFiles(serial, path)
  })

  // 创建设备目录
  ipcMain.handle('adb:mkdir', async (_, serial: string, remotePath: string) => {
    return adbService.mkdir(serial, remotePath)
  })

  // 删除设备文件
  ipcMain.handle('adb:delete-file', async (_, serial: string, remotePath: string) => {
    return adbService.deleteFile(serial, remotePath)
  })

  // 重命名设备文件
  ipcMain.handle('adb:rename-file', async (_, serial: string, oldPath: string, newName: string) => {
    return adbService.renameFile(serial, oldPath, newName)
  })

  // 推送文件到设备
  ipcMain.handle('adb:push-file', async (_, localPath: string, remotePath: string, serial: string) => {
    return new Promise((resolve, reject) => {
      adbService.pushFile(localPath, remotePath, serial, (progress) => {
        mainWindow.webContents.send('adb:transfer-progress', { serial, direction: 'push', progress })
      }).then(resolve).catch(reject)
    })
  })

  // 从设备拉取文件
  ipcMain.handle('adb:pull-file', async (_, remotePath: string, localPath: string, serial: string) => {
    return new Promise((resolve, reject) => {
      adbService.pullFile(remotePath, localPath, serial, (progress) => {
        mainWindow.webContents.send('adb:transfer-progress', { serial, direction: 'pull', progress })
      }).then(resolve).catch(reject)
    })
  })

  // 安装 APK
  ipcMain.handle('adb:install-apk', async (_, localPath: string, serial: string) => {
    return adbService.installApk(localPath, serial)
  })

  // 选择本地文件
  ipcMain.handle('dialog:open-file', async (_, options?: { filters?: Array<{ name: string; extensions: string[] }> }) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections'],
      filters: options?.filters,
    })
    return result.filePaths
  })

  // 选择本地目录
  ipcMain.handle('dialog:open-directory', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
    })
    return result.filePaths[0]
  })

  // ========== scrcpy 相关 ==========

  // 启动 scrcpy
  ipcMain.handle('scrcpy:start', async (_, options: ScrcpyOptions) => {
    try {
      const instance = scrcpyManager.start(options)
      return { success: true, serial: instance.serial }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // 停止 scrcpy
  ipcMain.handle('scrcpy:stop', async (_, serial: string) => {
    return scrcpyManager.stop(serial)
  })

  // 获取运行中的 scrcpy 实例
  ipcMain.handle('scrcpy:get-running', async () => {
    return scrcpyManager.getRunning().map(i => ({
      serial: i.serial,
      startTime: i.startTime,
      windowTitle: i.windowTitle,
      options: i.options,
    }))
  })

  // 查找 scrcpy 窗口句柄
  ipcMain.handle('scrcpy:find-window', async (_, title: string) => {
    return windowManager.findScrcpyWindow(title)
  })

  // 嵌入 scrcpy 窗口
  ipcMain.handle('scrcpy:embed-window', async (_, parentHandle: number, childHandle: number) => {
    return windowManager.embedWindow(parentHandle, childHandle)
  })

  // 调整嵌入窗口大小
  ipcMain.handle('scrcpy:resize-window', async (_, childHandle: number, x: number, y: number, w: number, h: number) => {
    return windowManager.resizeEmbeddedWindow(childHandle, x, y, w, h)
  })

  // 脱离窗口
  ipcMain.handle('scrcpy:detach-window', async (_, childHandle: number) => {
    return windowManager.detachWindow(childHandle)
  })

  // ========== 会话相关 ==========

  // 获取所有会话
  ipcMain.handle('session:get-all', async () => {
    return sessionStore.getAll()
  })

  // 创建会话
  ipcMain.handle('session:create', async (_, data: Omit<Session, 'id' | 'createdAt' | 'updatedAt'>) => {
    return sessionStore.create(data)
  })

  // 更新会话
  ipcMain.handle('session:update', async (_, id: string, data: Partial<Session>) => {
    return sessionStore.update(id, data)
  })

  // 删除会话
  ipcMain.handle('session:delete', async (_, id: string) => {
    return sessionStore.delete(id)
  })

  // 重命名分类
  ipcMain.handle('session:rename-category', async (_, oldName: string, newName: string) => {
    return sessionStore.renameCategory(oldName, newName)
  })

  // ========== 设备窗口相关 ==========

  // 打开设备窗口
  ipcMain.handle('window:open-device', async (_, serial: string, options?: any) => {
    const win = windowManager.createDeviceWindow(serial, {
      devServerUrl,
      deviceName: options?.deviceName,
    })
    return { serial, windowId: win.id }
  })

  // 关闭设备窗口
  ipcMain.handle('window:close-device', async (_, serial: string) => {
    return windowManager.closeDeviceWindow(serial)
  })

  // 获取已打开的设备窗口列表
  ipcMain.handle('window:list-devices', async () => {
    return windowManager.getDeviceWindows()
  })

  // ========== 事件转发 ==========

  // 设备连接事件 — 广播到主窗口和所有设备窗口
  adbService.on('device-connected', (device) => {
    mainWindow.webContents.send('adb:device-connected', device)
  })

  // 设备断开事件
  adbService.on('device-disconnected', (serial) => {
    mainWindow.webContents.send('adb:device-disconnected', serial)
    windowManager.sendToDevice(serial, 'adb:device-disconnected', serial)
  })

  // scrcpy 关闭事件
  scrcpyManager.on('closed', (serial, code) => {
    mainWindow.webContents.send('scrcpy:closed', serial, code)
    windowManager.sendToDevice(serial, 'scrcpy:closed', serial, code)
  })

  // scrcpy 错误事件
  scrcpyManager.on('error', (serial, err) => {
    mainWindow.webContents.send('scrcpy:error', serial, err.message)
    windowManager.sendToDevice(serial, 'scrcpy:error', serial, err.message)
  })
}
