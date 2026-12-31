<template>
  <div class="voice-settings space-y-4">
    <section v-if="!online" class="book-panel book-stack" role="status"><h3>联网后可设置语音播报</h3><p>当前手机处于离线状态，语音设置和试听需要连接门店服务器。已编辑的内容会在本次登录期间保留。</p><button type="button" @click="$emit('reconnect')">重新连接</button></section>
    <div v-show="online" class="space-y-4">
      <header class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 class="flex items-center gap-2 text-lg font-black text-slate-900"><Volume2 :size="22" aria-hidden="true" />语音播报</h2>
        <div class="flex items-center gap-2">
          <button type="button" :disabled="!isOwner || !loaded || isLoading || isSaving" role="switch" :aria-checked="form.enabled" aria-label="播报总开关"
            class="voice-switch focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50" @click="toggleEnabled">
            <span class="voice-switch-track"><span /></span>
          </button>
          <span class="text-sm font-black" :class="form.enabled ? 'text-emerald-700' : 'text-slate-500'">{{ form.enabled ? '已开启' : '已停用' }}</span>
          <span v-if="enabledDirty" class="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-800">未保存</span>
        </div>
        <p v-if="enabledDirty" class="w-full text-sm font-bold text-amber-800" role="status">
          总开关还没有保存：已保存的状态是“{{ savedEnabled ? '已开启' : '已停用' }}”，点击页面底部的“保存播报配置”后才会生效。
        </p>
      </header>

      <div v-if="!isOwner" class="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900">
        <Lock :size="18" class="shrink-0" aria-hidden="true" />您当前以收银员/店员身份登录，仅支持查看与播放已启用的播报。修改语音播报配置需店主权限。
      </div>

      <p v-if="isLoading" role="status" class="p-2 text-sm text-slate-600">正在加载门店语音配置…</p>
      <div v-if="!loaded && !isLoading" class="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <p v-if="loadError" class="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800" role="alert"><AlertTriangle :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />{{ loadError }}</p>
        <button type="button" class="min-h-11 rounded-xl border border-slate-300 px-4 font-bold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700" @click="loadConfig">重新加载语音配置</button>
      </div>

      <form v-if="loaded" class="space-y-4" @submit.prevent="handleSave">
        <fieldset :disabled="isSaving || isLoading" :aria-busy="isLoading" class="contents">
          <legend class="sr-only">语音播报设置</legend>
          <div class="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
            <VoiceBasicSettings :form="form" :is-owner="isOwner" :default-voice-id="defaultVoiceId" @reset-voice="resetDefaultVoiceId" />
            <div class="lg:sticky lg:top-4">
              <VoicePreviewPanel v-model="testText" :status="testStatus" :retry="Boolean(previewRetry)" :message="testMessage" :type="testMessageType" :dirty="dirty"
                @play="handleTestPlay" @stop="handleStopPlay" @dismiss="testMessage = ''" />
            </div>
          </div>
          <details v-if="isOwner" class="voice-advanced"><summary>高级配置 · 智能音箱对接</summary>
            <VoiceAligenieSettings :ali="ali" v-model:devices="aliDevices" :has-token="aliHasToken" :generated-secret="generatedSecret" :voice-actors="voiceActors"
              :candidate-devices="candidateDevices" :staged-device-ids="stagedDeviceIds" :loading-devices="isLoadingDevices" :devices-checked="devicesChecked" :saving="isSaving"
              :webhook-url="webhookUrl" :tip="aliTip" :tip-type="aliTipType"
              @load-devices="loadAliGenieDevices" @add-device="addAliGenieDevice" @generate-secret="generateSigningSecret" @copy="copyValue" @dismiss-tip="aliTip = ''" />
          </details>
          <details v-if="isOwner" class="voice-advanced"><summary>高级配置 · 服务商与接口参数</summary>
            <VoiceProviderSettings :form="form" :is-owner="isOwner" :provider-name="providerName" :has-key="hasCurrentProviderKey" :default-url="defaultUrl" :default-model="defaultModel"
              @select-provider="selectProvider" @reset-url="resetDefaultUrl" @reset-model="resetDefaultModel" />
          </details>
        </fieldset>
        <SettingsSaveBar v-if="isOwner" submit :dirty="dirty" :saving="isSaving" :disabled="isSaving || isLoading" :message="saveMessage" :type="saveMessageType"
          clean-text="当前显示已保存配置" save-text="保存播报配置" saving-text="保存中..." @dismiss="saveMessage = ''">
          <template #secondary>
            <button v-if="dirty || configChanged" type="button" :disabled="isSaving || isLoading"
              class="min-h-11 rounded-xl bg-slate-100 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:opacity-50" @click="requestReload">
              {{ configChanged ? '重新加载配置' : '放弃修改' }}
            </button>
          </template>
        </SettingsSaveBar>
      </form>
    </div>
    <ConfirmModal :modal="confirmation.modal.value" @accept="confirmation.accept" @cancel="confirmation.cancel" />
  </div>
</template>

<script setup>
import { AlertTriangle, Lock, Volume2 } from 'lucide-vue-next';
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue';
import ConfirmModal from './ConfirmModal.vue';
import SettingsSaveBar from './SettingsSaveBar.vue';
import VoiceBasicSettings from './voice/VoiceBasicSettings.vue';
import VoicePreviewPanel from './voice/VoicePreviewPanel.vue';
import VoiceProviderSettings from './voice/VoiceProviderSettings.vue';
import VoiceAligenieSettings from './voice/VoiceAligenieSettings.vue';
import { useSettingsConfirm } from '../settings-confirm.js';
const props = defineProps({
  active: { type: Boolean, default: true },
  online: { type: Boolean, default: true },
  api: { type: Object, required: true },
  player: { type: Object, required: true },
  user: { type: Object, default: null },
  canReadUsers: { type: Boolean, default: true },
  serverUrl: { type: String, default: () => globalThis.location?.origin || '' },
  copyText: { type: Function, default: text => {
    if (!globalThis.navigator?.clipboard?.writeText) return Promise.reject(new Error('当前环境不支持一键复制，请长按文字手动复制'));
    return navigator.clipboard.writeText(text);
  } }
});
const emit = defineEmits(['saved', 'reconnect', 'dirty-change']);
const confirmation = useSettingsConfirm();

const DEFAULTS = {
  xfyun: { apiUrl: 'wss://tts-api.xfyun.cn/v2/tts', model: '', voiceId: 'x4_xiaoyan', appId: '' },
  fish_audio: {
    apiUrl: 'https://api.fish.audio/v1/tts',
    model: 's2.1-pro-free',
    voiceId: '74c6aba5cbf94a15bbdc547ffce5cb38'
  },
  heygen: {
    apiUrl: 'https://api.heygen.com/v3/models/audio/tts',
    model: 'heygen-voice-1-turbo-free',
    voiceId: '83548de556df48ba8c09c42a57c51d85'
  }
};
const PROVIDER_FIELDS = ['apiUrl', 'apiKey', 'appId', 'model', 'voiceId'];

const isOwner = computed(() => props.user?.role === 'owner');
const webhookUrl = computed(() => props.serverUrl ? props.serverUrl + '/api/v1/voice/aligenie' : '');
const savedForm = ref('');
const savedEnabled = ref(false);
const draftSignature = () => JSON.stringify({ form, ali, devices: aliDevices.value });
const loaded = ref(false), isLoading = ref(false), configVersion = ref(null), configChanged = ref(false);
const dirty = computed(() => loaded.value && savedForm.value !== draftSignature());
const enabledDirty = computed(() => loaded.value && form.enabled !== savedEnabled.value);
let alive = true, loadSequence = 0, previewSequence = 0;
// 切换服务商时按服务商缓存草稿，切回来可恢复，避免误点丢掉刚粘贴的密钥。
let providerDrafts = {};

const form = reactive({
  enabled: false,
  provider: 'fish_audio',
  apiUrl: '',
  apiKey: '',
  appId: '',
  model: '',
  voiceId: '',
  volume: 1.0,
  events: { consume: true, recharge: true },
  templates: {
    consume: '{name} 消费 {amount} 元，卡内余额 {balance} 元',
    recharge: '{name} 充值 {amount} 元，卡内余额 {balance} 元'
  }
});

const ali = reactive({ enabled: false, actorId: '', token: '', verificationFile: '', verificationContent: '' });
const aliDevices = ref('');
const aliHasToken = ref(false);
const generatedSecret = ref('');
const voiceActors = ref([]);
const candidateDevices = ref([]), isLoadingDevices = ref(false), devicesChecked = ref(false);
const aliTip = ref(''), aliTipType = ref('success');
let deviceLoadSequence = 0;
const stagedDeviceIds = computed(() => aliDevices.value.split(/[,\n]/).map(value => value.trim()).filter(Boolean));
function showAliTip(text, type = 'success') { if (alive) { aliTip.value = text; aliTipType.value = type; } }
async function loadAliGenieDevices() {
  if (!isOwner.value || !loaded.value || isLoadingDevices.value || isSaving.value) return;
  const sequence = ++deviceLoadSequence;
  isLoadingDevices.value = true;
  try {
    const devices = await props.api.getAliGenieDevices();
    if (!alive || sequence !== deviceLoadSequence) return;
    candidateDevices.value = devices;
    devicesChecked.value = true;
    aliTip.value = '';
  } catch (error) {
    if (alive && sequence === deviceLoadSequence) showAliTip('读取待绑定音箱失败: ' + error.message, 'error');
  } finally { if (alive && sequence === deviceLoadSequence) isLoadingDevices.value = false; }
}
function addAliGenieDevice(deviceOpenId) {
  if (!isOwner.value || !loaded.value || isSaving.value) return;
  const ids = stagedDeviceIds.value.filter(value => value !== '*');
  if (!ids.includes(deviceOpenId)) ids.push(deviceOpenId);
  if (ids.length > 50) { showAliTip('最多允许 50 台设备', 'error'); return; }
  aliDevices.value = ids.join('\n');
  showAliTip('音箱已加入允许设备，请点击保存播报配置完成绑定');
}
async function generateSigningSecret() {
  if (!isOwner.value || !loaded.value || isSaving.value) return;
  if (aliHasToken.value || ali.token || generatedSecret.value) {
    const ok = await confirmation.ask({ title: '更换签名密钥？', confirmText: '生成新密钥', cancelText: '先不换',
      message: '保存后，天猫精灵网关里现有的签名密钥会立即失效，需要把新密钥复制到网关才能继续使用。旧密钥无法找回。' });
    if (!ok || !alive) return;
  }
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  generatedSecret.value = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  ali.token = generatedSecret.value;
}

async function copyValue(value, label) {
  try { await props.copyText(value); showAliTip(label + '已复制'); }
  catch (error) { showAliTip(error.message || '复制失败，请重试', 'error'); }
}

const hasSavedKey = ref(false);
const savedKeyProvider = ref('');
const serverXfyunConfigured = ref(false);
const serverXfyunAppId = ref('');
const hasCurrentProviderKey = computed(() => (hasSavedKey.value && savedKeyProvider.value === form.provider) || (form.provider === 'xfyun' && serverXfyunConfigured.value));
const providerName = computed(() => ({ fish_audio: 'Fish Audio', heygen: 'HeyGen', xfyun: '讯飞' }[form.provider]));
const testText = ref('欢迎光临，张三消费 50 元，卡内余额 200 元');
const testStatus = ref('idle');
const previewRetry = ref(null);
const testMessage = ref('');
const testMessageType = ref('success');

function showTestTip(text, type = 'success') {
  testMessage.value = text;
  testMessageType.value = type;
}
const isSaving = ref(false);
// 保存结果贴着保存按钮显示，失败与成功都保留到用户关闭或开始下一次编辑/保存。
const saveMessage = ref('');
const saveMessageType = ref('success');
const loadError = ref('');
function setResult(text, type = 'success') {
  if (!alive) return;
  saveMessage.value = text;
  saveMessageType.value = type;
}

const defaultUrl = computed(() => DEFAULTS[form.provider]?.apiUrl || '');
const defaultModel = computed(() => DEFAULTS[form.provider]?.model || '');
const defaultVoiceId = computed(() => DEFAULTS[form.provider]?.voiceId || '');

function selectProvider(provider) {
  if (!isOwner.value || provider === form.provider) return;
  providerDrafts[form.provider] = Object.fromEntries(PROVIDER_FIELDS.map(key => [key, form[key]]));
  form.provider = provider;
  Object.assign(form, providerDrafts[provider] || { ...DEFAULTS[provider], apiKey: '', appId: provider === 'xfyun' ? serverXfyunAppId.value : '' });
}

function toggleEnabled() {
  if (!props.online || !isOwner.value || !loaded.value || isLoading.value || isSaving.value) return;
  form.enabled = !form.enabled;
}

function resetDefaultUrl() {
  form.apiUrl = DEFAULTS[form.provider]?.apiUrl || '';
}

function resetDefaultModel() {
  form.model = DEFAULTS[form.provider]?.model || '';
}

function resetDefaultVoiceId() {
  form.voiceId = DEFAULTS[form.provider]?.voiceId || '';
}

async function requestReload() {
  if (isSaving.value || isLoading.value) return;
  if (dirty.value) {
    const ok = await confirmation.ask({ title: '放弃未保存的修改？', confirmText: '放弃修改并重新加载', cancelText: '继续编辑',
      message: configChanged.value ? '配置已被其他页面修改。重新加载会用最新配置覆盖你当前的修改，这些修改无法找回。'
        : '重新加载会丢弃你在本页做的所有未保存修改，包括已输入的密钥，无法找回。' });
    if (!ok || !alive) return;
  }
  await loadConfig();
}

async function loadConfig() {
  if (isSaving.value || !props.online) return;
  deviceLoadSequence++; candidateDevices.value = []; devicesChecked.value = false; isLoadingDevices.value = false;
  const sequence = ++loadSequence;
  // 已加载过时保留表单（只禁用并显示加载中），避免页面整块消失造成跳动。
  isLoading.value = true; configChanged.value = false; loadError.value = '';
  try {
    const [data, users] = await Promise.all([props.api.getVoiceConfig(), isOwner.value && props.canReadUsers ? props.api.getUsers() : []]);
    if (!alive || sequence !== loadSequence) return;
    if (!Object.hasOwn(DEFAULTS, data.provider || 'fish_audio')) throw new Error('语音服务商配置无效');
    if (!Number.isSafeInteger(data.version) || data.version < 0) throw new Error('语音配置版本无效，请更新服务器后重试');
    configVersion.value = data.version;
    testText.value = `欢迎光临${data.storeName || '我的门店'}，张三消费 50 元，卡内余额 200 元`;
    form.enabled = Boolean(data.enabled);
    form.provider = data.provider || 'fish_audio';
    form.apiUrl = data.apiUrl || '';
    form.apiKey = '';
    form.appId = data.appId || '';
    serverXfyunAppId.value = data.appId || '';
    serverXfyunConfigured.value = Boolean(data.serverXfyunConfigured);
    form.model = data.model || DEFAULTS[form.provider].model;
    form.voiceId = data.voiceId ?? DEFAULTS[form.provider].voiceId;
    form.volume = typeof data.volume === 'number' ? data.volume : 1.0;
    form.events.consume = data.events?.consume !== false;
    form.events.recharge = data.events?.recharge !== false;
    form.templates.consume = data.templates?.consume ?? '{name} 消费 {amount} 元，卡内余额 {balance} 元';
    form.templates.recharge = data.templates?.recharge ?? '{name} 充值 {amount} 元，卡内余额 {balance} 元';
    hasSavedKey.value = Boolean(data.hasApiKey);
    savedKeyProvider.value = form.provider;
    ali.enabled = Boolean(data.aligenie?.enabled); ali.actorId = data.aligenie?.actorId || '';
    ali.token = ''; generatedSecret.value = ''; aliHasToken.value = Boolean(data.aligenie?.hasToken);
    aliDevices.value = (data.aligenie?.allowedDevices || []).join('\n');
    ali.verificationFile = data.aligenie?.verificationFile || '';
    ali.verificationContent = data.aligenie?.verificationContent || '';
    voiceActors.value = users.filter(user => user.active && user.role !== 'viewer');
    providerDrafts = {};
    savedForm.value = draftSignature();
    savedEnabled.value = form.enabled;
    saveMessage.value = '';
    loaded.value = true;
  } catch (err) {
    if (alive && sequence === loadSequence) {
      const text = '加载语音配置失败: ' + err.message;
      if (loaded.value) setResult(text.replace('加载', '重新加载'), 'error'); else loadError.value = text;
    }
  } finally {
    if (alive && sequence === loadSequence) isLoading.value = false;
  }
}

async function handleTestPlay() {
  if (!props.active || !props.online || !loaded.value || isSaving.value || testStatus.value !== 'idle') return;
  const sequence = ++previewSequence;
  if (!testText.value.trim()) {
    showTestTip('请输入需要试听的测试文本', 'error');
    return;
  }

  if (isOwner.value && !form.apiKey.trim() && !hasCurrentProviderKey.value) {
    showTestTip(form.provider === 'xfyun' ? '请先配置讯飞 APIPassword 后再试听' : '请先输入当前服务商的 API Key 后再试听', 'error');
    return;
  }

  if (isOwner.value && form.provider === 'xfyun' && !form.appId.trim()) {
    showTestTip('请先填写讯飞 APPID 后再试听', 'error'); return;
  }

  if (!isOwner.value && !form.enabled) {
    showTestTip('当前语音播报功能未启用，仅店主可试听草稿配置', 'error');
    return;
  }

  testStatus.value = 'synthesizing';
  testMessage.value = '';

  const retry = previewRetry.value;
  previewRetry.value = null;
  if (!retry) props.player.preparePlayback?.();
  const onStatus = status => {
    if (alive && sequence === previewSequence) testStatus.value = status;
  };
  try {
    await (retry ? retry({ onStatus }) : props.player.queueSpeak(testText.value.trim(), {
      volume: form.volume,
      preview: true,
      testOptions: isOwner.value ? {
        provider: form.provider,
        apiUrl: form.apiUrl || defaultUrl.value,
        apiKey: form.apiKey,
        appId: form.appId,
        model: form.model || defaultModel.value,
        voiceId: form.voiceId.trim()
      } : null,
      onStatus
    }));
    if (alive && sequence === previewSequence) showTestTip('音频合成并播放成功！', 'success');
  } catch (err) {
    if (alive && sequence === previewSequence && err.code !== 'VOICE_CANCELLED') {
      if (err.code === 'VOICE_PLAYBACK_BLOCKED' && typeof err.retryPlayback === 'function') {
        previewRetry.value = err.retryPlayback;
        showTestTip('音频已合成，浏览器阻止了自动播放，请点击“播放已合成音频”。', 'error');
      } else showTestTip('试听失败: ' + err.message, 'error');
    }
  } finally {
    if (alive && sequence === previewSequence) testStatus.value = 'idle';
  }
}

// 只停止试听，不影响正在排队的交易播报（旧播放器没有 stopPreview 时退回 stop）。
function stopPlayer() { (props.player.stopPreview || props.player.stop).call(props.player); }

function handleStopPlay() {
  previewSequence++;
  previewRetry.value = null;
  stopPlayer();
  testStatus.value = 'idle';
  showTestTip('试听已停止', 'success');
}

async function handleSave() {
  if (!props.online || !isOwner.value || !loaded.value || isLoading.value || isSaving.value) return;
  stopPreview();
  isSaving.value = true;
  saveMessage.value = '';

  try {
    const payload = {
      enabled: form.enabled,
      provider: form.provider,
      apiUrl: form.apiUrl.trim(),
      apiKey: form.apiKey.trim(),
      appId: form.appId.trim(),
      model: form.model.trim(),
      voiceId: form.voiceId.trim(),
      volume: form.volume,
      events: { ...form.events },
      aligenie: { ...ali, allowedDevices: aliDevices.value.split(/[,\n]/).map(value => value.trim()).filter(Boolean) },
      templates: {
        consume: form.templates.consume.trim(),
        recharge: form.templates.recharge.trim()
      }
    };

    const result = await props.api.saveVoiceConfig(payload, configVersion.value);
    if (!alive) return;
    if (!Number.isSafeInteger(result?.version) || result.version <= configVersion.value) {
      loaded.value = false;
      throw new Error('请重新加载语音配置，核对本次提交结果');
    }
    configVersion.value = result.version;
    configChanged.value = false;
    hasSavedKey.value = Boolean(result.hasApiKey);
    serverXfyunConfigured.value = Boolean(result.serverXfyunConfigured);
    serverXfyunAppId.value = result.appId || form.appId;
    savedKeyProvider.value = result.provider || form.provider;
    form.apiKey = ''; ali.token = ''; generatedSecret.value = ''; aliHasToken.value = Boolean(result.aligenie?.hasToken);
    providerDrafts = {};
    savedForm.value = draftSignature();
    savedEnabled.value = form.enabled;
    props.player.invalidateConfig?.();
    emit('saved', result);
    setResult('语音播报配置已成功保存！', 'success');
  } catch (err) {
    if (alive) {
      configChanged.value = err.code === 'VOICE_CONFIG_CHANGED';
      const text = configChanged.value ? '配置已被其他页面修改，请重新加载后核对再保存' : '保存配置失败: ' + err.message;
      if (loaded.value) setResult(text, 'error'); else loadError.value = text;
    }
  } finally {
    isSaving.value = false;
  }
}

function leaveGuard(event) {
  if (!dirty.value) return;
  event.preventDefault();
  event.returnValue = '';
}
onMounted(() => {
  globalThis.addEventListener?.('beforeunload', leaveGuard);
  if (props.online) loadConfig();
});
watch(() => props.online, online => { if (online && !loaded.value) void loadConfig(); if (!online) stopPreview(); });
watch(() => props.active, active => { if (!active) stopPreview(); });
watch(dirty, value => {
  emit('dirty-change', value);
  if (value && saveMessageType.value === 'success') saveMessage.value = '';
});
watch([form, testText], () => {
  if (testStatus.value !== 'idle' || previewRetry.value) stopPreview();
  testMessage.value = '';
}, { flush: 'sync' });

function stopPreview() {
  previewSequence++;
  previewRetry.value = null;
  stopPlayer();
  testStatus.value = 'idle';
}

defineExpose({ dirty });

onUnmounted(() => {
  alive = false; loadSequence++; previewSequence++; deviceLoadSequence++;
  globalThis.removeEventListener?.('beforeunload', leaveGuard);
  confirmation.dispose();
  if (dirty.value) emit('dirty-change', false);
  stopPlayer();
});
</script>

<style scoped>
.voice-switch { min-width: 44px; min-height: 44px; display: grid; place-items: center; border: 0; padding: 0; background: transparent; }
.voice-switch-track { display: block; width: 44px; height: 24px; padding: 2px; border-radius: 14px; background: #94a3b8; }
.voice-switch-track > span { display: block; width: 20px; height: 20px; border-radius: 50%; background: white; transition: transform .15s; }
.voice-switch[aria-checked="true"] .voice-switch-track { background: #167c68; }
.voice-switch[aria-checked="true"] .voice-switch-track > span { transform: translateX(20px); }
.voice-advanced { border: 1px solid #e2e8f0; border-radius: 14px; background: #f8fafc; padding: 4px 12px 12px; }
.voice-advanced > summary { min-height: 44px; padding-block: 8px; font-size: 14px; font-weight: 600; color: #167c68; cursor: pointer; }
@media (hover: hover) and (pointer: fine) {
  .voice-advanced > summary:hover { color: #0f5f4f; }
}
.voice-advanced[open] > summary { margin-bottom: 8px; }
</style>
