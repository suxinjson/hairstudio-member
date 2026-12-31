// 记录“最近一次已核验的外部备份”，用于备份页展示和备份提醒。
// 只保存时间与文件名，不保存任何账本内容。
const KEY = 'member.last-backup.v1';
export const BACKUP_STALE_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

function store() { try { return globalThis.localStorage || null; } catch { return null; } }

// 同一台设备上不同门店 / 设备身份分别记录。
export function backupScopeKey(scope) {
  return scope && typeof scope === 'object' ? [scope.storeId, scope.deviceId].filter(Boolean).join(':') || 'default' : 'default';
}

export function readLastBackup(scopeKey = 'default', storage = store()) {
  try {
    const all = JSON.parse(storage?.getItem(KEY) || '{}');
    const record = all?.[scopeKey];
    return Number.isFinite(record?.at) && record.at > 0 ? { at: record.at, fileName: String(record.fileName || '') } : null;
  } catch { return null; }
}

export function recordBackup(scopeKey = 'default', { fileName = '' } = {}, now = Date.now(), storage = store()) {
  try {
    const all = JSON.parse(storage?.getItem(KEY) || '{}');
    storage?.setItem(KEY, JSON.stringify({ ...(all && typeof all === 'object' ? all : {}), [scopeKey]: { at: now, fileName: String(fileName).slice(0, 255) } }));
    return true;
  } catch { return false; }
}

export function daysSince(at, now = Date.now()) {
  return Math.max(0, Math.floor((now - at) / DAY));
}

// 'never'：有账本数据但从未备份；'stale'：超过阈值；'ok'：近期已备份；'none'：没有数据不需要提醒。
export function backupStatus({ lastBackupAt = null, hasLedgerData = true, now = Date.now(), staleDays = BACKUP_STALE_DAYS } = {}) {
  if (!hasLedgerData) return { level: 'none', days: 0 };
  if (!lastBackupAt) return { level: 'never', days: 0 };
  const days = daysSince(lastBackupAt, now);
  return { level: days >= staleDays ? 'stale' : 'ok', days };
}

export function describeLastBackup(at, now = Date.now()) {
  if (!at) return '还没有备份记录';
  const days = daysSince(at, now), date = new Date(at);
  const pad = value => String(value).padStart(2, '0');
  const label = date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  return label + '（' + (days === 0 ? '今天' : days + ' 天前') + '）';
}
