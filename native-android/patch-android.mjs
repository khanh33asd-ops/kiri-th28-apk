import fs from 'node:fs';
import path from 'node:path';

const PKG_PATH = 'com/khanh33asd/kirith28ble';
const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'native-android');
const DST_JAVA = path.join(ROOT, 'android', 'app', 'src', 'main', 'java', ...PKG_PATH.split('/'));
const MANIFEST_PATH = path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const APP_GRADLE_PATH = path.join(ROOT, 'android', 'app', 'build.gradle');

const REQUIRED_JAVA = [
  'MainActivity.java',
  'TimerAlarmReceiver.java',
  'KiriNativePlugin.java',
  'KiriBleService.java',
  'KiriQuickTileService.java'
];

function walkJavaFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) walkJavaFiles(full, out);
    else if (entry.name.toLowerCase().endsWith('.java')) out.push(full);
  }
  return out;
}

function readAppVersion() {
  const corePath = path.join(ROOT, 'www', 'core.js');
  if (fs.existsSync(corePath)) {
    const coreText = fs.readFileSync(corePath, 'utf8');
    const m = coreText.match(/\bAPP_VERSION\s*=\s*['"]([^'"]+)['"]/);
    if (m && m[1]) return m[1].trim();
  }
  const pkgPath = path.join(ROOT, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (pkg.version) return String(pkg.version).trim();
  }
  return '2.1.0';
}

function patchBuildGradle(versionName, runNumber) {
  if (!fs.existsSync(APP_GRADLE_PATH)) return;
  let gradle = fs.readFileSync(APP_GRADLE_PATH, 'utf8');
  const code = Math.max(1, Number.parseInt(String(runNumber || '1'), 10) || 1);
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${code}`);
  gradle = gradle.replace(/versionName\s+["'][^"']+["']/, `versionName "${versionName}"`);
  fs.writeFileSync(APP_GRADLE_PATH, gradle, 'utf8');
  console.log(`Updated build.gradle: versionCode=${code}, versionName=${versionName}`);
}

function applyNativePatch(runNumber) {
  if (!fs.existsSync(SRC_DIR)) {
    throw new Error('Missing native-android/ directory');
  }
  fs.mkdirSync(DST_JAVA, { recursive: true });

  for (const stale of ['KiriAlarmReceiver.java', 'KirinativePlugin.java', 'Kiribleservice.java']) {
    const p = path.join(DST_JAVA, stale);
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
      console.log('Removed stale file:', stale);
    }
  }

  const copied = new Set();
  for (const filePath of walkJavaFiles(SRC_DIR)) {
    const base = path.basename(filePath);
    if (base.toLowerCase() === 'kirialarmreceiver.java') {
      console.log('Skipped legacy file:', base);
      continue;
    }
    let code = fs.readFileSync(filePath, 'utf8');
    code = code.replace(/^\uFEFF?\s*Package\s+/, 'package ');

    const clsMatch = code.match(/public\s+class\s+([A-Za-z0-9_]+)/);
    const outName = clsMatch ? `${clsMatch[1]}.java` : base;

    fs.writeFileSync(path.join(DST_JAVA, outName), code, 'utf8');
    copied.add(outName);
    console.log(`Copied: ${path.relative(ROOT, filePath)} -> ${outName}`);
  }

  const missing = REQUIRED_JAVA.filter(name => !copied.has(name));
  if (missing.length) {
    throw new Error(`Thieu file Java trong native-android/: ${missing.join(', ')}`);
  }

  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error('Missing AndroidManifest.xml at ' + MANIFEST_PATH);
  }
  let manifest = fs.readFileSync(MANIFEST_PATH, 'utf8');

  const permissions = [
    '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
    '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />',
    '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />',
    '<uses-permission android:name="android.permission.VIBRATE" />'
  ];

  const permToAdd = permissions.filter(line => {
    const m = line.match(/android:name="([^"]+)"/);
    return m && !manifest.includes(`android:name="${m[1]}"`);
  });

  if (permToAdd.length) {
    manifest = manifest.replace('<application', `${permToAdd.join('\n    ')}\n\n    <application`);
  }

  if (!manifest.includes('android:name=".KiriBleService"')) {
    manifest = manifest.replace(
      '</application>',
      '    <service android:name=".KiriBleService" android:exported="false" android:foregroundServiceType="connectedDevice" />\n    </application>'
    );
  }

  if (!manifest.includes('android:name=".TimerAlarmReceiver"')) {
    manifest = manifest.replace(
      '</application>',
      '    <receiver android:name=".TimerAlarmReceiver" android:exported="false" />\n    </application>'
    );
  }

  if (!manifest.includes('android:name=".KiriQuickTileService"')) {
    manifest = manifest.replace(
      '</application>',
      '    <service android:name=".KiriQuickTileService" android:label="Kiri TH28" android:icon="@android:drawable/stat_sys_data_bluetooth" android:permission="android.permission.BIND_QUICK_SETTINGS_TILE" android:exported="true">\n      <intent-filter>\n        <action android:name="android.service.quicksettings.action.QS_TILE" />\n      </intent-filter>\n    </service>\n    </application>'
    );
  }

  fs.writeFileSync(MANIFEST_PATH, manifest, 'utf8');
  console.log('Patched AndroidManifest.xml successfully.');

  const appVer = readAppVersion();
  patchBuildGradle(appVer, runNumber);

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `version=${appVer}\n`, 'utf8');
  }
  console.log('APP_VERSION =', appVer);
}

function findMergedManifest(baseDir, variant) {
  const results = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name === 'AndroidManifest.xml') {
        const norm = full.replace(/\\/g, '/').toLowerCase();
        if (norm.includes('merged_manifest') && norm.includes(`/${variant.toLowerCase()}/`)) {
          results.push(full);
        }
      }
    }
  }
  walk(baseDir);
  return results[0] || null;
}

function verifyMergedManifest(variant) {
  const intermediates = path.join(ROOT, 'android', 'app', 'build', 'intermediates');
  const mergedPath = findMergedManifest(intermediates, variant || 'debug');
  if (!mergedPath) {
    throw new Error(`Khong tim thay merged AndroidManifest.xml cho variant: ${variant}`);
  }
  const xml = fs.readFileSync(mergedPath, 'utf8');
  const requiredTokens = [
    'KiriBleService',
    'TimerAlarmReceiver',
    'KiriQuickTileService',
    'android.permission.BLUETOOTH_SCAN',
    'android.permission.BLUETOOTH_CONNECT',
    'android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    'android.permission.WAKE_LOCK',
    'android.permission.VIBRATE',
    'foregroundServiceType="connectedDevice"'
  ];
  const missing = requiredTokens.filter(tok => !xml.includes(tok));
  if (missing.length) {
    throw new Error(`Merged manifest (${mergedPath}) thieu khai bao: ${missing.join(', ')}`);
  }
  console.log('Verified merged manifest OK:', mergedPath);
}

const args = process.argv.slice(2);
const verifyIdx = args.indexOf('--verify-merged');
if (verifyIdx !== -1) {
  verifyMergedManifest(args[verifyIdx + 1] || 'debug');
} else {
  const runIdx = args.indexOf('--run-number');
  const runNum = runIdx !== -1 ? args[runIdx + 1] : process.env.RUN_NUM || '1';
  applyNativePatch(runNum);
}
// Kiri TH28 Pro Max
