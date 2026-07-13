<template>
  <div class="device-toolbar">
    <div class="toolbar-left">
      <el-button-group>
        <el-button size="small" @click="goBack" title="返回">
          <el-icon><Back /></el-icon>
        </el-button>
        <el-button size="small" @click="goHome" title="主页">
          <el-icon><HomeFilled /></el-icon>
        </el-button>
        <el-button size="small" @click="goRecent" title="最近任务">
          <el-icon><Menu /></el-icon>
        </el-button>
      </el-button-group>

      <el-divider direction="vertical" />

      <el-button size="small" @click="toggleFilePanel" title="文件管理">
        <el-icon><FolderOpened /></el-icon>
        <span>文件</span>
      </el-button>

      <el-button size="small" @click="takeScreenshot" title="截图">
        <el-icon><Camera /></el-icon>
      </el-button>

      <el-button size="small" @click="toggleRecording" :type="isRecording ? 'danger' : 'default'" title="录屏">
        <el-icon><VideoCamera /></el-icon>
        <span v-if="isRecording">停止</span>
      </el-button>
    </div>

    <div class="toolbar-right">
      <el-button size="small" @click="togglePower" title="电源">
        <el-icon><SwitchButton /></el-icon>
      </el-button>

      <el-dropdown trigger="click" @command="handleCommand">
        <el-button size="small">
          <el-icon><MoreFilled /></el-icon>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="rotate">旋转屏幕</el-dropdown-item>
            <el-dropdown-item command="volume-up">音量 +</el-dropdown-item>
            <el-dropdown-item command="volume-down">音量 -</el-dropdown-item>
            <el-dropdown-item command="settings">设备设置</el-dropdown-item>
            <el-dropdown-item command="disconnect" divided>断开连接</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import {
  Back, HomeFilled, Menu, FolderOpened, Camera,
  VideoCamera, SwitchButton, MoreFilled
} from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

const props = defineProps<{
  serial: string
}>()

const isRecording = ref(false)

function goBack() {
  sendKey('KEYCODE_BACK')
}

function goHome() {
  sendKey('KEYCODE_HOME')
}

function goRecent() {
  sendKey('KEYCODE_APP_SWITCH')
}

function sendKey(keycode: string) {
  // 通过 adb 发送按键
  window.api.adb.listFiles(props.serial, '') // placeholder - 实际应该用 adb shell input
}

function toggleFilePanel() {
  // 触发文件面板显示/隐藏（通过自定义事件通知父组件）
  const event = new CustomEvent('toggle-file-panel')
  window.dispatchEvent(event)
}

function takeScreenshot() {
  ElMessage.info('截图功能开发中...')
}

function toggleRecording() {
  isRecording.value = !isRecording.value
  ElMessage.info(isRecording.value ? '开始录屏' : '停止录屏')
}

function togglePower() {
  sendKey('KEYCODE_POWER')
}

function handleCommand(command: string) {
  switch (command) {
    case 'rotate':
      sendKey('KEYCODE_ROTATE_SCREEN')
      break
    case 'volume-up':
      sendKey('KEYCODE_VOLUME_UP')
      break
    case 'volume-down':
      sendKey('KEYCODE_VOLUME_DOWN')
      break
    case 'settings':
      sendKey('KEYCODE_SETTINGS')
      break
    case 'disconnect':
      window.api.scrcpy.stop(props.serial).then(() => {
        window.close()
      })
      break
  }
}
</script>

<style scoped lang="scss">
.device-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
  min-height: var(--toolbar-height);
}

.toolbar-left, .toolbar-right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.toolbar-left span,
.toolbar-right span {
  font-size: 12px;
}
</style>
