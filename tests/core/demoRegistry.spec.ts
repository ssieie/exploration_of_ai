import { describe, expect, it } from 'vitest'
import { RegistryError } from '@/core/errors/AppError'
import { createDemoRegistry, type DemoModule } from '@/core/registry/demoRegistry'

const sampleA: DemoModule = {
  id: 'alpha-lab',
  title: 'Alpha Lab',
  description: 'Color experiment',
  category: '视觉实验',
  number: '01',
  icon: '◒',
  tone: 'peach',
  status: 'ready',
  order: 2,
  tags: ['color'],
}

const sampleB: DemoModule = {
  id: 'beta-lab',
  title: 'Beta Lab',
  description: 'Motion physics',
  category: '动效交互',
  number: '02',
  icon: '↗',
  tone: 'lime',
  status: 'coming-soon',
  order: 1,
  tags: ['spring'],
}

describe('createDemoRegistry', () => {
  it('registers, sorts by order, lists categories, and searches modules', () => {
    const registry = createDemoRegistry([sampleA, sampleB])

    expect(registry.list().map((d) => d.id)).toEqual(['beta-lab', 'alpha-lab'])
    expect(registry.categories()).toEqual(['动效交互', '视觉实验'])
    expect(registry.search('color')).toHaveLength(1)
    expect(registry.search('', '动效交互').map((d) => d.id)).toEqual(['beta-lab'])
  })

  it('throws RegistryError on duplicate id or duplicate number', () => {
    const registry = createDemoRegistry([sampleA])

    expect(() => registry.register({ ...sampleA, number: '99' })).toThrow(RegistryError)
    expect(() => registry.register({ ...sampleB, number: '01' })).toThrow(RegistryError)
    expect(() => registry.register({ ...sampleB, id: 'Invalid ID' })).toThrow(RegistryError)
  })
})
