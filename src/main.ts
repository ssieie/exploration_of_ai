import '@/shared/styles/tokens.css'
import '@/shared/styles/animations.css'
import '@/shared/styles/base.css'

import { createConfiguredApp } from '@/app/plugins/setupApp'

const { app } = createConfiguredApp()
app.mount('#app')
