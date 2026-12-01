<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { createLogger } from '@/core/logger/logger'
import type { DemoModule } from '@/core/registry/demoRegistry'
import { useToast } from '@/shared/composables/useToast'
import {
  ASTROLABE_PRESETS,
  DEFAULT_ASTROLABE_PARAMS,
  MATERIAL_FINISHES,
  STUDIO_BACKDROPS,
} from './presets'
import type {
  AstrolabeCameraPreset,
  AstrolabeMaterialFinish,
  AstrolabeParams,
  AstrolabePreset,
  AstrolabeRenderMode,
  MeshTelemetry,
  SelectedPartInfo,
} from './types'
import { createAstrolabeViewport, type AstrolabeViewportController } from './viewportController'

interface Props {
  demo?: DemoModule
}

defineProps<Props>()

const logger = createLogger('astrolabe-studio')
const { showToast } = useToast()

const studioShellRef = ref<HTMLElement | null>(null)
const viewportHostRef = ref<HTMLElement | null>(null)
const isExpanded = ref(false)
const isExporting = ref(false)
const webglError = ref<string | null>(null)
const hoveredPartTitle = ref<string | null>(null)
const selectedPart = ref<SelectedPartInfo | null>(null)
const activeCameraPreset = ref<AstrolabeCameraPreset>('isometric')

const params = reactive<AstrolabeParams>({ ...DEFAULT_ASTROLABE_PARAMS })

const telemetry = ref<MeshTelemetry>({
  totalTriangles: 0,
  totalVertices: 0,
  meshCount: 0,
  drawCalls: 0,
  fps: 60,
  secondaryGearTeeth: Math.max(10, Math.round(DEFAULT_ASTROLABE_PARAMS.gearTeeth * 0.625)),
  gearRatioLabel: '1 : 1.60',
})

const RENDER_MODES: readonly { id: AstrolabeRenderMode; label: string }[] = [
  { id: 'pbr', label: 'PBR 实景' },
  { id: 'wireframe', label: '线框拓扑' },
  { id: 'clay', label: '白模素描' },
  { id: 'xray', label: '全息 X-Ray' },
]

const CAMERA_PRESETS: readonly { id: AstrolabeCameraPreset; label: string }[] = [
  { id: 'isometric', label: '等轴测' },
  { id: 'zenith', label: '星盘俯视' },
  { id: 'gears', label: '齿轮特写' },
  { id: 'low-angle', label: '低角仰视' },
]

const FINISH_OPTIONS = Object.entries(MATERIAL_FINISHES).map(([id, meta]) => ({
  id: id as AstrolabeMaterialFinish,
  label: meta.label,
}))

const isObservatory = computed(() => params.studioTheme === 'observatory')

let controller: AstrolabeViewportController | null = null

function checkWebGLSupport(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function applyPreset(preset: AstrolabePreset): void {
  Object.assign(params, preset.params)
  showToast(`已切换配方：${preset.name}`, 'info')
}

function randomizeSeed(): void {
  params.seed = Math.floor(100 + Math.random() * 8999)
  params.presetId = 'custom'
  showToast(`已生成随机星轨种子 #${params.seed}`, 'info')
}

function selectCameraPreset(preset: AstrolabeCameraPreset): void {
  activeCameraPreset.value = preset
  controller?.setCameraPreset(preset)
}

function resetView(): void {
  activeCameraPreset.value = 'isometric'
  controller?.resetCamera()
}

function toggleStudioTheme(): void {
  params.studioTheme = params.studioTheme === 'observatory' ? 'daylight' : 'observatory'
}

function toggleExplodeQuick(): void {
  params.explodeFactor = params.explodeFactor > 0.1 ? 0 : 0.85
}

function toggleFullscreen(): void {
  const el = studioShellRef.value
  if (!el) return

  if (document.fullscreenElement) {
    void document.exitFullscreen()
    return
  }

  if (typeof el.requestFullscreen === 'function') {
    el.requestFullscreen().catch(() => {
      isExpanded.value = !isExpanded.value
    })
  } else {
    isExpanded.value = !isExpanded.value
  }
}

function handleFullscreenChange(): void {
  isExpanded.value = Boolean(document.fullscreenElement)
}

function handleEscapeKey(event: KeyboardEvent): void {
  if (event.key === 'Escape' && isExpanded.value && !document.fullscreenElement) {
    isExpanded.value = false
  }
}

async function handleExportGLB(): Promise<void> {
  if (!controller || isExporting.value) return
  isExporting.value = true
  try {
    await controller.exportGLB()
    showToast('已导出标准二进制 .glb 模型（支持 Blender / glTF 查看器）', 'success')
  } catch (error) {
    logger.error('Failed to export GLB', { error })
    showToast('导出 .glb 失败，请稍后重试', 'error')
  } finally {
    isExporting.value = false
  }
}

async function handleExportSTL(): Promise<void> {
  if (!controller || isExporting.value) return
  isExporting.value = true
  try {
    await controller.exportSTL()
    showToast('已导出 3D 打印兼容二进制 .stl 网格', 'success')
  } catch (error) {
    logger.error('Failed to export STL', { error })
    showToast('导出 .stl 失败', 'error')
  } finally {
    isExporting.value = false
  }
}

function handleExportPNG(): void {
  if (!controller) return
  try {
    controller.exportPNG()
    showToast('已保存当前视口高清渲染图 (.png)', 'success')
  } catch (error) {
    logger.error('Failed to capture PNG', { error })
    showToast('保存渲染图失败', 'error')
  }
}

function markCustomIfNeeded(): void {
  if (params.presetId !== 'custom') {
    params.presetId = 'custom'
  }
}

// Geometry-affecting parameters trigger procedural rebuild
watch(
  () => [
    params.gearTeeth,
    params.gearThickness,
    params.ringCount,
    params.planetCount,
    params.plinthTiers,
    params.seed,
  ],
  () => {
    controller?.rebuildGeometry({ ...params })
  },
)

// Visual & shading parameters update materials/shaders without rebuilding geometry
watch(
  () => [
    params.materialFinish,
    params.metalness,
    params.roughness,
    params.explodeFactor,
    params.renderMode,
    params.studioTheme,
  ],
  () => {
    controller?.updateVisualParams({ ...params })
  },
)

// Playback parameters
watch(
  () => [params.rotationSpeed, params.isPlaying],
  () => {
    controller?.updatePlaybackParams({ ...params })
  },
)

onMounted(() => {
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  window.addEventListener('keydown', handleEscapeKey)
  const host = viewportHostRef.value
  if (!host) return

  if (!checkWebGLSupport()) {
    webglError.value = '当前运行环境未启用 WebGL 渲染上下文，参数配置与模型数据面板仍可正常浏览。'
    return
  }

  try {
    controller = createAstrolabeViewport(
      host,
      { ...params },
      {
        onTelemetry(next) {
          telemetry.value = next
        },
        onSelectPart(part) {
          selectedPart.value = part
        },
        onHoverPart(title) {
          hoveredPartTitle.value = title
        },
      },
    )
  } catch (error) {
    logger.error('WebGL viewport initialization failed', { error })
    webglError.value = 'WebGL 渲染器初始化失败，请检查浏览器硬件加速设置。'
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', handleFullscreenChange)
  window.removeEventListener('keydown', handleEscapeKey)
  controller?.dispose()
  controller = null
})
</script>

<template>
  <section
    ref="studioShellRef"
    class="astrolabe-studio"
    :class="{ 'is-expanded': isExpanded }"
    aria-label="Three.js 参数化星象浑仪 3D 工作台"
  >
    <header class="studio-header">
      <div class="studio-title-group">
        <span class="studio-kicker">THREE.JS PROCEDURAL 3D FORGE</span>
        <div class="studio-heading-line">
          <h2>星轨浑仪参数化建模台</h2>
          <span class="seed-tag">SEED #{{ params.seed }}</span>
        </div>
      </div>

      <div class="studio-header-actions">
        <button type="button" class="action-btn" @click="randomizeSeed">
          <span aria-hidden="true">✦</span> 随机种子
        </button>
        <button type="button" class="action-btn" @click="resetView">
          <span aria-hidden="true">⌖</span> 重置视角
        </button>
        <button type="button" class="action-btn" @click="toggleFullscreen">
          <span aria-hidden="true">{{ isExpanded ? '✕' : '⤢' }}</span>
          {{ isExpanded ? '退出全屏' : '全屏沉浸' }}
        </button>
      </div>
    </header>

    <div class="studio-body">
      <!-- 3D Viewport Stage -->
      <div class="viewport-stage" :class="{ 'theme-observatory': isObservatory }">
        <div ref="viewportHostRef" class="webgl-host"></div>

        <div v-if="webglError" class="webgl-fallback" role="status">
          <span class="fallback-glyph" aria-hidden="true">✳</span>
          <strong>WebGL 3D 视口不可用</strong>
          <p>{{ webglError }}</p>
        </div>

        <!-- Top-Left Telemetry HUD -->
        <div class="hud-panel hud-top-left">
          <div class="hud-metric">
            <span>FPS</span>
            <strong>{{ telemetry.fps }}</strong>
          </div>
          <div class="hud-metric">
            <span>TRIS</span>
            <strong>{{ telemetry.totalTriangles.toLocaleString() }}</strong>
          </div>
          <div class="hud-metric">
            <span>VERTS</span>
            <strong>{{ telemetry.totalVertices.toLocaleString() }}</strong>
          </div>
          <div class="hud-metric">
            <span>RATIO</span>
            <strong>{{ telemetry.gearRatioLabel }}</strong>
          </div>
        </div>

        <!-- Top-Right Camera & Studio Theme HUD -->
        <div class="hud-top-right">
          <div class="hud-pill-group" role="group" aria-label="相机视角预设">
            <button
              v-for="preset in CAMERA_PRESETS"
              :key="preset.id"
              type="button"
              class="hud-pill"
              :class="{ active: activeCameraPreset === preset.id }"
              @click="selectCameraPreset(preset.id)"
            >
              {{ preset.label }}
            </button>
          </div>
          <button
            type="button"
            class="hud-pill theme-pill"
            :title="`切换至${params.studioTheme === 'observatory' ? '白昼摄影棚' : '暗房观测台'}`"
            @click="toggleStudioTheme"
          >
            {{ STUDIO_BACKDROPS[params.studioTheme].label }}
          </button>
        </div>

        <!-- Bottom-Left Part Inspector HUD -->
        <div class="hud-bottom-left">
          <div v-if="selectedPart" class="inspector-toast">
            <div class="inspector-toast-head">
              <span class="inspector-sub">{{ selectedPart.subsystem }}</span>
              <button
                type="button"
                class="inspector-close"
                aria-label="取消选中部件"
                @click="controller?.clearSelection()"
              >
                ×
              </button>
            </div>
            <strong>{{ selectedPart.title }}</strong>
            <p>{{ selectedPart.specs }}</p>
            <div class="inspector-counts">
              <span>{{ selectedPart.triangles.toLocaleString() }} 三角面</span>
              <span>·</span>
              <span>{{ selectedPart.vertices.toLocaleString() }} 顶点</span>
            </div>
          </div>

          <div v-else class="hover-hint">
            <i aria-hidden="true">◎</i>
            <span>{{
              hoveredPartTitle
                ? `点击检视：${hoveredPartTitle}`
                : '拖拽旋转 · 滚轮缩放 · 点击任意 3D 部件检视结构'
            }}</span>
          </div>
        </div>

        <!-- Bottom-Right Quick Transport HUD -->
        <div class="hud-bottom-right">
          <button type="button" class="hud-pill" @click="toggleExplodeQuick">
            {{ params.explodeFactor > 0.1 ? '合拢装配' : '爆炸拆解' }}
          </button>
          <button
            type="button"
            class="hud-pill primary"
            @click="params.isPlaying = !params.isPlaying"
          >
            {{ params.isPlaying ? '暂停运转' : '继续运转' }}
          </button>
        </div>
      </div>

      <!-- Parametric Inspector Panel -->
      <aside class="inspector-panel" aria-label="参数化建模控制面板">
        <div class="panel-section">
          <div class="section-label">
            <span>01 · 风格配方</span>
            <em>PRESETS</em>
          </div>
          <div class="preset-grid">
            <button
              v-for="preset in ASTROLABE_PRESETS"
              :key="preset.id"
              type="button"
              class="preset-card"
              :class="{ active: params.presetId === preset.id }"
              @click="applyPreset(preset)"
            >
              <strong>{{ preset.name }}</strong>
              <span>{{ preset.subtitle }}</span>
            </button>
          </div>
        </div>

        <div class="panel-section">
          <div class="section-label">
            <span>02 · 程序化几何结构</span>
            <em>GEOMETRY</em>
          </div>

          <label class="slider-field">
            <div class="slider-head">
              <span>主驱动齿轮齿数</span>
              <strong
                >{{ params.gearTeeth }}T ↔ {{ telemetry.secondaryGearTeeth }}T ({{
                  telemetry.gearRatioLabel
                }})</strong
              >
            </div>
            <input
              v-model.number="params.gearTeeth"
              type="range"
              min="12"
              max="34"
              step="2"
              @input="markCustomIfNeeded"
            />
          </label>

          <label class="slider-field">
            <div class="slider-head">
              <span>齿轮挤出厚度</span>
              <strong>{{ params.gearThickness.toFixed(2) }}</strong>
            </div>
            <input
              v-model.number="params.gearThickness"
              type="range"
              min="0.14"
              max="0.4"
              step="0.02"
              @input="markCustomIfNeeded"
            />
          </label>

          <label class="slider-field">
            <div class="slider-head">
              <span>刻度万向环数量</span>
              <strong>{{ params.ringCount }} 环</strong>
            </div>
            <input
              v-model.number="params.ringCount"
              type="range"
              min="2"
              max="5"
              step="1"
              @input="markCustomIfNeeded"
            />
          </label>

          <label class="slider-field">
            <div class="slider-head">
              <span>轨道星体节点</span>
              <strong>{{ params.planetCount }} 颗</strong>
            </div>
            <input
              v-model.number="params.planetCount"
              type="range"
              min="1"
              max="6"
              step="1"
              @input="markCustomIfNeeded"
            />
          </label>

          <label class="slider-field">
            <div class="slider-head">
              <span>车削底座阶数</span>
              <strong>{{ params.plinthTiers }} 阶</strong>
            </div>
            <input
              v-model.number="params.plinthTiers"
              type="range"
              min="2"
              max="5"
              step="1"
              @input="markCustomIfNeeded"
            />
          </label>
        </div>

        <div class="panel-section">
          <div class="section-label">
            <span>03 · 装配拆解与动力学</span>
            <em>KINEMATICS</em>
          </div>

          <label class="slider-field">
            <div class="slider-head">
              <span>爆炸视图拆解</span>
              <strong>{{ Math.round(params.explodeFactor * 100) }}%</strong>
            </div>
            <input v-model.number="params.explodeFactor" type="range" min="0" max="1" step="0.01" />
          </label>

          <label class="slider-field">
            <div class="slider-head">
              <span>机械传动转速</span>
              <strong>{{ params.rotationSpeed.toFixed(1) }}x</strong>
            </div>
            <input
              v-model.number="params.rotationSpeed"
              type="range"
              min="0"
              max="2.5"
              step="0.1"
            />
          </label>
        </div>

        <div class="panel-section">
          <div class="section-label">
            <span>04 · 材质工艺与着色器</span>
            <em>SHADING</em>
          </div>

          <div class="segmented-row" role="group" aria-label="渲染视图模式">
            <button
              v-for="mode in RENDER_MODES"
              :key="mode.id"
              type="button"
              class="seg-btn"
              :class="{ active: params.renderMode === mode.id }"
              @click="
                () => {
                  params.renderMode = mode.id
                  markCustomIfNeeded()
                }
              "
            >
              {{ mode.label }}
            </button>
          </div>

          <div class="finish-grid" role="group" aria-label="表面材质工艺">
            <button
              v-for="finish in FINISH_OPTIONS"
              :key="finish.id"
              type="button"
              class="finish-pill"
              :class="{ active: params.materialFinish === finish.id }"
              @click="
                () => {
                  params.materialFinish = finish.id
                  markCustomIfNeeded()
                }
              "
            >
              {{ finish.label }}
            </button>
          </div>

          <div class="dual-sliders">
            <label class="slider-field">
              <div class="slider-head">
                <span>金属度</span>
                <strong>{{ params.metalness.toFixed(2) }}</strong>
              </div>
              <input
                v-model.number="params.metalness"
                type="range"
                min="0"
                max="1"
                step="0.02"
                @input="markCustomIfNeeded"
              />
            </label>

            <label class="slider-field">
              <div class="slider-head">
                <span>粗糙度</span>
                <strong>{{ params.roughness.toFixed(2) }}</strong>
              </div>
              <input
                v-model.number="params.roughness"
                type="range"
                min="0.08"
                max="0.92"
                step="0.02"
                @input="markCustomIfNeeded"
              />
            </label>
          </div>
        </div>

        <div class="panel-section export-section">
          <div class="section-label">
            <span>05 · 导出资产与渲染图</span>
            <em>EXPORT</em>
          </div>
          <div class="export-actions">
            <button
              type="button"
              class="export-btn primary"
              :disabled="isExporting || Boolean(webglError)"
              @click="handleExportGLB"
            >
              <strong>导出 .GLB</strong>
              <span>通用 PBR 资产</span>
            </button>
            <button
              type="button"
              class="export-btn"
              :disabled="isExporting || Boolean(webglError)"
              @click="handleExportSTL"
            >
              <strong>导出 .STL</strong>
              <span>3D 打印网格</span>
            </button>
            <button
              type="button"
              class="export-btn"
              :disabled="Boolean(webglError)"
              @click="handleExportPNG"
            >
              <strong>保存 .PNG</strong>
              <span>视口渲染快照</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.astrolabe-studio {
  margin-top: 28px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.astrolabe-studio.is-expanded {
  position: fixed;
  inset: 0;
  z-index: 50;
  margin-top: 0;
  border-radius: 0;
  display: flex;
  flex-direction: column;
}

.studio-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 22px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.studio-kicker {
  display: block;
  font: 9px var(--mono);
  letter-spacing: 1.4px;
  color: var(--muted);
}

.studio-heading-line {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 4px;
}

.studio-heading-line h2 {
  margin: 0;
  font-family: var(--serif);
  font-size: 18px;
  font-weight: 500;
  color: var(--ink);
}

.seed-tag {
  padding: 2px 7px;
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
  background: var(--paper);
  font: 10px var(--mono);
  color: var(--green);
}

.studio-header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  color: var(--ink-soft);
  font-size: 11px;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background-color 0.2s,
    color 0.2s;
}

.action-btn:hover {
  border-color: var(--line-strong);
  background: var(--green-active-bg);
  color: var(--green-active-text);
}

.studio-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 348px;
  min-height: 640px;
}

.astrolabe-studio.is-expanded .studio-body {
  flex: 1;
  min-height: 0;
}

.viewport-stage {
  position: relative;
  min-height: 640px;
  background: #ebeae3;
  overflow: hidden;
}

.viewport-stage.theme-observatory {
  background: #111715;
}

.webgl-host {
  position: absolute;
  inset: 0;
}

.webgl-fallback {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 32px;
  text-align: center;
  color: #dce5de;
}

.viewport-stage:not(.theme-observatory) .webgl-fallback {
  color: var(--ink);
}

.fallback-glyph {
  font-size: 28px;
  color: var(--green);
}

.webgl-fallback p {
  max-width: 380px;
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  opacity: 0.78;
}

/* HUD overlays */
.hud-panel {
  position: absolute;
  top: 14px;
  left: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: rgba(17, 23, 21, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.11);
  backdrop-filter: blur(8px);
  color: #dce5de;
  pointer-events: none;
}

.viewport-stage:not(.theme-observatory) .hud-panel {
  background: rgba(251, 251, 248, 0.84);
  border-color: rgba(38, 51, 45, 0.12);
  color: var(--ink);
}

.hud-metric {
  display: flex;
  align-items: baseline;
  gap: 5px;
  font: 10px var(--mono);
  font-variant-numeric: tabular-nums;
}

.hud-metric span {
  opacity: 0.6;
  font-size: 9px;
}

.hud-metric strong {
  font-weight: 500;
}

.hud-top-right {
  position: absolute;
  top: 14px;
  right: 14px;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}

.hud-pill-group {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--radius-md);
  background: rgba(17, 23, 21, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.11);
  backdrop-filter: blur(8px);
}

.viewport-stage:not(.theme-observatory) .hud-pill-group {
  background: rgba(251, 251, 248, 0.84);
  border-color: rgba(38, 51, 45, 0.12);
}

.hud-pill {
  border: 0;
  border-radius: var(--radius-sm);
  padding: 5px 9px;
  background: transparent;
  color: #cdd8d0;
  font-size: 10px;
  cursor: pointer;
  transition:
    background-color 0.18s,
    color 0.18s;
}

.viewport-stage:not(.theme-observatory) .hud-pill {
  color: var(--ink-soft);
}

.hud-pill.active,
.hud-pill:hover {
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
}

.viewport-stage:not(.theme-observatory) .hud-pill.active,
.viewport-stage:not(.theme-observatory) .hud-pill:hover {
  background: var(--green-active-bg);
  color: var(--green-active-text);
}

.theme-pill,
.hud-bottom-right .hud-pill {
  background: rgba(17, 23, 21, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(8px);
}

.viewport-stage:not(.theme-observatory) .theme-pill,
.viewport-stage:not(.theme-observatory) .hud-bottom-right .hud-pill {
  background: rgba(251, 251, 248, 0.88);
  border-color: rgba(38, 51, 45, 0.14);
}

.hud-pill.primary {
  background: var(--green-solid);
  border-color: var(--green-solid);
  color: #ffffff;
}

.hud-pill.primary:hover {
  background: var(--green-hover);
  color: #ffffff;
}

.hud-bottom-left {
  position: absolute;
  left: 14px;
  bottom: 14px;
  max-width: 310px;
}

.hover-hint {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 11px;
  border-radius: var(--radius-md);
  background: rgba(17, 23, 21, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.11);
  backdrop-filter: blur(8px);
  color: #cbd6ce;
  font-size: 10px;
  pointer-events: none;
}

.viewport-stage:not(.theme-observatory) .hover-hint {
  background: rgba(251, 251, 248, 0.86);
  border-color: rgba(38, 51, 45, 0.12);
  color: var(--ink-soft);
}

.inspector-toast {
  padding: 11px 13px;
  border-radius: var(--radius-md);
  background: rgba(17, 23, 21, 0.84);
  border: 1px solid rgba(138, 189, 160, 0.35);
  backdrop-filter: blur(10px);
  color: #eef4ef;
}

.viewport-stage:not(.theme-observatory) .inspector-toast {
  background: rgba(251, 251, 248, 0.94);
  border-color: var(--line-strong);
  color: var(--ink);
}

.inspector-toast-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.inspector-sub {
  font: 9px var(--mono);
  color: #8cc2a6;
}

.viewport-stage:not(.theme-observatory) .inspector-sub {
  color: var(--green);
}

.inspector-close {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  opacity: 0.7;
}

.inspector-toast strong {
  display: block;
  margin-top: 4px;
  font-family: var(--serif);
  font-size: 13px;
  font-weight: 500;
}

.inspector-toast p {
  margin: 4px 0 6px;
  font-size: 10px;
  line-height: 1.5;
  opacity: 0.8;
}

.inspector-counts {
  display: flex;
  gap: 6px;
  font: 9px var(--mono);
  opacity: 0.72;
}

.hud-bottom-right {
  position: absolute;
  right: 14px;
  bottom: 14px;
  display: flex;
  gap: 6px;
}

/* Inspector Sidebar */
.inspector-panel {
  border-left: 1px solid var(--line);
  background: var(--surface);
  padding: 16px 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  overflow-y: auto;
  max-height: 680px;
}

.astrolabe-studio.is-expanded .inspector-panel {
  max-height: none;
}

.panel-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.panel-section:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

.section-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 600;
  color: var(--ink);
}

.section-label em {
  font-style: normal;
  font: 9px var(--mono);
  letter-spacing: 0.8px;
  color: var(--muted-light);
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.preset-card {
  text-align: left;
  padding: 8px 9px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  cursor: pointer;
  transition:
    border-color 0.18s,
    background-color 0.18s;
}

.preset-card strong {
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: var(--ink);
}

.preset-card span {
  display: block;
  margin-top: 2px;
  font-size: 9px;
  color: var(--muted);
  line-height: 1.4;
}

.preset-card.active,
.preset-card:hover {
  border-color: var(--green);
  background: var(--green-active-bg);
}

.slider-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.slider-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--ink-soft);
}

.slider-head strong {
  font: 10px var(--mono);
  font-variant-numeric: tabular-nums;
  color: var(--green);
}

.slider-field input[type='range'] {
  width: 100%;
  accent-color: var(--green);
  cursor: pointer;
}

.segmented-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

.seg-btn,
.finish-pill {
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  color: var(--ink-soft);
  font-size: 10px;
  cursor: pointer;
  transition:
    border-color 0.18s,
    background-color 0.18s,
    color 0.18s;
}

.seg-btn.active,
.finish-pill.active,
.seg-btn:hover,
.finish-pill:hover {
  border-color: var(--green);
  background: var(--green-active-bg);
  color: var(--green-active-text);
  font-weight: 600;
}

.finish-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

.dual-sliders {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.export-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}

.export-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 8px 9px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  cursor: pointer;
  transition:
    border-color 0.18s,
    background-color 0.18s,
    transform 0.15s;
}

.export-btn strong {
  font-size: 11px;
  color: var(--ink);
}

.export-btn span {
  font-size: 9px;
  color: var(--muted);
}

.export-btn:hover:not(:disabled) {
  border-color: var(--green);
  background: var(--green-active-bg);
  transform: translateY(-1px);
}

.export-btn.primary {
  border-color: var(--green-solid);
  background: var(--green-solid);
}

.export-btn.primary strong,
.export-btn.primary span {
  color: #ffffff;
}

.export-btn.primary:hover:not(:disabled) {
  background: var(--green-hover);
}

.export-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 1040px) {
  .studio-body {
    grid-template-columns: 1fr;
  }

  .viewport-stage {
    min-height: 480px;
  }

  .inspector-panel {
    border-left: 0;
    border-top: 1px solid var(--line);
    max-height: none;
  }
}

@media (max-width: 680px) {
  .studio-header {
    flex-direction: column;
    align-items: flex-start;
  }

  .hud-top-right {
    top: auto;
    bottom: 52px;
    left: 14px;
    right: 14px;
    justify-content: flex-start;
  }

  .hud-bottom-left {
    display: none;
  }

  .export-actions {
    grid-template-columns: 1fr;
  }
}
</style>
