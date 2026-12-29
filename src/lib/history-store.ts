import { useSyncExternalStore } from "react";
import {
  upsertHistoryEntry,
  type ProgressSnapshot,
  type WatchHistoryEntry,
} from "./history-core";

const STORAGE_KEY = "flux_history_v1";

let cache: WatchHistoryEntry[] | null = null;
const listeners = new Set<() => void>();

function readAll(): WatchHistoryEntry[] {
  if (cache !== null) return cache;
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) {
      cache = [];
      return cache;
    }
    const parsed = JSON.parse(raw);
    cache = Array.isArray(parsed)
      ? parsed.filter((item): item is WatchHistoryEntry => Boolean(item && typeof item.movieId === "number"))
      : [];
  } catch {
    cache = [];
  }
  return cache;
}

function writeAll(next: WatchHistoryEntry[]) {
  cache = next;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Keep in-memory state if storage fails.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useHistory(): WatchHistoryEntry[] {
  return useSyncExternalStore(subscribe, readAll, readAll);
}

export function getHistoryEntry(movieId: number): WatchHistoryEntry | null {
  return readAll().find((entry) => entry.movieId === movieId) ?? null;
}

export function recordProgress(snapshot: ProgressSnapshot) {
  const current = readAll();
  const next = upsertHistoryEntry(current, snapshot);
  if (next !== current) {
    writeAll(next);
  }
}

export function removeHistoryEntry(movieId: number) {
  const current = readAll();
  const next = current.filter((entry) => entry.movieId !== movieId);
  if (next.length !== current.length) {
    writeAll(next);
  }
}

export function clearHistory() {
  writeAll([]);
}
