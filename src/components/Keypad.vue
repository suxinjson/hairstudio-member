<template>
  <div class="keypad select-none">
    <div class="keypad-grid grid grid-cols-4 gap-1.5 p-1">
      <!-- 1, 2, 3 -->
      <button 
        v-for="k in ['1', '2', '3']" 
        :key="k"
        type="button"
        @click="append(k)"
        class="keypad-key flex items-center justify-center btn-press"
      >
        {{ k }}
      </button>

      <!-- 退格键 ⌫ -->
      <button 
        type="button"
        @click="backspace"
        aria-label="删除最后一位金额"
        class="keypad-key keypad-function flex items-center justify-center btn-press"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l6.414 6.414a2 2 0 001.414.586H19a2 2 0 002-2V7a2 2 0 00-2-2h-8.172a2 2 0 00-1.414.586L3 12z" />
        </svg>
      </button>

      <!-- 4, 5, 6 -->
      <button 
        v-for="k in ['4', '5', '6']" 
        :key="k"
        type="button"
        @click="append(k)"
        class="keypad-key flex items-center justify-center btn-press"
      >
        {{ k }}
      </button>

      <!-- 清空键 C -->
      <button 
        type="button"
        @click="clear"
        aria-label="清空扣款金额"
        class="keypad-key keypad-function flex items-center justify-center btn-press font-bold"
      >
        清空
      </button>

      <!-- 7, 8, 9 -->
      <button 
        v-for="k in ['7', '8', '9']" 
        :key="k"
        type="button"
        @click="append(k)"
        class="keypad-key flex items-center justify-center btn-press"
      >
        {{ k }}
      </button>

      <!-- 确认大按键 (跨两行) -->
      <button 
        type="button"
        @click="handleConfirm"
        :disabled="disabled || !isValidAmount"
        class="keypad-confirm row-span-2 rounded-2xl font-black text-white flex flex-col items-center justify-center transition-colors btn-press shadow-md tracking-wider"
        :class="disabled || !isValidAmount ? 'bg-slate-400 opacity-50 cursor-not-allowed shadow-none' : confirmColorClass"
      >
        <span class="text-lg font-black">{{ confirmText }}</span>
      </button>

      <!-- 点号 . -->
      <button 
        type="button"
        @click="append('.')"
        class="keypad-key flex items-center justify-center btn-press"
      >
        .
      </button>

      <!-- 0 -->
      <button 
        type="button"
        @click="append('0')"
        class="keypad-key flex items-center justify-center btn-press"
      >
        0
      </button>

      <!-- 00 -->
      <button 
        type="button"
        @click="append('00')"
        class="keypad-key flex items-center justify-center btn-press font-semibold"
      >
        00
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import { isValidMoney } from '../money.js';
import { amountKeyAction, appendAmountChar, isEditableTarget } from './business-amount.js';

const props = defineProps({
  modelValue: {
    type: String,
    default: ''
  },
  confirmText: {
    type: String,
    default: '核对扣款'
  },
  theme: {
    type: String,
    default: 'primary' // 'primary' | 'consume' | 'danger'
  },
  disabled: {
    type: Boolean,
    default: false
  },
  // 电脑键盘直接录入：数字键 / 小数点 / Backspace / Delete 清空 / Enter 核对。
  // 上层有弹窗覆盖键盘时必须关闭，否则按键会改动弹窗背后的金额。
  keyboard: {
    type: Boolean,
    default: true
  }
});

const emit = defineEmits(['update:modelValue', 'confirm']);

const isValidAmount = computed(() => {
  return isValidMoney(props.modelValue) && Number(props.modelValue) > 0;
});

const confirmColorClass = computed(() => {
  if (props.theme === 'danger') return 'bg-gradient-to-b from-rose-500 to-rose-600 hover:from-rose-600 active:from-rose-700 shadow-rose-500/30';
  // 消费扣款统一使用琥珀色（欠款才用红色），与流水、报表、会员列表一致。
  if (props.theme === 'consume') return 'bg-gradient-to-b from-amber-600 to-amber-700 hover:from-amber-700 active:from-amber-800 shadow-amber-600/30';
  return 'bg-gradient-to-b from-emerald-600 to-emerald-700 hover:from-emerald-700 active:from-emerald-800 shadow-emerald-600/30';
});

function triggerHaptic() {
  try {
    if (typeof navigator !== 'undefined' && navigator?.vibrate) {
      navigator.vibrate(10);
    }
  } catch (_) {}
}

function append(char) {
  triggerHaptic();
  const next = appendAmountChar(props.modelValue, char);
  if (next !== null) emit('update:modelValue', next);
}

function backspace() {
  triggerHaptic();
  let val = props.modelValue || '';
  if (val.length > 0) {
    val = val.slice(0, -1);
    emit('update:modelValue', val);
  }
}

function clear() {
  triggerHaptic();
  emit('update:modelValue', '');
}

function handleConfirm() {
  triggerHaptic();
  emit('confirm');
}

// 物理键盘：焦点在输入框 / 下拉里时按键属于该控件；焦点在按钮上时 Enter 保持按钮自身的点击语义。
function onKeydown(event) {
  if (!props.keyboard || props.disabled || event.defaultPrevented || isEditableTarget(event.target)) return;
  const action = amountKeyAction(event);
  if (!action) return;
  if (action.type === 'confirm') {
    if (event.target?.closest?.('button, a, summary') || !isValidAmount.value) return;
    handleConfirm();
  } else if (action.type === 'char') append(action.value);
  else if (action.type === 'backspace') backspace();
  else clear();
  event.preventDefault();
}
onMounted(() => window.addEventListener('keydown', onKeydown));
onUnmounted(() => window.removeEventListener('keydown', onKeydown));
</script>