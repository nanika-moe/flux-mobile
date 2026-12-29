import { useSyncExternalStore } from "react";
import type { MovieCard } from "./lmscript";

const STORAGE_KEY = "flux_saved_v1";

export interface SavedMovie {
  id: number;
  title: string;
  year: number | null;
  posterUrl: string;
  backdropUrl: string;
  durationMinutes: number | null;
  imdbRating: number | null;
  genres: string[];
  savedAt: number;
}

let cache: SavedMovie[] | null = null;
const listeners = new Set<() => void>();

function readAll(): SavedMovie[] {
  if (cache !== null) return cache;
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) {
      cache = [];
      return cache;
    }
    const parsed = JSON.parse(raw);
    cache = Array.isArray(parsed)
      ? parsed.filter((item): item is SavedMovie => Boolean(item && typeof item.id === "number"))
      : [];
  } catch {
    cache = [];
  }
  return cache;
}

function writeAll(next: SavedMovie[]) {
  cache = next;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSavedMovies(): SavedMovie[] {
  return useSyncExternalStore(subscribe, readAll, readAll);
}

export function isMovieSaved(movieId: number): boolean {
  return readAll().some((m) => m.id === movieId);
}

export function toggleSavedMovie(movie: Pick<MovieCard, "id" | "title" | "year" | "posterUrl" | "backdropUrl" | "durationMinutes" | "imdbRating" | "genres">): boolean {
  const current = readAll();
  const exists = current.some((m) => m.id === movie.id);
  if (exists) {
    writeAll(current.filter((m) => m.id !== movie.id));
    return false;
  }
  const entry: SavedMovie = {
    id: movie.id,
    title: movie.title,
    year: movie.year,
    posterUrl: movie.posterUrl,
    backdropUrl: movie.backdropUrl,
    durationMinutes: movie.durationMinutes,
    imdbRating: movie.imdbRating,
    genres: movie.genres,
    savedAt: Date.now(),
  };
  writeAll([entry, ...current]);
  return true;
}
