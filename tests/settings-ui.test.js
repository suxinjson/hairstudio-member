import test, { before, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { vueUi } from './helpers/vue-ui.mjs';

let ui, Voice, Configuration, Store, Backup, Sync, SyncStatus, reactive;
before(async t => {
  ui = await vueUi(t);
  ({ reactive } = await import('vue'));
  Voice = await ui.component(new URL('../src/components/VoiceSettings.vue', import.meta.url));
  Configuration = await ui.component(new URL('../src/components/RelationalConfiguration.vue', import.meta.url));
  Store = await ui.component(new URL('../src/components/StoreSettings.vue', import.meta.url));
  Backup = await ui.component(new URL('../src/components/RelationalBackup.vue', import.meta.url));
  Sync = await ui.component(new URL('../src/components/RelationalNativeSync.vue', import.meta.url));
  SyncStatus = await ui.component(new URL('../src/components/SettingsSyncStatus.vue', import.meta.url));
});
beforeEach(() => { localStorage.clear(); globalThis.confirm = () => { throw new Error('不应再使用原生 confirm()'); }; });
afterEach(() => ui.unmount());
async function settle() { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); await ui.nextTick(); } }
const text = () => document.body.textContent;
const has = value => text().includes(value);
const click = async label => { ui.button(label).click(); await settle(); };

function voiceFixture(overrides = {}) {
  const calls = [];
  return { calls, user: { role: 'owner' },
    api: { getVoiceConfig: async () => ({ version: 0, provider: 'fish_audio', voiceId: '', hasApiKey: true, enabled: false, aligenie: { hasToken: true }, ...overrides }), getUsers: async () => [],
      async saveVoiceConfig(config, version) { calls.push({ config, version }); return { ...config, version: version + 1, hasApiKey: true }; } },
    player: { preparePlayback() {}, stop() { calls.push('stop'); }, stopPreview() { calls.push('stopPreview'); }, async queueSpeak() {} } };
}

test('voice master switch is marked unsaved until saved, and the save result stays next to the button', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = voiceFixture();
  await ui.mount(Voice, f); await settle();
  assert.equal(has('未保存'), false);
  await click('播报总开关');
  assert.ok(has('未保存')); assert.ok(has('已保存的状态是“已停用”'));
  await click('保存播报配置');
  t.mock.timers.tick(30000); await settle();
  assert.equal(has('已保存的状态是'), false);
  const bar = document.querySelector('.settings-savebar');
  assert.ok(bar.textContent.includes('语音播报配置已成功保存'), '成功提示应在保存栏内并持续显示');
  assert.equal(bar.querySelector('[role="status"]').textContent.includes('语音播报配置已成功保存'), true);
  bar.querySelector('[aria-label="关闭提示"]').click(); await settle();
  assert.equal(has('语音播报配置已成功保存'), false);
});

test('a failed voice save keeps an alert in the save bar until it is dismissed', async () => {
  const f = voiceFixture(); f.api.saveVoiceConfig = async () => { throw new Error('服务器拒绝'); };
  await ui.mount(Voice, f); await settle();
  await click('保存播报配置');
  const alert = document.querySelector('.settings-savebar [role="alert"]');
  assert.ok(alert && alert.textContent.includes('保存配置失败: 服务器拒绝'));
});

test('provider cards are keyboard-operable radios and switching providers keeps each provider draft', async () => {
  const f = voiceFixture();
  await ui.mount(Voice, f); await settle();
  const group = document.querySelector('[role="radiogroup"]'); assert.ok(group);
  const radios = () => [...group.querySelectorAll('button[role="radio"]')];
  assert.equal(radios().length, 3); assert.ok(radios().every(el => el.tagName === 'BUTTON'));
  assert.deepEqual(radios().map(el => el.getAttribute('aria-checked')), ['false', 'true', 'false']);
  await ui.input('[aria-label="语音服务密钥"]', 'fish-draft-secret');
  radios()[0].click(); await settle();
  assert.equal(document.querySelector('[aria-label="语音服务密钥"]').value, '');
  assert.equal(radios()[0].getAttribute('aria-checked'), 'true');
  radios()[1].click(); await settle();
  assert.equal(document.querySelector('[aria-label="语音服务密钥"]').value, 'fish-draft-secret');
});

test('arrow keys move the provider radio selection', async () => {
  const f = voiceFixture();
  await ui.mount(Voice, f); await settle();
  const group = document.querySelector('[role="radiogroup"]'), checked = () => [...group.querySelectorAll('[role="radio"]')].findIndex(el => el.getAttribute('aria-checked') === 'true');
  assert.equal(checked(), 1);
  group.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await settle();
  assert.equal(checked(), 2);
  group.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); await settle();
  assert.equal(checked(), 1);
  assert.deepEqual([...group.querySelectorAll('[role="radio"]')].map(el => el.tabIndex), [-1, 0, -1]);
});

test('non-owner voice view hides advanced technical blocks and has no save bar', async () => {
  const f = voiceFixture(); f.user = { role: 'clerk' };
  await ui.mount(Voice, f); await settle();
  assert.equal(document.querySelectorAll('.voice-advanced').length, 0);
  assert.equal(document.querySelector('.settings-savebar'), null);
  assert.ok(has('仅支持查看与播放已启用的播报'));
});

test('replacing an existing signing secret asks in-app first and keeps the old draft when declined', async () => {
  const f = voiceFixture();
  await ui.mount(Voice, f); await settle();
  await click('生成新签名密钥');
  const dialog = document.querySelector('[role="alertdialog"]');
  assert.ok(dialog && dialog.textContent.includes('更换签名密钥？'));
  await click('先不换');
  assert.equal(document.querySelector('[aria-label="天猫精灵签名密钥"]').value, '');
  await click('生成新签名密钥'); await click('生成新密钥');
  assert.match(document.querySelector('[aria-label="天猫精灵签名密钥"]').value, /^[a-f0-9]{64}$/);
});

test('leaving the voice page stops only the preview and reports dirty state to the shell', async () => {
  const f = voiceFixture(), events = [];
  await ui.mount(Voice, { ...f, onDirtyChange: value => events.push(value) }); await settle();
  await click('播报总开关');
  assert.deepEqual(events, [true]);
  ui.unmount(); await settle();
  assert.ok(f.calls.includes('stopPreview')); assert.equal(f.calls.includes('stop'), false);
  assert.deepEqual(events, [true, false]);
});

function workspaceFixture(extra = {}) {
  const reads = [], writes = [];
  const config = { version: '1', services: [{ id: 's1', name: '剪发', priceCents: '5000' }, { id: 's2', name: '染发', priceCents: '20000' }], rechargePlans: [], rechargeSettings: { giftEnabled: false, giftRateBasisPoints: 0 } };
  return { reads, writes, workspace: { state: reactive({ book: { ledgerEpoch: 'e' }, busy: false, pending: null, pendingError: '' }), getScope: () => ({ storeId: 's' }),
    async read(method) { reads.push(method); return structuredClone(config); },
    async submit(kind, draft) { writes.push(draft); return { ...draft.data, version: '2' }; }, ...extra } };
}

test('service removal can be undone and a clean reload needs no confirmation', async () => {
  const f = workspaceFixture();
  await ui.mount(Configuration, { workspace: f.workspace, owner: true }); await settle();
  assert.equal(document.querySelectorAll('input[id^="service-name-"]').length, 2);
  await click('移除服务项目：剪发');
  assert.equal(document.querySelectorAll('input[id^="service-name-"]').length, 1);
  assert.ok(has('已移除“剪发”'));
  await click('撤销');
  assert.deepEqual([...document.querySelectorAll('input[id^="service-name-"]')].map(el => el.value), ['剪发', '染发']);
  await click('重读配置');
  assert.equal(document.querySelector('[role="alertdialog"]'), null);
  assert.equal(f.reads.length, 2);
});

test('a dirty configuration reload asks in-app and declining keeps the edits', async () => {
  const f = workspaceFixture();
  await ui.mount(Configuration, { workspace: f.workspace, owner: true }); await settle();
  await ui.input('input[id^="service-name-"]', '新名字');
  await click('重读配置');
  assert.ok(document.querySelector('[role="alertdialog"]').textContent.includes('放弃未保存的修改？'));
  await click('继续编辑');
  assert.equal(f.reads.length, 1);
  assert.equal(document.querySelector('input[id^="service-name-"]').value, '新名字');
  await click('重读配置'); await click('放弃修改并重读');
  assert.equal(f.reads.length, 2);
  assert.equal(document.querySelector('input[id^="service-name-"]').value, '剪发');
});

test('configuration save feedback sits in the save bar and a blocked save explains why', async () => {
  const f = workspaceFixture();
  await ui.mount(Configuration, { workspace: f.workspace, owner: true }); await settle();
  await ui.input('input[id^="service-name-"]', '新剪发');
  await click('保存配置');
  assert.equal(f.writes.length, 1);
  assert.ok(document.querySelector('.settings-savebar').textContent.includes('已保存，新开单立即生效'));
  assert.equal(has('数据库'), false);
  f.workspace.state.pending = { id: 'x' }; await settle();
  assert.ok(document.querySelector('.settings-savebar').textContent.includes('有尚未确认的原单'));
  assert.equal(document.querySelector('button[type=submit]').disabled, true);
});

test('non-owner configuration explains why it is read-only', async () => {
  const f = workspaceFixture();
  await ui.mount(Configuration, { workspace: f.workspace, owner: false }); await settle();
  assert.ok(has('当前只能查看'));
  assert.equal(document.querySelector('.settings-savebar'), null);
  await ui.mount(Configuration, { workspace: f.workspace, owner: false, readonlyReason: '请连接服务器后修改。' }); await settle();
  assert.ok(has('请连接服务器后修改。'));
});

test('store settings show read-only reasons, keep save feedback in the bar and confirm before discarding edits', async () => {
  const saves = [];
  const props = { profile: { name: '旧门店', version: 1 }, canEdit: true, saveProfile: async (value, version) => { saves.push(version); return { ...value, version: 2 }; }, loadProfile: async () => ({ name: '云端门店', version: 3 }) };
  await ui.mount(Store, props); await settle();
  await ui.input('input[maxlength="128"]', '草稿门店');
  await click('重新加载');
  assert.ok(document.querySelector('[role="alertdialog"]').textContent.includes('放弃未保存的修改？'));
  await click('继续编辑');
  assert.equal(document.querySelector('input[maxlength="128"]').value, '草稿门店');
  await click('保存门店设置');
  assert.deepEqual(saves, [1]);
  assert.ok(document.querySelector('.settings-savebar [role="status"]').textContent.includes('门店设置已保存'));
  await ui.mount(Store, { ...props, canEdit: false, readonlyReason: '连接服务器后可修改云端门店设置。' }); await settle();
  assert.ok(has('连接服务器后可修改云端门店设置。'));
  assert.equal(document.querySelector('input[maxlength="128"]').matches(':disabled'), true);
});

function backupFixture(overrides = {}) {
  const calls = [];
  const controller = { canSave: true, native: true, calls, pending: () => null, forgetPreview() {},
    async save() { calls.push('save'); return { status: 'saved-verified', fileName: 'member-book.json', byteLength: 1234, contextChanged: false }; },
    async chooseRestore() { calls.push('choose'); return { status: 'preview', taskId: 'task-1', memberCount: 12, entryCount: 34, fileName: 'old.json', sourceDigest: 'abcdef' }; },
    async restore(id) { calls.push('restore:' + id); return { status: 'restored', memberCount: 12, entryCount: 34 }; }, ...overrides };
  const workspace = { state: reactive({ pending: null, pendingError: '', busy: false }), getScope: () => ({ storeId: 'store-1', deviceId: 'device-1' }), connect: async () => { calls.push('connect'); } };
  return { controller, workspace, calls };
}

test('backup shows the last backup time and records only a verified export', async () => {
  const f = backupFixture();
  const backedUp = [];
  await ui.mount(Backup, { controller: f.controller, workspace: f.workspace, onBackedUp: record => backedUp.push(record) }); await settle();
  assert.ok(has('上次备份：还没有备份记录')); assert.ok(has('建议现在备份'));
  await click('导出并核验外部文件');
  assert.ok(has('外部文件已保存并读回核验：member-book.json'));
  assert.ok(has('今天')); assert.equal(has('建议现在备份'), false);
  assert.equal(backedUp.length, 1); assert.ok(backedUp[0].at > 0);
  assert.ok(Object.values(JSON.parse(localStorage.getItem('member.last-backup.v1')))[0].at > 0);
  const changed = backupFixture({ async save() { return { status: 'saved-verified', fileName: 'x.json', byteLength: 1, contextChanged: true }; } });
  localStorage.clear();
  await ui.mount(Backup, { controller: changed.controller, workspace: changed.workspace }); await settle(); await click('导出并核验外部文件');
  assert.equal(localStorage.getItem('member.last-backup.v1'), null);
});

test('restoring needs an in-app confirmation that names the file and consequences', async () => {
  const f = backupFixture();
  await ui.mount(Backup, { controller: f.controller, workspace: f.workspace }); await settle();
  await click('选择文件并预览');
  assert.ok(has('已核验 12 位会员、34 笔流水')); assert.equal(has('abcdef'), false, '校验摘要默认折叠');
  await click('查看详细信息'); assert.ok(has('abcdef'));
  await click('恢复到空账本…');
  const dialog = document.querySelector('[role="alertdialog"]');
  assert.ok(dialog.textContent.includes('恢复到新空账本？') && dialog.textContent.includes('old.json') && dialog.textContent.includes('已有新交易时不会覆盖'));
  await click('再核对一下');
  assert.equal(f.calls.includes('restore:task-1'), false);
  await click('恢复到空账本…'); await click('确认恢复');
  assert.ok(f.calls.includes('restore:task-1')); assert.ok(f.calls.includes('connect'));
  assert.ok(has('原恢复回执已确认：12 位会员'));
});

test('a running backup shows its stage and elapsed time and cancelling explains what was left behind', async () => {
  const f = backupFixture({ save: ({ signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))) });
  await ui.mount(Backup, { controller: f.controller, workspace: f.workspace }); await settle();
  await click('导出并核验外部文件');
  assert.ok(has('正在导出并读回核验')); assert.ok(has('已用 0 秒')); assert.ok(document.querySelector('progress'));
  assert.equal(ui.button('导出并核验外部文件').disabled, true);
  await click('取消并停止等待');
  assert.equal(document.querySelector('progress'), null);
  assert.ok(has('已停止等待')); assert.ok(has('没有核验完的文件'));
});

test('an unfinished restore receipt hides the task number behind details and warns against repeating it', async () => {
  const f = backupFixture({ pending: () => ({ taskId: 'task-secret-9' }) });
  await ui.mount(Backup, { controller: f.controller, workspace: f.workspace }); await settle();
  assert.ok(has('核对原恢复任务')); assert.equal(has('task-secret-9'), false);
  await click('查看详细信息'); assert.ok(has('task-secret-9'));
});

function syncWorkspace(state = {}) {
  return { state: reactive({ book: { ledgerEpoch: 'old' }, replicaReady: true, pendingCount: 0, pendingRows: [], syncStatus: 'idle', syncError: '', blockedEpoch: false, rebuildTarget: null, ...state }), cancelRebuild() {} };
}
test('blocked sync shows plain guidance to staff and technical rebuild steps only to the owner', async () => {
  const state = { blockedEpoch: true, syncError: 'CURSOR_AHEAD', rebuildTarget: { ledgerEpoch: 'old' }, pendingRows: [{ id: 'p1', status: 'conflict', balanceAfterCents: '100' }] };
  await ui.mount(Sync, { workspace: syncWorkspace(state), online: true, owner: false }); await settle();
  assert.ok(has('请联系店主处理')); assert.equal(has('云端账本代际'), false); assert.equal(has('重建本机副本'), false);
  await ui.mount(Sync, { workspace: syncWorkspace(state), online: true, owner: true }); await settle();
  assert.ok(has('核对云端账本')); assert.ok(has('这台手机的同步进度比云端更靠前'));
  assert.equal(has('请运维核对数据库'), false);
  assert.equal(has('人工作后续'), false);
});
test('the sync status row is always shown on the account page and can trigger a manual sync', async () => {
  const events = [];
  await ui.mount(SyncStatus, { workspace: syncWorkspace({ syncStatus: 'confirmed' }), online: true, onSync: () => events.push('sync') }); await settle();
  assert.ok(has('云端已确认')); assert.ok(has('没有待同步的记录'));
  await click('立即同步'); assert.deepEqual(events, ['sync']);
  await ui.mount(SyncStatus, { workspace: syncWorkspace({ pendingCount: 3 }), online: false }); await settle();
  assert.ok(has('当前离线')); assert.ok(has('3 笔记录待同步')); assert.equal(ui.button('立即同步').disabled, true);
});
