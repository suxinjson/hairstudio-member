import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { seedHistory } from '../acceptance/reference-fixtures.mjs';
import { executeSyntheticRecharge, verifyReceipt } from '../acceptance/reference-load.mjs';
import { relationalTestDatabase } from '../server/tests/helpers/relational-database.js';
import { createService } from '../server/tests/helpers/licensed-service.js';
import { validatePostgresBackup } from '../server/relational-backup.js';

function fixture() {
  const scope = { storeId: randomUUID(), ledgerEpoch: randomUUID() }, memberId = 'synthetic-load-member';
  const command = { ...scope, id: randomUUID(), type: 'recharge', memberId, expectedAccountVersion: '1', actualPayCents: '2' };
  const lane = { ...scope, memberId, balance: '100', version: '1', committed: 0, store: { committed: 0 }, pending: command };
  const review = { ...scope, command, commandId: command.id, memberId, type: 'recharge', status: 'awaiting_confirmation',
    stateVersion: '2', reviewVersion: '2', confirmationToken: 'A'.repeat(22), review: {
      memberId, accountVersion: '1', balanceBeforeCents: '100', deltaCents: '2', balanceAfterCents: '102' } };
  const receipt = { ...scope, commandId: command.id, entryId: command.id, memberId, type: 'recharge',
    deltaCents: '2', balanceBeforeCents: '100', balanceAfterCents: '102', accountVersion: '2', cursor: '8', occurredAt: new Date().toISOString() };
  return { lane, command, review, receipt };
}

test('load writes confirm a matching synthetic review and count only the completed receipt', async () => {
  const f = fixture(), calls = [];
  f.lane.call = async (path, body) => { calls.push({ path, body }); return calls.length === 1 ? f.review : f.receipt; };
  verifyReceipt(f.lane, f.command, await executeSyntheticRecharge(f.lane, f.command));
  assert.equal(calls.length, 2); assert.equal(calls[1].path, '/api/v2/command-intents/' + f.command.id + '/confirm');
  assert.deepEqual(calls[1].body, { command: f.command, reviewVersion: '2', confirmationToken: 'A'.repeat(22) });
  assert.equal(f.lane.committed, 1); assert.equal(f.lane.balance, '102'); assert.equal(f.lane.pending, null);
});

test('a mismatched load review never reaches confirmation or counts as a financial commit', async () => {
  const f = fixture(); let calls = 0;
  f.lane.call = async () => { calls++; return { ...f.review, review: { ...f.review.review, balanceBeforeCents: '99' } }; };
  await assert.rejects(executeSyntheticRecharge(f.lane, f.command), { code: 'REVIEW_MISMATCH' });
  assert.equal(calls, 1); assert.equal(f.lane.committed, 0); assert.deepEqual(f.lane.pending, f.command);
});

test('a lost confirmation response preserves the original load write without a replacement request', async () => {
  const f = fixture(); let calls = 0;
  f.lane.call = async () => { if (++calls === 1) return f.review; throw Error('confirmation response lost'); };
  await assert.rejects(executeSyntheticRecharge(f.lane, f.command), /response lost/);
  assert.equal(calls, 2); assert.equal(f.lane.committed, 0); assert.deepEqual(f.lane.pending, f.command);
});

test('capacity history includes immutable financial intentions and exports a valid current backup', async t => {
  const database = await relationalTestDatabase(); t.after(database.close);
  const service = createService(database.pool), password = 'Synthetic-Capacity-2026!';
  await service.createOwner({ username: 'capacity-fixture-owner', password });
  const session = await service.login({ username: 'capacity-fixture-owner', password, deviceId: randomUUID() });
  const actor = await service.authenticate(session.accessToken), book = await service.relational.getBook(actor);
  const client = await database.pool.connect();
  try {
    await client.query('BEGIN');
    // The capacity seeder runs before login; remove only this synthetic
    // fixture's provisioning/login audit to reproduce its empty-book input.
    await client.query('DELETE FROM audit_events WHERE store_id=$1', [book.storeId]);
    const totals = await seedHistory(client, { ...book, prefix: 'refqa-synthetic-01', members: 2, versions: 4,
      anchor: new Date(Date.now() - 86400000).toISOString(), actorId: actor.id, deviceId: actor.device_id, paid: 125 });
    assert.equal(totals.entries, 8); assert.equal(totals.intents, 8); assert.equal(totals.net, '400');
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  const backup = await service.relational.exportBackup(actor);
  assert.equal(backup.formatVersion, 3); validatePostgresBackup(backup, book.storeId);
  assert.equal(backup.tables.financial_intents.length, 8);
  assert.ok(backup.tables.financial_intents.every(row => row.status === 'committed' && row.token_hash === null));
});
