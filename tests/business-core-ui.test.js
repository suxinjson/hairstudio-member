import test, { before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { vueUi } from './helpers/vue-ui.mjs';
import { businessReportInput, businessReportResult } from '../src/relational-reports.js';

// B 路（核心业务页面）修复回归：键盘录入、分页与刷新、可访问性、应用内确认、桌面表格。
const epoch = '00000000-0000-4000-8000-000000000202';
const scope = { storeId: 'b-store', actorId: 'b-owner', deviceId: 'b-device-2026', ledgerEpoch: epoch };
const configuration = { version: '0', services: [], rechargePlans: [], rechargeSettings: { giftEnabled: false, giftRateBasisPoints: 0 } };
const person = (id, name, balanceCents = '0', extra = {}) => ({ id, name, phone: '13800138000', notes: '', tags: [], balanceCents, version: '0', accountVersion: '0', archivedAt: null, createdAt: '2026-11-25T00:00:00.000Z', updatedAt: '2026-11-25T00:00:00.000Z', ...extra });
const entry = (id, extra = {}) => ({ id, type: 'consume', memberId: 'm1', memberName: '乙会员', deltaCents: '-3500', balanceAfterCents: '6500', itemsSummary: '剪发 ' + id, occurredAt: '2026-11-25T02:00:00.000Z', confirmedAt: '2026-11-25T02:00:01.000Z', ...extra });
let ui, reactive, components, workspace, reads, submits, handler;
before(async t => {
  ui = await vueUi(t);
  globalThis.requestAnimationFrame = callback => setTimeout(() => callback(Date.now()), 0);
  globalThis.cancelAnimationFrame = id => clearTimeout(id);
  ({ reactive } = await import('vue'));
  components = {};
  for (const name of ['RelationalSale', 'RelationalMembers', 'RelationalLedger', 'RelationalReports', 'FinancialOverview', 'TransactionCard', 'RelationalPending', 'RelationalOpenings']) {
    components[name] = await ui.component(new URL('../src/components/' + name + '.vue', import.meta.url));
  }
});
beforeEach(() => {
  reads = []; submits = []; handler = () => undefined;
  workspace = {
    mode: 'online', storage: { getItem: () => null }, getScope: () => scope,
    state: reactive({ book: scope, revision: 1, busy: false, pending: null, pendingError: '' }),
    async read(method, input) {
      reads.push({ method, input });
      const custom = handler(method, input);
      if (custom !== undefined) return custom;
      if (method === 'listMembers') return { items: [person('m1', '乙会员')], nextCursor: null };
      if (method === 'getMember') return person('m1', '乙会员');
      if (method === 'getConfiguration') return configuration;
      if (method === 'listLedger') return { items: [], nextCursor: null };
      if (method === 'getMemberTotals') return { netRechargeCents: '0', netConsumptionCents: '0' };
      if (method === 'reportBreakdown') return { items: [], nextCursor: null };
      throw new Error('Unexpected read ' + method);
    },
    async submit(kind, draft) { submits.push({ kind, draft }); return { entryId: 'b-entry-1', balanceAfterCents: '100', accountVersion: '1' }; }
  };
});
afterEach(() => { ui.unmount(); delete window.matchMedia; delete window.ResizeObserver; delete globalThis.Capacitor; });
const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); await ui.nextTick(); } };
const text = () => document.querySelector('#app').textContent;
const has = value => text().includes(value);
async function until(check) { for (let i = 0; i < 100 && !check(); i++) await settle(); assert.ok(check(), text()); }
const press = (key, target = document.body, init = {}) => {
  const event = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event); return event;
};
const stubMedia = matches => { window.matchMedia = query => ({ matches: matches(query), media: query, addEventListener() {}, removeEventListener() {} }); };
const desktopMedia = () => stubMedia(query => query.includes('min-width: 1024px'));
const saleProps = (extra = {}) => ({ workspace, scope, type: 'consume', member: person('m1', '乙会员', '50000'), configuration, ...extra });

test('B-02/A-02: 物理键盘可录入金额，Enter 核对，核对弹窗打开后按键不再改动金额', async () => {
  await ui.mount(components.RelationalSale, saleProps());
  for (const key of ['1', '2', '.', '5', '0']) { press(key); await ui.nextTick(); }
  assert.equal(document.querySelector('.consume-amount-display').textContent.trim(), '12.50');
  press('Backspace'); await ui.nextTick();
  assert.equal(document.querySelector('.consume-amount-display').textContent.trim(), '12.5');
  const enter = press('Enter'); await ui.nextTick();
  assert.equal(enter.defaultPrevented, true);
  assert.ok(document.querySelector('.feedback-dialog'), '回车后应显示核对弹窗');
  press('9'); await ui.nextTick();
  assert.equal(document.querySelector('.consume-amount-display').textContent.trim(), '12.5');
  assert.ok(document.querySelector('.feedback-dialog'));
  assert.equal(submits.length, 0);
});

test('B-02: 焦点在输入框里的按键归输入框，不被金额键盘截走；Delete 清空；空值上的 00 被忽略', async () => {
  await ui.mount(components.RelationalSale, saleProps());
  press('5', document.querySelector('.consume-content input')); await ui.nextTick();
  assert.equal(document.querySelector('.consume-amount-display').textContent.trim(), '0.00');
  ui.button('00').click(); await ui.nextTick();
  assert.equal(document.querySelector('.consume-amount-display').textContent.trim(), '0.00');
  press('8'); await ui.nextTick(); press('8'); await ui.nextTick();
  assert.equal(document.querySelector('.consume-amount-display').textContent.trim(), '88');
  press('Delete'); await ui.nextTick();
  assert.equal(document.querySelector('.consume-amount-display').textContent.trim(), '0.00');
});

test('B-02: 金额输入框清洗粘贴内容；鼠标键盘环境下显示并作为初始聚焦，触屏手机保持原样', async () => {
  await ui.mount(components.RelationalSale, saleProps());
  const input = () => document.querySelector('input[aria-label="扣款金额"]');
  assert.equal(input().classList.contains('consume-amount-input-visible'), false);
  assert.equal(input().hasAttribute('data-initial-focus'), false);
  await ui.input('input[aria-label="扣款金额"]', '¥1,234.56');
  assert.equal(input().value, '1234.56');
  ui.unmount();
  stubMedia(query => query.includes('pointer: fine'));
  await ui.mount(components.RelationalSale, saleProps());
  assert.equal(input().classList.contains('consume-amount-input-visible'), true);
  assert.equal(input().hasAttribute('data-initial-focus'), true);
  assert.equal(document.querySelector('button.consume-amount-display'), null);
  for (const raw of ['12,50', '12，50', '-100', '1e3', '12.349', '1.2.3', '1234567890123']) {
    await ui.input('input[aria-label="扣款金额"]', raw);
    assert.equal(input().value, raw);
    assert.equal(input().getAttribute('aria-invalid'), 'true');
    assert.ok(document.querySelector('.consume-review').disabled);
    press('Enter', input()); await ui.nextTick();
    assert.equal(document.querySelector('.feedback-dialog'), null);
    assert.equal(submits.length, 0);
  }
  await ui.input('input[aria-label="扣款金额"]', '20');
  assert.equal(document.querySelector('#consume-amount-error'), null);
  const toggle = ui.button('显示数字键盘');
  toggle.click(); await ui.nextTick();
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  ui.button('收起数字键盘').click(); await ui.nextTick();
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(input().value, '20');
  assert.equal(submits.length, 0);
  const entered = press('Enter', input()); await ui.nextTick();
  assert.equal(entered.defaultPrevented, true);
  assert.ok(document.querySelector('.feedback-dialog'));
  ui.unmount();
  await ui.mount(components.RelationalSale, saleProps({ type: 'recharge' }));
  assert.equal(document.querySelector('.recharge-currency-input').hasAttribute('data-initial-focus'), true);
});

test('手机点选服务后修改数量、填备注、返回再核对，成交与会员记录保留项目名且只刷新一次', async () => {
  const services = [{ id: 'a', name: '洗剪吹', priceCents: '3500' }, { id: 'b', name: '造型', priceCents: '3500' }];
  const calls = [];
  handler = method => {
    if (method === 'getConfiguration') return { ...configuration, services };
    if (method === 'listMembers') return { items: [person('m1', '乙会员', '50000')], nextCursor: null };
    if (method === 'listLedger') return { items: [entry('old', { itemsSummary: '自定义消费', items: [{ serviceId: 'a', name: '原剪发', quantity: 1 }] })], nextCursor: null };
  };
  const submit = workspace.submit;
  workspace.submit = async (...args) => { const result = await submit(...args); workspace.state.revision++; return result; };
  await ui.mount(components.RelationalMembers, { workspace, writable: true, owner: true, cashierWritable: true, feature: () => true, announce: (_result, draft) => calls.push(draft) });
  await settle();
  ui.button('为乙会员扣款').click(); await settle();
  assert.equal(document.querySelector('.consume-keypad'), null);
  document.querySelector('.service-preset').click(); await ui.nextTick();
  ui.button('增加洗剪吹').click(); await ui.nextTick();
  document.querySelectorAll('.service-preset')[1].click(); await ui.nextTick();
  assert.equal(document.querySelector('.consume-amount-display').textContent, '105.00');
  assert.ok(!document.querySelector('.manage-services-btn'));
  await ui.input('.consume-content input[type="text"]', '偏爱自然卷');
  ui.button('核对扣款').click(); await ui.nextTick();
  assert.ok(document.querySelector('.sale-review-items').textContent.includes('洗剪吹 × 2'));
  ui.button('返回修改').click(); await ui.nextTick();
  ui.button('减少洗剪吹').click(); await ui.nextTick();
  ui.button('核对扣款').click(); await ui.nextTick();
  const before = reads.filter(row => row.method === 'listMembers').length;
  ui.button('确认扣款').click(); await settle();
  assert.equal(submits.length, 1);
  const result = submits[0].draft;
  assert.equal(result.amountCents, '7000');
  assert.equal(result.remark, '偏爱自然卷');
  assert.equal(result.itemsSummary, '洗剪吹、造型');
  assert.deepEqual(result.items.map(item => item.serviceId), ['a','b']);
  assert.equal(calls[0].itemsSummary, result.itemsSummary);
  assert.ok(has(result.itemsSummary));
  assert.equal(reads.filter(row => row.method === 'listMembers').length, before + 1);
  ui.button('乙会员').click(); await settle();
  assert.ok(has('原剪发'));
  assert.equal(has('自定义消费'), false);
});

test('手机流水以成交名称为准，缺少明细时仍可看备注，组合支付显示所有渠道', async () => {
  await ui.mount(components.TransactionCard, { workspace, entry: entry('t2', {
    itemsSummary: '自定义消费', remark: '轻剪', items: [{ serviceId: 'a', name: '洗剪吹', quantity: 1, lineTotalCents: '3500' }]
  }) });
  assert.equal(document.querySelector('.transaction-summary').textContent, '洗剪吹');
  document.querySelector('.card-main').click(); await ui.nextTick();
  assert.equal(document.querySelector('.item-name').textContent, '洗剪吹');
  assert.equal(document.querySelector('.remark').textContent, '轻剪');
  await ui.mount(components.TransactionCard, { workspace, entry: entry('t3', { itemsSummary: '自定义消费', remark: '旧单原备注' }) });
  assert.equal(document.querySelector('.transaction-summary').textContent, '备注 · 旧单原备注');
  document.querySelector('.card-main').click(); await ui.nextTick();
  assert.equal(document.querySelector('.remark').textContent, '旧单原备注');
  await ui.mount(components.TransactionCard, { workspace, entry: entry('t4', {
    type: 'recharge', recharge: { actualPayCents: '3500', giftCents: '0' }, payments: [{ method: '微信' }, { method: '现金' }], remark: '会员节'
  }) });
  document.querySelector('.card-main').click(); await ui.nextTick();
  assert.ok(has('微信、现金') && has('会员节'));
});

test('500 项服务只渲染首屏，搜索后选择并明确切回手输不会携带上次项目', async () => {
  const services = Array.from({ length: 500 }, (_, id) => ({ id: 's' + id, name: '护理' + id, priceCents: '1000' }));
  await ui.mount(components.RelationalSale, saleProps({ configuration: { ...configuration, services } }));
  assert.equal(document.querySelectorAll('.service-preset').length, 9);
  await ui.input('.service-search', '护理499');
  const preset = document.querySelector('.service-preset');
  preset.click(); await ui.nextTick();
  assert.ok(document.querySelector('.picked-summary').textContent.includes('护理499'));
  ui.button('核对扣款').click(); await ui.nextTick();
  assert.ok(document.querySelector('.sale-review-items').textContent.includes('护理499'));
  ui.button('返回修改').click(); await ui.nextTick();
  ui.button('清空项目并改为手输金额').click(); await ui.nextTick();
  assert.equal(document.querySelector('.consume-amount-display').textContent, '0.00');
  ui.button('1').click(); await ui.nextTick();
  document.querySelector('.keypad-confirm').click(); await ui.nextTick();
  ui.button('确认扣款').click(); await settle();
  assert.equal(submits[0].draft.amountCents, '100');
  assert.equal(submits[0].draft.items[0].serviceId, undefined);
  assert.equal(submits[0].draft.itemsSummary, '自定义消费');
});

test('B-16: 已填写金额时点背景只提示、不丢弃；点 ✕ 才关闭；没填内容时点背景直接关闭', async () => {
  let closed = 0;
  await ui.mount(components.RelationalSale, saleProps({ onClose: () => { closed++; } }));
  press('1'); await ui.nextTick();
  document.querySelector('.app-modal-backdrop').click(); await ui.nextTick();
  assert.equal(closed, 0); assert.ok(has('还没有提交'));
  assert.equal(document.querySelector('.consume-amount-display').textContent.trim(), '1');
  ui.button('关闭消费扣款').click(); await ui.nextTick();
  assert.equal(closed, 1);
  await ui.mount(components.RelationalSale, saleProps({ onClose: () => { closed++; } }));
  document.querySelector('.app-modal-backdrop').click(); await ui.nextTick();
  assert.equal(closed, 2);
});

test('B-14/B-10: 点备注后可点「改金额」回到数字键盘；按钮置灰时有原因说明', async () => {
  await ui.mount(components.RelationalSale, saleProps());
  assert.ok(has('输入扣款金额后即可核对'));
  document.querySelector('.consume-content input').dispatchEvent(new window.FocusEvent('focus')); await ui.nextTick();
  assert.equal(document.querySelector('.consume-keypad'), null);
  ui.button('返回数字键盘修改金额').click(); await ui.nextTick();
  assert.ok(document.querySelector('.consume-keypad'));
  workspace.state.pending = { id: 'x' }; await ui.nextTick();
  assert.ok(has('有一笔操作待确认'));
});

test('B-20/B-19: 充值方案与收款方式带选中语义；冲正面板是对话框且原因必填', async () => {
  await ui.mount(components.RelationalSale, saleProps({ type: 'recharge', configuration: { ...configuration, rechargePlans: [{ id: 'p1', payCents: '10000', giftCents: '0' }] } }));
  const plan = [...document.querySelectorAll('button')].find(el => el.textContent.includes('¥100.00'));
  assert.equal(plan.getAttribute('aria-pressed'), 'false'); plan.click(); await ui.nextTick();
  assert.equal(plan.getAttribute('aria-pressed'), 'true');
  const radios = [...document.querySelectorAll('[role="radio"]')];
  assert.deepEqual(radios.map(el => el.textContent.trim()), ['微信', '支付宝', '现金', '银行卡']);
  assert.equal(radios[0].getAttribute('aria-checked'), 'true');
  radios[2].click(); await ui.nextTick();
  assert.equal(radios[2].getAttribute('aria-checked'), 'true');
  ui.unmount();
  await ui.mount(components.RelationalSale, saleProps({ type: 'reverse', entry: { id: 'e1', type: 'consume', deltaCents: '-1000' } }));
  const dialog = document.querySelector('[role="dialog"][aria-labelledby="reverse-sheet-title"]');
  assert.ok(dialog); assert.equal(dialog.getAttribute('aria-modal'), 'true');
  assert.equal(document.querySelector('input[placeholder="填写冲正原因"]').hasAttribute('data-initial-focus'), true);
  ui.button('录入金额错误').click(); await ui.nextTick();
  assert.equal(document.querySelector('input[placeholder="填写冲正原因"]').value, '录入金额错误');
});

test('B-17: 提交超过 12 秒仍无结果时提供「先离开」，且不重复提交', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let release, closed = 0;
  workspace.submit = () => new Promise(resolve => { release = resolve; });
  await ui.mount(components.RelationalSale, saleProps({ type: 'recharge', onClose: () => { closed++; } }));
  await ui.input('input[inputmode=decimal]', '1'); ui.button('核对金额').click(); await ui.nextTick();
  ui.button('确认充值').click(); await ui.nextTick();
  assert.equal(has('先离开，稍后核对'), false);
  t.mock.timers.tick(12100); await ui.nextTick();
  assert.ok(has('先离开，稍后核对'));
  ui.button('先离开，稍后核对').click(); await ui.nextTick();
  assert.equal(closed, 1);
  release({ entryId: 'late', balanceAfterCents: '1', accountVersion: '1' });
});

function ledgerPages() {
  const pages = { start: { items: [entry('a1'), entry('a2')], nextCursor: 'p2' }, p2: { items: [entry('b1'), entry('b2')], nextCursor: 'p3' }, p3: { items: [entry('c1')], nextCursor: null } };
  return cursor => pages[cursor || 'start'];
}

test('B-36/B-05: 流水有上一页；翻页期间保留旧页；账本变化原地刷新当前页而不是回到首页', async () => {
  const page = ledgerPages(); let gate = null;
  handler = (method, input) => {
    if (method !== 'listLedger') return undefined;
    if (input.cursor === 'p3' && gate) return gate.promise;
    return page(input.cursor);
  };
  await ui.mount(components.RelationalLedger, { workspace, owner: true });
  await until(() => has('剪发 a1'));
  assert.equal(ui.button('‹ 上一页').disabled, true);
  ui.button('下一页').click(); await until(() => has('剪发 b1'));
  assert.ok(has('第 2 页')); assert.equal(has('剪发 a1'), false);
  ui.button('‹ 上一页').click(); await until(() => has('剪发 a1'));
  ui.button('下一页').click(); await until(() => has('剪发 b1'));
  // 翻到第 3 页的请求悬而未决：旧页保持可见，不被转圈替换
  let release; gate = { promise: new Promise(resolve => { release = resolve; }) };
  ui.button('下一页').click(); await settle();
  assert.ok(has('剪发 b1'), '新页到达前应保留旧页');
  assert.equal(has('正在查询流水记录'), false); assert.ok(has('更新中'));
  release(page('p3')); await until(() => has('剪发 c1'));
  gate = null;
  const before = reads.filter(row => row.method === 'listLedger').length;
  workspace.state.revision++; await until(() => reads.filter(row => row.method === 'listLedger').length === before + 1);
  assert.equal(reads.filter(row => row.method === 'listLedger').at(-1).input.cursor, 'p3');
  assert.ok(has('剪发 c1'));
});

test('B-05: 隐藏的页面只标记过期，重新显示时才刷新一次', async () => {
  const observers = [];
  window.ResizeObserver = class { constructor(callback) { observers.push(callback); } observe() {} disconnect() {} };
  await ui.mount(components.RelationalLedger, { workspace, owner: true });
  await until(() => reads.some(row => row.method === 'listLedger'));
  const count = () => reads.filter(row => row.method === 'listLedger').length, initial = count();
  observers.at(-1)([{ contentRect: { width: 0, height: 0 } }]); await ui.nextTick();
  workspace.state.revision++; workspace.state.revision++; await settle();
  assert.equal(count(), initial, '隐藏页不应发请求');
  observers.at(-1)([{ contentRect: { width: 640, height: 900 } }]); await settle();
  assert.equal(count(), initial + 1, '再次显示只补一次刷新');
});

test('B-41/B-39: 流水空态可一键清除筛选；本页合计只汇总当前页', async () => {
  handler = (method, input) => method === 'listLedger' ? (input.kind === 'consume' ? { items: [], nextCursor: null } : { items: [entry('a1'), entry('r1', { type: 'recharge', deltaCents: '10000', recharge: { actualPayCents: '10000', giftCents: '0' } })], nextCursor: null }) : undefined;
  await ui.mount(components.RelationalLedger, { workspace, owner: true });
  await until(() => has('本页充值入账'));
  assert.ok(has('¥100.00')); assert.ok(has('¥35.00'));
  await ui.input('#ledger-kind', 'consume', 'change');
  await until(() => has('没有符合条件的交易流水记录'));
  ui.button('清除筛选，查看全部流水').click(); await until(() => has('剪发 a1'));
  assert.equal(document.querySelector('#ledger-kind').value, '');
});

test('B-37/B-38: 流水卡片是带 aria-expanded 的按钮，Enter / 空格展开，时间按营业日 UTC+8', async t => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 10, 27, 0, 30));
  await ui.mount(components.TransactionCard, { workspace, entry: entry('t1', { occurredAt: '2026-11-25T16:30:00Z' }), owner: true });
  const header = document.querySelector('.card-main');
  assert.equal(header.getAttribute('role'), 'button'); assert.equal(header.getAttribute('tabindex'), '0');
  assert.equal(header.getAttribute('aria-expanded'), 'false');
  assert.ok(has('昨天 00:30'));
  assert.equal(document.querySelector('.expand-indicator svg').getAttribute('aria-hidden'), 'true');
  press('Enter', header); await ui.nextTick();
  assert.equal(header.getAttribute('aria-expanded'), 'true');
  const detail = document.getElementById(header.getAttribute('aria-controls'));
  assert.ok(detail); assert.ok(detail.textContent.includes('账务冲正'));
  press(' ', header); await ui.nextTick();
  assert.equal(header.getAttribute('aria-expanded'), 'false');
  assert.ok(has('-¥35.00'));
});

test('B-25: 归档用应用内确认并写明不可恢复，取消不会提交；不再调用原生 confirm', async () => {
  let native = 0; globalThis.confirm = () => { native++; return true; };
  await ui.mount(components.RelationalMembers, { workspace, owner: true, writable: true, cashierWritable: true, feature: () => true });
  await until(() => has('乙会员'));
  ui.button('乙会员').click(); await until(() => has('收起档案'));
  ui.button('归档').click(); await ui.nextTick();
  const dialog = document.querySelector('.confirm-dialog');
  assert.ok(dialog); assert.ok(dialog.textContent.includes('不可恢复')); assert.ok(dialog.textContent.includes('乙会员'));
  ui.button('先不归档').click(); await ui.nextTick();
  assert.equal(document.querySelector('.confirm-dialog'), null);
  assert.equal(submits.length, 0);
  ui.button('归档').click(); await ui.nextTick();
  ui.button('确认归档（不可恢复）').click(); await until(() => submits.length === 1);
  assert.equal(submits[0].draft.type, 'member.archive');
  assert.equal(native, 0);
});

test('后台快捷键聚焦会员搜索，清空无结果的关键词时保留余额筛选', async () => {
  desktopMedia();
  handler = (method, input) => method === 'listMembers' && input.search ? { items: [], nextCursor: null } : undefined;
  await ui.mount(components.RelationalMembers, { workspace, showSearch: true, feature: () => true });
  await until(() => has('乙会员'));
  ui.button('低余额').click(); await settle();
  const selector = '[aria-label="搜索会员"]';
  assert.ok(press('/').defaultPrevented);
  assert.equal(document.activeElement, document.querySelector(selector));
  await ui.input(selector, '未登记');
  ui.button('查询').click(); await settle();
  ui.button('清除搜索条件').click(); await settle();
  assert.equal(document.activeElement, document.querySelector(selector));
  assert.equal(document.activeElement.value, '');
  assert.equal(reads.at(-1).input.search, '');
  assert.equal(reads.at(-1).input.balance, 'low');
  assert.ok(has('乙会员'));
  assert.equal(submits.length, 0);
});

test('B-28/B-29: 会员表单手机号就地校验；有改动时关闭先应用内确认', async () => {
  await ui.mount(components.RelationalMembers, { workspace, writable: true, feature: () => true, showSearch: true });
  await until(() => has('乙会员'));
  ui.button('登记会员').click(); await ui.nextTick();
  await ui.input('input[placeholder="会员姓名"]', '新会员');
  await ui.input('input[type=tel]', 'abc');
  ui.button('保存档案').click(); await ui.nextTick();
  const problem = document.getElementById('editor-phone-error');
  assert.ok(problem && problem.textContent.includes('手机号格式不正确'));
  assert.equal(document.querySelector('input[type=tel]').getAttribute('aria-invalid'), 'true');
  assert.equal(submits.length, 0);
  ui.button('关闭').click(); await ui.nextTick();
  assert.ok(document.querySelector('.confirm-dialog').textContent.includes('放弃未保存的修改'));
  ui.button('继续编辑').click(); await ui.nextTick();
  assert.ok(document.getElementById('member-editor-title'));
  ui.button('取消').click(); await ui.nextTick(); ui.button('放弃修改').click(); await settle();
  assert.equal(document.getElementById('member-editor-title'), null);
  // 没有改动时直接关闭，不弹确认
  ui.button('登记会员').click(); await ui.nextTick(); ui.button('取消').click(); await ui.nextTick();
  assert.equal(document.getElementById('member-editor-title'), null); assert.equal(document.querySelector('.confirm-dialog'), null);
});

test('B-33: 会员行按钮名称是姓名，电话 / 备注 / 最近消费作为描述', async () => {
  handler = method => method === 'listMembers' ? { items: [person('m1', '乙会员', '100', { notes: '喜欢短发' })], nextCursor: null } : undefined;
  await ui.mount(components.RelationalMembers, { workspace, writable: true, feature: () => true });
  await until(() => has('乙会员'));
  const open = document.querySelector('.customer-open');
  assert.equal(open.getAttribute('aria-label'), '乙会员');
  const description = open.getAttribute('aria-describedby').split(' ').map(id => document.getElementById(id).textContent).join(' ');
  assert.ok(description.includes('138 0013 8000') && description.includes('喜欢短发') && description.includes('暂无有效消费'));
});

test('B-24/B-04: 桌面端会员是可排序的表格，↑↓ 在行间移动，N 新建；手机仍是卡片', async () => {
  desktopMedia();
  handler = method => method === 'listMembers' ? { items: [person('m1', '丙会员', '900'), person('m2', '甲会员', '-100'), person('m3', '乙会员', '10000')], total: 3, nextCursor: null } : undefined;
  await ui.mount(components.RelationalMembers, { workspace, owner: true, writable: true, cashierWritable: true, feature: () => true });
  await until(() => document.querySelector('table.member-table'));
  assert.equal(document.querySelector('.customer-row'), null);
  const names = () => [...document.querySelectorAll('[data-member-open]')].map(el => el.textContent.trim().replace(/^./, ''));
  assert.deepEqual(names(), ['丙会员', '甲会员', '乙会员']);
  ui.button('余额，点击排序（仅本页）').click(); await ui.nextTick();
  assert.deepEqual(names(), ['甲会员', '丙会员', '乙会员']);
  assert.equal([...document.querySelectorAll('th')].find(el => el.textContent.includes('余额')).getAttribute('aria-sort'), 'ascending');
  ui.button('余额，点击排序（仅本页）').click(); await ui.nextTick();
  assert.deepEqual(names(), ['乙会员', '丙会员', '甲会员']);
  const buttons = [...document.querySelectorAll('[data-member-open]')];
  buttons[0].focus(); press('ArrowDown', buttons[0]); assert.equal(document.activeElement, buttons[1]);
  press('ArrowUp', buttons[1]); assert.equal(document.activeElement, buttons[0]);
  assert.ok(has('欠款 ¥1.00')); assert.ok(has('¥100.00'));
  press('n'); await ui.nextTick();
  assert.ok(document.getElementById('member-editor-title'));
});

test('B-26: 收银规则读取在同一账本版本内复用，读取时的提示固定在屏幕底部', async () => {
  await ui.mount(components.RelationalMembers, { workspace, owner: true, writable: true, cashierWritable: true, feature: () => true });
  await until(() => has('乙会员'));
  let release; const gate = new Promise(resolve => { release = resolve; });
  handler = method => method === 'getConfiguration' ? gate : undefined;
  ui.button('为乙会员扣款').click(); await ui.nextTick();
  const pill = [...document.querySelectorAll('[role=status]')].find(el => el.textContent.includes('正在读取收银规则'));
  assert.ok(pill); assert.ok(pill.className.includes('fixed'));
  release(configuration); await until(() => document.querySelector('.consume-sheet'));
  ui.button('关闭消费扣款').click(); await ui.nextTick();
  const count = () => reads.filter(row => row.method === 'getConfiguration').length, loaded = count();
  ui.button('为乙会员扣款').click(); await until(() => document.querySelector('.consume-sheet'));
  assert.equal(count(), loaded, '同一账本版本内不应重复读取收银规则');
});

test('B-27: 成功回执固定在底部、可关闭并自动消失', async t => {
  await ui.mount(components.RelationalMembers, { workspace, owner: true, writable: true, cashierWritable: true, feature: () => true });
  await until(() => has('乙会员'));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  ui.button('为乙会员充值').click(); await until(() => document.querySelector('.recharge-sheet'));
  await ui.input('input[inputmode=decimal]', '1'); ui.button('核对金额').click(); await ui.nextTick();
  ui.button('确认充值').click(); await until(() => has('已确认原单 b-entry-1'));
  const toast = document.querySelector('.member-toast');
  assert.ok(toast); assert.ok(toast.className.includes('fixed')); assert.ok(toast.textContent.includes('¥1.00') || toast.textContent.includes('¥'));
  t.mock.timers.tick(9100); await ui.nextTick();
  assert.equal(document.querySelector('.member-toast'), null);
});

test('B-05/B-44: 报表刷新时保留旧结果，不整页换成转圈；隐藏时不请求', async () => {
  const observers = [];
  window.ResizeObserver = class { constructor(callback) { observers.push(callback); } observe() {} disconnect() {} };
  const pending = [];
  let hold = false;
  const report = input => businessReportResult(businessReportInput(input), { daily: [], balances: {}, ranking: [{ memberId: 'm1', name: '乙会员', netConsumptionCents: '3500' }], consumeMemberCount: '1' });
  handler = (method, input) => {
    if (method === 'reportBreakdown') return { items: [], nextCursor: null };
    if (method !== 'reportBusiness') return undefined;
    return hold ? new Promise(resolve => pending.push(() => resolve(report(input)))) : report(input);
  };
  await ui.mount(components.RelationalReports, { workspace, initialPeriod: 'today' });
  await until(() => document.querySelector('.cash-overview'));
  hold = true; workspace.state.revision++; await settle();
  assert.equal(pending.length, 1);
  assert.ok(document.querySelector('.cash-overview'), '刷新期间旧结果仍在');
  assert.ok(has('正在更新报表')); assert.equal(has('正在计算经营报表'), false);
  pending[0](); await until(() => !has('正在更新报表'));
  observers.at(-1)([{ contentRect: { width: 0, height: 0 } }]); await ui.nextTick();
  workspace.state.revision++; await settle();
  assert.equal(pending.length, 1, '隐藏时不应发起报表请求');
  observers.at(-1)([{ contentRect: { width: 600, height: 800 } }]); await settle();
  assert.equal(pending.length, 2);
  pending[1](); await settle();
});

test('B-46/B-42: 报表排行可点进会员流水；点趋势图数据点显示当天金额；金额列右对齐', async t => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 10, 25, 10));
  const report = input => businessReportResult(businessReportInput(input), { daily: [{ date: '2026-11-25', actualPayCents: '12345', rechargeCount: '1', consumptionCents: '3500', consumeCount: '1' }], balances: {}, ranking: [{ memberId: 'm1', name: '乙会员', netConsumptionCents: '350000' }], consumeMemberCount: '1' });
  handler = (method, input) => method === 'reportBusiness' ? report(input) : method === 'reportBreakdown' ? { items: [], nextCursor: null } : undefined;
  const picked = [];
  await ui.mount(components.RelationalReports, { workspace, initialPeriod: 'month', onViewMember: (id, name) => picked.push([id, name]) });
  await until(() => document.querySelector('.cash-overview'));
  const row = [...document.querySelectorAll('ol button')].find(el => el.textContent.includes('乙会员'));
  assert.ok(row.textContent.includes('¥3,500.00'));
  row.click(); assert.deepEqual(picked, [['m1', '乙会员']]);
  const hit = document.querySelector('svg[aria-label="充值与消费趋势图"] rect[role="button"]');
  assert.ok(hit); hit.dispatchEvent(new window.Event('click', { bubbles: true })); await ui.nextTick();
  assert.ok(has('充值到账') && has('消费扣款'));
  assert.ok([...document.querySelectorAll('th')].some(el => el.textContent.trim() === '净充值' && el.className.includes('text-right')));
});

test('B-48/B-49: 概览子区块读取失败时显示原因，不再误报暂无数据；刷新期间保留旧值', async t => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 10, 25, 10));
  let breakdownFails = true, today = '12345';
  const report = input => businessReportResult(businessReportInput(input), { daily: [{ date: '2026-11-25', actualPayCents: today, rechargeCount: '1' }], balances: {}, ranking: [{ memberId: 'm1', name: '乙会员', netConsumptionCents: '100' }], consumeMemberCount: '1' });
  handler = (method, input) => {
    if (method === 'reportBusiness') return report(input);
    if (method === 'reportBreakdown') { if (breakdownFails) throw new Error('热门项目读取失败'); return { items: [{ name: '剪发', quantity: 3, amountCents: '100' }], nextCursor: null }; }
    return undefined;
  };
  await ui.mount(components.FinancialOverview, { workspace });
  await until(() => has('热门项目读取失败'));
  assert.ok(has('读取失败：热门项目读取失败'));
  breakdownFails = false; today = '99900';
  workspace.state.revision++; await until(() => has('剪发'));
  assert.equal(has('读取失败'), false);
  assert.ok(has('实收充值 + 消费扣款'), '「净收益」应改为如实描述当前算法的标签');
  assert.equal(has('净收益'), false);
});

test('B-50: 活跃会员排行是按钮，可键盘进入流水', async () => {
  const report = input => businessReportResult(businessReportInput(input), { daily: [], balances: {}, ranking: [{ memberId: 'm1', name: '乙会员', netConsumptionCents: '100' }], consumeMemberCount: '1' });
  handler = (method, input) => method === 'reportBusiness' ? report(input) : method === 'reportBreakdown' ? { items: [], nextCursor: null } : undefined;
  const picked = [];
  await ui.mount(components.FinancialOverview, { workspace, onViewMember: (id, name) => picked.push([id, name]) });
  await until(() => document.querySelector('.ranking-button'));
  document.querySelector('.ranking-button').click(); assert.deepEqual(picked, [['m1', '乙会员']]);
  assert.ok(document.querySelector('.top-services .insight-action'), '热门项目卡片也有键盘可达的入口按钮');
});

test('B-57: 待办「结束」使用应用内确认，不调用原生 confirm', async () => {
  let native = 0; globalThis.confirm = () => { native++; return true; };
  const finished = [];
  workspace.state.pending = { id: 'pending-rejected-1', rejection: true };
  workspace.acknowledgeRejected = async id => { finished.push(id); workspace.state.pending = null; };
  await ui.mount(components.RelationalPending, { workspace, owner: true });
  assert.ok(has('这笔操作被拒绝了，没有入账'));
  ui.button('结束待办').click(); await ui.nextTick();
  assert.ok(document.querySelector('.confirm-dialog'));
  ui.button('先不结束').click(); await ui.nextTick();
  assert.deepEqual(finished, []);
  ui.button('结束待办').click(); await ui.nextTick();
  ui.button('确认结束').click(); await until(() => finished.length === 1);
  assert.deepEqual(finished, ['pending-rejected-1']); assert.equal(native, 0);
});

test('B-53/B-10: 期初校验码接受大写并自动转小写，按钮置灰时说明原因', async () => {
  await ui.mount(components.RelationalOpenings, { workspace });
  const upper = 'ABCDEF0123456789'.repeat(4);
  assert.ok(has('先填写上面两个校验码'));
  await ui.input('details input[maxlength="64"]', upper);
  assert.equal(document.querySelector('details input[maxlength="64"]').value, upper.toLowerCase());
  assert.ok(has('内容校验码还没填写'));
  assert.equal(document.querySelector('input[type=file]').disabled, true);
  await ui.input('details label + label input[maxlength="64"]', upper.slice(0, 60));
  assert.ok(has('还差 4 位'));
  await ui.input('details label + label input[maxlength="64"]', upper);
  assert.ok(has('校验码格式正确'));
  assert.equal(document.querySelector('input[type=file]').disabled, false);
});
