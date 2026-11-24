import {
  createRouter,
  createWebHistory,
  type RouteRecordRaw,
  type Router,
  type RouterHistory,
} from 'vue-router'
import { appConfig } from '@/core/config/env'
import { createLogger } from '@/core/logger/logger'
import { demoRegistry } from '@/features/demos/registry'
import { useWorkspaceStore } from '@/stores/workspace'

const routerLogger = createLogger('router')

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    breadcrumb?: string
  }
}

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'overview',
    component: () => import('@/features/overview/OverviewPage.vue'),
    meta: {
      title: '总览',
      breadcrumb: '总览',
    },
  },
  {
    path: '/demos/:id',
    name: 'demo-detail',
    component: () => import('@/features/demos/DemoDetailPage.vue'),
    props: true,
    meta: {
      title: '实验详情',
      breadcrumb: '实验详情',
    },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/features/errors/NotFoundPage.vue'),
    meta: {
      title: '页面未找到',
      breadcrumb: '404',
    },
  },
]

export function createAppRouter(history?: RouterHistory): Router {
  const router = createRouter({
    history: history ?? createWebHistory(import.meta.env.BASE_URL),
    routes,
    scrollBehavior(_to, _from, savedPosition) {
      if (savedPosition) {
        return savedPosition
      }
      return { top: 0 }
    },
  })

  router.beforeEach((to) => {
    if (to.name === 'demo-detail') {
      const id = String(to.params.id ?? '')
      if (!demoRegistry.has(id)) {
        routerLogger.warn('Attempted to visit unknown demo route', { id })
        return {
          name: 'not-found',
          params: { pathMatch: to.path.slice(1).split('/') },
        }
      }
    }
    return true
  })

  router.afterEach((to) => {
    if (to.name === 'demo-detail') {
      const id = String(to.params.id ?? '')
      const demo = demoRegistry.getById(id)
      if (demo) {
        document.title = `${demo.title} · ${appConfig.appTitle}`
        try {
          useWorkspaceStore().recordDemoVisit(demo.id)
        } catch {
          // 测试环境未挂载 Pinia 时安全跳过
        }
        return
      }
    }

    const pageTitle = to.meta.title
    document.title = pageTitle ? `${pageTitle} · ${appConfig.appTitle}` : appConfig.appTitle
  })

  return router
}
