const PREFIX = "flux_cache:";
const MAX_ENTRIES = 160;
const MAX_BYTES = 3 * 1024 * 1024;
const PRUNE_EVERY_WRITES = 20;

interface CacheEnvelope<T> {
  value: T;
  storedAt: number;
}

let writeCount = 0;

function storage(): Storage | null {
  return typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null;
}

function readEnvelope<T>(key: string): CacheEnvelope<T> | null {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.storedAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function pruneCache() {
  const s = storage();
  if (!s) return;
  const entries: { key: string; storedAt: number; size: number }[] = [];
  let totalBytes = 0;

  for (let i = 0; i < s.length; i++) {
    const key = s.key(i);
    if (!key || !key.startsWith(PREFIX)) continue;
    const raw = s.getItem(key) ?? "";
    const size = raw.length * 2;
    totalBytes += size;
    let storedAt = 0;
    try {
      const parsed = JSON.parse(raw) as { storedAt?: number };
      if (typeof parsed.storedAt === "number") storedAt = parsed.storedAt;
    } catch {
      storedAt = 0;
    }
    entries.push({ key, storedAt, size });
  }

  if (entries.length <= MAX_ENTRIES && totalBytes <= MAX_BYTES) return;
  entries.sort((a, b) => a.storedAt - b.storedAt);

  let count = entries.length;
  for (const item of entries) {
    if (count <= MAX_ENTRIES && totalBytes <= MAX_BYTES) break;
    s.removeItem(item.key);
    count -= 1;
    totalBytes -= item.size;
  }
}

function writeEnvelope<T>(key: string, value: T) {
  const s = storage();
  if (!s) return;
  const payload = JSON.stringify({ value, storedAt: Date.now() } satisfies CacheEnvelope<T>);
  try {
    s.setItem(`${PREFIX}${key}`, payload);
  } catch {
    pruneCache();
    try {
      s.setItem(`${PREFIX}${key}`, payload);
    } catch {
      // Ignore storage quota failure; live response still returned.
    }
  }
  writeCount += 1;
  if (writeCount % PRUNE_EVERY_WRITES === 0) {
    pruneCache();
  }
}

export async function fetchWithCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  options?: {
    refresh?: boolean;
    staleIfError?: boolean;
    isStale?: (value: T) => boolean;
  },
): Promise<T> {
  const cached = readEnvelope<T>(key);
  if (!options?.refresh && cached) {
    const age = Date.now() - cached.storedAt;
    if (age >= 0 && age < ttlMs && !options?.isStale?.(cached.value)) {
      return cached.value;
    }
  }

  try {
    const fresh = await loader();
    if (!options?.isStale?.(fresh)) {
      writeEnvelope(key, fresh);
    }
    return fresh;
  } catch (err) {
    if (options?.staleIfError && cached && !options?.isStale?.(cached.value)) {
      return cached.value;
    }
    throw err;
  }
}
