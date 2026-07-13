<template>
  <div class="device-window">
    <!-- 工具栏 -->
    <DeviceToolbar :serial="serial" />

    <!-- 设备屏幕区域 -->
    <div class="screen-area" ref="screenArea">
      <div v-if="!connected" class="connecting-state">
        <el-icon :size="48" class="loading-icon"><Loading /></el-icon>
        <p>正在连接 {{ deviceName }}...</p>
      </div>
      <div v-else-if="error" class="error-state">
        <el-icon :size="48" color="var(--danger)"><WarningFilled /></el-icon>
        <p>连接失败：{{ error }}</p>
        <el-button type="primary" @click="reconnect">重新连接</el-button>
      </div>
      <div v-else class="screen-container" ref="screenContainer">
        <div class="screen-placeholder" v-if="!windowEmbedded">
          <el-icon :size="32"><Monitor /></el-icon>
          <span>等待窗口嵌入...</span>
        </div>
      </div>
    </div>

    <!-- 文件管理面板（可折叠） -->
    <div class="file-panel-wrapper" v-if="showFilePanel">
      <FilePanel :serial="serial" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { Loading, WarningFilled, Monitor } from '@element-plus/icons-vue'
import DeviceToolbar from './components/device/DeviceToolbar.vue'
import FilePanel from './components/device/FilePanel.vue'

// 从 URL 参数获取设备序列号
const urlParams = new URLSearchParams(window.location.search)
const serial = urlParams.get('serial') || ''

const connected = ref(false)
const error = ref('')
const deviceName = ref(serial)
const windowEmbedded = ref(false)
const showFilePanel = ref(false)
const screenArea = ref<HTMLElement>()
const screenContainer = ref<HTMLElement>()

async function connectDevice() {
  if (!serial) {
    error.value = '未指定设备序列号'
    return
  }

  try {
    const result = await window.api.scrcpy.start({
      serial,
      windowTitle: `scrcpy-hub | ${serial}`,
    })

    if (result.success) {
      connected.value = true

      // 获取设备信息
      try {
        const info = await window.api.adb.getDeviceInfo(serial)
        deviceName.value = info['ro.product.model'] || serial
        // 更新窗口标题
        document.title = `scrcpy-hub | ${deviceName.value}`
      } catch {
        // 保持默认名称
      }

      // 尝试嵌入 scrcpy 窗口
      setTimeout(async () => {
        await embedScrcpyWindow()
      }, 1500)
    } else {
      error.value = result.error || '连接失败'
    }
  } catch (err: any) {
    error.value = err.message || '连接失败'
  }
}

async function embedScrcpyWindow() {
  try {
    const windowTitle = `scrcpy-hub | ${serial}`
    const hwnd = await window.api.scrcpy.findWindow(windowTitle)
    if (hwnd) {
      windowEmbedded.value = true
    }
  } catch (err) {
    console.error('Failed to embed window:', err)
  }
}

async function reconnect() {
  error.value = ''
  connected.value = false
  windowEmbedded.value = false
  await connectDevice()
}

// 监听 scrcpy 关闭事件
function onScrcpyClosed(cb: (serial: string, code: number) => void) {
  window.api.scrcpy.onClosed(cb)
}

function onScrcpyError(cb: (serial: string, message: string) => void) {
  window.api.scrcpy.onError(cb)
}

let cleanupFns: Array<() => void> = []

function handleToggleFilePanel() {
  showFilePanel.value = !showFilePanel.value
}

onMounted(() => {
  connectDevice()

  onScrcpyClosed((closedSerial, code) => {
    if (closedSerial === serial) {
      connected.value = false
      if (code !== 0) {
        error.value = `scrcpy 异常退出 (code: ${code})`
      }
    }
  })

  onScrcpyError((errSerial, message) => {
    if (errSerial === serial) {
      error.value = message
    }
  })

  window.addEventListener('toggle-file-panel', handleToggleFilePanel)
  cleanupFns.push(() => {
    window.removeEventListener('toggle-file-panel', handleToggleFilePanel)
  })
})

// 窗口关闭前停止 scrcpy
window.addEventListener('beforeunload', () => {
  window.api.scrcpy.stop(serial)
})

onUnmounted(() => {
  cleanupFns.forEach(fn => fn())
})
</script>

<style scoped lang="scss">
.device-window {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg-primary);
}

.screen-area {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
  position: relative;
  overflow: hidden;
}

.screen-container {
  width: 100%;
  height: 100%;
  position: relative;
}

.screen-placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--text-muted);
}

.connecting-state, .error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: var(--text-muted);

  p {
    margin: 0;
    font-size: 14px;
  }
}

.loading-icon {
  animation: spin 1.5s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.file-panel-wrapper {
  height: 300px;
  border-top: 1px solid var(--border-color);
  overflow: hidden;
}
</style>
