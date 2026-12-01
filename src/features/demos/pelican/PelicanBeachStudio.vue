<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { createLogger } from '@/core/logger/logger'
import type { DemoModule } from '@/core/registry/demoRegistry'
import { useToast } from '@/shared/composables/useToast'
import {
  BIKE_PAINTS,
  DEFAULT_PELICAN_PARAMS,
  PELICAN_PRESETS,
  computeCoastalLighting,
} from './presets'
import type {
  BikePaintId,
  PelicanCameraPreset,
  PelicanParams,
  PelicanPreset,
  PelicanTelemetry,
} from './types'
import { createPelicanViewport, type PelicanViewportController } from './viewportController'

interface Props {
  demo?: DemoModule
}

defineProps<Props>()

const logger = createLogger('pelican-beach-studio')
const { showToast } = useToast()

const shellRef = ref<HTMLElement | null>(null)
const hostRef = ref<HTMLElement | null>(null)
const isExpanded = ref(false)
const isExporting = ref(false)
const webglError = ref<string | null>(null)
const activeCamera = ref<PelicanCameraPreset>('hero')

const params = reactive<PelicanParams>({ ...DEFAULT_PELICAN_PARAMS })

const telemetry = ref<PelicanTelemetry>({
  fps: 60,
  speedKmh: 18.8,
  cadenceRpm: 58,
  triangles: 0,
  vertices: 0,
})

const CAMERA_OPTIONS: readonly { id: PelicanCameraPreset; label: string }[] = [
  { id: 'hero', label: '海滨英雄视角' },
  { id: 'profile', label: '侧面剪影' },
  { id: 'closeup', label: '鹈鹕与车篮' },
  { id: 'surf-low', label: '海浪低机位' },
]

const PAINT_OPTIONS = Object.entries(BIKE_PAINTS).map(([id, spec]) => ({
  id: id as BikePaintId,
  ...spec,
}))

const isNightScene = computed(() => computeCoastalLighting(params.sunElevation).nightFactor > 0.35)

let controller: PelicanViewportController | null = null

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function applyPreset(preset: PelicanPreset): void {
  Object.assign(params, preset.params)
  showToast(`已切换海岸时段：${preset.name}`, 'info')
}

function markCustom(): void {
  if (params.presetId !== 'custom') {
    params.presetId = 'custom'
  }
}

function selectCamera(preset: PelicanCameraPreset): void {
  activeCamera.value = preset
  controller?.setCameraPreset(preset)
}

function triggerCheer(): void {
  controller?.triggerCheerAndBell()
  showToast('叮铃铃！鹈鹕张开喉囊欢呼并挥翅致意', 'info', 2000)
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

async function handleExportGLB(): Promise<void> {
  if (!controller || isExporting.value) return
  isExporting.value = true
  try {
    await controller.exportGLB()
    showToast('已导出鹈鹕与复古单车二进制 .glb 模型', 'success')
  } catch (error) {
    logger.error('Failed to export pelican GLB', { error })
    showToast('导出 .glb 失败，请稍后重试', 'error')
  } finally {
    isExporting.value = false
  }
}

function handleExportPNG(): void {
  if (!controller) return
  try {
    controller.exportPNG()
    showToast('已保存海岸骑行渲染图 (.png)', 'success')
  } catch (error) {
    logger.error('Failed to export pelican PNG', { error })
    showToast('保存渲染图失败', 'error')
  }
}

watch(
  () => ({ ...params }),
  (next) => {
    controller?.updateParams(next)
  },
)

onMounted(() => {
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  window.addEventListener('keydown', handleEscapeKey)
  const host = hostRef.value
  if (!host) return

  if (!hasWebGL()) {
    webglError.value = '当前运行环境未启用 WebGL 上下文，单车与海滨参数面板仍可正常浏览。'
    return
  }

  try {
    controller = createPelicanViewport(
      host,
      { ...params },
      {
        onTelemetry(next) {
          telemetry.value = next
        },
      },
    )
  } catch (error) {
    logger.error('Failed to initialize pelican WebGL viewport', { error })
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
    class="pelican-studio"
    :class="{ 'is-expanded': isExpanded }"
    aria-label="Three.js 鹈鹕海滨骑行 3D 交互场景"
  >
    <header class="studio-bar">
      <div class="bar-left">
        <span class="bar-kicker">THREE.JS 2-BONE IK CYCLIST & COASTAL SURF SCENE</span>
        <div class="bar-title-row">
          <h2>海岸鹈鹕单车手</h2>
          <span class="paint-chip">{{ BIKE_PAINTS[params.bikePaint].label }}巡航车</span>
        </div>
      </div>

      <div class="bar-actions">
        <button type="button" class="bar-btn accent" @click="triggerCheer">
          <span aria-hidden="true">✦</span> 叮铃挥翅
        </button>
        <button type="button" class="bar-btn" @click="selectCamera('hero')">
          <span aria-hidden="true">⌖</span> 重置视角
        </button>
        <button type="button" class="bar-btn" @click="toggleFullscreen">
          <span aria-hidden="true">{{ isExpanded ? '✕' : '⤢' }}</span>
          {{ isExpanded ? '退出全屏' : '全屏漫游' }}
        </button>
      </div>
    </header>

    <div class="stage-wrap" :class="{ 'night-mode': isNightScene }">
      <div ref="hostRef" class="webgl-host"></div>

      <div v-if="webglError" class="stage-fallback" role="status">
        <span class="fallback-mark" aria-hidden="true">☼</span>
        <strong>WebGL 3D 视口不可用</strong>
        <p>{{ webglError }}</p>
      </div>

      <!-- Top-Left Riding Telemetry HUD -->
      <div class="hud-glass hud-tl">
        <div class="stat-pill">
          <span>SPEED</span><b>{{ telemetry.speedKmh.toFixed(1) }} km/h</b>
        </div>
        <span class="hud-sep"></span>
        <div class="stat-pill">
          <span>CADENCE</span><b>{{ telemetry.cadenceRpm }} RPM</b>
        </div>
        <span class="hud-sep"></span>
        <div class="stat-pill">
          <span>FPS</span><b>{{ telemetry.fps }}</b>
        </div>
        <div class="stat-pill">
          <span>RIG</span><b>{{ telemetry.triangles.toLocaleString() }} tris</b>
        </div>
      </div>

      <!-- Top-Right Camera Angle Presets -->
      <div class="hud-glass hud-tr" role="group" aria-label="海滨机位切换">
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

      <!-- Bottom-Left Hint -->
      <div class="hud-glass hud-bl">
        <span>双足 2-Bone IK 实时贴合旋转脚踏 · 拖拽 360° 环绕欣赏海滨骑行</span>
      </div>

      <!-- Bottom-Right Quick Transport -->
      <div class="hud-br">
        <button type="button" class="stage-btn warm" @click="triggerCheer">叮铃挥翅</button>
        <button
          type="button"
          class="stage-btn primary"
          @click="params.isPlaying = !params.isPlaying"
        >
          {{ params.isPlaying ? '暂停骑行' : '继续骑行' }}
        </button>
      </div>
    </div>

    <!-- 3-Column Editorial Control Strip -->
    <div class="control-deck">
      <!-- Column 1: Coastal Lighting Presets -->
      <div class="deck-col">
        <div class="deck-heading">
          <span>01 · 海岸天光与时段</span>
          <em>COASTAL MOOD</em>
        </div>

        <div class="preset-grid">
          <button
            v-for="preset in PELICAN_PRESETS"
            :key="preset.id"
            type="button"
            class="preset-card"
            :class="{ active: params.presetId === preset.id }"
            @click="applyPreset(preset)"
          >
            <div class="preset-head">
              <strong>{{ preset.name }}</strong>
              <span>{{ preset.badge }}</span>
            </div>
            <p>{{ preset.subtitle }}</p>
          </button>
        </div>

        <label class="param-slider">
          <div class="param-head">
            <span>太阳高度角（落日/星夜自动开灯）</span>
            <strong>{{ Math.round(params.sunElevation * 90) }}°</strong>
          </div>
          <input
            v-model.number="params.sunElevation"
            type="range"
            min="-0.25"
            max="0.95"
            step="0.02"
            @input="markCustom"
          />
        </label>
      </div>

      <!-- Column 2: Bicycle Paint & Pelican Styling -->
      <div class="deck-col">
        <div class="deck-heading">
          <span>02 · 单车涂装与鹈鹕穿搭</span>
          <em>STYLING</em>
        </div>

        <div class="paint-grid" role="group" aria-label="复古单车车架涂装">
          <button
            v-for="paint in PAINT_OPTIONS"
            :key="paint.id"
            type="button"
            class="paint-btn"
            :class="{ active: params.bikePaint === paint.id }"
            @click="
              () => {
                params.bikePaint = paint.id
                markCustom()
              }
            "
          >
            <i :style="{ backgroundColor: paint.swatch }"></i>
            <span>{{ paint.label }}</span>
          </button>
        </div>

        <label class="toggle-row">
          <span>佩戴遮阳草帽与复古墨镜</span>
          <input v-model="params.showAccessories" type="checkbox" @change="markCustom" />
        </label>

        <label class="toggle-row">
          <span>藤编前车篮装入刚捕的海鱼</span>
          <input v-model="params.showBasketFish" type="checkbox" @change="markCustom" />
        </label>
      </div>

      <!-- Column 3: Cycling Kinetics, Surf & Export -->
      <div class="deck-col">
        <div class="deck-heading">
          <span>03 · 骑行节奏、海浪与导出</span>
          <em>KINETICS & EXPORT</em>
        </div>

        <label class="param-slider">
          <div class="param-head">
            <span>骑行车速与踏频</span>
            <strong>{{ params.rideSpeed.toFixed(2) }}x</strong>
          </div>
          <input
            v-model.number="params.rideSpeed"
            type="range"
            min="0"
            max="2.5"
            step="0.05"
            @input="markCustom"
          />
        </label>

        <div class="dual-row">
          <label class="param-slider">
            <div class="param-head">
              <span>海浪涌动</span>
              <strong>{{ params.waveIntensity.toFixed(2) }}</strong>
            </div>
            <input
              v-model.number="params.waveIntensity"
              type="range"
              min="0.2"
              max="1.8"
              step="0.05"
            />
          </label>

          <label class="param-slider">
            <div class="param-head">
              <span>椰林海风</span>
              <strong>{{ params.breezeStrength.toFixed(2) }}</strong>
            </div>
            <input
              v-model.number="params.breezeStrength"
              type="range"
              min="0"
              max="2"
              step="0.05"
            />
          </label>
        </div>

        <div class="export-row">
          <button
            type="button"
            class="export-tile primary"
            :disabled="isExporting || Boolean(webglError)"
            @click="handleExportGLB"
          >
            <strong>导出 .GLB 模型</strong>
            <span>鹈鹕 + 复古巡航单车</span>
          </button>
          <button
            type="button"
            class="export-tile"
            :disabled="Boolean(webglError)"
            @click="handleExportPNG"
          >
            <strong>保存 .PNG 明信片</strong>
            <span>当前海滨视口渲染图</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pelican-studio {
  margin-top: 28px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.pelican-studio.is-expanded {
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

.paint-chip {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: #f6ebe3;
  color: #a1523c;
  font: 10px var(--mono);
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

.bar-btn.accent {
  border-color: var(--accent-warm);
  background: #f9eee8;
  color: #a8543b;
}

.bar-btn.accent:hover {
  background: var(--accent-warm);
  color: #ffffff;
}

/* Stage */
.stage-wrap {
  position: relative;
  height: 580px;
  background: #bde4ef;
  overflow: hidden;
}

.pelican-studio.is-expanded .stage-wrap {
  flex: 1;
  min-height: 500px;
}

.stage-wrap.night-mode {
  background: #122038;
}

.webgl-host {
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

.stage-wrap.night-mode .stage-fallback {
  color: #e6eff6;
}

.fallback-mark {
  font-size: 30px;
  color: var(--accent-warm);
}

.stage-fallback p {
  max-width: 380px;
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  opacity: 0.8;
}

/* Floating HUDs */
.hud-glass {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 11px;
  border-radius: var(--radius-md);
  background: rgba(251, 251, 248, 0.82);
  border: 1px solid rgba(38, 51, 45, 0.14);
  backdrop-filter: blur(10px);
  color: var(--ink);
}

.stage-wrap.night-mode .hud-glass {
  background: rgba(14, 24, 40, 0.76);
  border-color: rgba(255, 255, 255, 0.14);
  color: #e6f0f7;
}

.hud-tl {
  top: 14px;
  left: 14px;
  pointer-events: none;
}

.hud-sep {
  width: 1px;
  height: 13px;
  background: currentColor;
  opacity: 0.2;
}

.stat-pill {
  display: flex;
  align-items: baseline;
  gap: 5px;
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

.stage-wrap.night-mode .cam-btn:hover,
.stage-wrap.night-mode .cam-btn.active {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
}

.hud-bl {
  left: 14px;
  bottom: 14px;
  font-size: 10px;
  pointer-events: none;
}

.hud-br {
  position: absolute;
  right: 14px;
  bottom: 14px;
  display: flex;
  gap: 7px;
}

.stage-btn {
  border: 1px solid rgba(38, 51, 45, 0.16);
  border-radius: var(--radius-sm);
  padding: 7px 12px;
  font-size: 11px;
  cursor: pointer;
  transition:
    background-color 0.18s,
    transform 0.15s;
}

.stage-btn:hover {
  transform: translateY(-1px);
}

.stage-btn.warm {
  background: var(--accent-warm);
  border-color: var(--accent-warm);
  color: #ffffff;
}

.stage-btn.primary {
  background: var(--green-solid);
  border-color: var(--green-solid);
  color: #ffffff;
}

/* Control Deck */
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
}

.deck-heading em {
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
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  cursor: pointer;
  transition:
    border-color 0.18s,
    background-color 0.18s;
}

.preset-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.preset-head strong {
  font-size: 11px;
  color: var(--ink);
}

.preset-head span {
  font: 8px var(--mono);
  color: var(--accent-warm);
}

.preset-card p {
  margin: 3px 0 0;
  font-size: 9px;
  color: var(--muted);
  line-height: 1.4;
}

.preset-card.active,
.preset-card:hover {
  border-color: var(--green);
  background: var(--green-active-bg);
}

.paint-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.paint-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  color: var(--ink-soft);
  font-size: 11px;
  cursor: pointer;
  transition:
    border-color 0.18s,
    background-color 0.18s;
}

.paint-btn i {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.14);
}

.paint-btn.active,
.paint-btn:hover {
  border-color: var(--green);
  background: var(--green-active-bg);
  color: var(--green-active-text);
  font-weight: 600;
}

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  font-size: 11px;
  color: var(--ink-soft);
  cursor: pointer;
}

.toggle-row input {
  accent-color: var(--green);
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

.dual-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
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
}
</style>
