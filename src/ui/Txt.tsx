import type { ReactElement } from "react";
import { StyleSheet, Text, type TextProps } from "react-native";
import { colors } from "./theme";

export function Txt({ style, maxFontSizeMultiplier = 1.6, ...props }: TextProps): ReactElement {
  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[styles.base, style]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    color: colors.text,
    fontSize: 14,
    includeFontPadding: false,
  },
});
