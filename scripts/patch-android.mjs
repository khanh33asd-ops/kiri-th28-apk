import fs from 'node:fs';
import path from 'node:path';

const PKG_PATH = 'com/khanh33asd/kirith28ble';
const ROOT = process.cwd();
const SRC_NATIVE = path.join(ROOT, 'native');
const DST_JAVA = path.join(ROOT, 'android', 'app', 'src', 'main', 'java', ...PKG_PATH.split('/'));
const MANIFEST_PATH = path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(SRC_NATIVE)) {
  throw new Error('Missing native/ directory');
}
fs.mkdirSync(DST_JAVA, { recursive: true });

// Xóa các file cũ/sai tên có thể gây xung đột build
for (const stale of ['KiriAlarmReceiver.java', 'KirinativePlugin.java']) {
  const p = path.join(DST_JAVA, stale);
  if (fs.existsSync(p)) {
    fs.unlinkSync(p);
    console.log('Removed stale file:', stale);
  }
}

// Copy toàn bộ file .java từ native/
const javaFiles = fs.readdirSync(SRC_NATIVE).filter(f => f.endsWith('.java'));
for (const file of javaFiles) {
  fs.copyFileSync(path.join(SRC_NATIVE, file), path.join(DST_JAVA, file));
  console.log('Copied:', file);
}

// Patch AndroidManifest.xml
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
  '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />'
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
    `    <service android:name=".KiriBleService" android:exported="false" android:foregroundServiceType="connectedDevice" />\n    </application>`
  );
}

if (!manifest.includes('android:name=".TimerAlarmReceiver"')) {
  manifest = manifest.replace(
    '</application>',
    `    <receiver android:name=".TimerAlarmReceiver" android:exported="false" />\n    </application>`
  );
}

fs.writeFileSync(MANIFEST_PATH, manifest, 'utf8');
console.log('Patched AndroidManifest.xml successfully.');
