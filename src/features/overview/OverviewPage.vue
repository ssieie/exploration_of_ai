<script setup lang="ts">
import { useRouter } from 'vue-router'
import { appConfig } from '@/core/config/env'
import ArtIllustration from '@/shared/components/ArtIllustration.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import { useWorkspaceStore } from '@/stores/workspace'

const router = useRouter()
const store = useWorkspaceStore()

function openDemo(id: string) {
  void router.push(`/demos/${id}`)
}

function exploreFirstDemo() {
  const ready = store.allDemos.find((demo) => demo.status === 'ready')
  const target = ready ?? store.allDemos[0]
  if (target) {
    openDemo(target.id)
  }
}
</script>

<template>
  <section class="content-view">
    <div class="hero-row">
      <div class="hero-copy">
        <div class="eyebrow"><span class="eyebrow-line"></span> YOUR CREATIVE PLAYGROUND</div>
        <h1>把灵感，<br /><em>做出来。</em></h1>
        <p class="hero-description">
          欢迎来到微光 Demo Lab。这里收集正在发生的想法，<br class="desktop-break" />
          也为下一次灵感留好了位置。
        </p>
        <button type="button" class="explore-button" @click="exploreFirstDemo">
          <span>逛逛实验室</span>
          <span class="button-arrow" aria-hidden="true">↗</span>
        </button>
      </div>

      <div class="hero-art" aria-label="抽象的日光与圆形几何图案" role="img">
        <div class="art-orbit orbit-one"></div>
        <div class="art-orbit orbit-two"></div>
        <div class="sun-disc"></div>
        <div class="sun-core"></div>
        <span class="art-star star-one" aria-hidden="true">✳</span>
        <span class="art-star star-two" aria-hidden="true">✦</span>
        <span class="art-caption">FIG. 001 <i></i> IDEAS IN MOTION</span>
      </div>
    </div>

    <div class="section-heading">
      <div>
        <div class="eyebrow section-eyebrow">THE COLLECTION</div>
        <h2>实验室里 <span>·</span> <em>正在发生</em></h2>
      </div>

      <div class="toolbar-controls">
        <div class="category-tabs" role="tablist" aria-label="实验分类筛选">
          <button
            type="button"
            role="tab"
            :aria-selected="store.selectedCategory === 'all'"
            class="category-tab"
            :class="{ active: store.selectedCategory === 'all' }"
            @click="store.setCategory('all')"
          >
            全部
          </button>
          <button
            v-for="cat in store.categories"
            :key="cat"
            type="button"
            role="tab"
            :aria-selected="store.selectedCategory === cat"
            class="category-tab"
            :class="{ active: store.selectedCategory === cat }"
            @click="store.setCategory(cat)"
          >
            {{ cat }}
          </button>
        </div>

        <label class="search-box">
          <span aria-hidden="true">⌕</span>
          <input
            :value="store.searchQuery"
            type="search"
            placeholder="找一个灵感…"
            aria-label="搜索 demo"
            @input="store.setSearchQuery(($event.target as HTMLInputElement).value)"
          />
          <button
            type="button"
            class="kbd-trigger"
            title="打开命令面板 (⌘K)"
            @click.prevent="store.openCommandPalette()"
          >
            <kbd>⌘ K</kbd>
          </button>
        </label>
      </div>
    </div>

    <div class="demo-grid">
      <button
        v-for="demo in store.filteredDemos"
        :key="demo.id"
        type="button"
        class="demo-card"
        @click="openDemo(demo.id)"
      >
        <div class="card-top">
          <span class="card-category">{{ demo.category }}</span>
          <span class="card-number">{{ demo.number }} <i>↗</i></span>
        </div>

        <ArtIllustration :tone="demo.tone" :icon="demo.icon" variant="card" />

        <div class="card-title-row">
          <h3>{{ demo.title }}</h3>
          <StatusBadge :status="demo.status" size="sm" />
        </div>
        <p class="card-description">{{ demo.description }}</p>

        <div class="card-footer">
          <span>探索这个方向</span>
          <span class="footer-arrow" aria-hidden="true">↗</span>
        </div>
      </button>

      <div v-if="store.filteredDemos.length === 0" class="empty-state">
        <span aria-hidden="true">⌕</span>
        <strong>没有找到相关灵感</strong>
        <p>换个关键词或重置筛选条件试试看吧。</p>
        <button type="button" class="reset-filter-btn" @click="store.resetFilters()">
          重置筛选
        </button>
      </div>
    </div>

    <div class="future-banner">
      <div class="future-icon" aria-hidden="true">＋</div>
      <div>
        <strong>下一个灵感，等你来放进来。</strong>
        <p>只需在注册中心登记模块清单，即可自动挂载导航与路由入口。</p>
      </div>
      <span class="future-doodle" aria-hidden="true">✳</span>
    </div>

    <footer class="page-footer">
      <span>微光 DEMO LAB · v{{ appConfig.appVersion }}</span>
      <span>一点点灵感，很多种可能。 <i>✳</i></span>
    </footer>
  </section>
</template>

<style scoped>
.content-view {
  max-width: var(--content-max-width);
  margin: 0 auto;
  padding: 63px 5.2% 24px;
  animation: rise-in 0.55s both;
}

.hero-row {
  min-height: 298px;
  display: grid;
  grid-template-columns: 1fr 0.88fr;
  gap: 45px;
  align-items: center;
}

.hero-copy h1 {
  margin: 21px 0 16px;
  font-family: var(--serif);
  font-size: 51px;
  line-height: 1.24;
  letter-spacing: -2px;
  font-weight: 500;
  color: var(--ink);
}

.hero-copy h1 em,
.section-heading h2 em {
  font-style: normal;
  color: #749077;
}

.hero-description {
  font-size: 12px;
  line-height: 1.9;
  color: #858e86;
  margin: 0;
}

.explore-button {
  margin-top: 24px;
  display: flex;
  align-items: center;
  gap: 26px;
  border: 0;
  border-radius: 5px;
  background: var(--green-solid);
  color: #fff;
  padding: 11px 13px 11px 16px;
  font-size: 11px;
  cursor: pointer;
  box-shadow: var(--shadow-button);
  transition:
    background 0.2s,
    transform 0.2s;
}

.explore-button:hover {
  background: var(--green-hover);
  transform: translateY(-2px);
}

.button-arrow {
  font-size: 14px;
}

.hero-art {
  height: 270px;
  position: relative;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: #e9eee4;
  background-image:
    radial-gradient(ellipse at 76% 23%, #f6f4e9 0, transparent 44%),
    linear-gradient(135deg, #e4ebe1, #eff0e7 67%, #e8ede4);
}

.hero-art::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.15'/%3E%3C/svg%3E");
  opacity: 0.22;
  pointer-events: none;
}

.sun-disc {
  position: absolute;
  width: 174px;
  height: 174px;
  left: 50%;
  top: 47%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: linear-gradient(140deg, #e4ad75, #d58667 65%, #be745f);
  box-shadow: 0 14px 34px #9f806140;
  animation: slow-float 7s ease-in-out infinite;
}

.sun-core {
  position: absolute;
  width: 70px;
  height: 70px;
  left: 50%;
  top: 47%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: #f1d2a4;
  opacity: 0.78;
  mix-blend-mode: screen;
}

.art-orbit {
  position: absolute;
  left: 50%;
  top: 47%;
  border: 1px solid #91a38c70;
  border-radius: 50%;
  transform: translate(-50%, -50%) rotate(-28deg);
}

.orbit-one {
  width: 290px;
  height: 108px;
}

.orbit-two {
  width: 335px;
  height: 148px;
  transform: translate(-50%, -50%) rotate(27deg);
}

.art-star {
  position: absolute;
  color: #708b76;
}

.star-one {
  top: 43px;
  right: 61px;
  font-size: 19px;
  animation: twinkle 3.5s ease-in-out infinite;
}

.star-two {
  left: 57px;
  bottom: 67px;
  font-size: 13px;
  color: #bd8569;
  animation: twinkle 4s 0.5s ease-in-out infinite;
}

.art-caption {
  position: absolute;
  bottom: 17px;
  right: 18px;
  font: 8px var(--mono);
  letter-spacing: 1px;
  color: #829283;
  z-index: 1;
}

.art-caption i {
  display: inline-block;
  width: 3px;
  height: 3px;
  background: #bc866a;
  border-radius: 50%;
  vertical-align: middle;
  margin: 0 5px;
}

.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: end;
  gap: 16px;
  margin: 55px 0 19px;
}

.section-eyebrow {
  font-size: 8px;
  letter-spacing: 1.5px;
}

.section-heading h2 {
  margin: 7px 0 0;
  font-family: var(--serif);
  font-weight: 500;
  font-size: 21px;
  letter-spacing: -0.3px;
}

.section-heading h2 span {
  font-family: sans-serif;
  font-weight: 400;
  color: #c4c9bf;
}

.section-heading h2 em {
  font-size: 17px;
}

.toolbar-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.category-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
}

.category-tab {
  height: 30px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: 10px;
  color: var(--muted);
  cursor: pointer;
  transition:
    background 0.2s,
    color 0.2s,
    border-color 0.2s;
}

.category-tab:hover {
  color: var(--ink);
  background: #eff1eb;
}

.category-tab.active {
  border-color: var(--line);
  background: var(--surface);
  color: var(--green-active-text);
}

.search-box {
  height: 34px;
  min-width: 190px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 9px;
  border: 1px solid #e5e7df;
  border-radius: var(--radius-sm);
  background: var(--surface-alt);
  color: #9aa39b;
}

.search-box > span {
  font-size: 20px;
  transform: rotate(-20deg);
}

.search-box input {
  min-width: 0;
  width: 105px;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 10px;
  color: var(--ink);
}

.search-box input::placeholder {
  color: #a6aea6;
}

.kbd-trigger {
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
}

.search-box kbd {
  font: 8px var(--mono);
  color: #a5ada5;
  border: 1px solid #e8eae4;
  border-radius: 3px;
  padding: 3px 4px;
  white-space: nowrap;
}

.demo-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.demo-card {
  padding: 12px 12px 0;
  text-align: left;
  border: 1px solid #e8e9e2;
  border-radius: var(--radius-md);
  background: var(--surface);
  cursor: pointer;
  transition:
    transform 0.25s,
    border-color 0.25s,
    box-shadow 0.25s;
  animation: rise-in 0.6s both;
}

.demo-card:nth-child(2) {
  animation-delay: 0.08s;
}

.demo-card:nth-child(3) {
  animation-delay: 0.16s;
}

.demo-card:hover {
  transform: translateY(-4px);
  border-color: var(--line-strong);
  box-shadow: var(--shadow-card);
}

.card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.card-category {
  font-size: 9px;
  color: #839085;
}

.card-number {
  font: 9px var(--mono);
  color: #a6aea5;
}

.card-number i {
  font-style: normal;
  margin-left: 7px;
  color: #829781;
}

.card-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  margin: 13px 0 0;
}

.card-title-row h3 {
  margin: 0;
  font-family: var(--serif);
  font-size: 14px;
  font-weight: 500;
}

.card-description {
  min-height: 33px;
  margin: 7px 0 10px;
  color: #929b92;
  font-size: 10px;
  line-height: 1.7;
}

.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 9px 0;
  border-top: 1px solid #eff0eb;
  font-size: 9px;
  color: #849084;
}

.footer-arrow {
  font-size: 13px;
  color: #758d77;
  transition: transform 0.2s;
}

.demo-card:hover .footer-arrow {
  transform: translate(2px, -2px);
}

.empty-state {
  grid-column: 1 / -1;
  min-height: 180px;
  display: grid;
  place-content: center;
  justify-items: center;
  text-align: center;
  color: #88938a;
}

.empty-state > span {
  font-size: 24px;
}

.empty-state strong {
  font-family: var(--serif);
  font-size: 14px;
  font-weight: 500;
  margin-top: 8px;
}

.empty-state p {
  font-size: 11px;
  margin: 6px 0 12px;
}

.reset-filter-btn {
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  padding: 6px 12px;
  font-size: 11px;
  color: var(--green-active-text);
  cursor: pointer;
}

.future-banner {
  position: relative;
  display: flex;
  align-items: center;
  gap: 13px;
  margin-top: 23px;
  padding: 13px 16px;
  border: 1px dashed #dce2d7;
  border-radius: 5px;
  background: #f3f5ef;
  overflow: hidden;
}

.future-icon {
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border: 1px solid #d5dfd2;
  border-radius: 50%;
  font-size: 17px;
  color: #789079;
}

.future-banner strong {
  font-family: var(--serif);
  font-size: 11px;
  font-weight: 500;
  color: #526453;
}

.future-banner p {
  margin: 4px 0 0;
  font-size: 9px;
  color: #98a198;
}

.future-doodle {
  position: absolute;
  right: 19px;
  top: 9px;
  font-size: 31px;
  color: #d7dfd3;
}

.page-footer {
  display: flex;
  justify-content: space-between;
  margin-top: 22px;
  padding-top: 13px;
  border-top: 1px solid #e7e8e2;
  font: 8px var(--mono);
  letter-spacing: 0.7px;
  color: #a7aea6;
}

.page-footer span:last-child {
  font-family: 'DM Sans', sans-serif;
  letter-spacing: 0;
}

.page-footer i {
  font-style: normal;
  color: #879a84;
  margin-left: 3px;
}

@media (max-width: 1050px) {
  .content-view {
    padding-left: 4%;
    padding-right: 4%;
  }

  .hero-row {
    gap: 25px;
  }

  .hero-copy h1 {
    font-size: 44px;
  }

  .demo-grid {
    gap: 10px;
  }

  .card-title-row {
    align-items: flex-start;
    flex-direction: column;
  }

  .card-description {
    min-height: 36px;
  }
}

@media (max-width: 760px) {
  .content-view {
    padding: 35px 18px 20px;
  }

  .hero-row {
    grid-template-columns: 1fr;
    gap: 24px;
  }

  .hero-copy h1 {
    font-size: 43px;
    margin-top: 15px;
  }

  .hero-description {
    font-size: 11px;
  }

  .desktop-break {
    display: none;
  }

  .hero-art {
    height: 210px;
  }

  .section-heading {
    margin: 39px 0 15px;
    align-items: flex-start;
    gap: 14px;
    flex-direction: column;
  }

  .toolbar-controls,
  .search-box {
    width: 100%;
  }

  .search-box input {
    flex: 1;
  }

  .demo-grid {
    grid-template-columns: 1fr;
    gap: 11px;
  }

  .demo-card {
    padding: 11px 11px 0;
  }

  .card-title-row {
    flex-direction: row;
    align-items: center;
  }

  .card-description {
    min-height: 0;
  }

  .future-banner {
    margin-top: 17px;
  }

  .page-footer {
    font-size: 7px;
  }
}
</style>
