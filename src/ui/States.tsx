import { type ReactElement, useEffect } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { colors, radius } from "./theme";
import { Txt } from "./Txt";

export function ActionButton({
  label,
  onPress,
  variant = "primary",
  busy = false,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "accent";
  busy?: boolean;
  icon?: ReactElement;
  style?: ViewStyle;
}): ReactElement {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.btn,
        variant === "primary" && styles.btnPrimary,
        variant === "secondary" && styles.btnSecondary,
        variant === "accent" && styles.btnAccent,
        pressed && styles.btnPressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={variant === "secondary" ? colors.text : "#0a0a0a"} />
      ) : (
        <>
          {icon}
          <Txt
            style={[
              styles.btnText,
              variant === "secondary" ? styles.btnTextLight : styles.btnTextDark,
            ]}
            numberOfLines={1}
          >
            {label}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

export function Skeleton({ style }: { style?: ViewStyle }): ReactElement {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    if (reduced) return;
    opacity.set(
      withRepeat(
        withSequence(withTiming(0.85, { duration: 750 }), withTiming(0.4, { duration: 750 })),
        -1,
        false,
      ),
    );
  }, [opacity, reduced]);

  const anim = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[styles.skeleton, style, anim]} />;
}

export function EmptyState({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}): ReactElement {
  return (
    <View style={styles.stateBox}>
      <Txt style={styles.stateTitle}>{title}</Txt>
      {message ? <Txt style={styles.stateMsg}>{message}</Txt> : null}
      {actionLabel && onAction ? (
        <ActionButton
          label={actionLabel}
          onPress={onAction}
          variant="secondary"
          style={styles.stateBtn}
        />
      ) : null}
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}): ReactElement {
  return (
    <View style={styles.stateBox} accessibilityRole="alert">
      <Txt style={styles.stateTitle}>Something went wrong</Txt>
      <Txt style={styles.stateMsg}>{message}</Txt>
      {onRetry ? (
        <ActionButton label="Try again" onPress={onRetry} variant="accent" style={styles.stateBtn} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnPrimary: {
    backgroundColor: "#ffffff",
  },
  btnSecondary: {
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.borderHover,
  },
  btnAccent: {
    backgroundColor: colors.accent,
  },
  btnPressed: {
    opacity: 0.8,
  },
  btnText: {
    fontSize: 14,
    fontWeight: "600",
  },
  btnTextDark: {
    color: "#0a0a0a",
  },
  btnTextLight: {
    color: colors.text,
  },
  skeleton: {
    backgroundColor: colors.bg3,
    borderRadius: radius,
  },
  stateBox: {
    paddingVertical: 40,
    paddingHorizontal: 24,
    alignItems: "center",
    gap: 6,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.text,
    textAlign: "center",
  },
  stateMsg: {
    fontSize: 13,
    color: colors.text3,
    textAlign: "center",
    lineHeight: 19,
  },
  stateBtn: {
    marginTop: 12,
  },
});
