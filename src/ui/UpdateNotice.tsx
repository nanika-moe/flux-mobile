import * as Updates from "expo-updates";
import { type ReactElement, useEffect, useState } from "react";
import { AppState, Pressable, StyleSheet, View } from "react-native";
import { colors, radius } from "./theme";
import { Txt } from "./Txt";

const CHECK_EVERY_MS = 60 * 60 * 1000;

async function downloadUpdate(): Promise<void> {
  const result = await Updates.checkForUpdateAsync();
  if (result.isAvailable || result.isRollBackToEmbedded) {
    await Updates.fetchUpdateAsync();
  }
}

export function UpdateNotice(): ReactElement | null {
  const { isUpdatePending } = Updates.useUpdates();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!Updates.isEnabled) return;
    let checkedAt = Date.now();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" || Date.now() - checkedAt < CHECK_EVERY_MS) return;
      checkedAt = Date.now();
      void downloadUpdate().catch(() => {});
    });
    return () => subscription.remove();
  }, []);

  if (!isUpdatePending || hidden) return null;

  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <Txt style={styles.text} maxFontSizeMultiplier={1.3}>
        Update ready
      </Txt>
      <Pressable
        onPress={() => setHidden(true)}
        accessibilityRole="button"
        accessibilityLabel="Later"
        style={styles.laterBtn}
      >
        <Txt style={styles.laterText}>Later</Txt>
      </Pressable>
      <Pressable
        onPress={() => {
          void Updates.reloadAsync({
            reloadScreenOptions: { backgroundColor: colors.bg, spinner: { enabled: false } },
          }).catch(() => setHidden(true));
        }}
        accessibilityRole="button"
        accessibilityLabel="Restart to apply update"
        style={styles.restartBtn}
      >
        <Txt style={styles.restartText}>Restart</Txt>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: colors.raised,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderHover,
  },
  text: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.text,
  },
  laterBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.borderHover,
    backgroundColor: colors.bg3,
    alignItems: "center",
    justifyContent: "center",
  },
  laterText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.text2,
  },
  restartBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  restartText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#0a0a0a",
  },
});
