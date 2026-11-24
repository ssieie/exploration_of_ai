<script setup lang="ts">
import type { DemoTone } from '@/core/registry/demoRegistry'

interface Props {
  tone: DemoTone
  icon: string
  variant?: 'card' | 'detail'
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'card',
})
</script>

<template>
  <div
    class="art-canvas"
    :class="[`tone-${props.tone}`, `variant-${props.variant}`]"
    aria-hidden="true"
  >
    <span class="art-shape shape-a"></span>
    <span class="art-shape shape-b"></span>
    <span class="art-shape shape-c"></span>
    <span class="art-glyph">{{ props.icon }}</span>
    <span v-if="props.variant === 'card'" class="art-grain"></span>
    <span v-else class="art-spark">✳</span>
  </div>
</template>

<style scoped>
.art-canvas {
  position: relative;
  overflow: hidden;
  display: grid;
  place-items: center;
}

.variant-card {
  height: 115px;
  border-radius: 3px;
}

.variant-detail {
  position: absolute;
  width: 43%;
  height: 100%;
  right: 0;
  top: 0;
}

.tone-peach {
  background: #f2e8dd;
}

.tone-blue {
  background: #e5eceb;
}

.tone-lime {
  background: #e9ede1;
}

.art-shape {
  position: absolute;
  display: block;
}

/* Card geometry per tone */
.variant-card.tone-peach .shape-a {
  width: 95px;
  height: 95px;
  border-radius: 50%;
  background: #d89172;
  left: calc(50% - 72px);
  top: 26px;
}

.variant-card.tone-peach .shape-b {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: #eabe8e;
  left: calc(50% - 5px);
  top: 10px;
  mix-blend-mode: multiply;
}

.variant-card.tone-peach .shape-c {
  width: 115px;
  height: 34px;
  border: 1px solid #bd886e;
  border-radius: 50%;
  left: calc(50% - 55px);
  top: 47px;
  transform: rotate(-32deg);
}

.variant-card.tone-blue .shape-a {
  width: 82px;
  height: 82px;
  background: #78969b;
  border-radius: 50%;
  left: calc(50% - 58px);
  top: 14px;
}

.variant-card.tone-blue .shape-b {
  width: 112px;
  height: 45px;
  border: 1px solid #627f83;
  border-radius: 50%;
  left: calc(50% - 41px);
  top: 44px;
  transform: rotate(34deg);
}

.variant-card.tone-blue .shape-c {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: #ced4b3;
  left: calc(50% + 24px);
  top: 25px;
}

.variant-card.tone-lime .shape-a {
  width: 92px;
  height: 67px;
  border-radius: 50% 50% 46% 44%;
  background: #99a77d;
  left: calc(50% - 53px);
  top: 28px;
  transform: rotate(-25deg);
}

.variant-card.tone-lime .shape-b {
  width: 72px;
  height: 72px;
  border: 1px solid #788968;
  border-radius: 50%;
  left: calc(50% - 12px);
  top: 10px;
}

.variant-card.tone-lime .shape-c {
  width: 19px;
  height: 19px;
  border-radius: 50%;
  background: #d7b77c;
  left: calc(50% + 39px);
  top: 66px;
}

/* Detail geometry per tone */
.variant-detail .shape-a {
  width: 170px;
  height: 170px;
  border-radius: 50%;
  left: 26%;
  top: 26%;
  box-shadow: 0 15px 30px #8d715022;
}

.variant-detail .shape-b {
  width: 150px;
  height: 150px;
  border-radius: 50%;
  left: 50%;
  top: 16%;
  mix-blend-mode: multiply;
}

.variant-detail .shape-c {
  width: 250px;
  height: 92px;
  border-radius: 50%;
  left: 17%;
  top: 39%;
  transform: rotate(-35deg);
}

.variant-detail.tone-peach .shape-a {
  background: #d58b6d;
}
.variant-detail.tone-peach .shape-b {
  background: #e7be8b;
}
.variant-detail.tone-peach .shape-c {
  border: 1px solid #899d856e;
}

.variant-detail.tone-blue .shape-a {
  background: #78969b;
}
.variant-detail.tone-blue .shape-b {
  background: #ced4b3;
}
.variant-detail.tone-blue .shape-c {
  border: 1px solid #627f8370;
}

.variant-detail.tone-lime .shape-a {
  background: #99a77d;
}
.variant-detail.tone-lime .shape-b {
  background: #d7b77c;
}
.variant-detail.tone-lime .shape-c {
  border: 1px solid #78896870;
}

.art-glyph {
  position: relative;
  z-index: 1;
  color: #fff9;
  font-family: var(--serif);
  font-size: 22px;
  text-shadow: 0 1px 5px #594d3833;
}

.variant-card.tone-blue .art-glyph {
  font-family: 'DM Sans', sans-serif;
  font-size: 20px;
}

.variant-card.tone-lime .art-glyph {
  font-size: 29px;
}

.variant-detail .art-glyph {
  margin-left: 10%;
  font-size: 42px;
}

.art-grain {
  position: absolute;
  inset: 0;
  opacity: 0.22;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 140 140' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.18'/%3E%3C/svg%3E");
}

.art-spark {
  position: absolute;
  right: 22%;
  top: 21%;
  font-size: 22px;
  color: #758c76;
  animation: twinkle 3.4s infinite;
}

@media (max-width: 760px) {
  .variant-card {
    height: 132px;
  }

  .variant-detail {
    width: 100%;
    height: 270px;
    top: auto;
    bottom: 0;
  }

  .variant-detail .shape-a {
    width: 145px;
    height: 145px;
    top: 18%;
    left: 25%;
  }

  .variant-detail .shape-b {
    width: 128px;
    height: 128px;
    top: 9%;
    left: 49%;
  }

  .variant-detail .shape-c {
    width: 230px;
    height: 78px;
    top: 33%;
    left: 13%;
  }

  .variant-detail .art-glyph {
    font-size: 34px;
    margin: 0 0 0 5%;
  }
}
</style>
