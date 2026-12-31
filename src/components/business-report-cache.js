// 报表读取去重：经营概览与完整报表在同一账本版本（revision）下，几秒内发出的相同读取共用一次请求。
// 只合并「几乎同时」的相同请求，不做长期缓存，也不跨账本版本复用，所以不会显示过期数据。
const WINDOW_MS = 3000, MAX_ENTRIES = 24;
const stores = new WeakMap();

export function sharedRead(workspace, method, input) {
  let store = stores.get(workspace);
  if (!store) { store = new Map(); stores.set(workspace, store); }
  const key = String(workspace.state?.revision) + '|' + method + '|' + JSON.stringify(input ?? null);
  const now = Date.now(), hit = store.get(key);
  if (hit && now - hit.at < WINDOW_MS) return hit.promise;
  const promise = Promise.resolve(workspace.read(method, input));
  store.set(key, { at: now, promise });
  promise.catch(() => { if (store.get(key)?.promise === promise) store.delete(key); });
  while (store.size > MAX_ENTRIES) store.delete(store.keys().next().value);
  return promise;
}
