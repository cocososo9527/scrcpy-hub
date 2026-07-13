import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface Session {
  id: string
  name: string
  serial: string
  category: string
  createdAt: number
  updatedAt: number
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
    noClipboard?: boolean
    pushTarget?: string
  }
  windowState?: {
    x?: number
    y?: number
    width?: number
    height?: number
    isDetached?: boolean
  }
}

export const useSessionStore = defineStore('session', () => {
  const sessions = ref<Session[]>([])
  const loading = ref(false)

  async function loadSessions() {
    loading.value = true
    try {
      sessions.value = await window.api.session.getAll()
    } catch (err) {
      console.error('Failed to load sessions:', err)
    } finally {
      loading.value = false
    }
  }

  async function createSession(data: Omit<Session, 'id' | 'createdAt' | 'updatedAt'>) {
    const session = await window.api.session.create(data)
    sessions.value.push(session)
    return session
  }

  async function updateSession(id: string, data: Partial<Session>) {
    const updated = await window.api.session.update(id, data)
    if (updated) {
      const index = sessions.value.findIndex(s => s.id === id)
      if (index !== -1) {
        sessions.value[index] = updated
      }
    }
    return updated
  }

  async function deleteSession(id: string) {
    const success = await window.api.session.delete(id)
    if (success) {
      sessions.value = sessions.value.filter(s => s.id !== id)
    }
    return success
  }

  async function renameCategory(oldName: string, newName: string) {
    const success = await window.api.session.renameCategory(oldName, newName)
    if (success) {
      sessions.value.forEach(s => {
        if (s.category === oldName) s.category = newName
      })
    }
    return success
  }

  return {
    sessions,
    loading,
    loadSessions,
    createSession,
    updateSession,
    deleteSession,
    renameCategory,
  }
})
