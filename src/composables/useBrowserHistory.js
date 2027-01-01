import { nextTick, onScopeDispose, watch } from 'vue';

// 浏览器版（OnlineCashier）的页面级路由：用 location.hash 记录 会员 / 账务 / 设置 及其子页，
// 让浏览器后退、前进、刷新、收藏与多标签页标题都可用。弹窗和抽屉不进入历史。
//   #/members   #/ledger/<overview|transactions|reports>   #/settings[/<子页>]
const PAGES = new Set(['members', 'ledger', 'settings']);
// 只在页面刚加载时按地址栏恢复一次（刷新、收藏、分享链接）；之后以界面状态为准。
let restoreHash = globalThis.window?.location?.hash || '';
const SAFE = /^[a-z][a-z0-9-]{0,31}$/;
export const PAGE_TITLES = { members: '会员', ledger: '账务', settings: '设置' };

export function formatRoute({ page, ledgerView, settingsSubTab } = {}) {
  if (!PAGES.has(page)) return '';
  if (page === 'ledger') return '#/ledger' + (SAFE.test(ledgerView || '') ? '/' + ledgerView : '');
  if (page === 'settings') return '#/settings' + (SAFE.test(settingsSubTab || '') && settingsSubTab !== 'overview' ? '/' + settingsSubTab : '');
  return '#/members';
}

export function parseRoute(hash) {
  const match = /^#\/(members|ledger|settings)(?:\/([a-z][a-z0-9-]{0,31}))?\/?$/.exec(String(hash || ''));
  if (!match) return null;
  const [, page, sub] = match;
  return page === 'ledger' ? { page, ledgerView: sub || undefined } : page === 'settings' ? { page, settingsSubTab: sub || undefined } : { page };
}

export function routeTitle(route, storeName = '') {
  return (PAGE_TITLES[route?.page] || '收银') + ' · ' + (storeName || '笑脸会员');
}

// route(): 当前页面状态，未登录或工作台未挂载时返回 null；apply(route): 把地址栏里的路由应用到界面。
export function useBrowserHistory({ route, apply, title = routeTitle, win = globalThis.window }) {
  if (!win?.history || !win.location) return;
  let ready = false, applying = false;
  const write = (hash, mode) => { if (win.location.hash !== hash) win.history[mode + 'State'](null, '', hash); };
  const show = () => { const current = route(); if (current && win.document) win.document.title = title(current); };
  function restore(wanted) {
    applying = true;
    apply(wanted);
    void nextTick().then(() => {
      applying = false;
      const current = route();
      if (current) write(formatRoute(current), 'replace');
      show();
    });
  }
  const stop = watch(() => { const current = route(); return current ? formatRoute(current) : ''; }, hash => {
    if (!hash) { ready = false; return; }
    show();
    if (applying) return;
    if (!ready) {
      ready = true;
      const wanted = restoreHash ? parseRoute(restoreHash) : null;
      restoreHash = '';
      if (wanted && formatRoute(wanted) !== hash) { restore(wanted); return; }
      write(hash, 'replace');
      return;
    }
    write(hash, 'push');
  }, { flush: 'post', immediate: true });
  const onPop = () => { const wanted = parseRoute(win.location.hash); if (wanted && route()) restore(wanted); };
  win.addEventListener('popstate', onPop);
  onScopeDispose(() => { stop(); win.removeEventListener('popstate', onPop); });
}