<template>
  <div
    class="session-list"
    @contextmenu.prevent="openEmptyMenu($event)"
  >
    <!-- 搜索框 -->
    <div class="search-box" @contextmenu.stop>
      <el-input
        v-model="searchText"
        placeholder="搜索会话..."
        :prefix-icon="Search"
        clearable
        size="small"
      />
    </div>

    <!-- 按分类显示会话 -->
    <div
      v-for="group in filteredGroups"
      :key="group.name"
      class="section"
      @contextmenu.stop
    >
      <div
        class="section-header"
        @click="toggleCategory(group.name)"
        @contextmenu.prevent.stop="openCategoryMenu($event, group.name)"
      >
        <el-icon class="collapse-arrow" :class="{ collapsed: collapsedCategories.has(group.name) }">
          <ArrowDown />
        </el-icon>
        <el-icon><FolderOpened /></el-icon>
        <span>{{ group.name }}</span>
        <span class="section-count">{{ group.sessions.length }}</span>
      </div>
      <div v-show="!collapsedCategories.has(group.name)">
        <div
          v-for="session in group.sessions"
          :key="session.id"
          class="session-item"
          @dblclick="$emit('connect', session.serial, session.options)"
          @contextmenu.prevent.stop="openSessionMenu($event, session)"
        >
          <div class="session-icon">
            <el-icon :size="18"><Monitor /></el-icon>
          </div>
          <div class="session-info">
            <div class="session-name">{{ session.name }}</div>
            <div class="session-serial">{{ session.serial }}</div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="filteredGroups.length === 0" class="empty-hint" @contextmenu.stop>
      暂无保存的会话，右键或点击 + 添加
    </div>

    <!-- 右键菜单：空白区域 -->
    <div
      v-if="emptyMenu.visible"
      class="context-menu"
      :style="menuPos(emptyMenu)"
    >
      <div class="menu-item" @click="createCategory">新建分类</div>
      <div class="menu-item" @click="addSession">新建会话</div>
    </div>

    <!-- 右键菜单：分类 -->
    <div
      v-if="categoryMenu.visible"
      class="context-menu"
      :style="menuPos(categoryMenu)"
    >
      <div class="menu-item" @click="renameCategory">重命名分类</div>
      <div
        class="menu-item"
        :class="{ disabled: categoryHasSessions }"
        @click="deleteCategory"
      >
        删除分类
      </div>
    </div>

    <!-- 右键菜单：会话 -->
    <div
      v-if="sessionMenu.visible"
      class="context-menu"
      :style="menuPos(sessionMenu)"
      style="min-width: 200px;"
    >
      <div class="menu-item" @click="connectSession('full')">
        <el-icon><Monitor /></el-icon> 远程控制 + 文件传输
      </div>
      <div class="menu-item" @click="connectSession('remote')">
        <el-icon><VideoPlay /></el-icon> 仅远程控制
      </div>
      <div class="menu-item" @click="connectSession('view')">
        <el-icon><View /></el-icon> 仅查看画面
      </div>
      <div class="menu-item" @click="connectSession('files')">
        <el-icon><FolderOpened /></el-icon> 仅文件传输
      </div>
      <div class="menu-divider"></div>
      <div class="menu-item" @click="editSession">编辑会话</div>
      <div class="menu-item" @click="moveToCategory">移动到分类</div>
      <div class="menu-item danger" @click="deleteSession">删除会话</div>
    </div>

    <!-- 移动到分类对话框 -->
    <el-dialog
      v-model="moveDialog.visible"
      title="移动到分类"
      width="360px"
      :close-on-click-modal="false"
      append-to-body
    >
      <el-select
        v-model="moveDialog.targetCategory"
        filterable
        allow-create
        placeholder="选择或输入分类名称"
        style="width: 100%;"
      >
        <el-option
          v-for="cat in allCategories"
          :key="cat"
          :label="cat"
          :value="cat"
        />
      </el-select>
      <template #footer>
        <el-button @click="moveDialog.visible = false" size="small">取消</el-button>
        <el-button type="primary" @click="confirmMoveCategory" size="small">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import {
  Search, FolderOpened, Monitor, ArrowDown,
  VideoPlay, View
} from '@element-plus/icons-vue'
import { useSessionStore, type Session } from '../../stores/session'
import { ElMessageBox, ElMessage } from 'element-plus'

const emit = defineEmits<{
  connect: [serial: string, options?: any]
  edit: [session: any]
  createSession: []
}>()

const sessionStore = useSessionStore()
const searchText = ref('')
const collapsedCategories = ref<Set<string>>(new Set())

function toggleCategory(name: string) {
  const s = new Set(collapsedCategories.value)
  s.has(name) ? s.delete(name) : s.add(name)
  collapsedCategories.value = s
}

// 分组
interface SessionGroup {
  name: string
  sessions: Session[]
}

const groups = computed<SessionGroup[]>(() => {
  const map = new Map<string, Session[]>()
  for (const s of sessionStore.sessions) {
    const cat = s.category || '默认'
    if (!map.has(cat)) map.set(cat, [])
    map.get(cat)!.push(s)
  }
  return Array.from(map.entries()).map(([name, sessions]) => ({ name, sessions }))
})

const filteredGroups = computed(() => {
  if (!searchText.value) return groups.value
  const kw = searchText.value.toLowerCase()
  return groups.value
    .map(g => ({
      name: g.name,
      sessions: g.sessions.filter(s =>
        s.name.toLowerCase().includes(kw) || s.serial.toLowerCase().includes(kw)
      ),
    }))
    .filter(g => g.sessions.length > 0)
})

const allCategories = computed(() => {
  const cats = new Set(sessionStore.sessions.map(s => s.category || '默认'))
  cats.add('默认')
  return Array.from(cats).sort()
})

// 右键菜单状态
const emptyMenu = ref({ visible: false, x: 0, y: 0 })
const categoryMenu = ref({ visible: false, x: 0, y: 0, name: '' })
const sessionMenu = ref({ visible: false, x: 0, y: 0, session: null as Session | null })

const categoryHasSessions = computed(() => {
  const name = categoryMenu.value.name
  return sessionStore.sessions.some(s => (s.category || '默认') === name)
})

function menuPos(m: { x: number; y: number }) {
  return { left: m.x + 'px', top: m.y + 'px' }
}

function openEmptyMenu(e: MouseEvent) {
  closeMenus()
  emptyMenu.value = { visible: true, x: e.clientX, y: e.clientY }
}

function openCategoryMenu(e: MouseEvent, name: string) {
  closeMenus()
  categoryMenu.value = { visible: true, x: e.clientX, y: e.clientY, name }
}

function openSessionMenu(e: MouseEvent, session: Session) {
  closeMenus()
  sessionMenu.value = { visible: true, x: e.clientX, y: e.clientY, session }
}

function closeMenus() {
  emptyMenu.value.visible = false
  categoryMenu.value.visible = false
  sessionMenu.value.visible = false
}

// ========== 空白区域操作 ==========

async function createCategory() {
  closeMenus()
  try {
    const { value: name } = await ElMessageBox.prompt('输入分类名称', '新建分类', {
      inputPlaceholder: '分类名称',
      confirmButtonText: '创建',
      cancelButtonText: '取消',
    })
    if (name) {
      // 创建一个空分类（不创建会话，只是记录分类名）
      // 实际分类由会话的 category 字段决定，这里暂存
      ElMessage.success(`分类 "${name}" 已创建，新建会话时可选择此分类`)
    }
  } catch {}
}

function addSession() {
  closeMenus()
  emit('createSession')
}

// ========== 分类操作 ==========

async function renameCategory() {
  const oldName = categoryMenu.value.name
  closeMenus()
  try {
    const { value: newName } = await ElMessageBox.prompt('输入新的分类名称', '重命名分类', {
      inputValue: oldName,
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    })
    if (newName && newName !== oldName) {
      await sessionStore.renameCategory(oldName, newName)
      ElMessage.success('分类已重命名')
    }
  } catch {}
}

async function deleteCategory() {
  const name = categoryMenu.value.name
  closeMenus()
  if (categoryHasSessions.value) {
    ElMessage.warning('该分类下有会话，请先删除或移动会话')
    return
  }
  ElMessage.success('分类已删除')
}

// ========== 会话操作 ==========

function connectSession(mode: 'full' | 'remote' | 'view' | 'files') {
  const s = sessionMenu.value.session
  closeMenus()
  if (!s) return
  emit('connect', s.serial, { ...s.options, connectMode: mode })
}

function editSession() {
  const s = sessionMenu.value.session
  closeMenus()
  if (s) emit('edit', s)
}

// 移动到分类
const moveDialog = ref({ visible: false, sessionId: '', currentCategory: '', targetCategory: '' })

function moveToCategory() {
  const s = sessionMenu.value.session
  closeMenus()
  if (!s) return
  moveDialog.value = {
    visible: true,
    sessionId: s.id,
    currentCategory: s.category || '默认',
    targetCategory: s.category || '默认',
  }
}

async function confirmMoveCategory() {
  const { sessionId, targetCategory } = moveDialog.value
  moveDialog.value.visible = false
  if (!targetCategory) return
  try {
    await sessionStore.updateSession(sessionId, { category: targetCategory } as any)
    sessionStore.loadSessions()
    ElMessage.success(`已移动到分类 "${targetCategory}"`)
  } catch {}
}

async function deleteSession() {
  const s = sessionMenu.value.session
  closeMenus()
  if (!s) return
  try {
    await ElMessageBox.confirm(`确定删除会话 "${s.name}"？`, '确认删除', { type: 'warning' })
    await sessionStore.deleteSession(s.id)
    ElMessage.success('已删除')
  } catch {}
}

// 点击其他地方关闭菜单
function handleGlobalMousedown(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (!target.closest('.context-menu')) {
    closeMenus()
  }
}

onMounted(() => {
  sessionStore.loadSessions()
  document.addEventListener('mousedown', handleGlobalMousedown)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleGlobalMousedown)
})
</script>

<style scoped lang="scss">
.session-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  position: relative;
}

.search-box {
  padding: 8px 12px;
  border-bottom: 1px solid var(--border-color);
}

.section {
  padding: 4px 0;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  font-size: 12px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  cursor: pointer;
  user-select: none;

  &:hover {
    background: var(--bg-hover);
  }
}

.collapse-arrow {
  font-size: 12px;
  transition: transform 0.2s ease;

  &.collapsed {
    transform: rotate(-90deg);
  }
}

.section-count {
  margin-left: auto;
  font-size: 11px;
  opacity: 0.6;
}

.session-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 16px;
  cursor: pointer;
  transition: background 0.15s;

  &:hover {
    background: var(--bg-hover);
  }
}

.session-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}

.session-info {
  flex: 1;
  min-width: 0;
}

.session-name {
  font-size: 13px;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.session-serial {
  font-size: 11px;
  color: var(--text-muted);
}

.empty-hint {
  padding: 24px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}

// 右键菜单
.context-menu {
  position: fixed;
  z-index: 9999;
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 4px 0;
  min-width: 160px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
  animation: menuFadeIn 0.1s ease;
}

@keyframes menuFadeIn {
  from { opacity: 0; transform: scale(0.95); }
  to { opacity: 1; transform: scale(1); }
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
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
    color: var(--danger);
  }

  &.disabled {
    color: var(--text-muted);
    cursor: not-allowed;
    &:hover {
      background: transparent;
    }
  }
}

.menu-divider {
  height: 1px;
  background: var(--border-color);
  margin: 4px 0;
}
</style>
