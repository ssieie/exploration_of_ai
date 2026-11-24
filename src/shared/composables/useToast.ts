import { readonly, ref } from 'vue'

export type ToastVariant = 'info' | 'success' | 'warning' | 'error'

export interface ToastItem {
  readonly id: number
  readonly message: string
  readonly variant: ToastVariant
}

const toasts = ref<ToastItem[]>([])
let nextToastId = 1

export function useToast() {
  function dismissToast(id: number): void {
    toasts.value = toasts.value.filter((item) => item.id !== id)
  }

  function showToast(message: string, variant: ToastVariant = 'info', durationMs = 3200): number {
    const id = nextToastId++
    toasts.value = [...toasts.value, { id, message, variant }]

    if (durationMs > 0) {
      setTimeout(() => {
        dismissToast(id)
      }, durationMs)
    }

    return id
  }

  function clearToasts(): void {
    toasts.value = []
  }

  return {
    toasts: readonly(toasts),
    showToast,
    dismissToast,
    clearToasts,
  }
}
