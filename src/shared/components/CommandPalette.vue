<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { demoRegistry } from '@/features/demos/registry'
import { useKeyboardShortcut } from '@/shared/composables/useKeyboardShortcut'
import { useWorkspaceStore } from '@/stores/workspace'

const router = useRouter()
const store = useWorkspaceStore()

const inputRef = ref<HTMLInputElement | null>(null)
const paletteQuery = ref('')
const activeIndex = ref(0)

interface PaletteEntry {
  id: string
  title: string
  subtitle: string
  icon: string
  to: string
  badge: string
}

const entries = computed<PaletteEntry[]>(() => {
  const overviewEntry: PaletteEntry = {
    id: 'overview',
    title: '总览工作台',
    subtitle: '浏览全部实验模块与最近访问记录',
    icon: '⌂',
    to: '/',
    badge: 'HOME',
  }

  const demoEntries: PaletteEntry[] = demoRegistry.search(paletteQuery.value).map((demo) => ({
    id: demo.id,
    title: demo.title,
    subtitle: `${demo.category} · ${demo.description}`,
    icon: demo.icon,
    to: `/demos/${demo.id}`,
    badge: demo.number,
  }))

  const q = paletteQuery.value.trim().toLowerCase()
  if (!q || '总览工作台 overview home'.includes(q)) {
    return [overviewEntry, ...demoEntries]
  }
  return demoEntries
})

watch(
  () => store.isCommandPaletteOpen,
  async (open) => {
    if (open) {
      paletteQuery.value = ''
      activeIndex.value = 0
      await nextTick()
      inputRef.value?.focus()
    }
  },
)

watch(entries, (list) => {
  if (activeIndex.value >= list.length) {
    activeIndex.value = 0
  }
})

useKeyboardShortcut({
  key: 'k',
  metaOrCtrl: true,
  handler: () => {
    store.toggleCommandPalette()
  },
})

useKeyboardShortcut({
  key: 'Escape',
  preventDefault: false,
  handler: () => {
    if (store.isCommandPaletteOpen) {
      store.closeCommandPalette()
    }
  },
})

function moveSelection(delta: number) {
  const count = entries.value.length
  if (count === 0) return
  activeIndex.value = (activeIndex.value + delta + count) % count
}

function selectEntry(entry?: PaletteEntry) {
  if (!entry) return
  store.closeCommandPalette()
  void router.push(entry.to)
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="store.isCommandPaletteOpen"
      class="palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="快速导航命令面板"
      @click.self="store.closeCommandPalette()"
    >
      <div class="palette-panel">
        <div class="palette-input-row">
          <span class="palette-search-icon" aria-hidden="true">⌕</span>
          <input
            ref="inputRef"
            v-model="paletteQuery"
            type="search"
            placeholder="输入实验名称、分类或关键词跳转…"
            aria-label="命令面板搜索"
            @keydown.down.prevent="moveSelection(1)"
            @keydown.up.prevent="moveSelection(-1)"
            @keydown.enter.prevent="selectEntry(entries[activeIndex])"
          />
          <kbd>ESC</kbd>
        </div>

        <div class="palette-list" role="listbox">
          <button
            v-for="(entry, idx) in entries"
            :key="entry.id"
            type="button"
            role="option"
            :aria-selected="idx === activeIndex"
            class="palette-item"
            :class="{ active: idx === activeIndex }"
            @mouseenter="activeIndex = idx"
            @click="selectEntry(entry)"
          >
            <span class="item-icon">{{ entry.icon }}</span>
            <span class="item-copy">
              <strong>{{ entry.title }}</strong>
              <small>{{ entry.subtitle }}</small>
            </span>
            <span class="item-badge">{{ entry.badge }}</span>
          </button>

          <div v-if="entries.length === 0" class="palette-empty">
            没有匹配的实验模块，请换个关键词试试。
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.palette-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: grid;
  place-items: start center;
  padding: 12vh 16px 16px;
  background: rgba(38, 51, 45, 0.22);
  backdrop-filter: blur(4px);
}

.palette-panel {
  width: min(540px, 100%);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-modal);
  overflow: hidden;
  animation: rise-in 0.18s ease-out both;
}

.palette-input-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 16px;
  border-bottom: 1px solid var(--line);
}

.palette-search-icon {
  font-size: 18px;
  color: var(--muted);
  transform: rotate(-20deg);
}

.palette-input-row input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 13px;
  color: var(--ink);
}

.palette-input-row kbd {
  font: 9px var(--mono);
  color: var(--muted);
  border: 1px solid var(--line);
  border-radius: 3px;
  padding: 3px 6px;
}

.palette-list {
  max-height: 320px;
  overflow-y: auto;
  padding: 8px;
  display: grid;
  gap: 4px;
}

.palette-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s;
}

.palette-item.active {
  background: var(--green-active-bg);
}

.item-icon {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: var(--radius-sm);
  background: var(--paper);
  color: var(--green);
  font-size: 14px;
}

.item-copy {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}

.item-copy strong {
  font-family: var(--serif);
  font-size: 13px;
  font-weight: 500;
  color: var(--ink);
}

.item-copy small {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-badge {
  font: 9px var(--mono);
  color: var(--muted);
}

.palette-empty {
  padding: 28px 16px;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}
</style>
