import { type ReactElement, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { formatClock } from "@/lib/format";
import { colors, mono } from "@/ui/theme";
import { Txt } from "@/ui/Txt";

export function SeekBar({
  time,
  duration,
  onSeek,
  onScrubChange,
}: {
  time: number;
  duration: number;
  onSeek: (seconds: number) => void;
  onScrubChange?: (scrubbing: boolean) => void;
}): ReactElement {
  const [width, setWidth] = useState(0);
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

  const toSeconds = (x: number) => {
    if (width <= 0 || duration <= 0) return 0;
    const ratio = Math.min(1, Math.max(0, x / width));
    return ratio * Math.max(0, duration - 1);
  };

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onActivate: (e) => {
      onScrubChange?.(true);
      setScrubSeconds(toSeconds(e.x));
    },
    onUpdate: (e) => {
      setScrubSeconds(toSeconds(e.x));
    },
    onDeactivate: (e) => {
      const target = toSeconds(e.x);
      setScrubSeconds(null);
      onScrubChange?.(false);
      onSeek(target);
    },
    onFinalize: () => {
      setScrubSeconds(null);
      onScrubChange?.(false);
    },
  });

  const shown = scrubSeconds ?? time;
  const ratio = duration > 0 ? Math.min(1, Math.max(0, shown / duration)) : 0;
  const knobLeft = width * ratio;
  const tipLeft = Math.min(Math.max(4, knobLeft - 30), Math.max(4, width - 64));

  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.touch}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Playback timeline"
        accessibilityValue={{
          min: 0,
          max: Math.max(1, Math.floor(duration)),
          now: Math.floor(shown),
          text: `${formatClock(shown)} of ${formatClock(duration)}`,
        }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          const delta = e.nativeEvent.actionName === "increment" ? 10 : -10;
          onSeek(Math.min(Math.max(0, time + delta), Math.max(0, duration - 1)));
        }}
      >
        {scrubSeconds !== null ? (
          <View style={[styles.tooltip, { left: tipLeft }]}>
            <Txt style={styles.tooltipText}>{formatClock(scrubSeconds)}</Txt>
          </View>
        ) : null}
        <View style={styles.rail}>
          <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
        </View>
        <View
          style={[
            styles.knob,
            { left: knobLeft },
            scrubSeconds !== null && styles.knobActive,
          ]}
        />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  touch: {
    flex: 1,
    height: 36,
    justifyContent: "center",
  },
  rail: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.28)",
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    backgroundColor: colors.accent,
  },
  knob: {
    position: "absolute",
    top: 11,
    marginLeft: -7,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#ffffff",
    borderWidth: 2,
    borderColor: colors.accent,
  },
  knobActive: {
    transform: [{ scale: 1.3 }],
  },
  tooltip: {
    position: "absolute",
    top: -26,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: "rgba(10, 10, 10, 0.9)",
    borderWidth: 1,
    borderColor: colors.borderHover,
  },
  tooltipText: {
    fontFamily: mono,
    fontSize: 10.5,
    fontWeight: "700",
    color: "#ffffff",
  },
});
