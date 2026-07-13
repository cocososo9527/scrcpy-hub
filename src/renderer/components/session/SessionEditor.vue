<template>
  <el-dialog
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    :title="isEdit ? '编辑会话' : '新建会话'"
    width="520px"
    :close-on-click-modal="false"
  >
    <el-form :model="form" label-width="90px" label-position="left" class="session-form">
      <!-- 基本信息 -->
      <div class="form-section">
        <div class="section-label">基本信息</div>
        <el-form-item label="会话名称">
          <el-input v-model="form.name" placeholder="如：我的手机" />
        </el-form-item>

        <el-form-item label="设备序列号">
          <el-select
            v-model="form.serial"
            placeholder="选择在线设备或手动输入"
            filterable
            allow-create
            style="width: 100%"
          >
            <el-option
              v-for="device in onlineDevices"
              :key="device.serial"
              :label="`${device.model || device.serial} (${device.serial})`"
              :value="device.serial"
            />
          </el-select>
        </el-form-item>
      </div>

      <!-- 显示设置 -->
      <div class="form-section">
        <div class="section-label">显示设置</div>
        <div class="form-row">
          <el-form-item label="最大分辨率">
            <el-select v-model="form.options.maxResolution" placeholder="不限制" clearable size="small">
              <el-option label="1920" :value="1920" />
              <el-option label="1280" :value="1280" />
              <el-option label="1024" :value="1024" />
              <el-option label="800" :value="800" />
            </el-select>
          </el-form-item>
          <el-form-item label="最大帧率">
            <el-select v-model="form.options.maxFps" placeholder="不限制" clearable size="small">
              <el-option label="60" :value="60" />
              <el-option label="30" :value="30" />
              <el-option label="24" :value="24" />
              <el-option label="15" :value="15" />
            </el-select>
          </el-form-item>
        </div>
        <div class="form-row">
          <el-form-item label="视频码率">
            <el-select v-model="form.options.videoBitRate" placeholder="默认 8M" clearable size="small">
              <el-option label="16M" :value="16000000" />
              <el-option label="8M" :value="8000000" />
              <el-option label="4M" :value="4000000" />
              <el-option label="2M" :value="2000000" />
            </el-select>
          </el-form-item>
          <el-form-item label="视频编码">
            <el-select v-model="form.options.videoCodec" placeholder="默认" clearable size="small">
              <el-option label="H.264" value="h264" />
              <el-option label="H.265" value="h265" />
              <el-option label="AV1" value="av1" />
            </el-select>
          </el-form-item>
        </div>
      </div>

      <!-- 行为设置 -->
      <div class="form-section">
        <div class="section-label">行为设置</div>
        <div class="switch-grid">
          <div class="switch-item">
            <span class="switch-label">保持唤醒</span>
            <el-switch v-model="form.options.stayAwake" />
          </div>
          <div class="switch-item">
            <span class="switch-label">关闭屏幕</span>
            <el-switch v-model="form.options.turnScreenOff" />
          </div>
          <div class="switch-item">
            <span class="switch-label">禁用音频</span>
            <el-switch v-model="form.options.noAudio" />
          </div>
          <div class="switch-item">
            <span class="switch-label">同步剪切板</span>
            <el-switch v-model="clipboardSync" />
          </div>
        </div>
      </div>
    </el-form>

    <template #footer>
      <el-button @click="$emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" @click="handleSave" :disabled="!form.name || !form.serial">
        {{ isEdit ? '保存' : '创建' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useSessionStore } from '../../stores/session'
import { useDeviceStore } from '../../stores/device'
import { ElMessage } from 'element-plus'

const props = defineProps<{
  modelValue: boolean
  session?: any
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: []
}>()

const sessionStore = useSessionStore()
const deviceStore = useDeviceStore()

const onlineDevices = computed(() => deviceStore.onlineDevices)
const isEdit = computed(() => !!props.session)

const defaultForm = () => ({
  name: '',
  serial: '',
  options: {
    maxResolution: undefined as number | undefined,
    maxFps: undefined as number | undefined,
    videoBitRate: undefined as number | undefined,
    videoCodec: undefined as string | undefined,
    stayAwake: true,
    turnScreenOff: false,
    noAudio: false,
    noClipboard: false,
  },
})

const form = ref(defaultForm())

// 剪切板同步：UI 显示为"开启"，存储为 noClipboard（scrcpy 默认同步，--no-clipboard-autosync 禁用）
const clipboardSync = computed({
  get: () => !form.value.options.noClipboard,
  set: (val: boolean) => { form.value.options.noClipboard = !val },
})

watch(() => props.session, (session) => {
  if (session) {
    form.value = {
      name: session.name,
      serial: session.serial,
      options: {
        maxResolution: undefined,
        maxFps: undefined,
        videoBitRate: undefined,
        videoCodec: undefined,
        stayAwake: true,
        turnScreenOff: false,
        noAudio: false,
        noClipboard: false,
        ...session.options,
      },
    }
  } else {
    form.value = defaultForm()
  }
}, { immediate: true })

watch(() => props.modelValue, (visible) => {
  if (visible) {
    deviceStore.refreshDevices()
    if (!props.session) {
      form.value = defaultForm()
    }
  }
})

async function handleSave() {
  try {
    const data = JSON.parse(JSON.stringify(form.value))
    if (isEdit.value) {
      await sessionStore.updateSession(props.session.id, data)
      ElMessage.success('会话已更新')
    } else {
      await sessionStore.createSession(data)
      ElMessage.success('会话已创建')
    }
    emit('update:modelValue', false)
    emit('saved')
  } catch (err: any) {
    ElMessage.error(err.message || '保存失败')
  }
}
</script>

<style scoped lang="scss">
.session-form {
  :deep(.el-form-item) {
    margin-bottom: 16px;
  }
  :deep(.el-form-item__label) {
    font-size: 13px;
    color: var(--text-secondary);
  }
}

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

.form-row {
  display: flex;
  gap: 16px;
  .el-form-item { flex: 1; }
}

.switch-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 24px;
}

.switch-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
}

.switch-label {
  font-size: 13px;
  color: var(--text-secondary);
}
</style>
