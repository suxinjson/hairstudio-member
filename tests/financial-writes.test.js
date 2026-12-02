import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFinancialWrites } from '../src/financial-writes.js';
import { memoryStorage } from './helpers/native-fixture.mjs';

const instant = '2026-12-01T00:00:00.000Z';
const pending = command => ({ ...command, command, commandId: command.id, status: 'awaiting_confirmation', stateVersion: '2', reviewVersion: '2',
  createdAt: instant, expiresAt: '2026-12-02T00:00:00.000Z', tokenExpiresAt: '2026-12-01T00:05:00.000Z', confirmationToken: 'A'.repeat(22),
  review: { memberId: command.memberId, memberName: '合成会员', phoneTail: '1234', identityDigest: 'a'.repeat(64), accountVersion: '1',
    balanceBeforeCents: '7000', deltaCents: '-4000', balanceAfterCents: '3000', configurationVersion: '0', recent: [], recentCount: 0 } });
const receipt = command => ({ storeId: command.storeId, ledgerEpoch: command.ledgerEpoch, memberId: command.memberId,
  commandId: command.id, entryId: command.id, type: 'consume', accountVersion: '2', cursor: '7', occurredAt: instant,
  balanceBeforeCents: '7000', deltaCents: '-4000', balanceAfterCents: '3000' });
const cancelled = command => ({ ...pending(command), status: 'cancelled', stateVersion: '3', confirmationToken: undefined });
const missing = () => Object.assign(new Error('missing'), { code: 'COMMAND_NOT_FOUND', status: 404 });
const draft = { type: 'consume', memberId: 'synthetic-member', expectedAccountVersion: '0', amountCents: '4000' };
function fixture() {
  const scope = { storeId: randomUUID(), actorId: randomUUID(), deviceId: randomUUID(), ledgerEpoch: randomUUID() };
  const storage = memoryStorage(), queues = new Map(), seen = [];
  let current = scope;
  const lock = (key, action) => {
    const next = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(action); queues.set(key, next); return next;
  };
  const remote = { executeCommand: async command => { seen.push(command); return pending(command); },
    getCommandIntent: async () => { throw missing(); }, listCommandIntents: async () => ({ items: [] }) };
  const options = { remote, storage, lock, getScope: () => current }, create = () => createFinancialWrites(options);
  return { scope, storage, seen, remote, create, writes: create(), switchScope(value) { current = value; } };
}

test('original intent is durably stored before sending and a confirmed receipt accepts a newer account version', async () => {
  const f = fixture();
  f.remote.executeCommand = async command => { assert.equal(f.writes.list()[0].command.id, command.id); return receipt(command); };
  const result = await f.writes.submit(draft, f.scope); assert.equal(result.balanceAfterCents, '3000'); assert.equal(f.storage.length, 0);
});

test('storage failures and corrupted local intents prevent sending a new financial request', async () => {
  const f = fixture(); f.storage.setItem = () => { throw Error('quota'); };
  await assert.rejects(f.writes.submit(draft, f.scope), /quota/); assert.equal(f.seen.length, 0);
  const g = fixture(); g.storage.setItem('hairstudio_financial:' + [g.scope.storeId, g.scope.actorId, g.scope.deviceId].join(':') + ':' + randomUUID(), '{}');
  await assert.rejects(g.writes.submit(draft, g.scope), { code: 'PENDING_INVALID' }); assert.equal(g.seen.length, 0);
});

test('lost initial response survives a restart; an absent result is retried with the identical original ID', async () => {
  const f = fixture(); f.remote.executeCommand = async command => { f.seen.push(command); throw Error('lost'); };
  await assert.rejects(f.writes.submit(draft, f.scope), /lost/);
  const original = f.writes.list()[0].id, restarted = f.create();
  f.remote.executeCommand = async command => { f.seen.push(command); return receipt(command); };
  assert.equal((await restarted.retry(original)).entryId, original);
  assert.equal(f.seen.length, 2); assert.deepEqual(f.seen[0], f.seen[1]); assert.equal(restarted.list()[0].response.status, 'committed');
});

test('an unknown outcome is not automatically converted into a new order or a successful cancellation', async () => {
  const f = fixture(); f.remote.executeCommand = async () => { throw Error('network'); };
  await assert.rejects(f.writes.submit(draft, f.scope)); const original = f.writes.list()[0].id;
  await assert.rejects(f.writes.query(original), /暂未查到/); assert.equal(f.writes.list()[0].observation, 'unknown');
  await assert.rejects(f.writes.confirm(original), /先查询/); assert.equal(f.writes.list()[0].id, original);
});

test('cancellation intention persists across lost responses, refresh and restart and retries only cancel', async () => {
  const f = fixture(), review = await f.writes.submit(draft, f.scope), original = review.commandId;
  let cancels = 0;
  f.remote.cancelCommand = async () => { cancels++; throw Error('cancel reply lost'); };
  await assert.rejects(f.writes.cancel(original));
  f.remote.listCommandIntents = async () => ({ items: [{ ...review, confirmationToken: undefined }], nextCursor: null });
  await f.writes.refresh(); assert.equal(f.writes.list()[0].action, 'cancel'); assert.equal(f.writes.list()[0].observation, 'unknown');
  const restarted = f.create(); await assert.rejects(restarted.review(original), /取消意愿/);
  f.remote.getCommandIntent = async () => review;
  f.remote.cancelCommand = async command => { cancels++; return cancelled(command); };
  assert.equal((await restarted.retry(original)).status, 'cancelled'); assert.equal(cancels, 2); assert.equal(f.seen.length, 1);
});

test('refresh does not erase a still-current one-time confirmation token and older server states never overwrite newer ones', async () => {
  const f = fixture(), review = await f.writes.submit(draft, f.scope);
  f.remote.listCommandIntents = async () => ({ items: [{ ...review, confirmationToken: undefined }], nextCursor: null });
  await f.writes.refresh(); assert.equal(f.writes.list()[0].response.confirmationToken, review.confirmationToken);
  f.remote.reviewCommand = async () => ({ ...review, stateVersion: '4', reviewVersion: '4', confirmationToken: 'B'.repeat(22) });
  await f.writes.review(review.commandId); await f.writes.refresh();
  assert.equal(f.writes.list()[0].response.stateVersion, '4'); assert.equal(f.writes.list()[0].response.confirmationToken, 'B'.repeat(22));
});

test('a lost confirmation is recovered by the original receipt and never sends the charge again', async () => {
  const f = fixture(), review = await f.writes.submit(draft, f.scope); let confirms = 0;
  f.remote.confirmCommand = async command => { confirms++; throw Error('reply lost'); };
  await assert.rejects(f.writes.confirm(review.commandId, review));
  f.remote.getCommandIntent = async () => ({ ...review, status: 'committed', stateVersion: '3', result: receipt(review.command), confirmationToken: undefined });
  const result = await f.create().retry(review.commandId); assert.equal(result.entryId, review.commandId); assert.equal(confirms, 1);
  f.writes.dismiss(review.commandId); assert.equal(f.storage.length, 0);
});

test('confirmation sends the displayed approval even when another window replaces the saved balance and token', async () => {
  const f = fixture(), shown = await f.writes.submit(draft, f.scope), otherWindow = f.create();
  const updated = { ...shown, stateVersion: '4', reviewVersion: '4', confirmationToken: 'B'.repeat(22),
    review: { ...shown.review, accountVersion: '2', balanceBeforeCents: '8000', balanceAfterCents: '4000' } };
  f.remote.reviewCommand = async () => updated;
  await otherWindow.review(shown.commandId);
  let sent;
  f.remote.confirmCommand = async (_command, approval) => { sent = approval; return updated; };
  const result = await f.writes.confirm(shown.commandId, shown);
  assert.deepEqual(sent, { reviewVersion: shown.reviewVersion, confirmationToken: shown.confirmationToken });
  assert.equal(result.status, 'awaiting_confirmation');
  assert.equal(f.writes.list()[0].response.review.balanceAfterCents, '4000');
});

test('a missing displayed approval cannot silently authorize the currently saved confirmation token', async () => {
  const f = fixture(), shown = await f.writes.submit(draft, f.scope);
  f.remote.confirmCommand = async () => assert.fail('No approval was displayed');
  await assert.rejects(f.writes.confirm(shown.commandId), { code: 'COMMAND_REVIEW_REQUIRED' });
  assert.equal(f.writes.list()[0].action, 'submit');
});

test('unknown original requests do not prevent other members from starting independent orders', async () => {
  const f = fixture(); let calls = 0;
  f.remote.executeCommand = async command => { if (++calls === 1) throw Error('network'); return receipt(command); };
  await assert.rejects(f.writes.submit(draft, f.scope));
  assert.ok((await f.writes.submit({ ...draft, memberId: 'another-member' }, f.scope)).entryId);
  assert.equal(f.writes.list().length, 1);
});

test('an unresolved member original prevents a replacement order until its terminal result is established', async () => {
  const f = fixture(); let calls = 0, original;
  f.remote.executeCommand = async command => { calls++; original = command; throw Error('reply lost'); };
  await assert.rejects(f.writes.submit(draft, f.scope), /reply lost/);
  await assert.rejects(f.writes.submit(draft, f.scope), { code: 'MEMBER_FINANCIAL_PENDING' });
  assert.equal(calls, 1); assert.equal(f.writes.list().length, 1);
  f.remote.getCommandIntent = async () => ({ ...pending(original), status: 'committed', stateVersion: '3', result: receipt(original), confirmationToken: undefined });
  await f.writes.query(original.id);
  f.remote.executeCommand = async command => { calls++; return receipt(command); };
  assert.ok((await f.writes.submit(draft, f.scope)).entryId); assert.equal(calls, 2);
});

test('a changed account cannot accept a delayed response or display another account intent', async () => {
  const f = fixture();
  f.remote.executeCommand = async command => { f.switchScope({ ...f.scope, actorId: randomUUID() }); return receipt(command); };
  await assert.rejects(f.writes.submit(draft, f.scope), { code: 'AUTH_CONTEXT_CHANGED' }); assert.deepEqual(f.writes.list(), []);
  f.switchScope(f.scope); assert.equal(f.writes.list().length, 1);
});

test('restored ledger epochs leave old originals visible but cannot rebind or resubmit them', async () => {
  const f = fixture(), review = await f.writes.submit(draft, f.scope);
  f.switchScope({ ...f.scope, ledgerEpoch: randomUUID() });
  assert.equal(f.writes.list()[0].generationChanged, true);
  await assert.rejects(f.writes.retry(review.commandId), { code: 'LEDGER_EPOCH_MISMATCH' }); assert.equal(f.seen.length, 1);
});

test('mismatched monetary receipts and inconsistent review responses are retained as unknown', async () => {
  for (const invalid of [command => ({ ...receipt(command), deltaCents: '-3900' }), command => ({ ...pending(command), result: receipt(command) }),
    command => ({ ...pending(command), reviewVersion: '1' }), command => ({ ...pending(command), review: { ...pending(command).review, memberId: 'wrong-member' } })]) {
    const f = fixture(); f.remote.executeCommand = async command => invalid(command);
    await assert.rejects(f.writes.submit(draft, f.scope), { code: 'RECEIPT_MISMATCH' });
    assert.equal(f.writes.list()[0].observation, 'unknown');
  }
});

test('linking persists a cancellation and repeats the same chosen entry after an uncertain result', async () => {
  const f = fixture(), review = await f.writes.submit(draft, f.scope); let links = 0;
  f.remote.linkCommand = async () => { links++; throw Error('lost'); };
  await assert.rejects(f.writes.link(review.commandId, 'existing-entry'));
  f.remote.getCommandIntent = async () => review;
  f.remote.linkCommand = async (command, entryId) => { links++; assert.equal(entryId, 'existing-entry'); return { ...cancelled(command), linkedEntryId: entryId }; };
  assert.equal((await f.create().retry(review.commandId)).status, 'cancelled'); assert.equal(links, 2);
});
