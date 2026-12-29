This is an Expo/React Native mobile application (`flux-mobile`, Flux Cinema design). Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Architecture
- Routes live in `src/app/` only; keep screens, player, data stores, and UI primitives in `src/screens/`, `src/player/`, `src/lib/`, and `src/ui/`.
- Use `expo-sqlite/localStorage/install` for on-device watch history, saved movies, cache, and playback preferences.
- Use `StyleSheet.create` and Flux design tokens from `src/ui/theme.ts`.
- Use Zod for data coercion and validation.
- React Compiler is enabled (`reactCompiler: true`); avoid manual `useMemo`/`useCallback`.

## Commands
- `bun run typecheck`
- `bun run lint`
- `bun run test`
- `bunx @expo/agent-cli status`
- `bunx @expo/agent-cli smoke --ios`
