// 全应用统一的日期时间展示：中国大陆门店，固定东八区、24 小时制，不依赖设备语言和时区。
export function formatDateTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}