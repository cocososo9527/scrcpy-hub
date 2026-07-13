import { app, BrowserWindow, ipcMain, Menu } from 'electron'
import { resolve } from 'path'
import { AdbService } from './adb-service'
import { ScrcpyManager } from './scrcpy-manager'
import { SessionStore } from './session-store'
import { WindowManager } from './window-manager'
import { registerIpcHandlers } from './ipc-handlers'

let mainWindow: BrowserWindow | null = null
let adbService: AdbService
let scrcpyManager: ScrcpyManager
let sessionStore: SessionStore
let windowManager: WindowManager

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'scrcpy-hub',
    icon: resolve(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: resolve(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  // 开发环境加载 Vite dev server，生产环境加载打包后的文件
  if (process.env.NODE_ENV === 'development' || process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(resolve(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  return mainWindow
}

app.whenReady().then(() => {
  // 隐藏菜单栏
  Menu.setApplicationMenu(null)

  // 初始化服务
  sessionStore = new SessionStore()
  adbService = new AdbService()
  scrcpyManager = new ScrcpyManager(adbService)
  windowManager = new WindowManager()

  createMainWindow()

  // 注册 IPC 处理器
  registerIpcHandlers(
    mainWindow!,
    adbService,
    scrcpyManager,
    sessionStore,
    windowManager,
    process.env.VITE_DEV_SERVER_URL
  )

  // 启动设备监听
  adbService.startDeviceTracking()
})

app.on('window-all-closed', () => {
  // 关闭所有 scrcpy 进程
  scrcpyManager?.killAll()
  adbService?.stopDeviceTracking()
  app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow()
  }
})
