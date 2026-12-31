// 同步状态文案：同步卡片与设置页常驻状态行共用。
export function syncStatusLabel(state, online) {
  if (state.blockedEpoch) return '账本需要店主核对';
  if (!state.replicaReady) return '请联网完成首次账本同步';
  if (!online) return '当前离线，可查看已同步资料；记账需联网确认';
  if (state.syncStatus === 'syncing') return '正在同步';
  if (state.syncStatus === 'confirmed') return '云端已确认';
  return '本机账本，等待同步';
}
