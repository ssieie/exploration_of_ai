<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { demoRegistry } from '@/features/demos/registry'
import { useWorkspaceStore } from '@/stores/workspace'

const route = useRoute()
const store = useWorkspaceStore()

const breadcrumbLabel = computed(() => {
  if (route.name === 'demo-detail') {
    const demo = demoRegistry.getById(String(route.params.id ?? ''))
    if (demo) {
      return demo.title
    }
  }
  return route.meta.breadcrumb ?? '总览'
})
</script>

<template>
  <header class="topbar">
    <div class="breadcrumb">
      <span>工作台</span>
      <b>/</b>
      <strong>{{ breadcrumbLabel }}</strong>
    </div>

    <div class="topbar-right">
      <button
        type="button"
        class="command-trigger"
        aria-label="打开快速命令面板"
        @click="store.openCommandPalette()"
      >
        <span>快速跳转</span>
        <kbd>⌘ K</kbd>
      </button>
      <span class="topbar-divider"></span>
      <span class="live-indicator"><i></i> 已准备就绪</span>
      <span class="topbar-divider date-divider"></span>
      <span class="date-label">创意持续发生 <span>✳</span></span>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  height: var(--topbar-height);
  padding: 0 5.2%;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.breadcrumb {
  display: flex;
  gap: 10px;
  align-items: center;
  font-size: 11px;
  color: var(--muted-light);
}

.breadcrumb b {
  font-weight: 400;
  color: #d0d4ce;
}

.breadcrumb strong {
  font-weight: 500;
  color: var(--ink-soft);
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

.command-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  font-size: 10px;
  color: var(--muted);
  cursor: pointer;
  transition:
    border-color 0.2s,
    color 0.2s;
}

.command-trigger:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}

.command-trigger kbd {
  font: 8px var(--mono);
  color: #a5ada5;
}

.live-indicator {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 10px;
  color: #818b82;
}

.live-indicator i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #8aa68b;
  box-shadow: 0 0 0 3px #e9efe7;
}

.topbar-divider {
  height: 15px;
  width: 1px;
  background: #e2e4dd;
}

.date-label {
  font-size: 10px;
  color: #929b92;
}

.date-label span {
  margin-left: 4px;
  color: #8ea18b;
}

@media (max-width: 760px) {
  .topbar {
    height: 48px;
    padding: 0 18px;
  }

  .topbar-right {
    gap: 9px;
  }

  .date-label,
  .date-divider {
    display: none;
  }
}
</style>
