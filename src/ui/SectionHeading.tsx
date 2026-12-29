import type { ReactElement, ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { colors, mono } from "./theme";
import { Txt } from "./Txt";

export function SectionHeading({
  title,
  meta,
  right,
  style,
}: {
  title: string;
  meta?: string;
  right?: ReactNode;
  style?: ViewStyle;
}): ReactElement {
  return (
    <View style={[styles.row, style]}>
      <View style={styles.left}>
        <View style={styles.rule} />
        <Txt style={styles.label} numberOfLines={1} accessibilityRole="header">
          {title}
        </Txt>
      </View>
      {right ? right : meta ? <Txt style={styles.meta}>{meta}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  rule: {
    width: 18,
    height: 1.5,
    backgroundColor: colors.accent,
  },
  label: {
    fontFamily: mono,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.accent,
  },
  meta: {
    fontFamily: mono,
    fontSize: 11,
    color: colors.text3,
  },
});
