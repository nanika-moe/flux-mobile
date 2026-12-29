import { router, useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import { z } from "zod";
import { WatchScreen } from "@/player/WatchScreen";
import { EmptyState } from "@/ui/States";
import { colors } from "@/ui/theme";

const paramsSchema = z.object({
  id: z.coerce.number().int().positive(),
  restart: z.string().optional(),
});

export default function WatchRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string; restart?: string }>();
  const parsed = paramsSchema.safeParse(params);

  if (!parsed.success) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Invalid stream link"
          actionLabel="Go home"
          onAction={() => router.replace("/(tabs)")}
        />
      </View>
    );
  }

  return <WatchScreen movieId={parsed.data.id} restart={parsed.data.restart === "1"} />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
  },
});
