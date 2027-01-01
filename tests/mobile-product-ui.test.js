import test, { before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { vueUi } from './helpers/vue-ui.mjs';
import { businessReportInput, businessReportResult } from '../src/relational-reports.js';
import { prepareSale } from '../src/relational-sales.js';
import { LICENSE_FEATURES } from '../src/license-policy.js';
import { VoicePlayer } from '../src/voice-player.js';
import { backupScopeKey, recordBackup } from '../src/backup-status.js';

const bridge = new URL('./helpers/native-cashier-bridge.mjs', import.meta.url).href;
const fixtureKey = Symbol.for('member.native-ui-fixture');
const scope = { storeId: 'product-store', actorId: 'product-owner', deviceId: 'product-device-2026', ledgerEpoch: '00000000-0000-4000-8000-000000000126' };
const member = { id: 'product-member', name: '产品回归会员', phone: '13800138001', notes: '喜欢自然发型', tags: [], version: '0', accountVersion: '0', balanceCents: '50000', createdAt: '2026-11-25T00:00:00Z', updatedAt: '2026-11-26T00:00:00Z', lastConsumeAt: null };
const config = { version: '0', services: [{ id: 'cut', name: '剪发', priceCents: '3500' }, { id: 'care', name: '护理', priceCents: '8800' }], rechargePlans: [], rechargeSettings: { giftEnabled: true, giftRateBasisPoints: 1000 } };
let ui, Sale, Members, Cashier, Configuration, Reports, Voice, Store, CustomerFilter, reactive;
before(async t => {
  ui = await vueUi(t, { modules: Object.fromEntries(['@capacitor/app', './relational-native-session.js', './relational-native-workspace.js', './native-update.js', './relational-native-files.js'].map(id => [id, bridge])) });
  ({ reactive } = await import('vue'));
  const components = [];
  for (const name of ['components/RelationalSale', 'components/RelationalMembers', 'NativeCashier', 'components/RelationalConfiguration', 'components/RelationalReports', 'components/VoiceSettings', 'components/StoreSettings', 'components/CustomerFilter']) components.push(await ui.component(new URL('../src/' + name + '.vue', import.meta.url)));
  [Sale, Members, Cashier, Configuration, Reports, Voice, Store, CustomerFilter] = components;
});
afterEach(() => { ui.unmount(); delete globalThis[fixtureKey]; });
async function settle() { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); await ui.nextTick(); } }
const has = text => document.querySelector('#app').textContent.includes(text);
async function until(check) { for (let i = 0; i < 150 && !check(); i++) { await new Promise(resolve => setTimeout(resolve, 10)); await ui.nextTick(); } assert.ok(check(), document.body.textContent); }
const review = async () => { document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await settle(); };
function fixture({ online = true, mode = 'cloud' } = {}) {
  localStorage.clear();
  let configuration = structuredClone(config);
  const reads = [], writes = [];
  const state = reactive({ ready: true, busy: false, generation: 1, deviceId: scope.deviceId, binding: { mode }, online,
    user: { id: scope.actorId, storeId: scope.storeId, displayName: '回归店主', role: 'owner' }, serverUrl: 'https://example.test', storeProfile: { name: '回归门店', memberNotesLabel: '注意事项' }, deviceAccess: { allowed: true, features: [...LICENSE_FEATURES] } });
  const workspace = { mode, state: reactive({ book: scope, revision: 1, status: 'ready', busy: false, pending: null, pendingError: '', replicaReady: true, pendingCount: 0, pendingRows: [], syncStatus: 'idle' }),
    getScope: () => scope, dispose: async () => {}, sync: async () => {},
    async read(method, input) {
      reads.push({ method, input });
      if (method === 'listMembers') return { items: [member], total: 1, nextCursor: null };
      if (method === 'getMember') return member;
      if (method === 'getMemberTotals') return { netRechargeCents: '0', netConsumptionCents: '0' };
      if (method === 'getConfiguration') return structuredClone(configuration);
      if (method === 'listLedger' || method === 'reportBreakdown') return { items: [], nextCursor: null };
      if (method === 'reportBusiness') return businessReportResult(businessReportInput(input), { daily: [], balances: { memberCount: 1 }, ranking: [], consumeMemberCount: '0' });
      throw new Error('Unexpected read ' + method);
    },
    async submit(kind, draft) {
      writes.push({ kind, draft });
      if (draft.type === 'configuration.update') { configuration = { ...draft.data, version: String(BigInt(configuration.version) + 1n) }; return configuration; }
      return { entryId: 'receipt-product-test', balanceAfterCents: '50000', accountVersion: '1' };
    }
  };
  const f = { workspace, reads, writes, listeners: new Map(), exits: 0,
    session: { state, init: async () => {}, heartbeat: async () => {}, checkpoint: async () => {}, activateOffline: async () => {}, publishAccess() {}, async loadStoreProfile() { return state.storeProfile; }, async saveStoreProfile(profile) { state.storeProfile = profile; return profile; }, getVoiceConfig: async () => ({ version: 0, provider: 'xfyun', enabled: false, serverXfyunConfigured: true, appId: 'test', voiceId: 'x4_xiaoyan' }), getUsers: async () => [] },
    update: { check: async () => null, installedBuild: async () => 1 } };
  globalThis[fixtureKey] = f; return f;
}

test('gift, credit and payment review stay identical; explicit zero overrides the automatic gift', async () => {
  const f = fixture();
  await ui.mount(Sale, { workspace: f.workspace, scope, type: 'recharge', member, configuration: config });
  await ui.input('.recharge-content input[inputmode=decimal]', '100'); await settle();
  assert.equal(document.querySelector('[aria-label="赠送金额"]').value, '');
  assert.equal(document.querySelector('[aria-label="赠送金额"]').placeholder, '10.00');
  assert.match(document.querySelector('.recharge-totals').textContent, /110\.00/);
  ui.button('现金').click(); await review();
  assert.match(document.querySelector('.feedback-dialog').textContent, /收款方式现金/);
  assert.match(document.querySelector('.feedback-dialog').textContent, /10\.00/);
  ui.button('返回修改').click(); await ui.input('[aria-label="赠送金额"]', '0'); await review();
  ui.button('确认充值').click(); await settle();
  assert.equal(f.writes.length, 1); assert.equal(f.writes[0].draft.giftCents, '0'); assert.equal(f.writes[0].draft.payMethod, '现金');
});

test('combined services, quantities and a long remark produce exact historical line items', async () => {
  const f = fixture(); await ui.mount(Sale, { workspace: f.workspace, scope, type: 'consume', member, configuration: config, memberNotesLabel: '注意事项' });
  const choose = name => [...document.querySelectorAll('.consume-content button')].find(el => el.textContent.includes(name)).click();
  choose('剪发'); await settle(); choose('护理'); await settle();
  assert.match(document.querySelector('.consume-amount-panel').textContent, /123\.00/);
  ui.button('增加剪发').click(); await settle(); assert.match(document.querySelector('.consume-amount-panel').textContent, /158\.00/);
  ui.button('减少剪发').click(); await settle();
  const note = '补充说明'.repeat(40); await ui.input('.consume-content input', note);
  document.querySelector('.consume-content input').dispatchEvent(new window.FocusEvent('focus')); await settle();
  assert.equal(document.querySelector('.consume-keypad'), null);
  await review(); assert.ok(document.querySelector('.feedback-dialog'));
  ui.button('确认扣款').click(); await settle();
  const draft = f.writes[0].draft;
  assert.equal(draft.amountCents, '12300'); assert.equal(draft.items.length, 2); assert.equal(draft.remark, note);
  assert.deepEqual(prepareSale(draft, config).items.map(row => row.lineTotalCents), ['3500', '8800']);
  assert.equal(document.querySelectorAll('[aria-label="清空扣款金额"]').length, 0);
  assert.ok(has('注意事项'));
});

test('normal configuration can save with the actual empty pending error and the next sale reads the new price', async () => {
  const f = fixture(); await ui.mount(Configuration, { workspace: f.workspace, owner: true }); await settle();
  await ui.input('input[id^="service-name-"]', '新剪发');
  const save = document.querySelector('button[type=submit]'); assert.equal(save.disabled, false); save.click(); await settle();
  assert.equal(f.writes.length, 1);
  ui.unmount(); await ui.mount(Configuration, { workspace: f.workspace, owner: true }); await settle();
  assert.equal(document.querySelector('input[id^="service-name-"]').value, '新剪发');
  ui.unmount(); await ui.mount(Sale, { workspace: f.workspace, member, configuration: await f.workspace.read('getConfiguration') });
  const select = [...document.querySelectorAll('.consume-content button')].find(el => el.textContent.includes('新剪发')); assert.ok(select); select.click(); await review();
  assert.match(document.querySelector('.feedback-dialog').textContent, /新剪发/);
});

test('手机收银抽屉共用手柄和关闭入口，切换弹层不提交账务', async () => {
  const f = fixture();
  await ui.mount(Cashier); await settle();
  const tap = async selector => { document.querySelector(selector).click(); await settle(); };
  const sheet = selector => {
    const surface = document.querySelector('.app-modal-backdrop.justify-end > ' + selector);
    assert.ok(surface && !surface.closest('[inert]'), selector);
    assert.equal(surface.querySelector('.h-1.rounded-full'), null);
    assert.equal(surface.querySelectorAll(':scope > button.sheet-handle[type=button]').length, 1);
    assert.equal(surface.querySelectorAll('button.sheet-close[aria-label]').length, 1);
    return surface;
  };
  const actions = document.querySelector('.customer-quick-actions');
  assert.equal(actions.querySelectorAll(':scope > button').length, 2);
  await tap('.customer-open');
  const detail = sheet('.member-detail-sheet');
  await tap('.member-edit-btn');
  sheet('.profile-sheet');
  assert.ok(detail.closest('[inert]'));
  await tap('.profile-sheet .sheet-close');
  assert.equal(sheet('.member-detail-sheet'), detail);
  await tap('.member-close');
  for (const type of ['recharge', 'consume']) {
    await tap('.customer-' + type);
    sheet('.' + type + '-sheet');
    await tap('.sheet-close');
    assert.equal(document.querySelector('.app-modal-backdrop'), null);
  }
  assert.equal(f.writes.length, 0);
});

test('手柄上拖展开，下拖直接关闭，误拖和取消手势不关闭也不提交', async () => {
  const f = fixture(); await ui.mount(Cashier); await settle();
  const tap = async selector => { document.querySelector(selector).click(); await settle(); };
  const drag = async (selector, distance, canceled = false) => {
    const handle = document.querySelector(selector + ' > .sheet-handle');
    handle.setPointerCapture = () => {};
    const send = (type, y) => handle.dispatchEvent(Object.assign(new window.Event(type, { bubbles: true }),
      { pointerId: 1, isPrimary: true, button: 0, clientY: y }));
    send('pointerdown', 100); send('pointermove', 100 + distance);
    send(canceled ? 'pointercancel' : 'pointerup', 100 + distance);
    if (!canceled) handle.dispatchEvent(new window.MouseEvent('click', { detail: 1, bubbles: true }));
    await settle();
  };
  await tap('.customer-open');
  const detail = document.querySelector('.member-detail-sheet');
  await drag('.member-detail-sheet', 15);
  assert.equal(detail.hasAttribute('data-expanded'), false);
  await drag('.member-detail-sheet', -50);
  assert.ok(detail.hasAttribute('data-expanded'));
  await drag('.member-detail-sheet', 110, true);
  assert.equal(detail.style.transform, '');
  assert.ok(detail.isConnected);
  await tap('.detail-consume');
  await tap('.service-preset');
  await tap('.consume-review');
  await drag('.sale-review', 100);
  assert.equal(document.querySelector('.sale-review'), null);
  await drag('.consume-sheet', 100);
  assert.ok(document.querySelector('.consume-sheet .service-preset[aria-pressed="true"]'));
  assert.ok(has('已填写的内容还没有提交'));
  await tap('.consume-sheet .sheet-close');
  await drag('.member-detail-sheet', 100);
  assert.equal(document.querySelector('.app-modal-backdrop'), null);
  assert.equal(f.writes.length, 0);
});

test('关闭动画期间连续按 Android 返回只收起一层，动画中断也解锁背景', async t => {
  const f = fixture();
  await ui.mount(Cashier); await settle();
  document.querySelector('.customer-open').click(); await settle();
  document.querySelector('.detail-recharge').click(); await settle();
  const sheet = document.querySelector('.recharge-sheet');
  const layer = sheet.closest('.app-modal-backdrop');
  const originalMedia = window.matchMedia;
  window.matchMedia = () => ({ matches: true });
  t.after(() => { if (originalMedia) window.matchMedia = originalMedia; else delete window.matchMedia; });
  let stop;
  const finished = new Promise((_, reject) => { stop = reject; });
  layer.getClientRects = () => [layer.getBoundingClientRect()];
  layer.animate = () => ({ finished });
  sheet.animate = () => ({});
  const back = f.listeners.get('backButton');
  await back(); await settle();
  assert.ok(layer.isConnected && layer.hasAttribute('inert'));
  await back(); await settle();
  assert.ok(document.querySelector('.member-detail-sheet'));
  assert.equal(document.documentElement.style.overflowY, 'hidden');
  stop(new Error('animation canceled')); await settle();
  assert.equal(layer.isConnected, false);
  assert.ok(!document.querySelector('.member-detail-sheet').closest('[inert]'));
  await back(); await settle();
  assert.equal(document.querySelector('.app-modal-backdrop'), null);
  assert.equal(document.querySelector('.app-header').hasAttribute('inert'), false);
  assert.equal(f.writes.length, 0);
});

test('member view reads one page, has accurate visit semantics and hides irrelevant cashier actions', async () => {
  const f = fixture(); await ui.mount(Members, { workspace: f.workspace, writable: true, cashierWritable: false, feature: () => true, showSearch: true, memberNotesLabel: '注意事项' }); await settle();
  assert.equal(f.reads.filter(row => row.method === 'listMembers').length, 1);
  assert.ok(has('共 1 人')); assert.ok(has('暂无有效消费')); assert.equal(document.querySelector('.customer-consume'), null);
  ui.button(member.name).click(); await settle(); assert.equal(document.querySelector('.member-detail-actions'), null); assert.ok(has('注意事项'));
  ui.button('收起档案').click(); await ui.input('[aria-label="搜索会员"]', '1380'); document.querySelector('.member-search').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await settle();
  assert.equal(f.reads.filter(row => row.method === 'listMembers').at(-1).input.search, '1380');
});

test('member pagination stays bounded while refresh and previous page preserve the browsing range', async () => {
  const f = fixture();
  const original = f.workspace.read;
  f.workspace.read = async (method, input) => method !== 'listMembers' ? original(method, input) : { items: Array.from({ length: 30 }, (_, i) => ({ ...member, id: String((input.cursor ?? 0) * 30 + i), name: '分页会员' + ((input.cursor ?? 0) * 30 + i) })), total: 10000, nextCursor: (input.cursor ?? 0) < 333 ? (input.cursor ?? 0) + 1 : null };
  await ui.mount(Members, { workspace: f.workspace, feature: () => true, showSearch: true }); await settle();
  for (let i = 0; i < 21; i++) { ui.button('下一页').click(); await settle(); assert.equal(document.querySelectorAll('.customer-row').length, 30); }
  const first = document.querySelector('.customer-open').textContent; f.workspace.state.revision++; await settle();
  assert.equal(document.querySelector('.customer-open').textContent, first); assert.ok(has('第 22 页'));
  ui.button('上一页').click(); await settle(); assert.ok(has('第 21 页')); assert.equal(document.querySelectorAll('.customer-row').length, 30);
  const read = f.workspace.read;
  f.workspace.read = async (method, input) => { if (method === 'listMembers' && input.balance === 'debt') throw new Error('范围读取失败'); return read(method, input); };
  document.querySelector('.customer-filter-trigger').click(); await settle();
  [...document.querySelectorAll('[role="menuitemradio"]')].find(el => el.textContent.includes('欠款会员')).click(); await settle();
  assert.ok(has('范围读取失败')); assert.equal(document.querySelectorAll('.customer-row').length, 0);
  assert.equal(document.querySelector('[aria-label="会员分页"]'), null);
});

test('embedded member scope preserves the search, reaches every range and submits once', async () => {
  const f = fixture(); await ui.mount(Cashier); await settle();
  const trigger = () => document.querySelector('.header-search .customer-filter-trigger');
  assert.ok(trigger());
  assert.equal(document.querySelector('select[aria-label="会员范围"]'), null);
  assert.equal(document.querySelectorAll('.customer-filter-trigger').length, 1);
  await ui.input('[aria-label="搜索会员"]', '1380');
  const initialReads = f.reads.filter(row => row.method === 'listMembers').length;
  for (const [value, label] of [['recent', '最近消费'], ['low', '低余额'], ['debt', '欠款会员'], ['archived', '已归档会员'], ['all', '全部会员']]) {
    trigger().click(); await settle();
    const options = [...document.querySelectorAll('[role="menuitemradio"]')];
    assert.equal(options.length, 5);
    options.find(el => el.querySelector('strong').textContent === label).click(); await settle();
    const last = f.reads.filter(row => row.method === 'listMembers').at(-1).input;
    assert.equal(last.balance, value); assert.equal(last.search, '1380');
    assert.equal(document.querySelector('.member-scope').textContent, label);
    assert.equal(trigger().getAttribute('aria-expanded'), 'false');
    assert.equal(document.activeElement, trigger());
    assert.equal(Boolean(document.querySelector('.filter-active-dot')), value !== 'all');
  }
  await new Promise(resolve => setTimeout(resolve, 180)); await settle();
  assert.equal(f.reads.filter(row => row.method === 'listMembers').length, initialReads + 5);
  const before = f.reads.filter(row => row.method === 'listMembers').length;
  ui.button('查询').click(); await settle();
  await new Promise(resolve => setTimeout(resolve, 180)); await settle();
  assert.equal(f.reads.filter(row => row.method === 'listMembers').length, before + 1);
  ui.button('清空搜索').click(); await settle();
  assert.equal(document.querySelector('[aria-label="搜索会员"]').value, '');
  assert.equal(f.reads.filter(row => row.method === 'listMembers').at(-1).input.search, '');
  assert.equal(f.writes.length, 0);
});

test('会员快捷筛选保留关键词，同步菜单状态，重复点选不再发起查询', async () => {
  const f = fixture(); await ui.mount(Cashier); await settle();
  const list = () => f.reads.filter(row => row.method === 'listMembers');
  const scopes = document.querySelector('.member-scopes');
  await ui.input('[aria-label="搜索会员"]', '1380');
  const before = list().length;
  ui.button('低余额', scopes).click(); await settle();
  assert.equal(scopes.querySelector('[aria-pressed="true"]').textContent, '低余额');
  assert.equal(list().at(-1).input.balance, 'low');
  assert.equal(list().at(-1).input.search, '1380');
  assert.ok(document.querySelector('.header-search .filter-active-dot'));
  ui.button('低余额', scopes).click();
  await new Promise(resolve => setTimeout(resolve, 180)); await settle();
  assert.equal(list().length, before + 1);
  ui.button('全部会员', scopes).click(); await settle();
  assert.equal(document.querySelector('.header-search .filter-active-dot'), null);
  assert.equal(list().at(-1).input.search, '1380');
  assert.equal(f.writes.length, 0);
});

test('scope menu handles keyboard, outside taps, Android back and page changes', async () => {
  const f = fixture(); await ui.mount(Cashier); await settle();
  const trigger = () => document.querySelector('.customer-filter-trigger');
  const key = value => document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }));
  trigger().focus(); key('ArrowDown'); await settle();
  assert.equal(document.activeElement.getAttribute('aria-checked'), 'true');
  key('End'); assert.ok(document.activeElement.textContent.includes('已归档会员'));
  key('Home'); assert.ok(document.activeElement.textContent.includes('全部会员'));
  key('ArrowDown'); assert.ok(document.activeElement.textContent.includes('最近消费'));
  key('Escape'); await settle();
  assert.equal(trigger().getAttribute('aria-expanded'), 'false'); assert.equal(document.activeElement, trigger());
  trigger().click(); await settle();
  document.querySelector('[aria-label="搜索会员"]').dispatchEvent(new window.Event('pointerdown', { bubbles: true })); await settle();
  assert.equal(document.querySelector('[role="menu"]'), null);
  trigger().click(); await settle(); await f.listeners.get('backButton')(); await settle();
  assert.equal(document.querySelector('[role="menu"]'), null); assert.equal(f.exits, 0); assert.equal(has('再按一次返回键'), false);
  trigger().click(); await settle(); ui.button('财务流水').click(); await settle();
  assert.equal(document.querySelector('.customer-filter-trigger'), null);
  ui.button('会员收银').click(); await settle(); assert.equal(trigger().getAttribute('aria-expanded'), 'false');
});

test('scope menu fits the visual viewport as the keyboard and orientation change', async t => {
  const viewport = new window.EventTarget(); viewport.height = 420; viewport.offsetTop = 0;
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  t.after(() => { delete window.visualViewport; });
  fixture(); await ui.mount(Cashier); await settle();
  document.querySelector('.customer-filter-control').getBoundingClientRect = () => ({ bottom: 126 });
  document.querySelector('.customer-filter-trigger').click(); await settle();
  const menu = () => document.querySelector('[role="menu"]');
  assert.equal(menu().style.maxHeight, '274px');
  viewport.height = 300; viewport.dispatchEvent(new window.Event('resize')); await settle();
  assert.equal(menu().style.maxHeight, '154px');
  viewport.height = 800; window.dispatchEvent(new window.Event('resize')); await settle();
  assert.equal(menu().style.maxHeight, '380px');
  document.querySelector('.app-nav').getBoundingClientRect = () => ({ top: 300, height: 65 });
  window.dispatchEvent(new window.Event('resize')); await settle();
  assert.equal(menu().style.maxHeight, '154px');
});

for (const settings of [{ mode: 'cloud', online: true }, { mode: 'cloud', online: false }, { mode: 'standalone', online: false }]) {
  test(`account settings sign out once and retain the book and pending records (${settings.mode}, online=${settings.online})`, async () => {
    const f = fixture(settings), state = f.session.state;
    const book = f.workspace.state.book;
    f.workspace.state.pendingCount = 2;
    f.workspace.state.pending = { id: 'original-pending-member-command', type: 'recharge' };
    let release, calls = 0; const waiting = new Promise(resolve => { release = resolve; });
    f.session.logout = async () => { calls++; await waiting; state.user = null; state.deviceAccess.allowed = false; state.generation++; };
    await ui.mount(Cashier); await settle();
    ui.button('账号与设置').click(); await settle(); ui.button('账号与连接').click(); await settle();
    const button = document.querySelector('.account-signout'); assert.ok(button);
    f.workspace.state.busy = true; await settle(); assert.equal(button.disabled, true); button.click(); assert.equal(calls, 0);
    f.workspace.state.busy = false; await settle(); button.click(); button.click(); await settle();
    assert.equal(calls, 1); assert.equal(button.disabled, true); assert.ok(button.textContent.includes('正在退出'));
    release(); await settle();
    assert.ok(has(settings.mode === 'standalone' ? '登录本地账号' : '登录门店账号'));
    assert.equal(document.querySelector('[aria-label="主导航"]'), null);
    assert.equal(document.querySelector('.has-app-navigation'), null);
    assert.equal(document.querySelector('[aria-label="搜索会员"]'), null);
    assert.equal(f.workspace.state.book, book); assert.equal(f.workspace.state.pendingCount, 2);
    assert.equal(f.workspace.state.pending.id, 'original-pending-member-command');
    assert.equal(f.writes.length, 0);
  });
}

test('viewer accounts can find sign out without any member write permission', async () => {
  const f = fixture(); f.session.state.user.role = 'viewer';
  f.session.logout = async () => { f.session.state.user = null; f.session.state.generation++; };
  await ui.mount(Cashier); await settle();
  assert.equal(document.querySelector('.register-member'), null);
  ui.button('账号与设置').click(); await settle(); ui.button('账号与连接').click(); await settle();
  assert.equal(document.querySelector('.account-signout').disabled, false);
  document.querySelector('.account-signout').click(); await settle(); assert.ok(has('登录门店账号'));
});

test('global ledger clears member scope, and member and ledger searches stay independent', async () => {
  const f = fixture(); await ui.mount(Cashier); await settle();
  await ui.input('[aria-label="搜索会员"]', member.name); ui.button('查询').click(); await settle();
  ui.button(member.name).click(); await settle(); ui.button('查看会员流水').click(); await settle();
  assert.equal(document.querySelector('[aria-label="搜索交易明细"]').value, '');
  ui.button('会员收银').click(); await settle(); assert.equal(document.querySelector('[aria-label="搜索会员"]').value, member.name);
  ui.button('财务流水', document.querySelector('nav[aria-label="主导航"]')).click(); await settle();
  assert.equal(document.querySelector('nav [aria-label="财务流水"]').getAttribute('aria-current'), 'page');
  const last = f.reads.filter(row => row.method === 'listLedger').at(-1).input;
  assert.equal(last.memberId, ''); assert.equal(last.search, ''); assert.equal(f.writes.length, 0);
});

test('settings drafts survive secondary, main and Android back navigation; offline pages are useful', async () => {
  const f = fixture({ online: false, mode: 'standalone' }); await ui.mount(Cashier); await settle();
  ui.button('账号与设置').click(); await settle(); ui.button('服务与价格').click(); await until(() => document.querySelector('input[id^="service-name-"]'));
  await ui.input('input[id^="service-name-"]', '未保存草稿'); ui.button('返回设置').click(); await settle();
  ui.button('服务与价格').click(); await settle(); assert.equal(document.querySelector('input[id^="service-name-"]').value, '未保存草稿');
  ui.button('会员收银').click(); await settle(); ui.button('账号与设置').click(); await settle(); ui.button('服务与价格').click(); await settle();
  assert.equal(document.querySelector('input[id^="service-name-"]').value, '未保存草稿');
  await f.listeners.get('backButton')(); await settle(); ui.button('门店设置').click(); await settle();
  assert.ok([...document.querySelectorAll('form input')].some(el => !el.disabled && el.value === '回归门店'));
  await ui.input('form input[maxlength="128"]', '门店草稿'); ui.button('返回设置').click(); await settle(); ui.button('门店设置').click(); await settle(); assert.equal(document.querySelector('form input[maxlength="128"]').value, '门店草稿');
  ui.unmount(); const offline = fixture({ online: false }); await ui.mount(Cashier); await settle(); ui.button('账号与设置').click(); await settle(); ui.button('语音播报设置').click(); await settle(); assert.ok(has('联网后可设置语音播报')); assert.equal(offline.writes.length, 0);
});

test('long period daily details and net overview retain their actual reporting granularity', async () => {
  const f = fixture(), input = businessReportInput({ from: '2026-09-01T00:00:00Z', to: '2026-10-31T00:00:00Z', offsetMinutes: 0 });
  const report = businessReportResult(input, { daily: [{ date: input.days[0], consumptionCents: '3500', reversedConsumptionCents: '3500', consumeCount: '1', reversedConsumeCount: '1' }], balances: {}, ranking: [], consumeMemberCount: '1' });
  f.workspace.read = async method => method === 'reportBusiness' ? report : { items: [], nextCursor: null };
  await ui.mount(Reports, { workspace: f.workspace }); await settle();
  assert.equal(document.querySelector('details table tbody').children.length, 60); assert.ok(has('按月')); assert.ok(has('消费 1 笔 · 冲正 1 笔')); assert.equal(has('有效消费'), false); assert.equal(report.summary.netConsumptionCents, '0');
});

test('voice everyday controls precede advanced details and draft status accurately reflects saves', async () => {
  const f = fixture(); const state = reactive({ active: true }); let stopped = 0, previews = 0;
  const { h } = await import('vue');
  const wrapper = { setup: () => () => h(Voice, { active: state.active, api: { ...f.session, saveVoiceConfig: async () => ({ version: 1, provider: 'xfyun', serverXfyunConfigured: true }) }, player: { stop() { stopped++; }, async queueSpeak() { previews++; } }, user: { role: 'owner' } }) };
  await ui.mount(wrapper); await settle();
  assert.ok(has('当前显示已保存配置'));
  const advanced = document.querySelectorAll('.voice-advanced'); assert.equal(advanced.length, 2); assert.ok([...advanced].every(el => !el.open));
  ui.button('播报总开关').click(); await settle(); assert.ok(has('有未保存的修改'));
  ui.button('试听测试').click(); await settle(); assert.equal(previews, 1); assert.ok(has('试听当前编辑内容'));
  state.active = false; await settle(); assert.equal(stopped, 1); assert.ok(has('有未保存的修改'));
  state.active = true; await settle();
  ui.button('保存播报配置').click(); await settle(); assert.ok(has('当前显示已保存配置'));
});

test('gift edits retain every keystroke, reject invalid states and submit freshly parsed cents', async () => {
  const f = fixture();
  await ui.mount(Sale, { workspace: f.workspace, scope, type: 'recharge', member, configuration: config });
  await ui.input('.recharge-content input[inputmode=decimal]', '100');
  const gift = document.querySelector('[aria-label="赠送金额"]');
  gift.focus();
  for (const value of ['2', '2.', '2.5']) {
    gift.value = value; gift.setSelectionRange(value.length, value.length);
    gift.dispatchEvent(new window.Event('input', { bubbles: true })); await settle();
    assert.equal(gift.value, value);
    assert.equal(gift.selectionStart, value.length);
    assert.equal(ui.button('核对金额').disabled, value === '2.');
    if (value === '2.') { await review(); assert.equal(document.querySelector('.feedback-dialog'), null); }
  }
  assert.match(document.querySelector('.recharge-totals').textContent, /102\.50/);
  await review(); assert.match(document.querySelector('.feedback-dialog').textContent, /赠送额度¥2\.50/);
  ui.button('返回修改').click();
  for (const invalid of ['2.00.5', '-1', '0.001', 'Infinity']) {
    await ui.input('[aria-label="赠送金额"]', invalid); await review();
    assert.equal(document.querySelector('.feedback-dialog'), null);
    assert.equal(ui.button('核对金额').disabled, true);
    assert.equal(f.writes.length, 0);
  }
  for (const value of ['0', '12.50', '', '2.5']) {
    await ui.input('[aria-label="赠送金额"]', value); await review();
    assert.ok(document.querySelector('.feedback-dialog'));
    if (value !== '2.5') ui.button('返回修改').click();
  }
  ui.button('确认充值').click(); await settle();
  assert.equal(f.writes.length, 1); assert.equal(f.writes[0].draft.giftCents, '250');
});

test('editing after review invalidates its snapshot, including programmatic invalid input', async () => {
  const f = fixture();
  await ui.mount(Sale, { workspace: f.workspace, type: 'recharge', member, configuration: config });
  await ui.input('.recharge-content input[inputmode=decimal]', '100');
  await ui.input('[aria-label="赠送金额"]', '2.5'); await review();
  const confirm = ui.button('确认充值');
  await ui.input('[aria-label="赠送金额"]', '2.00.5');
  assert.equal(document.querySelector('.feedback-dialog'), null);
  confirm.click(); await settle(); assert.equal(f.writes.length, 0);
});

test('archived members expose history but no new cashier action or configuration read', async () => {
  const f = fixture(), archived = { ...member, archivedAt: '2026-11-26T00:00:00Z' };
  const read = f.workspace.read;
  f.workspace.read = async (method, input) => method === 'listMembers'
    ? { items: [archived], total: 1, nextCursor: null } : method === 'getMember' ? archived : read(method, input);
  await ui.mount(Members, { workspace: f.workspace, owner: true, writable: true, cashierWritable: true, feature: () => true, balanceFilter: 'archived' });
  await settle();
  assert.equal(document.querySelector('.customer-consume'), null);
  ui.button(member.name).click(); await settle();
  assert.equal(document.querySelector('.member-detail-actions'), null);
  assert.ok(ui.button('查看会员流水'));
  assert.equal(f.reads.filter(row => row.method === 'getConfiguration').length, 0);
});

test('云账本核对扣款时断网保留项目并撤回确认，恢复后不会自动扣款', async () => {
  const f = fixture();
  await ui.mount(Cashier); await settle();
  ui.button('为产品回归会员扣款').click(); await settle();
  document.querySelector('.service-preset').click(); await settle();
  ui.button('核对扣款').click(); await settle();
  assert.ok(ui.button('确认扣款'));
  f.session.state.online = false; await settle();
  assert.equal(document.querySelector('.sale-review'), null);
  assert.ok(has('网络已断开，暂不能入账'));
  assert.ok(document.querySelector('.consume-review').disabled);
  assert.ok(document.querySelector('.picked-summary').textContent.includes('剪发'));
  await review();
  assert.equal(document.querySelector('.sale-review'), null);
  assert.equal(f.writes.length, 0);
  f.session.state.online = true; await settle();
  assert.equal(f.writes.length, 0);
  ui.button('核对扣款').click(); await settle();
  ui.button('确认扣款').click(); await settle();
  assert.equal(f.writes.length, 1);
  assert.equal(f.writes[0].draft.itemsSummary, '剪发');
});

test('独立离线账本断网仍能核对并完成本机扣款', async () => {
  const f = fixture({ mode: 'standalone', online: false });
  await ui.mount(Cashier); await settle();
  assert.equal(has('云账本离线'), false);
  ui.button('为产品回归会员扣款').click(); await settle();
  document.querySelector('.service-preset').click(); await settle();
  ui.button('核对扣款').click(); await settle();
  ui.button('确认扣款').click(); await settle();
  assert.equal(f.writes.length, 1);
  assert.equal(f.writes[0].draft.amountCents, '3500');
});

test('回到前台需重新核验时展示恢复状态，核验期间的联网事件只补查一次', async () => {
  const f = fixture();
  await ui.mount(Cashier); await settle();
  let checks = 0, release;
  f.session.publishAccess = () => { f.session.state.deviceAccess.allowed = false; };
  f.session.heartbeat = async () => {
    if (++checks === 1) await new Promise(resolve => { release = resolve; });
    f.session.state.deviceAccess.allowed = true;
  };
  f.listeners.get('appStateChange')({ isActive: false });
  f.listeners.get('appStateChange')({ isActive: true }); await settle();
  assert.ok(has('正在恢复连接'));
  assert.equal(document.querySelector('input[autocomplete="current-password"]'), null);
  window.dispatchEvent(new window.Event('online')); window.dispatchEvent(new window.Event('online'));
  release(); await settle();
  assert.equal(checks, 2);
  assert.ok(has('产品回归会员'));
  assert.equal(f.writes.length, 0);
});

test('header registration and the profile editor share online and standalone write availability', async () => {
  const f = fixture({ online: false }); await ui.mount(Cashier); await settle();
  assert.equal(ui.button('新增会员').disabled, true);
  assert.ok(has('云账本记账和修改资料需联网'));
  assert.ok(has('云账本离线，只能查阅'));
  assert.ok(ui.button('重新连接'));
  assert.equal(document.querySelector('.customer-consume'), null);
  ui.button('新增会员').click(); await settle();
  assert.equal(document.querySelector('.profile-sheet'), null);
  f.session.state.online = true; await settle();
  assert.equal(ui.button('新增会员').disabled, false);
  ui.button('新增会员').click(); await settle(); assert.ok(document.querySelector('.profile-sheet'));
  ui.unmount(); fixture({ online: false, mode: 'standalone' }); await ui.mount(Cashier); await settle();
  assert.equal(ui.button('新增会员').disabled, false);
  ui.button('新增会员').click(); await settle(); assert.ok(document.querySelector('.profile-sheet'));
});

test('Android return and identity refresh choose an authorized home for every feature combination', async () => {
  for (const features of [['core', 'reports'], ['core', 'cashier'], ['core', 'members'], ['core', 'voice'], ['core', 'settings'], [...LICENSE_FEATURES]]) {
    const f = fixture(); f.session.state.deviceAccess.features = features;
    await ui.mount(Cashier); await settle();
    const expected = features.includes('members') ? '会员收银' : features.includes('cashier') || features.includes('reports') ? '财务流水' : '账号与设置';
    const current = () => document.querySelector('.app-nav [aria-current=page]')?.getAttribute('aria-label');
    assert.equal(current(), expected);
    for (let i = 0; i < 2; i++) { await f.listeners.get('backButton')(); await settle(); assert.equal(current(), expected); }
    f.session.state.generation++; await settle(); assert.equal(current(), expected);
    if (!features.includes('members')) {
      assert.equal(document.querySelector('[aria-label="会员档案"]'), null);
      assert.equal(f.reads.filter(row => row.method === 'listMembers').length, 0);
    }
    if (features.includes('cashier') && !features.includes('reports')) assert.ok(document.querySelector('[aria-label="财务流水"]'));
    ui.unmount();
  }
});

test('reports keep the successful date and breakdown scope while drafts and account revisions change', async () => {
  const f = fixture(); await ui.mount(Reports, { workspace: f.workspace, initialPeriod: 'today' }); await settle();
  const label = document.querySelector('.cash-period').textContent;
  const original = f.reads.find(row => row.method === 'reportBusiness').input;
  await ui.input('[aria-label="统计周期"]', 'custom', 'change');
  const dates = document.querySelectorAll('input[type=date]');
  await ui.input('input[type=date]', '2026-10-01');
  dates[1].value = '2026-10-02'; dates[1].dispatchEvent(new window.Event('input', { bubbles: true })); await settle();
  assert.equal(document.querySelector('.cash-period').textContent, label);
  assert.ok(has('日期已修改，点击查询后更新'));
  assert.equal(f.reads.filter(row => row.method === 'reportBusiness').length, 1);
  f.workspace.state.revision++; await settle();
  assert.equal(document.querySelector('.cash-period').textContent, label);
  assert.equal(f.reads.filter(row => row.method === 'reportBusiness').at(-1).input.from, original.from);
  await review();
  assert.equal(document.querySelector('.cash-period').textContent, '2026-10-01 至 2026-10-02');
  assert.equal(f.reads.filter(row => row.method === 'reportBreakdown').at(-1).input.from, f.reads.filter(row => row.method === 'reportBusiness').at(-1).input.from);
  assert.equal(document.querySelectorAll('.cash-snapshot').length, 1);
  assert.ok(has('0.01–50元')); assert.ok(has('低余额名单含零余额'));
  assert.equal(has('可用储值总额'), false); assert.equal(has('待收欠款总额'), false);
  assert.equal(document.querySelector('.cash-balance-distribution').open, false);
});

test('invalid report requests discard results and supersede an earlier in-flight query', async () => {
  const f = fixture(), read = f.workspace.read, pending = [];
  f.workspace.read = (method, input) => method === 'reportBusiness'
    ? new Promise(resolve => pending.push({ input, resolve })) : read(method, input);
  await ui.mount(Reports, { workspace: f.workspace, initialPeriod: 'today' }); await settle();
  await ui.input('[aria-label="统计周期"]', 'custom', 'change');
  await ui.input('input[type=date]', '2026-10-01');
  const last = document.querySelectorAll('input[type=date]')[1];
  last.value = '2026-10-02'; last.dispatchEvent(new window.Event('input', { bubbles: true })); await review();
  const makeReport = request => businessReportResult(businessReportInput(request.input), { daily: [], balances: {}, ranking: [], consumeMemberCount: '0' });
  pending[1].resolve(makeReport(pending[1])); await settle();
  assert.equal(document.querySelector('.cash-period').textContent, '2026-10-01 至 2026-10-02');
  pending[0].resolve(makeReport(pending[0])); await settle();
  assert.equal(document.querySelector('.cash-period').textContent, '2026-10-01 至 2026-10-02');
  await ui.input('input[type=date]', '2026-10-03'); await review();
  assert.equal(document.querySelector('.cash-overview'), null); assert.ok(has('结束日期不能早于起始日期'));
  await ui.input('input[type=date]', '2026-10-01'); await review();
  await ui.input('input[type=date]', '2026-10-03'); await review();
  pending[2].resolve(makeReport(pending[2])); await settle();
  assert.equal(document.querySelector('.cash-overview'), null);
  assert.equal(document.querySelector('[role=status]'), null);
});

test('store settings retain legacy thanks data while directing all recharge copy editing to voice settings', async () => {
  const profile = { name: '合成门店', rechargeThanks: '保留已有旧字段', version: 3 }, saves = [];
  await ui.mount(Store, { profile, saveProfile: async (value, version) => { saves.push({ value, version }); return { ...value, version: 4 }; } });
  assert.equal(document.querySelector('textarea[maxlength="300"]'), null);
  assert.ok(has('充值播报文案在“语音播报设置”中统一编辑'));
  await ui.input('input[maxlength="128"]', '新门店'); await review();
  assert.equal(saves[0].value.rechargeThanks, profile.rechargeThanks);
  assert.equal(saves[0].version, 3); assert.ok(has('门店设置已保存'));
});

test('automatic report refresh retains the most recently submitted scope while its first request is pending', async () => {
  const f = fixture(), read = f.workspace.read, pending = [];
  await ui.mount(Reports, { workspace: f.workspace, initialPeriod: 'today' }); await settle();
  f.workspace.read = (method, input) => method === 'reportBusiness'
    ? new Promise(resolve => pending.push({ input, resolve })) : read(method, input);
  await ui.input('[aria-label="统计周期"]', 'custom', 'change');
  await ui.input('input[type=date]', '2026-10-01');
  const last = document.querySelectorAll('input[type=date]')[1];
  last.value = '2026-10-02'; last.dispatchEvent(new window.Event('input', { bubbles: true })); await review();
  f.workspace.state.revision++; await settle();
  assert.equal(pending.length, 2); assert.deepEqual(pending[0].input, pending[1].input);
  const report = request => businessReportResult(businessReportInput(request.input), { daily: [], balances: {}, ranking: [], consumeMemberCount: '0' });
  pending[1].resolve(report(pending[1])); await settle();
  pending[0].resolve(report(pending[0])); await settle();
  assert.equal(document.querySelector('.cash-period').textContent, '2026-10-01 至 2026-10-02');
  await ui.input('input[type=date]', '2026-10-03'); await review();
  f.workspace.state.revision++; await settle();
  assert.equal(pending.length, 2); assert.equal(document.querySelector('.cash-overview'), null);
  assert.ok(has('结束日期不能早于起始日期'));
});

// ---- 整合轮 I1：各路移交项接线 ----
const archiveStub = (calls = []) => ({ canSave: true, native: true, calls, pending: () => null, forgetPreview() {},
  async save() { calls.push('save'); return { status: 'saved-verified', fileName: 'book.json', byteLength: 10, contextChanged: false }; },
  async chooseRestore() { return { status: 'cancelled' }; }, async restore() { return { status: 'restored' }; } });
const key = (type, init = {}) => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: type, bubbles: true, cancelable: true, ...init }));
test('standalone owners are reminded to back up, and a verified backup clears the reminder through the workbench event', async () => {
  const f = fixture({ mode: 'standalone', online: false }); f.archive = archiveStub();
  await ui.mount(Cashier); await settle(); f.workspace.state.revision++; await until(() => has('还没有备份过账本'));
  ui.button('账号与设置').click(); await settle(); ui.button('数据备份与恢复').click(); await until(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === '导出并核验外部文件'));
  ui.button('导出并核验外部文件').click(); await until(() => has('外部文件已保存并读回核验'));
  assert.equal(has('还没有备份过账本'), false); assert.equal(has('天没有备份账本'), false);
  const backup = document.querySelector('[aria-label="账本备份和恢复"]');
  assert.ok(backup);
  ui.button('返回设置').click(); await settle(); ui.button('账号与连接').click(); await settle();
  assert.ok(backup.closest('[style*="display: none"]'), '切到账号页后备份操作必须隐藏');
  ui.button('返回设置').click(); await settle(); ui.button('数据备份与恢复').click(); await settle();
  assert.equal(document.querySelector('[aria-label="账本备份和恢复"]'), backup);
  assert.equal(backup.closest('[style*="display: none"]'), null);
});
test('a stale backup is reported with its age, and backups are not requested for empty books, cloud books or cashiers', async () => {
  const scoped = backupScopeKey(scope), eight = 8 * 24 * 60 * 60 * 1000;
  let f = fixture({ mode: 'standalone', online: false }); recordBackup(scoped, { fileName: 'old.json' }, Date.now() - eight);
  await ui.mount(Cashier); await settle(); f.workspace.state.revision++; await until(() => has('已 8 天没有备份账本')); ui.unmount();
  f = fixture({ mode: 'standalone', online: false }); recordBackup(scoped, { fileName: 'new.json' }, Date.now() - 1000);
  await ui.mount(Cashier); await settle(); f.workspace.state.revision++; await settle(); await settle(); assert.equal(has('备份账本'), false); assert.equal(has('还没有备份过账本'), false); ui.unmount();
  f = fixture({ mode: 'standalone', online: false }); const read = f.workspace.read;
  f.workspace.read = async (method, input) => { const value = await read(method, input); if (method === 'reportBusiness') value.balances.memberCount = 0; return value; };
  await ui.mount(Cashier); await settle(); f.workspace.state.revision++; await settle(); await settle(); assert.equal(has('还没有备份过账本'), false); ui.unmount();
  f = fixture({ mode: 'standalone', online: false }); f.session.state.user.role = 'cashier';
  await ui.mount(Cashier); await settle(); f.workspace.state.revision++; await settle(); await settle(); assert.equal(has('还没有备份过账本'), false); ui.unmount();
  f = fixture({ mode: 'cloud' }); await ui.mount(Cashier); await settle(); f.workspace.state.revision++; await settle(); await settle(); assert.equal(has('还没有备份过账本'), false);
});
test('the account page keeps a sync status row for cloud books only, and its button syncs the workspace', async () => {
  const f = fixture(); let syncs = 0; f.workspace.sync = async () => { syncs++; };
  await ui.mount(Cashier); await settle(); ui.button('账号与设置').click(); await settle(); ui.button('账号与连接').click(); await settle();
  assert.ok(document.querySelector('[aria-label="同步状态"]'));
  const before = syncs; ui.button('立即同步').click(); await settle(); assert.equal(syncs, before + 1);
  ui.button('退出所有设备').click(); await settle();
  assert.match(document.querySelector('#confirm-modal-message').textContent, /云端会话.*联网核验或离线授权到期/);
  ui.button('取消', document.querySelector('.confirm-dialog')).click(); await settle();
  ui.unmount(); fixture({ mode: 'standalone', online: false }); await ui.mount(Cashier); await settle();
  ui.button('账号与设置').click(); await settle(); ui.button('账号与连接').click(); await settle();
  assert.equal(document.querySelector('[aria-label="同步状态"]'), null); assert.ok(has('独立离线账本'));
});
test('a blocked voice playback tells the cashier once to preview in voice settings; other failures stay silent; the subscription ends on unmount', async t => {
  const listeners = new Set();
  t.mock.method(VoicePlayer.prototype, 'onFailure', function onFailure(listener) { listeners.add(listener); return () => listeners.delete(listener); });
  fixture(); await ui.mount(Cashier); await settle(); assert.equal(listeners.size, 1);
  [...listeners][0]({ code: 'VOICE_TIMEOUT', blocked: false }); await settle(); assert.equal(has('语音被系统拦截'), false);
  [...listeners][0]({ code: 'VOICE_PLAYBACK_BLOCKED', blocked: true }); await settle(); assert.ok(has('语音被系统拦截，请到语音设置试听一次'));
  ui.unmount(); assert.equal(listeners.size, 0);
});
test('unsaved settings are flagged on the overview and confirmed before signing out; Esc and Android back close that confirmation first', async () => {
  const f = fixture({ mode: 'standalone', online: false }); let logouts = 0; f.session.logout = async () => { logouts++; };
  await ui.mount(Cashier); await settle(); ui.button('账号与设置').click(); await settle(); ui.button('门店设置').click(); await settle();
  await ui.input('form input[maxlength="128"]', '门店草稿'); ui.button('返回设置').click(); await settle();
  assert.ok(document.querySelector('#settings-dirty-store')?.textContent.includes('未保存'));
  assert.equal(document.querySelector('[aria-label="服务与价格"]').getAttribute('aria-describedby'), 'settings-description-configuration');
  assert.ok(document.getElementById('settings-description-configuration').textContent.includes('充值套餐'));
  assert.equal(document.querySelector('[aria-label="门店设置"]').getAttribute('aria-describedby'), 'settings-dirty-store settings-description-store');
  ui.button('账号与连接').click(); await settle();
  ui.button('退出登录 / 切换账号').click(); await settle();
  assert.ok(document.querySelector('[role="alertdialog"]')?.textContent.includes('有未保存的修改'));
  assert.equal(document.activeElement.textContent.trim(), '继续编辑');
  key('Escape'); await settle(); assert.equal(document.querySelector('[role="alertdialog"]'), null); assert.equal(logouts, 0);
  ui.button('退出登录 / 切换账号').click(); await settle(); assert.ok(document.querySelector('[role="alertdialog"]'));
  await f.listeners.get('backButton')(); await settle(); assert.equal(document.querySelector('[role="alertdialog"]'), null); assert.equal(logouts, 0);
  ui.button('退出登录 / 切换账号').click(); await settle(); ui.button('退出并丢弃').click(); await settle(); assert.equal(logouts, 1);
});
test('signing out without unsaved settings does not ask for confirmation', async () => {
  const f = fixture({ mode: 'standalone', online: false }); let logouts = 0; f.session.logout = async () => { logouts++; };
  await ui.mount(Cashier); await settle(); ui.button('账号与设置').click(); await settle(); ui.button('账号与连接').click(); await settle();
  ui.button('退出登录 / 切换账号').click(); await settle(); assert.equal(document.querySelector('[role="alertdialog"]'), null); assert.equal(logouts, 1);
});
test('the customer filter ignores the desktop sidebar when measuring the menu and still stops above the mobile bottom bar', async () => {
  const nav = document.createElement('nav'); nav.className = 'app-nav'; nav.getBoundingClientRect = () => ({ top: 0, height: 900 });
  const originalMedia = window.matchMedia;
  try {
    for (const [desktop, expected] of [[true, '380px'], [false, '44px']]) {
      window.matchMedia = () => ({ matches: desktop });
      await ui.mount(CustomerFilter, { open: true, filter: 'all' }); document.body.append(nav); await settle();
      window.dispatchEvent(new window.Event('resize')); await settle();
      assert.equal(document.querySelector('.customer-filter-menu').style.maxHeight, expected);
    }
  } finally { window.matchMedia = originalMedia; nav.remove(); }
});
