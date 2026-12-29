import { useSyncExternalStore } from "react";
import { z } from "zod";

const STORAGE_KEY = "flux_prefs_v1";

export const QUALITY_OPTIONS = ["1080p", "720p", "480p"] as const;
export const SUBTITLE_SIZE_OPTIONS = ["Small", "Medium", "Large"] as const;
export const RATE_OPTIONS = [1, 1.25, 1.5, 2] as const;

export type QualityPref = (typeof QUALITY_OPTIONS)[number];
export type SubtitleSizePref = (typeof SUBTITLE_SIZE_OPTIONS)[number];
export type PlaybackRatePref = (typeof RATE_OPTIONS)[number];

const prefsSchema = z.object({
  defaultQuality: z.enum(QUALITY_OPTIONS).catch("1080p"),
  subtitlesEnabled: z.boolean().catch(true),
  subtitleSize: z.enum(SUBTITLE_SIZE_OPTIONS).catch("Medium"),
  autoResume: z.boolean().catch(true),
  playbackRate: z.union([z.literal(1), z.literal(1.25), z.literal(1.5), z.literal(2)]).catch(1),
  recentSearches: z.array(z.string()).max(8).catch([]),
  discordDismissed: z.boolean().catch(false),
});

export type FluxPrefs = z.infer<typeof prefsSchema>;

const DEFAULT_PREFS: FluxPrefs = prefsSchema.parse({});

let cache: FluxPrefs | null = null;
const listeners = new Set<() => void>();

function readPrefs(): FluxPrefs {
  if (cache !== null) return cache;
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) {
      cache = DEFAULT_PREFS;
      return cache;
    }
    cache = prefsSchema.parse(JSON.parse(raw));
  } catch {
    cache = DEFAULT_PREFS;
  }
  return cache;
}

function writePrefs(next: FluxPrefs) {
  cache = next;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failure.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePrefs(): FluxPrefs {
  return useSyncExternalStore(subscribe, readPrefs, readPrefs);
}

export function getPrefs(): FluxPrefs {
  return readPrefs();
}

export function updatePrefs(patch: Partial<FluxPrefs>) {
  writePrefs({ ...readPrefs(), ...patch });
}

export function addRecentSearch(term: string) {
  const clean = term.trim();
  if (!clean) return;
  const current = readPrefs().recentSearches;
  const next = [clean, ...current.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
  updatePrefs({ recentSearches: next });
}

export function removeRecentSearch(term: string) {
  const current = readPrefs().recentSearches;
  updatePrefs({ recentSearches: current.filter((item) => item !== term) });
}
