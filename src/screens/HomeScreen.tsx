import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Bookmark, Play, Search, Star, X } from "lucide-react-native";
import { type ReactElement, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatClock, formatRemaining, formatRuntime } from "@/lib/format";
import { removeHistoryEntry, useHistory } from "@/lib/history-store";
import {
  fetchHomeSections,
  LMSCRIPT_MEDIA_HEADERS,
  type MovieCard,
  type MovieHomeSection,
} from "@/lib/lmscript";
import { toggleSavedMovie, useSavedMovies } from "@/lib/saved-store";
import { BrandMark } from "@/ui/BrandMark";
import { PosterCard } from "@/ui/PosterCard";
import { SectionHeading } from "@/ui/SectionHeading";
import { ActionButton, ErrorState, Skeleton } from "@/ui/States";
import { colors, gutter, mono, radius } from "@/ui/theme";
import { Txt } from "@/ui/Txt";

export function HomeScreen(): ReactElement {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const history = useHistory();
  const saved = useSavedMovies();

  const [sections, setSections] = useState<MovieHomeSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>("all");

  const load = async (opts?: { refresh?: boolean }) => {
    if (opts?.refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await fetchHomeSections({ refresh: opts?.refresh });
      setSections(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load featured movies.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;
    void fetchHomeSections()
      .then((data) => {
        if (!active) return;
        setSections(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load featured movies.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const inProgress = history.filter((h) => !h.completed);
  const historyMap = new Map(history.map((h) => [h.movieId, h]));
  const savedIds = new Set(saved.map((m) => m.id));

  const featuredSection =
    sections.find((s) => s.code === "featured_movies") ?? sections[0] ?? null;
  const featuredMovies = featuredSection?.items ?? [];

  const genreSections = sections.filter(
    (s) => s.code !== "featured_movies" && s.code !== "latest_movies_added",
  );

  const inProgressIds = new Set(inProgress.map((h) => h.movieId));
  const spotlight =
    featuredMovies.find((m) => !inProgressIds.has(m.id) && Boolean(m.backdropUrl)) ??
    featuredMovies[0] ??
    null;

  const activeMovies: MovieCard[] =
    selectedCode === "all"
      ? featuredMovies
      : (genreSections.find((s) => s.code === selectedCode)?.items ??
        featuredMovies.filter((m) =>
          m.genres.some((g) => g.toLowerCase().replace(/\s+/g, "-") === selectedCode),
        ));

  const numCols = width >= 600 ? 4 : 3;
  const gridGap = 10;
  const cardWidth = Math.floor((width - gutter * 2 - gridGap * (numCols - 1)) / numCols);

  const openMovie = (movieId: number) => {
    router.push({ pathname: "/movie/[id]", params: { id: String(movieId) } });
  };

  const openWatch = (movieId: number) => {
    router.push({ pathname: "/watch/[id]", params: { id: String(movieId) } });
  };

  const renderHeader = () => (
    <View>
      {inProgress.length > 0 ? (
        <View style={styles.section}>
          <SectionHeading title="Continue Watching" meta={`${inProgress.length} active`} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.resumeRail}
            style={styles.bleedRail}
          >
            {inProgress.map((item) => {
              const pct = Math.min(100, Math.round((item.watchedSeconds / item.durationSeconds) * 100));
              return (
                <Pressable
                  key={item.movieId}
                  onPress={() => openWatch(item.movieId)}
                  accessibilityRole="button"
                  accessibilityLabel={`Resume ${item.title}`}
                  style={({ pressed }) => [styles.resumeCard, pressed && styles.pressed]}
                >
                  <View style={styles.resumeThumb}>
                    {item.backdropUrl || item.posterUrl ? (
                      <Image
                        source={{
                          uri: item.backdropUrl || item.posterUrl,
                          headers: LMSCRIPT_MEDIA_HEADERS,
                        }}
                        style={styles.fillImg}
                        contentFit="cover"
                      />
                    ) : null}
                    <LinearGradient
                      colors={["rgba(0,0,0,0.22)", "rgba(0,0,0,0.06)", "rgba(10,10,10,0.92)"]}
                      style={StyleSheet.absoluteFill}
                    />
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        void Haptics.selectionAsync();
                        removeHistoryEntry(item.movieId);
                      }}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${item.title} from history`}
                      style={styles.resumeRm}
                    >
                      <View style={styles.resumeRmDot}>
                        <X size={13} color={colors.text2} />
                      </View>
                    </Pressable>
                    <View style={styles.resumePlayCircle}>
                      <Play size={16} color="#ffffff" fill="#ffffff" />
                    </View>
                    <View style={styles.resumeRemainingPill}>
                      <Txt style={styles.resumeRemainingText}>
                        {formatRemaining(item.watchedSeconds, item.durationSeconds)}
                      </Txt>
                    </View>
                  </View>
                  <View style={styles.progTrack}>
                    <View style={[styles.progFill, { width: `${pct}%` }]} />
                  </View>
                  <View style={styles.resumeBody}>
                    <Txt style={styles.resumeTitle} numberOfLines={1}>
                      {item.title}
                    </Txt>
                    <View style={styles.resumeSubRow}>
                      <Txt style={styles.resumeSub}>
                        {formatClock(item.watchedSeconds)} / {formatClock(item.durationSeconds)}
                      </Txt>
                      <Txt style={styles.resumeSub}>{item.quality}</Txt>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {spotlight ? (
        <View style={styles.section}>
          <SectionHeading
            title="Tonight's Feature"
            meta={`${spotlight.year ?? ""} · HLS`}
          />
          <View style={styles.heroCard}>
            <Pressable onPress={() => openMovie(spotlight.id)} style={styles.heroArt}>
              {spotlight.backdropUrl || spotlight.posterUrl ? (
                <Image
                  source={{
                    uri: spotlight.backdropUrl || spotlight.posterUrl,
                    headers: LMSCRIPT_MEDIA_HEADERS,
                  }}
                  style={styles.fillImg}
                  contentFit="cover"
                />
              ) : null}
              <LinearGradient
                colors={["rgba(10,10,10,0.18)", "rgba(10,10,10,0.4)", "rgba(10,10,10,0.98)"]}
                locations={[0, 0.5, 1]}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.heroBadges}>
                <View style={[styles.pillBadge, styles.pillBadgeAccent]}>
                  <Txt style={[styles.pillBadgeText, { color: colors.accent }]}>Featured</Txt>
                </View>
                <View style={styles.pillBadge}>
                  <Txt style={styles.pillBadgeText}>1080p · EN VTT</Txt>
                </View>
              </View>
            </Pressable>

            <View style={styles.heroBody}>
              <Pressable onPress={() => openMovie(spotlight.id)}>
                <Txt style={styles.heroTitle} numberOfLines={2}>
                  {spotlight.title}
                </Txt>
              </Pressable>
              <View style={styles.heroMetaRow}>
                {spotlight.imdbRating ? (
                  <View style={styles.starRow}>
                    <Star size={12} color={colors.accent} fill={colors.accent} />
                    <Txt style={styles.starText}>{spotlight.imdbRating.toFixed(1)}</Txt>
                  </View>
                ) : null}
                {spotlight.year ? <Txt style={styles.heroMeta}>{spotlight.year}</Txt> : null}
                {spotlight.durationMinutes ? (
                  <Txt style={styles.heroMeta}>{formatRuntime(spotlight.durationMinutes)}</Txt>
                ) : null}
                {spotlight.genres.length > 0 ? (
                  <Txt style={styles.heroMeta} numberOfLines={1}>
                    {spotlight.genres.slice(0, 2).join(" · ")}
                  </Txt>
                ) : null}
              </View>
              {spotlight.tagline || spotlight.description ? (
                <Txt style={styles.heroTag} numberOfLines={2}>
                  {spotlight.tagline || spotlight.description}
                </Txt>
              ) : null}
              <View style={styles.heroActions}>
                <ActionButton
                  label={
                    historyMap.get(spotlight.id) && !historyMap.get(spotlight.id)?.completed
                      ? `Continue · ${formatClock(historyMap.get(spotlight.id)?.watchedSeconds ?? 0)}`
                      : "Play Now"
                  }
                  onPress={() => openWatch(spotlight.id)}
                  icon={<Play size={15} color="#0a0a0a" fill="#0a0a0a" />}
                  style={styles.flexOne}
                />
                <ActionButton
                  label="Details"
                  onPress={() => openMovie(spotlight.id)}
                  variant="secondary"
                />
                <Pressable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    toggleSavedMovie(spotlight);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={savedIds.has(spotlight.id) ? "Remove from saved" : "Save movie"}
                  style={({ pressed }) => [
                    styles.saveSq,
                    savedIds.has(spotlight.id) && styles.saveSqOn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Bookmark
                    size={18}
                    color={savedIds.has(spotlight.id) ? colors.accent : colors.text2}
                    fill={savedIds.has(spotlight.id) ? colors.accent : "transparent"}
                  />
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeading
          title={selectedCode === "all" ? "Featured Movies" : (genreSections.find((s) => s.code === selectedCode)?.title ?? "Movies")}
          meta={`${activeMovies.length} films`}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRail}
          style={styles.bleedRail}
        >
          <Pressable
            onPress={() => setSelectedCode("all")}
            style={[styles.chip, selectedCode === "all" && styles.chipOn]}
          >
            <Txt style={[styles.chipText, selectedCode === "all" && styles.chipTextOn]}>All</Txt>
          </Pressable>
          {genreSections.map((sec) => {
            const on = selectedCode === sec.code;
            return (
              <Pressable
                key={sec.code}
                onPress={() => setSelectedCode(sec.code)}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Txt style={[styles.chipText, on && styles.chipTextOn]}>{sec.title}</Txt>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={[styles.topbar, { paddingTop: insets.top + 10 }]}>
        <View style={styles.brandRow}>
          <BrandMark size={26} />
          <Txt style={styles.brandName}>Flux</Txt>
        </View>
        <View style={styles.topRight}>
          <View style={styles.devicePill}>
            <View style={styles.deviceDot} />
            <Txt style={styles.deviceText}>ON-DEVICE</Txt>
          </View>
          <Pressable
            onPress={() => router.navigate("/(tabs)/search")}
            accessibilityRole="button"
            accessibilityLabel="Search movies"
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          >
            <Search size={20} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {loading && sections.length === 0 ? (
        <ScrollView contentContainerStyle={styles.skeletonWrap}>
          <Skeleton style={{ height: 210, borderRadius: 14 }} />
          <View style={styles.skeletonGrid}>
            {Array.from({ length: 9 }).map((_, idx) => (
              <Skeleton
                key={idx}
                style={{ width: cardWidth, aspectRatio: 2 / 3, borderRadius: 9 }}
              />
            ))}
          </View>
        </ScrollView>
      ) : error && sections.length === 0 ? (
        <ErrorState message={error} onRetry={() => void load({ refresh: true })} />
      ) : (
        <FlatList
          key={numCols}
          data={activeMovies}
          keyExtractor={(item) => String(item.id)}
          numColumns={numCols}
          ListHeaderComponent={renderHeader}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load({ refresh: true })}
              tintColor={colors.accent}
            />
          }
          renderItem={({ item }) => {
            const h = historyMap.get(item.id);
            const ratio =
              h && !h.completed && h.durationSeconds > 0 ? h.watchedSeconds / h.durationSeconds : 0;
            return (
              <View style={{ width: cardWidth }}>
                <PosterCard
                  movie={item}
                  saved={savedIds.has(item.id)}
                  progressRatio={ratio}
                  onPress={() => openMovie(item.id)}
                />
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topbar: {
    paddingHorizontal: gutter,
    paddingBottom: 10,
    backgroundColor: colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  brandName: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  topRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  devicePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderHover,
    backgroundColor: colors.bg3,
  },
  deviceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  deviceText: {
    fontFamily: mono,
    fontSize: 10,
    fontWeight: "600",
    color: colors.text2,
    letterSpacing: 0.4,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -8,
  },
  listContent: {
    paddingHorizontal: gutter,
    paddingBottom: 32,
  },
  section: {
    marginTop: 20,
  },
  bleedRail: {
    marginHorizontal: -gutter,
  },
  resumeRail: {
    paddingHorizontal: gutter,
    gap: 12,
  },
  resumeCard: {
    width: 244,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resumeThumb: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: colors.bg3,
    overflow: "hidden",
  },
  fillImg: {
    width: "100%",
    height: "100%",
  },
  resumeRm: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  resumeRmDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(10, 10, 10, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  resumePlayCircle: {
    position: "absolute",
    left: "50%",
    top: "50%",
    marginLeft: -20,
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(10, 10, 10, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 2,
  },
  resumeRemainingPill: {
    position: "absolute",
    right: 8,
    bottom: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "rgba(10, 10, 10, 0.84)",
  },
  resumeRemainingText: {
    fontFamily: mono,
    fontSize: 10,
    fontWeight: "600",
    color: "#ffffff",
  },
  progTrack: {
    height: 3,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  progFill: {
    height: "100%",
    backgroundColor: colors.accent,
  },
  resumeBody: {
    padding: 10,
  },
  resumeTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.text,
  },
  resumeSubRow: {
    marginTop: 3,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  resumeSub: {
    fontFamily: mono,
    fontSize: 10.5,
    color: colors.text2,
  },
  heroCard: {
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.borderHover,
  },
  heroArt: {
    width: "100%",
    aspectRatio: 16 / 10,
    backgroundColor: colors.bg3,
  },
  heroBadges: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    gap: 6,
  },
  pillBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: "rgba(10, 10, 10, 0.82)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
  },
  pillBadgeAccent: {
    borderColor: colors.accentBorder,
  },
  pillBadgeText: {
    fontFamily: mono,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: "#ffffff",
  },
  heroBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    marginTop: -34,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.4,
    lineHeight: 26,
  },
  heroMetaRow: {
    marginTop: 6,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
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
  heroMeta: {
    fontSize: 12,
    color: colors.text2,
  },
  heroTag: {
    marginTop: 6,
    fontSize: 12.5,
    color: colors.text2,
    lineHeight: 18,
  },
  heroActions: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  flexOne: {
    flex: 1,
  },
  saveSq: {
    width: 44,
    height: 44,
    borderRadius: radius,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.borderHover,
    alignItems: "center",
    justifyContent: "center",
  },
  saveSqOn: {
    backgroundColor: colors.accentDim,
    borderColor: colors.accentBorder,
  },
  chipRail: {
    paddingHorizontal: gutter,
    gap: 7,
    paddingBottom: 14,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderHover,
    backgroundColor: colors.bg2,
    alignItems: "center",
    justifyContent: "center",
  },
  chipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: "500",
    color: colors.text2,
  },
  chipTextOn: {
    color: "#0a0a0a",
    fontWeight: "700",
  },
  gridRow: {
    gap: 10,
    marginBottom: 14,
  },
  pressed: {
    opacity: 0.78,
  },
  skeletonWrap: {
    padding: gutter,
    gap: 18,
  },
  skeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
});
