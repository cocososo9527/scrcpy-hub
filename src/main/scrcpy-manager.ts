import { spawn, ChildProcess } from 'child_process'
import { EventEmitter } from 'events'
import { AdbService } from './adb-service'
import { getScrcpyPath } from './binary-path'

export interface ScrcpyOptions {
  serial: string
  maxResolution?: number    // 最大分辨率（如 1024）
  maxFps?: number           // 最大帧率
  videoBitRate?: number     // 视频码率（如 8000000）
  videoCodec?: string       // 视频编码器（h264/h265/av1）
  audioCodec?: string       // 音频编码器（opus/aac/flac/raw）
  audioSource?: string      // 音频源（output/mic/playback）
  stayAwake?: boolean       // 保持唤醒
  turnScreenOff?: boolean   // 关闭设备屏幕
  windowTitle?: string      // 窗口标题
  pushTarget?: string       // 文件推送目标目录
  noAudio?: boolean         // 禁用音频
  noControl?: boolean       // 仅查看画面（禁用键鼠控制）
  noClipboard?: boolean     // 禁用剪切板同步
  crop?: string             // 画面裁剪 (width:height:x:y)
  lockVideoOrientation?: number  // 锁定视频方向
}

export interface ScrcpyInstance {
  serial: string
  process: ChildProcess
  options: ScrcpyOptions
  startTime: number
  windowTitle: string
}

export class ScrcpyManager extends EventEmitter {
  private instances: Map<string, ScrcpyInstance> = new Map()
  private adbService: AdbService

  constructor(adbService: AdbService) {
    super()
    this.adbService = adbService
  }

  /**
   * 启动 scrcpy 实例
   */
  start(options: ScrcpyOptions): ScrcpyInstance {
    if (this.instances.has(options.serial)) {
      throw new Error(`scrcpy already running for device ${options.serial}`)
    }

    const args = this.buildArgs(options)
    const scrcpyPath = getScrcpyPath()
    const proc = spawn(scrcpyPath, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    const windowTitle = options.windowTitle || `scrcpy-hub | ${options.serial}`

    const instance: ScrcpyInstance = {
      serial: options.serial,
      process: proc,
      options,
      startTime: Date.now(),
      windowTitle,
    }

    proc.stdout?.on('data', (data) => {
      console.log(`[scrcpy:${options.serial}] ${data}`)
      this.emit('stdout', options.serial, data.toString())
    })

    proc.stderr?.on('data', (data) => {
      console.error(`[scrcpy:${options.serial}] ${data}`)
      this.emit('stderr', options.serial, data.toString())
    })

    proc.on('close', (code) => {
      console.log(`scrcpy for ${options.serial} exited with code ${code}`)
      this.instances.delete(options.serial)
      this.emit('closed', options.serial, code)
    })

    proc.on('error', (err) => {
      console.error(`scrcpy error for ${options.serial}:`, err)
      this.instances.delete(options.serial)
      this.emit('error', options.serial, err)
    })

    this.instances.set(options.serial, instance)
    this.emit('started', options.serial)
    return instance
  }

  /**
   * 停止指定设备的 scrcpy
   */
  stop(serial: string): boolean {
    const instance = this.instances.get(serial)
    if (!instance) return false

    instance.process.kill()
    this.instances.delete(serial)
    return true
  }

  /**
   * 停止所有 scrcpy 实例
   */
  killAll() {
    for (const [serial, instance] of this.instances) {
      try {
        instance.process.kill()
      } catch (err) {
        console.error(`Failed to kill scrcpy for ${serial}:`, err)
      }
    }
    this.instances.clear()
  }

  /**
   * 获取正在运行的实例列表
   */
  getRunning(): ScrcpyInstance[] {
    return Array.from(this.instances.values())
  }

  /**
   * 检查某个设备是否在运行
   */
  isRunning(serial: string): boolean {
    return this.instances.has(serial)
  }

  /**
   * 构建 scrcpy 命令行参数
   */
  private buildArgs(options: ScrcpyOptions): string[] {
    const args: string[] = []

    // 设备序列号
    args.push('-s', options.serial)

    // 分辨率
    if (options.maxResolution) {
      args.push('--max-size', String(options.maxResolution))
    }

    // 帧率
    if (options.maxFps) {
      args.push('--max-fps', String(options.maxFps))
    }

    // 视频码率
    if (options.videoBitRate) {
      args.push('--video-bit-rate', String(options.videoBitRate))
    }

    // 视频编码器
    if (options.videoCodec) {
      args.push('--video-codec', options.videoCodec)
    }

    // 音频编码器
    if (options.audioCodec) {
      args.push('--audio-codec', options.audioCodec)
    }

    // 音频源
    if (options.audioSource) {
      args.push('--audio-source', options.audioSource)
    }

    // 禁用音频
    if (options.noAudio) {
      args.push('--no-audio')
    }

    // 仅查看画面（禁用控制）
    if (options.noControl) {
      args.push('--no-control')
    }

    // 禁用剪切板同步
    if (options.noClipboard) {
      args.push('--no-clipboard-autosync')
    }

    // 保持唤醒
    if (options.stayAwake) {
      args.push('--stay-awake')
    }

    // 关闭设备屏幕
    if (options.turnScreenOff) {
      args.push('--turn-screen-off')
    }

    // 窗口标题
    if (options.windowTitle) {
      args.push('--window-title', options.windowTitle)
    }

    // 文件推送目标
    if (options.pushTarget) {
      args.push('--push-target', options.pushTarget)
    }

    // 画面裁剪
    if (options.crop) {
      args.push('--crop', options.crop)
    }

    // 锁定视频方向
    if (options.lockVideoOrientation !== undefined) {
      args.push('--lock-video-orientation', String(options.lockVideoOrientation))
    }

    return args
  }
}
