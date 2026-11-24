# 微光 · Demo Lab

基于 **Vue 3 + TypeScript + Vite + Pinia + Vue Router** 构建的企业级前端实验工作台架构。

## 架构特性

- **类型安全与严格工程规范**：全量 TypeScript (`strict: true`)、`vue-tsc` 类型检查、ESLint v9 Flat Config 与 Prettier 统一风格。
- **插件化模块注册中心**：通过 `src/core/registry/demoRegistry.ts` 解耦实验模块清单与壳层导航/路由，支持 `defineAsyncComponent` 懒加载独立实验组件。
- **核心基础设施 (`src/core/`)**：
  - `config/env.ts`：强类型环境变量解析与安全回退。
  - `logger/logger.ts`：分级结构化日志与子作用域 (`child`) 追踪。
  - `errors/`：统一 `AppError` 异常体系、Vue 全局 `errorHandler` 与未捕获 Promise 拒绝监控，配合 `ErrorBoundary.vue` 实现视图级容错隔离。
  - `http/httpClient.ts`：基于 `fetch` + `AbortController` 的轻量 HTTP 客户端，支持拦截器、超时中止与幂等自动重试。
- **状态管理与路由 (`src/stores/`, `src/router/`)**：Pinia 管理筛选状态、最近访问持久化与 `⌘K` / `Ctrl+K` 命令面板；Vue Router 提供参数校验守卫、404 兜底与动态页面标题。
- **设计系统与无障碍 (`src/shared/`)**：分层 CSS Tokens、统一 `ArtIllustration` / `StatusBadge` / `CommandPalette` / `ToastHost` 原语。
- **自动化测试 (`tests/`)**：Vitest + `@vue/test-utils` + `happy-dom` 覆盖配置、日志、HTTP 客户端、注册中心、Pinia Store 与路由集成测试。

## 目录结构

```text
src/
├── app/                # 应用根组件与装配工厂 (setupApp.ts)
├── core/               # 基础设施：配置、日志、异常体系、HTTP 客户端、模块注册中心
├── features/           # 业务域模块：总览页 (overview)、实验模块 (demos)、异常页 (errors)
├── layouts/            # 壳层布局 (WorkspaceLayout, AppSidebar, AppTopbar)
├── router/             # 路由表、守卫与标题同步
├── shared/             # 设计 Token、全局样式、Composables 与通用组件
├── stores/             # Pinia 状态管理
└── main.ts             # 应用入口
```

## 常用脚本

```bash
npm install          # 安装依赖
npm run dev          # 启动本地开发服务器
npm run typecheck    # TypeScript 类型检查 (vue-tsc)
npm run lint         # ESLint 代码规范检查
npm run format:check # Prettier 格式检查
npm run test:run     # 运行 Vitest 单元测试与集成测试
npm run build        # 类型检查并构建生产包
npm run verify       # 一键运行全部校验流水线
```

## 新增实验模块

在 `src/features/demos/registry.ts` 的 `builtinDemos` 中注册新的 `DemoModule` 条目（可附带 `component: () => import(...)` 懒加载独立交互组件），侧边栏导航、命令面板 (`⌘K`)、分类筛选与 `/demos/:id` 路由守卫将自动生效。
