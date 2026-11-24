import type { Component } from 'vue'
import { RegistryError } from '@/core/errors/AppError'

export type DemoTone = 'peach' | 'blue' | 'lime'
export type DemoStatus = 'ready' | 'preview' | 'coming-soon'

export interface DemoModule {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly category: string
  readonly number: string
  readonly icon: string
  readonly tone: DemoTone
  readonly status: DemoStatus
  readonly order: number
  readonly tags?: readonly string[]
  readonly highlights?: readonly string[]
  readonly component?: () => Promise<{ default: Component }>
}

export interface DemoRegistry {
  register(module: DemoModule): void
  registerAll(modules: readonly DemoModule[]): void
  getById(id: string): DemoModule | undefined
  has(id: string): boolean
  list(): readonly DemoModule[]
  categories(): readonly string[]
  search(query: string, category?: string): readonly DemoModule[]
}

const VALID_TONES: ReadonlySet<DemoTone> = new Set(['peach', 'blue', 'lime'])
const VALID_STATUSES: ReadonlySet<DemoStatus> = new Set(['ready', 'preview', 'coming-soon'])

function validateDemoModule(module: DemoModule): void {
  if (!module.id.trim() || !/^[a-z0-9-]+$/.test(module.id)) {
    throw new RegistryError('Demo 模块 ID 必须是非空 kebab-case 字符串', { id: module.id })
  }
  if (!module.title.trim()) {
    throw new RegistryError('Demo 模块缺少 title', { id: module.id })
  }
  if (!VALID_TONES.has(module.tone)) {
    throw new RegistryError('Demo 模块 tone 无效', { id: module.id, tone: module.tone })
  }
  if (!VALID_STATUSES.has(module.status)) {
    throw new RegistryError('Demo 模块 status 无效', { id: module.id, status: module.status })
  }
}

/**
 * 可扩展的插件化 Demo 注册中心，隔离模块定义与壳层导航/路由。
 */
export function createDemoRegistry(initialModules: readonly DemoModule[] = []): DemoRegistry {
  const store = new Map<string, DemoModule>()
  const usedNumbers = new Set<string>()

  function register(module: DemoModule): void {
    validateDemoModule(module)
    if (store.has(module.id)) {
      throw new RegistryError(`重复注册 Demo 模块: ${module.id}`, { id: module.id })
    }
    if (usedNumbers.has(module.number)) {
      throw new RegistryError(`重复的 Demo 编号: ${module.number}`, {
        id: module.id,
        number: module.number,
      })
    }
    store.set(module.id, Object.freeze({ ...module }))
    usedNumbers.add(module.number)
  }

  function registerAll(modules: readonly DemoModule[]): void {
    for (const mod of modules) {
      register(mod)
    }
  }

  function list(): readonly DemoModule[] {
    return [...store.values()].sort((a, b) => a.order - b.order)
  }

  function categories(): readonly string[] {
    return [...new Set(list().map((item) => item.category))]
  }

  function search(query: string, category?: string): readonly DemoModule[] {
    const normalizedQuery = query.trim().toLowerCase()
    const normalizedCategory = category?.trim()

    return list().filter((demo) => {
      if (
        normalizedCategory &&
        normalizedCategory !== 'all' &&
        demo.category !== normalizedCategory
      ) {
        return false
      }
      if (!normalizedQuery) {
        return true
      }
      const haystack = [
        demo.title,
        demo.description,
        demo.category,
        demo.number,
        ...(demo.tags ?? []),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(normalizedQuery)
    })
  }

  registerAll(initialModules)

  return {
    register,
    registerAll,
    getById: (id) => store.get(id),
    has: (id) => store.has(id),
    list,
    categories,
    search,
  }
}
