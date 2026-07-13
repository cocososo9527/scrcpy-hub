import { app } from 'electron'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'

export interface Session {
  id: string
  name: string
  serial: string
  category: string   // 分类名称，默认 '默认'
  createdAt: number
  updatedAt: number
  // scrcpy 选项
  options: {
    maxResolution?: number
    maxFps?: number
    videoBitRate?: number
    videoCodec?: string
    audioCodec?: string
    audioSource?: string
    stayAwake?: boolean
    turnScreenOff?: boolean
    noAudio?: boolean
    noClipboard?: boolean     // 禁用剪切板同步
    pushTarget?: string
  }
  // 窗口状态
  windowState?: {
    x?: number
    y?: number
    width?: number
    height?: number
    isDetached?: boolean
  }
}

export class SessionStore {
  private filePath: string
  private sessions: Session[] = []

  constructor() {
    const userDataPath = app.getPath('userData')
    this.filePath = join(userDataPath, 'sessions.json')
    this.load()
  }

  /**
   * 从文件加载会话
   */
  private load() {
    try {
      if (existsSync(this.filePath)) {
        const data = readFileSync(this.filePath, 'utf-8')
        this.sessions = JSON.parse(data)
      }
    } catch (err) {
      console.error('Failed to load sessions:', err)
      this.sessions = []
    }
  }

  /**
   * 保存到文件
   */
  private save() {
    try {
      const dir = dirname(this.filePath)
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }
      writeFileSync(this.filePath, JSON.stringify(this.sessions, null, 2), 'utf-8')
    } catch (err) {
      console.error('Failed to save sessions:', err)
    }
  }

  /**
   * 获取所有会话
   */
  getAll(): Session[] {
    return [...this.sessions]
  }

  /**
   * 根据 ID 获取会话
   */
  getById(id: string): Session | undefined {
    return this.sessions.find(s => s.id === id)
  }

  /**
   * 创建新会话
   */
  create(data: Omit<Session, 'id' | 'createdAt' | 'updatedAt'>): Session {
    const session: Session = {
      ...data,
      id: this.generateId(),
      category: data.category || '默认',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    this.sessions.push(session)
    this.save()
    return session
  }

  /**
   * 更新会话
   */
  update(id: string, data: Partial<Session>): Session | null {
    const index = this.sessions.findIndex(s => s.id === id)
    if (index === -1) return null

    this.sessions[index] = {
      ...this.sessions[index],
      ...data,
      id, // 确保 ID 不被修改
      updatedAt: Date.now(),
    }
    this.save()
    return this.sessions[index]
  }

  /**
   * 删除会话
   */
  delete(id: string): boolean {
    const index = this.sessions.findIndex(s => s.id === id)
    if (index === -1) return false

    this.sessions.splice(index, 1)
    this.save()
    return true
  }

  /**
   * 根据设备序列号查找会话
   */
  findBySerial(serial: string): Session[] {
    return this.sessions.filter(s => s.serial === serial)
  }

  /**
   * 重命名分类
   */
  renameCategory(oldName: string, newName: string): boolean {
    let changed = false
    for (const session of this.sessions) {
      if (session.category === oldName) {
        session.category = newName
        changed = true
      }
    }
    if (changed) this.save()
    return changed
  }

  /**
   * 生成唯一 ID
   */
  private generateId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
  }
}
