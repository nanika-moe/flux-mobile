import { z } from "zod";
import { fetchWithCache } from "./client-cache";

export const LMSCRIPT_ORIGIN = (
  process.env.EXPO_PUBLIC_LMSCRIPT_ORIGIN || "https://lmscript.xyz"
).replace(/\/+$/, "");
export const LMSCRIPT_API_BASE = `${LMSCRIPT_ORIGIN}/v2`;
export const LMSCRIPT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:93.0) Gecko/20100101 Firefox/93.0";

export const LMSCRIPT_HEADERS: Record<string, string> = {
  "User-Agent": LMSCRIPT_UA,
  Accept: "application/json",
};

export const LMSCRIPT_MEDIA_HEADERS: Record<string, string> = {
  "User-Agent": LMSCRIPT_UA,
};

export const HOME_CACHE_TTL_MS = 12 * 3600_000;
export const SEARCH_CACHE_TTL_MS = 6 * 3600_000;
// Upstream lmscript stream URLs expire after 6 hours; refresh after 1 hour.
export const DETAIL_CACHE_TTL_MS = 3600_000;
const SEARCH_RETRY_DELAY_MS = 5000;

const numberValueSchema = z
  .union([z.number(), z.string().trim().min(1).transform(Number)])
  .refine(Number.isFinite);

const stringValueSchema = z.string();
const subtitleIdSchema = z.union([z.string().trim().min(1), z.number().transform(String)]);
const imageSizesSchema = z.record(z.string(), z.string());

const booleanValueSchema = z
  .union([z.boolean(), z.number(), z.string().trim()])
  .transform((value) => {
    if (value === true || value === 1) return true;
    if (value === false || value === 0) return false;
    return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
  });

export interface MovieCastMember {
  id: number | null;
  name: string;
  role: string;
  character: string;
}

export interface MovieStreamVariant {
  label: string;
  url: string;
  resolution: number;
}

export interface MovieSubtitleTrack {
  id: string;
  movieId: number;
  language: string;
  url: string;
  format: string;
  score: number | null;
  source: string;
  approved: boolean;
  releaseTitle: string;
}

export interface MovieCard {
  id: number;
  slug: string;
  title: string;
  year: number | null;
  durationMinutes: number | null;
  imdbRating: number | null;
  country: string | null;
  description: string;
  backdropUrl: string;
  homepageUrl: string | null;
  tagline: string | null;
  posterUrl: string;
  views: number | null;
  hasSubtitles: boolean;
  cast: MovieCastMember[];
  genres: string[];
  flagQuality: number | null;
  releaseDate: string | null;
  imdbId: string | null;
}

export interface MovieDetail extends MovieCard {
  streams: MovieStreamVariant[];
  subtitles: MovieSubtitleTrack[];
}

export interface MovieHomeSection {
  id: number;
  title: string;
  code: string;
  viewType: string;
  position: number;
  items: MovieCard[];
}

export interface MovieSearchResponse {
  items: MovieCard[];
  pageInfo: {
    totalCount: number | null;
    pageCount: number | null;
    currentPage: number | null;
    perPage: number | null;
  } | null;
}

function toNumber(value: unknown): number | null {
  const result = numberValueSchema.safeParse(value);
  return result.success ? result.data : null;
}

function toStringValue(value: unknown): string {
  const result = stringValueSchema.safeParse(value);
  return result.success ? result.data : "";
}

function toNullableString(value: unknown): string | null {
  const text = toStringValue(value).trim();
  return text.length > 0 ? text : null;
}

function toBoolean(value: unknown): boolean {
  const result = booleanValueSchema.safeParse(value);
  return result.success ? result.data : false;
}

function toYear(value: unknown): number | null {
  const numericYear = toNumber(value);
  if (numericYear && numericYear > 1800) return Math.trunc(numericYear);
  const text = toStringValue(value);
  if (!text) return null;
  const match = text.match(/(?:19|20)\d{2}/);
  return match ? Number(match[0]) : null;
}

function toMovieId(value: unknown): number {
  const n = toNumber(value);
  return n && n > 0 ? Math.trunc(n) : 0;
}

export function resolveLmscriptUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${LMSCRIPT_ORIGIN}${path}`;
}

function resolveImageUrl(sizes: unknown, size: string): string {
  return resolveLmscriptUrl(imageSizesSchema.safeParse(sizes).data?.[size] ?? "");
}

function normalizeGenres(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === "string") return entry.trim();
      if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;
        return toStringValue(obj.title ?? obj.name ?? obj.label).trim();
      }
      return "";
    })
    .filter(Boolean);
}

function normalizeCast(value: unknown): MovieCastMember[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: MovieCastMember[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const name = toStringValue(obj.full_name).trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const id = toNumber(obj.id);
    out.push({
      id: id && id > 0 ? Math.trunc(id) : null,
      name,
      role: toStringValue(obj.role).trim(),
      character: toStringValue(obj.hero ?? obj.role).trim(),
    });
    if (out.length >= 12) break;
  }
  return out;
}

export function normalizeMovieCard(raw: unknown): MovieCard {
  const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  return {
    id: toMovieId(item.id_movie ?? item.id),
    slug: toStringValue(item.slug),
    title: toStringValue(item.title).trim() || "Untitled Movie",
    year: toYear(item.year ?? item.release_date),
    durationMinutes: toNumber(item.duration),
    imdbRating: toNumber(item.imdb_rating),
    country: toNullableString(item.country),
    description: toStringValue(item.description).trim(),
    backdropUrl: resolveImageUrl(item.backdrop, "w1280"),
    homepageUrl: toNullableString(item.homepage),
    tagline: toNullableString(item.tagline),
    posterUrl: resolveImageUrl(item.poster, "w500"),
    views: toNumber(item.views),
    hasSubtitles: toBoolean(item.has_subtitles),
    cast: normalizeCast(item.cast),
    genres: normalizeGenres(item.genres),
    flagQuality: toNumber(item.flag_quality),
    releaseDate: toNullableString(item.release_date),
    imdbId: toNullableString(item.imdb_id),
  };
}

function normalizeStreams(raw: unknown): MovieStreamVariant[] {
  if (!raw) return [];
  const entries = Array.isArray(raw)
    ? raw
    : typeof raw === "object"
      ? Object.entries(raw as Record<string, unknown>).map(([label, value]) => ({ label, value }))
      : [];

  return entries
    .map((entry) => {
      if (typeof entry === "string") {
        return {
          label: "Auto",
          url: resolveLmscriptUrl(entry),
          resolution: 0,
        } satisfies MovieStreamVariant;
      }
      const item = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
      const label = toStringValue(item.label ?? item.quality ?? item.name ?? item.key).trim();
      const rawUrl = toStringValue(item.url ?? item.href ?? item.src ?? item.value).trim();
      if (!rawUrl) return null;
      const resMatch = label.match(/(\d{3,4})/);
      const resolution = resMatch ? Number(resMatch[1]) : (toNumber(item.resolution) ?? 0);
      return {
        label: label || "Source",
        url: resolveLmscriptUrl(rawUrl),
        resolution,
      } satisfies MovieStreamVariant;
    })
    .filter((v): v is MovieStreamVariant => v !== null)
    .sort((a, b) => b.resolution - a.resolution || a.label.localeCompare(b.label));
}

function normalizeSubtitles(raw: unknown, movieId: number): MovieSubtitleTrack[] {
  if (!Array.isArray(raw)) return [];
  const tracks: MovieSubtitleTrack[] = [];
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const rawUrl = toStringValue(item.url).trim();
    if (!rawUrl) continue;
    const language = toStringValue(item.language).trim() || "Unknown";
    if (!language.toLowerCase().includes("english")) continue;
    tracks.push({
      id: subtitleIdSchema.safeParse(item.id).data ?? `${movieId}:${i}`,
      movieId,
      language,
      url: resolveLmscriptUrl(rawUrl),
      format: toStringValue(item.format).trim() || "vtt",
      score: toNumber(item.score),
      source: toStringValue(item.source).trim(),
      approved: toBoolean(item.is_approved),
      releaseTitle: toStringValue(item.release_title).trim(),
    });
  }
  return tracks.sort((a, b) => {
    if (a.approved !== b.approved) return a.approved ? -1 : 1;
    return (b.score ?? 0) - (a.score ?? 0) || a.id.localeCompare(b.id);
  });
}

export function normalizeMovieDetail(raw: unknown): MovieDetail {
  const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const card = normalizeMovieCard(item);
  return {
    ...card,
    streams: normalizeStreams(item.streams),
    subtitles: normalizeSubtitles(item.subtitles, card.id),
  };
}

export function normalizeHomeSections(raw: unknown): MovieHomeSection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry, idx) => {
      const item = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
      const items = Array.isArray(item.items)
        ? item.items.map((m) => normalizeMovieCard(m)).filter((m) => m.id > 0)
        : [];
      return {
        id: toMovieId(item.id) || idx + 1,
        title: toStringValue(item.title).trim() || "Featured Movies",
        code: toStringValue(item.code).trim(),
        viewType: toStringValue(item.view_type).trim(),
        position: toNumber(item.position) ?? idx,
        items,
      } satisfies MovieHomeSection;
    })
    .filter((s) => s.code !== "latest_episodes_added" && s.items.length > 0);
}

export function normalizeSearchResponse(raw: unknown): MovieSearchResponse {
  const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const meta =
    item._meta && typeof item._meta === "object" ? (item._meta as Record<string, unknown>) : null;
  const items = Array.isArray(item.items)
    ? item.items.map((m) => normalizeMovieCard(m)).filter((m) => m.id > 0)
    : [];

  return {
    items,
    pageInfo: meta
      ? {
          totalCount: toNumber(meta.totalCount),
          pageCount: toNumber(meta.pageCount),
          currentPage: toNumber(meta.currentPage),
          perPage: toNumber(meta.perPage),
        }
      : null,
  };
}

class CatalogError extends Error {
  constructor(readonly status: number) {
    super(
      status === 404
        ? "Catalog temporarily unavailable (HTTP 404). Try again in a moment."
        : `Flux catalog returned HTTP ${status}`,
    );
  }
}

async function fetchJson(path: string, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener("abort", onParentAbort, { once: true });

  try {
    const response = await fetch(`${LMSCRIPT_API_BASE}${path}`, {
      headers: LMSCRIPT_HEADERS,
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new CatalogError(response.status);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onParentAbort);
  }
}

// lmscript answers 403 to a search that comes too soon after other requests from the same phone,
// for example the Home posters.
async function fetchSearchJson(path: string, signal?: AbortSignal): Promise<unknown> {
  try {
    return await fetchJson(path, signal);
  } catch (err) {
    if (!(err instanceof CatalogError) || err.status !== 403) throw err;
    await new Promise((resolve) => setTimeout(resolve, SEARCH_RETRY_DELAY_MS));
    if (signal?.aborted) throw err;
    return fetchJson(path, signal);
  }
}

export async function fetchHomeSections(opts?: {
  refresh?: boolean;
  signal?: AbortSignal;
}): Promise<MovieHomeSection[]> {
  return fetchWithCache(
    "home_sections",
    HOME_CACHE_TTL_MS,
    async () => {
      const raw = await fetchJson("/home/", opts?.signal);
      return normalizeHomeSections(raw);
    },
    { refresh: opts?.refresh, staleIfError: true },
  );
}

export async function searchMovies(
  query: string,
  page = 1,
  opts?: { signal?: AbortSignal },
): Promise<MovieSearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { items: [], pageInfo: null };
  }
  const cacheKey = `search:${trimmed.toLowerCase()}:${page}`;
  return fetchWithCache(
    cacheKey,
    SEARCH_CACHE_TTL_MS,
    async () => {
      // lmscript answers 403 when a search has a sort parameter.
      const params = new URLSearchParams({ q: trimmed });
      if (page > 1) params.set("page", String(page));
      const raw = await fetchSearchJson(`/movies/search?${params.toString()}`, opts?.signal);
      return normalizeSearchResponse(raw);
    },
    { staleIfError: true },
  );
}

export async function fetchMovieDetail(
  movieId: number,
  opts?: { refresh?: boolean; signal?: AbortSignal },
): Promise<MovieDetail> {
  return fetchWithCache(
    `movie:${movieId}`,
    DETAIL_CACHE_TTL_MS,
    async () => {
      const raw = await fetchJson(
        `/movies/view?expand=streams,subtitles,cast&id=${movieId}`,
        opts?.signal,
      );
      return normalizeMovieDetail(raw);
    },
    {
      refresh: opts?.refresh,
      isStale: (movie) => movie.streams.length === 0,
    },
  );
}

export async function fetchSubtitleText(url: string, signal?: AbortSignal): Promise<string> {
  const resolved = resolveLmscriptUrl(url);
  const response = await fetch(resolved, {
    headers: {
      "User-Agent": LMSCRIPT_UA,
      Accept: "text/vtt,text/plain;q=0.9,*/*;q=0.1",
    },
    credentials: "omit",
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    throw new Error(`Subtitle download failed (${response.status})`);
  }
  return response.text();
}
