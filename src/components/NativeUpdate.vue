<template>
  <section class="book-panel book-stack" aria-label="应用更新">
    <h3>应用更新</h3>
    <div class="space-y-1 text-sm text-slate-600">
      <p class="m-0">当前版本：{{ installedBuild ? '构建号 ' + installedBuild : '读取中…' }}</p>
      <p class="m-0">上次检查：{{ lastCheckText }}</p>
      <p v-if="!canCheck" class="m-0 font-bold text-amber-800" role="status">当前离线，联网后才能检查和下载更新。</p>
    </div>
    <button type="button" :disabled="busy || !canCheck" @click="check">{{ job === 'check' ? '正在检查…' : '检查更新' }}</button>
    <div v-if="update" class="book-stack">
      <p>新版本 {{ update.versionName }}</p>
      <p v-if="update.notes" class="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-sm">{{ update.notes }}</p>
      <p v-if="sizeText && !file" class="m-0 text-sm" :class="mobileData ? 'font-bold text-amber-800' : 'text-slate-600'">
        安装包约 {{ sizeText }}。{{ mobileData ? '当前正在使用移动数据，下载会消耗流量。' : '下载会消耗流量，建议连接 Wi-Fi 后再下载。' }}
      </p>
      <div v-if="job === 'download'" class="space-y-1">
        <p class="m-0 text-sm font-bold">{{ phase === 'sync' ? '正在同步待办（下载前需要先同步）…' : '正在下载 ' + progress + '%' }}</p>
        <progress class="h-2 w-full" max="100" :value="phase === 'sync' ? undefined : progress" aria-hidden="true" />
        <!-- 读屏只在阶段切换和每 10% 播报，避免每 1% 打断 -->
        <p class="sr-only" role="status" aria-live="polite">{{ announced }}</p>
        <button type="button" @click="cancelDownload">取消下载</button>
      </div>
      <button v-if="!file" type="button" class="book-primary" :disabled="busy || !canCheck" @click="requestDownload">下载并安装更新</button>
      <button v-else type="button" :disabled="busy" @click="install">继续安装更新</button>
    </div>
    <p v-if="message" :role="failed ? 'alert' : 'status'">{{ message }}</p>
  </section>
  <ConfirmModal :modal="confirmation.modal.value" @accept="confirmation.accept" @cancel="confirmation.cancel" />
</template>

<script setup>
import { computed, onMounted, onScopeDispose, ref, shallowRef, watch } from 'vue';
import ConfirmModal from './ConfirmModal.vue';
import { useSettingsConfirm } from '../settings-confirm.js';
import { PENDING_INSTALL_KEY as storageKey, findDownload, formatPackageSize, readLastCheck, startDownload, usingMobileData, writeLastCheck, writePendingInstall } from '../native-update-task.js';
const props = defineProps({ api: Object, checkUpdate: Function, beforeInstall: Function, canCheck: Boolean, origin: String,
  availableUpdate: Object, autoStartDownload: Boolean, updateResumeToken: Number });
const emit = defineEmits(['auto-start-consumed']);
const confirmation = useSettingsConfirm();
const update = shallowRef(null), file = shallowRef(null), progress = ref(0), phase = ref('sync'), message = ref(''), failed = ref(false), job = ref('');
const installedBuild = ref(0), lastCheck = ref(readLastCheck());
const busy = computed(() => Boolean(job.value));
const sizeText = computed(() => formatPackageSize(update.value?.size));
const mobileData = computed(() => usingMobileData());
const announced = computed(() => phase.value === 'sync' ? '正在同步待办' : '正在下载 ' + Math.floor(progress.value / 10) * 10 + '%');
const lastCheckText = computed(() => {
  if (!lastCheck.value) return '还没有检查过';
  const date = new Date(lastCheck.value.at), pad = value => String(value).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
    + (lastCheck.value.versionName ? ' · 发现新版本 ' + lastCheck.value.versionName : ' · 已是最新版本');
});
let live = true, awaitingInstaller = false, cancelCurrent = null, unsubscribe = null;
// 离开页面时只取消订阅：原生下载继续，完成后由下载任务自己记录已校验的安装包。
onScopeDispose(() => { live = false; unsubscribe?.(); confirmation.dispose(); });
onMounted(async () => { try { const build = await props.api?.installedBuild?.(); if (live) installedBuild.value = Number(build) || 0; } catch {} });

function clear() {
  file.value = null; awaitingInstaller = false;
  try { localStorage.removeItem(storageKey); } catch {}
}
function matches(a, b) { return a && b && a.sha256 === b.sha256 && a.versionCode === b.versionCode; }
function save() { writePendingInstall(props.origin, update.value, awaitingInstaller); }
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!saved || saved.origin !== props.origin) return;
    const manifest = saved.manifest;
    if (!/^[a-f0-9]{64}$/.test(manifest?.sha256 || '') || !Number.isSafeInteger(manifest.versionCode) || manifest.versionCode < 1) return;
    update.value = manifest; file.value = { fileName: manifest.sha256 + '.apk', verified: true };
    awaitingInstaller = saved.awaitingInstaller === true;
  } catch {}
}
restore();
watch(() => props.availableUpdate, (manifest, previous) => {
  // Preserve a verified file on startup until a check replaces or withdraws its release.
  if (!manifest && !previous && file.value) return;
  if (file.value && !matches(update.value, manifest)) clear();
  if (!matches(update.value, manifest)) { message.value = ''; failed.value = false; }
  update.value = manifest || null;
}, { immediate: true });

async function operate(name, action) {
  if (busy.value || !live) return;
  job.value = name; message.value = ''; failed.value = false;
  try { await action(); }
  catch (error) { if (live) { failed.value = true; message.value = error.message; } }
  finally { job.value = ''; cancelCurrent = null; }
}
function check() {
  void operate('check', async () => {
    const manifest = await props.checkUpdate(); if (!live) return;
    if (!matches(manifest, update.value)) clear();
    update.value = manifest;
    lastCheck.value = writeLastCheck(manifest);
    if (!manifest) message.value = '当前没有可用的新版本';
  });
}
async function openInstaller() {
  const manifest = update.value, packageFile = file.value;
  const stillSelected = () => live && matches(update.value, manifest) && file.value === packageFile;
  const installedNow = await props.api.installedBuild(); if (!stillSelected()) return;
  if (installedNow >= manifest.versionCode) {
    clear(); update.value = null; message.value = '更新已完成。'; return;
  }
  await props.beforeInstall(); if (!stillSelected()) return;
  awaitingInstaller = true; save();
  try {
    const result = await props.api.install(packageFile, manifest);
    if (!stillSelected()) return;
    awaitingInstaller = result.status === 'installer-opened'; save();
    message.value = result.status === 'permission-required'
      ? '尚未允许安装。可以点击“继续安装更新”重新授权。'
      : '已打开系统安装界面，请确认安装。';
  } catch (error) {
    if (!stillSelected()) return;
    awaitingInstaller = false; save();
    if (/^(请先下载|安装包|更新版本号|此更新)/.test(error.message || '')) clear();
    throw error;
  }
}
// 跟随一个（可能已经在后台进行的）下载任务：显示进度、支持取消，完成后打开安装界面。
function follow(task, manifest) {
  const stillSelected = () => live && matches(update.value, manifest);
  void operate('download', async () => {
    task.cancelled = false;
    progress.value = task.progress; phase.value = task.phase;
    const off = unsubscribe = task.subscribe(state => { if (stillSelected()) { progress.value = state.progress; phase.value = state.phase; } });
    const cancelled = new Promise(resolve => { cancelCurrent = () => { task.cancel(); resolve({ cancelled: true }); }; });
    let outcome;
    try { outcome = await Promise.race([task.promise.then(value => ({ value }), error => ({ error })), cancelled]); }
    finally { off(); unsubscribe = null; }
    if (outcome.cancelled || outcome.error?.code === 'UPDATE_CANCELLED') {
      if (live) message.value = '已取消下载。原生下载无法中途停止，可能仍在后台完成；再次点击“下载并安装更新”会接回同一个下载，不会重复下载。';
      return;
    }
    if (outcome.error) { if (stillSelected()) throw outcome.error; return; }
    if (!stillSelected()) return;
    file.value = outcome.value; save(); await openInstaller();
  });
}
function download() {
  if (!props.canCheck || !update.value || busy.value) return;
  const manifest = update.value;
  follow(startDownload({ origin: props.origin, manifest, api: props.api, beforeInstall: props.beforeInstall }), manifest);
}
async function requestDownload() {
  if (!props.canCheck || !update.value || busy.value) return;
  if (mobileData.value && !findDownload(props.origin, update.value.sha256)) {
    const ok = await confirmation.ask({ title: '使用移动数据下载？', confirmText: '继续下载', cancelText: '改用 Wi-Fi', type: 'warning',
      message: '安装包约 ' + (sizeText.value || '较大') + '，当前正在使用移动数据，下载会消耗流量。' });
    if (!ok || !live) return;
  }
  download();
}
function cancelDownload() { cancelCurrent?.(); }
function install() { if (file.value) void operate('install', openInstaller); }
// “前往更新”只打开更新页，不会自动开始下载；由用户点“下载并安装更新”决定。
watch(() => [props.autoStartDownload, props.availableUpdate], ([requested, manifest]) => {
  if (!requested || !manifest || busy.value) return;
  emit('auto-start-consumed');
  if (!matches(update.value, manifest)) { clear(); update.value = manifest; }
}, { immediate: true });
watch(() => props.updateResumeToken, () => {
  if (file.value && awaitingInstaller && !busy.value && !props.autoStartDownload) install();
}, { immediate: true });
// 离开更新页期间下载仍在进行时，回来后接回同一个任务。
if (update.value && !file.value) {
  const running = findDownload(props.origin, update.value.sha256);
  if (running) follow(running, update.value);
}
</script>
