<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { appConfig } from '@/core/config/env'
import { demoRegistry } from '@/features/demos/registry'
import { useToast } from '@/shared/composables/useToast'
import { useWorkspaceStore } from '@/stores/workspace'

const route = useRoute()
const router = useRouter()
const store = useWorkspaceStore()
const { showToast } = useToast()

const navItems = computed(() => [
  { id: 'overview', label: '总览', icon: '⌂', to: '/', tag: undefined },
  ...demoRegistry.list().map((demo) => ({
    id: demo.id,
    label: demo.title,
    icon: demo.icon,
    to: `/demos/${demo.id}`,
    tag: demo.number,
  })),
])

function isActive(id: string): boolean {
  if (id === 'overview') {
    return route.name === 'overview'
  }
  return route.name === 'demo-detail' && route.params.id === id
}

function navigateTo(to: string) {
  void router.push(to)
}

function showWorkspaceInfo() {
  showToast(`微光 Demo Lab v${appConfig.appVersion} (${appConfig.env}) · 按 ⌘K 快速跳转`, 'info')
}
</script>

<template>
  <aside class="sidebar">
    <RouterLink class="brand" to="/" aria-label="微光 Demo Lab 首页">
      <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
      <span class="brand-copy">
        <strong>微光</strong>
        <small>DEMO LAB</small>
      </span>
    </RouterLink>

    <div class="workspace-label">工作台 <span>WORKSPACE</span></div>

    <nav class="primary-nav" aria-label="主导航">
      <button
        v-for="item in navItems"
        :key="item.id"
        type="button"
        class="nav-item"
        :class="{ active: isActive(item.id) }"
        :aria-current="isActive(item.id) ? 'page' : undefined"
        @click="navigateTo(item.to)"
      >
        <span class="nav-icon" aria-hidden="true">{{ item.icon }}</span>
        <span class="nav-label">{{ item.label }}</span>
        <span v-if="item.tag" class="nav-count">{{ item.tag }}</span>
        <span v-else class="nav-arrow" aria-hidden="true">↗</span>
      </button>
    </nav>

    <div class="sidebar-bottom">
      <div class="sidebar-note">
        <span class="note-spark" aria-hidden="true">✳</span>
        <p>灵感不必很大，<br />从一个小小的想法开始。</p>
        <span class="note-caption">KEEP MAKING THINGS</span>
      </div>

      <div class="profile-row">
        <div class="avatar" aria-hidden="true">微</div>
        <div class="profile-copy">
          <strong>创作空间</strong>
          <span>v{{ appConfig.appVersion }} · {{ store.allDemos.length }} 个实验</span>
        </div>
        <button
          type="button"
          class="more-button"
          aria-label="查看工作台环境信息"
          @click="showWorkspaceInfo"
        >
          ···
        </button>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  width: var(--sidebar-width);
  padding: 31px 20px 18px 23px;
  background: var(--surface);
  border-right: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  z-index: var(--z-sidebar);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 62px 4px;
  color: inherit;
  text-decoration: none;
}

.brand-mark {
  height: 30px;
  width: 30px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
  padding: 5px;
  border: 1px solid #cad3c7;
  border-radius: 50%;
  transform: rotate(-24deg);
}

.brand-mark span {
  display: block;
  width: 4px;
  border-radius: 5px;
  background: #63856d;
}

.brand-mark span:nth-child(1) {
  height: 9px;
}
.brand-mark span:nth-child(2) {
  height: 15px;
}
.brand-mark span:nth-child(3) {
  height: 11px;
}

.brand-copy {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.brand-copy strong {
  font-family: var(--serif);
  font-size: 19px;
  font-weight: 600;
  letter-spacing: 1px;
}

.brand-copy small {
  font: 9px var(--mono);
  letter-spacing: 1.3px;
  color: #94a095;
}

.workspace-label {
  display: flex;
  justify-content: space-between;
  margin: 0 8px 15px 9px;
  color: #879189;
  font-size: 11px;
  letter-spacing: 0.03em;
}

.workspace-label span {
  font: 9px var(--mono);
  letter-spacing: 0.8px;
  color: #b0b8b0;
}

.primary-nav {
  display: grid;
  gap: 5px;
}

.nav-item {
  width: 100%;
  height: 43px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 11px;
  text-align: left;
  cursor: pointer;
  color: #79837c;
  transition:
    background 0.2s,
    color 0.2s,
    transform 0.2s;
}

.nav-item:hover {
  background: #f0f2ec;
  color: var(--ink);
  transform: translateX(2px);
}

.nav-item.active {
  color: var(--green-active-text);
  background: var(--green-active-bg);
  box-shadow: inset 2px 0 #67816b;
}

.nav-icon {
  width: 19px;
  text-align: center;
  font-size: 17px;
  color: #8da091;
}

.nav-item.active .nav-icon {
  color: #55735d;
}

.nav-label {
  font-size: 12px;
  font-weight: 500;
  flex: 1;
}

.nav-count {
  font: 9px var(--mono);
  color: #a5aea5;
}

.nav-arrow {
  font-size: 12px;
  color: #a9b1aa;
}

.sidebar-bottom {
  margin-top: auto;
}

.sidebar-note {
  position: relative;
  margin: 0 3px 20px;
  padding: 18px 15px 15px;
  border: 1px solid #e8ebe3;
  border-radius: var(--radius-lg);
  background: linear-gradient(140deg, #f5f7f1, #faf9f4);
  overflow: hidden;
}

.sidebar-note::after {
  content: '';
  position: absolute;
  width: 74px;
  height: 74px;
  border: 1px solid #dfe7dc;
  border-radius: 50%;
  right: -28px;
  top: -25px;
  box-shadow:
    0 0 0 9px #f3f5ee,
    0 0 0 10px #e6eadf;
}

.note-spark {
  font-size: 15px;
  color: #79927d;
}

.sidebar-note p {
  position: relative;
  margin: 8px 0 13px;
  font-family: var(--serif);
  font-size: 12px;
  line-height: 1.85;
  color: #546357;
}

.note-caption {
  font: 8px var(--mono);
  letter-spacing: 0.8px;
  color: #a4ada4;
}

.profile-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 3px 0;
  border-top: 1px solid var(--line);
}

.avatar {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #e4e9dd;
  color: #5a715c;
  font-family: var(--serif);
  font-size: 13px;
}

.profile-copy {
  display: grid;
  gap: 3px;
  flex: 1;
}

.profile-copy strong {
  font-size: 11px;
  font-weight: 600;
}

.profile-copy span {
  font-size: 10px;
  color: #929b94;
}

.more-button {
  border: 0;
  background: none;
  font-size: 20px;
  letter-spacing: 1px;
  color: #9ca59d;
  cursor: pointer;
}

@media (max-width: 1050px) {
  .sidebar {
    width: 220px;
    padding-left: 17px;
    padding-right: 15px;
  }
}

@media (max-width: 760px) {
  .sidebar {
    position: sticky;
    top: 0;
    width: 100%;
    height: auto;
    padding: 12px 16px;
    background: #fbfbf8ef;
    backdrop-filter: blur(12px);
    border-right: 0;
    border-bottom: 1px solid var(--line);
    flex-direction: row;
    align-items: center;
    gap: 18px;
  }

  .brand {
    margin: 0;
  }

  .brand-mark {
    width: 27px;
    height: 27px;
  }

  .brand-copy strong {
    font-size: 17px;
  }

  .workspace-label,
  .sidebar-bottom {
    display: none;
  }

  .primary-nav {
    display: flex;
    gap: 3px;
    overflow: auto;
    flex: 1;
  }

  .nav-item {
    width: auto;
    min-width: 38px;
    height: 36px;
    padding: 0 10px;
    gap: 7px;
    justify-content: center;
  }

  .nav-label,
  .nav-count,
  .nav-arrow {
    display: none;
  }

  .nav-icon {
    width: auto;
  }
}
</style>
