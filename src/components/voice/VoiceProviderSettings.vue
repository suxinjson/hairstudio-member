<template>
  <div class="space-y-4">
    <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:p-5" aria-labelledby="voice-provider-title">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 id="voice-provider-title" class="text-base font-black text-slate-900">1. 选择语音合成服务</h3>
        <span class="text-xs font-medium text-slate-500">国内服务器推荐选择讯飞</span>
      </div>
      <div role="radiogroup" aria-labelledby="voice-provider-title" class="voice-provider-grid mt-3 grid gap-3" @keydown="moveSelection">
        <button v-for="item in providers" :key="item.value" type="button" role="radio" :aria-checked="form.provider === item.value"
          :aria-describedby="'voice-provider-desc-' + item.value" :disabled="!isOwner" :tabindex="form.provider === item.value ? 0 : -1"
          class="rounded-xl border-2 p-4 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          :class="form.provider === item.value ? 'border-emerald-600 bg-emerald-50/50 shadow-sm' : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white'"
          @click="$emit('select-provider', item.value)">
          <span class="flex items-start justify-between gap-2">
            <span class="min-w-0">
              <span class="block text-sm font-black text-slate-900">{{ item.name }}</span>
              <span v-if="item.domain" class="block break-all text-xs text-slate-500">{{ item.domain }}</span>
            </span>
            <span v-if="form.provider === item.value" class="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-black text-white">当前选择</span>
          </span>
          <span :id="'voice-provider-desc-' + item.value" class="mt-2 block text-xs leading-relaxed text-slate-600">{{ item.description }}</span>
        </button>
      </div>
    </section>

    <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:p-5" aria-labelledby="voice-api-title">
      <h3 id="voice-api-title" class="text-base font-black text-slate-900">2. {{ providerName }} 接口参数</h3>
      <div class="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div class="space-y-1.5 lg:col-span-2">
          <div class="flex items-center justify-between gap-2">
            <label for="voice-api-url" class="text-sm font-bold text-slate-700">API 接口地址 (URL)</label>
            <button v-if="isOwner" type="button" :class="linkButton" @click="$emit('reset-url')">恢复默认地址</button>
          </div>
          <input id="voice-api-url" v-model="form.apiUrl" :disabled="!isOwner" type="text" :placeholder="defaultUrl" :class="[field, 'font-mono']" />
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <label for="voice-api-key" class="text-sm font-bold text-slate-700">
              {{ form.provider === 'xfyun' ? 'APIPassword（鉴权信息）' : 'API Key 凭据' }}
              <span v-if="hasKey" class="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-bold text-emerald-700">云端已配置</span>
            </label>
            <button type="button" :class="linkButton" :aria-pressed="showKey" @click="showKey = !showKey">{{ showKey ? '隐藏' : '显示' }}</button>
          </div>
          <input id="voice-api-key" v-model="form.apiKey" aria-label="语音服务密钥" autocomplete="new-password" :disabled="!isOwner" :type="showKey ? 'text' : 'password'"
            :placeholder="hasKey ? '云端已配置 (留空表示不修改)' : (form.provider === 'xfyun' ? '填写鉴权信息中的 ak-… 密钥' : '请输入当前服务商的 API Key')" :class="[field, 'font-mono']" />
          <p class="text-xs text-slate-500">
            {{ form.provider === 'xfyun' ? '使用控制台“鉴权信息”中的 APIPassword；留空可使用服务器配置。' : (form.provider === 'fish_audio' ? '通过 Authorization: Bearer 鉴权' : '通过 X-Api-Key 请求头鉴权') }}
          </p>
        </div>

        <div v-if="form.provider !== 'xfyun'" class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <label for="voice-api-model" class="text-sm font-bold text-slate-700">模型标识 (Model)</label>
            <button v-if="isOwner" type="button" :class="linkButton" @click="$emit('reset-model')">恢复默认</button>
          </div>
          <input id="voice-api-model" v-model="form.model" :disabled="!isOwner" type="text" :placeholder="defaultModel" :class="[field, 'font-mono']" />
          <p class="text-xs text-slate-500">{{ form.provider === 'fish_audio' ? '在 HTTP 请求头 model 中传递' : '在 JSON 请求体 model 中传递' }}</p>
        </div>
        <div v-else class="space-y-1.5">
          <label for="voice-api-appid" class="text-sm font-bold text-slate-700">讯飞 APPID</label>
          <input id="voice-api-appid" v-model="form.appId" :disabled="!isOwner" type="text" placeholder="控制台的 APPID" :class="[field, 'font-mono']" />
          <p class="text-xs text-slate-500">使用已开通在线语音合成的应用。</p>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref } from 'vue';
defineProps({ form: { type: Object, required: true }, isOwner: Boolean, providerName: String, hasKey: Boolean,
  defaultUrl: { type: String, default: '' }, defaultModel: { type: String, default: '' } });
const emit = defineEmits(['select-provider', 'reset-url', 'reset-model']);
const showKey = ref(false);
// 单选组的方向键：上/左 = 上一项，下/右 = 下一项，并把焦点移到新选中的卡片。
function moveSelection(event) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!step) return;
  const radios = [...event.currentTarget.querySelectorAll('[role="radio"]:not(:disabled)')];
  if (!radios.length) return;
  event.preventDefault();
  const current = radios.findIndex(el => el.getAttribute('aria-checked') === 'true');
  const next = radios[(Math.max(current, 0) + step + radios.length) % radios.length];
  emit('select-provider', providers[[...event.currentTarget.querySelectorAll('[role="radio"]')].indexOf(next)].value);
  next.focus();
}
const field = 'block w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus-visible:outline-2 focus-visible:outline-emerald-600/40 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';
const linkButton = 'min-h-11 rounded-lg px-3 text-xs font-semibold text-slate-600 underline hover:bg-slate-100 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600';
const providers = [
  { value: 'xfyun', name: '讯飞在线语音', domain: '', description: '中文收银播报，支持小燕等基础发音人；免费服务量以讯飞控制台为准。' },
  { value: 'fish_audio', name: 'Fish Audio', domain: 'api.fish.audio / v1 / tts', description: '极速流式返回 MP3 二进制音频，低延迟，人声自然流畅，支持丰富音色克隆模型。' },
  { value: 'heygen', name: 'HeyGen', domain: 'api.heygen.com / v3 / audio', description: '国际知名 AI 语音引擎，通过 X-Api-Key 鉴权，支持情感表达与高品质 WAV 音频生成。' }
];
</script>

<style scoped>
.voice-provider-grid { grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
</style>
