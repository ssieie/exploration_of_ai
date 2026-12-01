import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useWorkspaceStore } from '@/stores/workspace'

describe('useWorkspaceStore', () => {
  beforeEach(() => {
    window.localStorage.clear()
    setActivePinia(createPinia())
  })

  it('filters demos by search query and category and resets cleanly', () => {
    const store = useWorkspaceStore()
    expect(store.filteredDemos).toHaveLength(6)

    store.setSearchQuery('字体')
    expect(store.filteredDemos.map((d) => d.id)).toEqual(['type-specimen'])

    store.setCategory('视觉实验')
    expect(store.filteredDemos).toHaveLength(0)

    store.resetFilters()
    expect(store.searchQuery).toBe('')
    expect(store.selectedCategory).toBe('all')
    expect(store.filteredDemos).toHaveLength(6)
  })

  it('records recent demo visits and persists to localStorage', () => {
    const store = useWorkspaceStore()
    store.recordDemoVisit('color-field')
    store.recordDemoVisit('motion-study')
    store.recordDemoVisit('color-field')

    expect(store.recentDemoIds).toEqual(['color-field', 'motion-study'])
    expect(store.recentDemos.map((d) => d.id)).toEqual(['color-field', 'motion-study'])

    const persisted = JSON.parse(window.localStorage.getItem('weiguang:recent-demos') ?? '[]')
    expect(persisted).toEqual(['color-field', 'motion-study'])
  })

  it('toggles command palette state', () => {
    const store = useWorkspaceStore()
    expect(store.isCommandPaletteOpen).toBe(false)
    store.openCommandPalette()
    expect(store.isCommandPaletteOpen).toBe(true)
    store.toggleCommandPalette()
    expect(store.isCommandPaletteOpen).toBe(false)
  })
})
