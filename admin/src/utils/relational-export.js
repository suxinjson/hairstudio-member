import { canonicalJSON } from '../../../src/canonical-json.js';
import { byteLength } from '../../../src/data-limits.js';
import { displayCents } from '../../../src/relational-presentation.js';
import { versionOf } from '../../../src/relational-contract.js';

export { relationalExportBook } from '../../../src/relational-export-sheet.js';

export const EXPORT_ROWS = 5000;
// 导出范围:对应服务端 listMembers 的 balance 筛选(all=在册,archived=已归档)。默认导出全部(含已归档)。
export const EXPORT_SCOPES = Object.freeze({
  all: { label: '全部会员(含已归档)', balances: ['all', 'archived'] },
  active: { label: '仅在册会员', balances: ['all'] },
  archived: { label: '仅已归档会员', balances: ['archived'] },
  positive: { label: '有余额的会员', balances: ['positive'] },
  low: { label: '低余额会员(0–50 元)', balances: ['low'] },
  debt: { label: '欠款会员', balances: ['debt'] }
});
const EXPORT_BYTES = 12 * 1024 * 1024;
const members = ['会员编号', '姓名', '手机号', '标签', '备注', '剩余可用余额(元)', '资料版本', '账户版本', '建档时间(UTC)', '归档时间(UTC)'];
const text = value => value == null ? '' : String(value);
const memberRow = row => [row.id, row.name, row.phone, (row.tags ?? []).join('；'), row.notes, displayCents(row.balanceCents), row.version, row.accountVersion, row.createdAt, row.archivedAt].map(text);

export async function collectMemberExport(workspace, { signal, progress = () => {}, scope: exportScope = 'all' } = {}) {
  const balances = EXPORT_SCOPES[exportScope]?.balances;
  if (!balances) throw new Error('导出范围无效');
  const scope = workspace.getScope(), identity = canonicalJSON(scope);
  const check = () => {
    if (signal?.aborted || !scope || canonicalJSON(workspace.getScope()) !== identity) throw new Error('导出已取消或登录身份已变化');
  };
  async function watermark() {
    check(); const head = await workspace.read('getExportWatermark'); check();
    if (head?.storeId !== scope.storeId || head.ledgerEpoch !== scope.ledgerEpoch) throw new Error('门店账本已变化，请重新导出');
    return versionOf(head.cursor, '导出水位');
  }
  const start = await watermark(), rows = [members], ids = new Set(); let size = 0;
  for (const balance of balances) {
    let cursor;
    do {
      check(); const page = await workspace.read('listMembers', { balance, cursor, limit: 100 }); check();
      for (const row of page.items) {
        if (ids.has(row.id)) throw new Error('导出期间资料改变，请重新导出');
        ids.add(row.id);
        const cells = memberRow(row); size += byteLength(JSON.stringify(cells));
        if (ids.size > EXPORT_ROWS || size > EXPORT_BYTES) throw new Error('已读取 ' + ids.size.toLocaleString() + ' 行,超出单次 ' + EXPORT_ROWS.toLocaleString() + ' 行 / 12 MiB 的导出上限。请在“导出范围”中选择更小的范围分次导出,或使用业务备份。');
        rows.push(cells);
      }
      progress(ids.size);
      if (page.nextCursor && (!page.items.length || page.nextCursor === cursor)) throw new Error('导出分页未前进，请重试');
      cursor = page.nextCursor;
    } while (cursor);
  }
  if (await watermark() !== start) throw new Error('导出期间账本有变动，请稍后重试');
  check(); return { name: '会员档案', rows };
}
