import test, { before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as XLSX from 'xlsx';
import { vueUi } from './helpers/vue-ui.mjs';
import { AUDIT_EVENT_LABELS, auditEventLabel, chinaDateStamp, chinaDayEnd, chinaDayStart, formatAuditTime } from '../admin/src/utils/audit-events.js';
import { AUDIT_EXPORT_HEADER, EXCEL_CELL_CHARS, auditExportRow, exportAuditLogsToExcel, planAuditSheets } from '../admin/src/utils/exporter.js';
import { describeAuthError } from '../admin/src/utils/auth-errors.js';
import { parseTimeoutMs } from '../admin/src/utils/importer.js';
import { EXPORT_ROWS, EXPORT_SCOPES, collectMemberExport } from '../admin/src/utils/relational-export.js';
import { createServerArchiveFiles } from '../src/relational-server-files.js';
import { PROFILE_BATCH_ROWS, profileBatchRows, profileBatchTemplate, profileIssuesCsv, profilePreviewRows, readProfileBatch } from '../src/relational-profile-batches.js';

// Vue 的 DOM 渲染器在加载时读取 document,所以依赖 Vue 的模块必须在 vueUi 建好 jsdom 之后再导入。
let confirmDialog, dialogState, registerDialogHost, settle;
const owner = { id: 'owner-A', storeId: 'store-A', username: 'owner-A', displayName: '门店 A', role: 'owner' };

// ---------- 审计事件与导出(D-10 / D-13 / D-15) ----------
test('audit events show Chinese names, fall back to the raw identifier and use Beijing time', () => {
  assert.equal(auditEventLabel('ledger_consume'), '消费扣款');
  assert.equal(auditEventLabel('some_future_event'), 'some_future_event');
  assert.equal(auditEventLabel(null), '—');
  for (const label of Object.values(AUDIT_EVENT_LABELS)) assert.ok(label.length > 0);
  assert.equal(formatAuditTime('2026-12-17T16:30:05Z'), '2026-12-18 00:30:05');
  assert.equal(chinaDateStamp(new Date('2026-12-17T16:30:05Z')), '2026-12-18');
  assert.equal(chinaDayEnd('2026-12-18') - chinaDayStart('2026-12-18'), 86400000);
  assert.equal(chinaDayStart(''), null);
});
test('audit export rows truncate oversized details, escape formulas and keep the raw event id', () => {
  const row = auditExportRow({ id: '9', received_at: '2026-12-17T00:00:00Z', display_name: '=HYPERLINK("x")', event: 'ledger_recharge', details: { note: 'x'.repeat(EXCEL_CELL_CHARS + 100) } });
  assert.equal(row['事件类型'], '充值');
  assert.equal(row['事件标识'], 'ledger_recharge');
  assert.equal(row['操作人'].startsWith("'="), true);
  assert.ok(row['详情快照'].length <= EXCEL_CELL_CHARS + 40 && row['详情快照'].includes('已截断'));
  assert.deepEqual(Object.keys(row), [...AUDIT_EXPORT_HEADER]);
});
test('audit export plans sheets below the Excel row limit', () => {
  assert.deepEqual(planAuditSheets(0), [[0, 0]]);
  assert.deepEqual(planAuditSheets(5, 2), [[0, 2], [2, 4], [4, 5]]);
  const sheets = planAuditSheets(2500000);
  assert.equal(sheets.length, 3);
  assert.ok(sheets.every(([from, to]) => to - from <= 1048575));
});
test('audit export writes one workbook in chunks, reports progress and can be cancelled before writing', async t => {
  XLSX.set_fs(fs);
  const directory = await mkdtemp(join(tmpdir(), 'member-audit-export-')), original = process.cwd();
  process.chdir(directory); t.after(() => process.chdir(original));
  const logs = Array.from({ length: 12001 }, (_, i) => ({ id: String(12001 - i), received_at: '2026-12-17T08:00:00Z', display_name: '店主', event: 'login', device_id: 'd', details: { n: i } }));
  const progress = [];
  const result = await exportAuditLogsToExcel(logs, 'audit', { onProgress: value => progress.push(value) });
  assert.deepEqual(result, { rows: 12001, sheets: 1 });
  assert.equal(progress.at(-1), 12001);
  assert.ok(progress.length >= 3);
  const [file] = await readdir(directory);
  assert.match(file, /^audit_\d{4}-\d{2}-\d{2}\.xlsx$/);
  const sheet = XLSX.read(await readFile(join(directory, file))).Sheets['审计日志'];
  assert.equal(XLSX.utils.sheet_to_json(sheet).length, 12001);
  assert.equal(sheet.D2.v, '登录');
  const controller = new AbortController(); controller.abort();
  await assert.rejects(exportAuditLogsToExcel(logs, 'cancelled', { signal: controller.signal }), { name: 'AbortError' });
  assert.equal((await readdir(directory)).length, 1);
});

// ---------- 会话:导出可取消 / 限流提示 / 长任务顺延锁屏(D-10 / D-21) ----------
let ui, adminApi, Audit, Users, App, Probe;
before(async t => {
  ui = await vueUi(t);
  ({ adminApi } = await import('../admin/src/api/session.js'));
  ({ confirmDialog, dialogState, registerDialogHost, settle } = await import('../admin/src/utils/dialogs.js'));
  Audit = await ui.component(new URL('../admin/src/views/AuditLogView.vue', import.meta.url));
  Users = await ui.component(new URL('../admin/src/views/UsersView.vue', import.meta.url));
  App = await ui.component(new URL('../admin/src/App.vue', import.meta.url));
  Probe = await ui.component(new URL('./fixtures/AutoLockProbe.vue', import.meta.url));
});
beforeEach(() => {
  adminApi.idleHolds.clear(); adminApi.clearSession();
  adminApi.saveSession({ accessToken: 'access', refreshToken: 'refresh', user: owner }, false);
});
afterEach(() => { ui.unmount(); adminApi.idleHolds.clear(); });
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); await ui.nextTick(); };
const text = () => document.body.textContent.replace(/\s+/g, ' ');
const click = element => { assert.ok(element, 'missing element'); element.click(); };
const button = label => ui.button(label);

test('a rate-limited audit export reports the wait, can be cancelled and never leaves a half result', async t => {
  const waits = [], controller = new AbortController();
  t.mock.method(adminApi, 'getActivity', async () => { throw Object.assign(new Error('retry'), { status: 429, retryAfter: 60 }); });
  const task = adminApi.getAllActivity(() => {}, { signal: controller.signal, onWait: seconds => waits.push(seconds) });
  const checked = assert.rejects(task);
  await new Promise(resolve => setTimeout(resolve, 20)); controller.abort(new Error('已取消'));
  await checked;
  assert.deepEqual(waits, [60, 0]);
});
test('idle holds list the tasks a lock would abort and expire after the cap', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const release = adminApi.holdIdle('审计导出'), keep = adminApi.holdIdle('账本写入确认', { survivesLock: true });
  assert.deepEqual(adminApi.lockAbortedTasks(), ['审计导出']);
  assert.deepEqual(adminApi.activeIdleHolds().sort(), ['审计导出', '账本写入确认']);
  t.mock.timers.setTime(1000 + 31 * 60 * 1000);
  assert.deepEqual(adminApi.activeIdleHolds(), []);
  release(); keep(); assert.equal(adminApi.idleHolds.size, 0);
});
test('auto-lock warns one minute ahead, holds while a task runs and still locks afterwards', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: Date.now() });
  adminApi.saveSession({ accessToken: 'access', refreshToken: 'refresh', user: owner }, false, { resetIdle: true });
  await ui.mount(Probe);
  const shown = () => document.querySelector('[role="status"]').textContent.trim();
  t.mock.timers.tick(14 * 60 * 1000 + 1000);
  await ui.nextTick(); assert.equal(Number(shown()), 59);
  const release = adminApi.holdIdle('审计导出');
  t.mock.timers.tick(2000); await ui.nextTick();
  assert.equal(shown(), '0'); assert.equal(adminApi.isLocked.value, false);
  t.mock.timers.tick(10 * 60 * 1000); await ui.nextTick();
  assert.equal(adminApi.isLocked.value, false, 'a running task keeps the session active');
  release();
  t.mock.timers.tick(15 * 60 * 1000 + 1000); await ui.nextTick();
  assert.equal(adminApi.isLocked.value, true);
});

// ---------- 对话框与错误提示(D-22 / D-26) ----------
test('login failures are explained by cause: rate limit, credentials, disabled account and network', () => {
  assert.deepEqual(describeAuthError({ status: 429, retryAfter: 7 }), { message: '尝试过于频繁，请 7 秒后再试。', retryAfter: 7, kind: 'rate-limit' });
  assert.equal(describeAuthError({ status: 401, message: 'x' }).kind, 'credentials');
  assert.equal(describeAuthError({ status: 403, message: '账号已被平台禁用' }).message, '账号已被平台禁用');
  assert.equal(describeAuthError(new TypeError('fetch failed')).kind, 'network');
  assert.equal(describeAuthError({ code: 'REQUEST_TIMEOUT' }).kind, 'network');
  assert.equal(describeAuthError({ status: 500, message: '内部错误' }).message, '内部错误');
});
test('confirmations fall back to the browser dialog without a host and resolve through the shared host', async t => {
  t.mock.method(globalThis, 'confirm', () => false);
  assert.equal(await confirmDialog({ message: '确定？' }), false);
  const unregister = registerDialogHost();
  const first = confirmDialog({ title: '一', message: 'a' }), second = confirmDialog({ title: '二', message: 'b' });
  await Promise.resolve(); assert.equal(dialogState.title, '一'); settle(true);
  assert.equal(await first, true);
  await new Promise(resolve => setImmediate(resolve)); assert.equal(dialogState.title, '二'); settle(false);
  assert.equal(await second, false);
  unregister();
});
test('owner creation cannot outlive the view, a lock, or a switch to another store', async t => {
  const { h, ref } = await import('vue');
  const Host = await ui.component(new URL('../admin/src/components/AdminDialogHost.vue', import.meta.url));
  const page = ref(true);
  t.mock.method(adminApi, 'getUsers', async () => []);
  const create = t.mock.method(adminApi, 'createUser', async () => ({}));
  await ui.mount({ render: () => h('div', [
    page.value && !adminApi.isLocked.value && h(Users, { key: adminApi.user.value.storeId }), h(Host)
  ]) });
  async function open() {
    button('开通新员工账号').click(); await flush();
    await ui.input('#new-user-name', '测试店主');
    await ui.input('#new-user-username', 'owner.test');
    await ui.input('#new-user-password', 'synthetic-password');
    await ui.input('#new-user-role', 'owner', 'change');
    button('确认开通').click(); await flush();
    assert.ok(document.querySelector('[data-dialog-confirm]'));
  }
  const other = { accessToken: 'other', user: { ...owner, storeId: 'store-B', id: 'owner-B' } };
  await open();
  adminApi.saveSession(other, false); await flush();
  assert.equal(dialogState.open, false);
  await open();
  adminApi.isLocked.value = true; await flush();
  assert.equal(dialogState.open, false);
  adminApi.isLocked.value = false; await flush();
  await open();
  page.value = false; await flush();
  assert.equal(dialogState.open, false);
  page.value = true; await flush();
  await open();
  // 跨标签页的 storage 事件还没到，点击时必须重新核对持久化身份。
  const { ADMIN_SESSION_KEY } = await import('../admin/src/api/merchant-session.js');
  localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ user: owner, accessToken: 'access', idleExpiresAt: Date.now() + 60000 }));
  document.querySelector('[data-dialog-confirm]').click(); await flush();
  assert.equal(create.mock.callCount(), 0);
  assert.equal(adminApi.user.value.storeId, owner.storeId);
  await open();
  document.querySelector('[data-dialog-confirm]').click(); await flush();
  assert.equal(create.mock.callCount(), 1);
});
test('lock cancels both active and queued logout confirmations and explains offline access', async t => {
  t.mock.method(adminApi, 'request', async () => { throw new Error('账本暂不可用'); });
  const logout = t.mock.method(adminApi, 'logoutAll', async () => {});
  await ui.mount(App); await flush();
  button('退出所有设备').click(); button('退出所有设备').click(); await flush();
  assert.match(dialogState.message, /云端会话.*联网核验或离线授权到期/);
  adminApi.isLocked.value = true; await flush();
  assert.equal(dialogState.open, false);
  assert.equal(logout.mock.callCount(), 0);
});
test('a confirmed logout cannot revoke a different account while waiting for the shared auth lock', async t => {
  const nextUser = { ...owner, id: 'owner-B', storeId: 'store-B' };
  const send = t.mock.method(adminApi, 'fetchJSON', async () => ({}));
  t.mock.method(adminApi, 'lock', async (name, run) => {
    assert.equal(name, 'auth');
    adminApi.saveSession({ user: nextUser, accessToken: 'new' }, false);
    return run();
  });
  await assert.rejects(adminApi.logoutAll(), { code: 'SESSION_CHANGED' });
  assert.equal(send.mock.callCount(), 0);
  assert.equal(adminApi.user.value.storeId, 'store-B');
});
test('a failed unlock explains a rate limit instead of claiming the password was wrong and focuses the password box', async t => {
  t.mock.method(adminApi, 'request', async () => { throw new Error('账本暂不可用'); });
  t.mock.method(adminApi, 'login', async () => { throw Object.assign(new Error('too many'), { status: 429, retryAfter: 9 }); });
  await ui.mount(App); await flush();
  adminApi.isLocked.value = true; await flush();
  const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
  assert.ok(dialog); assert.ok(dialog.getAttribute('aria-labelledby'));
  assert.equal(document.activeElement?.id, 'unlock-password');
  assert.ok(document.querySelector('label[for="unlock-password"]'));
  await ui.input('#unlock-password', 'wrong-password');
  button('解锁工作台').click(); await flush();
  assert.match(text(), /尝试过于频繁，请 9 秒后再试/);
  assert.equal(text().includes('密码错误'), false);
  assert.equal(document.querySelector('[role="alert"]')?.textContent.includes('9 秒'), true);
});

// ---------- 审计日志视图(D-14 / D-15 / D-16) ----------
const rows = Array.from({ length: 100 }, (_, i) => ({ id: String(300 - i), event: i % 2 ? 'login' : 'ledger_consume', device_id: 'dev-' + i,
  details: { memberId: 'm' + i, amount: i }, received_at: '2026-12-17T08:' + String(i % 60).padStart(2, '0') + ':00Z', display_name: i % 2 ? '店员甲' : '店主' }));
test('audit table is semantic, searchable, shows Chinese event names and keeps rows while loading more', async t => {
  const pages = [rows, rows.slice(0, 10).map((row, i) => ({ ...row, id: String(200 - i), event: 'member_created', display_name: '店员乙' }))];
  const before = []; t.mock.method(adminApi, 'getActivity', async options => { before.push(options.before); return pages.shift() ?? []; });
  await ui.mount(Audit); await flush();
  assert.ok(document.querySelector('table caption'));
  assert.ok([...document.querySelectorAll('thead th')].every(th => th.getAttribute('scope') === 'col'));
  assert.ok(document.querySelector('thead').className.includes('sticky'));
  assert.ok(text().includes('消费扣款') && text().includes('登录') && !text().includes('ledger_consume'));
  assert.ok(text().includes('2026-12-17 16:00:00'));
  const body = document.querySelector('tbody'); const firstRow = body.querySelector('tr');
  button('加载更早记录').click();
  assert.ok(document.querySelector('table'), 'table stays while loading more');
  await flush();
  assert.equal(body, document.querySelector('tbody')); assert.ok(body.contains(firstRow));
  assert.equal(before[1], '201'); assert.ok(text().includes('新增会员') && text().includes('已加载 110 条'));
  await ui.input('input[type="search"]', 'dev-7');
  assert.ok(text().includes('符合筛选') && document.querySelectorAll('tbody tr').length < 15);
  await ui.input('input[type="search"]', '');
  const expand = document.querySelector('button[aria-expanded="false"]'); expand.click(); await ui.nextTick();
  assert.equal(expand.getAttribute('aria-expanded'), 'true');
  assert.match(document.querySelector('pre').textContent, /"memberId": "m/);
});
test('audit log shows a clear message for non-owners instead of an alert dialog', async t => {
  t.mock.method(adminApi, 'getActivity', async () => { throw Object.assign(new Error('仅店主可以查看使用记录'), { status: 403 }); });
  const alerts = t.mock.method(globalThis, 'alert', () => {});
  await ui.mount(Audit); await flush();
  assert.match(document.querySelector('[role="alert"]').textContent, /只有店主可以查看审计日志/);
  assert.equal(alerts.mock.callCount(), 0);
});

// ---------- 员工管理(D-17 / D-18) ----------
test('staff dialog has dialog semantics, labels, Esc, Enter submit and password validation; self cannot be disabled', async t => {
  const users = [{ ...owner, active: true }, { id: 'clerk-1', username: 'clerk1', displayName: '小李', role: 'clerk', active: true }];
  t.mock.method(adminApi, 'getUsers', async () => users);
  const create = t.mock.method(adminApi, 'createUser', async () => ({ id: 'new' }));
  const update = t.mock.method(adminApi, 'updateUser', async () => ({ success: true }));
  t.mock.method(globalThis, 'confirm', () => true);
  await ui.mount(Users); await flush();
  assert.ok(document.querySelector('table caption'));
  const buttons = [...document.querySelectorAll('tbody button')].map(element => element.textContent.trim());
  assert.deepEqual(buttons, ['停用账号'], 'only the other account can be disabled');
  button('开通新员工账号').click(); await ui.nextTick(); await flush();
  const dialog = document.querySelector('[role="dialog"]'); assert.ok(dialog);
  assert.equal(document.activeElement?.id, 'new-user-name');
  for (const id of ['new-user-name', 'new-user-username', 'new-user-password', 'new-user-role']) assert.ok(document.querySelector('label[for="' + id + '"]'));
  await ui.input('#new-user-name', '新员工'); await ui.input('#new-user-username', 'new.staff'); await ui.input('#new-user-password', 'short');
  dialog.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true })); await flush();
  assert.match(dialog.textContent, /12–128 位/); assert.equal(create.mock.callCount(), 0);
  await ui.input('#new-user-password', 'long-enough-pass');
  dialog.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true })); await flush();
  assert.deepEqual(create.mock.calls[0].arguments[0], { displayName: '新员工', username: 'new.staff', password: 'long-enough-pass', role: 'clerk' });
  assert.equal(document.querySelector('[role="dialog"]'), null);
  button('开通新员工账号').click(); await flush();
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await ui.nextTick();
  assert.equal(document.querySelector('[role="dialog"]'), null, 'Esc closes the dialog');
  const select = document.querySelector('select[aria-label="修改 小李 的岗位角色"]');
  select.value = 'viewer'; select.dispatchEvent(new window.Event('change', { bubbles: true })); await flush();
  assert.deepEqual(update.mock.calls.at(-1).arguments, ['clerk-1', { role: 'viewer', active: true }]);
});

// ---------- 导入(D-05 / D-06 / D-07) ----------
test('profile batches report the real row count and split advice, matching the 500-row server limit', () => {
  assert.equal(PROFILE_BATCH_ROWS, 500);
  const rows = Array.from({ length: 1201 }, (_, i) => ['客户' + i]);
  assert.throws(() => profileBatchRows(['姓名'], rows), error => /1,201 行/.test(error.message) && /3 个文件/.test(error.message) && error.code === 'PROFILE_ROWS_LIMIT' && error.files === 3);
  assert.throws(() => profileBatchRows(['姓名'], []), /没有数据行/);
  assert.equal(profileBatchRows(['姓名'], rows.slice(0, 500)).length, 500);
});
test('profile batches collect every row problem with physical row numbers and export them', () => {
  const rows = [['好客户', ''], ['', '001'], ['另一位', '002'], ['', '003']];
  let caught;
  try { profileBatchRows(['姓名', '电话'], rows, [5, 6, 7, 8]); } catch (error) { caught = error; }
  assert.equal(caught.code, 'PROFILE_ROWS_INVALID');
  assert.deepEqual(caught.issues.map(issue => issue.row), [6, 8]);
  assert.match(caught.message, /共 2 行资料有问题/); assert.match(caught.message, /资料第 6 行/);
  const csv = profileIssuesCsv(caught.issues);
  assert.ok(csv.startsWith('\uFEFF表格行号,问题')); assert.match(csv, /\r\n6,"/);
});
test('profile batch templates are header-only and preview rows mark creates and edits', () => {
  const create = profileBatchTemplate(), edit = profileBatchTemplate({ editing: true });
  assert.equal(create.content, '\uFEFF姓名,电话,备注,标签\r\n');
  assert.equal(edit.content, '\uFEFF姓名,电话,备注,标签,会员编号,档案版本\r\n');
  const rows = profileBatchRows(['姓名', '电话'], [['甲', '0123'], ['乙', '']], [2, 3]);
  const preview = profilePreviewRows({ rows, rowNumbers: [2, 3] }, 1);
  assert.deepEqual(preview, [{ row: 2, action: '新增', name: '甲', phone: '0123', tags: '', notes: '' }]);
});
test('oversized profile files state their size, and parse timeouts grow with the file', async () => {
  await assert.rejects(readProfileBatch({ name: 'big.csv', size: 3 * 1024 * 1024 }), /3\.0 MiB.*2\.0 MiB.*500/);
  await assert.rejects(readProfileBatch({ name: 'empty.csv', size: 0 }), /为空/);
  assert.equal(parseTimeoutMs(1024), 10000);
  assert.equal(parseTimeoutMs(4 * 1024 * 1024), 30000);
  assert.equal(parseTimeoutMs(10 * 1024 * 1024), 40000);
});

// ---------- 导出范围与上限(D-09) ----------
test('member export can be narrowed by scope and an over-limit run says how many rows were read', async () => {
  const scope = { storeId: 's', ledgerEpoch: '00000000-0000-4000-8000-000000000001', actorId: 'o', deviceId: 'fixture-device' };
  const reads = [];
  const workspace = { getScope: () => scope, async read(method, args = {}) {
    if (method === 'getExportWatermark') return { ...scope, cursor: '1' };
    reads.push(args.balance); return { items: [{ id: 'm-' + args.balance, name: '甲', version: '0', accountVersion: '0', balanceCents: '100' }], nextCursor: null };
  } };
  assert.equal(Object.keys(EXPORT_SCOPES).length, 6);
  await collectMemberExport(workspace, { scope: 'archived' });
  assert.deepEqual(reads, ['archived']);
  await collectMemberExport(workspace);
  assert.deepEqual(reads.slice(1), ['all', 'archived']);
  await assert.rejects(collectMemberExport(workspace, { scope: 'nope' }), /范围无效/);
  let serial = 0;
  const large = { getScope: () => scope, async read(method) {
    if (method === 'getExportWatermark') return { ...scope, cursor: '1' };
    return { items: Array.from({ length: 100 }, () => ({ id: 'x' + ++serial, name: '乙', version: '0', accountVersion: '0', balanceCents: '0' })), nextCursor: 'next' + serial };
  } };
  await assert.rejects(collectMemberExport(large), error => error.message.includes('已读取 5,001 行') && error.message.includes('导出范围') && EXPORT_ROWS === 5000);
});

// ---------- 缓存头(D-36)与构建配置(D-33 / D-34) ----------
test('both Caddyfiles cache hashed assets for a year only when the file exists and revalidate the HTML shells', async () => {
  for (const name of ['Caddyfile', 'Caddyfile.ip']) {
    const config = await readFile(new URL('../deploy/' + name, import.meta.url), 'utf8');
    assert.match(config, /@hashedAsset \{\s+path \/admin\/assets\/\*\s+file \{path\}\s+\}/, name);
    assert.match(config, /header @hashedAsset Cache-Control "public, max-age=31536000, immutable"/, name);
    assert.match(config, /@adminShell path \/admin\/ \/admin\/index\.html \/admin\/platform\.html\s+header @adminShell Cache-Control "no-cache"/, name);
    assert.match(config, /path \/assets\/\*\s+file \{path\}/, name);
  }
});
test('the merchant console keeps xlsx out of the first screen and lazy-loads every view', async () => {
  const [exporter, app, config] = await Promise.all(['../admin/src/utils/exporter.js', '../admin/src/App.vue', '../admin/vite.config.js'].map(path => readFile(new URL(path, import.meta.url), 'utf8')));
  assert.doesNotMatch(exporter, /^import .* from 'xlsx'/m);
  assert.match(exporter, /await import\('xlsx'\)/);
  assert.equal([...app.matchAll(/lazy\(\(\) => import\(/g)].length, 12);
  assert.doesNotMatch(app, /^import (Users|Devices|AuditLog|Relational(Members|Ledger|Reports|Configuration|Batches|Backup))/m);
  assert.match(config, /node_modules\[\\\\\/\]xlsx/);
});

// ---------- 备份降级下载(D-12 / C-42 / C-46) ----------
test('browsers without a save picker get a bounded in-memory download fallback that never claims disk verification', async () => {
  const scope = { storeId: 's', ledgerEpoch: '00000000-0000-4000-8000-000000000001', actorId: 'o', deviceId: 'fixture-device' };
  const workspace = { getScope: () => scope, storage: { getItem: () => null, setItem() {}, removeItem() {} } };
  const stream = bytes => new Response(new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(bytes)); controller.close(); } }), { headers: { 'Content-Type': 'application/x-ndjson' } });
  const api = bytes => ({ requestStream: async (_path, consume) => consume(bytes === null ? new Response('x', { headers: { 'Content-Type': 'text/plain' } }) : stream(bytes), () => {}) });
  const picker = createServerArchiveFiles({ workspace, api: api(1), savePicker: async () => {} });
  assert.deepEqual([picker.canSave, picker.canDownload], [true, false]);
  await assert.rejects(picker.download(), /不支持下载/);
  const fallback = createServerArchiveFiles({ workspace, api: api(null), savePicker: undefined });
  assert.deepEqual([fallback.canSave, fallback.canDownload], [false, true]);
  await assert.rejects(fallback.download(), /未返回账本备份文件/);
  const small = createServerArchiveFiles({ workspace, api: api(64), savePicker: undefined, downloadLimitBytes: 16 });
  await assert.rejects(small.download(), { code: 'BACKUP_TOO_LARGE' });
});
