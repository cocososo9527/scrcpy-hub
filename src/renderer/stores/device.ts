import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'

export interface DeviceInfo {
  serial: string
  state: string
  model: string
  product: string
  device: string
}

export interface ConnectedDevice {
  serial: string
  name: string
  scrcpyConnected: boolean
  fileConnected: boolean
  error?: string
}

export const useDeviceStore = defineStore('device', () => {
  const onlineDevices = ref<DeviceInfo[]>([])
  const isRefreshing = ref(false)
  const selectedSerial = ref('')
  const connectedDevices = ref<Map<string, ConnectedDevice>>(new Map())

  const selectedDevice = computed(() => {
    const conn = connectedDevices.value.get(selectedSerial.value)
    if (conn) return conn
    const online = onlineDevices.value.find(d => d.serial === selectedSerial.value)
    if (online) return {
      serial: online.serial,
      name: online.model || online.serial,
      scrcpyConnected: false,
      fileConnected: false,
    }
    return null
  })

  // 刷新在线设备列表
  async function refreshDevices() {
    isRefreshing.value = true
    try {
      onlineDevices.value = await window.api.adb.getDevices()
    } catch (err) {
      console.error('Failed to refresh devices:', err)
    } finally {
      isRefreshing.value = false
    }
  }

  // 选中设备并启动连接
  async function connectDevice(serial: string, options?: any) {
    selectedSerial.value = serial

    // 如果已经连接过，不再重复启动
    const existing = connectedDevices.value.get(serial)
    if (existing?.scrcpyConnected) {
      existing.fileConnected = true
      return
    }

    // 创建连接状态
    const device: ConnectedDevice = {
      serial,
      name: serial,
      scrcpyConnected: false,
      fileConnected: false,
    }
    connectedDevices.value.set(serial, device)

    // 根据连接模式构建 scrcpy 参数
    const connectMode = options?.connectMode || 'full' // full | remote | view | files
    const scrcpyOptions: any = {
      serial,
      windowTitle: `scrcpy-hub | ${serial}`,
    }

    // 从 options 中提取 scrcpy 参数
    if (options?.maxResolution) scrcpyOptions.maxResolution = options.maxResolution
    if (options?.maxFps) scrcpyOptions.maxFps = options.maxFps
    if (options?.videoBitRate) scrcpyOptions.videoBitRate = options.videoBitRate
    if (options?.videoCodec) scrcpyOptions.videoCodec = options.videoCodec
    if (options?.stayAwake) scrcpyOptions.stayAwake = options.stayAwake
    if (options?.turnScreenOff) scrcpyOptions.turnScreenOff = options.turnScreenOff
    if (options?.noAudio) scrcpyOptions.noAudio = options.noAudio

    // 剪切板同步（默认开启，配置中关闭时加 --no-clipboard-autosync）
    if (options?.noClipboard) scrcpyOptions.noClipboard = true

    if (connectMode === 'view') {
      // 仅查看画面：禁用控制
      scrcpyOptions.noControl = true
    } else if (connectMode === 'files') {
      // 仅文件传输：不启动 scrcpy 窗口
      device.fileConnected = true
      try {
        const info = await window.api.adb.getDeviceInfo(serial)
        device.name = info['ro.product.model'] || serial
      } catch {}
      return
    }

    // 启动 scrcpy
    try {
      const result = await window.api.scrcpy.start(scrcpyOptions)

      if (result.success) {
        device.scrcpyConnected = true
        // 获取设备名称
        try {
          const info = await window.api.adb.getDeviceInfo(serial)
          device.name = info['ro.product.model'] || serial
        } catch {
          // 保持默认名称
        }
      } else {
        device.error = result.error || '连接失败'
        ElMessage.error(`scrcpy 启动失败: ${device.error}`)
      }
    } catch (err: any) {
      device.error = err.message || '连接失败'
      ElMessage.error(`scrcpy 启动失败: ${device.error}`)
    }

    // 文件传输（ADB 连接）
    device.fileConnected = true
  }

  // 选中设备（不启动 scrcpy，仅切换右侧面板）
  function selectDevice(serial: string) {
    selectedSerial.value = serial
  }

  // 取消选中
  function clearSelection() {
    selectedSerial.value = ''
  }

  // 断开设备
  async function disconnectDevice(serial: string) {
    try {
      await window.api.scrcpy.stop(serial)
    } catch {
      // ignore
    }
    connectedDevices.value.delete(serial)
    if (selectedSerial.value === serial) {
      selectedSerial.value = ''
    }
  }

  // 通过 IP 连接无线设备
  async function connectWireless(address: string): Promise<boolean> {
    try {
      await window.api.adb.connect(address)
      await refreshDevices()
      await connectDevice(address)
      return true
    } catch (err: any) {
      ElMessage.error(`连接失败: ${err.message}`)
      return false
    }
  }

  // 监听设备连接/断开事件
  function setupDeviceListeners() {
    window.api.adb.onDeviceConnected((device: DeviceInfo) => {
      onlineDevices.value.push(device)
      ElMessage.success(`设备已连接: ${device.model || device.serial}`)
    })

    window.api.adb.onDeviceDisconnected((serial: string) => {
      onlineDevices.value = onlineDevices.value.filter(d => d.serial !== serial)
    })

    window.api.scrcpy.onClosed((serial: string, code: number) => {
      const device = connectedDevices.value.get(serial)
      if (device) {
        device.scrcpyConnected = false
        if (code !== 0) {
          device.error = `scrcpy 退出 (code: ${code})`
        }
      }
    })
  }

  return {
    onlineDevices,
    isRefreshing,
    selectedSerial,
    selectedDevice,
    connectedDevices,
    refreshDevices,
    connectDevice,
    selectDevice,
    clearSelection,
    disconnectDevice,
    connectWireless,
    setupDeviceListeners,
  }
})
