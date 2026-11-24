<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useRouter } from 'vue-router'
import { demoRegistry } from '@/features/demos/registry'
import ArtIllustration from '@/shared/components/ArtIllustration.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'

interface Props {
  id: string
}

const props = defineProps<Props>()
const router = useRouter()

const demo = computed(() => demoRegistry.getById(props.id))

const asyncModuleComponent = computed(() => {
  const loader = demo.value?.component
  return loader ? defineAsyncComponent(loader) : null
})

function goHome() {
  void router.push('/')
}
</script>

<template>
  <section v-if="demo" class="demo-detail">
    <div class="detail-back">
      <button type="button" @click="goHome">← <span>返回总览</span></button>
      <span>实验 {{ demo.number }}</span>
    </div>

    <div class="detail-hero" :class="`tone-${demo.tone}`">
      <div class="detail-copy">
        <div class="eyebrow">
          <span class="eyebrow-line"></span>{{ demo.category }} · {{ demo.number }}
        </div>
        <h1>{{ demo.title }}<em v-if="demo.status === 'coming-soon'">，即将到来。</em></h1>
        <p>{{ demo.description }}</p>
        <div class="detail-badge-wrap">
          <StatusBadge :status="demo.status" size="md" />
        </div>
      </div>

      <ArtIllustration :tone="demo.tone" :icon="demo.icon" variant="detail" />
    </div>

    <component :is="asyncModuleComponent" v-if="asyncModuleComponent" :demo="demo" />

    <div v-else class="detail-note">
      <span aria-hidden="true">✳</span>
      <div class="note-content">
        <strong>这个实验还在酝酿中</strong>
        <p>先把它放在这里。新的交互和内容准备好后，就会在这个空间与你见面。</p>
        <ul v-if="demo.highlights?.length" class="highlight-list">
          <li v-for="item in demo.highlights" :key="item">{{ item }}</li>
        </ul>
      </div>
    </div>

    <button type="button" class="back-home" @click="goHome">
      回到灵感总览 <span aria-hidden="true">↗</span>
    </button>
  </section>
</template>

<style scoped>
.demo-detail {
  max-width: var(--content-max-width);
  margin: 0 auto;
  padding: 42px 5.2%;
  animation: rise-in 0.45s both;
}

.detail-back {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font: 9px var(--mono);
  letter-spacing: 0.8px;
  color: #a0a99f;
}

.detail-back button {
  display: flex;
  gap: 8px;
  align-items: center;
  border: 0;
  background: none;
  color: #6d7b70;
  font-size: 14px;
  cursor: pointer;
}

.detail-back button span {
  font-size: 11px;
}

.detail-hero {
  min-height: 360px;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 29px;
  padding: 48px 6%;
  overflow: hidden;
  border-radius: 5px;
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

.detail-copy {
  position: relative;
  z-index: 2;
}

.detail-copy h1 {
  max-width: 480px;
  margin: 22px 0 12px;
  font-family: var(--serif);
  font-size: 41px;
  font-weight: 500;
  line-height: 1.4;
}

.detail-copy h1 em {
  font-style: normal;
  color: #718e73;
}

.detail-copy p {
  max-width: 390px;
  color: #7f8981;
  font-size: 12px;
  line-height: 1.8;
}

.detail-badge-wrap {
  margin-top: 15px;
}

.detail-note {
  display: flex;
  gap: 13px;
  align-items: flex-start;
  max-width: 620px;
  margin: 45px auto 0;
  padding: 18px 20px;
  border: 1px solid #e7e9e2;
  border-radius: 5px;
  background: var(--surface-alt);
}

.detail-note > span {
  color: #80957f;
  font-size: 17px;
}

.note-content strong {
  font-family: var(--serif);
  font-size: 13px;
  font-weight: 500;
}

.note-content p {
  margin: 7px 0 0;
  color: #909a91;
  font-size: 11px;
  line-height: 1.8;
}

.highlight-list {
  margin: 12px 0 0;
  padding-left: 16px;
  color: #768478;
  font-size: 11px;
  line-height: 1.8;
}

.back-home {
  display: flex;
  gap: 18px;
  align-items: center;
  margin: 22px auto;
  border: 0;
  background: none;
  color: #64786a;
  font-size: 11px;
  cursor: pointer;
}

.back-home span {
  font-size: 14px;
  transition: transform 0.2s;
}

.back-home:hover span {
  transform: translate(2px, -2px);
}

@media (max-width: 1050px) {
  .demo-detail {
    padding-left: 4%;
    padding-right: 4%;
  }
}

@media (max-width: 760px) {
  .demo-detail {
    padding: 25px 18px;
  }

  .detail-hero {
    min-height: 510px;
    align-items: flex-start;
    padding: 36px 24px;
  }

  .detail-copy h1 {
    font-size: 34px;
  }

  .detail-note {
    margin-top: 25px;
  }

  .note-content p {
    font-size: 10px;
  }
}
</style>
