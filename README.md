# Gym Coach

A workout logger with a rule-based weekly coach and plan drafting, built as an installable web app (PWA) for Android.

- **Log** sets fast: `incline db 15x12, 15x12, 17.5x8`, or with +/− buttons. Rest timer, last-time hints, PR badges.
- **History**: per-exercise charts (estimated 1-rep max), weekly sets per muscle.
- **Coach**: plain rules over your own log: ready to add weight, stalled, going down, skipped leg days, weekly volume.
- **Plan**: drafts your next Upper/Lower sessions with a target for each exercise and the reason for it.
- **Restrictions**: pause a body region or an exercise, or keep it light (the app gives no medical advice).

Everything is stored on the phone (IndexedDB) and works offline. There is no account and no server: the hosting only serves the app's code. Back up from Settings.

## Develop

```
npm install
npm run dev      # http://127.0.0.1:5174
npm test
npm run build
```

Pushing to `main` builds, tests and deploys to GitHub Pages.

## Android app (APK)

The same app is packaged for Android with [Capacitor](https://capacitorjs.com) (`android/`).
Pushing a tag such as `v1.0.0` runs `.github/workflows/android.yml`: tests, a signed release
APK, a smoke test on an Android emulator, then a GitHub release with `gym-coach.apk`.

Latest APK: https://github.com/sami45035/gym-coach/releases/latest/download/gym-coach.apk
