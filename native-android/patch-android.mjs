#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const PKG_PATH = 'com/khanh33asd/kirith28ble';
const JAVA_FILES = [
  'KiriBleService.java',
  'KiriNativePlugin.java',
  'TimerAlarmReceiver.java',
  'MainActivity.java'
];

function readAppVersion() {
  for (const f of ['www/core.js', 'package.json']) {
    if (!fs.existsSync(f)) continue;
    const raw = fs.readFileSync(f, 'utf8');
    if (f.endsWith('.json')) {
      try {
        const v = JSON.parse(raw).version;
        if (v) return String(v).trim();
      } catch (_) {}
    } else {
      const m = raw.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
      if (m && m[1].trim()) return m[1].trim();
    }
  }
  return '2.0.0';
}

function patchGradle(appVersion, runNumber) {
  const gradlePath = 'android/app/build.gradle';
  if (!fs.existsSync(gradlePath)) {
    throw new Error(`Khong tim thay ${gradlePath}`);
  }
  let g = fs.readFileSync(gradlePath, 'utf8');
  g = g.replace(/versionCode\s+\d+/, `versionCode ${runNumber}`);
  g = g.replace(/versionName\s+"[^"]*"/, `versionName "${appVersion}"`);
  fs.writeFileSync(gradlePath, g, 'utf8');
  console.log(`[patch-android] build.gradle -> versionCode=${runNumber}, versionName="${appVersion}"`);
}

function copyJavaSources() {
  const destDir = path.join('android/app/src/main/java', PKG_PATH);
  fs.mkdirSync(destDir, { recursive: true });

  // Xoa file Java cu cua v1 neu con sot
  for (const oldFile of ['KiriKeepAliveService.java', 'NativeLedShowRunner.java', 'NativeBleOffRunner.java']) {
    const oldPath = path.join(destDir, oldFile);
    if (fs.existsSync(oldPath)) {
      fs.unlinkSync(oldPath);
      console.log(`[patch-android] Da xoa file cu: ${oldFile}`);
    }
  }

  for (const file of JAVA_FILES) {
    const src = path.join('native-android', file);
    if (!fs.existsSync(src)) {
      throw new Error(`Thieu file Java nguon: ${src}`);
    }
    fs.copyFileSync(src, path.join(destDir, file));
    console.log(`[patch-android] Copied ${src} -> ${destDir}/${file}`);
  }
}

function patchManifest() {
  const manifestPath = 'android/app/src/main/AndroidManifest.xml';
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Khong tim thay ${manifestPath}`);
  }
  let xml = fs.readFileSync(manifestPath, 'utf8');

  if (!xml.includes('xmlns:tools=')) {
    xml = xml.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
  }

  const permissions = [
    ['android.permission.BLUETOOTH"', '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />'],
    ['android.permission.BLUETOOTH_ADMIN"', '<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />'],
    ['android.permission.BLUETOOTH_SCAN"', '<uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" tools:targetApi="31" />'],
    ['android.permission.BLUETOOTH_CONNECT"', '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />'],
    ['android.permission.POST_NOTIFICATIONS"', '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />'],
    ['android.permission.FOREGROUND_SERVICE"', '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />'],
    ['android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE"', '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE" />'],
    ['android.permission.WAKE_LOCK"', '<uses-permission android:name="android.permission.WAKE_LOCK" />'],
    ['android.permission.SCHEDULE_EXACT_ALARM"', '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />'],
    ['android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"', '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />']
  ];

  // Loai bo quyen vi tri neu co plugin cu de lai de giu nguyen neverForLocation
  xml = xml.replace(/\s*<uses-permission[^>]*ACCESS_(?:FINE|COARSE)_LOCATION[^>]*\/>/g, '');

  const missingPerms = permissions
    .filter(([key]) => !xml.includes(key))
    .map(([, tag]) => `    ${tag}`);

  if (missingPerms.length) {
    xml = xml.replace('<application', `${missingPerms.join('\n')}\n\n    <application`);
  }

  if (!xml.includes('android.hardware.bluetooth_le')) {
    xml = xml.replace(
      '<application',
      '    <uses-feature android:name="android.hardware.bluetooth_le" android:required="false" />\n    <application'
    );
  }

  // Go khai bao service cu neu co
  xml = xml.replace(/\s*<service[^>]*KiriKeepAliveService[\s\S]*?(?:\/>|<\/service>)/g, '');

  const appEntries = [];
  if (!xml.includes('.KiriBleService')) {
    appEntries.push(
      '        <service\n' +
      '            android:name=".KiriBleService"\n' +
      '            android:enabled="true"\n' +
      '            android:exported="false"\n' +
      '            android:foregroundServiceType="connectedDevice" />'
    );
  }
  if (!xml.includes('.TimerAlarmReceiver')) {
    appEntries.push(
      '        <receiver\n' +
      '            android:name=".TimerAlarmReceiver"\n' +
      '            android:enabled="true"\n' +
      '            android:exported="false" />'
    );
  }
  if (appEntries.length) {
    xml = xml.replace('</application>', `${appEntries.join('\n')}\n    </application>`);
  }

  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('[patch-android] Da cap nhat AndroidManifest.xml');
}

function findMergedManifest(variant) {
  const capVar = variant.charAt(0).toUpperCase() + variant.slice(1);
  const candidates = [
    `android/app/build/intermediates/merged_manifests/${variant}/process${capVar}MainManifest/AndroidManifest.xml`,
    `android/app/build/intermediates/merged_manifests/${variant}/AndroidManifest.xml`,
    `android/app/build/intermediates/merged_manifest/${variant}/process${capVar}MainManifest/AndroidManifest.xml`,
    `android/app/build/intermediates/merged_manifest/${variant}/AndroidManifest.xml`
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`Khong tim thay Merged Manifest cho variant=${variant}`);
}

function verifyMergedManifest(variant) {
  const mergedPath = findMergedManifest(variant);
  const xml = fs.readFileSync(mergedPath, 'utf8');
  console.log(`[verify-merged] Dang kiem tra: ${mergedPath}`);

  const required = [
    'android.permission.BLUETOOTH_SCAN',
    'neverForLocation',
    'android.permission.BLUETOOTH_CONNECT',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE',
    'KiriBleService',
    'TimerAlarmReceiver'
  ];

  const missing = required.filter(item => !xml.includes(item));
  if (missing.length) {
    throw new Error(`Merged Manifest thieu muc bat buoc: ${missing.join(', ')}`);
  }

  const hasFine = xml.includes('android.permission.ACCESS_FINE_LOCATION');
  const hasCoarse = xml.includes('android.permission.ACCESS_COARSE_LOCATION');
  if (hasFine || hasCoarse) {
    throw new Error('Phat hien ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION trong Merged Manifest (xung dot neverForLocation)');
  }

  console.log('[verify-merged] Merged Manifest dat 100% quyen BLE & Service!');
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--apply')) {
    const runIdx = args.indexOf('--run-number');
    const runNumber = runIdx !== -1 ? Number(args[runIdx + 1]) || 1 : (Number(process.env.RUN_NUM) || 1);
    const ver = readAppVersion();
    patchGradle(ver, runNumber);
    copyJavaSources();
    patchManifest();
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, `version=${ver}\n`);
    }
    return;
  }

  if (args.includes('--verify-merged')) {
    const idx = args.indexOf('--verify-merged');
    const variant = args[idx + 1] || 'release';
    verifyMergedManifest(variant);
    return;
  }

  console.error('Dung: node native-android/patch-android.mjs --apply --run-number N | --verify-merged release|debug');
  process.exit(1);
}

main();
