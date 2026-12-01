import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ref, nextTick } from 'vue';
import { createOnlineWorkspace } from '../src/relational-online-workspace.js';
import { memoryStorage } from './helpers/native-fixture.mjs';

function fixture(t) {
  const book = { storeId: randomUUID(), ledgerEpoch: randomUUID() }, storage = memoryStorage();
  let head = '1';
  const api = { storage, user: ref({ id: randomUUID(), storeId: book.storeId, role: 'owner' }),
    isLocked: ref(false), deviceId: randomUUID(), generation: 0, restoreSession() {}, lock: (_key, action) => action(),
    async request(route) {
      if (route === '/api/v2/book') return book;
      if (route.startsWith('/api/v2/command-intents?')) return { items: [], nextCursor: null };
      if (route.startsWith('/api/v2/sync/changes?')) return { ...book, head };
      throw Error('Unexpected route ' + route);
    }
  };
  const workspace = createOnlineWorkspace(api, { eventTarget: new EventTarget() });
  t.after(() => workspace.dispose());
  return { book, api, storage, workspace, setHead(value) { head = value; } };
}

test('the first background head check refreshes retained pages and unchanged checks do not reload them', async t => {
  const f = fixture(t);
  await f.workspace.connect(); const initialRevision = f.workspace.state.revision;
  await f.workspace.financial.refresh();
  assert.equal(f.workspace.state.revision, initialRevision + 1);
  await f.workspace.financial.refresh(); assert.equal(f.workspace.state.revision, initialRevision + 1);
  f.setHead('2'); await f.workspace.financial.refresh(); assert.equal(f.workspace.state.revision, initialRevision + 2);
});

test('a pending-list failure does not suppress fresh ledger changes from another staff member', async t => {
  const f = fixture(t); await f.workspace.connect(); await f.workspace.financial.refresh();
  const revision = f.workspace.state.revision; f.setHead('2');
  const request = f.api.request.bind(f.api);
  f.api.request = async route => {
    if (route.startsWith('/api/v2/command-intents?')) throw Error('pending unavailable');
    return request(route);
  };
  await f.workspace.financial.refresh();
  assert.equal(f.workspace.state.revision, revision + 1);
  assert.match(f.workspace.state.financialError, /pending unavailable/);
});

test('a slow previous account refresh cannot block or overwrite the next account refresh', async t => {
  const f = fixture(t), request = f.api.request.bind(f.api);
  let release, entered;
  const started = new Promise(resolve => { entered = resolve; });
  const paused = new Promise(resolve => { release = resolve; });
  t.after(() => release());
  let first = true;
  f.api.request = async route => {
    if (first && route.startsWith('/api/v2/sync/changes?')) {
      first = false; entered(); await paused; return { ...f.book, head: '999' };
    }
    return request(route);
  };
  await f.workspace.connect(); await started;
  const previous = f.workspace.financial.refresh();
  f.api.user.value = { ...f.api.user.value, id: randomUUID() };
  await nextTick(); await f.workspace.connect(); await f.workspace.financial.refresh();
  const revision = f.workspace.state.revision;
  assert.equal(f.workspace.getScope().actorId, f.api.user.value.id);
  release(); await previous;
  assert.equal(f.workspace.state.revision, revision);
  assert.equal(f.workspace.state.financialError, '');
});
