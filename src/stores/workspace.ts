import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { demoRegistry } from '@/features/demos/registry'

const RECENT_STORAGE_KEY = 'weiguang:recent-demos'
const MAX_RECENT_ITEMS = 5

function loadRecentIds(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((id): id is string => typeof id === 'string' && demoRegistry.has(id))
  } catch {
    return []
  }
}

function saveRecentIds(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(ids))
  } catch {
    // 存储空间受限或隐私模式下安全忽略
  }
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const searchQuery = ref('')
  const selectedCategory = ref('all')
  const recentDemoIds = ref<string[]>(loadRecentIds())
  const isCommandPaletteOpen = ref(false)

  const allDemos = computed(() => demoRegistry.list())
  const categories = computed(() => demoRegistry.categories())
  const filteredDemos = computed(() =>
    demoRegistry.search(searchQuery.value, selectedCategory.value),
  )

  const recentDemos = computed(() =>
    recentDemoIds.value
      .map((id) => demoRegistry.getById(id))
      .filter((item): item is NonNullable<typeof item> => item !== undefined),
  )

  function setSearchQuery(value: string): void {
    searchQuery.value = value
  }

  function setCategory(category: string): void {
    selectedCategory.value = category
  }

  function resetFilters(): void {
    searchQuery.value = ''
    selectedCategory.value = 'all'
  }

  function recordDemoVisit(demoId: string): void {
    if (!demoRegistry.has(demoId)) return
    const updated = [demoId, ...recentDemoIds.value.filter((id) => id !== demoId)].slice(
      0,
      MAX_RECENT_ITEMS,
    )
    recentDemoIds.value = updated
    saveRecentIds(updated)
  }

  function openCommandPalette(): void {
    isCommandPaletteOpen.value = true
  }

  function closeCommandPalette(): void {
    isCommandPaletteOpen.value = false
  }

  function toggleCommandPalette(): void {
    isCommandPaletteOpen.value = !isCommandPaletteOpen.value
  }

  return {
    searchQuery,
    selectedCategory,
    recentDemoIds,
    isCommandPaletteOpen,
    allDemos,
    categories,
    filteredDemos,
    recentDemos,
    setSearchQuery,
    setCategory,
    resetFilters,
    recordDemoVisit,
    openCommandPalette,
    closeCommandPalette,
    toggleCommandPalette,
  }
})
