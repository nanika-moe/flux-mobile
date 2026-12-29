import { describe, expect, test } from "bun:test";
import {
  computeResumeState,
  HISTORY_LIMIT,
  upsertHistoryEntry,
  type ProgressSnapshot,
  type WatchHistoryEntry,
} from "../history-core";

function makeSnapshot(overrides: Partial<ProgressSnapshot> = {}): ProgressSnapshot {
  return {
    movieId: 1,
    title: "Movie 1",
    year: 2024,
    posterUrl: "https://example.com/p.jpg",
    backdropUrl: "https://example.com/b.jpg",
    durationMinutes: 100,
    imdbRating: 7.5,
    watchedSeconds: 120,
    durationSeconds: 6000,
    quality: "1080p",
    subtitleId: null,
    now: 1000,
    ...overrides,
  };
}

describe("computeResumeState", () => {
  test("tracks in-progress position and clamps bounds", () => {
    expect(computeResumeState(120.9, 6000)).toEqual({ watchedSeconds: 120, completed: false });
    expect(computeResumeState(-10, 6000)).toEqual({ watchedSeconds: 0, completed: false });
    expect(computeResumeState(50, 0)).toEqual({ watchedSeconds: 0, completed: false });
  });

  test("marks completed when <= 180s remain", () => {
    expect(computeResumeState(1819, 2000)).toEqual({ watchedSeconds: 1819, completed: false });
    expect(computeResumeState(1820, 2000)).toEqual({ watchedSeconds: 2000, completed: true });
    expect(computeResumeState(2500, 2000)).toEqual({ watchedSeconds: 2000, completed: true });
  });

  test("marks completed when >= 95% watched even if > 180s remain", () => {
    expect(computeResumeState(3799, 4000)).toEqual({ watchedSeconds: 3799, completed: false });
    expect(computeResumeState(3800, 4000)).toEqual({ watchedSeconds: 4000, completed: true });
  });
});

describe("upsertHistoryEntry", () => {
  test("ignores new entries below 15s unless completed", () => {
    const initial: WatchHistoryEntry[] = [];
    expect(upsertHistoryEntry(initial, makeSnapshot({ watchedSeconds: 14 }))).toBe(initial);

    const added = upsertHistoryEntry(initial, makeSnapshot({ watchedSeconds: 15, now: 2000 }));
    expect(added).toHaveLength(1);
    expect(added[0].watchedSeconds).toBe(15);

    const shortDone = upsertHistoryEntry(
      initial,
      makeSnapshot({ movieId: 2, watchedSeconds: 10, durationSeconds: 10, now: 3000 }),
    );
    expect(shortDone).toHaveLength(1);
    expect(shortDone[0].completed).toBe(true);
  });

  test("updates existing entries and sorts newest first", () => {
    let entries: WatchHistoryEntry[] = [];
    entries = upsertHistoryEntry(entries, makeSnapshot({ movieId: 1, watchedSeconds: 60, now: 1000 }));
    entries = upsertHistoryEntry(entries, makeSnapshot({ movieId: 2, watchedSeconds: 90, now: 2000 }));
    entries = upsertHistoryEntry(entries, makeSnapshot({ movieId: 1, watchedSeconds: 5, quality: "720p", now: 3000 }));

    expect(entries).toHaveLength(2);
    expect(entries.map((e) => e.movieId)).toEqual([1, 2]);
    expect(entries[0].watchedSeconds).toBe(5);
    expect(entries[0].quality).toBe("720p");
  });

  test("enforces HISTORY_LIMIT by dropping the oldest entries", () => {
    let entries: WatchHistoryEntry[] = [];
    for (let i = 1; i <= HISTORY_LIMIT + 5; i++) {
      entries = upsertHistoryEntry(
        entries,
        makeSnapshot({ movieId: i, watchedSeconds: 60, now: i * 1000 }),
      );
    }

    expect(entries).toHaveLength(HISTORY_LIMIT);
    expect(entries[0].movieId).toBe(HISTORY_LIMIT + 5);
    expect(entries[HISTORY_LIMIT - 1].movieId).toBe(6);
  });
});
