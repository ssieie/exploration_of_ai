<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()

function goHome() {
  void router.push('/')
}
</script>

<template>
  <section class="not-found">
    <div class="eyebrow"><span class="eyebrow-line"></span> ERROR 404 · NOT FOUND</div>
    <h1>这个角落暂时还是空白。</h1>
    <p>你访问的实验入口不存在或已被移除，不妨回到总览继续探索其他灵感。</p>
    <button type="button" class="home-button" @click="goHome">
      <span>返回灵感总览</span>
      <span aria-hidden="true">↗</span>
    </button>
  </section>
</template>

<style scoped>
.not-found {
  max-width: 620px;
  margin: 72px auto;
  padding: 32px 24px;
  animation: rise-in 0.4s both;
}

.not-found h1 {
  margin: 18px 0 12px;
  font-family: var(--serif);
  font-size: 34px;
  font-weight: 500;
  color: var(--ink);
}

.not-found p {
  margin: 0 0 24px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--muted);
}

.home-button {
  display: inline-flex;
  align-items: center;
  gap: 16px;
  border: 0;
  border-radius: 5px;
  background: var(--green-solid);
  color: #fff;
  padding: 11px 16px;
  font-size: 12px;
  cursor: pointer;
}

.home-button:hover {
  background: var(--green-hover);
}
</style>
