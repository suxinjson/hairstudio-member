import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileStyle, parse } from 'vue/compiler-sfc';

const src = fileURLToPath(new URL('../src/', import.meta.url));

function hasHoverMedia(rule) {
  for (let node = rule.parent; node; node = node.parent) {
    if (node.name === 'media' && /\(\s*hover\s*:\s*hover\s*\)/.test(node.params)) return true;
  }
  return false;
}

test('触摸屏不保留鼠标悬停色，充值与扣款共用尺寸和间距', async () => {
  // Check authored rules, including scoped Vue styles, before Tailwind generates utilities.
  const problems = [];
  for (const filename of await readdir(src, { recursive: true })) {
    if (!/\.(vue|css)$/.test(filename)) continue;
    const text = await readFile(join(src, filename), 'utf8');
    const sources = filename.endsWith('.vue')
      ? parse(text, { filename }).descriptor.styles.map(style => style.content)
      : [text];
    for (const source of sources) {
      if (!/:hover|\.customer-(consume|recharge)/.test(source)) continue;
      const result = compileStyle({ source, filename, id: 'mobile-test' });
      assert.deepEqual(result.errors, []);
      result.rawResult.root.walkRules(rule => {
        const label = filename + ' ' + rule.selector;
        if (/:hover\b/.test(rule.selector) && !hasHoverMedia(rule)) problems.push(label);
        const recharge = /\.customer-recharge\b/.test(rule.selector);
        const consume = /\.customer-consume\b/.test(rule.selector);
        if (recharge === consume) return;
        rule.walkDecls(/^(?:(?:min-|max-)?(?:width|height|inline-size|block-size)|margin|padding|font-size|line-height|border-width)(?:-|$)/,
          decl => problems.push(label + ' ' + decl.prop));
      });
    }
  }
  assert.deepEqual(problems, []);
});

test('原生收银端关闭 WebView 和弹窗的越界拉伸，网页弹窗继续隔离滚动', async () => {
  const activity = await readFile(join(src, '../android/app/src/main/java/com/hairstudio/memberapp/MainActivity.java'), 'utf8');
  assert.match(activity, /webView\.setOverScrollMode\(View\.OVER_SCROLL_NEVER\)/);
  const css = await readFile(join(src, 'style.css'), 'utf8');
  const native = css.match(/html\.native-system-insets\s*\{([^}]*)\}/)?.[1] ?? '';
  assert.match(native, /overscroll-behavior:\s*none;/);
  assert.match(native, /--scroll-boundary:\s*none;/);
  for (const selector of ['.member-detail-content', '.recharge-content', '.consume-content']) {
    const rule = css.split('}').find(block => block.includes(selector) && /overflow-y:\s*auto/.test(block));
    assert.match(rule ?? '', /overscroll-behavior:\s*var\(--scroll-boundary,\s*contain\)/, selector);
  }
});
