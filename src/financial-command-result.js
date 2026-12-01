import { parseCents } from './ledger-domain.js';
import { versionOf } from './relational-contract.js';

export function verifyFinancialReceipt(row, original) {
  const mismatch = () => { throw Object.assign(new Error('服务器回执与原单不匹配，已保留待办'), { code: 'RECEIPT_MISMATCH' }); };
  if (!row || row.storeId !== original.storeId || row.ledgerEpoch !== original.ledgerEpoch || row.memberId !== original.memberId ||
      row.commandId !== original.id || row.entryId !== original.id || row.type !== (original.type === 'reverse' ? 'reversal' : original.type) ||
      typeof row.occurredAt !== 'string' || !Number.isFinite(Date.parse(row.occurredAt))) mismatch();
  versionOf(row.accountVersion); versionOf(row.cursor);
  const delta = parseCents(row.deltaCents);
  if (BigInt(row.accountVersion) < 1n || delta === 0n || parseCents(row.balanceBeforeCents) + delta !== parseCents(row.balanceAfterCents) ||
      original.type === 'consume' && delta !== -BigInt(original.amountCents) ||
      original.type === 'recharge' && delta !== BigInt(original.actualPayCents) + BigInt(original.giftCents ?? '0')) mismatch();
  return row;
}
