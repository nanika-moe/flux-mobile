import { Image } from "expo-image";
import { Bookmark } from "lucide-react-native";
import type { ReactElement } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { LMSCRIPT_MEDIA_HEADERS, type MovieCard } from "@/lib/lmscript";
import { colors, mono } from "./theme";
import { Txt } from "./Txt";

export function PosterCard({
  movie,
  saved = false,
  progressRatio = 0,
  onPress,
  style,
}: {
  movie: Pick<MovieCard, "id" | "title" | "year" | "imdbRating" | "posterUrl">;
  saved?: boolean;
  progressRatio?: number;
  onPress: () => void;
  style?: ViewStyle;
}): ReactElement {
  const pct = Math.max(0, Math.min(100, Math.round(progressRatio * 100)));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${movie.title}${movie.year ? `, ${movie.year}` : ""}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed, style]}
    >
      <View style={styles.posterWrap}>
        {movie.posterUrl ? (
          <Image
            source={{ uri: movie.posterUrl, headers: LMSCRIPT_MEDIA_HEADERS }}
            style={styles.poster}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View style={styles.fallback} />
        )}
        <View style={styles.hdBadge}>
          <Txt style={styles.hdText}>HD</Txt>
        </View>
        {saved ? (
          <View style={styles.savedBadge}>
            <Bookmark size={11} color={colors.accent} fill={colors.accent} />
          </View>
        ) : null}
        {pct > 0 ? (
          <View style={styles.progTrack}>
            <View style={[styles.progFill, { width: `${pct}%` }]} />
          </View>
        ) : null}
      </View>
      <Txt style={styles.title} numberOfLines={2}>
        {movie.title}
      </Txt>
      <View style={styles.metaRow}>
        {movie.year ? <Txt style={styles.meta}>{movie.year}</Txt> : null}
        {movie.imdbRating ? (
          <Txt style={styles.meta}>★ {movie.imdbRating.toFixed(1)}</Txt>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
  },
  pressed: {
    opacity: 0.78,
  },
  posterWrap: {
    width: "100%",
    aspectRatio: 2 / 3,
    borderRadius: 9,
    overflow: "hidden",
    backgroundColor: colors.bg3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  poster: {
    width: "100%",
    height: "100%",
  },
  fallback: {
    flex: 1,
    backgroundColor: colors.bg3,
  },
  hdBadge: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "rgba(10, 10, 10, 0.82)",
  },
  hdText: {
    fontFamily: mono,
    fontSize: 9,
    fontWeight: "700",
    color: colors.text2,
  },
  savedBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(10, 10, 10, 0.82)",
    alignItems: "center",
    justifyContent: "center",
  },
  progTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
  },
  progFill: {
    height: "100%",
    backgroundColor: colors.accent,
  },
  title: {
    marginTop: 6,
    fontSize: 12.5,
    fontWeight: "600",
    lineHeight: 16,
    color: colors.text,
  },
  metaRow: {
    marginTop: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  meta: {
    fontFamily: mono,
    fontSize: 10.5,
    color: colors.text3,
  },
});
