import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createService } from './helpers/licensed-service.js';
import { relationalTestDatabase } from './helpers/relational-database.js';
import { createApi } from '../http.js';

let database, pool, service, ledger, owner, clerk, book, token, server, origin;
const password = 'Financial-Intent-Test-2026!';
const command = (actor = owner, type = 'consume', extra = {}) => ({ ...book, actorId: actor.id, deviceId: actor.device_id,
  id: randomUUID(), memberId: 'member-a', type, expectedAccountVersion: '0',
  ...(type === 'consume' ? { amountCents: '3000' } : type === 'recharge' ? { actualPayCents: '1000', giftCents: '0' } : {}), ...extra });
const confirm = (actor, request, review) => ledger.decideCommand(actor, { action: 'confirm', command: request,
  reviewVersion: review.reviewVersion, confirmationToken: review.confirmationToken });
const balance = async () => (await ledger.getMember(owner, 'member-a')).balanceCents;
const entryCount = async () => Number((await pool.query('SELECT count(*) AS n FROM ledger_entries')).rows[0].n);

before(async () => {
  database = await relationalTestDatabase(); pool = database.pool; service = createService(pool); ledger = service.relational;
  console.log('financial intent test engine:', database.engine);
  server = createApi({ service, pool });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); origin = 'http://127.0.0.1:' + server.address().port;
});
after(async () => { server?.closeAllConnections(); if (server) await new Promise(resolve => server.close(resolve)); await database?.close(); });
beforeEach(async () => {
  await pool.query('TRUNCATE stores,login_limits RESTART IDENTITY CASCADE');
  await service.createOwner({ username: 'intent-owner', password });
  const session = await service.login({ username: 'intent-owner', password, deviceId: randomUUID() });
  token = session.accessToken; owner = await service.authenticate(token); book = await ledger.getBook(owner);
  await service.createUser(owner, { username: 'intent-clerk', password, displayName: '店员乙', role: 'clerk' });
  const login = await service.login({ username: 'intent-clerk', password, deviceId: randomUUID() }); clerk = await service.authenticate(login.accessToken);
  await ledger.importOpeningBalances(owner, { ledgerEpoch: book.ledgerEpoch, batchId: randomUUID(), sourceDigest: 'a'.repeat(64), expectedCount: 2,
    members: [{ id: 'member-a', name: '合成会员甲', phone: '13800001234', balanceCents: '10000' }, { id: 'member-b', name: '合成会员乙', balanceCents: '10000' }] });
});

test('two staff with stale balances deduct 30 and 40 after explicit review, leaving 30; retries never deduct again', async () => {
  const a = command(), b = command(clerk, 'consume', { amountCents: '4000' });
  assert.equal((await ledger.executeCommand(owner, a)).balanceAfterCents, '7000');
  const review = await ledger.executeCommand(clerk, b);
  assert.equal(review.status, 'awaiting_confirmation'); assert.equal(await balance(), '7000');
  assert.equal(review.review.balanceBeforeCents, '7000'); assert.equal(review.review.balanceAfterCents, '3000');
  assert.equal(review.review.recent[0].entryId, a.id); assert.equal(review.review.recent[0].deltaCents, '-3000');
  assert.equal(review.confirmationToken.length, 22);
  assert.equal((await ledger.executeCommand(clerk, b)).confirmationToken, undefined);
  const results = await Promise.all([confirm(clerk, b, review), confirm(clerk, b, review), ledger.executeCommand(clerk, b)]);
  assert.ok(results.slice(0, 2).every(row => row.entryId === b.id));
  assert.ok(results[2].entryId === b.id || results[2].status === 'awaiting_confirmation');
  assert.equal(await balance(), '3000'); assert.equal(await entryCount(), 2);
  const state = await ledger.getCommandIntent(clerk, b.id, book); assert.equal(state.status, 'committed'); assert.equal(state.result.entryId, b.id);
  assert.equal(state.confirmationToken, undefined);
  assert.equal((await pool.query('SELECT token_hash FROM financial_intents WHERE command_id=$1', [b.id])).rows[0].token_hash, null);
});

test('a stale account version alone does not reject another real transaction of a different type', async () => {
  await ledger.executeCommand(owner, command());
  const recharge = command(clerk, 'recharge');
  const result = await ledger.executeCommand(clerk, recharge); assert.equal(result.balanceAfterCents, '8000'); assert.equal(result.accountVersion, '2');
});

test('different members are independent while one member awaits review', async () => {
  await ledger.executeCommand(owner, command()); const pending = command(clerk);
  assert.equal((await ledger.executeCommand(clerk, pending)).status, 'awaiting_confirmation');
  const other = await ledger.executeCommand(clerk, command(clerk, 'consume', { memberId: 'member-b' }));
  assert.equal(other.balanceAfterCents, '7000'); assert.equal(await balance(), '7000');
});

test('cancellation before the first submit is durable and blocks delayed initial and confirmation requests', async () => {
  const request = command();
  assert.equal((await ledger.decideCommand(owner, { action: 'cancel', command: request })).status, 'cancelled');
  assert.equal((await ledger.executeCommand(owner, request)).status, 'cancelled');
  assert.equal((await ledger.decideCommand(owner, { action: 'review', command: request })).status, 'cancelled');
  assert.equal(await balance(), '10000'); assert.equal(await entryCount(), 0);
});

test('cancel and confirm race resolves to one terminal outcome in either database lock order', async () => {
  for (const action of ['cancel', 'confirm']) {
    const request = command(owner, 'consume', { memberId: action === 'cancel' ? 'member-a' : 'member-b' });
    const review = await ledger.decideCommand(owner, { action: 'review', command: request });
    let entered, release, paused = false;
    const locked = new Promise(resolve => { entered = resolve; }), gate = new Promise(resolve => { release = resolve; });
    const holding = createService({ async connect() {
      const client = await pool.connect();
      return { async query(sql, params) {
        const result = await client.query(sql, params);
        if (!paused && sql.startsWith('SELECT pg_advisory_xact_lock') && params[1] === request.id) { paused = true; entered(); await gate; }
        return result;
      }, release: (...args) => client.release(...args) };
    } }).relational;
    const approval = { reviewVersion: review.reviewVersion, confirmationToken: review.confirmationToken };
    const first = holding.decideCommand(owner, { command: request, action, ...(action === 'confirm' ? approval : {}) });
    first.catch(() => {});
    let late;
    try {
      await Promise.race([locked, first.then(() => assert.fail('Original ID lock was not observed'))]);
      late = ledger.decideCommand(owner, { command: request, action: action === 'cancel' ? 'confirm' : 'cancel', ...(action === 'cancel' ? approval : {}) });
      late.catch(() => {}); release();
      const results = await Promise.all([first, late]);
      if (action === 'cancel') assert.ok(results.every(row => row.status === 'cancelled'));
      else assert.ok(results.every(row => row.entryId === request.id));
    } finally { release(); await Promise.allSettled([first, late]); }
  }
  assert.equal(await entryCount(), 1);
});

test('account changes invalidate an old approval and require confirmation of the refreshed balance', async () => {
  const request = command(); const review = await ledger.decideCommand(owner, { action: 'review', command: request });
  await ledger.executeCommand(clerk, command(clerk, 'recharge'));
  const updated = await confirm(owner, request, review);
  assert.equal(updated.status, 'awaiting_confirmation'); assert.equal(updated.review.balanceBeforeCents, '11000');
  assert.notEqual(updated.confirmationToken, review.confirmationToken); assert.equal(await balance(), '11000');
  assert.equal((await confirm(owner, request, updated)).balanceAfterCents, '8000');
});

test('full member identity change with the same phone suffix invalidates the approval', async () => {
  const request = command(); const review = await ledger.decideCommand(owner, { action: 'review', command: request });
  await ledger.updateMember(owner, 'member-a', { name: '合成会员甲', phone: '13900001234', expectedVersion: '0' }, { ...book, id: randomUUID() });
  const updated = await confirm(owner, request, review);
  assert.equal(updated.status, 'awaiting_confirmation'); assert.notEqual(updated.confirmationToken, review.confirmationToken); assert.equal(await balance(), '10000');
});

test('expired or consumed tokens never authorize another charge', async () => {
  const request = command(); const review = await ledger.decideCommand(owner, { action: 'review', command: request });
  await pool.query("UPDATE financial_intents SET token_expires_at=clock_timestamp()-interval '1 second',version=version+1 WHERE command_id=$1", [request.id]);
  const updated = await confirm(owner, request, review); assert.equal(updated.status, 'awaiting_confirmation');
  assert.equal(await balance(), '10000'); await confirm(owner, request, updated);
  assert.equal((await confirm(owner, request, review)).entryId, request.id); assert.equal(await entryCount(), 1);
});

test('an expired intent never revives under its original ID', async () => {
  const request = command(); await ledger.decideCommand(owner, { action: 'review', command: request });
  await pool.query('ALTER TABLE financial_intents DISABLE TRIGGER financial_intent_transition');
  try { await pool.query("UPDATE financial_intents SET expires_at=clock_timestamp()-interval '1 second' WHERE command_id=$1", [request.id]); }
  finally { await pool.query('ALTER TABLE financial_intents ENABLE TRIGGER financial_intent_transition'); }
  assert.equal((await ledger.executeCommand(owner, request)).status, 'expired');
  assert.equal((await ledger.decideCommand(owner, { action: 'review', command: request })).status, 'expired'); assert.equal(await entryCount(), 0);
});

test('insufficient balance is a durable rejection, even if a recharge arrives later', async () => {
  const request = command(owner, 'consume', { amountCents: '12000' });
  const rejected = await ledger.executeCommand(owner, request); assert.equal(rejected.status, 'rejected'); assert.equal(rejected.failure.code, 'BALANCE_CONFLICT');
  await ledger.executeCommand(clerk, command(clerk, 'recharge', { actualPayCents: '5000' }));
  assert.equal((await ledger.executeCommand(owner, request)).status, 'rejected'); assert.equal(await balance(), '15000'); assert.equal(await entryCount(), 1);
});

test('the same ID cannot change amount, actor or device, and other staff cannot inspect the private intent', async () => {
  const request = command(); await ledger.decideCommand(owner, { action: 'review', command: request });
  await assert.rejects(ledger.executeCommand(owner, { ...request, amountCents: '4000' }), { code: 'COMMAND_CONFLICT' });
  await assert.rejects(ledger.executeCommand(clerk, { ...request, actorId: clerk.id, deviceId: clerk.device_id }), { code: 'COMMAND_CONFLICT' });
  await assert.rejects(ledger.getCommandIntent(clerk, request.id, book), { code: 'COMMAND_NOT_FOUND' });
  assert.equal((await ledger.listCommandIntents(clerk, book)).items.length, 0); assert.equal(await entryCount(), 0);
});

test('linking a real matching ledger entry cancels this intention and never creates a new charge', async () => {
  const completed = command(); await ledger.executeCommand(owner, completed);
  const duplicate = command(clerk); await ledger.executeCommand(clerk, duplicate);
  await assert.rejects(ledger.decideCommand(clerk, { action: 'cancel', command: duplicate, entryId: completed.id }), { status: 400 });
  await assert.rejects(ledger.decideCommand(clerk, { action: 'link', command: duplicate, entryId: 'does-not-exist' }), { code: 'COMMAND_LINK_MISMATCH' });
  const result = await ledger.decideCommand(clerk, { action: 'link', command: duplicate, entryId: completed.id });
  assert.equal(result.status, 'cancelled'); assert.equal(result.linkedEntryId, completed.id);
  assert.equal((await ledger.executeCommand(clerk, duplicate)).status, 'cancelled'); assert.equal(await entryCount(), 1);
});

test('reversal uses the latest authoritative balance and a repeated reversal cannot alter funds twice', async () => {
  const source = command(); await ledger.executeCommand(owner, source);
  await ledger.executeCommand(clerk, command(clerk, 'recharge'));
  const reverse = command(owner, 'reverse', { originalEntryId: source.id });
  assert.equal((await ledger.executeCommand(owner, reverse)).balanceAfterCents, '11000');
  const rejected = await ledger.executeCommand(owner, { ...reverse, id: randomUUID() }); assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.failure.code, 'ALREADY_REVERSED'); assert.equal(await balance(), '11000');
});

test('HTTP exposes structured reviews and retrieves the same completed original after a lost reply', async () => {
  const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
  await ledger.executeCommand(owner, command()); const request = command();
  const response = await fetch(origin + '/api/v2/commands', { method: 'POST', headers, body: JSON.stringify(request) });
  assert.equal(response.status, 200); const review = await response.json(); assert.equal(review.status, 'awaiting_confirmation');
  const confirmed = await fetch(origin + '/api/v2/command-intents/' + request.id + '/confirm', { method: 'POST', headers,
    body: JSON.stringify({ command: request, reviewVersion: review.reviewVersion, confirmationToken: review.confirmationToken }) });
  assert.equal(confirmed.status, 200); assert.equal((await confirmed.json()).entryId, request.id);
  const query = await fetch(origin + '/api/v2/command-intents/' + request.id + '?ledgerEpoch=' + book.ledgerEpoch, { headers });
  assert.equal(query.status, 200); assert.equal((await query.json()).status, 'committed'); assert.equal(await entryCount(), 2);
});

test('a confirmation audit failure rolls back money, receipt, intent and token consumption together', async () => {
  const request = command(); const review = await ledger.decideCommand(owner, { action: 'review', command: request });
  const faulty = createService({ async connect() {
    const client = await pool.connect();
    return { query(sql, params) {
      if (sql.startsWith('INSERT INTO audit_events') && params[3] === 'ledger_consume') throw Error('injected confirmation audit failure');
      return client.query(sql, params);
    }, release: (...args) => client.release(...args) };
  } }).relational;
  await assert.rejects(faulty.decideCommand(owner, { command: request, action: 'confirm', reviewVersion: review.reviewVersion,
    confirmationToken: review.confirmationToken }), /injected/);
  assert.equal(await balance(), '10000'); assert.equal(await entryCount(), 0);
  const state = await ledger.getCommandIntent(owner, request.id, book);
  assert.equal(state.status, 'awaiting_confirmation'); assert.equal(state.stateVersion, review.stateVersion);
  assert.equal((await confirm(owner, request, review)).balanceAfterCents, '7000'); assert.equal(await entryCount(), 1);
});

test('a lost COMMIT reply returns the original result on retry without consuming money twice', async () => {
  const request = command(); let drop = true;
  const faulty = createService({ async connect() {
    const client = await pool.connect();
    return { async query(sql, params) { const result = await client.query(sql, params); if (sql === 'COMMIT' && drop) { drop = false; throw Error('commit reply lost'); } return result; },
      release: (...args) => client.release(...args) };
  } }).relational;
  await assert.rejects(faulty.executeCommand(owner, request), /commit reply lost/);
  assert.equal(await balance(), '7000'); assert.equal((await ledger.getCommandIntent(owner, request.id, book)).status, 'committed');
  assert.equal((await ledger.executeCommand(owner, request)).balanceAfterCents, '7000'); assert.equal(await entryCount(), 1);
});

test('permission revocation after review prevents confirming money but still permits reading the original state', async () => {
  const request = command(clerk), review = await ledger.decideCommand(clerk, { action: 'review', command: request });
  await pool.query("UPDATE users SET role='viewer' WHERE id=$1", [clerk.id]);
  await assert.rejects(confirm(clerk, request, review), { code: 'FORBIDDEN' });
  assert.equal((await ledger.getCommandIntent(clerk, request.id, book)).status, 'awaiting_confirmation'); assert.equal(await entryCount(), 0);
  assert.equal((await ledger.decideCommand(clerk, { command: request, action: 'cancel' })).status, 'cancelled');
});
