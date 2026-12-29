import { type ReactElement, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { SubtitleSizePref } from "@/lib/prefs-store";
import { getActiveCues, getNextCueBoundary, type VttCue } from "@/lib/vtt";

const FONT_SCALE: Record<SubtitleSizePref, number> = {
  Small: 0.044,
  Medium: 0.052,
  Large: 0.062,
};

export function Subtitles({
  cues,
  time,
  playing,
  playbackRate,
  size,
  stageHeight,
  bottomInset,
}: {
  cues: VttCue[];
  time: number;
  playing: boolean;
  playbackRate: number;
  size: SubtitleSizePref;
  stageHeight: number;
  bottomInset: number;
}): ReactElement | null {
  const [boundaryTick, setBoundaryTick] = useState<{ base: number; value: number } | null>(null);

  useEffect(() => {
    if (!playing || cues.length === 0) return;
    const boundary = getNextCueBoundary(cues, time);
    if (boundary === null) return;
    const delayMs = ((boundary - time) / Math.max(0.5, playbackRate)) * 1000 + 12;
    if (delayMs <= 0 || delayMs > 1000) return;
    const timer = setTimeout(() => {
      setBoundaryTick({ base: time, value: boundary + 0.01 });
    }, Math.max(16, delayMs));
    return () => clearTimeout(timer);
  }, [cues, time, playing, playbackRate]);

  const effectiveTime = boundaryTick && boundaryTick.base === time ? boundaryTick.value : time;
  const active = getActiveCues(cues, effectiveTime);
  if (active.length === 0) return null;

  const fontSize = Math.max(11.5, Math.min(24, Math.round(stageHeight * FONT_SCALE[size])));

  return (
    <View style={[styles.wrap, { bottom: bottomInset }]} pointerEvents="none">
      {active.map((cue, cueIdx) => (
        <View key={`${cue.start}-${cueIdx}`} style={styles.pill}>
          {cue.lines.map((spans, lineIdx) => (
            <Text
              key={lineIdx}
              allowFontScaling={false}
              style={[styles.text, { fontSize, lineHeight: Math.round(fontSize * 1.32) }]}
            >
              {spans.map((span, spanIdx) => (
                <Text key={spanIdx} style={span.italic ? styles.italic : undefined}>
                  {span.text}
                </Text>
              ))}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 14,
    right: 14,
    alignItems: "center",
    gap: 4,
    zIndex: 6,
  },
  pill: {
    maxWidth: "94%",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: "rgba(0, 0, 0, 0.78)",
  },
  text: {
    color: "#ffffff",
    fontWeight: "500",
    textAlign: "center",
    textShadowColor: "#000000",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  italic: {
    fontStyle: "italic",
  },
});
