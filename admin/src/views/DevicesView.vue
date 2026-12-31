<template>
  <section class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4" aria-label="设备授权管理">
    <div class="flex flex-wrap justify-between items-center gap-3">
      <div class="min-w-0">
        <h3 class="text-lg font-black flex items-center gap-2"><Smartphone :size="18" aria-hidden="true" /> 设备授权管理</h3>
        <p class="text-sm text-slate-600 mt-1">同一账号支持多设备、多页面登录。首次未登录可试用 7 天，已登录设备默认允许离线 7 天。</p>
      </div>
      <button type="button" @click="load" :disabled="loading || saving" class="border border-slate-300 rounded-xl px-4 py-2 text-sm font-bold hover:bg-slate-50 disabled:opacity-60">刷新设备</button>
    </div>
    <p class="text-sm text-amber-900 bg-amber-50 p-3 rounded-xl">断网设备会在下次联网或离线期限到期后执行限制。需要持续联网核验的设备，请设为“禁止离线”。</p>
    <p v-if="error" role="alert" class="text-rose-800 font-bold text-sm">{{ error }}</p>
    <p v-if="message" role="status" class="text-emerald-800 font-bold text-sm">{{ message }}</p>

    <form v-if="devices.length" class="flex flex-wrap items-end gap-3" role="search" aria-label="筛选设备" @submit.prevent>
      <label class="flex flex-col gap-1 text-xs font-bold text-slate-700 grow basis-56 max-w-sm">搜索设备
        <input v-model.trim="query" type="search" placeholder="备注、设备名称、账号或设备编号" class="h-9 px-3 border border-slate-300 rounded-lg text-xs font-medium bg-white" />
      </label>
      <span class="text-xs text-slate-600 pb-2" role="status">共 {{ devices.length }} 台<template v-if="query">，匹配 {{ visible.length }} 台</template><template v-if="dirtyCount">，<b class="text-amber-800">{{ dirtyCount }} 台有未保存的修改</b></template></span>
    </form>

    <p v-if="loading && !devices.length" role="status" class="text-sm text-slate-600">正在加载设备…</p>
    <p v-else-if="!devices.length" class="text-sm text-slate-600">设备登录后会显示在这里。</p>
    <div v-else class="overflow-auto max-h-[calc(100vh-26rem)] min-h-40 border border-slate-200 rounded-xl">
      <table class="w-full text-left border-collapse text-sm min-w-[1100px]">
        <caption class="sr-only">已登录过的设备及其授权设置，可逐台编辑后保存</caption>
        <thead class="sticky top-0 z-10">
          <tr class="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold text-xs">
            <th scope="col" class="py-3 px-3 bg-slate-50">设备 · 账号</th>
            <th scope="col" class="py-3 px-3 bg-slate-50 whitespace-nowrap">最近联网</th>
            <th scope="col" class="py-3 px-3 bg-slate-50">状态</th>
            <th scope="col" class="py-3 px-3 bg-slate-50">设备备注</th>
            <th scope="col" class="py-3 px-3 bg-slate-50">离线使用</th>
            <th scope="col" class="py-3 px-3 bg-slate-50">离线可用小时数</th>
            <th scope="col" class="py-3 px-3 bg-slate-50">授权到期时间</th>
            <th scope="col" class="py-3 px-3 bg-slate-50">操作</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="device in visible" :key="device.deviceId">
            <tr class="border-t border-slate-100 hover:bg-slate-50 focus-within:bg-slate-50 align-top" :class="isDirty(device) ? 'bg-amber-50/60' : ''">
              <td class="py-3 px-3">
                <p class="font-bold">{{ device.label || device.deviceName || (device.kind === 'native' ? '安卓手机' : '网页') }}</p>
                <p class="text-xs text-slate-600">{{ device.displayName || '账号' }}</p>
                <span v-if="isDirty(device)" class="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">未保存</span>
              </td>
              <td class="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">{{ lastSeen(device.lastSeenAt) }}</td>
              <td class="py-3 px-3"><span class="font-bold text-xs" :class="device.active ? 'text-emerald-800' : 'text-rose-800'">{{ device.active ? '已启用' : '已禁用' }}</span></td>
              <td class="py-3 px-3">
                <input v-model.trim="device.label" maxlength="128" :aria-label="'设备备注：' + deviceName(device)" class="block w-44 border border-slate-300 rounded-lg p-2 text-sm" />
              </td>
              <td class="py-3 px-3">
                <select v-model="device.offlineMode" :aria-label="'离线使用：' + deviceName(device)" class="block border border-slate-300 rounded-lg p-2 text-sm">
                  <option value="allow">允许离线</option><option value="deny">禁止离线，必须联网登录</option>
                </select>
              </td>
              <td class="py-3 px-3">
                <input v-if="device.offlineMode === 'allow'" v-model.number="device.offlineHours" type="number" min="1" max="8760" step="1" :aria-label="'离线可用小时数：' + deviceName(device)" class="block w-28 border border-slate-300 rounded-lg p-2 text-sm" />
                <span v-else class="text-xs text-slate-600">—</span>
              </td>
              <td class="py-3 px-3">
                <input v-model="device.expiry" type="datetime-local" :aria-label="'授权到期时间：' + deviceName(device)" class="block border border-slate-300 rounded-lg p-2 text-sm" />
                <span class="text-xs text-slate-600">留空为长期授权</span>
              </td>
              <td class="py-3 px-3">
                <div class="flex flex-wrap gap-2">
                  <button type="button" @click="save(device, device.active)" :disabled="saving" class="bg-emerald-700 text-white rounded-lg px-3 py-2 text-sm font-bold disabled:opacity-60">保存授权</button>
                  <button type="button" @click="save(device, !device.active)" :disabled="saving" class="border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold disabled:opacity-60">{{ device.active ? '禁用设备' : '启用设备' }}</button>
                  <button v-if="isDirty(device)" type="button" @click="revert(device)" :disabled="saving" class="rounded-lg px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100">还原</button>
                </div>
              </td>
            </tr>
            <tr v-if="rowErrors[device.deviceId]" class="bg-rose-50">
              <td colspan="8" class="px-3 py-2"><p role="alert" class="text-rose-800 text-sm font-bold">{{ deviceName(device) }}：{{ rowErrors[device.deviceId] }}</p></td>
            </tr>
          </template>
          <tr v-if="!visible.length"><td colspan="8" class="text-center py-8 text-sm text-slate-600">没有符合条件的设备。</td></tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { Smartphone } from 'lucide-vue-next';
import { adminApi } from '../api/session.js';
import { useSessionConfirm } from '../utils/dialogs.js';

const confirmDialog = useSessionConfirm(adminApi);

const devices = ref([]), loading = ref(false), saving = ref(false), error = ref(''), message = ref(''), query = ref('');
const rowErrors = reactive({});
// 每台设备最近一次从服务器读到的可编辑字段,用于判断"未保存"。
const baseline = new Map();
const fields = d => JSON.stringify([d.label ?? '', d.offlineMode, d.offlineMode === 'allow' ? d.offlineHours : 0, d.expiry ?? '']);
const isDirty = d => baseline.get(d.deviceId) !== fields(d);
const dirtyCount = computed(() => devices.value.filter(isDirty).length);
const deviceName = d => d.label || d.deviceName || (d.kind === 'native' ? '安卓手机' : '网页');
const lastSeen = value => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString('zh-CN') : '—';
const visible = computed(() => {
  const q = query.value.toLowerCase();
  return !q ? devices.value : devices.value.filter(d => [d.label, d.deviceName, d.displayName, d.deviceId].some(value => String(value ?? '').toLowerCase().includes(q)));
});
function localDate(value) { if (!value) return ''; const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
const toDraft = d => ({ ...d, offlineMode: d.offlineHours ? 'allow' : 'deny', expiry: localDate(d.authorizedUntil) });

// 重新读取设备列表。其他设备尚未保存的编辑会被保留,只有明确保存/还原的设备才用服务器数据覆盖。
async function load({ replace = '' } = {}) {
  loading.value = true; error.value = '';
  try {
    const fresh = (await adminApi.getDevices()).map(toDraft), drafts = new Map(devices.value.map(d => [d.deviceId, d]));
    const keep = new Set(devices.value.filter(d => d.deviceId !== replace && isDirty(d)).map(d => d.deviceId));
    devices.value = fresh.map(next => {
      const old = drafts.get(next.deviceId), base = fields(next);
      if (keep.has(next.deviceId)) {
        baseline.set(next.deviceId, base);
        return { ...next, label: old.label, offlineMode: old.offlineMode, offlineHours: old.offlineHours, expiry: old.expiry };
      }
      baseline.set(next.deviceId, base); delete rowErrors[next.deviceId]; return next;
    });
  }
  catch (e) { error.value = e.message; } finally { loading.value = false; }
}
function revert(device) {
  const index = devices.value.findIndex(d => d.deviceId === device.deviceId);
  if (index < 0) return;
  // 还原为最近一次读取的服务器值(baseline 记录的字段)。
  const [label, offlineMode, offlineHours, expiry] = JSON.parse(baseline.get(device.deviceId));
  Object.assign(devices.value[index], { label, offlineMode, offlineHours: offlineMode === 'allow' ? offlineHours : device.offlineHours, expiry });
  delete rowErrors[device.deviceId];
}
async function save(device, active) {
  if (!active && !await confirmDialog({ title: '禁用设备', danger: true, confirmText: '确认禁用',
    message: `禁用「${device.label || device.deviceName || '这台设备'}」后，该设备联网将无法使用 App。确定禁用？` })) return;
  if (saving.value) return;
  saving.value = true; error.value = ''; message.value = ''; delete rowErrors[device.deviceId];
  try {
    const offlineHours = device.offlineMode === 'deny' ? 0 : device.offlineHours;
    if (!Number.isInteger(offlineHours) || offlineHours < 0 || offlineHours > 8760 || device.offlineMode === 'allow' && offlineHours === 0) throw new Error('离线时长请填写 1–8760 小时');
    const authorizedUntil = device.expiry ? new Date(device.expiry).toISOString() : null;
    await adminApi.updateDevice(device.deviceId, { active, offlineHours, authorizedUntil, label: device.label });
    message.value = '设备授权已保存'; await load({ replace: device.deviceId });
  } catch (e) { rowErrors[device.deviceId] = e.message; } finally { saving.value = false; }
}
onMounted(load);
</script>
