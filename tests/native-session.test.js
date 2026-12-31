import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { nativeCredentials } from './helpers/native-fixture.mjs';
import { createDeviceAccess } from '../src/device-access.js';
import { createNativeWorkspace } from '../src/relational-native-workspace.js';
import { createRelationalNativeSession } from '../src/relational-native-session.js';
import { LICENSE_FEATURES } from '../src/license-policy.js';
import { memoryStorage } from './helpers/native-fixture.mjs';

const origin = 'https://native.example.test';

test('standalone owner profile persists across restart, rejects stale versions and enforces role and feature permissions', async () => {
  const device = nativeCredentials(randomUUID()), storage = memoryStorage();
  const claims = { id: 'local-license', storeId: 'offline-profile-store', storeName: '许可门店', user: { id: 'offline-owner', storeId: 'offline-profile-store', role: 'owner' } };
  let features = [...LICENSE_FEATURES];
  const access = { initialize: async () => {}, localLicense: () => claims, cachedUser: () => claims.user, snapshot: () => ({ allowed: true, features }), assert() {}, inspectOffline: async () => claims, activateOffline: async () => claims };
  const create = () => createRelationalNativeSession({ device, storage, access, isOnline: () => false });
  const session = create(); await session.activateOffline('synthetic-license', 'synthetic-password');
  const result = await session.saveStoreProfile({ ...session.state.storeProfile, name: '离线新门店', memberNotesLabel: '注意事项' }, 0);
  assert.equal(result.version, 1);
  const restarted = create(); await restarted.init(); assert.equal(restarted.state.storeProfile.name, '离线新门店'); assert.equal((await restarted.loadStoreProfile()).memberNotesLabel, '注意事项');
  await assert.rejects(restarted.saveStoreProfile(result, 0), { code: 'STORE_PROFILE_CHANGED' });
  restarted.state.user = { ...restarted.state.user, role: 'viewer' };
  await assert.rejects(restarted.saveStoreProfile(result, 1), { code: 'FORBIDDEN' });
  restarted.state.user = { ...restarted.state.user, role: 'owner' }; features = ['core', 'members'];
  await assert.rejects(restarted.saveStoreProfile(result, 1), { code: 'FORBIDDEN' });
  assert.equal(JSON.parse(storage.getItem('hairstudio_v2_store_profile:' + claims.storeId)).name, '离线新门店');
});

function fixture() {
  const deviceId = randomUUID(), ledgerEpoch = randomUUID();
  const device = nativeCredentials(deviceId);
  const user = { id: 'native-owner', storeId: 'native-store', role: 'owner' };
  let online = true, clock = Date.now(), saved = null, revoked = false, failSession = false, logins = 0, refreshes = 0, expireSpeech = false, logouts = 0, logoutAlls = 0, failLogout = false;
  let failedReads = 0, denyVoice = false, checkAuthorization;
  const credentials = { ...device, async loadSession() {
    if (failedReads > 0) { failedReads--; throw new Error('Keystore not ready'); }
    return device.loadSession();
  }, async saveSession(value) {
    if (failSession) throw new Error('Keystore not ready');
    return device.saveSession(value);
  } };
  const grant = () => ({ user, deviceId, active: true, features: LICENSE_FEATURES, offlineHours: 1, authorizedUntil: null, serverTime: new Date(clock).toISOString() });
  const auth = token => ({ user, authorization: grant(), refreshToken: 'refresh-' + token, accessToken: 'access-' + token });
  const create = () => createRelationalNativeSession({ device: credentials, isOnline: () => online,
    access: createDeviceAccess({ vault: { async load() { return saved; }, async save(data) { saved = structuredClone(data); } }, now: () => clock }),
    async fetch(url, options) {
      const { pathname } = new URL(url);
      if (pathname === '/api/v1/auth/login') return Response.json(auth(++logins));
      if (pathname === '/api/v2/book') return Response.json({ storeId: user.storeId, ledgerEpoch });
      if (pathname === '/api/v1/auth/logout-all') {
        logoutAlls++;
        if (failLogout) throw new TypeError('Synthetic logout network failure');
        return Response.json({ success: true, revoked: 1 });
      }
      if (pathname === '/api/v1/auth/logout') {
        logouts++;
        if (failLogout) throw new TypeError('Synthetic logout network failure');
        return Response.json({ ok: true });
      }
      if (revoked) return Response.json({ code: 'DEVICE_DISABLED', error: '设备已禁用' }, { status: 403 });
      if (pathname === '/api/v1/device/authorization') {
        if (checkAuthorization) await checkAuthorization();
        return Response.json({ user, authorization: grant() });
      }
      if (pathname === '/api/v1/voice/config' && denyVoice) return Response.json({ code: 'FEATURE_DISABLED' }, { status: 403 });
      if (pathname === '/api/v1/auth/refresh') return Response.json(auth('rotation-' + ++refreshes));
      if (pathname === '/api/v1/voice/synthesize') {
        if (expireSpeech) { expireSpeech = false; return Response.json({}, { status: 401 }); }
        assert.equal(options.headers.Authorization, 'Bearer access-rotation-1');
        assert.deepEqual(JSON.parse(options.body), { text: '测试语音' });
        return new Response('test-audio', { headers: { 'Content-Type': 'audio/mpeg' } });
      }
      throw new Error('Unexpected native route: ' + pathname);
    } });
  return { create, device, user, get logins() { return logins; }, get refreshes() { return refreshes; },
    online(value) { online = value; }, advance(ms) { clock += ms; }, revoke() { revoked = true; }, expireSpeech() { expireSpeech = true; },
    get logouts() { return logouts; }, get logoutAlls() { return logoutAlls; }, failLogout() { failLogout = true; },
    failSession(value) { failSession = value; }, failReads(count) { failedReads = count; },
    denyVoice() { denyVoice = true; }, interceptHeartbeat(fn) { checkAuthorization = fn; } };
}

for (const scenario of ['online', 'offline', 'lost-response']) {
  test(`native logout clears credentials, retains the book binding and cannot restore the old user (${scenario})`, async () => {
    const f = fixture(), client = f.create();
    await client.login(origin, 'native-owner', 'synthetic-password');
    const binding = await f.device.loadBookBinding();
    assert.ok((await f.device.loadSession()).session);
    if (scenario === 'offline') f.online(false);
    if (scenario === 'lost-response') { f.failLogout(); await assert.rejects(client.logout()); }
    else await client.logout();
    assert.equal(client.state.user, null);
    assert.equal((await f.device.loadSession()).session, null);
    assert.deepEqual(await f.device.loadBookBinding(), binding);
    assert.equal(f.logouts, scenario === 'offline' ? 0 : 1);
    const reopened = f.create(); await reopened.init();
    assert.equal(reopened.state.user, null);
    assert.equal(reopened.state.binding.storeId, f.user.storeId);
    assert.throws(() => reopened.authorize({ mode: 'cloud', storeId: f.user.storeId }));
  });
}

test('系统回收后首次读取登录记录失败会自动重试，断网重启仍受原授权时限约束', async () => {
  const f = fixture(), original = f.create();
  await original.login(origin, 'native-owner', 'synthetic-password');
  await original.checkpoint();
  f.online(false); f.failReads(1);
  const restored = f.create();
  await restored.init();
  assert.equal(restored.state.user.id, f.user.id);
  assert.equal(restored.state.deviceAccess.allowed, true);
  assert.equal(restored.state.online, false);
  f.advance(3600001); await restored.heartbeat();
  assert.equal(restored.state.deviceAccess.allowed, false);
  f.online(true); await restored.heartbeat();
  assert.equal(restored.state.deviceAccess.allowed, true);
  assert.equal(f.logins, 1);
  assert.equal(f.refreshes, 1);
});

test('连续读取失败可手动恢复原登录，但主动退出后不能恢复', async () => {
  const f = fixture();
  await f.create().login(origin, 'native-owner', 'synthetic-password');
  f.failReads(2);
  const restored = f.create();
  await restored.init();
  assert.equal(restored.state.user, null);
  assert.equal(restored.state.restoreFailed, true);
  await restored.retryRestore();
  assert.equal(restored.state.user.id, f.user.id);
  assert.equal(restored.state.restoreFailed, false);
  assert.equal(f.logins, 1);
  await restored.logout();
  await restored.retryRestore();
  assert.equal(restored.state.user, null);
});

test('云账本断网时写入层也拒绝新交易及继续确认原单', async t => {
  const f = fixture(), client = f.create();
  await client.login(origin, 'native-owner', 'synthetic-password');
  f.online(false); await client.heartbeat();
  const workspace = createNativeWorkspace(client, { storage: memoryStorage() });
  t.after(() => workspace.dispose());
  workspace.state.book = { storeId: f.user.storeId, actorId: f.user.id, deviceId: client.state.deviceId, ledgerEpoch: client.state.binding.ledgerEpoch };
  workspace.state.replicaReady = true;
  for (const type of ['consume', 'recharge', 'reverse']) {
    await assert.rejects(workspace.submit('command', { type }, workspace.getScope()), { code: 'ONLINE_REQUIRED' });
  }
  await assert.rejects(workspace.financial.confirm('offline'), { code: 'ONLINE_REQUIRED' });
  assert.equal(workspace.state.financialRows.length, 0);
  assert.equal(workspace.state.busy, false);
});

test('授权核验期间断网立即变为离线，网络错误不清空会话，重连不重登', async () => {
  const f = fixture(), client = f.create();
  await client.login(origin, 'native-owner', 'synthetic-password');
  const saved = await f.device.loadSession();
  let rejectRequest;
  f.interceptHeartbeat(() => new Promise((_resolve, reject) => { rejectRequest = reject; }));
  const checking = client.heartbeat();
  f.online(false);
  const offline = client.heartbeat();
  assert.equal(client.state.online, false);
  rejectRequest(new TypeError('connection lost'));
  await Promise.all([checking, offline]);
  assert.equal(client.state.user.id, f.user.id);
  assert.deepEqual(await f.device.loadSession(), saved);
  f.interceptHeartbeat(null); f.online(true); await client.heartbeat();
  assert.equal(client.state.online, true);
  assert.equal(f.logins, 1);
});

test('附加功能未授权时核验基础权限，保留有效登录并拒绝该操作', async () => {
  const f = fixture(), client = f.create();
  await client.login(origin, 'native-owner', 'synthetic-password');
  f.denyVoice();
  let checked = 0;
  f.interceptHeartbeat(() => { checked++; });
  await assert.rejects(client.getVoiceConfig(), { code: 'FEATURE_DISABLED' });
  assert.equal(checked, 1);
  assert.equal(client.state.user.id, f.user.id);
  assert.ok((await f.device.loadSession()).session);
  f.revoke();
  await assert.rejects(client.heartbeat(), { code: 'DEVICE_DISABLED' });
  assert.equal(client.state.user, null);
  assert.equal((await f.device.loadSession()).session, null);
});

test('native refresh retries audio with updated credentials and no provider secret', async () => {
  const f = fixture(), client = f.create();
  await client.login(origin, 'native-owner', 'synthetic-password');
  f.expireSpeech();
  const audio = await client.synthesizeVoice({ text: '测试语音' });
  assert.equal(await audio.text(), 'test-audio');
  assert.equal(f.refreshes, 1);
});

test('native token storage can recover without another login, while expiry and revocation prevent access', async () => {
  const f = fixture(), client = f.create(), scope = { mode: 'cloud', storeId: f.user.storeId };
  f.failSession(true);
  await client.login(origin, 'native-owner', 'synthetic-password');
  assert.equal(client.authorize(scope).id, f.user.id);
  assert.equal((await f.device.loadSession()).session, null);
  f.failSession(false);
  await client.heartbeat();
  assert.equal(f.logins, 1);
  assert.equal(JSON.parse((await f.device.loadSession()).session).user.id, f.user.id);
  f.online(false);
  await client.heartbeat();
  f.advance(3600000);
  assert.throws(() => client.authorize(scope));
  f.online(true); f.revoke();
  await assert.rejects(client.heartbeat(), { code: 'DEVICE_DISABLED' });
  assert.equal((await f.device.loadSession()).session, null);
  const reopened = f.create(); await reopened.init();
  assert.throws(() => reopened.authorize(scope));
  assert.equal(reopened.state.binding.storeId, f.user.storeId);
});

test('logging out of all devices revokes on the server first and keeps the local session when that fails', async () => {
  const f = fixture(), client = f.create();
  await client.login(origin, 'native-owner', 'synthetic-password');
  f.online(false);
  await assert.rejects(client.logoutAll(), /联网/);
  assert.ok(client.state.user); assert.ok((await f.device.loadSession()).session); assert.equal(f.logoutAlls, 0);
  f.online(true); f.failLogout();
  await assert.rejects(client.logoutAll(), /暂时不能连接服务器/);
  assert.ok(client.state.user); assert.ok((await f.device.loadSession()).session);
  const retry = fixture(), second = retry.create();
  await second.login(origin, 'native-owner', 'synthetic-password');
  const binding = await retry.device.loadBookBinding();
  await second.logoutAll();
  assert.equal(retry.logoutAlls, 1); assert.equal(retry.logouts, 0);
  assert.equal(second.state.user, null);
  assert.equal((await retry.device.loadSession()).session, null);
  assert.deepEqual(await retry.device.loadBookBinding(), binding);
});
