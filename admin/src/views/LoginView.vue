<template>
  <main class="access-screen">
    <AccessPanel section="商家经营后台">
      <h2 class="pb-4">登录商家后台</h2>
      <!-- 登录表单 -->
      <form @submit.prevent="handleLogin" class="space-y-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1.5" for="username">登录账号</label>
          <div class="relative">
            <input
              id="username"
              ref="usernameInput"
              v-model="username"
              type="text"
              required
              autofocus
              autocomplete="username"
              placeholder="请输入门店账号" autocapitalize="none" :spellcheck="false"
              class="access-input w-full h-11 px-3.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold transition"
            />
          </div>
        </div>

        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1.5" for="password">登录密码</label>
          <div class="relative">
            <input
              id="password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              autocomplete="current-password"
              placeholder="请输入登录密码"
              class="access-input w-full h-11 px-3.5 pr-11 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold transition"
            />
            <button
              type="button"
              @click="showPassword = !showPassword"
              :aria-pressed="showPassword"
              :aria-label="showPassword ? '隐藏密码' : '显示密码'"
              class="absolute right-1.5 top-1.5 h-8 w-8 flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            >
              <component :is="showPassword ? EyeOff : Eye" :size="17" aria-hidden="true" />
            </button>
          </div>
        </div>

        <!-- 错误提示 -->
        <div v-if="errorMessage" role="alert" class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
          <TriangleAlert :size="15" class="shrink-0" aria-hidden="true" />
          <span>{{ errorMessage }}</span>
        </div>

        <!-- 登录提交按钮 -->
        <button
          type="submit"
          :disabled="isSubmitting || retryIn > 0"
          class="access-submit w-full h-12 mt-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl font-black text-base shadow-lg shadow-emerald-700/25 transition btn-press flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <LoaderCircle v-if="isSubmitting" :size="18" class="animate-spin" aria-hidden="true" />
          <span>{{ isSubmitting ? '正在登录…' : retryIn > 0 ? `请 ${retryIn} 秒后再试` : '安全登录后台' }}</span>
        </button>
      </form>

      <p class="access-links">需要为会员办理充值或扣款？<a href="/">进入门店收银</a></p>
    </AccessPanel>
  </main>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Eye, EyeOff, LoaderCircle, TriangleAlert } from 'lucide-vue-next';
import AccessPanel from '../../../src/components/AccessPanel.vue';
import { adminApi } from '../api/session.js';
import { describeAuthError } from '../utils/auth-errors.js';

const emit = defineEmits(['login-success']);

const username = ref('');
const password = ref('');
const showPassword = ref(false);
const isSubmitting = ref(false);
const errorMessage = ref('');
const usernameInput = ref(null);
const retryIn = ref(0);
let countdown = null;

function startCountdown(seconds) {
  clearInterval(countdown); retryIn.value = seconds;
  countdown = setInterval(() => { retryIn.value = Math.max(0, retryIn.value - 1); if (!retryIn.value) { clearInterval(countdown); errorMessage.value = ''; } }, 1000);
}
onMounted(() => usernameInput.value?.focus());
onBeforeUnmount(() => clearInterval(countdown));

async function handleLogin() {
  if (!username.value.trim() || !password.value || retryIn.value > 0) return;
  errorMessage.value = '';
  isSubmitting.value = true;

  try {
    const data = await adminApi.login(username.value.trim(), password.value);
    emit('login-success', data);
  } catch (err) {
    const described = describeAuthError(err, '登录失败，请检查账号密码或网络连接');
    errorMessage.value = described.message;
    if (described.retryAfter) startCountdown(described.retryAfter);
  } finally {
    isSubmitting.value = false;
  }
}
</script>
