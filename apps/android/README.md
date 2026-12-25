# Plivix Tasks for Android

A small Android app that shows the web app (`https://task.plivix.tech`) full screen, with its own icon and splash
screen. It is a [Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity): the screens
come from the web app, so a change there reaches phones without a new version of this app.

- **Build:** the workflow `plivix-android.yml` builds it when a file in this folder changes. The APK is in the
  artifacts of that run. It is signed only when the secrets `ANDROID_KEYSTORE` (base64), `ANDROID_KEYSTORE_PASSWORD`
  exist; otherwise it is unsigned and has to be signed with the team's key before a phone accepts it.
- **Key:** never commit it. Every update must be signed with the same key. Its public fingerprint is in
  `apps/web/public/.well-known/assetlinks.json`; without that match, Android shows an address bar above the app.
- **Another server:** `gradle assembleRelease -Phost=tasks.example.com`
- **New version:** raise `versionCode` and `versionName` in `app/build.gradle.kts`.
