import { auditEventLabel, chinaDateStamp, formatAuditTime } from './audit-events.js';

export function sanitizeCellValue(val) {
  if (typeof val !== 'string') return val;
  const raw = String(val);
  // 若包含前导制表符/回车，或首字符为危险计算符号，在前面加单引号转义为纯文本，防止在 Office 中触发公式执行
  if (/^[\t\r]/.test(raw) || /^[=+\-@]/.test(raw.trim())) {
    return "'" + raw;
  }
  return raw.trim();
}

// Excel 单个工作表最多 1,048,576 行(含表头),单元格最多 32,767 个字符。
export const EXCEL_SHEET_ROWS = 1000000;
export const EXCEL_CELL_CHARS = 32000;
const CHUNK_ROWS = 5000;
const TRUNCATED = '…[已截断,完整内容请在页面展开查看]';
const columns = [{ wch: 12 }, { wch: 20 }, { wch: 16 }, { wch: 22 }, { wch: 28 }, { wch: 28 }, { wch: 45 }];

// 把 N 条记录分配到若干工作表,每张表不超过 EXCEL_SHEET_ROWS 条数据行。
export function planAuditSheets(count, perSheet = EXCEL_SHEET_ROWS) {
  const sheets = [];
  for (let start = 0; start < count; start += perSheet) sheets.push([start, Math.min(count, start + perSheet)]);
  return sheets.length ? sheets : [[0, 0]];
}

export function auditExportRow(l) {
  let details = JSON.stringify(l.details || {});
  if (details.length > EXCEL_CELL_CHARS) details = details.slice(0, EXCEL_CELL_CHARS) + TRUNCATED;
  return {
    '日志编号': l.id,
    '记录时间(北京时间)': formatAuditTime(l.received_at),
    '操作人': sanitizeCellValue(l.display_name || '系统'),
    '事件类型': sanitizeCellValue(auditEventLabel(l.event)),
    '事件标识': sanitizeCellValue(l.event || '—'),
    '客户端设备': sanitizeCellValue(l.device_id || '—'),
    '详情快照': details
  };
}

export const AUDIT_EXPORT_HEADER = Object.freeze(Object.keys(auditExportRow({})));
const yieldToMain = () => new Promise(resolve => setTimeout(resolve, 0));

// xlsx(约 500 KB)只在真正导出时加载;分块生成并在块间让出主线程,支持取消。
// 最后的 XLSX.writeFile 是同步的,无法在不新增 Worker 打包的前提下拆分。
export async function exportAuditLogsToExcel(logs, filename = '系统安全审计日志', { signal, onProgress = () => {} } = {}) {
  const XLSX = await import('xlsx');
  signal?.throwIfAborted();
  const book = XLSX.utils.book_new(), sheets = planAuditSheets(logs.length);
  for (const [index, [from, to]] of sheets.entries()) {
    let sheet = null;
    for (let start = from; start < to || !sheet; start += CHUNK_ROWS) {
      signal?.throwIfAborted();
      const rows = logs.slice(start, Math.min(to, start + CHUNK_ROWS)).map(auditExportRow);
      if (!sheet) sheet = XLSX.utils.json_to_sheet(rows, { header: [...AUDIT_EXPORT_HEADER] });
      else XLSX.utils.sheet_add_json(sheet, rows, { origin: -1, skipHeader: true, header: [...AUDIT_EXPORT_HEADER] });
      onProgress(Math.min(to, start + CHUNK_ROWS));
      if (start + CHUNK_ROWS < to) await yieldToMain(); else break;
    }
    sheet['!cols'] = columns;
    XLSX.utils.book_append_sheet(book, sheet, sheets.length > 1 ? '审计日志' + (index + 1) : '审计日志');
  }
  signal?.throwIfAborted();
  await yieldToMain();
  XLSX.writeFile(book, `${filename}_${chinaDateStamp()}.xlsx`);
  return { rows: logs.length, sheets: sheets.length };
}
