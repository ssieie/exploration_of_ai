import { onMounted, onUnmounted } from 'vue'

export interface KeyboardShortcutOptions {
  key: string
  metaOrCtrl?: boolean
  shift?: boolean
  alt?: boolean
  preventDefault?: boolean
  handler: (event: KeyboardEvent) => void
}

/**
 * 声明式全局快捷键注册，随组件生命周期自动挂载与清理。
 */
export function useKeyboardShortcut(options: KeyboardShortcutOptions): void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== options.key.toLowerCase()) {
      return
    }
    if (options.metaOrCtrl && !(event.metaKey || event.ctrlKey)) {
      return
    }
    if (options.shift && !event.shiftKey) {
      return
    }
    if (options.alt && !event.altKey) {
      return
    }
    if (options.preventDefault !== false) {
      event.preventDefault()
    }
    options.handler(event)
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
  })

  onUnmounted(() => {
    window.removeEventListener('keydown', onKeyDown)
  })
}
