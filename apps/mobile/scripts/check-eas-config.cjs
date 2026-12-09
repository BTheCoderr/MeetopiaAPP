'use strict'

// Static EAS configuration gate; never invokes a build or submission.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const mobileRoot = path.resolve(__dirname, '..')
const repoRoot = path.resolve(mobileRoot, '..', '..')
const ignore = fs.readFileSync(path.join(repoRoot, '.easignore'), 'utf8')
const rules = new Set(ignore.split(/\r?\n/).map(value => value.trim()))
for (const nativeDir of ['/apps/mobile/ios/', '/apps/mobile/android/']) {
  assert(rules.has(nativeDir), `EAS must exclude stale native directory: ${nativeDir}`)
}
assert(rules.has('/apps/mobile/.env'), 'Do not upload mobile local environment variables')
for (const secret of ['/apps/mobile/credentials.json', '/apps/mobile/credentials/']) {
  assert(rules.has(secret), `EAS must not upload local signing credentials: ${secret}`)
}

const mobileIgnore = fs.readFileSync(path.join(mobileRoot, '.easignore'), 'utf8')
const mobileRules = new Set(mobileIgnore.split(/\r?\n/).map(value => value.trim()))
for (const nativeDir of ['ios/', 'android/']) {
  assert(mobileRules.has(nativeDir), `apps/mobile/.easignore must exclude ${nativeDir} when that directory is the EAS project root`)
}
assert(mobileRules.has('.env'), 'Do not upload mobile local environment variables from apps/mobile')
for (const secret of ['credentials.json', 'credentials/']) {
  assert(mobileRules.has(secret), `apps/mobile/.easignore must not upload local signing credentials: ${secret}`)
}
const gitIgnore = new Set(fs.readFileSync(path.join(mobileRoot, '.gitignore'), 'utf8').split(/\r?\n/).map(value => value.trim()))
for (const secret of ['credentials.json', 'credentials/']) {
  assert(gitIgnore.has(secret), `apps/mobile/.gitignore must ignore local signing credentials: ${secret}`)
}

const eas = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'eas.json'), 'utf8'))
assert.equal(eas.cli.appVersionSource, 'local')
assert.equal(eas.build.production.ios.image, 'sdk-58')
assert.equal(eas.build.production.node, '22.23.3')
assert.equal(eas.build.preview.node, '22.23.3')
assert.equal(eas.build.development.node, '22.23.3')
assert.notEqual(eas.build.production.autoSubmit, true)
assert.equal(eas.submit.production.ios.ascAppId, '6747625372')

const expoCli = path.join(mobileRoot, 'node_modules', 'expo', 'bin', 'cli')
const publicConfig = JSON.parse(execFileSync(process.execPath, [expoCli, 'config', '--type', 'public', '--json'], {
  cwd: mobileRoot,
  encoding: 'utf8',
}))
assert.equal(publicConfig.slug, 'meetopia-app')
assert.equal(publicConfig.ios.bundleIdentifier, 'com.meetopia.app')
assert(Number(publicConfig.ios.buildNumber) >= 18, 'iOS build number must exceed rejected build 17')
assert.equal(publicConfig.extra.eas.projectId, '37e69074-d079-4c60-a3c4-5d468645bcf1')
assert.equal(publicConfig.ios.infoPlist.ITSAppUsesNonExemptEncryption, false)
const declaredApiTypes = new Set(
  (publicConfig.ios.privacyManifests?.NSPrivacyAccessedAPITypes ?? []).map(entry => entry.NSPrivacyAccessedAPIType),
)
for (const category of ['UserDefaults', 'FileTimestamp', 'SystemBootTime', 'DiskSpace']) {
  assert(
    declaredApiTypes.has(`NSPrivacyAccessedAPICategory${category}`),
    `iOS privacy manifest must declare the ${category} required-reason API`,
  )
}
const appSource = fs.readFileSync(path.join(mobileRoot, 'app.config.ts'), 'utf8')
assert(appSource.includes("'@config-plugins/react-native-webrtc'"), 'EAS CNG must configure native WebRTC')
assert(appSource.includes("'expo-splash-screen'"), 'Native launch screen must use the Expo splash plugin')
assert(fs.existsSync(path.join(mobileRoot, 'assets', 'splash.png')), 'Branded splash asset missing')
assert(require(path.join(mobileRoot, 'package.json')).dependencies['expo-splash-screen'], 'Splash plugin must be locked')
console.log('Expo/EAS configuration verified; no build or upload initiated.')
