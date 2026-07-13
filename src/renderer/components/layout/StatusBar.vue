<template>
  <div class="status-bar">
    <div class="status-left">
      <el-icon><Monitor /></el-icon>
      <span>{{ connectedCount }} 台设备已连接</span>
    </div>
    <div class="status-right">
      <span v-if="transferProgress" class="transfer-info">
        {{ transferProgress.direction === 'push' ? '上传' : '下载' }}
        {{ transferProgress.progress }}%
      </span>
      <span class="adb-status" :class="{ connected: adbConnected }">
        ADB {{ adbConnected ? '已连接' : '未连接' }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { Monitor } from '@element-plus/icons-vue'
import { useDeviceStore } from '../../stores/device'

const deviceStore = useDeviceStore()

const connectedCount = computed(() => deviceStore.onlineDevices.length)
const adbConnected = ref(true)
const transferProgress = ref<{ serial: string; direction: string; progress: number } | null>(null)

onMounted(() => {
  // 监听传输进度
  window.api.adb.onTransferProgress((data: { serial: string; direction: string; progress: number }) => {
    transferProgress.value = data
    if (data.progress >= 100) {
      setTimeout(() => {
        transferProgress.value = null
      }, 2000)
    }
  })
})
</script>

<style scoped lang="scss">
.status-bar {
  height: var(--statusbar-height);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  background: var(--bg-surface);
  border-top: 1px solid var(--border-color);
  font-size: 12px;
  color: var(--text-muted);
}

.status-left, .status-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.transfer-info {
  color: var(--accent);
}

.adb-status {
  &.connected {
    color: var(--success);
  }
  &:not(.connected) {
    color: var(--danger);
  }
}
</style>
