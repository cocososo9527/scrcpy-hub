<template>
  <div class="app-layout">
    <!-- 左侧边栏 -->
    <aside class="sidebar" :style="{ width: sidebarWidth + 'px' }">
      <div class="sidebar-header">
        <div class="logo">
          <el-icon :size="20"><Monitor /></el-icon>
          <span>scrcpy-hub</span>
        </div>
        <el-button text @click="showConnectDialog = true">
          <el-icon><Plus /></el-icon>
        </el-button>
      </div>

      <SessionList
        @connect="handleConnect"
        @edit="handleEditSession"
        @create-session="showSessionEditor = true"
      />
    </aside>

    <!-- 拖拽分割条 -->
    <div class="resize-handle" @mousedown="startResize" />

    <!-- 右侧主区域 -->
    <main class="main-content">
      <!-- 未选中设备时的欢迎页 -->
      <div v-if="!deviceStore.selectedSerial" class="welcome-state">
        <el-icon :size="64" color="var(--text-muted)"><Monitor /></el-icon>
        <h3>scrcpy-hub</h3>
        <p>在左侧选择会话，双击打开设备</p>
      </div>

      <!-- 选中设备后显示内容 -->
      <div v-else class="device-panel">
        <div class="device-panel-header">
          <div class="device-title">
            <el-icon><Cellphone /></el-icon>
            <span>{{ displayTitle }}</span>
          </div>
          <el-button text size="small" @click="deviceStore.clearSelection()">
            <el-icon><Close /></el-icon>
          </el-button>
        </div>
        <div class="device-panel-body">
          <FilePanel :serial="deviceStore.selectedSerial" />
        </div>
      </div>
    </main>

    <!-- 连接设备对话框 -->
    <ConnectDeviceDialog
      v-model="showConnectDialog"
      @connect="handleConnect"
      @connected="handleManualConnected"
    />

    <!-- 会话编辑对话框 -->
    <SessionEditor
      v-model="showSessionEditor"
      :session="editingSession"
      @saved="handleSessionSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { Monitor, Plus, Cellphone, Close } from '@element-plus/icons-vue'
import { ElMessageBox } from 'element-plus'
import SessionList from '../session/SessionList.vue'
import SessionEditor from '../session/SessionEditor.vue'
import ConnectDeviceDialog from '../device/ConnectDeviceDialog.vue'
import FilePanel from '../device/FilePanel.vue'
import { useDeviceStore } from '../../stores/device'
import { useSessionStore } from '../../stores/session'

const deviceStore = useDeviceStore()
const sessionStore = useSessionStore()

const sidebarWidth = ref(280)
const showConnectDialog = ref(false)
const showSessionEditor = ref(false)
const editingSession = ref<any>(null)

// 显示标题：优先显示已保存的会话名称，否则显示设备名
const displayTitle = computed(() => {
  const serial = deviceStore.selectedSerial
  // 查找已保存的会话
  const session = sessionStore.sessions.find(s => s.serial === serial)
  if (session) return session.name
  // 使用设备信息
  const device = deviceStore.selectedDevice
  if (device?.name && device.name !== serial) return device.name
  return serial
})

// 侧边栏拖拽调整宽度
let isResizing = false
let startX = 0
let startWidth = 0

function startResize(e: MouseEvent) {
  isResizing = true
  startX = e.clientX
  startWidth = sidebarWidth.value

  const onMouseMove = (e: MouseEvent) => {
    if (!isResizing) return
    const delta = e.clientX - startX
    sidebarWidth.value = Math.max(200, Math.min(500, startWidth + delta))
  }

  const onMouseUp = () => {
    isResizing = false
    document.removeEventListener('mousemove', onMouseMove)
    document.removeEventListener('mouseup', onMouseUp)
  }

  document.addEventListener('mousemove', onMouseMove)
  document.addEventListener('mouseup', onMouseUp)
}

// 双击设备/会话 → 选中并启动 scrcpy
async function handleConnect(serial: string, options?: any) {
  await deviceStore.connectDevice(serial, options)
}

// 编辑会话
function handleEditSession(session: any) {
  editingSession.value = JSON.parse(JSON.stringify(session))
  showSessionEditor.value = true
}

// 会话保存后
function handleSessionSaved() {
  editingSession.value = null
  sessionStore.loadSessions()
}

// 手动连接成功后提示保存会话
async function handleManualConnected(serial: string) {
  await deviceStore.connectDevice(serial)
  try {
    const { value: sessionName } = await ElMessageBox.prompt(
      '是否将此设备保存为会话？',
      '保存会话',
      {
        inputValue: serial,
        inputPlaceholder: '请输入会话名称',
        confirmButtonText: '保存',
        cancelButtonText: '跳过',
        type: 'info',
      }
    )
    if (sessionName) {
      await sessionStore.createSession({
        name: sessionName,
        serial,
        category: '默认',
        options: {},
      })
      sessionStore.loadSessions()
    }
  } catch {
    // 用户跳过
  }
}

onMounted(() => {
  sessionStore.loadSessions()
  deviceStore.refreshDevices()
  deviceStore.setupDeviceListeners()
})
</script>

<style scoped lang="scss">
.app-layout {
  display: flex;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  position: relative;
}

.sidebar {
  display: flex;
  flex-direction: column;
  background: var(--bg-secondary);
  border-right: 1px solid var(--border-color);
  overflow: hidden;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-color);

  .logo {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 600;
    color: var(--accent);
  }
}

.resize-handle {
  width: 4px;
  cursor: col-resize;
  background: transparent;
  transition: background 0.2s;
  &:hover { background: var(--accent); }
}

.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg-primary);
}

.welcome-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--text-muted);

  h3 {
    margin: 0;
    font-size: 18px;
    color: var(--text-secondary);
  }
  p {
    margin: 0;
    font-size: 14px;
  }
}

.device-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.device-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
}

.device-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
}

.device-panel-body {
  flex: 1;
  overflow: hidden;
}
</style>
