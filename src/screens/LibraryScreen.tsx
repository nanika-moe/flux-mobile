import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { MessageCircle, Play } from "lucide-react-native";
import { type ReactElement, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatClock, formatRuntime } from "@/lib/format";
import { clearHistory, removeHistoryEntry, useHistory } from "@/lib/history-store";
import { LMSCRIPT_MEDIA_HEADERS } from "@/lib/lmscript";
import {
  QUALITY_OPTIONS,
  SUBTITLE_SIZE_OPTIONS,
  updatePrefs,
  usePrefs,
} from "@/lib/prefs-store";
import { toggleSavedMovie, useSavedMovies } from "@/lib/saved-store";
import { BrandMark } from "@/ui/BrandMark";
import { SectionHeading } from "@/ui/SectionHeading";
import { EmptyState } from "@/ui/States";
import { colors, gutter, mono, radius } from "@/ui/theme";
import { Txt } from "@/ui/Txt";

const DISCORD_URL = "https://discord.gg/R5xtRUZyK7";

type LibTab = "progress" | "saved" | "completed";

export function LibraryScreen(): ReactElement {
  const insets = useSafeAreaInsets();
  const history = useHistory();
  const saved = useSavedMovies();
  const prefs = usePrefs();
  const [tab, setTab] = useState<LibTab>("progress");

  const inProgress = history.filter((h) => !h.completed);
  const completed = history.filter((h) => h.completed);

  const confirmClear = () => {
    Alert.alert(
      "Clear watch history?",
      "This removes all watching and completed entries stored on this device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: () => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            clearHistory();
          },
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.topbar, { paddingTop: insets.top + 10 }]}>
        <View style={styles.brandRow}>
          <BrandMark size={26} />
          <Txt style={styles.brandName}>Library</Txt>
        </View>
        <View style={styles.devicePill}>
          <View style={styles.deviceDot} />
          <Txt style={styles.deviceText}>STORED ON THIS DEVICE</Txt>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.segRow}>
          {(
            [
              ["progress", `Watching (${inProgress.length})`],
              ["saved", `Saved (${saved.length})`],
              ["completed", `Done (${completed.length})`],
            ] as const
          ).map(([id, label]) => {
            const on = tab === id;
            return (
              <Pressable
                key={id}
                onPress={() => setTab(id)}
                style={[styles.segBtn, on && styles.segBtnOn]}
              >
                <Txt style={[styles.segText, on && styles.segTextOn]} numberOfLines={1}>
                  {label}
                </Txt>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.listSection}>
          {tab === "progress" ? (
            inProgress.length > 0 ? (
              inProgress.map((item) => {
                const pct = Math.min(
                  100,
                  Math.round((item.watchedSeconds / item.durationSeconds) * 100),
                );
                return (
                  <View key={item.movieId} style={styles.card}>
                    <Pressable
                      onPress={() =>
                        router.push({ pathname: "/watch/[id]", params: { id: String(item.movieId) } })
                      }
                      style={styles.thumbWide}
                    >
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
                      <View style={styles.progTrack}>
                        <View style={[styles.progFill, { width: `${pct}%` }]} />
                      </View>
                    </Pressable>
                    <View style={styles.cardInfo}>
                      <Txt style={styles.cardTitle} numberOfLines={1}>
                        {item.title}
                      </Txt>
                      <Txt style={styles.cardMeta} numberOfLines={1}>
                        {formatClock(item.watchedSeconds)} / {formatClock(item.durationSeconds)} ·{" "}
                        {item.quality}
                      </Txt>
                      <View style={styles.cardBtns}>
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: "/watch/[id]",
                              params: { id: String(item.movieId) },
                            })
                          }
                          style={styles.tinyAccent}
                        >
                          <Play size={12} color="#0a0a0a" fill="#0a0a0a" />
                          <Txt style={styles.tinyAccentText}>Resume</Txt>
                        </Pressable>
                        <Pressable
                          onPress={() => removeHistoryEntry(item.movieId)}
                          style={styles.tinyMuted}
                        >
                          <Txt style={styles.tinyMutedText}>Remove</Txt>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })
            ) : (
              <EmptyState
                title="Nothing in progress"
                message="Start a movie to track resume progress on this device."
              />
            )
          ) : tab === "saved" ? (
            saved.length > 0 ? (
              saved.map((item) => (
                <View key={item.id} style={styles.card}>
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: "/movie/[id]", params: { id: String(item.id) } })
                    }
                    style={styles.thumbPortrait}
                  >
                    {item.posterUrl ? (
                      <Image
                        source={{ uri: item.posterUrl, headers: LMSCRIPT_MEDIA_HEADERS }}
                        style={styles.fillImg}
                        contentFit="cover"
                      />
                    ) : null}
                  </Pressable>
                  <View style={styles.cardInfo}>
                    <Txt style={styles.cardTitle} numberOfLines={1}>
                      {item.title}
                    </Txt>
                    <Txt style={styles.cardMeta} numberOfLines={1}>
                      {[
                        item.year,
                        item.durationMinutes ? formatRuntime(item.durationMinutes) : null,
                        item.imdbRating ? `★ ${item.imdbRating.toFixed(1)}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Txt>
                    <View style={styles.cardBtns}>
                      <Pressable
                        onPress={() =>
                          router.push({ pathname: "/watch/[id]", params: { id: String(item.id) } })
                        }
                        style={styles.tinyAccent}
                      >
                        <Play size={12} color="#0a0a0a" fill="#0a0a0a" />
                        <Txt style={styles.tinyAccentText}>Play</Txt>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          router.push({ pathname: "/movie/[id]", params: { id: String(item.id) } })
                        }
                        style={styles.tinyPlain}
                      >
                        <Txt style={styles.tinyPlainText}>Details</Txt>
                      </Pressable>
                      <Pressable onPress={() => toggleSavedMovie(item)} style={styles.tinyMuted}>
                        <Txt style={styles.tinyMutedText}>Remove</Txt>
                      </Pressable>
                    </View>
                  </View>
                </View>
              ))
            ) : (
              <EmptyState
                title="No saved movies"
                message="Tap the bookmark icon on any movie to save it on this device."
              />
            )
          ) : completed.length > 0 ? (
            completed.map((item) => (
              <View key={item.movieId} style={styles.card}>
                <Pressable
                  onPress={() =>
                    router.push({ pathname: "/movie/[id]", params: { id: String(item.movieId) } })
                  }
                  style={styles.thumbWide}
                >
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
                </Pressable>
                <View style={styles.cardInfo}>
                  <Txt style={styles.cardTitle} numberOfLines={1}>
                    {item.title}
                  </Txt>
                  <Txt style={styles.cardMeta} numberOfLines={1}>
                    Watched · {formatRuntime(item.durationMinutes)} · {item.quality}
                  </Txt>
                  <View style={styles.cardBtns}>
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: "/watch/[id]",
                          params: { id: String(item.movieId), restart: "1" },
                        })
                      }
                      style={styles.tinyPlain}
                    >
                      <Play size={12} color={colors.text} fill={colors.text} />
                      <Txt style={styles.tinyPlainText}>Rewatch</Txt>
                    </Pressable>
                    <Pressable
                      onPress={() => removeHistoryEntry(item.movieId)}
                      style={styles.tinyMuted}
                    >
                      <Txt style={styles.tinyMutedText}>Remove</Txt>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))
          ) : (
            <EmptyState
              title="No completed movies yet"
              message="Movies you finish appear here automatically."
            />
          )}

          {history.length > 0 && tab !== "saved" ? (
            <Pressable onPress={confirmClear} style={styles.clearBtn}>
              <Txt style={styles.clearBtnText}>Clear watch history</Txt>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.section}>
          <SectionHeading title="Playback Preferences" />
          <View style={styles.prefsBox}>
            <View style={styles.prefRow}>
              <View style={styles.prefLabel}>
                <Txt style={styles.prefTitle}>Default quality</Txt>
                <Txt style={styles.prefSub}>Preferred HLS stream resolution</Txt>
              </View>
              <View style={styles.miniSeg}>
                {QUALITY_OPTIONS.map((q) => {
                  const on = prefs.defaultQuality === q;
                  return (
                    <Pressable
                      key={q}
                      onPress={() => updatePrefs({ defaultQuality: q })}
                      style={[styles.miniSegBtn, on && styles.miniSegBtnOn]}
                    >
                      <Txt style={[styles.miniSegText, on && styles.miniSegTextOn]}>{q}</Txt>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.prefRow}>
              <View style={styles.prefLabel}>
                <Txt style={styles.prefTitle}>English subtitles</Txt>
                <Txt style={styles.prefSub}>Load top English VTT track by default</Txt>
              </View>
              <Switch
                value={prefs.subtitlesEnabled}
                onValueChange={(value) => updatePrefs({ subtitlesEnabled: value })}
                trackColor={{ false: colors.raised, true: colors.accent }}
                thumbColor="#ffffff"
              />
            </View>

            <View style={styles.prefRow}>
              <View style={styles.prefLabel}>
                <Txt style={styles.prefTitle}>Subtitle size</Txt>
                <Txt style={styles.prefSub}>Caption text scale on the player</Txt>
              </View>
              <View style={styles.miniSeg}>
                {SUBTITLE_SIZE_OPTIONS.map((sz) => {
                  const on = prefs.subtitleSize === sz;
                  return (
                    <Pressable
                      key={sz}
                      onPress={() => updatePrefs({ subtitleSize: sz })}
                      style={[styles.miniSegBtn, on && styles.miniSegBtnOn]}
                    >
                      <Txt style={[styles.miniSegText, on && styles.miniSegTextOn]}>{sz}</Txt>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={[styles.prefRow, styles.prefRowLast]}>
              <View style={styles.prefLabel}>
                <Txt style={styles.prefTitle}>Auto-resume</Txt>
                <Txt style={styles.prefSub}>Jump to your last saved timestamp</Txt>
              </View>
              <Switch
                value={prefs.autoResume}
                onValueChange={(value) => updatePrefs({ autoResume: value })}
                trackColor={{ false: colors.raised, true: colors.accent }}
                thumbColor="#ffffff"
              />
            </View>
          </View>
        </View>

        {!prefs.discordDismissed ? (
          <View style={styles.section}>
            <View style={styles.discordCard}>
              <View style={styles.discordHead}>
                <View style={styles.discordIcon}>
                  <MessageCircle size={18} color="#ffffff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Txt style={styles.discordTitle}>Join us on Discord</Txt>
                  <Txt style={styles.discordSub}>nanika.moe community</Txt>
                </View>
              </View>
              <Txt style={styles.discordBody}>
                Get updates on new features, report bugs, and suggest what to build next.
              </Txt>
              <View style={styles.discordActions}>
                <Pressable
                  onPress={() => void WebBrowser.openBrowserAsync(DISCORD_URL)}
                  style={styles.discordBtn}
                >
                  <Txt style={styles.discordBtnText}>Join Discord</Txt>
                </Pressable>
                <Pressable
                  onPress={() => updatePrefs({ discordDismissed: true })}
                  style={styles.tinyPlain}
                >
                  <Txt style={styles.tinyPlainText}>Maybe later</Txt>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>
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
    paddingBottom: 12,
    backgroundColor: colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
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
    fontSize: 9.5,
    fontWeight: "600",
    color: colors.text2,
    letterSpacing: 0.3,
  },
  scrollContent: {
    padding: gutter,
    paddingBottom: 36,
  },
  segRow: {
    flexDirection: "row",
    gap: 6,
  },
  segBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  segBtnOn: {
    backgroundColor: "#ffffff",
    borderColor: "#ffffff",
  },
  segText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.text2,
  },
  segTextOn: {
    color: "#0a0a0a",
  },
  listSection: {
    marginTop: 16,
    gap: 10,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  thumbWide: {
    width: 104,
    aspectRatio: 16 / 9,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: colors.bg3,
  },
  thumbPortrait: {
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
  progTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  progFill: {
    height: "100%",
    backgroundColor: colors.accent,
  },
  cardInfo: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.text,
  },
  cardMeta: {
    marginTop: 3,
    fontFamily: mono,
    fontSize: 10.5,
    color: colors.text2,
  },
  cardBtns: {
    marginTop: 7,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tinyAccent: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: 7,
    backgroundColor: colors.accent,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  tinyAccentText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#0a0a0a",
  },
  tinyPlain: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: 7,
    backgroundColor: colors.bg3,
    borderWidth: 1,
    borderColor: colors.borderHover,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  tinyPlainText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: colors.text,
  },
  tinyMuted: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: 7,
    backgroundColor: colors.bg3,
    borderWidth: 1,
    borderColor: colors.borderHover,
    justifyContent: "center",
  },
  tinyMutedText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: colors.text3,
  },
  clearBtn: {
    alignSelf: "flex-end",
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.borderHover,
    justifyContent: "center",
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text3,
  },
  section: {
    marginTop: 22,
  },
  prefsBox: {
    borderRadius: 12,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  prefRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  prefRowLast: {
    borderBottomWidth: 0,
  },
  prefLabel: {
    flex: 1,
    minWidth: 0,
  },
  prefTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.text,
  },
  prefSub: {
    marginTop: 2,
    fontSize: 11.5,
    color: colors.text3,
  },
  miniSeg: {
    flexDirection: "row",
    gap: 4,
  },
  miniSegBtn: {
    minHeight: 32,
    paddingHorizontal: 8,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.borderHover,
    backgroundColor: colors.bg3,
    alignItems: "center",
    justifyContent: "center",
  },
  miniSegBtnOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  miniSegText: {
    fontFamily: mono,
    fontSize: 10.5,
    fontWeight: "600",
    color: colors.text2,
  },
  miniSegTextOn: {
    color: "#0a0a0a",
    fontWeight: "700",
  },
  discordCard: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: "#121420",
    borderWidth: 1,
    borderColor: "rgba(88, 101, 242, 0.38)",
    gap: 10,
  },
  discordHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  discordIcon: {
    width: 36,
    height: 36,
    borderRadius: radius,
    backgroundColor: colors.discord,
    alignItems: "center",
    justifyContent: "center",
  },
  discordTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.text,
  },
  discordSub: {
    fontFamily: mono,
    fontSize: 11,
    color: colors.text2,
    marginTop: 2,
  },
  discordBody: {
    fontSize: 12.5,
    color: colors.text2,
    lineHeight: 18,
  },
  discordActions: {
    flexDirection: "row",
    gap: 8,
  },
  discordBtn: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: colors.discord,
    alignItems: "center",
    justifyContent: "center",
  },
  discordBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#ffffff",
  },
});
