import { onMounted, onScopeDispose } from 'vue';

// 手机软键盘弹起时给 <html> 加 keyboard-open，样式据此隐藏底部导航，把高度还给列表。
// 判据：焦点在文本输入上，且可视高度比本次会话见过的最大高度矮 150px 以上。
// 桌面窗口（宽度 >= 1024px）不处理。
const TEXT = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]), textarea, select';
export function useKeyboardInset(win = globalThis.window) {
  let tallest = 0, frame = 0;
  const height = () => win.visualViewport?.height || win.innerHeight;
  function update() {
    frame = 0;
    const doc = win.document;
    tallest = Math.max(tallest, height());
    const typing = Boolean(doc.activeElement?.matches?.(TEXT));
    const open = typing && win.innerWidth < 1024 && tallest - height() > 150;
    doc.documentElement.classList.toggle('keyboard-open', open);
  }
  const schedule = () => { if (!frame) frame = win.requestAnimationFrame ? win.requestAnimationFrame(update) : (update(), 0); };
  onMounted(() => {
    if (!win?.document) return;
    tallest = height();
    win.addEventListener('resize', schedule);
    win.visualViewport?.addEventListener('resize', schedule);
    win.document.addEventListener('focusin', schedule);
    win.document.addEventListener('focusout', schedule);
  });
  onScopeDispose(() => {
    if (!win?.document) return;
    win.removeEventListener('resize', schedule);
    win.visualViewport?.removeEventListener('resize', schedule);
    win.document.removeEventListener('focusin', schedule);
    win.document.removeEventListener('focusout', schedule);
    if (frame && win.cancelAnimationFrame) win.cancelAnimationFrame(frame);
    win.document.documentElement.classList.remove('keyboard-open');
  });
}