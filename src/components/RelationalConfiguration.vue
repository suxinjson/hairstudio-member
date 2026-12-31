<template>
  <section class="space-y-4 pb-10" aria-label="服务与充值设置">
    <!-- 加载失败 -->
    <div v-if="error && !form" class="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-bold text-rose-800" role="alert">
      <AlertTriangle :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />
      <span class="flex-1 leading-relaxed">{{ error }}</span>
    </div>

    <!-- 加载中占位 -->
    <div v-if="!form && busy" class="rounded-2xl border border-slate-200/90 bg-white p-12 text-center shadow-xs" role="status">
      <Loader2 :size="28" class="mx-auto mb-2 animate-spin text-emerald-700" aria-hidden="true" />
      <p class="m-0 text-sm font-bold text-slate-500">正在加载店内配置…</p>
    </div>

    <!-- 未加载时的提示与手动加载按钮 -->
    <div v-else-if="!form" class="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-8 text-center shadow-xs">
      <p class="m-0 text-sm font-bold text-slate-600">需要查看或调整店内服务定价与充值套餐规则？</p>
      <button type="button" class="btn-press min-h-11 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50" :disabled="busy" @click="load">加载配置</button>
    </div>

    <!-- 配置表单 -->
    <form v-else class="space-y-4" @submit.prevent="save">
      <p v-if="!owner" class="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm font-bold text-amber-900" role="status">
        <Lock :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />{{ readonlyReason || '当前只能查看：仅店主在连接云端后才能修改服务项目和充值套餐。' }}
      </p>
      <!-- 定价与规则说明 -->
      <div class="flex items-start gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-600">
        <Info :size="18" class="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
        <div class="min-w-0">
          <strong class="text-slate-800">定价说明：</strong>
          修改只对以后新发起的成交生效。已入账的历史流水严格保留当时的成交价格和赠送规则，确保商业账目安全合规。
        </div>
      </div>

      <div class="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
        <!-- 1. 常用服务项目配置 -->
        <fieldset :disabled="!owner || busy || workspace.state.busy" class="space-y-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
          <div class="configuration-heading flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 pb-2.5">
            <legend class="m-0 flex items-center gap-1.5 text-base font-black text-slate-900">
              <span>服务项目定价</span>
              <span class="text-sm font-bold text-slate-500">({{ form.services.length }})</span>
            </legend>
            <span class="text-xs font-medium text-slate-500">前台收银可一键点选填入</span>
          </div>

          <div v-if="!form.services.length" class="py-6 text-center text-sm font-bold text-slate-500">暂无常用服务项目，点击下方添加</div>

          <div class="space-y-2">
            <div v-for="(row, index) in form.services" :key="row.id"
              class="configuration-row flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 transition-colors hover:border-slate-300 focus-within:border-emerald-600/60">
              <div class="min-w-0 basis-full sm:flex-1 sm:basis-0">
                <label :for="'service-name-' + row.id" class="sr-only">服务项目名称</label>
                <input :id="'service-name-' + row.id" v-model.trim="row.name" maxlength="128" placeholder="项目名称（如剪发、染发）" required
                  class="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 outline-none focus:border-emerald-600 focus-visible:outline-2 focus-visible:outline-emerald-600/40 disabled:bg-slate-50 disabled:text-slate-500" />
              </div>
              <div class="min-w-0 flex-1 sm:w-32 sm:flex-none">
                <label :for="'service-price-' + row.id" class="sr-only">单价（元）</label>
                <label :for="'service-price-' + row.id" class="configuration-currency flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-2.5 focus-within:border-emerald-600">
                  <span class="mr-1 shrink-0 select-none text-sm font-black text-slate-500">¥</span>
                  <input :id="'service-price-' + row.id" v-model.trim="row.price" inputmode="decimal" placeholder="0.00" required
                    class="w-full border-0 bg-transparent p-0 text-sm font-black tabular-nums text-slate-900 outline-none focus:ring-0" />
                </label>
              </div>
              <button type="button" class="btn-press flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-rose-600" :aria-label="'移除服务项目' + (row.name ? '：' + row.name : '')" @click="removeRow('services', index)">
                <Trash2 :size="18" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button type="button" :disabled="form.services.length >= 500" class="btn-press flex min-h-11 w-full items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 text-sm font-bold text-slate-600 transition-colors hover:border-emerald-600 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:opacity-50" @click="addService">
            <Plus :size="16" aria-hidden="true" /><span>添加服务项目</span>
          </button>
        </fieldset>

        <!-- 2. 充值套餐及赠送设置 -->
        <fieldset :disabled="!owner || busy || workspace.state.busy" class="space-y-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
          <div class="configuration-heading flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 pb-2.5">
            <legend class="m-0 text-base font-black text-slate-900">充值套餐及赠送</legend>
            <span class="text-xs font-medium text-slate-500">配置会员充值返赠规则</span>
          </div>

          <!-- 启用/关闭赠送总开关 -->
          <label class="flex cursor-pointer select-none items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 transition-colors hover:bg-slate-100/70 focus-within:border-emerald-600/60">
            <div class="space-y-0.5 pr-2">
              <span class="block text-sm font-black text-slate-900">启用充值赠送功能</span>
              <span class="block text-xs font-medium text-slate-500">
                {{ form.giftEnabled ? '开启后会员充值可享受比例返赠或套餐赠额' : '关闭后充值将仅按实收金额入账，不额外赠送额度' }}
              </span>
            </div>
            <input v-model="form.giftEnabled" type="checkbox" class="h-5 w-5 shrink-0 cursor-pointer rounded-md accent-emerald-600" />
          </label>

          <!-- 全局赠送比例 (仅开启赠送时显示) -->
          <div v-if="form.giftEnabled" class="animate-fade-in space-y-1.5 rounded-xl border border-emerald-200/70 bg-emerald-50/60 p-3">
            <div class="flex flex-wrap items-center justify-between gap-1 text-sm font-bold text-emerald-950">
              <label for="default-gift-rate">默认赠送比例</label>
              <span class="text-xs font-medium text-emerald-800">手工输入金额时自动折算赠送</span>
            </div>
            <label for="default-gift-rate" class="configuration-currency flex min-h-11 items-center rounded-lg border border-emerald-300 bg-white px-3 focus-within:border-emerald-600">
              <input id="default-gift-rate" v-model.trim="form.rate" inputmode="decimal" placeholder="例如 10.00" :required="form.giftEnabled"
                class="w-full border-0 bg-transparent p-0 text-sm font-black tabular-nums text-slate-900 outline-none focus:ring-0" />
              <span class="ml-1 shrink-0 select-none text-sm font-bold text-emerald-800">%</span>
            </label>
          </div>

          <!-- 快捷充值套餐列表 -->
          <div class="space-y-2">
            <div class="flex items-center justify-between text-sm font-bold text-slate-700">
              <span>充值套餐列表</span>
              <span class="text-xs text-slate-500">({{ form.plans.length }})</span>
            </div>

            <div v-if="!form.plans.length" class="py-6 text-center text-sm font-bold text-slate-500">暂无充值套餐，点击下方添加</div>

            <div v-for="(row, index) in form.plans" :key="row.id"
              class="configuration-row flex items-end gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 transition-colors hover:border-slate-300 focus-within:border-emerald-600/60">
              <div class="min-w-0 flex-1">
                <label :for="'plan-pay-' + row.id" class="mb-0.5 block text-xs font-bold text-slate-600">套餐实收（元）</label>
                <label :for="'plan-pay-' + row.id" class="configuration-currency flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-2.5 focus-within:border-emerald-600">
                  <span class="mr-1 shrink-0 select-none text-sm font-black text-slate-500">¥</span>
                  <input :id="'plan-pay-' + row.id" v-model.trim="row.pay" inputmode="decimal" placeholder="0.00" required
                    class="w-full border-0 bg-transparent p-0 text-sm font-black tabular-nums text-slate-900 outline-none focus:ring-0" />
                </label>
              </div>

              <!-- 仅在开启赠送时显示套餐赠送金额 -->
              <div v-if="form.giftEnabled" class="animate-fade-in min-w-0 flex-1">
                <label :for="'plan-gift-' + row.id" class="mb-0.5 block text-xs font-bold text-emerald-800">赠送额度（元）</label>
                <label :for="'plan-gift-' + row.id" class="configuration-currency flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-2.5 focus-within:border-emerald-600">
                  <span class="mr-1 shrink-0 select-none text-sm font-black text-emerald-700">¥</span>
                  <input :id="'plan-gift-' + row.id" v-model.trim="row.gift" inputmode="decimal" placeholder="0.00" :required="form.giftEnabled"
                    class="w-full border-0 bg-transparent p-0 text-sm font-black tabular-nums text-emerald-800 outline-none focus:ring-0" />
                </label>
              </div>

              <button type="button" class="btn-press flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-rose-600" aria-label="移除此充值套餐" @click="removeRow('plans', index)">
                <Trash2 :size="18" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button type="button" :disabled="form.plans.length >= 200" class="btn-press flex min-h-11 w-full items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 text-sm font-bold text-slate-600 transition-colors hover:border-emerald-600 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:opacity-50" @click="addPlan">
            <Plus :size="16" aria-hidden="true" /><span>添加充值套餐</span>
          </button>
        </fieldset>
      </div>

      <!-- 删除后的撤销提示 -->
      <div v-if="undo" class="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700" role="status">
        <span class="min-w-0 flex-1 break-words">已移除{{ undo.label }}，保存后才会生效。</span>
        <button type="button" class="min-h-11 shrink-0 rounded-lg px-3 text-emerald-700 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-700" @click="undoRemove">撤销</button>
        <button type="button" aria-label="关闭撤销提示" class="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-700" @click="undo = null"><X :size="18" aria-hidden="true" /></button>
      </div>

      <!-- 操作保存栏：结果提示紧贴保存按钮 -->
      <SettingsSaveBar v-if="owner" submit :dirty="dirty" :saving="busy" :disabled="blocked" :blocked-reason="blockedReason"
        :message="error || message" :type="error ? 'error' : 'success'" save-text="保存配置" saving-text="正在保存…" @dismiss="error = ''; message = ''">
        <template #secondary>
          <button type="button" :disabled="busy || workspace.state.busy" class="btn-press min-h-11 shrink-0 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:opacity-50" @click="reload">重读配置</button>
        </template>
      </SettingsSaveBar>
      <p v-if="!owner && error" class="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800" role="alert">{{ error }}</p>
      <button v-if="!owner" type="button" :disabled="busy || workspace.state.busy" class="btn-press min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:opacity-50" @click="reload">重读配置</button>
    </form>
    <ConfirmModal :modal="confirmation.modal.value" @accept="confirmation.accept" @cancel="confirmation.cancel" />
  </section>
</template>

<script setup>
import { ref, shallowRef, computed, onMounted, onScopeDispose, watch } from 'vue';
import { AlertTriangle, Info, Loader2, Lock, Plus, Trash2, X } from 'lucide-vue-next';
import { displayCents, yuanCents } from '../relational-presentation.js';
import ConfirmModal from './ConfirmModal.vue';
import SettingsSaveBar from './SettingsSaveBar.vue';
import { useSettingsConfirm } from '../settings-confirm.js';

const props = defineProps({ workspace: Object, owner: Boolean, readonlyReason: { type: String, default: '' } });
const emit = defineEmits(['dirty-change']);
const confirmation = useSettingsConfirm();
const form = ref(null), scope = shallowRef(null), error = ref(''), message = ref(''), busy = ref(false);
const savedForm = ref('');
const undo = ref(null);
const dirty = computed(() => Boolean(form.value && savedForm.value !== JSON.stringify(form.value)));
const blockedReason = computed(() => {
  const s = props.workspace.state;
  if (busy.value) return '';
  if (!s.book) return '账本还没准备好，暂时不能保存';
  if (s.busy) return '正在同步或处理其他操作，请稍候再保存';
  if (s.pending || s.pendingError) return '有尚未确认的原单，请先到“账号与连接”核对后再保存';
  return '';
});
const blocked = computed(() => Boolean(busy.value || blockedReason.value));

let alive = true;
function leaveGuard(event) {
  if (!dirty.value) return;
  event.preventDefault();
  event.returnValue = '';
}
globalThis.addEventListener?.('beforeunload', leaveGuard);
onScopeDispose(() => {
  alive = false;
  globalThis.removeEventListener?.('beforeunload', leaveGuard);
  confirmation.dispose();
  if (dirty.value) emit('dirty-change', false);
});
watch(dirty, value => emit('dirty-change', value));
defineExpose({ dirty });

function assign(config) {
  form.value = {
    version: config.version,
    giftEnabled: Boolean(config.rechargeSettings?.giftEnabled),
    rate: displayCents(String(config.rechargeSettings?.giftRateBasisPoints ?? 0)),
    services: (config.services || []).map(row => ({
      id: row.id,
      name: row.name,
      price: displayCents(row.priceCents)
    })),
    plans: (config.rechargePlans || []).map(row => ({
      id: row.id,
      pay: displayCents(row.payCents),
      gift: displayCents(row.giftCents)
    }))
  };
  savedForm.value = JSON.stringify(form.value);
  undo.value = null;
}

async function load() {
  busy.value = true;
  error.value = '';
  message.value = '';
  const captured = props.workspace.getScope?.();
  try {
    const config = await props.workspace.read('getConfiguration');
    if (alive) {
      scope.value = captured;
      assign(config);
    }
  } catch (cause) {
    if (alive) error.value = cause.message;
  } finally {
    if (alive) busy.value = false;
  }
}

// 自动在挂载与账本变更时加载配置
onMounted(() => {
  void load();
});

watch(
  () => props.workspace?.state?.book,
  (book) => {
    if (book && !form.value) {
      void load();
    }
  }
);

async function reload() {
  // 没有未保存修改时直接重读；有修改才用应用内确认框说明后果。
  if (dirty.value) {
    const ok = await confirmation.ask({ title: '放弃未保存的修改？', confirmText: '放弃修改并重读', cancelText: '继续编辑',
      message: '重读会用已保存的服务项目和充值套餐覆盖当前页面，你尚未保存的修改将丢失。' });
    if (!ok || !alive) return;
  }
  return load();
}

function addService() {
  if (!form.value) return;
  form.value.services.push({ id: crypto.randomUUID(), name: '', price: '' });
}

function addPlan() {
  if (!form.value) return;
  form.value.plans.push({ id: crypto.randomUUID(), pay: '', gift: '0' });
}

// 删除后给一次撤销机会（只保留最近一次删除）。
function removeRow(kind, index) {
  const [row] = form.value[kind].splice(index, 1);
  undo.value = row ? { kind, index, row, label: kind === 'services' ? (row.name ? '“' + row.name + '”' : '服务项目') : '充值套餐' } : null;
}
function undoRemove() {
  const item = undo.value;
  if (!item || !form.value) return;
  form.value[item.kind].splice(Math.min(item.index, form.value[item.kind].length), 0, item.row);
  undo.value = null;
}

async function save() {
  if (blocked.value || !props.owner || !form.value) return;
  error.value = '';
  message.value = '';
  busy.value = true;
  try {
    const { version, rate, giftEnabled, services, plans } = form.value;
    const isGift = Boolean(giftEnabled);
    let basisPoints = 0;
    if (isGift) {
      basisPoints = Number(yuanCents(rate || '0'));
      if (!Number.isSafeInteger(basisPoints) || basisPoints < 0 || basisPoints > 10000) {
        throw new Error('赠送比例须为 0–100%');
      }
    }

    const data = {
      expectedVersion: version,
      rechargeSettings: {
        giftEnabled: isGift,
        giftRateBasisPoints: basisPoints
      },
      services: services.map(row => ({
        id: row.id,
        name: row.name.trim(),
        priceCents: yuanCents(row.price)
      })),
      rechargePlans: plans.map(row => ({
        id: row.id,
        payCents: yuanCents(row.pay, { positive: true }),
        // 关键防护：当关闭充值赠送时，强制套餐 giftCents 为 '0'，确保符合后端约束并成功持久化
        giftCents: isGift ? yuanCents(row.gift || '0') : '0'
      }))
    };

    const targetScope = scope.value || props.workspace.getScope?.();
    const saved = await props.workspace.submit('task', { type: 'configuration.update', data }, targetScope);
    if (alive) {
      assign(saved);
      message.value = '已保存，新开单立即生效。';
    }
  } catch (cause) {
    if (alive) error.value = cause.message;
  } finally {
    if (alive) busy.value = false;
  }
}
</script>
