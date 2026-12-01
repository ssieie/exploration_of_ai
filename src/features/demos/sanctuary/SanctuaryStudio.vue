<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { createLogger } from '@/core/logger/logger'
import type { DemoModule } from '@/core/registry/demoRegistry'
import { useToast } from '@/shared/composables/useToast'
import {
  BIOME_PALETTES,
  DEFAULT_SANCTUARY_PARAMS,
  SANCTUARY_PRESETS,
  computeTimeAtmosphere,
} from './presets'
import { createSanctuaryViewport, type SanctuaryViewportController } from './sceneController'
import type {
  SanctuaryBiome,
  SanctuaryCameraPreset,
  SanctuaryLandmarkMeta,
  SanctuaryParams,
  SanctuaryPreset,
  SanctuaryTelemetry,
} from './types'

interface Props {
  demo?: DemoModule
}

defineProps<Props>()

const logger = createLogger('sanctuary-studio')
const { showToast } = useToast()

const shellRef = ref<HTMLElement | null>(null)
const hostRef = ref<HTMLElement | null>(null)
const isExpanded = ref(false)
const isExporting = ref(false)
const webglError = ref<string | null>(null)
const activeCamera = ref<SanctuaryCameraPreset>('vista')
const hoveredLandmark = ref<string | null>(null)
const selectedLandmark = ref<SanctuaryLandmarkMeta | null>(null)

const params = reactive<SanctuaryParams>({ ...DEFAULT_SANCTUARY_PARAMS })

const initialAtm = computeTimeAtmosphere(DEFAULT_SANCTUARY_PARAMS.timeOfDay)
const telemetry = ref<SanctuaryTelemetry>({
  fps: 60,
  triangles: 0,
  vertices: 0,
  treeCount: 0,
  grassInstances: 0,
  timeLabel: initialAtm.timeLabel,
  phaseLabel: initialAtm.phaseLabel,
})

const CAMERA_OPTIONS: readonly { id: SanctuaryCameraPreset; label: string }[] = [
  { id: 'vista', label: '全景俯瞰' },
  { id: 'pavilion', label: '临水茶亭' },
  { id: 'waterfall', label: '悬崖飞瀑' },
  { id: 'underbelly', label: '仰望浮岩' },
]

const BIOME_OPTIONS = Object.entries(BIOME_PALETTES).map(([id, meta]) => ({
  id: id as SanctuaryBiome,
  label: meta.label,
}))

const liveAtmosphere = computed(() => computeTimeAtmosphere(params.timeOfDay))
const isDarkSky = computed(() => liveAtmosphere.value.nightFactor > 0.35)

let controller: SanctuaryViewportController | null = null

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function applyPreset(preset: SanctuaryPreset): void {
  Object.assign(params, preset.params)
  showToast(`已切换浮岛生态：${preset.name}`, 'info')
}

function randomizeIsland(): void {
  params.seed = Math.floor(1000 + Math.random() * 8999)
  params.presetId = 'custom'
  showToast(`已重塑浮岛地貌 #${params.seed}`, 'info')
}

function selectCamera(preset: SanctuaryCameraPreset): void {
  activeCamera.value = preset
  controller?.setCameraPreset(preset)
}

function triggerRipple(): void {
  controller?.triggerCenterRipple()
}

function toggleFullscreen(): void {
  const el = shellRef.value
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

function markCustom(): void {
  if (params.presetId !== 'custom') {
    params.presetId = 'custom'
  }
}

async function handleExportGLB(): Promise<void> {
  if (!controller || isExporting.value) return
  isExporting.value = true
  try {
    await controller.exportGLB()
    showToast('已导出浮岛场景二进制 .glb 模型', 'success')
  } catch (error) {
    logger.error('Failed to export sanctuary GLB', { error })
    showToast('导出 .glb 失败，请稍后重试', 'error')
  } finally {
    isExporting.value = false
  }
}

function handleExportPNG(): void {
  if (!controller) return
  try {
    controller.exportPNG()
    showToast('已保存当前天光视口渲染图 (.png)', 'success')
  } catch (error) {
    logger.error('Failed to export sanctuary PNG', { error })
    showToast('保存渲染图失败', 'error')
  }
}

// Structural parameters rebuild the procedural island geometry & ecosystem
watch(
  () => [
    params.biome,
    params.seed,
    params.terrainRelief,
    params.floraDensity,
    params.shardCount,
    params.waterLevel,
  ],
  () => {
    controller?.rebuildWorld({ ...params })
  },
)

// Real-time atmospheric & kinetic parameters update without rebuilding geometry
watch(
  () => [
    params.timeOfDay,
    params.autoTimeCycle,
    params.windStrength,
    params.cloudDensity,
    params.showAtmosphere,
  ],
  () => {
    controller?.updateAtmosphereParams({ ...params })
  },
)

onMounted(() => {
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  window.addEventListener('keydown', handleEscapeKey)
  const host = hostRef.value
  if (!host) return

  if (!hasWebGL()) {
    webglError.value = '当前运行环境未启用 WebGL 上下文，生态与气象参数面板仍可正常预览。'
    return
  }

  try {
    controller = createSanctuaryViewport(
      host,
      { ...params },
      {
        onTelemetry(next) {
          telemetry.value = next
        },
        onSelectLandmark(meta) {
          selectedLandmark.value = meta
        },
        onHoverLandmark(title) {
          hoveredLandmark.value = title
        },
        onWaterRipple() {
          showToast('灵潭已激起动态涟漪波纹', 'info', 1800)
        },
        onTimeTick(nextHours) {
          params.timeOfDay = nextHours
        },
      },
    )
  } catch (error) {
    logger.error('Failed to initialize sanctuary WebGL viewport', { error })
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
    ref="shellRef"
    class="sanctuary-studio"
    :class="{ 'is-expanded': isExpanded }"
    aria-label="Three.js 浮屿秘境生态 3D 生成工作台"
  >
    <!-- Top Editorial Strip -->
    <header class="studio-bar">
      <div class="bar-left">
        <span class="bar-kicker">THREE.JS ORGANIC BIOME & ATMOSPHERE ENGINE</span>
        <div class="bar-title-row">
          <h2>浮屿秘境生态沙盘</h2>
          <span class="biome-chip">{{ BIOME_PALETTES[params.biome].label }}</span>
          <span class="seed-chip">ISLAND #{{ params.seed }}</span>
        </div>
      </div>

      <div class="bar-actions">
        <button type="button" class="bar-btn" @click="randomizeIsland">
          <span aria-hidden="true">✦</span> 重塑地貌
        </button>
        <button type="button" class="bar-btn" @click="triggerRipple">
          <span aria-hidden="true">◎</span> 点水激波
        </button>
        <button type="button" class="bar-btn" @click="toggleFullscreen">
          <span aria-hidden="true">{{ isExpanded ? '✕' : '⤢' }}</span>
          {{ isExpanded ? '退出全屏' : '全屏漫游' }}
        </button>
      </div>
    </header>

    <!-- Full-Bleed Cinemascope 3D Stage -->
    <div class="stage-wrap" :class="{ 'dark-sky': isDarkSky }">
      <div ref="hostRef" class="webgl-canvas-host"></div>

      <div v-if="webglError" class="stage-fallback" role="status">
        <span class="fallback-mark" aria-hidden="true">⛰</span>
        <strong>WebGL 3D 视口不可用</strong>
        <p>{{ webglError }}</p>
      </div>

      <!-- Top-Left Live Atmosphere & Mesh Diagnostics -->
      <div class="hud-glass hud-tl">
        <div class="solar-clock">
          <strong>{{ liveAtmosphere.timeLabel }}</strong>
          <span>{{ liveAtmosphere.phaseLabel }}</span>
        </div>
        <span class="hud-sep"></span>
        <div class="stat-pill">
          <span>FPS</span><b>{{ telemetry.fps }}</b>
        </div>
        <div class="stat-pill">
          <span>TRIS</span><b>{{ telemetry.triangles.toLocaleString() }}</b>
        </div>
        <div class="stat-pill">
          <span>FLORA</span><b>{{ telemetry.treeCount }}木 / {{ telemetry.grassInstances }}草</b>
        </div>
      </div>

      <!-- Top-Right Camera Presets -->
      <div class="hud-glass hud-tr" role="group" aria-label="漫游镜头视角">
        <button
          v-for="cam in CAMERA_OPTIONS"
          :key="cam.id"
          type="button"
          class="cam-btn"
          :class="{ active: activeCamera === cam.id }"
          @click="selectCamera(cam.id)"
        >
          {{ cam.label }}
        </button>
      </div>

      <!-- Bottom-Left Landmark Inspector -->
      <div class="hud-bl">
        <div v-if="selectedLandmark" class="landmark-card">
          <div class="landmark-head">
            <span>{{ selectedLandmark.category }}</span>
            <button
              type="button"
              class="landmark-close"
              aria-label="关闭地标说明"
              @click="controller?.clearSelection()"
            >
              ×
            </button>
          </div>
          <strong>{{ selectedLandmark.title }}</strong>
          <p>{{ selectedLandmark.description }}</p>
        </div>

        <div v-else class="hover-chip">
          <span aria-hidden="true">◈</span>
          <span>{{
            hoveredLandmark
              ? `点击查看：${hoveredLandmark}`
              : '拖拽环绕 · 点击水面激起涟漪 · 点击茶亭/瀑布/晶脉查看构造'
          }}</span>
        </div>
      </div>

      <!-- Bottom-Right Floating 24H Solar Scrubber -->
      <div class="hud-glass hud-solar" aria-label="24 小时昼夜光照时间轴">
        <button
          type="button"
          class="cycle-toggle"
          :class="{ active: params.autoTimeCycle }"
          @click="params.autoTimeCycle = !params.autoTimeCycle"
        >
          {{ params.autoTimeCycle ? '暂停流转' : '昼夜流转' }}
        </button>
        <div class="solar-slider-wrap">
          <input
            v-model.number="params.timeOfDay"
            type="range"
            min="0"
            max="24"
            step="0.05"
            aria-label="昼夜时刻滑块"
            @input="markCustom"
          />
          <div class="solar-ticks" aria-hidden="true">
            <span>00</span>
            <span>06 晨</span>
            <span>12 午</span>
            <span>18 暮</span>
            <span>24</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 3-Column Non-Scrolling Workbench Deck -->
    <div class="control-deck">
      <!-- Column 1: Biomes & World Recipes -->
      <div class="deck-col">
        <div class="deck-heading">
          <span>01 · 秘境风貌配方</span>
          <em>BIOMES & MOODS</em>
        </div>

        <div class="recipe-grid">
          <button
            v-for="preset in SANCTUARY_PRESETS"
            :key="preset.id"
            type="button"
            class="recipe-card"
            :class="{ active: params.presetId === preset.id }"
            @click="applyPreset(preset)"
          >
            <div class="recipe-top">
              <strong>{{ preset.name }}</strong>
              <span>{{ preset.tag }}</span>
            </div>
            <p>{{ preset.subtitle }}</p>
          </button>
        </div>

        <div class="biome-row" role="group" aria-label="切换植被生态带">
          <button
            v-for="b in BIOME_OPTIONS"
            :key="b.id"
            type="button"
            class="biome-btn"
            :class="{ active: params.biome === b.id }"
            @click="
              () => {
                params.biome = b.id
                markCustom()
              }
            "
          >
            {{ b.label }}
          </button>
        </div>
      </div>

      <!-- Column 2: Procedural Terrain & Ecosystem Sliders -->
      <div class="deck-col">
        <div class="deck-heading">
          <span>02 · 程序化地貌与植被</span>
          <em>PROCEDURAL WORLD</em>
        </div>

        <label class="param-slider">
          <div class="param-head">
            <span>地形起伏度 (fBm Relief)</span>
            <strong>{{ params.terrainRelief.toFixed(2) }}</strong>
          </div>
          <input
            v-model.number="params.terrainRelief"
            type="range"
            min="0.55"
            max="1.55"
            step="0.05"
            @input="markCustom"
          />
        </label>

        <label class="param-slider">
          <div class="param-head">
            <span>植被与草甸密度</span>
            <strong>{{ Math.round(params.floraDensity * 100) }}%</strong>
          </div>
          <input
            v-model.number="params.floraDensity"
            type="range"
            min="0.2"
            max="1"
            step="0.04"
            @input="markCustom"
          />
        </label>

        <label class="param-slider">
          <div class="param-head">
            <span>伴生悬浮碎岛</span>
            <strong>{{ params.shardCount }} 块</strong>
          </div>
          <input
            v-model.number="params.shardCount"
            type="range"
            min="2"
            max="12"
            step="1"
            @input="markCustom"
          />
        </label>

        <label class="param-slider">
          <div class="param-head">
            <span>山涧灵潭水位</span>
            <strong>{{ params.waterLevel.toFixed(2) }}</strong>
          </div>
          <input
            v-model.number="params.waterLevel"
            type="range"
            min="-0.08"
            max="0.2"
            step="0.02"
            @input="markCustom"
          />
        </label>
      </div>

      <!-- Column 3: Atmosphere Dynamics & Model Export -->
      <div class="deck-col">
        <div class="deck-heading">
          <span>03 · 风场气象与资产导出</span>
          <em>WIND & EXPORT</em>
        </div>

        <label class="param-slider">
          <div class="param-head">
            <span>山风摇曳强度</span>
            <strong>{{ params.windStrength.toFixed(2) }}x</strong>
          </div>
          <input v-model.number="params.windStrength" type="range" min="0" max="2" step="0.05" />
        </label>

        <label class="param-slider">
          <div class="param-head">
            <span>天穹云层密度</span>
            <strong>{{ Math.round(params.cloudDensity * 100) }}%</strong>
          </div>
          <input v-model.number="params.cloudDensity" type="range" min="0" max="1" step="0.05" />
        </label>

        <label class="toggle-row">
          <span>渲染大气穹顶、漂浮云层与远雾</span>
          <input v-model="params.showAtmosphere" type="checkbox" />
        </label>

        <div class="export-row">
          <button
            type="button"
            class="export-tile primary"
            :disabled="isExporting || Boolean(webglError)"
            @click="handleExportGLB"
          >
            <strong>导出 .GLB 模型</strong>
            <span>完整岛屿网格与材质</span>
          </button>
          <button
            type="button"
            class="export-tile"
            :disabled="Boolean(webglError)"
            @click="handleExportPNG"
          >
            <strong>保存 .PNG 快照</strong>
            <span>当前天光氛围渲染图</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sanctuary-studio {
  margin-top: 28px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.sanctuary-studio.is-expanded {
  position: fixed;
  inset: 0;
  z-index: 50;
  margin-top: 0;
  border-radius: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.studio-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 15px 22px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.bar-kicker {
  display: block;
  font: 9px var(--mono);
  letter-spacing: 1.4px;
  color: var(--muted);
}

.bar-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 9px;
  margin-top: 4px;
}

.bar-title-row h2 {
  margin: 0;
  font-family: var(--serif);
  font-size: 18px;
  font-weight: 500;
  color: var(--ink);
}

.biome-chip,
.seed-chip {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  font: 10px var(--mono);
}

.biome-chip {
  background: var(--green-active-bg);
  color: var(--green-active-text);
}

.seed-chip {
  border: 1px solid var(--line);
  background: var(--paper);
  color: var(--muted);
}

.bar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.bar-btn {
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

.bar-btn:hover {
  border-color: var(--line-strong);
  background: var(--green-active-bg);
  color: var(--green-active-text);
}

/* Cinemascope Stage */
.stage-wrap {
  position: relative;
  height: 580px;
  background: #c5dde6;
  overflow: hidden;
}

.sanctuary-studio.is-expanded .stage-wrap {
  flex: 1;
  min-height: 520px;
}

.stage-wrap.dark-sky {
  background: #0d1626;
}

.webgl-canvas-host {
  position: absolute;
  inset: 0;
}

.stage-fallback {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 32px;
  text-align: center;
  color: var(--ink);
}

.stage-wrap.dark-sky .stage-fallback {
  color: #e4eef2;
}

.fallback-mark {
  font-size: 30px;
  color: var(--green);
}

.stage-fallback p {
  max-width: 380px;
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  opacity: 0.8;
}

/* Floating Glass HUDs */
.hud-glass {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 11px;
  border-radius: var(--radius-md);
  background: rgba(251, 251, 248, 0.8);
  border: 1px solid rgba(38, 51, 45, 0.14);
  backdrop-filter: blur(10px);
  color: var(--ink);
}

.stage-wrap.dark-sky .hud-glass {
  background: rgba(14, 22, 34, 0.72);
  border-color: rgba(255, 255, 255, 0.14);
  color: #e4eff2;
}

.hud-tl {
  top: 14px;
  left: 14px;
  pointer-events: none;
}

.solar-clock {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.solar-clock strong {
  font: 12px var(--mono);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.solar-clock span {
  font-size: 10px;
  opacity: 0.78;
}

.hud-sep {
  width: 1px;
  height: 14px;
  background: currentColor;
  opacity: 0.18;
}

.stat-pill {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font: 10px var(--mono);
  font-variant-numeric: tabular-nums;
}

.stat-pill span {
  font-size: 9px;
  opacity: 0.62;
}

.stat-pill b {
  font-weight: 500;
}

.hud-tr {
  top: 14px;
  right: 14px;
  gap: 4px;
  padding: 4px;
}

.cam-btn {
  border: 0;
  border-radius: var(--radius-sm);
  padding: 5px 10px;
  background: transparent;
  color: inherit;
  font-size: 10px;
  cursor: pointer;
  opacity: 0.8;
  transition:
    background-color 0.18s,
    opacity 0.18s;
}

.cam-btn:hover,
.cam-btn.active {
  opacity: 1;
  background: var(--green-active-bg);
  color: var(--green-active-text);
  font-weight: 600;
}

.stage-wrap.dark-sky .cam-btn:hover,
.stage-wrap.dark-sky .cam-btn.active {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
}

.hud-bl {
  position: absolute;
  left: 14px;
  bottom: 14px;
  max-width: 320px;
}

.hover-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 11px;
  border-radius: var(--radius-md);
  background: rgba(251, 251, 248, 0.8);
  border: 1px solid rgba(38, 51, 45, 0.14);
  backdrop-filter: blur(10px);
  color: var(--ink-soft);
  font-size: 10px;
  pointer-events: none;
}

.stage-wrap.dark-sky .hover-chip {
  background: rgba(14, 22, 34, 0.72);
  border-color: rgba(255, 255, 255, 0.14);
  color: #d6e4e8;
}

.landmark-card {
  padding: 11px 13px;
  border-radius: var(--radius-md);
  background: rgba(251, 251, 248, 0.92);
  border: 1px solid var(--line-strong);
  backdrop-filter: blur(12px);
  color: var(--ink);
}

.stage-wrap.dark-sky .landmark-card {
  background: rgba(14, 22, 34, 0.86);
  border-color: rgba(114, 212, 188, 0.38);
  color: #ecf5f5;
}

.landmark-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font: 9px var(--mono);
  color: var(--green);
}

.stage-wrap.dark-sky .landmark-head {
  color: #82dec8;
}

.landmark-close {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.landmark-card strong {
  display: block;
  margin-top: 4px;
  font-family: var(--serif);
  font-size: 13px;
  font-weight: 500;
}

.landmark-card p {
  margin: 4px 0 0;
  font-size: 10px;
  line-height: 1.55;
  opacity: 0.84;
}

.hud-solar {
  right: 14px;
  bottom: 14px;
  padding: 8px 12px;
  gap: 12px;
  min-width: 310px;
}

.cycle-toggle {
  border: 1px solid var(--green-solid);
  border-radius: var(--radius-sm);
  padding: 5px 10px;
  background: var(--green-solid);
  color: #ffffff;
  font-size: 10px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.2s;
}

.cycle-toggle:hover {
  background: var(--green-hover);
}

.cycle-toggle.active {
  background: var(--accent-warm);
  border-color: var(--accent-warm);
}

.solar-slider-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.solar-slider-wrap input[type='range'] {
  width: 100%;
  accent-color: var(--green);
  cursor: pointer;
}

.solar-ticks {
  display: flex;
  justify-content: space-between;
  font: 8px var(--mono);
  opacity: 0.65;
}

/* 3-Column Editorial Workbench Deck */
.control-deck {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-top: 1px solid var(--line);
  background: var(--surface);
}

.deck-col {
  padding: 18px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  border-right: 1px solid var(--line);
}

.deck-col:last-child {
  border-right: 0;
}

.deck-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 600;
  color: var(--ink);
  margin-bottom: 2px;
}

.deck-heading em {
  font-style: normal;
  font: 9px var(--mono);
  letter-spacing: 0.8px;
  color: var(--muted-light);
}

.recipe-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.recipe-card {
  text-align: left;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  cursor: pointer;
  transition:
    border-color 0.18s,
    background-color 0.18s;
}

.recipe-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.recipe-top strong {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink);
}

.recipe-top span {
  font: 9px var(--mono);
  color: var(--green);
}

.recipe-card p {
  margin: 3px 0 0;
  font-size: 9px;
  color: var(--muted);
  line-height: 1.4;
}

.recipe-card.active,
.recipe-card:hover {
  border-color: var(--green);
  background: var(--green-active-bg);
}

.biome-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.biome-btn {
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  color: var(--ink-soft);
  font-size: 10px;
  cursor: pointer;
  transition:
    border-color 0.18s,
    background-color 0.18s;
}

.biome-btn.active,
.biome-btn:hover {
  border-color: var(--green);
  background: var(--green-active-bg);
  color: var(--green-active-text);
  font-weight: 600;
}

.param-slider {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.param-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--ink-soft);
}

.param-head strong {
  font: 10px var(--mono);
  font-variant-numeric: tabular-nums;
  color: var(--green);
}

.param-slider input[type='range'] {
  width: 100%;
  accent-color: var(--green);
  cursor: pointer;
}

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  font-size: 10px;
  color: var(--ink-soft);
  cursor: pointer;
}

.toggle-row input {
  accent-color: var(--green);
}

.export-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: auto;
}

.export-tile {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  cursor: pointer;
  transition:
    border-color 0.18s,
    background-color 0.18s,
    transform 0.15s;
}

.export-tile strong {
  font-size: 11px;
  color: var(--ink);
}

.export-tile span {
  font-size: 9px;
  color: var(--muted);
}

.export-tile:hover:not(:disabled) {
  border-color: var(--green);
  background: var(--green-active-bg);
  transform: translateY(-1px);
}

.export-tile.primary {
  border-color: var(--green-solid);
  background: var(--green-solid);
}

.export-tile.primary strong,
.export-tile.primary span {
  color: #ffffff;
}

.export-tile.primary:hover:not(:disabled) {
  background: var(--green-hover);
}

.export-tile:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 1020px) {
  .control-deck {
    grid-template-columns: 1fr;
  }

  .deck-col {
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }

  .deck-col:last-child {
    border-bottom: 0;
  }
}

@media (max-width: 720px) {
  .studio-bar {
    flex-direction: column;
    align-items: flex-start;
  }

  .stage-wrap {
    height: 460px;
  }

  .hud-bl {
    display: none;
  }

  .hud-solar {
    left: 14px;
    right: 14px;
    min-width: 0;
  }
}
</style>
