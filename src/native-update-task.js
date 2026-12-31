// 更新下载任务：独立于页面组件存活。
// 离开更新页（硬件返回键会卸载页面）不会丢弃结果，回来后也不会重复下载。
export const PENDING_INSTALL_KEY = 'member.pending-update-install.v2';
export const LAST_CHECK_KEY = 'member.update-last-check.v1';

const tasks = new Map();
const keyOf = (origin, sha256) => origin + '|' + sha256;

export function writePendingInstall(origin, manifest, awaitingInstaller = false) {
  const { versionCode, versionName, notes, sha256, size } = manifest;
  try { localStorage.setItem(PENDING_INSTALL_KEY, JSON.stringify({ origin, manifest: { versionCode, versionName, notes, sha256, size }, awaitingInstaller })); } catch {}
}

export function findDownload(origin, sha256) { return tasks.get(keyOf(origin, sha256)) || null; }

// 同一来源和同一安装包只会有一个进行中的下载；重复调用直接返回原任务。
export function startDownload({ origin, manifest, api, beforeInstall }) {
  const key = keyOf(origin, manifest.sha256), existing = tasks.get(key);
  if (existing) { existing.cancelled = false; return existing; }
  const task = {
    key, phase: 'sync', progress: 0, cancelled: false, listeners: new Set(), promise: null,
    subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); },
    // 原生下载无法中途停止：取消只是不再等待，也不自动安装。再次开始会接回同一个下载。
    cancel() { this.cancelled = true; this.emit(); },
    emit() { for (const listener of [...this.listeners]) { try { listener({ phase: this.phase, progress: this.progress, cancelled: this.cancelled }); } catch {} } }
  };
  task.promise = (async () => {
    await beforeInstall();
    if (task.cancelled) throw Object.assign(new Error('下载已取消'), { code: 'UPDATE_CANCELLED' });
    task.phase = 'download'; task.emit();
    const file = await api.download(manifest, value => { task.progress = value; task.emit(); });
    if (task.cancelled) throw Object.assign(new Error('下载已取消'), { code: 'UPDATE_CANCELLED' });
    // 页面已经离开时由任务自己记下已校验的安装包，回来后可直接“继续安装更新”。
    if (!task.listeners.size) writePendingInstall(origin, manifest, false);
    return file;
  })().finally(() => { tasks.delete(key); });
  task.promise.catch(() => {});
  tasks.set(key, task);
  return task;
}

export function readLastCheck() {
  try {
    const value = JSON.parse(localStorage.getItem(LAST_CHECK_KEY) || 'null');
    return value && Number.isFinite(value.at) ? value : null;
  } catch { return null; }
}
export function writeLastCheck(manifest, now = Date.now()) {
  const value = { at: now, versionName: manifest?.versionName || '' };
  try { localStorage.setItem(LAST_CHECK_KEY, JSON.stringify(value)); } catch {}
  return value;
}

export function formatPackageSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

// 只在浏览器能明确告知“移动数据”时才判定为耗流量网络；未知时按普通网络处理并仍显示大小提示。
export function usingMobileData() {
  const connection = globalThis.navigator?.connection;
  return connection?.type === 'cellular' || connection?.saveData === true;
}
