import { randomBytes } from 'node:crypto';
import { ApiError, digest } from './security.js';
import { canonicalJSON } from '../src/canonical-json.js';

const iso = value => new Date(value).toISOString();
export async function lockFinancialIntent(client, user, command, requestHash) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))', [user.store_id, command.id]);
  const { rows: [row] } = await client.query('SELECT *,expires_at<=clock_timestamp() AS expired,token_expires_at<=clock_timestamp() AS token_expired FROM financial_intents WHERE store_id=$1 AND command_id=$2', [user.store_id, command.id]);
  if (row) {
    if (row.ledger_epoch !== command.ledgerEpoch) throw new ApiError(409, '原单属于其他账本，请保留核对', 'LEDGER_EPOCH_MISMATCH');
    if (row.actor_id !== user.id || row.device_id !== user.device_id || row.request_hash !== requestHash) {
      throw new ApiError(409, '同一原单号对应不同内容、账号或设备', 'COMMAND_CONFLICT');
    }
  }
  return row;
}
export async function captureFinancialIntent(client, user, command, requestHash, status = 'awaiting_confirmation', failure = null) {
  const { rows: [row] } = await client.query(`INSERT INTO financial_intents
    (store_id,command_id,ledger_epoch,actor_id,device_id,request_hash,command,status,expires_at,failure)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,clock_timestamp()+interval '24 hours',$9) RETURNING *`,
  [user.store_id, command.id, command.ledgerEpoch, user.id, user.device_id, requestHash, command, status, failure]);
  return row;
}
export function financialIntentResult(row, result) {
  return { storeId: row.store_id, ledgerEpoch: row.ledger_epoch, commandId: row.command_id,
    memberId: row.command.memberId, type: row.command.type, status: row.status, stateVersion: String(row.version),
    command: row.command, createdAt: iso(row.created_at), expiresAt: iso(row.expires_at),
    ...(row.review ? { review: row.review, reviewVersion: String(row.version), tokenExpiresAt: iso(row.token_expires_at) } : {}),
    ...(row.failure ? { failure: row.failure } : {}),
    ...(row.linked_entry_id ? { linkedEntryId: row.linked_entry_id } : {}), ...(result ? { result } : {}) };
}
export async function finishFinancialIntent(client, row, status, linkedEntryId = null, failure = null) {
  const { rows: [next] } = await client.query(`UPDATE financial_intents SET status=$3,version=version+1,
    token_hash=NULL,linked_entry_id=$4,failure=$5,updated_at=clock_timestamp() WHERE store_id=$1 AND command_id=$2 RETURNING *`, [row.store_id, row.command_id, status, linkedEntryId, failure]);
  return next;
}
// Call only after the account lock, in a separate statement from acquiring it.
export async function recentFinancialEntries(client, storeId, memberId, type) {
  const { rows } = await client.query(`SELECT e.entry_id,e.kind,e.delta_cents,e.actual_pay_cents,e.gift_cents,e.occurred_at,count(*) OVER() AS recent_count,
    u.display_name,r.reversal_entry_id FROM ledger_entries e JOIN users u ON u.id=e.actor_id
    LEFT JOIN ledger_reversals r ON r.store_id=e.store_id AND r.original_entry_id=e.entry_id
    WHERE e.store_id=$1 AND e.member_id=$2 AND e.kind=$3 AND e.occurred_at>=clock_timestamp()-interval '3 minutes'
    ORDER BY e.account_version DESC LIMIT 10`, [storeId, memberId, type]);
  const entries = rows.map(row => ({ entryId: row.entry_id, type: row.kind, deltaCents: String(row.delta_cents),
    actualPayCents: String(row.actual_pay_cents), giftCents: String(row.gift_cents), occurredAt: iso(row.occurred_at),
    operator: row.display_name, reversed: Boolean(row.reversal_entry_id) }));
  return { entries, count: Number(rows[0]?.recent_count ?? 0) };
}
export function reviewFingerprint(review) {
  // Aging out of the three-minute display window cannot invalidate a financial
  // snapshot. The account version fences all intervening writes and reversals.
  return digest(canonicalJSON({ memberId: review.memberId, identity: review.identityDigest,
    accountVersion: review.accountVersion, balanceBeforeCents: review.balanceBeforeCents,
    balanceAfterCents: review.balanceAfterCents, configurationVersion: review.configurationVersion }));
}
export async function issueFinancialReview(client, row, review) {
  const token = randomBytes(16).toString('base64url');
  const { rows: [next] } = await client.query(`UPDATE financial_intents SET version=version+1,review=$3,
    token_hash=$4,token_expires_at=clock_timestamp()+interval '5 minutes',updated_at=clock_timestamp()
    WHERE store_id=$1 AND command_id=$2 RETURNING *`, [row.store_id, row.command_id, review, digest(token)]);
  return { ...financialIntentResult(next), confirmationToken: token };
}
