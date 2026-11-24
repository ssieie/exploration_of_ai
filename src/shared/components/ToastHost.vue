<script setup lang="ts">
import { useToast } from '@/shared/composables/useToast'

const { toasts, dismissToast } = useToast()
</script>

<template>
  <Teleport to="body">
    <div class="toast-host" aria-live="polite" aria-atomic="true">
      <div
        v-for="item in toasts"
        :key="item.id"
        class="toast-item"
        :class="`variant-${item.variant}`"
        role="status"
      >
        <span class="toast-dot" aria-hidden="true"></span>
        <span class="toast-message">{{ item.message }}</span>
        <button
          type="button"
          class="toast-close"
          aria-label="关闭通知"
          @click="dismissToast(item.id)"
        >
          ×
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-host {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: var(--z-toast);
  display: grid;
  gap: 8px;
  max-width: min(360px, calc(100vw - 32px));
}

.toast-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: var(--surface);
  box-shadow: var(--shadow-card);
  font-size: 12px;
  color: var(--ink);
  animation: rise-in 0.2s ease-out both;
}

.toast-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--green);
}

.variant-error .toast-dot {
  background: #be745f;
}

.variant-warning .toast-dot {
  background: #c98c5b;
}

.toast-message {
  flex: 1;
}

.toast-close {
  border: 0;
  background: transparent;
  font-size: 15px;
  color: var(--muted);
  cursor: pointer;
}
</style>
