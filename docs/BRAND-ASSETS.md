# Meetopia approved branding

Use the approved violet video-camera artwork for the app icon, and its cropped symbol beside the existing editorial wordmark. The iOS icon is an opaque 1024 x 1024 RGB PNG; the Android adaptive foreground has a transparent safe-zone inset. The web favicon, PWA icons, Apple touch icon and social preview are derived from the approved artwork. The symbol is also bundled for authentication and the app's loading state.

## Native launch screen follow-up

The splash asset is present at apps/mobile/assets/splash.png. SDK 58 uses the expo-splash-screen config plugin. From apps/mobile run `npx expo install expo-splash-screen` to install the matching version and update the lockfile. Add the following entry to app.config.ts plugins:

```ts
['expo-splash-screen', { image: './assets/splash.png', imageWidth: 180, backgroundColor: '#170B2D', resizeMode: 'contain' }],
```

Verify with Expo config/prebuild and a local release build before EAS. The dependency was not installed in this branding change because registry access was unavailable. Do not use legacy splash keys or alter production identifiers. No production deployment or EAS build is authorized by this change.
