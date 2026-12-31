// 金额键盘输入的纯函数：与 Keypad 的物理键盘处理、消费金额输入框共用，便于单测。

// 先校验完整格式，再去掉币种和合法千分位。null 表示保留原文并阻止核对。
export function sanitizeAmountInput(raw) {
  const input = String(raw ?? '').trim();
  if (!input) return '';
  let text = input.replace(/^[¥￥]\s*/, '').replace(/[。．]/g, '.');
  if (!/^(?:\d+|[1-9]\d{0,2}(?:,\d{3})+)?(?:\.\d{0,2})?$/.test(text) || !text) return null;
  text = text.replaceAll(',', '').replace(/^0+(?=\d)/, '');
  if (text.startsWith('.')) text = '0' + text;
  return text.length <= 12 ? text : null;
}

// 把一次 keydown 翻译成键盘动作。返回 null 表示这个按键与金额录入无关。
export function amountKeyAction(event) {
  if (!event || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = event.key;
  if (/^[0-9]$/.test(key)) return { type: 'char', value: key };
  if (key === '.' || key === 'Decimal') return { type: 'char', value: '.' };
  if (key === 'Backspace') return { type: 'backspace' };
  if (key === 'Delete') return { type: 'clear' };
  if (key === 'Enter') return { type: 'confirm' };
  return null;
}

// 在输入框 / 文本域 / 下拉里的按键属于该控件本身，不能再被金额键盘截走。
export function isEditableTarget(target) {
  const tag = String(target?.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target?.isContentEditable);
}

// 在已有字符串后追加一个键盘字符，规则与屏幕小键盘一致。返回 null 表示忽略该键。
export function appendAmountChar(current, char) {
  let val = current || '';
  if (char === '.') {
    if (val.includes('.')) return null;
    if (val === '') val = '0';
  } else if (char === '00' && (val === '' || val === '0')) return null;
  if (val.includes('.')) {
    const decimals = val.split('.')[1];
    if (decimals.length >= 2 && char !== '.') return null;
    if (char !== '.') char = char.slice(0, 2 - decimals.length);
  }
  if (val.length > 8) return null;
  return val === '0' && char !== '.' ? char : val + char;
}
