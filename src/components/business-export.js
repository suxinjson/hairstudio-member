// 电脑端导出 / 打印：只用页面已有数据，不需要服务端新接口。

// CSV 单元格。以 = + - @ 制表符 回车开头的文本会被 Excel 当成公式，非数值列统一前置单引号（CSV 注入防护）。
// 金额列（numeric）是程序生成的 -12.00 之类，不加前缀。
export function csvCell(value, { numeric = false } = {}) {
  let text = value === null || value === undefined ? '' : String(value);
  if (!numeric && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

// columns: [{ label, value: row => any, numeric?: boolean }]
export function toCsv(columns, rows) {
  const lines = [columns.map(column => csvCell(column.label)).join(',')];
  for (const row of rows) lines.push(columns.map(column => csvCell(column.value(row), column)).join(','));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

// 安卓壳（Capacitor）里没有浏览器下载能力，导出入口只在浏览器端出现。
export function canExportFiles() {
  return typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
    && !globalThis.Capacitor?.isNativePlatform?.();
}

export function downloadCsv(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename; link.rel = 'noopener'; link.style.display = 'none';
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const canPrint = () => typeof window !== 'undefined' && typeof window.print === 'function' && !globalThis.Capacitor?.isNativePlatform?.();
export function printPage() { window.print(); }
