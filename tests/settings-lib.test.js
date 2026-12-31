import test from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_STALE_DAYS, backupScopeKey, backupStatus, describeLastBackup, readLastBackup, recordBackup } from '../src/backup-status.js';
import { systemNotices } from '../src/notices.js';
import { normalizeStoreProfile } from '../src/store-profile.js';
import { VoicePlayer, VOICE_QUEUE_LIMIT } from '../src/voice-player.js';
import { formatPackageSize, startDownload, findDownload } from '../src/native-update-task.js';
import { syncStatusLabel } from '../src/sync-status.js';

const DAY = 24 * 60 * 60 * 1000;
const memoryStorage = () => { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) }; };

test('backup status records the last verified backup per store/device and classifies staleness', () => {
  const storage = memoryStorage(), now = Date.UTC(2026, 11, 20);
  const a = backupScopeKey({ storeId: 'store-a', deviceId: 'dev-1' }), b = backupScopeKey({ storeId: 'store-a', deviceId: 'dev-2' });
  assert.notEqual(a, b);
  assert.equal(readLastBackup(a, storage), null);
  assert.equal(recordBackup(a, { fileName: 'member-book.json' }, now - 3 * DAY, storage), true);
  assert.deepEqual(readLastBackup(a, storage), { at: now - 3 * DAY, fileName: 'member-book.json' });
  assert.equal(readLastBackup(b, storage), null);
  assert.equal(backupStatus({ lastBackupAt: now - 3 * DAY, now }).level, 'ok');
  assert.equal(backupStatus({ lastBackupAt: now - BACKUP_STALE_DAYS * DAY, now }).level, 'stale');
  assert.equal(backupStatus({ lastBackupAt: null, now }).level, 'never');
  assert.equal(backupStatus({ lastBackupAt: null, hasLedgerData: false, now }).level, 'none');
  assert.match(describeLastBackup(now - 3 * DAY, now), /3 天前/);
  assert.equal(describeLastBackup(null), '还没有备份记录');
  assert.equal(readLastBackup('x', { getItem: () => '{bad json' }), null);
});

test('system notices remind about missing or stale backups and keep update and storage text readable', () => {
  const now = Date.UTC(2026, 11, 20);
  const never = systemNotices({ backup: { lastBackupAt: null, hasLedgerData: true } }).find(item => item.id === 'system:backup');
  assert.equal(never.action, 'backup-files'); assert.equal(never.version, 'never'); assert.match(never.title, /还没有备份/);
  const stale = systemNotices({ backup: { lastBackupAt: now - 9 * DAY, hasLedgerData: true, now } }).find(item => item.id === 'system:backup');
  assert.match(stale.title, /已 9 天没有备份/); assert.equal(stale.version, 'stale:' + (now - 9 * DAY));
  assert.equal(systemNotices({ backup: { lastBackupAt: now - DAY, hasLedgerData: true, now } }).some(item => item.id === 'system:backup'), false);
  assert.equal(systemNotices({ backup: { lastBackupAt: null, hasLedgerData: false } }).some(item => item.id === 'system:backup'), false);
  assert.equal(systemNotices({ backup: { lastBackupAt: null, hasLedgerData: true }, isWeb: true }).some(item => item.id === 'system:backup'), false);
  const storage = systemNotices({ storageError: 'SQLITE_CORRUPT: database disk image is malformed' })[0];
  assert.doesNotMatch(storage.body, /SQLITE/); assert.match(storage.body, /从有效备份恢复/);
  assert.match(systemNotices({ storageError: '账本文件损坏' })[0].body, /账本文件损坏/);
  const update = systemNotices({ availableUpdate: { versionCode: 3, versionName: '1.0.3', notes: '很长的说明'.repeat(60) } })[0];
  assert.ok(update.body.length < 260); assert.match(update.body, /…/); assert.match(update.body, /由你决定何时下载/);
});

test('store profile errors name the Chinese field instead of the internal key', () => {
  assert.throws(() => normalizeStoreProfile({ phone: 'x'.repeat(65) }), /联系电话内容无效/);
  assert.throws(() => normalizeStoreProfile({ welcomeText: 1 }), error => /语音欢迎词/.test(error.message) && !/welcomeText/.test(error.message));
});

test('sync status labels and package sizes are readable', () => {
  assert.equal(syncStatusLabel({ blockedEpoch: true }, true), '账本需要店主核对');
  assert.equal(syncStatusLabel({ replicaReady: true, syncStatus: 'confirmed' }, true), '云端已确认');
  assert.match(syncStatusLabel({ replicaReady: true }, false), /当前离线/);
  assert.equal(formatPackageSize(38.2 * 1024 * 1024), '38.2 MB');
  assert.equal(formatPackageSize(0), '');
});

test('stopping a settings preview keeps queued transaction announcements', async () => {
  const player = new VoicePlayer({ api: { synthesizeVoice: () => new Promise(() => {}) } });
  player.isPlaying = true; // 模拟正在播放，其余项留在队列里
  const results = [];
  const sale = player.queueSpeak('张三消费 50 元').then(() => results.push('sale'), error => results.push('sale:' + error.code));
  const preview = player.queueSpeak('试听', { preview: true }).then(() => results.push('preview'), error => results.push('preview:' + error.code));
  player.stopPreview(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(results, ['preview:VOICE_CANCELLED']);
  assert.equal(player.queue.length, 1); assert.equal(player.queue[0].text, '张三消费 50 元');
  player.stop(); await Promise.all([sale, preview]);
  assert.deepEqual(results, ['preview:VOICE_CANCELLED', 'sale:VOICE_CANCELLED']);
});

test('the transaction announcement queue is bounded and failures reach subscribers', async () => {
  const failures = [];
  const player = new VoicePlayer({ api: { getVoiceConfig: async () => { throw new Error('网络不可用'); } } });
  player.onFailure(detail => failures.push(detail));
  assert.equal(await player.broadcast('consume', {}), false);
  assert.equal(failures.length, 1); assert.equal(failures[0].message, '网络不可用'); assert.equal(failures[0].blocked, false);
  player.isPlaying = true;
  const dropped = [];
  for (let index = 0; index < VOICE_QUEUE_LIMIT + 2; index++) player.queueSpeak('第 ' + index + ' 条').catch(error => dropped.push([index, error.code]));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(player.queue.length, VOICE_QUEUE_LIMIT);
  assert.deepEqual(dropped, [[0, 'VOICE_CANCELLED'], [1, 'VOICE_CANCELLED']]);
  assert.equal(player.queue[0].text, '第 2 条');
});

test('one in-flight update download is shared and survives cancel without a second native download', async () => {
  let downloads = 0, finish, syncs = 0;
  const manifest = { sha256: 'b'.repeat(64), versionCode: 9, versionName: '9.0', size: 1024 };
  const api = { download: () => { downloads++; return new Promise(resolve => { finish = resolve; }); } };
  const beforeInstall = async () => { syncs++; };
  const first = startDownload({ origin: 'https://t.example', manifest, api, beforeInstall });
  await new Promise(resolve => setImmediate(resolve));
  first.cancel();
  const again = startDownload({ origin: 'https://t.example', manifest, api, beforeInstall });
  assert.equal(again, first); assert.equal(again.cancelled, false);
  assert.equal(findDownload('https://t.example', manifest.sha256), first);
  finish({ fileName: manifest.sha256 + '.apk', verified: true });
  assert.equal((await first.promise).verified, true);
  assert.equal(downloads, 1); assert.equal(syncs, 1);
  assert.equal(findDownload('https://t.example', manifest.sha256), null);
});
