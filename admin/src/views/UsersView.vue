<template>
  <section class="space-y-4" aria-label="员工账号与权限管理">
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4 border-b border-slate-100 pb-3">
        <div>
          <h3 class="font-black text-slate-900 text-base flex items-center gap-2"><ShieldCheck :size="18" aria-hidden="true" /> 员工账号与权限管理</h3>
          <p class="text-xs text-slate-600 mt-0.5">停用账号或调整岗位后，该员工的云端会话立即失效。{{ OFFLINE_ACCESS_NOTICE }}</p>
        </div>
        <button type="button" @click="openAddUser"
          class="h-9 px-3.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black transition flex items-center gap-1">
          <UserPlus :size="14" aria-hidden="true" /> 开通新员工账号
        </button>
      </div>

      <form class="flex flex-wrap items-end gap-3 mb-3" role="search" aria-label="筛选员工" @submit.prevent>
        <label class="flex flex-col gap-1 text-xs font-bold text-slate-700 grow basis-56 max-w-sm">搜索员工
          <input v-model.trim="query" type="search" placeholder="姓名或登录用户名" class="h-9 px-3 border border-slate-300 rounded-lg text-xs font-medium bg-white" />
        </label>
        <label class="flex flex-col gap-1 text-xs font-bold text-slate-700">状态
          <select v-model="statusFilter" class="h-9 px-2 border border-slate-300 rounded-lg text-xs font-medium bg-white">
            <option value="all">全部</option><option value="active">正常在用</option><option value="inactive">已停用</option>
          </select>
        </label>
        <button type="button" class="h-9 px-3 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-50" :disabled="loading" @click="loadUsers">刷新</button>
      </form>

      <p v-if="listError" role="alert" class="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">{{ listError }}</p>
      <p v-if="notice" role="status" class="mb-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">{{ notice }}</p>

      <div v-if="loading && !users.length" class="text-center py-10 text-slate-600 text-sm" role="status">正在拉取员工权限列表...</div>
      <div v-else-if="users.length === 0 && !listError" class="text-center py-10 text-slate-600 text-sm">暂无其他员工账号</div>
      <div v-else-if="users.length" class="overflow-auto max-h-[calc(100vh-20rem)]">
        <table class="w-full text-left border-collapse text-sm min-w-[720px]">
          <caption class="sr-only">员工账号列表，共 {{ users.length }} 个账号，当前显示 {{ visible.length }} 个</caption>
          <thead class="sticky top-0 z-10">
            <tr class="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold text-xs">
              <th scope="col" class="py-3 px-4 font-bold bg-slate-50" :aria-sort="sortDir === 'asc' ? 'ascending' : 'descending'">
                <button type="button" class="inline-flex items-center gap-1 font-bold hover:text-emerald-800" @click="sortDir = sortDir === 'asc' ? 'desc' : 'asc'">
                  员工姓名 <component :is="sortDir === 'asc' ? ArrowUp : ArrowDown" :size="13" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" class="py-3 px-4 font-bold bg-slate-50">登录用户名</th>
              <th scope="col" class="py-3 px-4 font-bold bg-slate-50">岗位角色</th>
              <th scope="col" class="py-3 px-4 font-bold bg-slate-50">当前在用状态</th>
              <th scope="col" class="py-3 px-4 font-bold text-right bg-slate-50">权限管理</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 font-medium">
            <tr v-for="u in visible" :key="u.id" class="hover:bg-slate-50 focus-within:bg-slate-50 transition">
              <td class="py-3 px-4 font-black text-slate-900">
                {{ u.displayName }}<span v-if="isSelf(u)" class="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-bold">当前登录</span>
              </td>
              <td class="py-3 px-4 font-mono font-bold text-slate-700">{{ u.username }}</td>
              <td class="py-3 px-4">
                <select v-if="!isSelf(u) && !u.historicalOnly" :value="u.role" :aria-label="'修改 ' + u.displayName + ' 的岗位角色'" :disabled="busyId === u.id"
                  class="h-8 px-2 border border-slate-300 rounded-lg text-xs font-bold bg-white" @change="changeRole(u, $event)">
                  <option v-for="(label, value) in ROLE_LABELS" :key="value" :value="value">{{ label }}</option>
                </select>
                <span v-else class="px-2 py-0.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-800">{{ ROLE_LABELS[u.role] || u.role }}</span>
              </td>
              <td class="py-3 px-4">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold"
                  :class="u.active ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'">
                  <span class="w-1.5 h-1.5 rounded-full" :class="u.active ? 'bg-emerald-600' : 'bg-rose-600'" aria-hidden="true"></span>
                  <span>{{ u.active ? '正常在用' : '已停用' }}</span>
                </span>
              </td>
              <td class="py-3 px-4 text-right">
                <button v-if="!isSelf(u)" type="button" @click="toggleUserActive(u)" :disabled="busyId === u.id"
                  class="px-3 py-1 rounded-lg text-xs font-bold transition disabled:opacity-60"
                  :class="u.active ? 'bg-rose-50 text-rose-800 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'">
                  {{ u.active ? '停用账号' : '恢复启用' }}
                </button>
                <span v-else class="text-xs text-slate-600">不能操作自己的账号</span>
              </td>
            </tr>
            <tr v-if="!visible.length">
              <td colspan="5" class="text-center py-8 text-sm text-slate-600">没有符合条件的员工。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 开通新员工弹窗 -->
    <AdminModal v-if="showAddModal" title-id="add-user-title" described-by="add-user-hint" width="max-w-sm p-6" @close="closeAddUser">
      <form @submit.prevent="submitCreateUser" novalidate>
        <h3 id="add-user-title" class="text-lg font-black text-slate-900 mb-1">开通新员工账号</h3>
        <p id="add-user-hint" class="text-xs text-slate-600 mb-4">按 Esc 可关闭。创建后员工用该用户名和初始密码登录。</p>

        <div class="space-y-3">
          <div>
            <label for="new-user-name" class="block text-xs font-bold text-slate-700 mb-1">员工姓名 (显示名) *</label>
            <input id="new-user-name" v-model="newUserForm.displayName" type="text" maxlength="128" autocomplete="off" placeholder="如：李店员、王收银"
              class="w-full h-10 px-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold" />
          </div>
          <div>
            <label for="new-user-username" class="block text-xs font-bold text-slate-700 mb-1">登录用户名 *</label>
            <input id="new-user-username" v-model="newUserForm.username" type="text" maxlength="64" autocomplete="off" placeholder="如：clerk01" aria-describedby="new-user-username-hint"
              class="w-full h-10 px-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-bold" />
            <p id="new-user-username-hint" class="mt-1 text-xs text-slate-600">3–64 位英文、数字或 . _ @ -</p>
          </div>
          <div>
            <label for="new-user-password" class="block text-xs font-bold text-slate-700 mb-1">初始登录密码 *</label>
            <input id="new-user-password" v-model="newUserForm.password" type="password" autocomplete="new-password" placeholder="至少12位密码" aria-describedby="new-user-password-hint"
              class="w-full h-10 px-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold" />
            <p id="new-user-password-hint" class="mt-1 text-xs" :class="passwordLength && !passwordOk ? 'text-rose-700 font-bold' : 'text-slate-600'">
              12–128 位<template v-if="passwordLength">，当前 {{ passwordLength }} 位</template>
            </p>
          </div>
          <div>
            <label for="new-user-role" class="block text-xs font-bold text-slate-700 mb-1">岗位角色 *</label>
            <select id="new-user-role" v-model="newUserForm.role" class="w-full h-10 px-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold">
              <option value="clerk">收银 / 店员 (日常开单、扣款、充值)</option>
              <option value="viewer">外部审计员 (只读查看流水与报表)</option>
              <option value="owner">店主 (全权管理、批量导入、员工管理)</option>
            </select>
          </div>
        </div>

        <div v-if="modalError" role="alert" class="mt-3 p-2 bg-rose-50 text-rose-800 text-xs font-bold rounded-lg">{{ modalError }}</div>

        <div class="mt-6 flex gap-2.5">
          <button type="button" @click="closeAddUser" class="flex-1 h-11 rounded-xl bg-slate-100 text-slate-800 font-bold text-sm hover:bg-slate-200">取消</button>
          <button type="submit" :disabled="!canSubmit || isSubmitting" class="flex-1 h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm disabled:opacity-50">
            {{ isSubmitting ? '开通中...' : '确认开通' }}
          </button>
        </div>
      </form>
    </AdminModal>
  </section>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue';
import { ArrowDown, ArrowUp, ShieldCheck, UserPlus } from 'lucide-vue-next';
import { adminApi } from '../api/session.js';
import AdminModal from '../components/AdminModal.vue';
import { useSessionConfirm } from '../utils/dialogs.js';
import { OFFLINE_ACCESS_NOTICE } from '../../../src/session-messages.js';

const confirmDialog = useSessionConfirm(adminApi);

const ROLE_LABELS = { owner: '店主 (完全权限)', clerk: '收银 / 店员', viewer: '外部审计员 (只读)' };
const USERNAME = /^[a-zA-Z0-9_.@-]{3,64}$/;
const users = ref([]);
const loading = ref(false);
const listError = ref('');
const notice = ref('');
const busyId = ref('');
const query = ref('');
const statusFilter = ref('all');
const sortDir = ref('asc');
const showAddModal = ref(false);
const isSubmitting = ref(false);
const modalError = ref('');

const newUserForm = ref({ displayName: '', username: '', password: '', role: 'clerk' });
const passwordLength = computed(() => newUserForm.value.password.length);
const passwordOk = computed(() => passwordLength.value >= 12 && passwordLength.value <= 128);
const canSubmit = computed(() => Boolean(newUserForm.value.displayName.trim() && newUserForm.value.username.trim() && newUserForm.value.password));
const isSelf = u => u.id === adminApi.user.value?.id;
const visible = computed(() => {
  const q = query.value.toLowerCase(), sign = sortDir.value === 'asc' ? 1 : -1;
  return users.value
    .filter(u => (statusFilter.value === 'all' || (statusFilter.value === 'active') === Boolean(u.active))
      && (!q || String(u.displayName).toLowerCase().includes(q) || String(u.username).toLowerCase().includes(q)))
    .slice().sort((a, b) => sign * String(a.displayName).localeCompare(String(b.displayName), 'zh-CN'));
});

async function loadUsers() {
  loading.value = true; listError.value = '';
  try {
    users.value = await adminApi.getUsers();
  } catch (err) {
    listError.value = '加载员工权限失败：' + err.message;
  } finally {
    loading.value = false;
  }
}

function openAddUser() {
  newUserForm.value = { displayName: '', username: '', password: '', role: 'clerk' };
  modalError.value = '';
  showAddModal.value = true;
}
function closeAddUser() { if (!isSubmitting.value) showAddModal.value = false; }

async function submitCreateUser() {
  if (isSubmitting.value || !canSubmit.value) return;
  const form = { ...newUserForm.value }, username = form.username.trim();
  modalError.value = '';
  if (!USERNAME.test(username)) { modalError.value = '登录用户名须为 3–64 位英文、数字或 . _ @ -'; return; }
  if (!passwordOk.value) { modalError.value = '初始密码须为 12–128 位'; return; }
  if (form.role === 'owner' && !await confirmDialog({ title: '创建店主账号', danger: true, confirmText: '确认创建店主',
    message: `「${form.displayName.trim()}」将拥有全部权限：批量导入、员工管理、设备授权、备份与恢复。确定创建店主账号吗？` })) return;
  isSubmitting.value = true;
  try {
    await adminApi.createUser({ displayName: form.displayName.trim(), username, password: form.password, role: form.role });
    showAddModal.value = false; notice.value = `已开通账号「${username}」。`;
    await loadUsers();
  } catch (err) {
    modalError.value = err.message || '开通账号失败';
  } finally {
    isSubmitting.value = false;
  }
}

async function update(u, payload, success) {
  busyId.value = u.id; listError.value = ''; notice.value = '';
  try { await adminApi.updateUser(u.id, payload); notice.value = success; await loadUsers(); }
  catch (err) { listError.value = '操作失败：' + err.message; }
  finally { busyId.value = ''; }
}

async function toggleUserActive(u) {
  if (isSelf(u)) return;
  const disabling = u.active;
  if (!await confirmDialog({ title: disabling ? '停用员工账号' : '恢复启用账号', danger: disabling, confirmText: disabling ? '确认停用' : '确认启用',
    message: `确定要${disabling ? '停用' : '启用'}员工 [${u.displayName}] 的账号吗？` + (disabling ? '\n停用后该员工的云端会话立即失效。' + OFFLINE_ACCESS_NOTICE : '') })) return;
  await update(u, { role: u.role, active: !u.active }, `已${disabling ? '停用' : '启用'}「${u.displayName}」。`);
}

async function changeRole(u, event) {
  const role = event.target.value;
  if (role === u.role) return;
  const ok = await confirmDialog({ title: '修改岗位角色', danger: role === 'owner', confirmText: '确认修改',
    message: `将 [${u.displayName}] 的岗位由「${ROLE_LABELS[u.role]}」改为「${ROLE_LABELS[role]}」？` + (role === 'owner' ? '\n店主拥有全部权限，请谨慎授予。' : '') + '\n修改后该员工需要重新登录。' });
  if (!ok) { event.target.value = u.role; return; }
  await update(u, { role, active: u.active }, `已将「${u.displayName}」改为${ROLE_LABELS[role]}。`);
}

onMounted(() => {
  loadUsers();
});
</script>
