import { router, useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import { z } from "zod";
import { MovieScreen } from "@/screens/MovieScreen";
import { EmptyState } from "@/ui/States";
import { colors } from "@/ui/theme";

const paramsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export default function MovieRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string }>();
  const parsed = paramsSchema.safeParse(params);

  if (!parsed.success) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Invalid movie link"
          actionLabel="Go home"
          onAction={() => router.replace("/(tabs)")}
        />
      </View>
    );
  }

  return <MovieScreen movieId={parsed.data.id} />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
  },
});
