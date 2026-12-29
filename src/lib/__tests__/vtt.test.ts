import { describe, expect, test } from "bun:test";
import { getActiveCues, getNextCueBoundary, parseVtt, type VttCue } from "../vtt";

describe("parseVtt", () => {
  test("strips BOM, header/comment/style/region blocks, and ASS tags while preserving italics and <br>", () => {
    const raw = [
      "\uFEFFWEBVTT",
      "",
      "NOTE This is a comment",
      "ignored line",
      "",
      "STYLE",
      "::cue { color: white; }",
      "",
      "REGION",
      "id:top",
      "",
      "2",
      "00:00:05.000 --> 00:00:08.500",
      "{\\an8}<i>Second</i> cue<br/>Line &amp; &#39;quote&#x27; &lt;ok&gt;",
      "",
      "00:00:01,250 --> 00:00:03,000",
      "First\\hcue &quot;here&quot;",
      "",
      "00:00:09.000 --> 00:00:09.000",
      "Zero duration dropped",
    ].join("\r\n");

    const cues = parseVtt(raw);
    expect(cues).toHaveLength(2);

    // Sorted out-of-order cues by start time
    expect(cues[0]).toEqual({
      start: 1.25,
      end: 3,
      lines: [[{ text: 'First\u00a0cue "here"' }]],
    });
    expect(cues[1]).toEqual({
      start: 5,
      end: 8.5,
      lines: [
        [{ text: "Second", italic: true }, { text: " cue" }],
        [{ text: "Line & 'quote' <ok>" }],
      ],
    });
  });
});

describe("getActiveCues and getNextCueBoundary", () => {
  const cues: VttCue[] = [
    { start: 1, end: 5, lines: [[{ text: "A" }]] },
    { start: 3, end: 6, lines: [[{ text: "B" }]] },
    { start: 8, end: 10, lines: [[{ text: "C" }]] },
  ];

  test("handles overlapping cues and start/end boundaries", () => {
    expect(getActiveCues(cues, 0.99)).toEqual([]);
    expect(getActiveCues(cues, 1).map((c) => c.lines[0][0].text)).toEqual(["A"]);
    expect(getActiveCues(cues, 3).map((c) => c.lines[0][0].text)).toEqual(["A", "B"]);
    expect(getActiveCues(cues, 5).map((c) => c.lines[0][0].text)).toEqual(["B"]);
    expect(getActiveCues(cues, 6)).toEqual([]);
    expect(getActiveCues(cues, 10)).toEqual([]);
  });

  test("returns the next start or end boundary, or null past the end", () => {
    expect(getNextCueBoundary([], 0)).toBeNull();
    expect(getNextCueBoundary(cues, 0)).toBe(1);
    expect(getNextCueBoundary(cues, 1)).toBe(3);
    expect(getNextCueBoundary(cues, 3)).toBe(5);
    expect(getNextCueBoundary(cues, 5)).toBe(6);
    expect(getNextCueBoundary(cues, 6)).toBe(8);
    expect(getNextCueBoundary(cues, 8)).toBe(10);
    expect(getNextCueBoundary(cues, 10)).toBeNull();
  });
});
