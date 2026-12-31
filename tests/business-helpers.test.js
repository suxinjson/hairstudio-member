import { consumptionSummary } from '../src/relational-sales.js';
import { consumptionLabel, announceRelationalSale } from '../src/relational-presentation.js';
import { sqliteSales } from '../src/relational-sqlite-sales.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { amountKeyAction, appendAmountChar, isEditableTarget, sanitizeAmountInput } from '../src/components/business-amount.js';
import { csvCell, toCsv } from '../src/components/business-export.js';
import { sharedRead } from '../src/components/business-report-cache.js';
import { ariaSort, nextSort, sortRows } from '../src/components/business-view.js';
import { displayCents, formatBusinessStamp, formatBusinessTime, formatSignedYuan, formatYuan, formatYuanAbs } from '../src/relational-presentation.js';
import { moneyToCent, isValidMoney } from '../src/money.js';

test('历史名称来自明细快照，备注只能作为备注，长摘要不截断项目名', () => {
  const old = { type: 'consume', itemsSummary: '自定义消费', remark: '座位 1', items: [{ serviceId: 'old', name: '旧服务', quantity: 2 }] };
  assert.equal(consumptionLabel(old), '旧服务 ×2');
  assert.equal(consumptionLabel({ itemsSummary: '旧摘要' }), '旧摘要');
  assert.equal(consumptionLabel({ ...old, items: [] }), '备注 · 座位 1');
  assert.equal(consumptionLabel({ ...old, items: [{ name: '自定义消费', quantity: 1 }], itemsSummary: '旧摘要' }), '旧摘要');
  const names = Array.from({ length: 100 }, (_, i) => ({ name: '护理' + i + '🌿'.repeat(60), quantity: 2 }));
  const summary = consumptionSummary({ items: names });
  assert.ok(summary.length <= 512 && summary.endsWith(' ×2…等100项'));
  let spoken;
  announceRelationalSale({ broadcast: (_kind, info) => { spoken = info.items; } }, { balanceAfterCents: '1200' }, { ...old, amountCents: '1000' }, { name: '小张' });
  assert.equal(spoken, '旧服务 ×2');
});

test('手机流水按类型分批读明细，保留同步时全表核验', async () => {
  const calls = [];
  const sales = sqliteSales({ storeId: 's', all: async (sql, params) => { calls.push([sql,params.length-1]); return []; } });
  for (const [kind, count] of [['consume', 4], ['recharge', 2], ['reversal', 0]]) {
    calls.length = 0;
    const rows = Array.from({ length: 25 }, (_, i) => ({ kind, entry_id: 'e' + i }));
    const details = await sales.read(rows.map(row => row.entry_id), rows);
    assert.equal(details.size, 25);
    assert.equal(calls.length, count);
    assert.ok(calls.every(([sql, n]) => n <= (sql.includes('consumption_items') ? 8 : 48)));
  }
  await sales.read(['check']);
  assert.equal(calls.length, 3);
});

test('金额输入只规范化合法格式，拒绝歧义、负数、超长和超精度金额', () => {
  for (const raw of ['¥1,2a3.456', '12,50', '12，50', '-100', '12.349', '1e3', '1.2.3', 'abc', '1 2', '12¥3', '1'.repeat(13)]) {
    assert.equal(sanitizeAmountInput(raw), null, raw);
  }
  assert.equal(sanitizeAmountInput(''), '');
  assert.equal(sanitizeAmountInput('007.5'), '7.5');
  assert.equal(sanitizeAmountInput('.5'), '0.5');
  assert.equal(sanitizeAmountInput('12。5'), '12.5');
  assert.equal(sanitizeAmountInput('￥ 1,234,567.89'), '1234567.89');
  // 清洗后的结果必须是 moneyToCent 能接受的分（整数）口径
  assert.equal(moneyToCent(sanitizeAmountInput('¥1,234.5')), 123450);
  assert.equal(isValidMoney(sanitizeAmountInput('0.')), true);
});

test('屏幕小键盘追加规则：忽略空值上的 00、重复小数点和第三位小数（B-21）', () => {
  assert.equal(appendAmountChar('', '00'), null);
  assert.equal(appendAmountChar('0', '00'), null);
  assert.equal(appendAmountChar('5', '00'), '500');
  assert.equal(appendAmountChar('', '.'), '0.');
  assert.equal(appendAmountChar('1.5', '.'), null);
  assert.equal(appendAmountChar('1.25', '3'), null);
  assert.equal(appendAmountChar('1.2', '00'), '1.20');
  assert.equal(appendAmountChar('0', '7'), '7');
  assert.equal(appendAmountChar('123456789', '1'), null);
});

test('物理键盘动作映射：数字、小数点、退格、Delete 清空、Enter；带修饰键或输入法组合时忽略', () => {
  assert.deepEqual(amountKeyAction({ key: '7' }), { type: 'char', value: '7' });
  assert.deepEqual(amountKeyAction({ key: 'Decimal' }), { type: 'char', value: '.' });
  assert.deepEqual(amountKeyAction({ key: '.' }), { type: 'char', value: '.' });
  assert.deepEqual(amountKeyAction({ key: 'Backspace' }), { type: 'backspace' });
  assert.deepEqual(amountKeyAction({ key: 'Delete' }), { type: 'clear' });
  assert.deepEqual(amountKeyAction({ key: 'Enter' }), { type: 'confirm' });
  assert.equal(amountKeyAction({ key: '5', ctrlKey: true }), null);
  assert.equal(amountKeyAction({ key: '5', isComposing: true }), null);
  assert.equal(amountKeyAction({ key: 'a' }), null);
  assert.equal(isEditableTarget({ tagName: 'input' }), true);
  assert.equal(isEditableTarget({ tagName: 'BUTTON' }), false);
});

test('界面金额格式：千分位、统一的负号位置、非法输入显示破折号；语音用的 displayCents 不变', () => {
  assert.equal(formatYuan('1234567'), '¥12,345.67');
  assert.equal(formatYuan('-1200'), '-¥12.00');
  assert.equal(formatYuan('0'), '¥0.00');
  assert.equal(formatYuan('100000000'), '¥1,000,000.00');
  assert.equal(formatYuan(undefined), '—');
  assert.equal(formatYuanAbs('-1200'), '¥12.00');
  assert.equal(formatSignedYuan('5000'), '+¥50.00');
  assert.equal(formatSignedYuan('-3500'), '-¥35.00');
  assert.equal(formatSignedYuan('0'), '¥0.00');
  assert.equal(displayCents('1234567'), '12345.67');
  assert.equal(displayCents('-5'), '-0.05');
});

test('流水时间按营业日 UTC+8 显示，与设备时区无关', t => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 10, 27, 0, 30));
  assert.equal(formatBusinessTime('2026-11-26T16:30:00Z'), '今天 00:30');
  assert.equal(formatBusinessTime('2026-11-25T16:30:00Z'), '昨天 00:30');
  assert.equal(formatBusinessTime('2026-11-20T02:05:00Z'), '11月20日 10:05');
  assert.equal(formatBusinessTime('2025-01-02T02:05:00Z'), '2025年1月2日 10:05');
  assert.equal(formatBusinessTime('not-a-date'), '');
  assert.equal(formatBusinessStamp('2026-11-25T16:30:00Z'), '2026-11-26 00:30');
});

test('CSV：转义引号 / 逗号 / 换行，非数值单元格防公式注入，金额列保持负号', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('说"好"'), '"说""好"""');
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('+8613800138000'), "'+8613800138000");
  assert.equal(csvCell('-12.00', { numeric: true }), '-12.00');
  assert.equal(csvCell(null), '');
  const text = toCsv([{ label: '姓名', value: row => row.name }, { label: '余额(元)', value: row => displayCents(row.cents), numeric: true }], [{ name: '张三', cents: '-1250' }, { name: '=1+1', cents: '3' }]);
  assert.ok(text.startsWith('\uFEFF姓名,余额(元)\r\n'));
  assert.ok(text.includes('张三,-12.50\r\n'));
  assert.ok(text.includes("'=1+1,0.03\r\n"));
});

test('表头排序循环 升序 → 降序 → 恢复，金额按 BigInt 比较而不是字符串', () => {
  let sort = { key: '', direction: 'asc' };
  sort = nextSort(sort, 'amount'); assert.deepEqual(sort, { key: 'amount', direction: 'asc' });
  assert.equal(ariaSort(sort, 'amount'), 'ascending');
  sort = nextSort(sort, 'amount'); assert.equal(ariaSort(sort, 'amount'), 'descending');
  sort = nextSort(sort, 'amount'); assert.equal(ariaSort(sort, 'amount'), 'none');
  const rows = [{ c: '900' }, { c: '-100' }, { c: '10000' }];
  const value = row => BigInt(row.c);
  assert.deepEqual(sortRows(rows, { key: 'amount', direction: 'asc' }, value).map(row => row.c), ['-100', '900', '10000']);
  assert.deepEqual(sortRows(rows, { key: 'amount', direction: 'desc' }, value).map(row => row.c), ['10000', '900', '-100']);
  assert.equal(sortRows(rows, { key: '', direction: 'asc' }, value), rows);
});

test('报表读取去重：同一账本版本内几乎同时的相同读取共用一次请求，换版本或换参数则重新读取，失败不缓存', async t => {
  let now = 1000, calls = 0, fail = false;
  t.mock.method(Date, 'now', () => now);
  const workspace = { state: { revision: 1 }, async read(method, input) { calls++; if (fail) throw new Error('boom'); return { method, input, calls }; } };
  const first = sharedRead(workspace, 'reportBusiness', { from: 'a' });
  const second = sharedRead(workspace, 'reportBusiness', { from: 'a' });
  assert.equal(first, second); await first; assert.equal(calls, 1);
  await sharedRead(workspace, 'reportBusiness', { from: 'b' }); assert.equal(calls, 2);
  workspace.state.revision = 2;
  await sharedRead(workspace, 'reportBusiness', { from: 'a' }); assert.equal(calls, 3);
  now += 3500;
  await sharedRead(workspace, 'reportBusiness', { from: 'a' }); assert.equal(calls, 4);
  fail = true; now += 5000;
  await assert.rejects(sharedRead(workspace, 'reportBusiness', { from: 'c' }), /boom/);
  fail = false;
  await sharedRead(workspace, 'reportBusiness', { from: 'c' }); assert.equal(calls, 6);
});
