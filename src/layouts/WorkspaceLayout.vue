<script setup lang="ts">
import AppSidebar from '@/layouts/components/AppSidebar.vue'
import AppTopbar from '@/layouts/components/AppTopbar.vue'
import ErrorBoundary from '@/shared/components/ErrorBoundary.vue'
</script>

<template>
  <div class="app-shell">
    <AppSidebar />
    <main class="main-panel">
      <AppTopbar />
      <ErrorBoundary>
        <RouterView />
      </ErrorBoundary>
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
}

.main-panel {
  margin-left: var(--sidebar-width);
  min-height: 100vh;
}

@media (max-width: 1050px) {
  .main-panel {
    margin-left: 220px;
  }
}

@media (max-width: 760px) {
  .main-panel {
    margin-left: 0;
  }
}
</style>
