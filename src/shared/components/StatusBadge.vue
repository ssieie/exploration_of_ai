<script setup lang="ts">
import { computed } from 'vue'
import type { DemoStatus } from '@/core/registry/demoRegistry'

interface Props {
  status: DemoStatus
  size?: 'sm' | 'md'
}

const props = withDefaults(defineProps<Props>(), {
  size: 'sm',
})

const STATUS_MAP: Record<
  DemoStatus,
  { label: string; dotColor: string; bg: string; color: string }
> = {
  ready: {
    label: '可体验',
    dotColor: '#679370',
    bg: '#ebf3ec',
    color: '#3f6347',
  },
  preview: {
    label: '预览中',
    dotColor: '#c98c5b',
    bg: '#f6efe7',
    color: '#8e6240',
  },
  'coming-soon': {
    label: '即将开放',
    dotColor: '#a8b29e',
    bg: '#f0f2eb',
    color: '#899288',
  },
}

const meta = computed(() => STATUS_MAP[props.status])
</script>

<template>
  <span
    class="status-badge"
    :class="`size-${props.size}`"
    :style="{ backgroundColor: meta.bg, color: meta.color }"
  >
    <i :style="{ backgroundColor: meta.dotColor }"></i>
    {{ meta.label }}
  </span>
</template>

<style scoped>
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
}

.status-badge i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
}

.size-sm {
  padding: 4px 7px;
  font-size: 9px;
}

.size-md {
  padding: 7px 11px;
  font-size: 10px;
}
</style>
