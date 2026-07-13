<template>
  <el-dialog
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    title="连接设备"
    width="500px"
    :close-on-click-modal="false"
  >
    <el-tabs v-model="activeTab">
      <!-- 在线设备 -->
      <el-tab-pane label="在线设备" name="online">
        <div class="device-list">
          <div v-if="loading" class="loading-state">
            <el-icon class="loading-icon"><Loading /></el-icon>
            <span>正在扫描设备...</span>
          </div>

          <div v-else-if="onlineDevices.length === 0" class="empty-state">
            <el-icon :size="32"><WarningFilled /></el-icon>
            <p>未发现在线设备</p>
            <p class="hint">请确认设备已通过 USB 连接并开启 USB 调试</p>
            <el-button size="small" @click="refreshDevices">
              <el-icon><Refresh /></el-icon>刷新
            </el-button>
          </div>

          <div
            v-for="device in onlineDevices"
            :key="device.serial"
            class="device-item"
            :class="{ selected: selectedSerial === device.serial }"
            @click="selectedSerial = device.serial"
            @dblclick="handleConnect"
          >
            <el-icon :size="18" class="device-icon"><Monitor /></el-icon>
            <div class="device-info">
              <div class="device-name">{{ device.model || device.serial }}</div>
              <div class="device-serial">{{ device.serial }}</div>
            </div>
            <el-tag size="small" type="success">{{ device.state }}</el-tag>
          </div>
        </div>
      </el-tab-pane>

      <!-- 手动连接 -->
      <el-tab-pane label="手动连接" name="manual">
        <div class="form-section">
          <div class="section-label">连接设备</div>
          <el-form :model="manualForm" label-width="70px" label-position="left">
            <el-form-item label="地址">
              <el-input
                v-model="manualForm.address"
                placeholder="192.168.1.100:5555"
                clearable
                @input="fixColons('manual')"
              />
            </el-form-item>
          </el-form>
          <p class="input-hint">格式：IP:端口（如 192.168.1.100:5555）</p>
        </div>

        <div class="form-section">
          <div class="section-label">设备配对</div>
          <template v-if="!showPairForm">
            <el-button
              type="primary"
              plain
              size="small"
              @click="showPairForm = true"
              style="width: 100%;"
            >
              <el-icon><Connection /></el-icon>
              需要配对码？点击这里
            </el-button>
            <p class="input-hint" style="margin-top: 8px;">
              部分设备首次无线连接需要先通过配对码验证身份
            </p>
          </template>

          <template v-else>
            <el-form :model="pairForm" label-width="70px" label-position="left">
              <el-form-item label="地址">
                <el-input
                  v-model="pairForm.address"
                  placeholder="192.168.1.100:37123"
                  clearable
                  size="small"
                  @input="fixColons('pair')"
                />
              </el-form-item>
              <el-form-item label="配对码">
                <el-input
                  v-model="pairForm.code"
                  placeholder="6位配对码"
                  maxlength="6"
                  clearable
                  size="small"
                />
              </el-form-item>
            </el-form>
            <p class="input-hint">
              在手机的 <b>开发者选项 → 无线调试</b> 中点击"使用配对码配对设备"
            </p>
            <div class="pair-actions">
              <el-button size="small" @click="showPairForm = false">取消</el-button>
              <el-button
                type="primary"
                size="small"
                @click="handlePair"
                :loading="pairing"
                :disabled="!canPair"
              >
                配对
              </el-button>
            </div>
          </template>
        </div>
      </el-tab-pane>
    </el-tabs>

    <template #footer>
      <el-button @click="$emit('update:modelValue', false)">取消</el-button>
      <el-button
        type="primary"
        @click="handleConnect"
        :disabled="!canConnect"
      >
        连接
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { Loading, WarningFilled, Refresh, Monitor, Connection } from '@element-plus/icons-vue'
import { useDeviceStore } from '../../stores/device'
import { ElMessage } from 'element-plus'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  connect: [serial: string]
  connected: [serial: string]
}>()

const deviceStore = useDeviceStore()

const activeTab = ref('online')
const selectedSerial = ref('')
const loading = ref(false)

const manualForm = ref({ address: '' })
const showPairForm = ref(false)
const pairing = ref(false)
const pairForm = ref({ address: '', code: '' })

const onlineDevices = computed(() => deviceStore.onlineDevices)

const canConnect = computed(() => {
  if (activeTab.value === 'online') return !!selectedSerial.value
  return /^\d{1,3}(\.\d{1,3}){3}:\d{1,5}$/.test(manualForm.value.address)
})

const canPair = computed(() => {
  return /^\d{1,3}(\.\d{1,3}){3}:\d{1,5}$/.test(pairForm.value.address)
    && pairForm.value.code.length >= 4
})

// 自动替换中文冒号
function fixColons(which: 'manual' | 'pair') {
  if (which === 'manual') {
    manualForm.value.address = manualForm.value.address.replace(/：/g, ':').replace(/。/g, '.')
  } else {
    pairForm.value.address = pairForm.value.address.replace(/：/g, ':').replace(/。/g, '.')
  }
}

watch(() => props.modelValue, (visible) => {
  if (visible) {
    selectedSerial.value = ''
    manualForm.value.address = ''
    pairForm.value = { address: '', code: '' }
    showPairForm.value = false
    activeTab.value = 'online'
    refreshDevices()
  }
})

async function refreshDevices() {
  loading.value = true
  try {
    await deviceStore.refreshDevices()
  } finally {
    loading.value = false
  }
}

async function handlePair() {
  if (!canPair.value) return
  pairing.value = true
  try {
    await window.api.adb.pair(pairForm.value.address, pairForm.value.code)
    ElMessage.success('配对成功！')
    manualForm.value.address = pairForm.value.address
    showPairForm.value = false
    pairForm.value = { address: '', code: '' }
  } catch (err: any) {
    ElMessage.error(`配对失败: ${err.message || '请检查配对地址和配对码'}`)
  } finally {
    pairing.value = false
  }
}

async function handleConnect() {
  if (!canConnect.value) return

  if (activeTab.value === 'online') {
    emit('connect', selectedSerial.value)
  } else {
    const serial = manualForm.value.address.trim()
    try {
      await window.api.adb.connect(serial)
      ElMessage.success(`已连接到 ${serial}`)
    } catch (err: any) {
      ElMessage.error(`连接失败: ${err.message || '无法连接到设备'}`)
      return
    }
    emit('connected', serial)
  }

  emit('update:modelValue', false)
}
</script>

<style scoped lang="scss">
.device-list {
  min-height: 200px;
  max-height: 300px;
  overflow-y: auto;
}

.loading-state, .empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 32px 0;
  color: var(--text-muted);
  p { margin: 0; font-size: 13px; }
  .hint { font-size: 12px; }
}

.loading-icon {
  animation: spin 1.5s linear infinite;
  font-size: 24px;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.device-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s;
  &:hover { background: var(--bg-hover); }
  &.selected {
    background: rgba(64, 158, 255, 0.1);
    border: 1px solid var(--accent);
  }
}

.device-icon { color: var(--success); flex-shrink: 0; }
.device-info { flex: 1; min-width: 0; }
.device-name {
  font-size: 13px;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.device-serial { font-size: 11px; color: var(--text-muted); }

.form-section {
  margin-bottom: 20px;
  &:last-child { margin-bottom: 0; }
}

.section-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 12px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border-color);
}

.input-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.6;
  b { color: var(--text-secondary); }
}

.pair-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
</style>
