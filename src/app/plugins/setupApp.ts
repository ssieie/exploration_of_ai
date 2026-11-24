import { createApp, type App as VueApp } from 'vue'
import { createPinia } from 'pinia'
import type { RouterHistory } from 'vue-router'
import App from '@/app/App.vue'
import { appConfig } from '@/core/config/env'
import { installGlobalErrorHandlers } from '@/core/errors/errorHandler'
import { createLogger } from '@/core/logger/logger'
import { createAppRouter } from '@/router'
import { useToast } from '@/shared/composables/useToast'

export interface ConfiguredAppOptions {
  history?: RouterHistory
  installErrorHandlers?: boolean
}

const bootstrapLogger = createLogger('bootstrap')

/**
 * 构建完整配置的 Vue 应用实例（支持生产入口与测试环境独立装配）。
 */
export function createConfiguredApp(options: ConfiguredAppOptions = {}) {
  const app: VueApp = createApp(App)
  const pinia = createPinia()
  const router = createAppRouter(options.history)

  app.use(pinia)
  app.use(router)

  let cleanupErrorHandlers: (() => void) | undefined
  if (options.installErrorHandlers !== false) {
    const { showToast } = useToast()
    cleanupErrorHandlers = installGlobalErrorHandlers(app, {
      onError: (err) => {
        showToast(err.message, 'error')
      },
    })
  }

  bootstrapLogger.info('Application initialized', {
    env: appConfig.env,
    version: appConfig.appVersion,
  })

  return {
    app,
    pinia,
    router,
    cleanupErrorHandlers,
  }
}
