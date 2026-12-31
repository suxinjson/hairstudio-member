import { consumptionSummary } from './relational-sales.js';
import { centsString } from './ledger-domain.js';

export function displayCents(raw) {
  if (typeof raw !== 'string' || !/^(?:0|-?[1-9]\d{0,50})$/.test(raw)) return '—';
  const cents = BigInt(raw), absolute = cents < 0n ? -cents : cents;
  return (cents < 0n ? '-' : '') + (absolute / 100n).toString() + '.' + String(absolute % 100n).padStart(2, '0');
}

export function displayAbsoluteCents(raw) {
  const value = displayCents(raw);
  return value.startsWith('-') ? value.slice(1) : value;
}

// 界面展示用金额：千分位 + 统一负号位置（-¥1,234.00）。仍以分（字符串）为输入，不经过浮点。
// 语音播报与表单回填继续使用 displayCents（无千分位），避免朗读和输入出现逗号。
export function formatYuan(raw) {
  const text = displayCents(raw);
  if (text === '—') return text;
  const negative = text.startsWith('-'), [whole, fraction] = (negative ? text.slice(1) : text).split('.');
  return (negative ? '-' : '') + '¥' + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + fraction;
}
export function formatYuanAbs(raw) {
  const text = formatYuan(raw);
  return text.startsWith('-') ? text.slice(1) : text;
}
// 流水金额：入账带 +，扣减带 -，零不带符号。
export function formatSignedYuan(raw) {
  const text = formatYuan(raw);
  if (text === '—' || text.startsWith('-')) return text;
  return raw === '0' ? text : '+' + text;
}

const pad = value => String(value).padStart(2, '0');
// 营业日（UTC+8）时间：今天 / 昨天 HH:mm，其余 M月D日 HH:mm（跨年带年份）。与设备时区无关。
export function formatBusinessTime(value, { relative = true } = {}) {
  const date = new Date(value || '');
  if (!Number.isFinite(date.valueOf())) return '';
  const shifted = new Date(date.valueOf() + BUSINESS_OFFSET * 60000), now = new Date(Date.now() + BUSINESS_OFFSET * 60000);
  const day = shifted.toISOString().slice(0, 10), clock = pad(shifted.getUTCHours()) + ':' + pad(shifted.getUTCMinutes());
  if (relative && day === now.toISOString().slice(0, 10)) return '今天 ' + clock;
  if (relative && day === new Date(now.valueOf() - 86400000).toISOString().slice(0, 10)) return '昨天 ' + clock;
  return (shifted.getUTCFullYear() === now.getUTCFullYear() ? '' : shifted.getUTCFullYear() + '年') + (shifted.getUTCMonth() + 1) + '月' + shifted.getUTCDate() + '日 ' + clock;
}
// 表格与导出用的完整时间：YYYY-MM-DD HH:mm（UTC+8）。
export function formatBusinessStamp(value) {
  const date = new Date(value || '');
  if (!Number.isFinite(date.valueOf())) return '';
  const shifted = new Date(date.valueOf() + BUSINESS_OFFSET * 60000);
  return shifted.toISOString().slice(0, 10) + ' ' + pad(shifted.getUTCHours()) + ':' + pad(shifted.getUTCMinutes());
}

const genericNames = new Set(['自定义消费', '消费', '消费扣款']);
export function consumptionLineName(item, entry) {
  if (item.serviceId || !genericNames.has(item.name)) return item.name;
  const saved = entry?.itemsSummary?.trim();
  if (entry?.items?.length === 1 && saved && !genericNames.has(saved)) return saved;
  return item.name === '自定义消费' ? '手输金额' : item.name;
}

// A note is useful context on older manual entries, never evidence of a service ID.
export function consumptionLabel(entry) {
  const summary = consumptionSummary(entry);
  if (entry.items?.some(row => row.serviceId) || !genericNames.has(summary)) return summary;
  const note = entry.remark?.trim();
  return note ? '备注 · ' + note : summary === '自定义消费' ? '手输金额' : '消费扣款';
}

export function announceRelationalSale(player, result, draft, member) {
  const common = { name: member.name, balance: displayCents(result.balanceAfterCents) };
  if (draft.type === 'recharge') return player.broadcast('recharge', { ...common, amount: displayCents(draft.actualPayCents),
    gift: displayCents(draft.giftCents), totalCredit: displayCents(result.deltaCents) });
  if (draft.type === 'consume') return player.broadcast('consume', { ...common, amount: displayCents(draft.amountCents), items: consumptionSummary(draft) });
}

export function yuanCents(raw, { positive = false } = {}) {
  const parts = /^(\d{1,17})(?:\.(\d{1,2}))?$/.exec(String(raw).trim());
  if (!parts) throw new Error('请输入非负金额（元），最多两位小数');
  const cents = BigInt(parts[1]) * 100n + BigInt((parts[2] ?? '').padEnd(2, '0'));
  if (positive && cents === 0n) throw new Error('金额必须大于零');
  return centsString(cents);
}

export const BUSINESS_OFFSET = 480;
export const todayBusiness = () => new Date(Date.now() + BUSINESS_OFFSET * 60000).toISOString().slice(0, 10);
export function businessDays(first, last) {
  const date = day => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) throw new Error('请填写起止日期');
    const utc = new Date(day + 'T00:00:00.000Z');
    if (!Number.isFinite(utc.valueOf()) || utc.toISOString().slice(0, 10) !== day) throw new Error('日期无效');
    return utc.valueOf() - BUSINESS_OFFSET * 60000;
  };
  const from = date(first), to = date(last) + 86400000;
  if (from >= to) throw new Error('结束日期不能早于起始日期');
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() };
}

export function suggestedGift(actualPayCents, settings) {
  return settings.giftEnabled ? centsString((BigInt(actualPayCents) * BigInt(settings.giftRateBasisPoints) + 5000n) / 10000n) : '0';
}
