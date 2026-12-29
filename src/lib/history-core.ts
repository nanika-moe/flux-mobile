export const HISTORY_LIMIT = 40;
export const RESUME_MIN_SECONDS = 15;
export const COMPLETE_END_MARGIN_SECONDS = 180;
export const COMPLETE_RATIO = 0.95;

export interface WatchHistoryEntry {
  movieId: number;
  title: string;
  year: number | null;
  posterUrl: string;
  backdropUrl: string;
  durationMinutes: number | null;
  imdbRating: number | null;
  watchedSeconds: number;
  durationSeconds: number;
  completed: boolean;
  quality: string;
  subtitleId: string | null;
  updatedAt: number;
}

export interface ProgressSnapshot {
  movieId: number;
  title: string;
  year: number | null;
  posterUrl: string;
  backdropUrl: string;
  durationMinutes: number | null;
  imdbRating: number | null;
  watchedSeconds: number;
  durationSeconds: number;
  quality: string;
  subtitleId: string | null;
  now?: number;
}

export function computeResumeState(
  watchedSeconds: number,
  durationSeconds: number,
): { watchedSeconds: number; completed: boolean } {
  const duration = Math.max(0, Math.floor(durationSeconds));
  const watched = Math.max(0, Math.min(duration, Math.floor(watchedSeconds)));
  if (duration <= 0) {
    return { watchedSeconds: watched, completed: false };
  }
  const completed =
    duration - watched <= COMPLETE_END_MARGIN_SECONDS || watched / duration >= COMPLETE_RATIO;
  if (completed) {
    return { watchedSeconds: duration, completed: true };
  }
  return { watchedSeconds: watched, completed: false };
}

export function upsertHistoryEntry(
  entries: WatchHistoryEntry[],
  snapshot: ProgressSnapshot,
): WatchHistoryEntry[] {
  const { watchedSeconds, completed } = computeResumeState(
    snapshot.watchedSeconds,
    snapshot.durationSeconds,
  );
  const existing = entries.find((e) => e.movieId === snapshot.movieId);

  if (!existing && !completed && watchedSeconds < RESUME_MIN_SECONDS) {
    return entries;
  }

  const nextEntry: WatchHistoryEntry = {
    movieId: snapshot.movieId,
    title: snapshot.title,
    year: snapshot.year,
    posterUrl: snapshot.posterUrl,
    backdropUrl: snapshot.backdropUrl,
    durationMinutes: snapshot.durationMinutes,
    imdbRating: snapshot.imdbRating,
    watchedSeconds,
    durationSeconds: Math.max(1, Math.floor(snapshot.durationSeconds)),
    completed,
    quality: snapshot.quality,
    subtitleId: snapshot.subtitleId,
    updatedAt: snapshot.now ?? Date.now(),
  };

  const rest = entries.filter((e) => e.movieId !== snapshot.movieId);
  return [nextEntry, ...rest]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, HISTORY_LIMIT);
}
