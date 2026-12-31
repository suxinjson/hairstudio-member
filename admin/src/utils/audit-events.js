// 审计事件的内部标识 → 中文名称。标识来自 server 写入 audit_events 的事件名,
// 未登记的新事件原样显示标识,不会丢信息。
export const AUDIT_EVENT_LABELS = Object.freeze({
  login: '登录',
  logout_all: '退出全部设备',
  online: '设备上线',
  offline: '设备离线',
  sync_conflict_resolved: '同步冲突已处理',
  device_authorization_changed: '设备授权变更',
  store_profile_changed: '门店资料变更',
  user_created: '开通员工账号',
  user_permissions_changed: '员工权限/状态变更',
  voice_config_updated: '语音配置变更',
  task_completed: '业务任务完成',
  command_linked: '待确认操作已关联会员',
  command_cancelled: '待确认操作已取消',
  command_reviewed: '待确认操作已复核',
  command_rejected: '操作被拒绝',
  member_created: '新增会员',
  member_updated: '修改会员资料',
  member_archived: '归档会员',
  member_reactivated: '恢复会员',
  ledger_recharge: '充值',
  ledger_consume: '消费扣款',
  ledger_reversal: '冲正',
  account_opening_imported: '期初余额导入',
  configuration_updated: '服务与卡项配置变更',
  ledger_restored: '账本恢复',
  ledger_export_requested: '申请流水导出',
  ledger_export_discarded: '清除流水导出',
  ledger_export_download_authorized: '下载流水导出文件',
  batch_captured: '批量资料已捕获',
  batch_controlled: '批次状态变更'
});

export function auditEventLabel(event) {
  const key = String(event ?? '');
  return AUDIT_EVENT_LABELS[key] || key || '—';
}

// 列表里的"详情"单行摘要;完整内容在展开区查看。
export function auditDetailsSummary(details, limit = 120) {
  let text;
  try { text = details == null ? '' : typeof details === 'string' ? details : JSON.stringify(details); }
  catch { text = String(details); }
  return text.length > limit ? text.slice(0, limit) + '…' : text;
}

export function auditDetailsText(details) {
  try { return details == null ? '' : typeof details === 'string' ? details : JSON.stringify(details, null, 2); }
  catch { return String(details); }
}

// 按北京时间(门店业务时区)格式化,与会员导出的业务日一致。
const CHINA_TIME = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
export function formatAuditTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const parts = Object.fromEntries(CHINA_TIME.formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}:${parts.second}`;
}

// 业务日(北京时间)YYYY-MM-DD,用于文件名。
export function chinaDateStamp(date = new Date()) {
  return formatAuditTime(date).slice(0, 10);
}

// 'YYYY-MM-DD' 起/止 → 北京时间当日 00:00 / 次日 00:00 的毫秒时间戳。
export function chinaDayStart(day) { return day ? Date.parse(day + 'T00:00:00+08:00') : null; }
export function chinaDayEnd(day) { return day ? Date.parse(day + 'T00:00:00+08:00') + 86400000 : null; }
