import { createDemoRegistry, type DemoModule } from '@/core/registry/demoRegistry'

export const builtinDemos: readonly DemoModule[] = [
  {
    id: 'color-field',
    title: '色彩练习场',
    description: '用颜色与渐变，构建一块自由生长的数字画布。',
    category: '视觉实验',
    number: '01',
    icon: '◒',
    tone: 'peach',
    status: 'coming-soon',
    order: 1,
    tags: ['color', 'gradient', 'canvas', '视觉'],
    highlights: ['多维色板插值与对比度校检', '支持实时导出 CSS 变量Token'],
  },
  {
    id: 'type-specimen',
    title: '字里行间',
    description: '探索字体、字距和排版节奏的微妙变化。',
    category: '排版设计',
    number: '02',
    icon: 'Aa',
    tone: 'blue',
    status: 'coming-soon',
    order: 2,
    tags: ['typography', 'font', 'layout', '排版'],
    highlights: ['可变字体字重与行高比例尺', '中英文混排视觉对齐基准线'],
  },
  {
    id: 'motion-study',
    title: '轻盈运动',
    description: '让界面元素在恰好的时机，做恰好的事。',
    category: '动效交互',
    number: '03',
    icon: '↗',
    tone: 'lime',
    status: 'coming-soon',
    order: 3,
    tags: ['motion', 'spring', 'interaction', '动效'],
    highlights: ['物理弹簧阻尼曲线对比', 'Prefers-reduced-motion 降级策略'],
  },
]

export const demoRegistry = createDemoRegistry(builtinDemos)
