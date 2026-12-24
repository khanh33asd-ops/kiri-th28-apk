import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ANDROID_DIR = path.join(ROOT, 'android');
const APP_DIR = path.join(ANDROID_DIR, 'app');
const MAIN_DIR = path.join(APP_DIR, 'src', 'main');
const MANIFEST_PATH = path.join(MAIN_DIR, 'AndroidManifest.xml');
const GRADLE_PATH = path.join(APP_DIR, 'build.gradle');
const SRC_JAVA_DIR = path.join(ROOT, 'native-android', 'java', 'com', 'kiri', 'th28');
const DST_JAVA_DIR = path.join(MAIN_DIR, 'java', 'com', 'kiri', 'th28');

function fail(msg) {
  console.error('[patch-android] ERROR:', msg);
  process.exit(1);
}

function readPkgVersion() {
  const pkgPath = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const ver = String(pkg.version || '2.1.0').trim();
  const m = ver.match(/^(\d+)\.(\d+)\.(\d+)/);
  const versionCode = m
    ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3])
    : 20100;
  return { versionName: ver, versionCode };
}

function copyNativeJavaFiles() {
  if (!fs.existsSync(SRC_JAVA_DIR)) {
    fail(`Missing source Java dir: ${SRC_JAVA_DIR}`);
  }
  fs.mkdirSync(DST_JAVA_DIR, { recursive: true });
  const files = fs.readdirSync(SRC_JAVA_DIR).filter((f) => f.endsWith('.java'));
  if (!files.length) {
    fail(`No .java files found in ${SRC_JAVA_DIR}`);
  }
  for (const file of files) {
    const src = path.join(SRC_JAVA_DIR, file);
    const dst = path.join(DST_JAVA_DIR, file);
    fs.copyFileSync(src, dst);
    console.log(`[patch-android] Copied ${file}`);
  }
}

function patchMainActivity() {
  const mainActPath = path.join(DST_JAVA_DIR, 'MainActivity.java');
  if (!fs.existsSync(mainActPath)) {
    fail(`MainActivity.java not found at ${mainActPath}`);
  }
  let code = fs.readFileSync(mainActPath, 'utf8');
  if (code.includes('registerPlugin(KiriNativePlugin.class)')) {
    console.log('[patch-android] MainActivity already registers KiriNativePlugin');
    return;
  }

  if (!code.includes('import android.os.Bundle;')) {
    code = code.replace(
      /(package\s+[\w.]+;\s*)/,
      '$1\nimport android.os.Bundle;\n'
    );
  }

  if (code.includes('onCreate(Bundle savedInstanceState)')) {
    code = code.replace(
      /(super\.onCreate\(savedInstanceState\);)/,
      'registerPlugin(KiriNativePlugin.class);\n        $1'
    );
  } else {
    code = code.replace(
      /public class MainActivity extends BridgeActivity\s*\{/,
      `public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KiriNativePlugin.class);
        super.onCreate(savedInstanceState);
    }`
    );
  }

  fs.writeFileSync(mainActPath, code, 'utf8');
  console.log('[patch-android] Patched MainActivity.java');
}

function patchAndroidManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    fail(`AndroidManifest.xml not found at ${MANIFEST_PATH}`);
  }
  let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');

  const permissions = [
    '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />',
    '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />',
    '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
    '<uses-feature android:name="android.hardware.bluetooth_le" android:required="false" />'
  ];

  for (const tag of permissions) {
    const nameMatch = tag.match(/android:name="([^"]+)"/);
    if (!nameMatch) continue;
    const permName = nameMatch[1];
    if (!xml.includes(permName)) {
      xml = xml.replace('<application', `    ${tag}\n\n    <application`);
    }
  }

  const components = [
    {
      key: 'com.kiri.th28.KiriBleService',
      xml: `        <service
            android:name="com.kiri.th28.KiriBleService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="connectedDevice" />`
    },
    {
      key: 'com.kiri.th28.KiriTimerReceiver',
      xml: `        <receiver
            android:name="com.kiri.th28.KiriTimerReceiver"
            android:enabled="true"
            android:exported="false" />`
    },
    {
      key: 'com.kiri.th28.KiriBootReceiver',
      xml: `        <receiver
            android:name="com.kiri.th28.KiriBootReceiver"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>`
    }
  ];

  for (const comp of components) {
    if (!xml.includes(comp.key)) {
      xml = xml.replace('</application>', `${comp.xml}\n    </application>`);
    }
  }

  fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');
  console.log('[patch-android] Patched AndroidManifest.xml');
}

function patchBuildGradle() {
  if (!fs.existsSync(GRADLE_PATH)) {
    fail(`build.gradle not found at ${GRADLE_PATH}`);
  }
  const { versionName, versionCode } = readPkgVersion();
  let gradle = fs.readFileSync(GRADLE_PATH, 'utf8');

  if (/versionCode\s+\d+/.test(gradle)) {
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  }
  if (/versionName\s+"[^"]*"/.test(gradle)) {
    gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
  }

  fs.writeFileSync(GRADLE_PATH, gradle, 'utf8');
  console.log(`[patch-android] Patched build.gradle -> versionName=${versionName}, versionCode=${versionCode}`);
}

function findMergedManifest(dir) {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      const found = findMergedManifest(full);
      if (found) return found;
    } else if (e.name === 'AndroidManifest.xml') {
      return full;
    }
  }
  return null;
}

function verifyMergedManifest() {
  const mergedDir = path.join(APP_DIR, 'build', 'intermediates', 'merged_manifest');
  const mergedPath = findMergedManifest(mergedDir) || MANIFEST_PATH;
  if (!fs.existsSync(mergedPath)) {
    fail(`Merged manifest not found under ${mergedDir}`);
  }
  const xml = fs.readFileSync(mergedPath, 'utf8');
  const requiredTokens = [
    'android.permission.BLUETOOTH_SCAN',
    'android.permission.BLUETOOTH_CONNECT',
    'android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'KiriBleService',
    'connectedDevice',
    'KiriTimerReceiver',
    'KiriBootReceiver'
  ];

  const missing = requiredTokens.filter((tok) => !xml.includes(tok));
  if (missing.length) {
    fail(`Merged manifest (${mergedPath}) missing required entries: ${missing.join(', ')}`);
  }
  console.log(`[patch-android] Verified merged manifest OK: ${mergedPath}`);
}

if (process.argv.includes('--verify-merged')) {
  verifyMergedManifest();
} else {
  copyNativeJavaFiles();
  patchMainActivity();
  patchAndroidManifest();
  patchBuildGradle();
  console.log('[patch-android] Done.');
}
