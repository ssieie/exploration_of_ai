import { defineComponent, h } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { mount, flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import App from '@/app/App.vue'
import { createAppRouter } from '@/router'
import ErrorBoundary from '@/shared/components/ErrorBoundary.vue'

async function mountAppAt(initialPath = '/') {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory())
  await router.push(initialPath)
  await router.isReady()

  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
    },
  })
  await flushPromises()
  return { wrapper, router }
}

describe('Application routing and components', () => {
  it('renders overview page and filters demos via search input', async () => {
    const { wrapper } = await mountAppAt('/')

    expect(wrapper.text()).toContain('把灵感，做出来。')
    expect(wrapper.findAll('.demo-card')).toHaveLength(6)

    const searchInput = wrapper.find('input[aria-label="搜索 demo"]')
    await searchInput.setValue('轻盈运动')

    expect(wrapper.findAll('.demo-card')).toHaveLength(1)
    expect(wrapper.text()).toContain('轻盈运动')
  })

  it('navigates to demo detail page and redirects unknown demos to 404', async () => {
    const { wrapper, router } = await mountAppAt('/demos/color-field')

    expect(wrapper.text()).toContain('色彩练习场')
    expect(wrapper.text()).toContain('实验 01')

    await router.push('/demos/non-existent')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('not-found')
    expect(wrapper.text()).toContain('ERROR 404')

    const direct = await mountAppAt('/demos/unknown-entry')
    expect(direct.router.currentRoute.value.name).toBe('not-found')
    expect(direct.wrapper.text()).toContain('ERROR 404')
  })

  it('mounts the Three.js astrolabe studio gracefully when WebGL is unavailable', async () => {
    const { wrapper } = await mountAppAt('/demos/celestial-astrolabe')

    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('星轨浑仪参数化建模台')
    })

    expect(wrapper.text()).toContain('星轨浑仪工坊')
    expect(wrapper.text()).toContain('实验 04')
    expect(wrapper.text()).toContain('WebGL 3D 视口不可用')
  })

  it('mounts the Sky Sanctuary 3D biome studio gracefully when WebGL is unavailable', async () => {
    const { wrapper } = await mountAppAt('/demos/sky-sanctuary')

    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('浮屿秘境生态沙盘')
    })

    expect(wrapper.text()).toContain('浮屿秘境')
    expect(wrapper.text()).toContain('实验 05')
    expect(wrapper.text()).toContain('WebGL 3D 视口不可用')
  })

  it('mounts the Pelican Beach Cyclist 3D studio gracefully when WebGL is unavailable', async () => {
    const { wrapper } = await mountAppAt('/demos/pelican-beach')

    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('叮铃挥翅')
    })

    expect(wrapper.text()).toContain('海岸鹈鹕单车手')
    expect(wrapper.text()).toContain('实验 06')
    expect(wrapper.text()).toContain('WebGL 3D 视口不可用')
  })

  it('isolates child component errors inside ErrorBoundary', async () => {
    const Bomb = defineComponent({
      setup() {
        return () => {
          throw new Error('simulated render crash')
        }
      },
    })

    const wrapper = mount(ErrorBoundary, {
      slots: {
        default: () => h(Bomb),
      },
    })

    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('simulated render crash')
  })
})
