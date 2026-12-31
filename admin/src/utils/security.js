import { ref, watch, onMounted, onUnmounted } from 'vue';

// 锁屏前多久开始提示(毫秒)。
export const IDLE_WARNING_MS = 60 * 1000;

export function useAutoLock(session) {
  let timer = null, mounted = false, ticker = null;
  // 距自动锁屏的剩余秒数;0 表示当前不需要提示。
  const warningSeconds = ref(0);
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!mounted || !session.user.value || session.isLocked.value) return;
    timer = setTimeout(checkExpiry, Math.max(0, session.idleExpiresAt.value - Date.now()));
  };
  const checkExpiry = () => {
    session.restoreSession();
    schedule();
    refreshWarning();
  };
  const resetTimer = () => {
    if (session.recordActivity()) schedule();
    if (warningSeconds.value) refreshWarning();
  };
  const resume = () => {
    if (document.visibilityState !== 'hidden') checkExpiry();
  };
  const hasHold = () => (session.activeIdleHolds?.().length ?? 0) > 0;
  function refreshWarning() {
    const left = session.idleExpiresAt.value - Date.now();
    const show = Boolean(session.user.value) && !session.isLocked.value && Number.isFinite(left) && left > 0 && left <= IDLE_WARNING_MS && !hasHold();
    warningSeconds.value = show ? Math.ceil(left / 1000) : 0;
  }
  // 每秒:有进行中的长任务时视为活跃(顺延空闲期限),否则更新锁屏倒计时。
  const tick = () => {
    if (!session.user.value || session.isLocked.value) { warningSeconds.value = 0; return; }
    if (hasHold() && session.idleExpiresAt.value - Date.now() < 5 * 60 * 1000 && session.recordActivity()) schedule();
    refreshWarning();
  };
  // 用户点击"继续使用"。
  const keepAlive = () => { session.recordActivity(); schedule(); refreshWarning(); };

  const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
  const stopWatch = watch([
    () => session.user.value?.storeId,
    () => session.user.value?.id,
    session.isLocked,
    session.idleExpiresAt,
  ], () => { schedule(); refreshWarning(); });

  onMounted(() => {
    mounted = true;
    // scroll 不冒泡,用捕获阶段才能收到后台内部滚动容器(main)的滚动事件。
    events.forEach(evt => window.addEventListener(evt, resetTimer, { passive: true, capture: evt === 'scroll' }));
    window.addEventListener('focus', checkExpiry);
    document.addEventListener('visibilitychange', resume);
    ticker = setInterval(tick, 1000);
    checkExpiry();
  });

  onUnmounted(() => {
    mounted = false;
    stopWatch();
    if (timer) clearTimeout(timer);
    if (ticker) clearInterval(ticker);
    ticker = null;
    events.forEach(evt => window.removeEventListener(evt, resetTimer, { capture: evt === 'scroll' }));
    window.removeEventListener('focus', checkExpiry);
    document.removeEventListener('visibilitychange', resume);
  });

  return { resetTimer, warningSeconds, keepAlive };
}
