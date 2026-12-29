import { describe, expect, test } from "bun:test";
import {
  LMSCRIPT_ORIGIN,
  normalizeHomeSections,
  normalizeMovieDetail,
  normalizeSearchResponse,
} from "../lmscript";

describe("normalizeHomeSections", () => {
  test("drops latest_episodes_added and empty sections, resolves URLs, upgrades backdrop", () => {
    const sections = normalizeHomeSections([
      {
        id: 1,
        title: "Latest Episodes",
        code: "latest_episodes_added",
        view_type: "row",
        position: 0,
        items: [{ id_movie: 10, title: "Skip Me" }],
      },
      {
        id: 2,
        title: "Empty Genre",
        code: "empty_genre",
        view_type: "row",
        position: 1,
        items: [{ id_movie: 0, title: "Invalid" }],
      },
      {
        id: 3,
        title: "Featured Movies",
        code: "featured_movies",
        view_type: "hero",
        position: 2,
        items: [
          {
            id: 42,
            title: "Arrival",
            year: "2016-11-11",
            imdb_rating: "7.9",
            backdrop: { w780: "/images/b/w780/bg.webp", w1280: "/images/b/w1280/bg.webp" },
            poster: { w100: "images/p/w100/poster.webp", w500: "images/p/w500/poster.webp" },
          },
        ],
      },
      {
        id: 4,
        title: "Sci-Fi",
        code: "genre_sci_fi",
        view_type: "row",
        position: 3,
        items: [
          {
            id: 99,
            title: "Blade Runner",
            backdrop: "",
            poster: { w500: "https://cdn.example.com/br.webp" },
          },
        ],
      },
    ]);

    expect(sections.map((s) => s.code)).toEqual(["featured_movies", "genre_sci_fi"]);

    const featured = sections[0].items[0];
    expect(featured.id).toBe(42);
    expect(featured.year).toBe(2016);
    expect(featured.imdbRating).toBe(7.9);
    expect(featured.backdropUrl).toBe(`${LMSCRIPT_ORIGIN}/images/b/w1280/bg.webp`);
    expect(featured.posterUrl).toBe(`${LMSCRIPT_ORIGIN}/images/p/w500/poster.webp`);

    const scifi = sections[1].items[0];
    expect(scifi.backdropUrl).toBe("");
    expect(scifi.posterUrl).toBe("https://cdn.example.com/br.webp");
  });

  test("returns empty array for non-array input", () => {
    expect(normalizeHomeSections(null)).toEqual([]);
  });
});

describe("normalizeMovieDetail", () => {
  test("sorts streams descending by resolution and resolves URLs", () => {
    const detail = normalizeMovieDetail({
      id_movie: 7,
      title: "Heat",
      streams: [
        { label: "720p", url: "/streams/720.m3u8" },
        { label: "Auto", url: "https://cdn.example.com/master.m3u8" },
        { label: "1080p", url: "streams/1080.m3u8" },
        { label: "Empty", url: "   " },
        { label: "1080p Alt", url: "/streams/1080-alt.m3u8" },
      ],
    });

    expect(detail.streams).toEqual([
      { label: "1080p", url: `${LMSCRIPT_ORIGIN}/streams/1080.m3u8`, resolution: 1080 },
      { label: "1080p Alt", url: `${LMSCRIPT_ORIGIN}/streams/1080-alt.m3u8`, resolution: 1080 },
      { label: "720p", url: `${LMSCRIPT_ORIGIN}/streams/720.m3u8`, resolution: 720 },
      { label: "Auto", url: "https://cdn.example.com/master.m3u8", resolution: 0 },
    ]);
  });

  test("reads v2 cast names and numeric subtitle ids", () => {
    const detail = normalizeMovieDetail({
      id: 3409,
      title: "Batman",
      cast: [{ id: 3009, full_name: "Michael Keaton", hero: "Bruce Wayne", role: "actor" }],
      subtitles: [{ id: 4085579, language: "English", url: "https://cdn.example.com/en.vtt" }],
    });

    expect(detail.cast[0]).toMatchObject({ name: "Michael Keaton", character: "Bruce Wayne" });
    expect(detail.subtitles[0].id).toBe("4085579");
  });

  test("filters subtitles to English only, orders approved then score, and resolves URLs", () => {
    const detail = normalizeMovieDetail({
      id_movie: 7,
      title: "Heat",
      subtitles: [
        { id: "fr-1", language: "French", url: "/subs/fr.vtt", is_approved: true, score: 100 },
        { id: "en-unapproved-low", language: "English", url: "/subs/en-1.vtt", is_approved: false, score: 5 },
        { id: "en-unapproved-high", language: "English (SDH)", url: "/subs/en-2.vtt", is_approved: 0, score: "20" },
        { id: "en-approved-low", language: "english", url: "subs/en-3.vtt", is_approved: 1, score: 10 },
        { id: "en-approved-high", language: "English", url: "https://cdn.example.com/en-4.vtt", is_approved: true, score: 50 },
        { id: "en-no-url", language: "English", url: "", is_approved: true, score: 99 },
      ],
    });

    expect(detail.subtitles.map((t) => t.id)).toEqual([
      "en-approved-high",
      "en-approved-low",
      "en-unapproved-high",
      "en-unapproved-low",
    ]);
    expect(detail.subtitles[0].url).toBe("https://cdn.example.com/en-4.vtt");
    expect(detail.subtitles[1].url).toBe(`${LMSCRIPT_ORIGIN}/subs/en-3.vtt`);
    expect(detail.subtitles[0].approved).toBe(true);
    expect(detail.subtitles[2].approved).toBe(false);
    expect(detail.subtitles[2].score).toBe(20);
  });
});

describe("normalizeSearchResponse", () => {
  test("parses valid items and _meta page info", () => {
    const res = normalizeSearchResponse({
      items: [
        { id: 1, title: "Dune", poster: { w500: "/dune.jpg" } },
        { id: 0, title: "Missing ID" },
        { id: 2, title: "Dune: Part Two", poster: { w500: "/dune2.jpg" } },
      ],
      _meta: {
        totalCount: "48",
        pageCount: 3,
        currentPage: "1",
        perPage: 20,
      },
    });

    expect(res.items.map((m) => m.id)).toEqual([1, 2]);
    expect(res.items[0].posterUrl).toBe(`${LMSCRIPT_ORIGIN}/dune.jpg`);
    expect(res.pageInfo).toEqual({
      totalCount: 48,
      pageCount: 3,
      currentPage: 1,
      perPage: 20,
    });
  });

  test("returns null pageInfo when _meta is absent", () => {
    const res = normalizeSearchResponse({ items: [] });
    expect(res).toEqual({ items: [], pageInfo: null });
  });
});
