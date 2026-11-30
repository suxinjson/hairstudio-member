import { ref, onMounted, onUnmounted } from 'vue';

/**
 * 触摸手势识别
 * 支持滑动、长按等手势
 */
export function useTouchGestures(elementRef, options = {}) {
  const {
    onSwipeLeft = null,
    onSwipeRight = null,
    onSwipeUp = null,
    onSwipeDown = null,
    onLongPress = null,
    swipeThreshold = 50, // 滑动阈值（px）
    longPressDelay = 500 // 长按延迟（ms）
  } = options;

  const touchStart = ref({ x: 0, y: 0, time: 0 });
  const touchEnd = ref({ x: 0, y: 0, time: 0 });
  let longPressTimer = null;

  function handleTouchStart(event) {
    const touch = event.touches[0];
    touchStart.value = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now()
    };

    // 长按检测
    if (onLongPress) {
      longPressTimer = setTimeout(() => {
        onLongPress(event);
        // 触觉反馈
        if ('vibrate' in navigator) {
          navigator.vibrate(50);
        }
      }, longPressDelay);
    }
  }

  function handleTouchMove() {
    // 移动时取消长按
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }

  function handleTouchEnd(event) {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }

    const touch = event.changedTouches[0];
    touchEnd.value = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now()
    };

    const deltaX = touchEnd.value.x - touchStart.value.x;
    const deltaY = touchEnd.value.y - touchStart.value.y;
    const deltaTime = touchEnd.value.time - touchStart.value.time;

    // 快速滑动检测（< 300ms）
    if (deltaTime < 300) {
      const absDeltaX = Math.abs(deltaX);
      const absDeltaY = Math.abs(deltaY);

      // 水平滑动
      if (absDeltaX > swipeThreshold && absDeltaX > absDeltaY) {
        if (deltaX > 0 && onSwipeRight) {
          onSwipeRight(event);
        } else if (deltaX < 0 && onSwipeLeft) {
          onSwipeLeft(event);
        }
      }

      // 垂直滑动
      if (absDeltaY > swipeThreshold && absDeltaY > absDeltaX) {
        if (deltaY > 0 && onSwipeDown) {
          onSwipeDown(event);
        } else if (deltaY < 0 && onSwipeUp) {
          onSwipeUp(event);
        }
      }
    }
  }

  onMounted(() => {
    const element = elementRef.value;
    if (!element) return;

    element.addEventListener('touchstart', handleTouchStart, { passive: true });
    element.addEventListener('touchmove', handleTouchMove, { passive: true });
    element.addEventListener('touchend', handleTouchEnd, { passive: true });
  });

  onUnmounted(() => {
    const element = elementRef.value;
    if (!element) return;

    element.removeEventListener('touchstart', handleTouchStart);
    element.removeEventListener('touchmove', handleTouchMove);
    element.removeEventListener('touchend', handleTouchEnd);

    if (longPressTimer) {
      clearTimeout(longPressTimer);
    }
  });

  return {
    touchStart,
    touchEnd
  };
}
