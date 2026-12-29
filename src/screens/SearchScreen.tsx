import { Image } from "expo-image";
import { router } from "expo-router";
import { Play, Search, X } from "lucide-react-native";
import { type ReactElement, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatRuntime } from "@/lib/format";
import {
  fetchHomeSections,
  LMSCRIPT_MEDIA_HEADERS,
  type MovieCard,
  type MovieHomeSection,
  type MovieSort,
  searchMovies,
} from "@/lib/lmscript";
import { addRecentSearch, removeRecentSearch, usePrefs } from "@/lib/prefs-store";
import { SectionHeading } from "@/ui/SectionHeading";
import { ActionButton, EmptyState, ErrorState } from "@/ui/States";
import { colors, gutter, mono, radius } from "@/ui/theme";
import { Txt } from "@/ui/Txt";

const SORTS: { id: MovieSort; label: string }[] = [
  { id: "-year", label: "Newest" },
  { id: "-imdb_rating", label: "Top Rated" },
  { id: "-views", label: "Most Viewed" },
];

export function SearchScreen(): ReactElement {
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState<MovieSort>("-year");
  const [selectedGenre, setSelectedGenre] = useState<MovieHomeSection | null>(null);
  const [genreSections, setGenreSections] = useState<MovieHomeSection[]>([]);

  const [searchState, setSearchState] = useState<{
    key: string;
    items: MovieCard[];
    totalCount: number | null;
    page: number;
    hasMore: boolean;
    loading: boolean;
    error: string | null;
  }>({
    key: "",
    items: [],
    totalCount: null,
    page: 1,
    hasMore: false,
    loading: false,
    error: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);

  const searchKey = debounced ? `${debounced}|${sort}` : "";

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    void fetchHomeSections()
      .then((sections) => {
        if (!active) return;
        setGenreSections(
          sections.filter((s) => s.code !== "featured_movies" && s.code !== "latest_movies_added"),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!debounced) return;
    const controller = new AbortController();
    const key = `${debounced}|${sort}`;

    void searchMovies(debounced, sort, 1, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        const pageCount = res.pageInfo?.pageCount ?? 1;
        setSearchState({
          key,
          items: res.items,
          totalCount: res.pageInfo?.totalCount ?? res.items.length,
          page: 1,
          hasMore: pageCount > 1,
          loading: false,
          error: null,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setSearchState({
          key,
          items: [],
          totalCount: null,
          page: 1,
          hasMore: false,
          loading: false,
          error: err instanceof Error ? err.message : "Search failed.",
        });
      });

    return () => controller.abort();
  }, [debounced, sort]);

  const isCurrentSearch = searchKey !== "" && searchState.key === searchKey;
  const loading = searchKey !== "" && !isCurrentSearch;
  const results = isCurrentSearch ? searchState.items : [];
  const totalCount = isCurrentSearch ? searchState.totalCount : null;
  const hasMore = isCurrentSearch ? searchState.hasMore : false;
  const error = isCurrentSearch ? searchState.error : null;

  const loadMore = async () => {
    if (!debounced || loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = searchState.page + 1;
    try {
      const res = await searchMovies(debounced, sort, nextPage);
      const pageCount = res.pageInfo?.pageCount ?? nextPage;
      setSearchState((prev) => {
        const seen = new Set(prev.items.map((m) => m.id));
        return {
          ...prev,
          items: [...prev.items, ...res.items.filter((m) => !seen.has(m.id))],
          page: nextPage,
          hasMore: nextPage < pageCount,
        };
      });
    } catch {
      // Keep existing results on load-more failure.
    } finally {
      setLoadingMore(false);
    }
  };

  const openMovie = (movieId: number) => {
    if (debounced) addRecentSearch(debounced);
    router.push({ pathname: "/movie/[id]", params: { id: String(movieId) } });
  };

  const openWatch = (movieId: number) => {
    if (debounced) addRecentSearch(debounced);
    router.push({ pathname: "/watch/[id]", params: { id: String(movieId) } });
  };

  const activeItems = debounced ? results : (selectedGenre?.items ?? []);
  const showResults = Boolean(debounced || selectedGenre);

  return (
    <View style={styles.container}>
      <View style={[styles.searchBarWrap, { paddingTop: insets.top + 10 }]}>
        <View style={styles.searchBox}>
          <Search size={18} color={colors.text3} />
          <TextInput
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              if (text.trim()) setSelectedGenre(null);
            }}
            onSubmitEditing={() => {
              if (query.trim()) addRecentSearch(query.trim());
            }}
            placeholder="Search movies..."
            placeholderTextColor={colors.text3}
            returnKeyType="search"
            autoCorrect={false}
            style={styles.input}
            accessibilityLabel="Search movies"
          />
          {loading ? (
            <ActivityIndicator size="small" color={colors.accent} style={styles.spin} />
          ) : query.length > 0 ? (
            <Pressable
              onPress={() => setQuery("")}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              style={styles.clearBtn}
            >
              <X size={16} color={colors.text2} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.sortBar}>
          {SORTS.map((item) => {
            const on = sort === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setSort(item.id)}
                style={[styles.sortPill, on && styles.sortPillOn]}
              >
                <Txt style={[styles.sortText, on && styles.sortTextOn]}>{item.label}</Txt>
              </Pressable>
            );
          })}
        </View>
      </View>

      {!showResults ? (
        <ScrollView contentContainerStyle={styles.browseContent} keyboardShouldPersistTaps="handled">
          {prefs.recentSearches.length > 0 ? (
            <View style={styles.section}>
              <SectionHeading title="Recent Searches" />
              <View style={styles.recentWrap}>
                {prefs.recentSearches.map((term) => (
                  <View key={term} style={styles.recentChip}>
                    <Pressable onPress={() => setQuery(term)} style={styles.recentTxtBtn}>
                      <Txt style={styles.recentTxt}>{term}</Txt>
                    </Pressable>
                    <Pressable
                      onPress={() => removeRecentSearch(term)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${term}`}
                      style={styles.recentDelBtn}
                    >
                      <X size={13} color={colors.text3} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.section}>
            <SectionHeading title="Browse by Genre" meta={`${genreSections.length} genres`} />
            <View style={styles.genreGrid}>
              {genreSections.map((sec) => (
                <Pressable
                  key={sec.code}
                  onPress={() => setSelectedGenre(sec)}
                  style={({ pressed }) => [styles.genreTile, pressed && styles.pressed]}
                >
                  <Txt style={styles.genreName} numberOfLines={1}>
                    {sec.title}
                  </Txt>
                  <Txt style={styles.genreCount}>{sec.items.length}</Txt>
                </Pressable>
              ))}
            </View>
          </View>
        </ScrollView>
      ) : error ? (
        <ErrorState message={error} onRetry={() => setDebounced(query.trim())} />
      ) : (
        <FlatList
          data={activeItems}
          keyExtractor={(item) => String(item.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.resultsContent}
          ListHeaderComponent={
            <SectionHeading
              title={selectedGenre && !debounced ? selectedGenre.title : "Search Results"}
              right={
                <View style={styles.headRight}>
                  <Txt style={styles.countText}>
                    {debounced ? (totalCount ?? activeItems.length) : activeItems.length} movies
                  </Txt>
                  {selectedGenre && !debounced ? (
                    <Pressable
                      onPress={() => setSelectedGenre(null)}
                      style={styles.clearGenrePill}
                    >
                      <Txt style={styles.clearGenreText}>Clear ×</Txt>
                    </Pressable>
                  ) : null}
                </View>
              }
            />
          }
          ListEmptyComponent={
            loading ? undefined : (
              <EmptyState
                title="No movies found"
                message="Try another title or switch the sort order."
                actionLabel="Clear search"
                onAction={() => {
                  setQuery("");
                  setSelectedGenre(null);
                }}
              />
            )
          }
          ListFooterComponent={
            hasMore && debounced ? (
              <ActionButton
                label="Load more movies"
                onPress={() => void loadMore()}
                variant="secondary"
                busy={loadingMore}
                style={styles.loadMoreBtn}
              />
            ) : undefined
          }
          renderItem={({ item }) => (
            <View style={styles.resultRow}>
              <Pressable onPress={() => openMovie(item.id)} style={styles.resultThumb}>
                {item.posterUrl ? (
                  <Image
                    source={{ uri: item.posterUrl, headers: LMSCRIPT_MEDIA_HEADERS }}
                    style={styles.fillImg}
                    contentFit="cover"
                  />
                ) : null}
              </Pressable>
              <Pressable onPress={() => openMovie(item.id)} style={styles.resultInfo}>
                <Txt style={styles.resultTitle} numberOfLines={1}>
                  {item.title}
                </Txt>
                <Txt style={styles.resultSub} numberOfLines={1}>
                  {[
                    item.year,
                    item.durationMinutes ? formatRuntime(item.durationMinutes) : null,
                    item.imdbRating ? `★ ${item.imdbRating.toFixed(1)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Txt>
                {item.genres.length > 0 ? (
                  <Txt style={styles.resultGenres} numberOfLines={1}>
                    {item.genres.join(" · ")}
                  </Txt>
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => openWatch(item.id)}
                accessibilityRole="button"
                accessibilityLabel={`Play ${item.title}`}
                style={({ pressed }) => [styles.playIconBtn, pressed && styles.pressed]}
              >
                <Play size={18} color={colors.accent} fill={colors.accent} />
              </Pressable>
            </View>
          )}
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
  searchBarWrap: {
    paddingHorizontal: gutter,
    paddingBottom: 12,
    backgroundColor: colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 46,
    paddingLeft: 13,
    paddingRight: 6,
    borderRadius: 12,
    backgroundColor: colors.bg3,
    borderWidth: 1,
    borderColor: colors.borderHover,
    gap: 9,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    paddingVertical: 10,
  },
  spin: {
    marginRight: 10,
  },
  clearBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  sortBar: {
    marginTop: 10,
    flexDirection: "row",
    gap: 6,
  },
  sortPill: {
    flex: 1,
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg2,
    alignItems: "center",
    justifyContent: "center",
  },
  sortPillOn: {
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentDim,
  },
  sortText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text2,
  },
  sortTextOn: {
    color: colors.accent,
  },
  browseContent: {
    paddingHorizontal: gutter,
    paddingBottom: 32,
  },
  section: {
    marginTop: 20,
  },
  recentWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  recentChip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderHover,
    backgroundColor: colors.bg2,
    overflow: "hidden",
  },
  recentTxtBtn: {
    minHeight: 38,
    paddingLeft: 12,
    paddingRight: 6,
    justifyContent: "center",
  },
  recentTxt: {
    fontSize: 12.5,
    color: colors.text,
  },
  recentDelBtn: {
    width: 34,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  genreGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
  },
  genreTile: {
    width: "48.4%",
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  genreName: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
    flexShrink: 1,
  },
  genreCount: {
    fontFamily: mono,
    fontSize: 11,
    color: colors.text3,
  },
  resultsContent: {
    padding: gutter,
    paddingBottom: 32,
    gap: 10,
  },
  headRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  countText: {
    fontFamily: mono,
    fontSize: 11,
    color: colors.text3,
  },
  clearGenrePill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentDim,
  },
  clearGenreText: {
    fontFamily: mono,
    fontSize: 10.5,
    fontWeight: "600",
    color: colors.accent,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 9,
    borderRadius: 12,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resultThumb: {
    width: 54,
    aspectRatio: 2 / 3,
    borderRadius: 7,
    overflow: "hidden",
    backgroundColor: colors.bg3,
  },
  fillImg: {
    width: "100%",
    height: "100%",
  },
  resultInfo: {
    flex: 1,
    minWidth: 0,
  },
  resultTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
  resultSub: {
    marginTop: 3,
    fontFamily: mono,
    fontSize: 11,
    color: colors.text2,
  },
  resultGenres: {
    marginTop: 4,
    fontSize: 11.5,
    color: colors.text3,
  },
  playIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  loadMoreBtn: {
    marginTop: 8,
  },
  pressed: {
    opacity: 0.76,
  },
});
