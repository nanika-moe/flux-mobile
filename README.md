# Flux Mobile

Native iOS and Android mobile app for Flux v2 Movies (`flux-v2.nanika.moe`), built with Expo SDK 58, Expo Router, `expo-video`, and `expo-sqlite`.

## Features
- Zero proxy: all catalog, search, movie detail, image, English VTT subtitle, and HLS `.m3u8` stream requests go directly from the phone to the upstream server (`lmscript.xyz` and its stream CDN).
- SQLite TTL caching with stale-if-error fallback for Home and Search.
- Native HLS (`.m3u8`) movie playback in `expo-video` with quality switching (`1080p`, `720p`, `480p`), English VTT subtitle rendering, double-tap `±10s` seek bursts, playback speed (`1×`–`2×`), portrait/landscape rotation, and 6-hour stream expiry recovery.
- On-device Continue Watching, watch history, saved movies, and playback preferences stored in `expo-sqlite` (no sign-in required).

## Scripts
- `bun run start` — Start Expo dev server
- `bun run typecheck` — Run TypeScript checks
- `bun run lint` — Run Expo ESLint checks
- `bun run test` — Run unit tests (`bun test src`)
