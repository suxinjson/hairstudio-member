import { validateFinancialCommand, COMMAND_ID, ENTITY_ID, versionOf } from './relational-contract.js';
import { parseCents } from './ledger-domain.js';
import { requireLedgerEpoch } from './ledger-epoch.js';
import { canonicalJSON } from './canonical-json.js';
import { verifyFinancialReceipt } from './financial-command-result.js';
import { assertJsonBudget, DATA_LIMITS } from './data-limits.js';

const terminal = new Set(['committed', 'cancelled', 'expired', 'rejected']);
const fail = (message, code = 'FINANCIAL_PENDING') => Object.assign(new Error(message), { code });
const sameActor = (a, b) => a && b && ['storeId', 'actorId', 'deviceId'].every(key => a[key] === b[key]);
const prefix = scope => 'hairstudio_financial:' + [scope.storeId, scope.actorId, scope.deviceId].join(':') + ':';

// Durable business intentions never change the confirmed ledger. Every retry
// uses the original ID and content; cancellation itself is saved before send.
export function createFinancialWrites({ remote, storage, lock, getScope, id = () => crypto.randomUUID(), changed = () => {}, reviewed = () => {} }) {
  function scopeOf(captured = getScope()) {
    const current = getScope();
    if (!sameActor(current, captured)) throw fail('账号或设备已变化，请在原账号核对', 'AUTH_CONTEXT_CHANGED');
    requireLedgerEpoch(captured.ledgerEpoch, current.ledgerEpoch);
    return captured;
  }
  function read(key) {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    try {
      const value = JSON.parse(raw), command = validateFinancialCommand(value.command);
      if (!['submit', 'confirm', 'cancel'].includes(value.action) || !['saved', 'unknown', 'known'].includes(value.observation)) throw Error();
      if (typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) || !key.endsWith(':' + command.id)) throw Error();
      if (value.response) verifyState(value.response, command);
      if (value.linkedEntryId !== undefined && !ENTITY_ID.test(value.linkedEntryId)) throw Error();
      return { ...value, command };
    } catch { throw fail('原资金待办无法读取，请保留本机数据核对', 'PENDING_INVALID'); }
  }
  function save(key, value) {
    assertJsonBudget(value, DATA_LIMITS.operationBytes);
    const raw = JSON.stringify(value);
    storage.setItem(key, raw);
    if (storage.getItem(key) !== raw) throw fail('未能可靠保存原单，尚未发送请求', 'PENDING_STORAGE');
    changed();
  }
  function list() {
    const scope = getScope(); if (!scope) return [];
    const base = prefix(scope), rows = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i); if (!key?.startsWith(base)) continue;
      const row = read(key); if (!row || !sameActor(row.command, scope)) throw fail('原单身份不一致', 'PENDING_INVALID');
      rows.push({ ...row, id: row.command.id, generationChanged: row.command.ledgerEpoch !== scope.ledgerEpoch });
    }
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  function verifyState(value, command) {
    try { return checkedState(value, command); }
    catch { throw fail('服务器原单状态或金额不匹配，已保留核对', 'RECEIPT_MISMATCH'); }
  }
  function checkedState(value, command) {
    if (!value?.status) return verifyFinancialReceipt(value, command);
    if (!['awaiting_confirmation', ...terminal].includes(value.status) || value.commandId !== command.id ||
        value.storeId !== command.storeId || value.ledgerEpoch !== command.ledgerEpoch || value.memberId !== command.memberId ||
        canonicalJSON(value.command) !== canonicalJSON(command)) throw fail('服务器原单状态不匹配，已保留核对', 'RECEIPT_MISMATCH');
    versionOf(value.stateVersion);
    if (BigInt(value.stateVersion) < 1n || value.type !== command.type || !Number.isFinite(Date.parse(value.createdAt)) ||
        !Number.isFinite(Date.parse(value.expiresAt))) throw Error();
    if (value.status === 'committed') verifyFinancialReceipt(value.result, command);
    else if (value.result !== undefined) throw Error();
    if (value.status === 'rejected' && (typeof value.failure?.code !== 'string' || typeof value.failure?.message !== 'string')) throw Error();
    if (value.linkedEntryId !== undefined && (value.status !== 'cancelled' || !ENTITY_ID.test(value.linkedEntryId))) throw Error();
    if (value.status === 'awaiting_confirmation') {
      const review = value.review;
      versionOf(value.reviewVersion); versionOf(review.accountVersion);
      if (value.reviewVersion !== value.stateVersion || typeof review.memberName !== 'string' || typeof review.phoneTail !== 'string' ||
          !/^[a-f0-9]{64}$/.test(review.identityDigest) || !Number.isSafeInteger(review.recentCount) || review.recentCount < review.recent.length ||
          review.memberId !== command.memberId || !Array.isArray(review.recent) || review.recent.length > 10 ||
          !Number.isFinite(Date.parse(value.tokenExpiresAt)) ||
          value.confirmationToken !== undefined && !/^[a-zA-Z0-9_-]{22}$/.test(value.confirmationToken) ||
          parseCents(review.balanceBeforeCents) + parseCents(review.deltaCents) !== parseCents(review.balanceAfterCents) ||
          command.type === 'consume' && BigInt(review.deltaCents) !== -BigInt(command.amountCents) ||
          command.type === 'recharge' && BigInt(review.deltaCents) !== BigInt(command.actualPayCents) + BigInt(command.giftCents ?? '0')) {
        throw fail('本次核对金额不匹配，已保留原单', 'RECEIPT_MISMATCH');
      }
      for (const entry of review.recent) {
        if (!ENTITY_ID.test(entry.entryId) || entry.type !== command.type || typeof entry.operator !== 'string' ||
            typeof entry.reversed !== 'boolean' || !Number.isFinite(Date.parse(entry.occurredAt))) throw Error();
        const delta = parseCents(entry.deltaCents), actual = parseCents(entry.actualPayCents), gift = parseCents(entry.giftCents);
        if (entry.type === 'consume' ? delta >= 0n || actual !== 0n || gift !== 0n : actual < 0n || gift < 0n || delta !== actual + gift) throw Error();
      }
    }
    return value;
  }
  function accept(key, captured, value, { open = false, immediate = false } = {}) {
    verifyState(value, captured.command);
    const previous = read(key) ?? captured;
    if (previous.response?.status && value.status && BigInt(previous.response.stateVersion) > BigInt(value.stateVersion)) return previous.response;
    if (terminal.has(previous.response?.status) && value.status !== previous.response.status) return previous.response;
    const receipt = value.status === 'committed' ? value.result : !value.status ? value : null;
    if (receipt && immediate) { storage.removeItem(key); changed(); return receipt; }
    let response = value.status ? value : { storeId: value.storeId, ledgerEpoch: value.ledgerEpoch, commandId: value.commandId,
      memberId: value.memberId, type: captured.command.type, command: captured.command, status: 'committed',
      stateVersion: previous.response?.stateVersion ?? '1', createdAt: previous.createdAt,
      expiresAt: previous.response?.expiresAt ?? previous.createdAt, result: receipt };
    if (response.status === 'awaiting_confirmation' && previous.response?.stateVersion === response.stateVersion &&
        previous.response.confirmationToken && !response.confirmationToken) response = { ...response, confirmationToken: previous.response.confirmationToken };
    const waitingCancel = previous.action === 'cancel' && response.status === 'awaiting_confirmation';
    const next = { ...previous, observation: waitingCancel ? 'unknown' : 'known', response, error: '' };
    if (terminal.has(response.status)) delete next.approval;
    save(key, next);
    if (open && !waitingCancel && response.status === 'awaiting_confirmation') reviewed(response);
    return receipt ?? response;
  }
  async function operate(intentId, action, { entryId, approval } = {}) {
    if (!COMMAND_ID.test(intentId ?? '')) throw fail('原单号无效');
    const scope = scopeOf(), key = prefix(scope) + intentId;
    return lock(key, async () => {
      const captured = read(key); if (!captured) throw fail('请先找到原单再核对');
      scopeOf(captured.command);
      if (terminal.has(captured.response?.status)) return captured.response.result ?? captured.response;
      if (captured.action === 'cancel' && ['review', 'confirm'].includes(action)) throw fail('已记录取消意愿，请先按原号恢复并确认取消结果');
      if (action === 'confirm' && (!captured.response?.confirmationToken || captured.observation === 'unknown')) throw fail('请先查询原单并重新核对');
      if (action === 'confirm' && (typeof approval?.reviewVersion !== 'string' || !/^[1-9][0-9]*$/.test(approval.reviewVersion) ||
          typeof approval?.confirmationToken !== 'string' || !/^[a-zA-Z0-9_-]{22}$/.test(approval.confirmationToken))) {
        throw fail('请重新打开原单核对后确认', 'COMMAND_REVIEW_REQUIRED');
      }
      const next = { ...captured };
      if (action === 'cancel' || action === 'link') { next.action = 'cancel'; next.linkedEntryId = entryId; delete next.approval; }
      if (action === 'confirm') {
        // Approve only the snapshot the operator saw. Another tab can replace
        // the saved review while this tab still displays the previous balance.
        next.action = 'confirm'; next.approval = { reviewVersion: approval.reviewVersion, confirmationToken: approval.confirmationToken };
      }
      save(key, next);
      try {
        let value;
        if (action === 'query' || action === 'retry') {
          try { value = await remote.getCommandIntent(intentId, { ledgerEpoch: next.command.ledgerEpoch }); }
          catch (error) { if (error.code !== 'COMMAND_NOT_FOUND' || error.status !== 404) throw error; }
          if (action === 'query' && value === undefined) throw fail('暂未查到原单，请按原号恢复或取消；本次结果仍待核对');
          // An outstanding cancel/explicit confirm is never changed into a new submission.
          if (action === 'retry' && (!value || value.status === 'awaiting_confirmation')) {
            if (next.action === 'cancel') value = next.linkedEntryId ? await remote.linkCommand(next.command, next.linkedEntryId) : await remote.cancelCommand(next.command);
            else if (next.action === 'confirm' && next.approval) value = await remote.confirmCommand(next.command, next.approval);
            else if (!value) value = await remote.executeCommand(next.command);
          }
        } else if (action === 'review') value = await remote.reviewCommand(next.command);
        else if (action === 'confirm') value = await remote.confirmCommand(next.command, next.approval);
        else if (action === 'link') value = await remote.linkCommand(next.command, entryId);
        else value = await remote.cancelCommand(next.command);
        scopeOf(scope);
        return accept(key, next, value, { open: ['review', 'confirm', 'retry'].includes(action) });
      } catch (error) {
        if (sameActor(scope, getScope())) save(key, { ...next, observation: 'unknown', error: error.message });
        throw error;
      }
    });
  }
  return {
    list,
    async submit(draft, capturedScope) {
      const scope = scopeOf(capturedScope), command = validateFinancialCommand({ ...draft, ...scope, id: id() });
      if (list().filter(row => !terminal.has(row.response?.status)).length >= 100) throw fail('待核对原单较多，请先到提醒中心处理');
      const key = prefix(scope) + command.id, captured = { command, action: 'submit', observation: 'saved', createdAt: new Date().toISOString() };
      return lock(key, async () => {
        scopeOf(scope);
        if (list().some(row => !row.generationChanged && row.command.memberId === command.memberId && !terminal.has(row.response?.status))) {
          throw fail('这位会员还有一笔原单待核对，请到提醒中心查询、继续或取消原单，避免再次记账', 'MEMBER_FINANCIAL_PENDING');
        }
        save(key, captured);
        try {
          const value = await remote.executeCommand(command); scopeOf(scope);
          return accept(key, captured, value, { open: true, immediate: true });
        } catch (error) {
          if (sameActor(scope, getScope())) save(key, { ...captured, observation: 'unknown', error: error.message });
          throw error;
        }
      });
    },
    query: intentId => operate(intentId, 'query'), retry: intentId => operate(intentId, 'retry'),
    review: intentId => operate(intentId, 'review'), confirm: (intentId, approval) => operate(intentId, 'confirm', { approval }), cancel: intentId => operate(intentId, 'cancel'),
    link: (intentId, entryId) => operate(intentId, 'link', { entryId }),
    async refresh() {
      const scope = scopeOf(); let after = '';
      for (let page = 0; page < 20; page++) {
        const result = await remote.listCommandIntents({ ledgerEpoch: scope.ledgerEpoch, after, limit: 50 }); scopeOf(scope);
        if (!Array.isArray(result?.items)) throw fail('待办列表无效');
        for (const value of result.items) {
          const command = validateFinancialCommand(value.command);
          if (!sameActor(command, scope)) throw fail('待办身份不一致');
          const key = prefix(scope) + command.id;
          await lock(key, async () => {
            scopeOf(scope);
            const captured = read(key) ?? { command, action: 'submit', observation: 'known', createdAt: value.createdAt };
            accept(key, captured, value);
          });
        }
        if (!result.nextCursor) break;
        if (result.nextCursor === after) throw fail('待办分页未前进');
        after = result.nextCursor;
      }
      changed();
    },
    dismiss(intentId) {
      const scope = scopeOf(), key = prefix(scope) + intentId, row = read(key);
      if (!terminal.has(row?.response?.status)) throw fail('这笔尚未解决，请先核对原单');
      storage.removeItem(key); changed();
    }
  };
}
