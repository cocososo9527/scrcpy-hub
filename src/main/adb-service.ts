import { exec, spawn, ChildProcess } from 'child_process'
import { EventEmitter } from 'events'
import { getAdbPath } from './binary-path'

export interface DeviceInfo {
  serial: string
  state: string
  model: string
  product: string
  device: string
  transportId: string
}

export class AdbService extends EventEmitter {
  private trackingProcess: ChildProcess | null = null
  private devices: Map<string, DeviceInfo> = new Map()

  /**
   * 执行 adb 命令
   */
  exec(command: string, serial?: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const adbPath = getAdbPath()
      const serialFlag = serial ? `-s ${serial} ` : ''
      exec(`"${adbPath}" ${serialFlag}${command}`, { timeout: 30000 }, (error, stdout, stderr) => {
        if (error) {
          reject(new Error(`ADB error: ${stderr || error.message}`))
          return
        }
        resolve(stdout.trim())
      })
    })
  }

  /**
   * 获取已连接设备列表
   */
  async getDevices(): Promise<DeviceInfo[]> {
    try {
      const output = await this.exec('devices -l')
      const lines = output.split('\n').filter(line => line.trim() && !line.startsWith('List'))

      const devices: DeviceInfo[] = []
      for (const line of lines) {
        const parts = line.trim().split(/\s+/)
        const serial = parts[0]
        const state = parts[1]

        const info: DeviceInfo = {
          serial,
          state,
          model: '',
          product: '',
          device: '',
          transportId: '',
        }

        // 解析 key:value 对
        for (let i = 2; i < parts.length; i++) {
          const [key, value] = parts[i].split(':')
          if (key === 'model') info.model = value
          else if (key === 'product') info.product = value
          else if (key === 'device') info.device = value
          else if (key === 'transport_id') info.transportId = value
        }

        devices.push(info)
        this.devices.set(serial, info)
      }

      return devices
    } catch (err) {
      console.error('Failed to get devices:', err)
      return []
    }
  }

  /**
   * 获取设备详细信息
   */
  async getDeviceInfo(serial: string): Promise<Record<string, string>> {
    const props = [
      'ro.product.model',
      'ro.product.brand',
      'ro.build.version.release',
      'ro.build.version.sdk',
      'ro.serialno',
    ]

    const result: Record<string, string> = {}
    for (const prop of props) {
      try {
        const value = await this.exec(`shell getprop ${prop}`, serial)
        result[prop] = value
      } catch {
        result[prop] = 'unknown'
      }
    }

    // 获取电量
    try {
      const batteryOutput = await this.exec('shell dumpsys battery', serial)
      const levelMatch = batteryOutput.match(/level:\s*(\d+)/)
      if (levelMatch) result['battery'] = levelMatch[1]
    } catch {
      result['battery'] = 'unknown'
    }

    return result
  }

  /**
   * 列出设备上的文件/目录
   */
  async listFiles(serial: string, path: string): Promise<Array<{ name: string; isDir: boolean; size: number }>> {
    try {
      const output = await this.exec(`shell ls -la "${path}"`, serial)
      const lines = output.split('\n').filter(l => l.trim() && !l.startsWith('total'))

      return lines.map(line => {
        const parts = line.trim().split(/\s+/)
        const isDir = parts[0]?.startsWith('d')
        const size = parseInt(parts[4]) || 0
        const name = parts.slice(7).join(' ') // 处理文件名中有空格的情况
        return { name, isDir, size }
      }).filter(item => item.name && item.name !== '.' && item.name !== '..')
    } catch (err) {
      console.error(`Failed to list files at ${path}:`, err)
      return []
    }
  }

  /**
   * 推送文件到设备
   */
  pushFile(
    localPath: string,
    remotePath: string,
    serial: string,
    onProgress?: (progress: number) => void
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const adbPath = getAdbPath()
      const proc = spawn(adbPath, ['-s', serial, 'push', localPath, remotePath])
      let stderr = ''

      proc.stderr.on('data', (data) => {
        stderr += data.toString()
        // 解析进度 "XX%  (xxx/yyy)"
        const match = data.toString().match(/(\d+)%/)
        if (match && onProgress) {
          onProgress(parseInt(match[1]))
        }
      })

      proc.on('close', (code) => {
        if (code === 0) resolve()
        else reject(new Error(`Push failed: ${stderr}`))
      })
    })
  }

  /**
   * 从设备拉取文件
   */
  pullFile(
    remotePath: string,
    localPath: string,
    serial: string,
    onProgress?: (progress: number) => void
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const adbPath = getAdbPath()
      const proc = spawn(adbPath, ['-s', serial, 'pull', remotePath, localPath])
      let stderr = ''

      proc.stderr.on('data', (data) => {
        stderr += data.toString()
        const match = data.toString().match(/(\d+)%/)
        if (match && onProgress) {
          onProgress(parseInt(match[1]))
        }
      })

      proc.on('close', (code) => {
        if (code === 0) resolve()
        else reject(new Error(`Pull failed: ${stderr}`))
      })
    })
  }

  /**
   * 安装 APK
   */
  async installApk(localPath: string, serial: string): Promise<string> {
    return this.exec(`install "${localPath}"`, serial)
  }

  /**
   * 通过 IP:端口 连接无线设备
   * @param address 设备地址，如 192.168.1.100:5555
   */
  async connect(address: string): Promise<string> {
    return this.exec(`connect ${address}`)
  }

  /**
   * 配对无线设备
   * @param address 配对地址，如 192.168.1.100:37123
   * @param pairingCode 6位配对码
   */
  async pair(address: string, pairingCode: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const adbPath = getAdbPath()
      const proc = spawn(adbPath, ['pair', address], {
        stdio: ['pipe', 'pipe', 'pipe'],
      })

      let stdout = ''
      let stderr = ''

      proc.stdout?.on('data', (data) => {
        stdout += data.toString()
        // 当 adb 提示输入配对码时，写入配对码
        if (data.toString().includes('Enter pairing code')) {
          proc.stdin?.write(pairingCode + '\n')
          proc.stdin?.end()
        }
      })

      proc.stderr?.on('data', (data) => {
        stderr += data.toString()
      })

      proc.on('close', (code) => {
        if (code === 0) {
          resolve(stdout.trim())
        } else {
          reject(new Error(stderr || stdout || `adb pair failed with code ${code}`))
        }
      })

      proc.on('error', (err) => {
        reject(err)
      })

      // 超时处理
      setTimeout(() => {
        proc.kill()
        reject(new Error('配对超时'))
      }, 15000)
    })
  }

  /**
   * 在设备上创建目录
   */
  async mkdir(serial: string, remotePath: string): Promise<string> {
    return this.exec(`shell mkdir -p "${remotePath}"`, serial)
  }

  /**
   * 删除设备上的文件或目录
   */
  async deleteFile(serial: string, remotePath: string): Promise<string> {
    return this.exec(`shell rm -rf "${remotePath}"`, serial)
  }

  /**
   * 重命名设备上的文件或目录
   */
  async renameFile(serial: string, oldPath: string, newName: string): Promise<string> {
    const path = require('path')
    const dir = oldPath.substring(0, oldPath.lastIndexOf('/'))
    const newPath = `${dir}/${newName}`
    return this.exec(`shell mv "${oldPath}" "${newPath}"`, serial)
  }

  /**
   * 启动设备跟踪（检测设备插拔）
   */
  startDeviceTracking() {
    // 使用轮询方式检测设备变化
    const poll = async () => {
      try {
        const newDevices = await this.getDevices()
        const currentSerials = new Set(newDevices.map(d => d.serial))
        const oldSerials = new Set(this.devices.keys())

        // 检测新设备
        for (const device of newDevices) {
          if (!oldSerials.has(device.serial)) {
            this.emit('device-connected', device)
          }
        }

        // 检测断开的设备
        for (const serial of oldSerials) {
          if (!currentSerials.has(serial)) {
            this.emit('device-disconnected', serial)
            this.devices.delete(serial)
          }
        }
      } catch (err) {
        console.error('Device tracking error:', err)
      }
    }

    // 每 3 秒轮询一次
    this.trackingProcess = null
    const interval = setInterval(poll, 3000)
    ;(this as any)._trackingInterval = interval
    poll() // 立即执行一次
  }

  /**
   * 停止设备跟踪
   */
  stopDeviceTracking() {
    if ((this as any)._trackingInterval) {
      clearInterval((this as any)._trackingInterval)
    }
    if (this.trackingProcess) {
      this.trackingProcess.kill()
      this.trackingProcess = null
    }
  }
}
