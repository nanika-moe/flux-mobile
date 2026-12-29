import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ArrowLeft, Bookmark, ChevronLeft, ExternalLink, Play, Star } from "lucide-react-native";
import { type ReactElement, useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatClock, formatRuntime, getInitials } from "@/lib/format";
import { useHistory } from "@/lib/history-store";
import {
  fetchHomeSections,
  fetchMovieDetail,
  LMSCRIPT_MEDIA_HEADERS,
  type MovieCard,
  type MovieDetail,
} from "@/lib/lmscript";
import { type QualityPref, updatePrefs, usePrefs } from "@/lib/prefs-store";
import { toggleSavedMovie, useSavedMovies } from "@/lib/saved-store";
import { PosterCard } from "@/ui/PosterCard";
import { SectionHeading } from "@/ui/SectionHeading";
import { ActionButton, ErrorState, Skeleton } from "@/ui/States";
import { colors, gutter, mono, radius } from "@/ui/theme";
import { Txt } from "@/ui/Txt";

export function MovieScreen({ movieId }: { movieId: number }): ReactElement {
  const insets = useSafeAreaInsets();
  const history = useHistory();
  const saved = useSavedMovies();
  const prefs = usePrefs();

  const [detailState, setDetailState] = useState<{
    movieId: number;
    movie: MovieDetail | null;
    related: MovieCard[];
    error: string | null;
  }>({ movieId: 0, movie: null, related: [], error: null });
  const [expandedForId, setExpandedForId] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    const refresh = retryCount > 0;
    void fetchMovieDetail(movieId, { refresh })
      .then(async (detail) => {
        if (!active) return;
        const sections = await fetchHomeSections().catch(() => []);
        if (!active) return;
        const featured = sections.find((s) => s.code === "featured_movies")?.items ?? [];
        const sim = featured
          .filter((m) => m.id !== detail.id && m.genres.some((g) => detail.genres.includes(g)))
          .slice(0, 8);
        setDetailState({ movieId, movie: detail, related: sim, error: null });
      })
      .catch((err) => {
        if (!active) return;
        setDetailState({
          movieId,
          movie: null,
          related: [],
          error: err instanceof Error ? err.message : "Could not load movie details.",
        });
      });
    return () => {
      active = false;
    };
  }, [movieId, retryCount]);

  const loading = detailState.movieId !== movieId;
  const movie = loading ? null : detailState.movie;
  const related = loading ? [] : detailState.related;
  const error = loading ? null : detailState.error;
  const expanded = expandedForId === movieId;

  const entry = history.find((h) => h.movieId === movieId) ?? null;
  const isSaved = saved.some((m) => m.id === movieId);
  const BackIcon = Platform.OS === "android" ? ArrowLeft : ChevronLeft;

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };

  const openPlayer = (restart = false) => {
    router.push({
      pathname: "/watch/[id]",
      params: { id: String(movieId), ...(restart ? { restart: "1" } : {}) },
    });
  };

  if (loading && !movie) {
    return (
      <View style={styles.container}>
        <View style={[styles.floatingNav, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={goBack} style={styles.navCircle} accessibilityLabel="Go back">
            <BackIcon size={22} color="#ffffff" />
          </Pressable>
        </View>
        <Skeleton style={{ height: 270, borderRadius: 0 }} />
        <View style={{ padding: gutter, gap: 12, marginTop: 12 }}>
          <Skeleton style={{ height: 28, width: "70%" }} />
          <Skeleton style={{ height: 44, width: "100%" }} />
          <Skeleton style={{ height: 80, width: "100%" }} />
        </View>
      </View>
    );
  }

  if (error || !movie) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={goBack} style={[styles.navCircle, { marginLeft: gutter }]}>
          <BackIcon size={22} color="#ffffff" />
        </Pressable>
        <ErrorState
          message={error ?? "Movie not found."}
          onRetry={() => {
            setDetailState({ movieId: 0, movie: null, related: [], error: null });
            setRetryCount((c) => c + 1);
          }}
        />
      </View>
    );
  }

  const longDesc = movie.description.length > 220;
  const shownDesc =
    expanded || !longDesc ? movie.description : `${movie.description.slice(0, 220).trim()}…`;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(32, insets.bottom + 24) }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroWrap}>
          {movie.backdropUrl || movie.posterUrl ? (
            <Image
              source={{ uri: movie.backdropUrl || movie.posterUrl, headers: LMSCRIPT_MEDIA_HEADERS }}
              style={styles.fillImg}
              contentFit="cover"
            />
          ) : null}
          <LinearGradient
            colors={["rgba(10,10,10,0.65)", "rgba(10,10,10,0.16)", "rgba(10,10,10,0.92)", "#0a0a0a"]}
            locations={[0, 0.4, 0.85, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={[styles.floatingNav, { paddingTop: insets.top + 8 }]}>
            <Pressable
              onPress={goBack}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={({ pressed }) => [styles.navCircle, pressed && styles.pressed]}
            >
              <BackIcon size={22} color="#ffffff" />
            </Pressable>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                toggleSavedMovie(movie);
              }}
              accessibilityRole="button"
              accessibilityLabel={isSaved ? "Remove from saved" : "Save movie"}
              style={({ pressed }) => [styles.navCircle, pressed && styles.pressed]}
            >
              <Bookmark
                size={19}
                color={isSaved ? colors.accent : "#ffffff"}
                fill={isSaved ? colors.accent : "transparent"}
              />
            </Pressable>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.headRow}>
            <View style={styles.posterBox}>
              {movie.posterUrl ? (
                <Image
                  source={{ uri: movie.posterUrl, headers: LMSCRIPT_MEDIA_HEADERS }}
                  style={styles.fillImg}
                  contentFit="cover"
                />
              ) : null}
            </View>
            <View style={styles.headMeta}>
              <View style={styles.typeTag}>
                <Txt style={styles.typeTagText}>MOVIE</Txt>
              </View>
              <Txt style={styles.title} numberOfLines={3}>
                {movie.title}
              </Txt>
              <View style={styles.factsRow}>
                {movie.year ? <Txt style={styles.fact}>{movie.year}</Txt> : null}
                {movie.imdbRating ? (
                  <View style={styles.starRow}>
                    <Star size={12} color={colors.accent} fill={colors.accent} />
                    <Txt style={styles.starText}>{movie.imdbRating.toFixed(1)}</Txt>
                  </View>
                ) : null}
                {movie.durationMinutes ? (
                  <Txt style={styles.fact}>{formatRuntime(movie.durationMinutes)}</Txt>
                ) : null}
                {movie.country ? <Txt style={styles.fact}>{movie.country}</Txt> : null}
              </View>
            </View>
          </View>

          <View style={styles.actionsRow}>
            <ActionButton
              label={
                entry && !entry.completed
                  ? `Continue · ${formatClock(entry.watchedSeconds)}`
                  : "Play Now"
              }
              onPress={() => openPlayer(false)}
              icon={<Play size={15} color="#0a0a0a" fill="#0a0a0a" />}
              style={styles.flexOne}
            />
            {entry && !entry.completed ? (
              <ActionButton
                label="Start Over"
                onPress={() => openPlayer(true)}
                variant="secondary"
              />
            ) : null}
            {movie.homepageUrl ? (
              <Pressable
                onPress={() => void WebBrowser.openBrowserAsync(movie.homepageUrl!)}
                accessibilityRole="button"
                accessibilityLabel="Open official homepage"
                style={({ pressed }) => [styles.sqBtn, pressed && styles.pressed]}
              >
                <ExternalLink size={17} color={colors.text2} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.specCard}>
            <View>
              <Txt style={styles.specLabel}>HLS STREAM & VTT SUBTITLES</Txt>
              <Txt style={styles.specSub}>
                {movie.streams.length} {movie.streams.length === 1 ? "quality" : "qualities"} ·{" "}
                {movie.subtitles.length} English tracks · 6h TTL
              </Txt>
            </View>
            <View style={styles.specPills}>
              {movie.streams.map((variant) => {
                const isDefault = prefs.defaultQuality === variant.label;
                return (
                  <Pressable
                    key={variant.label}
                    onPress={() => {
                      if (
                        variant.label === "1080p" ||
                        variant.label === "720p" ||
                        variant.label === "480p"
                      ) {
                        void Haptics.selectionAsync();
                        updatePrefs({ defaultQuality: variant.label as QualityPref });
                      }
                    }}
                    style={[styles.miniPill, isDefault && styles.miniPillOn]}
                  >
                    <Txt style={[styles.miniPillText, isDefault && styles.miniPillTextOn]}>
                      {variant.label}
                    </Txt>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  updatePrefs({ subtitlesEnabled: !prefs.subtitlesEnabled });
                }}
                style={[styles.miniPill, prefs.subtitlesEnabled && styles.miniPillOn]}
              >
                <Txt style={[styles.miniPillText, prefs.subtitlesEnabled && styles.miniPillTextOn]}>
                  CC: {prefs.subtitlesEnabled ? "EN" : "Off"}
                </Txt>
              </Pressable>
            </View>
          </View>

          {movie.tagline ? <Txt style={styles.tagline}>{movie.tagline}</Txt> : null}
          {movie.description ? <Txt style={styles.desc}>{shownDesc}</Txt> : null}
          {longDesc ? (
            <Pressable
              onPress={() => setExpandedForId((prev) => (prev === movieId ? null : movieId))}
              style={styles.readMoreBtn}
            >
              <Txt style={styles.readMoreText}>{expanded ? "Show less" : "Read more"}</Txt>
            </Pressable>
          ) : null}

          {movie.genres.length > 0 ? (
            <View style={styles.genresWrap}>
              {movie.genres.map((genre) => (
                <View key={genre} style={styles.genreChip}>
                  <Txt style={styles.genreChipText}>{genre}</Txt>
                </View>
              ))}
            </View>
          ) : null}

          {movie.cast.length > 0 ? (
            <View style={styles.subSection}>
              <SectionHeading title="Cast" meta={`${movie.cast.length} billed`} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.railPad}
                style={styles.bleedRail}
              >
                {movie.cast.map((member) => (
                  <View key={`${member.name}-${member.character}`} style={styles.castCard}>
                    <View style={styles.castAvatar}>
                      <Txt style={styles.castInitials}>{getInitials(member.name)}</Txt>
                    </View>
                    <Txt style={styles.castName} numberOfLines={1}>
                      {member.name}
                    </Txt>
                    <Txt style={styles.castChar} numberOfLines={1}>
                      {member.character || member.role}
                    </Txt>
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {related.length > 0 ? (
            <View style={styles.subSection}>
              <SectionHeading title="Similar Movies" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.railPad}
                style={styles.bleedRail}
              >
                {related.map((item) => (
                  <View key={item.id} style={styles.relatedCard}>
                    <PosterCard
                      movie={item}
                      saved={saved.some((s) => s.id === item.id)}
                      onPress={() =>
                        router.push({ pathname: "/movie/[id]", params: { id: String(item.id) } })
                      }
                    />
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  heroWrap: {
    width: "100%",
    height: 270,
    backgroundColor: colors.bg2,
  },
  fillImg: {
    width: "100%",
    height: "100%",
  },
  floatingNav: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    zIndex: 10,
  },
  navCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(10, 10, 10, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    marginTop: -76,
    paddingHorizontal: gutter,
  },
  headRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 14,
  },
  posterBox: {
    width: 96,
    aspectRatio: 2 / 3,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: colors.bg3,
    borderWidth: 1,
    borderColor: colors.borderHover,
  },
  headMeta: {
    flex: 1,
    minWidth: 0,
    paddingBottom: 2,
  },
  typeTag: {
    alignSelf: "flex-start",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.borderHover,
    backgroundColor: colors.bg3,
  },
  typeTagText: {
    fontFamily: mono,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    color: colors.accent,
  },
  title: {
    marginTop: 7,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.4,
    lineHeight: 26,
  },
  factsRow: {
    marginTop: 7,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
  },
  fact: {
    fontSize: 12,
    color: colors.text2,
  },
  starRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  starText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#ffffff",
  },
  actionsRow: {
    marginTop: 16,
    flexDirection: "row",
    gap: 8,
  },
  flexOne: {
    flex: 1,
  },
  sqBtn: {
    width: 44,
    height: 44,
    borderRadius: radius,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.borderHover,
    alignItems: "center",
    justifyContent: "center",
  },
  specCard: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  specLabel: {
    fontFamily: mono,
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.9,
    color: colors.text3,
  },
  specSub: {
    marginTop: 3,
    fontSize: 12,
    color: colors.text2,
  },
  specPills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  miniPill: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.borderHover,
    backgroundColor: colors.bg3,
    alignItems: "center",
    justifyContent: "center",
  },
  miniPillOn: {
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentDim,
  },
  miniPillText: {
    fontFamily: mono,
    fontSize: 11,
    fontWeight: "600",
    color: colors.text2,
  },
  miniPillTextOn: {
    color: colors.accent,
  },
  tagline: {
    marginTop: 14,
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.accent,
  },
  desc: {
    marginTop: 6,
    fontSize: 13.5,
    lineHeight: 21,
    color: colors.text2,
  },
  readMoreBtn: {
    alignSelf: "flex-start",
    paddingVertical: 6,
  },
  readMoreText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.accent,
  },
  genresWrap: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  genreChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  genreChipText: {
    fontSize: 11.5,
    color: colors.text2,
  },
  subSection: {
    marginTop: 22,
  },
  bleedRail: {
    marginHorizontal: -gutter,
  },
  railPad: {
    paddingHorizontal: gutter,
    gap: 10,
  },
  castCard: {
    width: 130,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  castAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.bg3,
    borderWidth: 1,
    borderColor: colors.borderHover,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  castInitials: {
    fontFamily: mono,
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.accent,
  },
  castName: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.text,
  },
  castChar: {
    marginTop: 2,
    fontSize: 11,
    color: colors.text3,
  },
  relatedCard: {
    width: 106,
  },
  pressed: {
    opacity: 0.78,
  },
});
