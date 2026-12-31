<template>
  <div class="app-shell flex flex-col min-h-screen bg-slate-100/90 text-slate-900 max-w-full overflow-x-clip" :class="{ 'has-app-navigation': user && !locked }">
    <a class="skip-link" href="#main-content" @click.prevent="focusMain">跳到主要内容</a>
    <!-- 顶部状态栏与大搜索框 (AppHeader 经典复刻) -->
    <AppHeader
      v-if="user && !locked"
      :active-tab="workbench?.activeTab || 'members'"
      :ledger-view="workbench?.ledgerView || 'summary'"
      :notices="financialItems"
      @open-notices="noticesOpen = true"
      :show-create-member="writable && feature('members')"
      v-model:customer-filter="headerCustomerFilter"
      v-model:filter-open="headerFilterOpen"
      :store-name="adminApi.storeProfile.value?.name || '我的门店'"
      :connection-label="user ? user.displayName + ' · 网页收银' : '门店账号'"
      :cloud-locked="!user || locked"
      :cloud-online="online"
      :has-storage-error="Boolean(workspace.state.error)"
      :can-create-member="writable && Boolean(workspace.state.book) && !workspace.state.busy && !workspace.state.pending && !workspace.state.pendingError"
      v-model:search-query="headerSearchQuery"
      @create-member="openNewMember"
      @clear-search="clearSearch"
      @search="refreshSearch"
    />

    <FinancialConfirmation v-if="user && !locked" :workspace="workspace" :offline="!online" />
    <main id="main-content" tabindex="-1" ref="main" :class="{ 'access-screen': !user || locked }" class="cashier-content w-full max-w-4xl mx-auto space-y-3.5 flex-1 min-w-0">
      <NoticeCenter v-if="user && !locked && noticesOpen" :items="financialItems" @back="noticesOpen = false" @navigate="noticesOpen = true">
        <FinancialPendingList :workspace="workspace" @view-ledger="viewFinancialLedger" />
      </NoticeCenter>
      <p v-if="!online && user && !locked" class="book-panel book-alert" role="status">网络已断开，暂不能扣款、充值或修改资料。联网后请先核对未确认的原单。</p>
      <p v-if="notice && user && !locked" class="book-panel book-alert" role="alert">{{ notice }}</p>
      <AccessPanel v-if="!user || locked" section="门店收银">
        <form class="auth-panel book-panel book-stack bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200" @submit.prevent="signIn">
          <h2>{{ locked ? '收银工作台已锁屏' : '登录门店账号' }}</h2>
          <p v-if="locked" class="text-sm text-slate-600">{{ adminApi.storeProfile.value?.name }} · {{ user.displayName }}</p>
          <label v-if="!locked">登录账号<input v-model.trim="username" placeholder="请输入门店账号" autocomplete="username" autocapitalize="none" autocorrect="off" :spellcheck="false" required></label>
          <label>密码<PasswordField v-model="password" placeholder="请输入密码" autocomplete="current-password" :disabled="busy" required /></label>
          <p v-if="notice" class="book-alert text-sm" role="alert">{{ notice }}</p>
          <div class="book-actions">
            <button class="book-primary" type="submit" :disabled="busy">{{ busy ? (locked ? '正在解锁…' : '正在登录…') : locked ? '解锁' : '登录' }}</button>
            <button v-if="locked" type="button" :disabled="busy" @click="signOut">切换账号</button>
          </div>
        </form>
        <p v-if="!locked" class="access-links">需要管理门店？<a href="/admin/">进入商家后台</a></p>
      </AccessPanel>
      <RelationalWorkbench v-else v-show="!noticesOpen" ref="workbench" :workspace="workspace" :owner="owner" :writable="writable" :profile-writable="writable"
        :feature="feature" :identity="identity" :announce="announce" :backup="archive"
        :store-name="adminApi.storeProfile.value?.name || '我的门店'" :member-notes-label="adminApi.storeProfile.value?.memberNotesLabel" :connection-label="user.displayName + ' · 网页收银'" :online="online" :copy-text="copyText"
        v-model:search-query="headerSearchQuery" v-model:balance-filter="headerCustomerFilter">
        <template #account>
          <div class="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <h2 class="text-base font-black text-slate-900 m-0">账号与连接</h2>
                <p class="text-xs text-slate-500 m-0 mt-0.5">当前登录账号：<strong class="text-slate-800">{{ user.displayName }}</strong>（{{ user.role === 'owner' ? '店主' : user.role === 'viewer' ? '只读账号' : '收银员' }}）</p>
              </div>
            </div>
            <p class="text-xs text-slate-600 m-0 pt-2 border-t border-slate-100">网页在线版实时连接云端数据库，数据自动持久化入库。</p>
            <button type="button" @click="signOut" :disabled="busy || workspace.state.busy" class="account-signout"><LogOut :size="18" aria-hidden="true" /><span>{{ busy ? '正在退出…' : '退出登录 / 切换账号' }}</span></button>
            <button type="button" @click="signOutAll" :disabled="busy || workspace.state.busy" class="account-signout"><LogOut :size="18" aria-hidden="true" /><span>退出所有设备</span></button>
            <p class="account-signout-hint">手机丢失或怀疑账号被他人使用时，可撤销所有云端会话。{{ OFFLINE_ACCESS_NOTICE }}</p>
            <div class="pt-2">
              <a href="/admin/" target="_blank" class="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800">
                打开电脑端商家管理后台（管理设备、员工与高级报表） ›
              </a>
            </div>
          </div>
        </template>
        <template #store="{ setDirty }">
          <StoreSettings v-if="feature('settings')" :profile="adminApi.storeProfile.value" :can-edit="owner && online"
            :readonly-reason="owner ? '连接服务器后可修改云端门店设置。' : '仅店主可以修改门店设置。'"
            :load-profile="loadStoreProfile" :save-profile="saveStoreProfile" @dirty-change="setDirty" />
        </template>
        <template #voice="{ active: voiceActive, setDirty }">
          <VoiceSettings v-if="feature('voice')" :key="[user.id, user.role].join(':')" :active="voiceActive" :api="adminApi" :player="voicePlayer" :user="user"
            :online="online" :can-read-users="feature('staff')" :copy-text="copyText" @reconnect="reconnect" @dirty-change="setDirty" />
        </template>
      </RelationalWorkbench>
      <ConfirmModal :modal="confirmation" @cancel="finish(false)" @accept="finish(true)" />
    </main>
    <AppToast :text="toast" />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { LogOut } from 'lucide-vue-next';
import { adminApi } from '../admin/src/api/session.js';
import { voicePlayer } from '../admin/src/utils/voice-player.js';
import StoreSettings from './components/StoreSettings.vue';
import VoiceSettings from './components/VoiceSettings.vue';
import AppHeader from './components/AppHeader.vue';
import AccessPanel from './components/AccessPanel.vue';
import ConfirmModal from './components/ConfirmModal.vue';
import AppToast from './components/AppToast.vue';
import RelationalWorkbench from './components/RelationalWorkbench.vue';
import { createOnlineWorkspace } from './relational-online-workspace.js';
import { createServerArchiveFiles } from './relational-server-files.js';
import { allowsFeature } from './license-policy.js';
import { announceRelationalSale } from './relational-presentation.js';
import PasswordField from './components/PasswordField.vue';
import { useModalLayers } from './composables/useModalLayers.js';
import { useConfirm } from './composables/useConfirm.js';
import { LOGOUT_ALL_MESSAGE, OFFLINE_ACCESS_NOTICE } from './session-messages.js';
import { useToast } from './composables/useToast.js';
import { useBrowserHistory, routeTitle } from './composables/useBrowserHistory.js';
import { useGlobalShortcuts } from './composables/useGlobalShortcuts.js';
import { useKeyboardInset } from './composables/useKeyboardInset.js';
import FinancialConfirmation from './components/FinancialConfirmation.vue';
import FinancialPendingList from './components/FinancialPendingList.vue';
import NoticeCenter from './components/NoticeCenter.vue';
import { financialNotices } from './notices.js';

const workspace = createOnlineWorkspace(adminApi), archive = createServerArchiveFiles({ workspace, api: adminApi });
const noticesOpen = ref(false), financialItems = computed(() => financialNotices(workspace.state.financialRows));
const user = adminApi.user, locked = adminApi.isLocked;
const owner = computed(() => user.value?.role === 'owner');
const identity = computed(() => JSON.stringify([user.value?.storeId, user.value?.id, user.value?.role]));
const feature = name => !adminApi.entitlements.value || allowsFeature(adminApi.entitlements.value.features, name);
const username = ref(''), password = ref(''), notice = ref(''), busy = ref(false), workbench = ref(null), main = ref(null);
// 浏览器是否联网：影响语音设置的离线面板和门店设置的只读提示，与原生端口径一致。
const online = ref(globalThis.navigator?.onLine !== false);
const writable = computed(() => Boolean(online.value && user.value && user.value.role !== 'viewer'));
const memberSearchQuery = ref(''), ledgerSearchQuery = ref('');
const headerSearchQuery = computed({ get: () => workbench.value?.activeTab === 'ledger' ? ledgerSearchQuery.value : memberSearchQuery.value, set: value => { if (workbench.value?.activeTab === 'ledger') ledgerSearchQuery.value = value; else memberSearchQuery.value = value; } });
const headerCustomerFilter = ref('all'), headerFilterOpen = ref(false);
const { confirmation, ask, finish } = useConfirm();
const { toast, show: flash } = useToast();
// 与原生端一致的“从最上层逐级返回”：最上层弹层（含各组件自己的确认框）→ 资金核对 → 确认框 → 筛选菜单 → 提醒中心 → 工作台层级。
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
const { dismissTop } = useModalLayers({ onEscape: closeTop });
// 交易播报被浏览器拦截（自动播放限制）时给出提示；其他失败仍只写日志。
const offVoiceFailure = voicePlayer.onFailure(detail => { if (detail.blocked) flash('语音被浏览器拦截，请到语音设置试听一次', 5000); });
// 浏览器地址栏（#/members、#/ledger/…、#/settings/…）：后退、刷新、收藏可用，标题随页面变化。
useBrowserHistory({
  route: () => workbench.value ? { page: workbench.value.activeTab, ledgerView: workbench.value.ledgerView, settingsSubTab: workbench.value.settingsSubTab } : null,
  apply: route => workbench.value?.navigate(route),
  title: route => routeTitle(route, adminApi.storeProfile.value?.name)
});
useGlobalShortcuts();
useKeyboardInset();
const copyText = text => {
  if (!globalThis.navigator?.clipboard?.writeText) throw new Error('暂时无法复制，请使用可复制的文字核对。');
  return navigator.clipboard.writeText(text);
};
const loadStoreProfile = () => adminApi.loadStoreProfile();
const saveStoreProfile = (profile, version) => adminApi.saveStoreProfile(profile, version);
const announce = (...args) => { if (feature('voice')) return announceRelationalSale(voicePlayer, ...args); };
function openNewMember() { workbench.value?.openCreateMember(); }
function viewFinancialLedger(memberId, memberName) { noticesOpen.value = false; workbench.value?.openHistory(memberId, memberName); }
async function refreshSearch() { await nextTick(); workbench.value?.search(); }
async function clearSearch() { headerSearchQuery.value = ''; await refreshSearch(); }
function focusMain() { main.value?.focus({ preventScroll: false }); }
function reconnect() { online.value = globalThis.navigator?.onLine !== false; void workspace.connect(); }
// Continuous cashier activity may pause the idle timer; a shared lock still
// requires the current account's password.
const keepActive = () => {
  if (user.value) adminApi.recordActivity();
};
const goOnline = () => { online.value = true; };
const goOffline = () => { online.value = false; };
function onKeyDown(event) {
  if (event.key === 'Escape' && !event.defaultPrevented && closeTop()) event.preventDefault();
}
watch([identity, locked], () => { password.value = ''; notice.value = ''; noticesOpen.value = false; voicePlayer.stop(); finish(false); }, { flush: 'sync' });
watch(identity, () => { memberSearchQuery.value = ''; ledgerSearchQuery.value = ''; headerCustomerFilter.value = 'all'; headerFilterOpen.value = false; });
onMounted(() => {
  adminApi.setAutoLock(false);
  window.addEventListener('focus', keepActive);
  document.addEventListener('visibilitychange', keepActive);
  window.addEventListener('touchstart', keepActive, { passive: true });
  window.addEventListener('online', goOnline);
  window.addEventListener('offline', goOffline);
  window.addEventListener('keydown', onKeyDown);
  if (user.value && !locked.value) void workspace.connect();
});
onUnmounted(() => {
  adminApi.setAutoLock(true);
  window.removeEventListener('focus', keepActive);
  document.removeEventListener('visibilitychange', keepActive);
  window.removeEventListener('touchstart', keepActive);
  window.removeEventListener('online', goOnline);
  window.removeEventListener('offline', goOffline);
  window.removeEventListener('keydown', onKeyDown);
  offVoiceFailure();
  voicePlayer.stop();
  workspace.dispose();
});
async function signIn() {
  if (busy.value || !password.value) return;
  busy.value = true; notice.value = '';
  try { await adminApi.login(locked.value ? user.value.username : username.value, password.value); }
  catch (error) { notice.value = error.message; }
  finally { busy.value = false; password.value = ''; }
}
// 设置页还有未保存的修改时，先确认再退出（退出后工作区会卸载，草稿会丢）。
const confirmLeave = async () => await workbench.value?.confirmDiscardAll?.() ?? true;
async function signOutAll() {
  if (busy.value || workspace.state.busy || !await confirmLeave()) return;
  const accepted = await ask({ type: 'danger', title: '退出所有设备？', message: LOGOUT_ALL_MESSAGE, confirmText: '退出所有设备' });
  if (!accepted || busy.value || workspace.state.busy) return;
  busy.value = true; notice.value = '';
  try { await adminApi.logoutAll(); }
  catch (error) { notice.value = '未能退出所有设备：' + error.message; }
  finally { busy.value = false; }
}
async function signOut() {
  if (busy.value || workspace.state.busy || !await confirmLeave()) return;
  busy.value = true; notice.value = '';
  try { await adminApi.logout(); }
  catch (error) { notice.value = '本机已退出，云端会话撤销未确认：' + error.message; }
  finally { busy.value = false; }
}
</script>
