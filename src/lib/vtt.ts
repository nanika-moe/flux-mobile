export interface VttSpan {
  text: string;
  italic?: boolean;
}

export interface VttCue {
  start: number;
  end: number;
  lines: VttSpan[][];
}

const TIMESTAMP_RE =
  /^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

function parseSeconds(h: string | undefined, m: string, s: string, ms: string): number {
  const hours = h ? Number(h) : 0;
  const mins = Number(m);
  const secs = Number(s);
  const frac = Number(ms.padEnd(3, "0")) / 1000;
  return hours * 3600 + mins * 60 + secs + frac;
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    const lower = code.toLowerCase();
    if (lower in NAMED_ENTITIES) return NAMED_ENTITIES[lower];
    if (lower.startsWith("#x")) {
      const n = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    if (lower.startsWith("#")) {
      const n = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return match;
  });
}

function parseLineSpans(rawLine: string): VttSpan[] {
  const cleaned = rawLine
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/\\h/g, "\u00a0");

  const spans: VttSpan[] = [];
  let italic = false;
  let buffer = "";

  const flush = () => {
    const text = decodeEntities(buffer);
    if (text.length > 0) {
      spans.push(italic ? { text, italic: true } : { text });
    }
    buffer = "";
  };

  let i = 0;
  while (i < cleaned.length) {
    if (cleaned[i] === "<") {
      const close = cleaned.indexOf(">", i + 1);
      if (close !== -1) {
        const tag = cleaned.slice(i + 1, close).trim().toLowerCase();
        if (tag === "i" || tag.startsWith("i ")) {
          flush();
          italic = true;
        } else if (tag === "/i") {
          flush();
          italic = false;
        }
        i = close + 1;
        continue;
      }
    }
    buffer += cleaned[i];
    i += 1;
  }
  flush();
  return spans;
}

export function parseVtt(raw: string): VttCue[] {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  const cues: VttCue[] = [];

  for (const block of blocks) {
    const lines = block.split("\n");
    if (lines.length === 0) continue;
    const header = lines[0].trim();
    if (
      header.startsWith("WEBVTT") ||
      header.startsWith("NOTE") ||
      header.startsWith("STYLE") ||
      header.startsWith("REGION")
    ) {
      continue;
    }

    let tsIndex = 0;
    let match = TIMESTAMP_RE.exec(lines[0]);
    if (!match && lines.length > 1) {
      tsIndex = 1;
      match = TIMESTAMP_RE.exec(lines[1]);
    }
    if (!match) continue;

    const start = parseSeconds(match[1], match[2], match[3], match[4]);
    const end = parseSeconds(match[5], match[6], match[7], match[8]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;

    const textLines = lines
      .slice(tsIndex + 1)
      .join("\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .split("\n")
      .map((line) => parseLineSpans(line.trim()))
      .filter((spans) => spans.length > 0);

    if (textLines.length === 0) continue;
    cues.push({ start, end, lines: textLines });
  }

  return cues.sort((a, b) => a.start - b.start || a.end - b.end);
}

function upperBound(cues: VttCue[], time: number): number {
  let lo = 0;
  let hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function getActiveCues(cues: VttCue[], time: number): VttCue[] {
  if (cues.length === 0) return [];
  const limit = upperBound(cues, time);
  const active: VttCue[] = [];
  for (let i = limit - 1; i >= 0; i--) {
    const cue = cues[i];
    if (time < cue.end) {
      active.push(cue);
    } else if (time - cue.start > 30) {
      break;
    }
  }
  return active.reverse();
}

export function getNextCueBoundary(cues: VttCue[], time: number): number | null {
  if (cues.length === 0) return null;
  let next: number | null = null;
  const limit = upperBound(cues, time);
  if (limit < cues.length) {
    next = cues[limit].start;
  }
  for (let i = limit - 1; i >= 0; i--) {
    const cue = cues[i];
    if (cue.end > time && (next === null || cue.end < next)) {
      next = cue.end;
    } else if (time - cue.start > 30) {
      break;
    }
  }
  return next;
}
