import fs from 'node:fs';

if (!process.env.KEYSTORE_PASSWORD) {
  throw new Error('Set KEYSTORE_PASSWORD in the environment before configuring Android release signing');
}

const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let manifest = fs.readFileSync(manifestPath, 'utf8');

for (const permission of [
  'ACCESS_COARSE_LOCATION',
  'ACCESS_FINE_LOCATION',
  'ACCESS_BACKGROUND_LOCATION',
  'FOREGROUND_SERVICE',
  'FOREGROUND_SERVICE_LOCATION',
  'POST_NOTIFICATIONS',
  'WAKE_LOCK',
]) {
  const permissionName = `android.permission.${permission}`;
  if (!manifest.includes(`${permissionName}"`)) {
    manifest = manifest.replace(
      '</manifest>',
      `    <uses-permission android:name="${permissionName}" />\n</manifest>`,
    );
  }
}
fs.writeFileSync(manifestPath, manifest);

const gradlePath = 'android/app/build.gradle';
let gradle = fs.readFileSync(gradlePath, 'utf8');
const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
const parts = version.split('.').map(Number);
if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part) || part < 0)) {
  throw new Error(`Expected a three-part numeric app version, received "${version}"`);
}

const codeMatch = gradle.match(/versionCode\s+(\d+)/);
const nameMatch = gradle.match(/versionName\s+"([^"]*)"/);
if (!codeMatch || !nameMatch) {
  throw new Error(`Could not find Android version fields in ${gradlePath}`);
}
const currentCode = Number(codeMatch[1]);
const versionCode = nameMatch[1] === version
  ? currentCode
  : Math.max(parts[0] * 10000 + parts[1] * 100 + parts[2], currentCode + 1);
gradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
  .replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);

if (!gradle.includes('signingConfigs.release')) {
  const buildTypesPattern = /buildTypes\s*\{/;
  if (!buildTypesPattern.test(gradle)) {
    throw new Error(`Could not find buildTypes in ${gradlePath}`);
  }
  gradle = gradle.replace(
    buildTypesPattern,
    `signingConfigs {
        release {
            storeFile file('../../delitrack.jks')
            storePassword System.getenv('KEYSTORE_PASSWORD')
            keyAlias 'delitrack'
            keyPassword System.getenv('KEYSTORE_PASSWORD')
        }
    }

    buildTypes {`,
  );
  const releasePattern = /(buildTypes\s*\{\s*release\s*\{)/;
  if (!releasePattern.test(gradle)) {
    throw new Error(`Could not find the release build type in ${gradlePath}`);
  }
  gradle = gradle.replace(releasePattern, '$1\n            signingConfig signingConfigs.release');
}

fs.writeFileSync(gradlePath, gradle);
console.log(`Android release configured for ${version} (versionCode ${versionCode})`);
