<template>
  <div class="app-shell flex flex-col min-h-screen bg-slate-100/90 text-slate-900 max-w-full overflow-x-clip" :class="{ 'has-app-navigation': unlocked }">
    <a class="skip-link" href="#main-content" @click.prevent="focusMain">跳到主要内容</a>
    <!-- 顶部状态栏与大搜索框 (AppHeader 经典复刻) -->
    <AppHeader
      v-if="unlocked"
      :active-tab="workbench?.activeTab || 'members'"
      :ledger-view="workbench?.ledgerView || 'summary'"
      :show-create-member="state.user?.role !== 'viewer' && feature('members')"
      v-model:customer-filter="headerCustomerFilter"
      v-model:filter-open="headerFilterOpen"
      :notices="notices.headerItems.value"
      :store-name="state.storeProfile.name"
      :connection-label="connectionLabel"
      :cloud-locked="!unlocked"
      :cloud-online="Boolean(state.online)"
      :has-storage-error="Boolean(workspace.state.error)"
      :can-create-member="profileWritable && Boolean(workspace.state.book) && !workspace.state.busy && !workspace.state.pending && !workspace.state.pendingError"
      :create-member-hint="!standalone && !state.online ? '云账本记账和修改资料需联网；仍可查看已同步资料。' : ''"
      v-model:search-query="headerSearchQuery"
      @open-notices="noticesOpen = true"
      @create-member="openNewMember"
      @clear-search="clearSearch"
      @search="refreshSearch"
    />

    <FinancialConfirmation v-if="unlocked && !standalone" :workspace="workspace" :offline="!state.online" />
    <main id="main-content" tabindex="-1" ref="main" :class="{ 'access-screen': !unlocked }" class="cashier-content w-full max-w-4xl mx-auto space-y-3.5 flex-1 min-w-0">
      <p v-if="(unlocked || !state.ready) && (message || state.error)" class="book-panel book-alert" role="alert">{{ message || state.error }}</p>
      <div v-if="!state.ready" class="book-panel book-stack">
        <p role="status">正在读取设备授权…</p><button v-if="state.error" type="button" @click="start">重试</button>
      </div>
      <div v-else-if="!unlocked && state.user && !standalone && verifying" class="book-panel book-stack" role="status">
        正在恢复连接，核验设备授权…
      </div>
      <AccessPanel v-else-if="!unlocked" :section="standalone ? '本机离线收银' : '门店收银'">
        <p v-if="message || state.error" class="book-alert" role="alert">{{ message || state.error }}</p>
        <button v-if="state.restoreFailed && !state.user" type="button" class="book-primary" :disabled="accountBusy || state.busy" @click="retryRestore">重试恢复登录</button>
        <form v-if="!state.user" class="auth-panel book-panel book-stack bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200" @submit.prevent="signIn">
          <h2>{{ standalone ? '登录本地账号' : '登录门店账号' }}</h2>
          <label v-if="!standalone">服务器<input v-model.trim="origin" type="url" autocomplete="url" :readonly="Boolean(state.binding)" required></label>
          <label>账号<input v-model.trim="username" :placeholder="standalone ? '请输入本地账号' : '请输入门店账号'" autocomplete="username" autocapitalize="none" autocorrect="off" :spellcheck="false" required></label>
          <label>密码<PasswordField v-model="password" placeholder="请输入密码" autocomplete="current-password" :disabled="accountBusy || state.busy" required /></label>
          <button class="book-primary" type="submit" :disabled="accountBusy || state.busy">{{ accountBusy ? '正在登录…' : '登录' }}</button>
        </form>
        <div v-else class="auth-panel book-panel book-stack bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200">
          <h2>{{ standalone ? '本机授权待核验' : '设备授权待核验' }}</h2>
          <p role="status">{{ state.deviceAccess.reason }}</p>
          <button type="button" :disabled="accountBusy || state.busy" @click="resume">重新核验使用授权</button>
          <button type="button" :disabled="accountBusy || state.busy || workspace.state.busy" @click="signOut">{{ standalone ? '退出并续期 / 重新登录' : '退出并切换账号' }}</button>
        </div>
        <div v-if="state.binding?.mode !== 'cloud' && !state.user" class="auth-panel book-panel bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200">
          <OfflineActivation :state="state" :activate-offline="session.activateOffline" :copy-text="copyText" />
        </div>
      </AccessPanel>
      <template v-else>
        <NoticeCenter v-if="noticesOpen" :items="notices.items.value" @back="noticesOpen = false" @navigate="noticeAction" @act="noticeReceipt">
          <FinancialPendingList v-if="!standalone" :workspace="workspace" @view-ledger="viewFinancialLedger" />
        </NoticeCenter>
        <NoticeTicker v-else :items="notices.headerItems.value" @open="noticesOpen = true" />
        <div v-show="!noticesOpen" class="book-stack">
          <RelationalWorkbench ref="workbench" :workspace="workspace" :identity="identity" :owner="owner" :writable="canWrite"
            :profile-writable="profileWritable" :feature="feature" :announce="announce" :backup="standalone ? archive : null"
            :store-name="state.storeProfile.name" :member-notes-label="state.storeProfile.memberNotesLabel" :connection-label="connectionLabel" :online="state.online" :can-update="!standalone" :copy-text="copyText"
            v-model:search-query="headerSearchQuery" v-model:balance-filter="headerCustomerFilter" @backed-up="onBackedUp">
            <template #connection>
              <RelationalNativeSync v-if="workspace.state.book && !standalone" :workspace="workspace" :online="state.online" :owner="owner" @reconnect="resume" />
            </template>
            <template #account>
              <SettingsSyncStatus v-if="!standalone" class="mb-3" :workspace="workspace" :online="Boolean(state.online)" @sync="syncNow" />
              <section class="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-base font-black text-slate-900 m-0">账号与设备</h3>
                  <span class="px-2.5 py-0.5 rounded-full text-xs font-bold" :class="state.online ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'">
                    {{ standalone ? '独立离线账本' : state.online ? '云端已连接' : '离线只读' }}
                  </span>
                </div>
                <p class="text-xs text-slate-600 m-0">当前账号：<strong>{{ state.user.displayName }}</strong>（{{ owner ? '店主' : state.user.role === 'viewer' ? '只读账号' : '收银员' }}）</p>
                <div class="pt-2">
                  <label class="text-xs font-bold text-slate-500 block mb-1">设备标识</label>
                  <div class="flex items-center gap-2">
                    <input :value="state.deviceId" readonly class="text-xs font-mono p-2 bg-slate-50 border border-slate-200 rounded-xl flex-1 text-slate-700" />
                    <button type="button" @click="copyDevice" class="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold shrink-0 btn-press">复制</button>
                  </div>
                </div>
                <p v-if="state.deviceAccess.authorizedUntil" class="text-xs text-slate-500 m-0">授权有效期至：{{ formatDateTime(state.deviceAccess.authorizedUntil) }}</p>
                <button type="button" :disabled="accountBusy || state.busy || workspace.state.busy" @click="signOut" class="account-signout"><LogOut :size="18" aria-hidden="true" /><span>{{ accountBusy ? '正在退出…' : '退出登录 / 切换账号' }}</span></button>
                <p class="account-signout-hint">退出后可重新登录，本机账本与待同步记录会保留。</p>
                <button v-if="!standalone && state.online" type="button" :disabled="accountBusy || state.busy || workspace.state.busy" @click="signOutAll" class="account-signout"><LogOut :size="18" aria-hidden="true" /><span>退出所有设备</span></button>
                <p v-if="!standalone && state.online" class="account-signout-hint">手机丢失或怀疑账号被他人使用时，可联网撤销所有云端会话。{{ OFFLINE_ACCESS_NOTICE }}</p>
                <div class="pt-2 border-t border-slate-100">
                  <a v-if="!standalone && state.online" :href="state.serverUrl + '/admin/'" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-emerald-700 hover:text-emerald-800 block">
                    打开电脑端商家后台（员工、设备、审计和云端备份） ›
                  </a>
                </div>
              </section>
            </template>
            <template #store="{ setDirty }">
              <StoreSettings v-if="feature('settings')" :profile="state.storeProfile" :can-edit="owner && (standalone || state.online)" :readonly-reason="owner ? '连接服务器后可修改云端门店设置。' : '仅店主可以修改门店设置。'"
                :load-profile="session.loadStoreProfile" :save-profile="session.saveStoreProfile" @dirty-change="setDirty" />
            </template>
            <template #voice="{ active: voiceActive, setDirty }">
              <VoiceSettings v-if="feature('voice') && !standalone" :active="voiceActive" :api="session" :player="voice" :online="state.online" @reconnect="resume"
                :user="state.user" :server-url="state.serverUrl" :copy-text="copyText" :can-read-users="feature('staff')" @saved="voice.stop()" @dirty-change="setDirty" />
            </template>
            <template #update>
              <NativeUpdate v-if="!standalone" :api="updateApi" :origin="state.serverUrl" :can-check="state.online" :check-update="updateCheck.checkManually"
                :before-install="beforeInstall" :available-update="updateCheck.availableUpdate.value" :update-resume-token="foregroundToken"
                :auto-start-download="autoStartDownload" @auto-start-consumed="autoStartDownload = false" />
            </template>
          </RelationalWorkbench>
        </div>
      </template>
      <ConfirmModal :modal="confirmation" @cancel="finish(false)" @accept="finish(true)" />
    </main>
    <AppToast :text="toast" />
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { App as CapacitorApp } from '@capacitor/app';
import { LogOut } from 'lucide-vue-next';
import { createRelationalNativeSession, cloudDeviceBridge } from './relational-native-session.js';
import { createNativeWorkspace } from './relational-native-workspace.js';
import { createNativeArchiveController } from './relational-native-files.js';
import { createNativeUpdate } from './native-update.js';
import { DEFAULT_CLOUD_SERVER_URL } from './cloud-config.js';
import { allowsFeature } from './license-policy.js';
import { announceRelationalSale, businessDays, displayCents, todayBusiness } from './relational-presentation.js';
import { useNotices } from './composables/useNotices.js';
import { useAppUpdate } from './composables/useAppUpdate.js';
import { systemNotices, financialNotices } from './notices.js';
import { backupScopeKey, readLastBackup } from './backup-status.js';
import SettingsSyncStatus from './components/SettingsSyncStatus.vue';
import FinancialConfirmation from './components/FinancialConfirmation.vue';
import FinancialPendingList from './components/FinancialPendingList.vue';
import { VoicePlayer } from './voice-player.js';
import AppHeader from './components/AppHeader.vue';
import AccessPanel from './components/AccessPanel.vue';
import AppToast from './components/AppToast.vue';
import ConfirmModal from './components/ConfirmModal.vue';
import NoticeCenter from './components/NoticeCenter.vue';
import NoticeTicker from './components/NoticeTicker.vue';
import OfflineActivation from './components/OfflineActivation.vue';
import RelationalNativeSync from './components/RelationalNativeSync.vue';
import RelationalWorkbench from './components/RelationalWorkbench.vue';
import PasswordField from './components/PasswordField.vue';
import { useModalLayers } from './composables/useModalLayers.js';
import { useConfirm } from './composables/useConfirm.js';
import { LOGOUT_ALL_MESSAGE, OFFLINE_ACCESS_NOTICE } from './session-messages.js';
import { useToast } from './composables/useToast.js';
import { useGlobalShortcuts } from './composables/useGlobalShortcuts.js';
import { useKeyboardInset } from './composables/useKeyboardInset.js';
import { formatDateTime } from './utils/datetime.js';
// 只在设置子页里用到的大组件按需加载，缩短冷启动解析时间。
const NativeUpdate = defineAsyncComponent(() => import('./components/NativeUpdate.vue'));
const StoreSettings = defineAsyncComponent(() => import('./components/StoreSettings.vue'));
const VoiceSettings = defineAsyncComponent(() => import('./components/VoiceSettings.vue'));

const session = createRelationalNativeSession(), state = session.state;
const workspace = createNativeWorkspace(session), archive = createNativeArchiveController(workspace), updateApi = createNativeUpdate(session);
const standalone = computed(() => state.binding?.mode === 'standalone');
const connectionLabel = computed(() => state.user ? state.user.displayName + ' · ' +
  (!state.deviceAccess.allowed ? '授权待核验' : standalone.value ? '独立离线' : state.online ? '云端已连接' : '离线只读') : standalone.value ? '本地账号' : '门店账号');
const unlocked = computed(() => Boolean(state.user && state.deviceAccess.allowed));
const owner = computed(() => state.user?.role === 'owner');
const canWrite = computed(() => unlocked.value && state.user?.role !== 'viewer' && workspace.state.replicaReady && !workspace.state.blockedEpoch && !state.busy && (standalone.value || state.online));
const profileWritable = computed(() => canWrite.value && (standalone.value || state.online));
const identity = computed(() => JSON.stringify([state.user?.storeId, state.user?.id, state.generation]));
const feature = name => allowsFeature(state.deviceAccess.features, name);
const copyText = text => cloudDeviceBridge.copyText({ text });
const workbench = ref(null), main = ref(null), noticesOpen = ref(false), message = ref('');
const { toast, show: flash } = useToast();
const memberSearchQuery = ref(''), ledgerSearchQuery = ref('');
const headerSearchQuery = computed({ get: () => workbench.value?.activeTab === 'ledger' ? ledgerSearchQuery.value : memberSearchQuery.value, set: value => { if (workbench.value?.activeTab === 'ledger') ledgerSearchQuery.value = value; else memberSearchQuery.value = value; } });
const headerCustomerFilter = ref('all'), headerFilterOpen = ref(false);
const accountBusy = ref(false), origin = ref(DEFAULT_CLOUD_SERVER_URL), username = ref(''), password = ref('');
const foregroundToken = ref(0), autoStartDownload = ref(false);
const { confirmation, ask, finish } = useConfirm();
const { dismissTop } = useModalLayers({ onEscape: () => { if (closeTop()) backCount = 0; } });
useGlobalShortcuts();
useKeyboardInset();
const voice = new VoicePlayer({ api: session, context: () => identity.value,
  canBroadcast: () => unlocked.value && !standalone.value && state.online && feature('voice') });
const announce = (...values) => { if (voice.canBroadcast()) return announceRelationalSale(voice, ...values); };
// 交易播报被系统拦截（自动播放限制）时，店员听不到声音也不知道原因；其他失败仍只写日志。
const offVoiceFailure = voice.onFailure(detail => { if (detail.blocked) flash('语音被系统拦截，请到语音设置试听一次', 5000); });
const updateCheck = useAppUpdate({ state: computed(() => state), ready: computed(() => state.ready && !standalone.value), isNativeApp: true,
  canPrompt: computed(() => unlocked.value && !workspace.state.busy && !noticesOpen.value && !workbench.value?.hasOpenAction), check: updateApi.check,
  askConfirm: ask,
  onUpdate: () => openUpdate() });

const noticeState = computed(() => ({ ...state, locked: !unlocked.value,
  status: workspace.state.blockedEpoch || workspace.state.syncStatus === 'conflict' ? 'conflict' : '',
  pendingCount: workspace.state.pendingCount, syncStatus: workspace.state.syncStatus }));
const balances = shallowRef(null);
// 备份提醒（C-43）：只有独立离线账本的店主能打开“数据备份与恢复”，所以只在这种身份下提醒。
// 最近备份时间按与 RelationalBackup 相同的 scope 读取；有没有数据以经营报表里的会员总数为准（没有会员就不提醒）。
const lastBackupAt = ref(null);
function readBackup() {
  try { const scope = workspace.getScope?.(); lastBackupAt.value = scope ? readLastBackup(backupScopeKey(scope))?.at ?? null : null; }
  catch { lastBackupAt.value = null; }
}
function onBackedUp(record) { if (record?.at) lastBackupAt.value = record.at; else readBackup(); }
const backupReminder = computed(() => standalone.value && owner.value && unlocked.value
  ? { lastBackupAt: lastBackupAt.value, hasLedgerData: Number(balances.value?.memberCount) > 0 } : null);
const systemItems = computed(() => [...financialNotices(workspace.state.financialRows), ...systemNotices({ state: noticeState.value, storageError: workspace.state.error,
  relationalBalances: balances.value, debtVersion: JSON.stringify([workspace.state.book?.ledgerEpoch, balances.value?.debtCount, balances.value?.debtCents]),
  availableUpdate: updateCheck.availableUpdate.value, backup: backupReminder.value })]);
watch([identity, unlocked, () => workspace.state.revision], readBackup, { immediate: true });
const notices = useNotices({ state: noticeState, systemItems, ledgerReady: computed(() => Boolean(balances.value)) });
watch([identity, unlocked], () => { voice.stop(); password.value = ''; balances.value = null; noticesOpen.value = false; finish(false); });
watch(identity, () => { memberSearchQuery.value = ''; ledgerSearchQuery.value = ''; headerCustomerFilter.value = 'all'; headerFilterOpen.value = false; });
watch(() => [workspace.state.revision, identity.value, unlocked.value, feature('reports')], async (_, _old, onCleanup) => {
  if (!unlocked.value || !workspace.state.replicaReady || !feature('reports')) return;
  let live = true; onCleanup(() => { live = false; });
  const day = todayBusiness();
  try { const report = await workspace.read('reportBusiness', businessDays(day, day)); if (live) balances.value = report.balances; } catch {}
});
function noticeReceipt(item, action) { try { notices.act(item, action); } catch { flash('本机未能保存提醒状态'); } }
function noticeAction(action) {
  if (action === 'financial') { noticesOpen.value = true; return; }
  noticesOpen.value = false;
  if (action === 'update') openUpdate();
  else if (action === 'debt') workbench.value?.openMembers('debt');
  else if (action === 'backup-files' && standalone.value) workbench.value?.openBackup();
  else workbench.value?.openAccount();
}
function viewFinancialLedger(memberId, memberName) { noticesOpen.value = false; workbench.value?.openHistory(memberId, memberName); }
function focusMain() { main.value?.focus(); }
function openUpdate() { workbench.value?.openUpdate(); autoStartDownload.value = true; }
function openNewMember() { workbench.value?.openCreateMember(); }
async function refreshSearch() { await nextTick(); workbench.value?.search(); }
async function clearSearch() { headerSearchQuery.value = ''; await refreshSearch(); }
async function beforeInstall() {
  if (!unlocked.value || standalone.value || workspace.state.status !== 'ready' || workspace.state.busy) throw new Error('请先打开账本并完成当前操作');
  if (workspace.state.pendingCount && state.online) await workspace.sync();
  if (!unlocked.value || workspace.state.pendingCount || workspace.state.pending || workspace.state.pendingError || workspace.state.blockedEpoch) {
    throw new Error('请先核对账本和原待办，再安装更新');
  }
}
async function account(action) {
  if (accountBusy.value) return;
  accountBusy.value = true; message.value = '';
  try { await action(); } catch (error) { message.value = error.message; }
  finally { accountBusy.value = false; password.value = ''; }
}
function retryRestore() {
  return account(async () => {
    await session.retryRestore();
    if (live) await resume();
  });
}
function signIn() { return account(() => standalone.value ? session.loginOffline(username.value, password.value) : session.login(origin.value, username.value, password.value)); }
// 设置页还有未保存的修改时，先确认再退出（退出后工作区会重建，草稿会丢）。
const confirmLeave = async () => await workbench.value?.confirmDiscardAll?.() ?? true;
async function signOut() { if (!state.busy && !workspace.state.busy && await confirmLeave()) return account(session.logout); }
async function syncNow() { try { await workspace.sync(); } catch {} }
async function signOutAll() {
  if (state.busy || workspace.state.busy || !await confirmLeave()) return;
  if (await ask({ type: 'danger', title: '退出所有设备？', message: LOGOUT_ALL_MESSAGE, confirmText: '退出所有设备' })) return account(session.logoutAll);
}
async function copyDevice() { try { await copyText(state.deviceId); flash('设备标识已复制'); } catch (error) { message.value = error.message; } }

let live = true, timer, reconnecting, backCount = 0, backAt = 0;
const detach = [];
const verifying = ref(false);
let reconnectQueued = false;
async function resume() {
  if (reconnecting) return reconnecting;
  reconnecting = (async () => {
    if (!live) return;
    verifying.value = true;
    try {
      session.publishAccess();
      await session.heartbeat();
    } catch {
      // The session publishes the denial or the remaining offline grant.
    } finally { verifying.value = false; }
    if (!live) return;
    try {
      if (unlocked.value && !workspace.state.book && workspace.state.status !== 'loading') await workspace.connect();
      await workspace.sync();
      if (unlocked.value && !standalone.value && state.online && workspace.state.book) await workspace.financial.refresh();
    } catch {}
  })().finally(() => {
    reconnecting = null;
    if (live && reconnectQueued) {
      reconnectQueued = false;
      void resume();
    }
  });
  return reconnecting;
}
async function start() {
  try {
    await session.init(); if (!live) return;
    origin.value = state.serverUrl || DEFAULT_CLOUD_SERVER_URL;
    username.value = state.deviceAccess.localUsername || state.user?.username || '';
    await resume();
  } catch (error) { message.value = error.message; }
}
function onOffline() {
  reconnectQueued = false;
  session.publishAccess();
  void session.heartbeat().catch(() => {});
  voice.stop();
}
function onOnline() {
  if (reconnecting) reconnectQueued = true;
  else void resume();
}
function onForeground() { foregroundToken.value++; void resume().then(updateCheck.checkOnOpen); }
function closeTop() {
  if (dismissTop()) return true;
  if (workspace.state.financialReview) { if (!workspace.state.busy) workspace.financial.closeReview(); return true; }
  if (confirmation.value) { finish(false); return true; }
  if (headerFilterOpen.value) {
    headerFilterOpen.value = false;
    document.querySelector('.customer-filter-trigger')?.focus({ preventScroll: true });
    return true;
  }
  if (noticesOpen.value) { noticesOpen.value = false; return true; }
  return workbench.value?.goHome() ?? false;
}
function onKeyDown(event) {
  if (event.key === 'Escape' && closeTop()) { event.preventDefault(); backCount = 0; }
}
async function onBack() {
  if (closeTop()) { backCount = 0; return; }
  if (Date.now() - backAt > 2000) backCount = 0;
  backAt = Date.now(); backCount++;
  if (backCount >= 2) { backCount = 0; try { await CapacitorApp.exitApp(); } catch (error) { message.value = error.message; } }
  else flash('再按一次返回键退出应用', 2000);
}
function listen(event, handler) {
  void CapacitorApp.addListener(event, handler).then(listener => { if (live) detach.push(listener); else return listener.remove(); }).catch(() => {});
}
onMounted(() => {
  window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline);
  window.addEventListener('keydown', onKeyDown);
  listen('backButton', onBack);
  listen('appStateChange', ({ isActive }) => {
    if (isActive) onForeground();
    else { updateCheck.onBackground(); voice.stop(); void session.checkpoint().catch(() => {}); }
  });
  timer = setInterval(() => { if (document.visibilityState !== 'hidden') void resume(); }, 30000);
  void start();
});
onUnmounted(() => {
  live = false; finish(false); offVoiceFailure(); voice.stop(); clearInterval(timer);
  window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline);
  window.removeEventListener('keydown', onKeyDown);
  for (const listener of detach) void listener.remove();
  void workspace.dispose().catch(() => {});
});
</script>
