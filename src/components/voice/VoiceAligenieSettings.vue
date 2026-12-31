<template>
  <section class="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:p-5" aria-labelledby="voice-ali-title">
    <h3 id="voice-ali-title" class="text-base font-black text-slate-900">天猫精灵语音记账</h3>
    <p class="text-sm text-slate-600">通过已校验平台身份的签名网关接入。启用前请配置记账账号、设备和新的随机签名密钥。</p>
    <div v-if="tip" class="flex items-start gap-2 rounded-xl border p-3 text-sm font-bold" :class="tipType === 'error' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'" :role="tipType === 'error' ? 'alert' : 'status'">
      <span class="min-w-0 flex-1 break-words">{{ tip }}</span>
      <button type="button" aria-label="关闭提示" class="-my-1 -mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-emerald-700" @click="$emit('dismiss-tip')"><X :size="18" aria-hidden="true" /></button>
    </div>
    <p v-if="webhookUrl" class="break-all text-sm">服务接口：<code>{{ webhookUrl }}</code><button type="button" :class="[linkButton, 'ml-2']" @click="$emit('copy', webhookUrl, '接口地址')">复制接口地址</button></p>
    <label class="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold"><input v-model="ali.enabled" type="checkbox" aria-label="天猫精灵开关" class="h-5 w-5 accent-emerald-600">启用语音查询与记账</label>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div class="space-y-1.5">
        <label for="voice-ali-actor" class="text-sm font-bold text-slate-700">记账账号</label>
        <select id="voice-ali-actor" v-model="ali.actorId" aria-label="天猫精灵记账账号" :class="field">
          <option value="">请选择在用店主或收银员</option>
          <option v-for="user in voiceActors" :key="user.id" :value="user.id">{{ user.displayName }}（{{ user.role === 'owner' ? '店主' : '收银员' }}）</option>
        </select>
      </div>
      <div class="space-y-1.5">
        <label for="voice-ali-token" class="text-sm font-bold text-slate-700">签名密钥</label>
        <input id="voice-ali-token" v-model="ali.token" type="password" aria-label="天猫精灵签名密钥" autocomplete="new-password" maxlength="100" :placeholder="hasToken ? '已配置；留空保留' : '32–100 位随机字符'" :class="field" />
        <button type="button" :class="linkButton" @click="$emit('generate-secret')">生成新签名密钥</button>
      </div>
    </div>
    <template v-if="generatedSecret">
      <p class="break-all text-sm">请复制到签名网关后保存（只在生成时显示一次）：<code>{{ generatedSecret }}</code></p>
      <button type="button" :class="linkButton" @click="$emit('copy', generatedSecret, '签名密钥')">复制签名密钥</button>
    </template>

    <div class="space-y-1.5">
      <label for="voice-ali-devices" class="text-sm font-bold text-slate-700">允许的设备标识（每行一个）</label>
      <textarea id="voice-ali-devices" :value="devices" aria-label="天猫精灵设备白名单" rows="3" :class="[field, 'py-2']" @input="$emit('update:devices', $event.target.value)" />
    </div>

    <div class="space-y-3 rounded-xl border border-slate-200 p-4">
      <div class="flex items-center justify-between gap-3">
        <h4 class="text-sm font-bold text-slate-900">待绑定音箱</h4>
        <button type="button" :disabled="loadingDevices || saving" :class="[linkButton, 'disabled:text-slate-400']" @click="$emit('load-devices')">{{ loadingDevices ? '正在刷新…' : '刷新待绑定音箱' }}</button>
      </div>
      <p class="text-xs text-slate-500">先在开放平台开启真机测试，再用音箱调用当前技能，然后点击刷新。选择音箱并保存配置后完成绑定。不能放行所有设备。</p>
      <p v-if="devicesChecked && !candidateDevices.length" class="text-xs text-slate-500">暂未发现待绑定音箱。请确认真机测试已开启、接口密钥配置一致，再用音箱调用技能。网页在线测试没有真实设备标识。</p>
      <div v-for="device in candidateDevices" :key="device.deviceOpenId" class="space-y-2 rounded-lg bg-slate-50 p-3">
        <p class="text-xs text-slate-500">最近调用：{{ new Date(device.lastSeenAt).toLocaleString() }}</p>
        <p class="break-all font-mono text-xs text-slate-700">{{ device.deviceOpenId }}</p>
        <div class="flex flex-wrap gap-2 text-sm">
          <button type="button" :class="linkButton" @click="$emit('copy', device.deviceOpenId, '设备标识')">复制设备标识</button>
          <button type="button" :disabled="stagedDeviceIds.includes(device.deviceOpenId)" :class="[linkButton, 'disabled:text-slate-400']" @click="$emit('add-device', device.deviceOpenId)">{{ stagedDeviceIds.includes(device.deviceOpenId) ? '已加入，保存后生效' : '加入允许设备' }}</button>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <div class="space-y-1.5">
        <label for="voice-ali-vfile" class="text-sm font-bold text-slate-700">平台域名校验文件名</label>
        <input id="voice-ali-vfile" v-model="ali.verificationFile" type="text" maxlength="100" placeholder="平台提供的校验文件名.txt" :class="field" />
      </div>
      <div class="space-y-1.5">
        <label for="voice-ali-vcontent" class="text-sm font-bold text-slate-700">平台域名校验文件内容</label>
        <input id="voice-ali-vcontent" v-model="ali.verificationContent" type="text" maxlength="200" placeholder="平台提供的校验文本内容" :class="field" />
      </div>
    </div>
    <p class="text-xs text-slate-500">保存后还需在天猫精灵开放平台配置技能、意图和接口。平台网页试听缺少真实设备身份时只验证对话，实际记账请使用白名单内的音箱。</p>
  </section>
</template>

<script setup>
import { X } from 'lucide-vue-next';
defineProps({ ali: { type: Object, required: true }, devices: { type: String, default: '' }, hasToken: Boolean, generatedSecret: { type: String, default: '' },
  voiceActors: { type: Array, default: () => [] }, candidateDevices: { type: Array, default: () => [] }, stagedDeviceIds: { type: Array, default: () => [] },
  loadingDevices: Boolean, devicesChecked: Boolean, saving: Boolean, webhookUrl: { type: String, default: '' },
  tip: { type: String, default: '' }, tipType: { type: String, default: 'success' } });
defineEmits(['update:devices', 'load-devices', 'add-device', 'generate-secret', 'copy', 'dismiss-tip']);
const field = 'block w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus-visible:outline-2 focus-visible:outline-emerald-600/40 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';
const linkButton = 'min-h-11 rounded-lg px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600';
</script>
