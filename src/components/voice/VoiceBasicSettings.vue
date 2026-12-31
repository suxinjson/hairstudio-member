<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:p-5" aria-labelledby="voice-basic-title">
    <h3 id="voice-basic-title" class="flex items-center gap-2 text-base font-black text-slate-900"><SlidersHorizontal :size="18" aria-hidden="true" />播报音色与内容</h3>

    <div class="mt-4 space-y-4">
      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <label for="voice-voice-id" class="text-sm font-bold text-slate-700">播报音色</label>
          <button v-if="isOwner" type="button" class="min-h-11 rounded-lg px-3 text-xs font-semibold text-slate-600 underline hover:bg-slate-100 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600" @click="$emit('reset-voice')">恢复默认</button>
        </div>
        <select v-if="form.provider === 'xfyun'" id="voice-voice-id" v-model="form.voiceId" :disabled="!isOwner" :class="field">
          <option value="x4_xiaoyan">讯飞小燕 · 普通话</option>
          <option value="x4_yezi">讯飞小露 · 普通话</option>
          <option value="aisjiuxu">讯飞许久 · 普通话</option>
          <option value="aisjinger">讯飞小婧 · 普通话</option>
          <option value="aisbabyxu">讯飞许小宝 · 普通话</option>
        </select>
        <input v-else id="voice-voice-id" v-model="form.voiceId" aria-label="播报音色" :disabled="!isOwner" type="text"
          :placeholder="form.provider === 'fish_audio' ? '可选，留空使用模型生成的音色' : defaultVoiceId" :class="[field, 'font-mono']" />
        <p class="text-xs text-slate-500">
          {{ form.provider === 'fish_audio' ? '音色 ID 可留空；填写时请使用当前账号可访问的 Fish Audio 音色。保存后用于交易播报。' : '可直接试听当前音色，保存后用于交易播报。' }}
        </p>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <label for="voice-volume" class="text-sm font-bold text-slate-700">播报音量</label>
          <span class="text-sm font-black text-slate-800 tabular-nums" aria-hidden="true">{{ percent }}%</span>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" :disabled="!isOwner || form.volume <= 0.1" aria-label="降低音量" class="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-40" @click="step(-0.05)"><Minus :size="18" aria-hidden="true" /></button>
          <input id="voice-volume" v-model.number="form.volume" aria-label="播报音量" :aria-valuetext="'音量 ' + percent + '%'" :disabled="!isOwner"
            type="range" min="0.1" max="1.0" step="0.05" class="h-11 w-full min-w-0 flex-1 cursor-pointer accent-emerald-600 disabled:cursor-not-allowed" />
          <button type="button" :disabled="!isOwner || form.volume >= 1" aria-label="提高音量" class="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-40" @click="step(0.05)"><Plus :size="18" aria-hidden="true" /></button>
        </div>
      </div>

      <div class="border-t border-slate-100 pt-4">
        <h4 class="text-sm font-black text-slate-800">播报场景</h4>
        <p class="mt-1 text-xs text-slate-500">关闭场景开关即可暂停对应播报。</p>
        <div class="mt-3 space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
          <div v-for="scene in scenes" :key="scene.key" class="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <label class="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold text-slate-900">
              <input v-model="form.events[scene.key]" type="checkbox" :disabled="!isOwner" :aria-label="scene.toggleAria" class="h-5 w-5 accent-emerald-600">{{ scene.toggleLabel }}
            </label>
            <details class="voice-template">
              <summary>{{ scene.summary }}</summary>
              <p class="text-xs text-slate-500">{{ scene.hint }}</p>
              <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
                <label :for="'voice-template-' + scene.key" class="text-xs font-bold text-slate-700">{{ scene.fieldLabel }}</label>
                <div class="flex flex-wrap gap-1.5">
                  <button v-for="v in scene.vars" :key="v" type="button" :disabled="!isOwner" class="min-h-9 rounded-md bg-white px-2.5 font-mono text-xs text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-50" @click="insertVar(scene.key, v)">+{{ v }}</button>
                </div>
              </div>
              <input :id="'voice-template-' + scene.key" v-model="form.templates[scene.key]" :aria-label="scene.textAria" maxlength="200" :disabled="!isOwner" type="text" :class="[field, 'mt-2 font-semibold']" />
            </details>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { Minus, Plus, SlidersHorizontal } from 'lucide-vue-next';
const props = defineProps({ form: { type: Object, required: true }, isOwner: Boolean, defaultVoiceId: { type: String, default: '' } });
defineEmits(['reset-voice']);
const field = 'block w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus-visible:outline-2 focus-visible:outline-emerald-600/40 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';
const scenes = [
  { key: 'consume', toggleLabel: '消费成功后播报', toggleAria: '消费播报开关', summary: '修改消费播报内容', fieldLabel: '会员消费扣款播报文案', textAria: '消费播报语句',
    hint: '变量：{name} 姓名、{amount} 金额、{balance} 余额。', vars: ['{name}', '{amount}', '{balance}'] },
  { key: 'recharge', toggleLabel: '充值成功后播报', toggleAria: '充值播报开关', summary: '修改充值播报内容', fieldLabel: '会员充值到账播报文案', textAria: '充值播报语句',
    hint: '变量：{name} 姓名、{amount} 实付、{gift} 赠送、{totalCredit} 合计入账、{balance} 余额。', vars: ['{name}', '{amount}', '{balance}', '{gift}', '{totalCredit}'] }
];
const percent = computed(() => Math.round(Number(props.form.volume) * 100));
function step(delta) {
  props.form.volume = Math.min(1, Math.max(0.1, Math.round((Number(props.form.volume) + delta) * 100) / 100));
}
function insertVar(type, variable) {
  if (!props.isOwner) return;
  props.form.templates[type] = (props.form.templates[type] || '') + variable;
}
</script>

<style scoped>
.voice-template { margin-top: 4px; }
.voice-template > summary { min-height: 44px; padding-block: 8px; font-size: 14px; font-weight: 600; color: #167c68; cursor: pointer; }
@media (hover: hover) and (pointer: fine) {
  .voice-template > summary:hover { color: #0f5f4f; }
}
</style>
