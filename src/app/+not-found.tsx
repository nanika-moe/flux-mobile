import { router } from "expo-router";
import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import { EmptyState } from "@/ui/States";
import { colors } from "@/ui/theme";

export default function NotFoundRoute(): ReactElement {
  return (
    <View style={styles.center}>
      <EmptyState
        title="Screen not found"
        message="This link does not match a screen in Flux."
        actionLabel="Go home"
        onAction={() => router.replace("/(tabs)")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
  },
});
