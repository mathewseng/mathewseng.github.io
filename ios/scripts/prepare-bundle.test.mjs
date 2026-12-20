import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { prepareBundle } from './prepare-bundle.mjs';

test('native snapshot disables website caches before module boot without editing website sources', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ios-bundle-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'backgammon'), { recursive: true });
  await writeFile(join(root, 'backgammon/index.html'), '<!doctype html><html><head><script type="module" src="app.js"></script></head></html>');
  await writeFile(join(root, 'backgammon/app.js'), '/* original */');
  const info = await prepareBundle(root, 'test-revision');
  assert.equal(info.pages, 2);
  assert.equal(info.revision, 'test-revision');
  const html = await readFile(join(root, 'backgammon/index.html'), 'utf8');
  assert.ok(html.indexOf('native-adapter.js') < html.indexOf('type="module"'));
  assert.equal(await readFile(join(root, 'backgammon/app.js'), 'utf8'), '/* original */');
  const navigator = Object.create({ serviceWorker: {} });
  vm.runInNewContext(await readFile(join(root, 'native-adapter.js'), 'utf8'), { navigator, window: {} });
  assert.equal('serviceWorker' in navigator, false);
});

test('Daylist bundles its offline task screen and Live Activity extension', async t => {
  if (process.platform !== 'darwin') return t.skip('requires the iPhone Simulator SDK');
  const { spawnSync, execFileSync } = await import('node:child_process');
  if (spawnSync('xcrun', ['--sdk', 'iphonesimulator', '--show-sdk-path']).status !== 0) {
    return t.skip('requires Xcode with the iPhone Simulator SDK');
  }
  const { fileURLToPath } = await import('node:url');
  const cwd = fileURLToPath(new URL('../daylist/', import.meta.url));
  const build = await mkdtemp(join(tmpdir(), 'daylist-build-'));
  t.after(() => rm(build, { recursive: true, force: true }));
  execFileSync('xcodebuild', [
    '-quiet', '-project', 'Daylist.xcodeproj', '-scheme', 'Daylist',
    '-destination', 'generic/platform=iOS Simulator', '-derivedDataPath', build,
    'CODE_SIGNING_ALLOWED=NO', 'build-for-testing',
  ], { cwd, stdio: 'inherit' });
  const app = join(build, 'Build/Products/Debug-iphonesimulator/Daylist.app');
  for (const name of ['index.html', 'app.js', 'styles.css', 'hop.svg']) {
    assert.deepEqual(await readFile(join(app, 'Web', name)), await readFile(join(cwd, 'Web', name)));
  }
  const plist = (path, key) => execFileSync('plutil', ['-extract', key, 'raw', '-o', '-', path], { encoding: 'utf8' }).trim();
  assert.equal(plist(join(app, 'Info.plist'), 'NSSupportsLiveActivities'), 'true');
  const widget = join(app, 'PlugIns/DaylistLive.appex/Info.plist');
  assert.equal(plist(widget, 'NSExtension.NSExtensionPointIdentifier'), 'com.apple.widgetkit-extension');
});
