<template>
  <section class="space-y-4" aria-label="门店设置">
    <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <h2 class="sr-only">门店设置</h2>
      <p class="text-sm text-slate-600">软件名称为“笑脸会员”，以下内容按自己的门店配置。</p>
      <p v-if="!canEdit" class="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-900" role="status">
        <Lock :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />{{ readonlyReason }}
      </p>

      <form class="mt-4 space-y-4" @submit.prevent="save">
        <fieldset :disabled="!canEdit || saving" class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <legend class="sr-only">门店资料</legend>
          <label class="block text-sm font-bold text-slate-800">门店名称
            <input v-model="form.name" required maxlength="128" :class="field" />
          </label>
          <label class="block text-sm font-bold text-slate-800">联系电话
            <input v-model="form.phone" type="tel" maxlength="64" :class="field" />
          </label>
          <label class="block text-sm font-bold text-slate-800 lg:col-span-2">门店地址
            <input v-model="form.address" maxlength="256" :class="field" />
          </label>
          <label class="block text-sm font-bold text-slate-800">会员备注标题
            <input v-model="form.memberNotesLabel" required maxlength="32" :class="field" />
            <small class="mt-1 block text-xs font-normal text-slate-500">例如：服务偏好、注意事项、客户需求</small>
          </label>
          <label class="block text-sm font-bold text-slate-800">语音欢迎词
            <textarea v-model="form.welcomeText" required maxlength="200" rows="2" :class="[field, 'py-2']" />
            <small class="mt-1 block text-xs font-normal text-slate-500">用 {store} 自动带入门店名称。</small>
          </label>
        </fieldset>
        <p class="text-sm text-slate-500">服务项目、价格和充值赠送规则在“服务与价格”中设置；充值播报文案在“语音播报设置”中统一编辑。</p>
        <SettingsSaveBar v-if="canEdit || loadProfile" submit :dirty="dirty" :saving="saving" :disabled="!canEdit || saving || !dirty"
          :message="error || message" :type="error ? 'error' : 'success'" save-text="保存门店设置" saving-text="正在保存…" @dismiss="error = ''; message = ''">
          <template #secondary>
            <button v-if="loadProfile" type="button" :disabled="saving" class="min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:opacity-50" @click="reload">重新加载</button>
          </template>
        </SettingsSaveBar>
      </form>
    </div>
    <ConfirmModal :modal="confirmation.modal.value" @accept="confirmation.accept" @cancel="confirmation.cancel" />
  </section>
</template>

<script setup>
import { ref, computed, watch, onUnmounted } from 'vue';
import { Lock } from 'lucide-vue-next';
import { normalizeStoreProfile } from '../store-profile.js';
import ConfirmModal from './ConfirmModal.vue';
import SettingsSaveBar from './SettingsSaveBar.vue';
import { useSettingsConfirm } from '../settings-confirm.js';
const props = defineProps({ profile: Object, canEdit: { type: Boolean, default: true }, saveProfile: { type: Function, required: true }, loadProfile: Function, readonlyReason: { type: String, default: '仅店主可以修改门店设置。' } });
const emit = defineEmits(['dirty-change']);
const confirmation = useSettingsConfirm();
const field = 'mt-1.5 block w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-base font-normal text-slate-900 focus:border-emerald-600 focus-visible:outline-2 focus-visible:outline-emerald-600/40 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';
const initial = normalizeStoreProfile(props.profile || {});
const base = ref(initial), form = ref({ ...initial }), saving = ref(false), error = ref(''), message = ref('');
const dirty = computed(() => JSON.stringify(form.value) !== JSON.stringify(base.value));
watch(() => props.profile, profile => { if (!dirty.value && !saving.value) { base.value = normalizeStoreProfile(profile || {}); form.value = { ...base.value }; } });
watch(dirty, value => { emit('dirty-change', value); if (value) message.value = ''; });
function leaveGuard(event) {
  if (!dirty.value) return;
  event.preventDefault();
  event.returnValue = '';
}
globalThis.addEventListener?.('beforeunload', leaveGuard);
onUnmounted(() => {
  globalThis.removeEventListener?.('beforeunload', leaveGuard);
  confirmation.dispose();
  if (dirty.value) emit('dirty-change', false);
});
defineExpose({ dirty });
async function save() {
  if (!props.canEdit || saving.value) return;
  saving.value = true; error.value = ''; message.value = '';
  try { const saved = await props.saveProfile(normalizeStoreProfile(form.value), base.value.version); if (!saved) throw new Error('门店设置未保存，请稍后重试'); base.value = normalizeStoreProfile(saved); form.value = { ...base.value }; message.value = '门店设置已保存'; }
  catch (e) { error.value = e.message; } finally { saving.value = false; }
}
async function reload() {
  if (saving.value) return;
  if (dirty.value) {
    const ok = await confirmation.ask({ title: '放弃未保存的修改？', confirmText: '放弃修改并重新加载', cancelText: '继续编辑',
      message: '重新加载会用服务器上已保存的门店资料覆盖当前输入，未保存的修改无法找回。' });
    if (!ok) return;
  }
  saving.value = true; error.value = ''; message.value = '';
  try { base.value = normalizeStoreProfile(await props.loadProfile()); form.value = { ...base.value }; }
  catch (e) { error.value = e.message; } finally { saving.value = false; }
}
</script>
