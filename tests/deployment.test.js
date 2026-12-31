import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, mkdir, readFile, writeFile, symlink, access, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const bashAvailable = spawnSync(bash, ['--version'], { encoding: 'utf8' }).status === 0;
const flockAvailable = bashAvailable && spawnSync(bash, ['--noprofile', '--norc', '-c', 'command -v flock'], { encoding: 'utf8' }).status === 0;
const unix = path => path.replaceAll('\\', '/');

async function fixture(t) {
  // Keep Windows fixtures on the workspace volume: cross-volume junctions in
  // the OS temp directory can be created but remain unreadable to Node/Git Bash.
  const base = process.platform === 'win32' ? join(root, 'tmp') : tmpdir();
  await mkdir(base, { recursive: true });
  const directory = await mkdtemp(join(base, 'member-deployment-test-'));
  t.after(async () => {
    assert.ok(resolve(directory).startsWith(resolve(base) + sep));
    await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });
  return directory;
}

function run(script, cwd, env = {}, timeout = 60000) {
  return spawnSync(bash, ['--noprofile', '--norc', '-c', script], {
    cwd, env: { ...process.env, ...env }, encoding: 'utf8', timeout
  });
}

async function deployment(t, { domain = 'member.example.com', validationFails = false, health = 'ok', ipConfig = true, licenseKey = '', licensingConfig = true, environmentLicenseKey, serverOnly = false, readyFails = false } = {}) {
  const directory = await fixture(t), bin = join(directory, 'bin');
  await Promise.all([mkdir(bin), mkdir(join(directory, 'deploy')), mkdir(join(directory, 'releases'))]);
  await Promise.all([
    writeFile(join(directory, '.env'), `PUBLIC_DOMAIN=${domain}\nLICENSE_PRIVATE_KEY_HOST_FILE=${licenseKey}\n`),
    writeFile(join(directory, 'compose.yaml'), 'services: {}\n'),
    writeFile(join(directory, 'releases/member-manager-v1.0.1.apk'), 'test-apk'),
    writeFile(join(directory, 'releases/update-manifest.json'), JSON.stringify({ versionName: '1.0.1' }, null, 2)),
    writeFile(join(directory, 'deploy/deploy-update.sh'), (await readFile(new URL('../deploy/deploy-update.sh', import.meta.url), 'utf8')).replaceAll('\r\n', '\n')),
    writeFile(join(bin, 'docker'), `#!/usr/bin/env bash
printf 'docker %s\\n' "$*" >> "$REVIEW_LOG"
if [ "$1" = info ]; then exit 1; fi
if [[ "$*" == *"caddy validate"* ]] && [ "$REVIEW_VALIDATION_FAILS" = 1 ]; then exit 1; fi
exit 0
`, { mode: 0o755 }),
    // Simulate an existing Certbot directory without touching the host filesystem.
    writeFile(join(bin, 'sudo'), `#!/usr/bin/env bash
if [ "$1" = test ]; then exit 0; fi
exec "$@"
`, { mode: 0o755 }),
    writeFile(join(bin, 'curl'), `#!/usr/bin/env bash
printf 'curl\\n' >> "$REVIEW_LOG"
printf '%s\\n' "$*" >> "$REVIEW_CURL_ARGS"
count=0
if [ -f "$REVIEW_COUNT" ]; then read -r count < "$REVIEW_COUNT"; fi
count=$((count+1))
printf '%s\\n' "$count" > "$REVIEW_COUNT"
if [ "$REVIEW_HEALTH" = failed ]; then exit 22; fi
if [[ "$*" == *"/api/ready"* ]] && [ "$REVIEW_READY_FAILS" = 1 ]; then exit 22; fi
if [ "$REVIEW_HEALTH" = transient ] && [ "$count" -lt 3 ]; then exit 22; fi
if [ "$REVIEW_HEALTH" = redirect ]; then printf '302'; else printf '200'; fi
`, { mode: 0o755 }),
    writeFile(join(bin, 'sleep'), '#!/usr/bin/env bash\nprintf "sleep\\n" >> "$REVIEW_LOG"\n', { mode: 0o755 }),
    writeFile(join(bin, 'flock'), '#!/usr/bin/env bash\nprintf "flock %s\\n" "$*" >> "$REVIEW_LOG"\n', { mode: 0o755 })
  ]);
  if (ipConfig) await writeFile(join(directory, 'deploy/compose.ip.yaml'), 'services: {}\n');
  if (licensingConfig) await writeFile(join(directory, 'deploy/compose.licensing.yaml'), 'services: {}\n');
  const result = run('export PATH="$REVIEW_BIN:$PATH"\nsource deploy/deploy-update.sh' + (serverOnly ? ' --server-only' : ''), directory, {
    REVIEW_BIN: process.platform === 'win32' ? unix(bin).replace(/^([A-Za-z]):/, (_, drive) => '/' + drive.toLowerCase()) : bin,
    REVIEW_LOG: unix(join(directory, 'commands.log')), REVIEW_COUNT: unix(join(directory, 'health-count')),
    REVIEW_VALIDATION_FAILS: validationFails ? '1' : '0', REVIEW_HEALTH: health,
    REVIEW_CURL_ARGS: unix(join(directory, 'curl-args.log')), REVIEW_READY_FAILS: readyFails ? '1' : '0',
    ...(environmentLicenseKey !== undefined ? { LICENSE_PRIVATE_KEY_HOST_FILE: environmentLicenseKey } : {})
  });
  const commands = await readFile(join(directory, 'commands.log'), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  const curlArgs = await readFile(join(directory, 'curl-args.log'), 'utf8').catch(() => '');
  return { ...result, commands, curlArgs, directory };
}

test('domain deployment keeps the standard Caddy configuration when Certbot is installed', { skip: !bashAvailable }, async t => {
  const result = await deployment(t);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(!result.commands.includes('compose.ip.yaml'));
  assert.ok(result.commands.includes('server/publish-release.js'));
  assert.ok(result.commands.indexOf('curl\n') < result.commands.indexOf('server/publish-release.js'));
});

function shellPath(path) { return process.platform === 'win32' ? unix(path).replace(/^([A-Za-z]):/, (_, drive) => '/' + drive.toLowerCase()) : path; }

async function installation(t, { realLock = false } = {}) {
  const directory = await fixture(t), target = join(directory, 'target with spaces'), bin = join(directory, 'bin');
  await mkdir(target); await mkdir(bin);
  await writeFile(join(target, '.env'), 'PRIVATE_VALUE=retained\n');
  if (!realLock) await writeFile(join(bin, 'flock'), '#!/usr/bin/env bash\nprintf "lock\\n" >> "$REVIEW_LOG"\n', { mode: 0o755 });
  const env = { REVIEW_INSTALLER: shellPath(join(root, 'deploy/install-update.sh')), REVIEW_TARGET: shellPath(target),
    REVIEW_LOG: shellPath(join(directory, 'install.log')), REVIEW_BIN: shellPath(bin) };
  async function bundle(version, manifestVersion = version, mode = 'app', includeReleases = mode !== 'server') {
    const payload = join(directory, 'payload-' + version), archive = join(directory, 'bundle-' + version + '.tar.gz');
    await mkdir(join(payload, 'deploy'), { recursive: true });
    if (mode !== 'app') await writeFile(join(payload, 'deployment-mode.txt'), mode + '\n');
    await writeFile(join(payload, 'release-version.txt'), String(version) + '\n');
    await writeFile(join(payload, 'source.txt'), 'source-' + version);
    if (includeReleases) {
      await mkdir(join(payload, 'releases'));
      await writeFile(join(payload, 'releases/update-manifest.json'), JSON.stringify({ versionCode: manifestVersion, versionName: '1.0.' + manifestVersion }, null, 2));
    }
    await writeFile(join(payload, 'deploy/deploy-update.sh'), '#!/usr/bin/env bash\nversion=$(cat release-version.txt)\nprintf "deploy-%s\\n" "$version" >> "$REVIEW_LOG"\nif [[ "$*" == *--server-only* ]]; then printf "server-only\\n" >> "$REVIEW_LOG"; fi\nsleep "${REVIEW_DELAY:-0}"\nprintf "finished-%s-%s\\n" "$version" "$(cat release-version.txt)" >> "$REVIEW_LOG"\n');
    const result = run('tar -czf "$REVIEW_BUNDLE" -C "$REVIEW_PAYLOAD" .', directory, { REVIEW_BUNDLE: shellPath(archive), REVIEW_PAYLOAD: shellPath(payload) });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return shellPath(archive);
  }
  const script = 'export PATH="$REVIEW_BIN:$PATH"\nbash "$REVIEW_INSTALLER" "$REVIEW_TARGET" "$REVIEW_BUNDLE"';
  return { directory, target, env, script, bundle };
}

test('installation rejects stale archives before replacing code and permits the same version to retry', { skip: !bashAvailable }, async t => {
  const setup = await installation(t);
  const newest = await setup.bundle(3), stale = await setup.bundle(2);
  const first = run(setup.script, setup.directory, { ...setup.env, REVIEW_BUNDLE: newest });
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const older = run(setup.script, setup.directory, { ...setup.env, REVIEW_BUNDLE: stale });
  assert.equal(older.status, 0, older.stdout + older.stderr);
  assert.match(older.stdout, /Skipping stale deployment/);
  assert.equal(await readFile(join(setup.target, 'source.txt'), 'utf8'), 'source-3');
  assert.equal(await readFile(join(setup.target, '.env'), 'utf8'), 'PRIVATE_VALUE=retained\n');
  assert.equal((await readFile(join(setup.target, '.member-deployment-version'), 'utf8')).trim(), '3');
  const retry = run(setup.script, setup.directory, { ...setup.env, REVIEW_BUNDLE: newest });
  assert.equal(retry.status, 0, retry.stdout + retry.stderr);
  assert.equal((await readFile(join(setup.directory, 'install.log'), 'utf8')).split('\n').filter(line => line === 'deploy-3').length, 2);
});

test('server-only installation preserves the existing mobile release and orders later combined deployments', { skip: !bashAvailable }, async t => {
  const setup = await installation(t);
  await mkdir(join(setup.target, 'releases'));
  const manifest = JSON.stringify({ versionCode: 1, versionName: '1.0.1' }, null, 2);
  await writeFile(join(setup.target, 'releases/update-manifest.json'), manifest);
  await writeFile(join(setup.target, 'releases/current.apk'), 'existing mobile APK');
  const server = await setup.bundle(3, 3, 'server');
  const result = run(setup.script, setup.directory, { ...setup.env, REVIEW_BUNDLE: server });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(await readFile(join(setup.target, 'releases/update-manifest.json'), 'utf8'), manifest);
  assert.equal(await readFile(join(setup.target, 'releases/current.apk'), 'utf8'), 'existing mobile APK');
  assert.equal((await readFile(join(setup.target, 'deployment-mode.txt'), 'utf8')).trim(), 'server');
  assert.ok((await readFile(join(setup.directory, 'install.log'), 'utf8')).includes('server-only'));
  const older = await setup.bundle(2);
  assert.equal(run(setup.script, setup.directory, { ...setup.env, REVIEW_BUNDLE: older }).status, 0);
  assert.equal(await readFile(join(setup.target, 'source.txt'), 'utf8'), 'source-3');
  const app = await setup.bundle(4);
  assert.equal(run(setup.script, setup.directory, { ...setup.env, REVIEW_BUNDLE: app }).status, 0);
  assert.equal(JSON.parse(await readFile(join(setup.target, 'releases/update-manifest.json'), 'utf8')).versionCode, 4);
  assert.equal((await readFile(join(setup.target, 'deployment-mode.txt'), 'utf8')).trim(), 'app');
  assert.equal(await readFile(join(setup.target, '.env'), 'utf8'), 'PRIVATE_VALUE=retained\n');
});

test('server-only archives reject included mobile releases and unknown modes before replacing code', { skip: !bashAvailable }, async t => {
  const setup = await installation(t);
  await writeFile(join(setup.target, 'source.txt'), 'keep existing code');
  for (const [version, mode, includeReleases] of [[3, 'server', true], [4, 'invalid', false]]) {
    const archive = await setup.bundle(version, version, mode, includeReleases);
    const result = run(setup.script, setup.directory, { ...setup.env, REVIEW_BUNDLE: archive });
    assert.notEqual(result.status, 0);
    assert.equal(await readFile(join(setup.target, 'source.txt'), 'utf8'), 'keep existing code');
    await assert.rejects(access(join(setup.target, '.member-deployment-version')));
  }
});

test('a legacy installed manifest also prevents rollback, and inconsistent archive metadata cannot replace code', { skip: !bashAvailable }, async t => {
  const setup = await installation(t);
  await mkdir(join(setup.target, 'releases'));
  await writeFile(join(setup.target, 'releases/update-manifest.json'), JSON.stringify({ versionCode: 5 }, null, 2));
  await writeFile(join(setup.target, 'source.txt'), 'existing');
  const stale = await setup.bundle(4), inconsistent = await setup.bundle(6, 7);
  assert.equal(run(setup.script, setup.directory, { ...setup.env, REVIEW_BUNDLE: stale }).status, 0);
  const bad = run(setup.script, setup.directory, { ...setup.env, REVIEW_BUNDLE: inconsistent });
  assert.notEqual(bad.status, 0);
  assert.equal(await readFile(join(setup.target, 'source.txt'), 'utf8'), 'existing');
  await assert.rejects(access(join(setup.target, '.member-deployment-version')));
});

test('concurrent installations use separate archives and serialize the entire deployment under flock', { skip: !flockAvailable }, async t => {
  const setup = await installation(t, { realLock: true });
  const older = await setup.bundle(10), newer = await setup.bundle(11);
  const start = (archive, delay) => {
    const child = spawn(bash, ['--noprofile', '--norc', '-c', setup.script], { cwd: setup.directory,
      env: { ...process.env, ...setup.env, REVIEW_BUNDLE: archive, REVIEW_DELAY: delay }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = ''; child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { output += chunk; });
    return new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', code => resolve({ code, output })); });
  };
  const first = start(older, '0.5');
  for (let attempt = 0; attempt < 100; attempt++) {
    if ((await readFile(join(setup.directory, 'install.log'), 'utf8').catch(() => '')).includes('deploy-10')) break;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  const second = start(newer, '0');
  for (const result of await Promise.all([first, second])) assert.equal(result.code, 0, result.output);
  assert.equal(await readFile(join(setup.target, 'source.txt'), 'utf8'), 'source-11');
  assert.deepEqual((await readFile(join(setup.directory, 'install.log'), 'utf8')).trim().split('\n'), ['deploy-10', 'finished-10-10', 'deploy-11', 'finished-11-11']);
});

test('SSH deployment requires a matching pinned host and uses strict checking with distinct run paths', { skip: !bashAvailable }, async t => {
  const directory = await fixture(t), bin = join(directory, 'bin'); await mkdir(bin);
  for (const command of ['ssh', 'scp']) await writeFile(join(bin, command), '#!/usr/bin/env bash\nprintf "%s %s\\n" "${0##*/}" "$*" >> "$REVIEW_LOG"\n', { mode: 0o755 });
  const lines = (await readFile(join(root, '.github/workflows/build-apk.yml'), 'utf8')).replaceAll('\r\n', '\n').split('\n');
  const step = lines.findIndex(line => line.includes('13. [方案B]'));
  const start = lines.findIndex((line, index) => index > step && line.trim() === 'run: |');
  const script = [];
  for (let index = start + 1; index < lines.length; index++) { if (lines[index] && !lines[index].startsWith('        ')) break; script.push(lines[index].slice(8)); }
  const env = { REVIEW_BIN: shellPath(bin), REVIEW_LOG: shellPath(join(directory, 'ssh.log')), RUNNER_TEMP: shellPath(directory),
    SERVER_HOST: 'member.example.com', SERVER_USER: 'ubuntu', SERVER_PORT: '2222', SERVER_DEPLOY_PATH: '~/member with spaces',
    SERVER_SSH_KEY: 'fixture key', SERVER_KNOWN_HOSTS: '', GITHUB_RUN_ID: '100', GITHUB_RUN_ATTEMPT: '1', VERSION_NAME: '1.0.1' };
  const command = 'export PATH="$REVIEW_BIN:$PATH"\n' + script.join('\n');
  const missing = run(command, directory, env);
  assert.notEqual(missing.status, 0); assert.match(missing.stdout, /Missing SERVER_KNOWN_HOSTS/);
  await assert.rejects(access(join(directory, 'ssh.log')));
  const wrongHost = run(command, directory, { ...env, SERVER_KNOWN_HOSTS: 'other.example.com ssh-ed25519 AAAA' });
  assert.notEqual(wrongHost.status, 0); await assert.rejects(access(join(directory, 'ssh.log')));
  const pinned = { ...env, SERVER_KNOWN_HOSTS: '[member.example.com]:2222 ssh-ed25519 AAAA' };
  for (const attempt of ['1', '2']) {
    const result = run(command, directory, { ...pinned, GITHUB_RUN_ATTEMPT: attempt });
    assert.equal(result.status, 0, result.stdout + result.stderr);
  }
  const calls = await readFile(join(directory, 'ssh.log'), 'utf8');
  assert.ok(!calls.includes('StrictHostKeyChecking=no')); assert.ok(!calls.includes('UserKnownHostsFile=/dev/null'));
  assert.ok(calls.split('\n').filter(Boolean).every(line => line.includes('StrictHostKeyChecking=yes')));
  assert.match(calls, /member-update-100-1\.tar\.gz/); assert.match(calls, /member-update-100-2\.tar\.gz/);
  assert.ok(!calls.includes('eval echo'));
  await mkdir(join(directory, 'deploy'));
  await writeFile(join(directory, 'deploy/ssh_known_hosts'), '124.70.184.136 ssh-ed25519 AAAA\n');
  const missingDefault = run(command, directory, { ...env, SERVER_HOST: '124.70.184.136', SERVER_PORT: '22' });
  assert.notEqual(missingDefault.status, 0);
  assert.match(missingDefault.stdout, /Missing SERVER_KNOWN_HOSTS/);
  assert.equal(await readFile(join(directory, 'ssh.log'), 'utf8'), calls);
  const defaultSecret = { ...env, SERVER_HOST: '124.70.184.136', SERVER_PORT: '22',
    SERVER_KNOWN_HOSTS: '124.70.184.136 ssh-ed25519 AAAA', GITHUB_RUN_ATTEMPT: '3' };
  const configured = run(command, directory, defaultSecret);
  assert.equal(configured.status, 0, configured.stdout + configured.stderr);
  assert.equal(await readFile(join(directory, 'member-deploy-known-hosts'), 'utf8'), defaultSecret.SERVER_KNOWN_HOSTS + '\n');
  const beforeRejected = await readFile(join(directory, 'ssh.log'), 'utf8');
  const customServer = run(command, directory, env);
  assert.notEqual(customServer.status, 0);
  assert.match(customServer.stdout, /Missing SERVER_KNOWN_HOSTS/);
  assert.equal(await readFile(join(directory, 'ssh.log'), 'utf8'), beforeRejected);
  const badOverride = run(command, directory, { ...env, SERVER_HOST: '124.70.184.136', SERVER_PORT: '22', SERVER_KNOWN_HOSTS: 'other.example.com ssh-ed25519 AAAA' });
  assert.notEqual(badOverride.status, 0);
  assert.equal(await readFile(join(directory, 'ssh.log'), 'utf8'), beforeRejected);
});

test('IPv4 deployment consistently loads the IP certificate configuration', { skip: !bashAvailable }, async t => {
  const result = await deployment(t, { domain: '124.70.184.136' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const composeCalls = result.commands.split('\n').filter(line => line.startsWith('docker compose '));
  assert.ok(composeCalls.length >= 3);
  assert.ok(composeCalls.every(line => line.includes('-f compose.yaml -f deploy/compose.ip.yaml')));
});

test('missing IP certificate configuration stops before restarting containers', { skip: !bashAvailable }, async t => {
  const result = await deployment(t, { domain: '124.70.184.136', ipConfig: false });
  assert.notEqual(result.status, 0);
  assert.ok(!result.commands.includes('docker compose '));
});

test('signed licensing keeps its secret mount through domain and IPv4 upgrades without logging key paths', { skip: !bashAvailable }, async t => {
  for (const domain of ['member.example.com', '124.70.184.136']) {
    const result = await deployment(t, { domain, licenseKey: '"/secure/license key.pem"' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const composeCalls = result.commands.split('\n').filter(line => line.startsWith('docker compose '));
    assert.ok(composeCalls.length >= 3);
    assert.ok(composeCalls.every(line => line.includes('-f deploy/compose.licensing.yaml')));
    assert.ok(!(result.stdout + result.stderr + result.commands).includes('/secure/'));
  }
  const disabled = await deployment(t, { licenseKey: '/secure/key.pem', environmentLicenseKey: '' });
  assert.equal(disabled.status, 0, disabled.stdout + disabled.stderr);
  assert.ok(!disabled.commands.includes('compose.licensing.yaml'));
  const exported = await deployment(t, { environmentLicenseKey: '/secure/key.pem' });
  assert.equal(exported.status, 0, exported.stdout + exported.stderr);
  assert.ok(exported.commands.includes('compose.licensing.yaml'));
});

test('missing licensing configuration stops before restarting a configured signing service', { skip: !bashAvailable }, async t => {
  const result = await deployment(t, { licenseKey: '/secure/key.pem', licensingConfig: false });
  assert.notEqual(result.status, 0);
  assert.ok(!result.commands.includes('docker compose '));
});

test('Caddy validation failures stop publication and collect web and API logs', { skip: !bashAvailable }, async t => {
  const result = await deployment(t, { validationFails: true });
  assert.notEqual(result.status, 0);
  assert.ok(result.commands.includes('logs --tail=50 web api'));
  assert.ok(!result.commands.includes('curl\n'));
  assert.ok(!result.commands.includes('server/publish-release.js'));
});

for (const health of ['failed', 'redirect']) {
  test(`HTTPS ${health === 'failed' ? 'failures' : 'redirects'} exhaust bounded retries without publishing an APK`, { skip: !bashAvailable }, async t => {
    const result = await deployment(t, { health });
    assert.notEqual(result.status, 0);
    assert.equal(result.commands.split('\n').filter(line => line === 'curl').length, 12);
    assert.equal(result.commands.split('\n').filter(line => line === 'sleep').length, 11);
    assert.ok(result.commands.includes('logs --tail=50 web api'));
    assert.ok(!result.commands.includes('server/publish-release.js'));
  });
}

test('temporary HTTPS failures recover before an APK is published', { skip: !bashAvailable }, async t => {
  const result = await deployment(t, { health: 'transient' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(result.commands.split('\n').filter(line => line === 'curl').length, 3);
  assert.equal(result.commands.split('\n').filter(line => line === 'sleep').length, 2);
  assert.ok(result.commands.lastIndexOf('curl\n') < result.commands.indexOf('server/publish-release.js'));
});

test('server-only deployments verify readiness and never invoke the APK publisher', { skip: !bashAvailable }, async t => {
  for (const domain of ['member.example.com', '124.70.184.136']) {
    const result = await deployment(t, { domain, serverOnly: true });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(result.commands.includes('up -d --build'));
    assert.ok(!result.commands.includes('server/publish-release.js'));
    assert.ok(result.curlArgs.includes('/api/health'));
    assert.ok(result.curlArgs.includes('/api/ready'));
    assert.equal(await readFile(join(result.directory, 'releases/member-manager-v1.0.1.apk'), 'utf8'), 'test-apk');
    assert.equal(JSON.parse(await readFile(join(result.directory, 'releases/update-manifest.json'), 'utf8')).versionName, '1.0.1');
  }
});

test('server-only deployments fail a database readiness check without publishing mobile software', { skip: !bashAvailable }, async t => {
  const result = await deployment(t, { serverOnly: true, readyFails: true });
  assert.notEqual(result.status, 0);
  assert.ok(result.commands.includes('logs --tail=50 web api'));
  assert.ok(!result.commands.includes('server/publish-release.js'));
  assert.equal(result.curlArgs.split('\n').filter(line => line.includes('/api/ready')).length, 12);
});

test('the workflow deployment archive builds its Docker frontend without an Android project or preexisting files', { skip: !bashAvailable }, async t => {
  const directory = await fixture(t);
  for (const name of ['admin', 'server', 'src', 'public', 'deploy', 'docs', 'Dockerfile', 'compose.yaml', 'package.json', 'package-lock.json', 'capacitor.config.json', 'index.html', 'vite.config.js', '.dockerignore', 'vendor']) {
    await cp(join(root, name), join(directory, name), { recursive: true });
  }
  await mkdir(join(directory, 'output_apk'));
  await writeFile(join(directory, 'output_apk/member-manager-v1.0.1.apk'), 'test-apk');
  await writeFile(join(directory, 'output_apk/update-manifest.json'), '{}');
  await writeFile(join(directory, '.env'), 'PRIVATE_TEST_VALUE=must-not-enter-the-archive\n');
  const lines = (await readFile(new URL('../.github/workflows/build-apk.yml', import.meta.url), 'utf8')).replaceAll('\r\n', '\n').split('\n');
  const step = lines.findIndex(line => line.includes('11. 打包生成服务器更新包'));
  const start = lines.findIndex((line, index) => index > step && line.trim() === 'run: |');
  assert.ok(step >= 0 && start > step);
  const script = [];
  for (let index = start + 1; index < lines.length; index++) {
    if (lines[index] && !lines[index].startsWith('        ')) break;
    script.push(lines[index].slice(8));
  }
  const packaged = run('set -e\n' + script.join('\n'), directory, { VERSION_NAME: '1.0.1', VERSION_CODE: '1' });
  assert.equal(packaged.status, 0, packaged.stdout + packaged.stderr);
  const unpacked = join(directory, 'unpacked');
  await mkdir(unpacked);
  const extracted = run('tar -xzf output_apk/server-update-v1.0.1.tar.gz -C unpacked', directory);
  assert.equal(extracted.status, 0, extracted.stdout + extracted.stderr);
  await assert.rejects(access(join(unpacked, '.env')));
  await assert.rejects(access(join(unpacked, 'android')));
  await access(join(unpacked, '.dockerignore'));
  assert.equal((await readFile(join(unpacked, 'release-version.txt'), 'utf8')).trim(), '1');
  await access(join(unpacked, 'deploy/install-update.sh'));
  await access(join(unpacked, 'docs/platform-operations.md'));
  await access(join(unpacked, 'deploy/compose.licensing.yaml'));
  await symlink(join(root, 'node_modules'), join(unpacked, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  // Execute the actual frontend build instruction shipped in the Dockerfile.
  const dockerfile = await readFile(join(unpacked, 'Dockerfile'), 'utf8');
  const buildCommand = /^RUN (npm run build(?::web)?)$/m.exec(dockerfile)?.[1];
  assert.ok(buildCommand, 'Missing Docker frontend build instruction');
  // A production build competes with the other test files for CPU in CI.
  const built = run(buildCommand, unpacked, {}, 120000);
  assert.equal(built.status, 0, (built.error?.message || '') + built.stdout + built.stderr);
  await access(join(unpacked, 'dist/member.svg'));
  await access(join(unpacked, 'dist/member-light.svg'));
  const html = await readFile(join(unpacked, 'dist/index.html'), 'utf8');
  assert.match(html, /<script[^>]+src="\/assets\//);
});

test('server-only workflow builds a deployment archive without APK or mobile update metadata', { skip: !bashAvailable }, async t => {
  const directory = await fixture(t);
  for (const name of ['admin', 'server', 'src', 'public', 'deploy', 'docs', 'Dockerfile', 'compose.yaml', 'package.json', 'package-lock.json', 'capacitor.config.json', 'index.html', 'vite.config.js', '.dockerignore', 'vendor']) {
    await cp(join(root, name), join(directory, name), { recursive: true });
  }
  await writeFile(join(directory, '.env'), 'PRIVATE_TEST_VALUE=not-for-upload\n');
  const lines = (await readFile(join(root, '.github/workflows/build-apk.yml'), 'utf8')).replaceAll('\r\n', '\n').split('\n');
  const step = lines.findIndex(line => line.includes('11. 打包生成服务器更新包'));
  const start = lines.findIndex((line, index) => index > step && line.trim() === 'run: |');
  const script = [];
  for (let index = start + 1; index < lines.length; index++) {
    if (lines[index] && !lines[index].startsWith('        ')) break;
    script.push(lines[index].slice(8));
  }
  const built = run('set -e\n' + script.join('\n'), directory, { VERSION_NAME: '1.0.95', VERSION_CODE: '95', SERVER_ONLY_APPROVED: 'true' });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const unpacked = join(directory, 'server-unpacked'); await mkdir(unpacked);
  const extracted = run('tar -xzf output_apk/server-update-v1.0.95.tar.gz -C server-unpacked', directory);
  assert.equal(extracted.status, 0, extracted.stdout + extracted.stderr);
  assert.equal((await readFile(join(unpacked, 'deployment-mode.txt'), 'utf8')).trim(), 'server');
  assert.equal((await readFile(join(unpacked, 'release-version.txt'), 'utf8')).trim(), '95');
  await access(join(unpacked, 'deploy/install-update.sh'));
  await access(join(unpacked, 'public/member.svg'));
  await access(join(unpacked, 'public/member-light.svg'));
  await assert.rejects(access(join(unpacked, 'releases')));
  await assert.rejects(access(join(unpacked, 'android')));
  await assert.rejects(access(join(unpacked, '.env')));
});

test('the API Docker stage includes every relative source dependency of its copied modules', async () => {
  const dockerfile = await readFile(new URL('../Dockerfile', import.meta.url), 'utf8');
  const sources = [...dockerfile.matchAll(/^COPY (src\/[^\r\n]+) \.\/src\/$/gm)]
    .flatMap(match => match[1].split(/\s+/));
  assert.ok(sources.length);
  const copied = new Set(sources.map(source => new URL('../' + source, import.meta.url).href));
  for (const file of await readdir(new URL('../server/', import.meta.url))) {
    if (!file.endsWith('.js')) continue;
    const module = new URL('../server/' + file, import.meta.url);
    for (const dependency of (await readFile(module, 'utf8')).matchAll(/from ['"](\.\.\/src\/[^'"]+)['"]/g)) {
      assert.ok(copied.has(new URL(dependency[1], module).href), file + ' requires an uncopied API source: ' + dependency[1]);
    }
  }
  for (const module of copied) {
    const contents = await readFile(new URL(module), 'utf8');
    for (const dependency of contents.matchAll(/from ['"](\.[^'"]+)['"]/g)) {
      assert.ok(copied.has(new URL(dependency[1], module).href), `${module} requires an uncopied runtime dependency: ${dependency[1]}`);
    }
  }
});

test('domain and IP deployments apply the same platform script and framing restrictions', async () => {
  const headers = [];
  for (const file of ['Caddyfile', 'Caddyfile.ip']) {
    const config = await readFile(new URL('../deploy/' + file, import.meta.url), 'utf8');
    const rules = config.split(/\r?\n/).map(line => line.trim()).filter(line => line.startsWith('header /admin/platform.html '));
    assert.equal(rules.length, 2);
    assert.ok(rules.some(line => line.includes("script-src 'self'") && line.includes("frame-ancestors 'none'")));
    assert.ok(rules.includes('header /admin/platform.html X-Frame-Options "DENY"'));
    headers.push(rules);
    const lines = config.split(/\r?\n/).map(line => line.trim());
    assert.ok(lines.includes('header X-Frame-Options "DENY"'), file + ' must forbid framing the main site');
    const admin = lines.filter(line => line.startsWith('header /admin/* Content-Security-Policy '));
    assert.equal(admin.length, 1, file + ' must restrict scripts and connections of the merchant console');
    assert.ok(admin[0].includes("script-src 'self'") && admin[0].includes("connect-src 'self'") && admin[0].includes("frame-ancestors 'none'"));
  }
  assert.deepEqual(headers[0], headers[1]);
});

test('API egress reaches external PostgreSQL and voice providers without publishing the database or API', async () => {
  const compose = await readFile(new URL('../compose.yaml', import.meta.url), 'utf8');
  const migration = compose.slice(compose.indexOf('  migrate:'), compose.indexOf('  api:'));
  const api = compose.slice(compose.indexOf('  api:'), compose.indexOf('  web:'));
  assert.doesNotMatch(compose, /^(?:  (?:db|postgres):|    image:.*postgres)|\/var\/lib\/postgresql/m);
  assert.match(migration, /DATABASE_URL: \$\{MIGRATION_DATABASE_URL:\?/);
  assert.match(migration, /networks: \[egress\]/);
  assert.match(api, /DATABASE_URL: \$\{DATABASE_URL:\?/);
  assert.match(api, /networks: \[private, egress\]/);
  assert.match(api, /VOICE_ALLOWED_ORIGINS:/);
  assert.match(api, /read_only: true/);
  assert.match(api, /volumes: \["packages:\/app\/releases:ro"\]/);
  assert.doesNotMatch(migration + api, /ports:/);
  assert.match(compose, /private:\s+internal: true/);
  assert.match(compose, /^  egress:\s*$/m);
});
