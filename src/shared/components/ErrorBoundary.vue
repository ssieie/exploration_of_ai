<script setup lang="ts">
import { onErrorCaptured, ref } from 'vue'
import { type AppError, normalizeError } from '@/core/errors/AppError'
import { createLogger } from '@/core/logger/logger'

interface Props {
  fallbackTitle?: string
  resetLabel?: string
}

const props = withDefaults(defineProps<Props>(), {
  fallbackTitle: '当前视图渲染异常',
  resetLabel: '重新加载视图',
})

const emit = defineEmits<{
  error: [error: AppError]
  reset: []
}>()

const logger = createLogger('ErrorBoundary')
const capturedError = ref<AppError | null>(null)

onErrorCaptured((err, _instance, info) => {
  const normalized = normalizeError(err)
  capturedError.value = normalized
  logger.error(normalized.message, {
    code: normalized.code,
    info,
  })
  emit('error', normalized)
  return false
})

function handleReset() {
  capturedError.value = null
  emit('reset')
}
</script>

<template>
  <div v-if="capturedError" class="error-boundary" role="alert">
    <span class="error-icon" aria-hidden="true">✳</span>
    <div class="error-body">
      <strong>{{ props.fallbackTitle }}</strong>
      <p>{{ capturedError.message }}</p>
      <span class="error-code">CODE: {{ capturedError.code }}</span>
    </div>
    <button type="button" class="retry-button" @click="handleReset">
      {{ props.resetLabel }}
    </button>
  </div>
  <slot v-else />
</template>

<style scoped>
.error-boundary {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  max-width: 640px;
  margin: 48px auto;
  padding: 20px 22px;
  border: 1px solid #e6d5ce;
  border-radius: var(--radius-md);
  background: #fdf9f7;
}

.error-icon {
  color: #be745f;
  font-size: 18px;
  line-height: 1.4;
}

.error-body {
  flex: 1;
}

.error-body strong {
  display: block;
  font-family: var(--serif);
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
}

.error-body p {
  margin: 6px 0 8px;
  font-size: 12px;
  line-height: 1.6;
  color: #7c6f6a;
}

.error-code {
  font: 9px var(--mono);
  letter-spacing: 0.8px;
  color: #a4948e;
}

.retry-button {
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  padding: 7px 12px;
  font-size: 11px;
  color: var(--green-active-text);
  cursor: pointer;
  transition: background 0.2s;
}

.retry-button:hover {
  background: var(--green-active-bg);
}
</style>
