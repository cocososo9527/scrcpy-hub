<template>
  <div class="file-panel">
    <!-- 本地文件 -->
    <div class="file-column local">
      <div class="column-header">
        <el-icon><Monitor /></el-icon>
        <el-input
          v-model="localPathInput"
          size="small"
          class="path-input"
          @keydown.enter="goToLocalPath"
          @blur="localPathInput = localPath"
          placeholder="输入路径后回车"
        />
        <el-button text size="small" @click="loadLocalFiles" title="刷新">
          <el-icon><Refresh /></el-icon>
        </el-button>
        <el-button text size="small" @click="navigateLocalParent" title="上级目录">
          <el-icon><Back /></el-icon>
        </el-button>
        <el-button text size="small" @click="goLocalHome" title="回到桌面">
          <el-icon><HomeFilled /></el-icon>
        </el-button>
      </div>
      <div
        class="file-list"
        @dragover.prevent="onLocalDragOver"
        @drop.prevent="onLocalDrop($event)"
        @contextmenu.prevent="openLocalMenu($event, null)"
      >
        <div
          v-for="(file, index) in localFiles"
          :key="file.name"
          class="file-item"
          :class="{
            'is-dir': file.isDir,
            'selected': selectedLocalIndices.has(index)
          }"
          @click.stop="handleLocalClick($event, index)"
          @dblclick="navigateLocal(file)"
          @contextmenu.prevent.stop="openLocalMenu($event, file)"
          draggable="true"
          @dragstart="handleDragStart($event, file, 'local')"
        >
          <el-icon :size="16">
            <component :is="file.isDir ? 'Folder' : 'Document'" />
          </el-icon>
          <span class="file-name">{{ file.name }}</span>
          <span class="file-size" v-if="!file.isDir">{{ formatSize(file.size) }}</span>
        </div>
        <div v-if="localFiles.length === 0" class="empty-hint">
          {{ localPath ? '此文件夹为空' : '选择目录以浏览文件' }}
        </div>
      </div>
    </div>

    <!-- 传输按钮 -->
    <div class="transfer-controls">
      <el-button
        circle
        :icon="ArrowRight"
        :disabled="selectedLocalIndices.size === 0"
        @click="transferToDevice"
        title="推送到设备"
      />
      <el-button
        circle
        :icon="ArrowLeft"
        :disabled="selectedRemoteIndices.size === 0"
        @click="transferFromDevice"
        title="拉取到本地"
      />
    </div>

    <!-- 设备文件 -->
    <div class="file-column remote">
      <div class="column-header">
        <el-icon><Cellphone /></el-icon>
        <el-input
          v-model="remotePathInput"
          size="small"
          class="path-input"
          @keydown.enter="goToRemotePath"
          @blur="remotePathInput = remotePath"
          placeholder="输入路径后回车"
        />
        <el-button text size="small" @click="loadRemoteFiles" title="刷新">
          <el-icon><Refresh /></el-icon>
        </el-button>
        <el-button text size="small" @click="navigateRemoteParent" title="上级目录">
          <el-icon><Back /></el-icon>
        </el-button>
        <el-button text size="small" @click="navigateRemoteRoot" title="根目录">
          <el-icon><HomeFilled /></el-icon>
        </el-button>
      </div>
      <div
        class="file-list"
        @dragover.prevent="onRemoteDragOver"
        @drop.prevent="onRemoteDrop($event)"
        @contextmenu.prevent="openRemoteMenu($event, null)"
      >
        <div
          v-for="(file, index) in remoteFiles"
          :key="file.name"
          class="file-item"
          :class="{
            'is-dir': file.isDir,
            'selected': selectedRemoteIndices.has(index)
          }"
          @click.stop="handleRemoteClick($event, index)"
          @dblclick="navigateRemote(file)"
          @contextmenu.prevent.stop="openRemoteMenu($event, file)"
          draggable="true"
          @dragstart="handleDragStart($event, file, 'remote')"
        >
          <el-icon :size="16">
            <component :is="file.isDir ? 'Folder' : 'Document'" />
          </el-icon>
          <span class="file-name">{{ file.name }}</span>
          <span class="file-size" v-if="!file.isDir">{{ formatSize(file.size) }}</span>
        </div>
        <div v-if="remoteFiles.length === 0" class="empty-hint">
          {{ remoteLoading ? '加载中...' : '此文件夹为空' }}
        </div>
      </div>
    </div>

    <!-- 本地文件右键菜单 -->
    <div
      v-if="localMenu.visible"
      class="context-menu"
      :class="{ 'menu-flip-y': localMenu.yFlip }"
      :style="{ left: localMenu.x + 'px', top: localMenu.y + 'px' }"
    >
      <template v-if="localMenu.isMulti">
        <div class="menu-item" @click="transferToDevice">
          <el-icon><ArrowRight /></el-icon> 推送到设备 ({{ selectedLocalIndices.size }} 个)
        </div>
        <div class="menu-item danger" @click="deleteLocalMulti">删除 ({{ selectedLocalIndices.size }} 个)</div>
      </template>
      <template v-else>
        <div class="menu-item" @click="createLocalFolder">新建文件夹</div>
        <template v-if="localMenu.file">
          <div class="menu-item" @click="renameLocal">重命名</div>
          <div class="menu-item danger" @click="deleteLocal">删除</div>
        </template>
      </template>
    </div>

    <!-- 设备文件右键菜单 -->
    <div
      v-if="remoteMenu.visible"
      class="context-menu"
      :class="{ 'menu-flip-y': remoteMenu.yFlip }"
      :style="{ left: remoteMenu.x + 'px', top: remoteMenu.y + 'px' }"
    >
      <template v-if="remoteMenu.isMulti">
        <div class="menu-item" @click="transferFromDevice">
          <el-icon><ArrowLeft /></el-icon> 拉取到本地 ({{ selectedRemoteIndices.size }} 个)
        </div>
        <div class="menu-item danger" @click="deleteRemoteMulti">删除 ({{ selectedRemoteIndices.size }} 个)</div>
      </template>
      <template v-else>
        <div class="menu-item" @click="createRemoteFolder">新建文件夹</div>
        <template v-if="remoteMenu.file">
          <div class="menu-item" @click="renameRemote">重命名</div>
          <div class="menu-item danger" @click="deleteRemote">删除</div>
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import {
  Monitor, Folder, Document, Cellphone,
  HomeFilled, ArrowRight, ArrowLeft, Back, Refresh
} from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

const props = defineProps<{
  serial: string
}>()

interface FileItem {
  name: string
  isDir: boolean
  size: number
}

const localFiles = ref<FileItem[]>([])
const remoteFiles = ref<FileItem[]>([])
const remoteLoading = ref(false)

// 选中状态：用 Set 存储索引
const selectedLocalIndices = ref<Set<number>>(new Set())
const selectedRemoteIndices = ref<Set<number>>(new Set())
const lastLocalIndex = ref(-1)
const lastRemoteIndex = ref(-1)

const localPath = ref('')
const remotePath = ref('/sdcard/')
const localPathInput = ref('')
const remotePathInput = ref('/sdcard/')

const desktopPath = ref('')

// 右键菜单状态
interface MenuState {
  visible: boolean
  x: number
  y: number
  yFlip: boolean  // 是否向上展开（防止超出屏幕底部）
  file: FileItem | null
  isMulti: boolean // 是否多选状态下的右键
}
const localMenu = ref<MenuState>({ visible: false, x: 0, y: 0, yFlip: false, file: null, isMulti: false })
const remoteMenu = ref<MenuState>({ visible: false, x: 0, y: 0, yFlip: false, file: null, isMulti: false })

// 计算菜单位置，确保不超出屏幕
function calcMenuPos(e: MouseEvent, menuSize: { w: number; h: number }) {
  const x = Math.min(e.clientX, window.innerWidth - menuSize.w - 8)
  const yFlip = e.clientY + menuSize.h > window.innerHeight - 8
  const y = yFlip ? e.clientY - menuSize.h : e.clientY
  return { x: Math.max(0, x), y: Math.max(0, y), yFlip }
}

function openLocalMenu(e: MouseEvent, file: FileItem | null) {
  remoteMenu.value.visible = false
  // 如果右键的文件不在选中范围内，则单独选中它
  if (file) {
    const idx = localFiles.value.findIndex(f => f.name === file.name)
    if (idx >= 0 && !selectedLocalIndices.value.has(idx)) {
      selectedLocalIndices.value = new Set([idx])
      lastLocalIndex.value = idx
    }
  }
  const isMulti = selectedLocalIndices.value.size > 1
  const menuH = file ? 110 : 40
  const pos = calcMenuPos(e, { w: 150, h: menuH })
  localMenu.value = { visible: true, ...pos, file: isMulti ? null : file, isMulti }
}

function openRemoteMenu(e: MouseEvent, file: FileItem | null) {
  localMenu.value.visible = false
  if (file) {
    const idx = remoteFiles.value.findIndex(f => f.name === file.name)
    if (idx >= 0 && !selectedRemoteIndices.value.has(idx)) {
      selectedRemoteIndices.value = new Set([idx])
      lastRemoteIndex.value = idx
    }
  }
  const isMulti = selectedRemoteIndices.value.size > 1
  const menuH = file ? 110 : 40
  const pos = calcMenuPos(e, { w: 150, h: menuH })
  remoteMenu.value = { visible: true, ...pos, file: isMulti ? null : file, isMulti }
}

function closeMenus() {
  localMenu.value.visible = false
  remoteMenu.value.visible = false
}

// ========== 右键菜单操作 ==========

import { ElMessageBox } from 'element-plus'

async function createLocalFolder() {
  closeMenus()
  try {
    const { value: name } = await ElMessageBox.prompt('输入文件夹名称', '新建文件夹', {
      inputPlaceholder: '新建文件夹',
      confirmButtonText: '创建',
      cancelButtonText: '取消',
    })
    if (name) {
      const sep = getSep(localPath.value)
      const dirPath = localPath.value.endsWith(sep) ? localPath.value + name : localPath.value + sep + name
      await window.api.fs.mkdir(dirPath)
      ElMessage.success('文件夹已创建')
      loadLocalFiles()
    }
  } catch {}
}

async function deleteLocal() {
  const file = localMenu.value.file
  closeMenus()
  if (!file) return
  try {
    await ElMessageBox.confirm(`确定删除 "${file.name}"？`, '确认删除', { type: 'warning' })
    const sep = getSep(localPath.value)
    const filePath = localPath.value.endsWith(sep) ? localPath.value + file.name : localPath.value + sep + file.name
    await window.api.fs.delete(filePath)
    ElMessage.success('已删除')
    loadLocalFiles()
  } catch {}
}

async function deleteLocalMulti() {
  const count = selectedLocalIndices.value.size
  closeMenus()
  if (count === 0) return
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${count} 个项目？`, '确认删除', { type: 'warning' })
    const sep = getSep(localPath.value)
    let ok = 0, fail = 0
    for (const idx of selectedLocalIndices.value) {
      const file = localFiles.value[idx]
      if (!file) continue
      const filePath = localPath.value.endsWith(sep) ? localPath.value + file.name : localPath.value + sep + file.name
      try { await window.api.fs.delete(filePath); ok++ } catch { fail++ }
    }
    if (ok) ElMessage.success(`已删除 ${ok} 个项目`)
    if (fail) ElMessage.error(`${fail} 个删除失败`)
    loadLocalFiles()
  } catch {}
}

async function renameLocal() {
  const file = localMenu.value.file
  closeMenus()
  if (!file) return
  try {
    const { value: newName } = await ElMessageBox.prompt('输入新名称', '重命名', {
      inputValue: file.name,
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    })
    if (newName && newName !== file.name) {
      const sep = getSep(localPath.value)
      const oldPath = localPath.value.endsWith(sep) ? localPath.value + file.name : localPath.value + sep + file.name
      await window.api.fs.rename(oldPath, newName)
      ElMessage.success('已重命名')
      loadLocalFiles()
    }
  } catch {}
}

async function createRemoteFolder() {
  closeMenus()
  try {
    const { value: name } = await ElMessageBox.prompt('输入文件夹名称', '新建文件夹', {
      inputPlaceholder: '新建文件夹',
      confirmButtonText: '创建',
      cancelButtonText: '取消',
    })
    if (name) {
      await window.api.adb.mkdir(props.serial, remotePath.value + name)
      ElMessage.success('文件夹已创建')
      loadRemoteFiles()
    }
  } catch {}
}

async function deleteRemote() {
  const file = remoteMenu.value.file
  closeMenus()
  if (!file) return
  try {
    await ElMessageBox.confirm(`确定删除 "${file.name}"？`, '确认删除', { type: 'warning' })
    await window.api.adb.deleteFile(props.serial, remotePath.value + file.name)
    ElMessage.success('已删除')
    loadRemoteFiles()
  } catch {}
}

async function deleteRemoteMulti() {
  const count = selectedRemoteIndices.value.size
  closeMenus()
  if (count === 0) return
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${count} 个项目？`, '确认删除', { type: 'warning' })
    let ok = 0, fail = 0
    for (const idx of selectedRemoteIndices.value) {
      const file = remoteFiles.value[idx]
      if (!file) continue
      try { await window.api.adb.deleteFile(props.serial, remotePath.value + file.name); ok++ } catch { fail++ }
    }
    if (ok) ElMessage.success(`已删除 ${ok} 个项目`)
    if (fail) ElMessage.error(`${fail} 个删除失败`)
    loadRemoteFiles()
  } catch {}
}

async function renameRemote() {
  const file = remoteMenu.value.file
  closeMenus()
  if (!file) return
  try {
    const { value: newName } = await ElMessageBox.prompt('输入新名称', '重命名', {
      inputValue: file.name,
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    })
    if (newName && newName !== file.name) {
      await window.api.adb.renameFile(props.serial, remotePath.value + file.name, newName)
      ElMessage.success('已重命名')
      loadRemoteFiles()
    }
  } catch {}
}

// 鼠标按下时关闭菜单（比 click 更可靠）
function handleGlobalMousedown(e: MouseEvent) {
  // 如果点击的不是菜单内部，则关闭
  const target = e.target as HTMLElement
  if (!target.closest('.context-menu')) {
    closeMenus()
  }
}

// ========== 工具函数 ==========

function formatSize(bytes: number): string {
  if (bytes === 0) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}

function getSep(p: string): string {
  return p.includes('\\') ? '\\' : '/'
}

// ========== 本地文件选择 ==========

function handleLocalClick(e: MouseEvent, index: number) {
  const indices = selectedLocalIndices.value
  if (e.ctrlKey || e.metaKey) {
    // Ctrl 多选切换
    const newSet = new Set(indices)
    if (newSet.has(index)) {
      newSet.delete(index)
    } else {
      newSet.add(index)
    }
    selectedLocalIndices.value = newSet
  } else if (e.shiftKey && lastLocalIndex.value >= 0) {
    // Shift 范围选
    const start = Math.min(lastLocalIndex.value, index)
    const end = Math.max(lastLocalIndex.value, index)
    const newSet = new Set(indices)
    for (let i = start; i <= end; i++) {
      newSet.add(i)
    }
    selectedLocalIndices.value = newSet
  } else {
    // 普通点击：已选中则取消，未选中则单选
    if (indices.size === 1 && indices.has(index)) {
      selectedLocalIndices.value = new Set()
      lastLocalIndex.value = -1
      return
    }
    selectedLocalIndices.value = new Set([index])
  }
  lastLocalIndex.value = index
}

function handleRemoteClick(e: MouseEvent, index: number) {
  const indices = selectedRemoteIndices.value
  if (e.ctrlKey || e.metaKey) {
    const newSet = new Set(indices)
    if (newSet.has(index)) {
      newSet.delete(index)
    } else {
      newSet.add(index)
    }
    selectedRemoteIndices.value = newSet
  } else if (e.shiftKey && lastRemoteIndex.value >= 0) {
    const start = Math.min(lastRemoteIndex.value, index)
    const end = Math.max(lastRemoteIndex.value, index)
    const newSet = new Set(indices)
    for (let i = start; i <= end; i++) {
      newSet.add(i)
    }
    selectedRemoteIndices.value = newSet
  } else {
    if (indices.size === 1 && indices.has(index)) {
      selectedRemoteIndices.value = new Set()
      lastRemoteIndex.value = -1
      return
    }
    selectedRemoteIndices.value = new Set([index])
  }
  lastRemoteIndex.value = index
}

// ========== 本地文件导航 ==========

async function loadLocalFiles() {
  if (!localPath.value) return
  try {
    localFiles.value = await window.api.fs.listFiles(localPath.value)
    selectedLocalIndices.value = new Set()
  } catch (err: any) {
    localFiles.value = []
    ElMessage.error(`加载本地文件失败: ${err.message || err}`)
  }
}

function navigateLocalParent() {
  if (!localPath.value) return
  const sep = getSep(localPath.value)
  // 去掉末尾分隔符
  let p = localPath.value.endsWith(sep) ? localPath.value.slice(0, -1) : localPath.value
  const lastSep = p.lastIndexOf(sep)
  if (lastSep <= 0) {
    // 已经是根目录（如 C:\ 或 /）
    if (p.includes(':')) {
      localPath.value = p.charAt(0) + ':\\'
    } else {
      localPath.value = sep
    }
  } else {
    localPath.value = p.substring(0, lastSep)
    // 如果结果是盘符如 "C:"，补上 \
    if (localPath.value.endsWith(':')) {
      localPath.value += '\\'
    }
  }
  localPathInput.value = localPath.value
  loadLocalFiles()
}

async function goLocalHome() {
  try {
    localPath.value = desktopPath.value || await window.api.fs.getDesktopPath()
    localPathInput.value = localPath.value
    loadLocalFiles()
  } catch (err: any) {
    ElMessage.error(`获取桌面路径失败: ${err.message || err}`)
  }
}

function navigateLocal(file: FileItem) {
  if (file.isDir) {
    const sep = getSep(localPath.value)
    localPath.value = localPath.value.endsWith(sep)
      ? localPath.value + file.name
      : localPath.value + sep + file.name
    localPathInput.value = localPath.value
    loadLocalFiles()
  }
}

// 手动输入本地路径跳转
async function goToLocalPath() {
  const p = localPathInput.value.trim()
  if (!p) return
  // 校验是否像文件名（无路径分隔符且有扩展名）
  const sep = getSep(p)
  if (!p.includes('/') && !p.includes('\\') && /\.\w+$/.test(p)) {
    ElMessage.warning('输入的是文件名，请输入目录路径')
    return
  }
  try {
    const files = await window.api.fs.listFiles(p)
    localPath.value = p
    localFiles.value = files
    selectedLocalIndices.value = new Set()
  } catch {
    ElMessage.error(`路径不存在: ${p}`)
  }
}

// ========== 设备文件导航 ==========

async function loadRemoteFiles() {
  remoteLoading.value = true
  try {
    remoteFiles.value = await window.api.adb.listFiles(props.serial, remotePath.value)
    selectedRemoteIndices.value = new Set()
  } catch (err: any) {
    remoteFiles.value = []
    ElMessage.error(`加载设备文件失败: ${err.message || err}`)
  } finally {
    remoteLoading.value = false
  }
}

function navigateRemoteParent() {
  if (remotePath.value === '/') return
  let p = remotePath.value.endsWith('/') ? remotePath.value.slice(0, -1) : remotePath.value
  const lastSlash = p.lastIndexOf('/')
  if (lastSlash <= 0) {
    remotePath.value = '/'
  } else {
    remotePath.value = p.substring(0, lastSlash + 1)
  }
  remotePathInput.value = remotePath.value
  loadRemoteFiles()
}

function navigateRemoteRoot() {
  remotePath.value = '/sdcard/'
  remotePathInput.value = remotePath.value
  loadRemoteFiles()
}

function navigateRemote(file: FileItem) {
  if (file.isDir) {
    remotePath.value = remotePath.value + file.name + '/'
    remotePathInput.value = remotePath.value
    loadRemoteFiles()
  }
}

// 手动输入设备路径跳转
async function goToRemotePath() {
  let p = remotePathInput.value.trim()
  if (!p) return
  // 校验是否像文件名
  if (!p.includes('/') && /\.\w+$/.test(p)) {
    ElMessage.warning('输入的是文件名，请输入目录路径')
    return
  }
  // 确保末尾有 /
  if (!p.endsWith('/')) p += '/'
  try {
    const files = await window.api.adb.listFiles(props.serial, p)
    remotePath.value = p
    remoteFiles.value = files
    selectedRemoteIndices.value = new Set()
    remotePathInput.value = p
  } catch {
    ElMessage.error(`路径不存在: ${p}`)
  }
}

// ========== 拖拽传输 ==========

function handleDragStart(e: DragEvent, file: FileItem, source: 'local' | 'remote') {
  e.dataTransfer?.setData('application/json', JSON.stringify({ file, source }))
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'copyMove'
  }
}

// 拖到设备文件区域 → 推送
function onRemoteDragOver(e: DragEvent) {
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'copy'
  }
}

function onRemoteDrop(e: DragEvent) {
  const data = e.dataTransfer?.getData('application/json')
  if (!data) return
  try {
    const { file, source } = JSON.parse(data)
    if (source === 'local') {
      // 找到拖拽的文件在列表中的索引
      const idx = localFiles.value.findIndex(f => f.name === file.name)
      if (idx >= 0) {
        selectedLocalIndices.value = new Set([idx])
        transferToDevice()
      }
    }
  } catch (err) {
    ElMessage.error('拖拽数据解析失败')
  }
}

// 拖到本地文件区域 → 拉取
function onLocalDragOver(e: DragEvent) {
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'copy'
  }
}

function onLocalDrop(e: DragEvent) {
  const data = e.dataTransfer?.getData('application/json')
  if (!data) return
  try {
    const { file, source } = JSON.parse(data)
    if (source === 'remote') {
      const idx = remoteFiles.value.findIndex(f => f.name === file.name)
      if (idx >= 0) {
        selectedRemoteIndices.value = new Set([idx])
        transferFromDevice()
      }
    }
  } catch (err) {
    ElMessage.error('拖拽数据解析失败')
  }
}

// ========== 文件传输 ==========

function joinPath(...parts: string[]): string {
  return parts
    .map((p, i) => {
      if (i === 0) return p.replace(/[/\\]+$/, '')
      return p.replace(/^[/\\]+|[/\\]+$/g, '')
    })
    .filter(Boolean)
    .join(parts[0].includes('\\') ? '\\' : '/')
}

async function transferToDevice() {
  const selected = localFiles.value.filter((_, i) => selectedLocalIndices.value.has(i))
  if (selected.length === 0) {
    ElMessage.warning('请先选择要推送的文件')
    return
  }

  let successCount = 0
  let failCount = 0

  for (const file of selected) {
    const localFilePath = joinPath(localPath.value, file.name)
    const remoteFilePath = joinPath(remotePath.value, file.name)
    try {
      await window.api.adb.pushFile(localFilePath, remoteFilePath, props.serial)
      successCount++
    } catch (err: any) {
      failCount++
      ElMessage.error(`推送失败 [${file.name}]: ${err.message || err}`)
    }
  }

  if (successCount > 0) {
    ElMessage.success(`成功推送 ${successCount} 个文件到设备`)
    loadRemoteFiles()
  }
}

async function transferFromDevice() {
  const selected = remoteFiles.value.filter((_, i) => selectedRemoteIndices.value.has(i))
  if (selected.length === 0) {
    ElMessage.warning('请先选择要拉取的文件')
    return
  }

  let successCount = 0
  let failCount = 0

  for (const file of selected) {
    const remoteFilePath = joinPath(remotePath.value, file.name)
    const localFilePath = joinPath(localPath.value, file.name)
    try {
      await window.api.adb.pullFile(remoteFilePath, localFilePath, props.serial)
      successCount++
    } catch (err: any) {
      failCount++
      ElMessage.error(`拉取失败 [${file.name}]: ${err.message || err}`)
    }
  }

  if (successCount > 0) {
    ElMessage.success(`成功拉取 ${successCount} 个文件到本地`)
    loadLocalFiles()
  }
}

// ========== 生命周期 ==========

watch(() => props.serial, () => {
  remotePath.value = '/sdcard/'
  remotePathInput.value = '/sdcard/'
  loadRemoteFiles()
})

onMounted(async () => {
  document.addEventListener('mousedown', handleGlobalMousedown)
  try {
    desktopPath.value = await window.api.fs.getDesktopPath()
    localPath.value = desktopPath.value
    localPathInput.value = desktopPath.value
    loadLocalFiles()
  } catch (err: any) {
    localPath.value = ''
    localPathInput.value = ''
    ElMessage.error(`获取桌面路径失败: ${err.message || err}`)
  }
  loadRemoteFiles()
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleGlobalMousedown)
})
</script>

<style scoped lang="scss">
.file-panel {
  display: flex;
  height: 100%;
  background: var(--bg-secondary);
}

.file-column {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.column-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border-color);
  font-size: 13px;
  color: var(--text-secondary);
}

.path-input {
  flex: 1;

  :deep(.el-input__wrapper) {
    background: transparent;
    box-shadow: none !important;
    padding: 0 4px;

    &:hover, &.is-focus {
      box-shadow: 0 0 0 1px var(--accent) inset !important;
    }
  }

  :deep(.el-input__inner) {
    font-size: 12px;
    color: var(--text-muted);
    height: 24px;
    line-height: 24px;
  }
}

.file-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 0;
}

.file-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  cursor: pointer;
  transition: background 0.1s;
  font-size: 13px;
  user-select: none;

  &:hover {
    background: var(--bg-hover);
  }

  &.selected {
    background: rgba(64, 158, 255, 0.15);
    border-left: 2px solid var(--accent);
    padding-left: 10px;
  }

  &.is-dir {
    color: var(--accent);
  }
}

.file-name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-size {
  color: var(--text-muted);
  font-size: 11px;
}

.transfer-controls {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 0 12px;
  border-left: 1px solid var(--border-color);
  border-right: 1px solid var(--border-color);
}

.empty-hint {
  padding: 20px;
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
}

// 右键菜单
.context-menu {
  position: fixed;
  z-index: 9999;
  background: var(--bg-surface, #fff);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 4px 0;
  min-width: 160px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  transform-origin: top left;
  animation: menuFadeIn 0.1s ease;
}

.context-menu.menu-flip-y {
  transform-origin: bottom left;
}

@keyframes menuFadeIn {
  from { opacity: 0; transform: scale(0.95); }
  to { opacity: 1; transform: scale(1); }
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  font-size: 13px;
  color: var(--text-primary);
  cursor: pointer;
  transition: background 0.1s;
  white-space: nowrap;

  &:hover {
    background: var(--bg-hover);
  }

  &.danger {
    color: var(--danger, #f56c6c);
  }
}
</style>
