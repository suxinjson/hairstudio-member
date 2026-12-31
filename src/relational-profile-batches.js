import { parseUploadedFile } from '../admin/src/utils/importer.js';
import { COMMAND_ID, ENTITY_ID, memberInput, versionOf } from './relational-contract.js';
import { batchRequest } from './relational-batches.js';
import { canonicalJSON } from './canonical-json.js';
import { normalizeMemberName } from './member-identity.js';

const columns = Object.freeze({ name: ['name', '姓名', '会员姓名'], phone: ['phone', '电话', '手机号'], notes: ['notes', '备注'], tags: ['tags', '标签'],
  id: ['id', '会员编号', '会员单号'], version: ['version', '档案版本'] });
// 单个资料批次的上限由服务端 batchRequest(1–500 行,整个请求 ≤ 512 KiB)决定,客户端必须与之一致。
// 解析层(admin/src/utils/import-budget.js)最多可读 10,000 行 / 10 MB,仅用于在拒绝前报出真实行数。
export const PROFILE_BATCH_ROWS = 500;
export const PROFILE_BATCH_BYTES = 2 * 1024 * 1024;
const MAX_REPORTED_ISSUES = 5;
const mib = bytes => (bytes / 1024 / 1024).toFixed(bytes < 1024 * 1024 ? 2 : 1) + ' MiB';

// 一次性收集的行级问题:error.issues = [{ row, message }](row 为表格物理行号)。
export function profileBatchIssueError(issues) {
  const shown = issues.slice(0, MAX_REPORTED_ISSUES).map(issue => '资料第 ' + issue.row + ' 行：' + issue.message);
  const more = issues.length > shown.length ? '\n……另有 ' + (issues.length - shown.length) + ' 处问题,请下载问题清单逐行修改。' : '';
  return Object.assign(new Error('共 ' + issues.length + ' 行资料有问题:\n' + shown.join('\n') + more), { code: 'PROFILE_ROWS_INVALID', issues });
}
// 问题清单 CSV(UTF-8 带 BOM,Excel 可直接打开)。
export function profileIssuesCsv(issues) {
  const cell = value => '"' + String(value).replaceAll('"', '""') + '"';
  return '\uFEFF' + ['表格行号,问题', ...issues.map(issue => issue.row + ',' + cell(issue.message))].join('\r\n') + '\r\n';
}
// 空白模板:只含表头,避免误把示例行当真实会员导入。editing=true 时带编辑所需的会员编号与档案版本列。
export function profileBatchTemplate({ editing = false } = {}) {
  const header = ['姓名', '电话', '备注', '标签', ...(editing ? ['会员编号', '档案版本'] : [])];
  return { name: editing ? '会员资料编辑模板.csv' : '会员资料新增模板.csv', type: 'text/csv;charset=utf-8', content: '\uFEFF' + header.join(',') + '\r\n' };
}
// 预检通过后给界面展示的前若干行(默认 20 行),标明新增/编辑。
export function profilePreviewRows(preview, limit = 20) {
  return preview.rows.slice(0, limit).map((row, index) => ({ row: preview.rowNumbers?.[index] ?? index + 1,
    action: row.type === 'member.update' ? '编辑' : '新增', name: row.data.name, phone: row.data.phone ?? '',
    tags: (row.data.tags ?? []).join('|'), notes: row.data.notes ?? '' }));
}

export function profileBatchRows(headers, rows, rowNumbers = []) {
  if (!rows.length) throw new Error('资料文件没有数据行');
  if (rows.length > PROFILE_BATCH_ROWS) {
    throw Object.assign(new Error('资料表格有 ' + rows.length.toLocaleString() + ' 行,单个批次最多 ' + PROFILE_BATCH_ROWS + ' 行(服务端限制)。请拆分为 ' + Math.ceil(rows.length / PROFILE_BATCH_ROWS) + ' 个文件,逐个捕获并执行。'),
      { code: 'PROFILE_ROWS_LIMIT', rows: rows.length, files: Math.ceil(rows.length / PROFILE_BATCH_ROWS) });
  }
  const map = {}, seen = new Set();
  for (const [index, raw] of headers.entries()) {
    const header = String(raw ?? '').trim().toLowerCase();
    if (!header && !rows.some(row => String(row[index] ?? '').trim())) continue;
    const key = Object.keys(columns).find(column => columns[column].includes(header));
    if (!key || map[key] !== undefined) throw new Error('表头含未知或重复字段。请仅保留姓名、电话、备注、标签、会员编号、档案版本；资金不在资料批次内导入。');
    map[key] = index;
  }
  if (map.name === undefined || (map.id === undefined) !== (map.version === undefined)) throw new Error('须有姓名表头。编辑需要同时提供会员编号和档案版本。');
  const issues = [];
  const result = rows.map((row, index) => {
    try {
      if (row.some((value, column) => column >= headers.length && String(value ?? '').trim())) throw new Error('表头之外有额外数据');
      const text = name => String(row[map[name]] ?? '').trim(), memberId = text('id'), version = text('version');
      if (memberId || version) {
        if (!ENTITY_ID.test(memberId) || seen.has(memberId)) throw new Error('会员编号无效或重复');
        versionOf(version, '原档案版本'); seen.add(memberId);
      }
      const data = memberInput({ name: text('name'), phone: text('phone'), notes: text('notes'), tags: text('tags').split('|').map(tag => tag.trim()).filter(Boolean),
        ...(memberId ? { expectedVersion: version } : {}) }, { update: Boolean(memberId) });
      return { type: memberId ? 'member.update' : 'member.create', ...(memberId ? { memberId } : {}), data: { ...data, ...(memberId ? { expectedVersion: version } : {}) } };
    } catch (cause) { issues.push({ row: rowNumbers[index] ?? index + 1, message: cause.message }); return null; }
  });
  if (issues.length) throw profileBatchIssueError(issues);
  return result;
}

// onStage('reading' | 'parsing' | 'checking') 让界面显示当前阶段;signal 可随时取消。
export async function readProfileBatch(file, { signal, onStage = () => {} } = {}) {
  if (!file?.size) throw new Error('资料表格为空');
  if (file.size > PROFILE_BATCH_BYTES) throw new Error('资料表格 ' + mib(file.size) + ',超过单批 ' + mib(PROFILE_BATCH_BYTES) + ' 上限。请按每批最多 ' + PROFILE_BATCH_ROWS + ' 行拆分文件。');
  onStage('parsing');
  const raw = await parseUploadedFile(file, { signal });
  onStage('checking');
  const header = raw.slice(0, 5).findIndex(row => row.some(value => columns.name.includes(String(value ?? '').trim().toLowerCase())));
  if (header < 0) throw new Error('请在前 5 行设置姓名表头');
  const dataRows = [], rowNumbers = [];
  for (let index = header + 1; index < raw.length; index++) {
    if (!raw[index].some(value => String(value ?? '').trim())) continue;
    dataRows.push(raw[index]);
    rowNumbers.push(index + 1);
  }
  const rows = profileBatchRows(raw[header], dataRows, rowNumbers), bytes = new TextEncoder().encode(canonicalJSON(rows));
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
  return { rows, digest, rowNumbers };
}

export async function reviewBatchNames(preview, read) {
  const counts = new Map(), names = new Set();
  for (const row of preview.rows) {
    const key = normalizeMemberName(row.data.name);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!row.data.phone) names.add(row.data.name);
  }
  if (!names.size) return { positions: [], signature: '' };
  const matches = await read('findActiveNames', { names: [...names] });
  const byName = new Map(), warnings = [];
  for (const match of matches) {
    if (!byName.has(match.nameKey)) byName.set(match.nameKey, []);
    byName.get(match.nameKey).push(match);
  }
  preview.rows.forEach((row, index) => {
    if (row.data.phone) return;
    const key = normalizeMemberName(row.data.name), peers = (byName.get(key) ?? []).filter(match => match.id !== row.memberId);
    if (peers.length || counts.get(key) > 1) warnings.push({ index, peers: peers.map(({ id, version }) => [id, version]).sort() });
  });
  return { positions: warnings.map(row => preview.rowNumbers[row.index]), signature: canonicalJSON(warnings) };
}

// Only capture metadata survives a close. After an uncertain capture, retry
// requires the original normalized file and regenerates the same row IDs.
export function batchIntake(workspace) {
  const same = scope => { if (!scope || canonicalJSON(scope) !== canonicalJSON(workspace.getScope())) throw new Error('原批次账号或账本代际已变化'); };
  const key = ({ storeId, actorId, deviceId }) => 'hairstudio_v2_batch:' + [storeId, actorId, deviceId].join(':');
  function pending(scope = workspace.getScope()) {
    if (!scope || !workspace.storage) return null;
    const raw = workspace.storage.getItem(key(scope)); if (raw === null) return null;
    const row = JSON.parse(raw);
    if (!COMMAND_ID.test(row?.id || '') || typeof row.digest !== 'string' || !/^[a-f0-9]{64}$/.test(row.digest) || !Number.isInteger(row.count) || row.count < 1 || row.count > 500) throw new Error('原批次捕获信息无效，请保留记录核对');
    return row;
  }
  return { pending, async capture(preview, scope) {
    same(scope);
    const storageKey = key(scope);
    return workspace.lock(storageKey, async () => {
      same(scope);
      const prior = pending(scope), saved = prior ?? { id: crypto.randomUUID(), digest: preview.digest, ledgerEpoch: scope.ledgerEpoch, count: preview.rows.length };
      if (saved.ledgerEpoch !== scope.ledgerEpoch || saved.digest !== preview.digest || saved.count !== preview.rows.length) throw new Error('请重选原批次表格，不能更换账本代际、内容或批次号');
      const request = batchRequest({ ...scope, id: saved.id, sourceDigest: saved.digest, items: preview.rows.map((row, i) => ({ ...row, id: 'row-' + saved.id + '-' + i })) });
      const raw = JSON.stringify(saved); workspace.storage.setItem(storageKey, raw);
      if (workspace.storage.getItem(storageKey) !== raw) throw new Error('未可靠保存原批次号，尚未提交');
      const result = await workspace.batch.captureBatch(request);
      same(scope);
      if (result?.batchId !== saved.id || result.ledgerEpoch !== saved.ledgerEpoch || result.itemCount !== saved.count) throw new Error('批次回执与原捕获不一致');
      workspace.storage.removeItem(storageKey);
      return result;
    });
  } };
}
