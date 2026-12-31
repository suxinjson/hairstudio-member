// 把登录/解锁时的失败原因翻译成用户能据此行动的提示。
// 429 带 retryAfter(秒);网络错误没有 status;401 才是"账号或密码错误"。
export function describeAuthError(error, fallback = '操作失败，请重试') {
  const status = error?.status, code = error?.code;
  if (status === 429) {
    const seconds = Math.min(60, Math.max(1, Number(error.retryAfter) || 60));
    return { message: `尝试过于频繁，请 ${seconds} 秒后再试。`, retryAfter: seconds, kind: 'rate-limit' };
  }
  if (status === 401) return { message: '账号或密码错误，请重新输入。', kind: 'credentials' };
  if (status === 403) return { message: error.message || '该账号已被停用或没有权限，请联系店主。', kind: 'forbidden' };
  if (status === 503 || code === 'SERVER_BUSY') return { message: '服务暂时繁忙，请稍后重试。', kind: 'busy' };
  if (!status || code === 'REQUEST_TIMEOUT' || error instanceof TypeError) {
    return { message: '无法连接服务器，请检查网络后重试（密码未被验证）。', kind: 'network' };
  }
  return { message: error?.message || fallback, kind: 'other' };
}
