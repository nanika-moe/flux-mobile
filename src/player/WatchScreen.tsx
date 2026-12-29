import * as Haptics from "expo-haptics";
import { useKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { useVideoPlayer, type VideoPlayer, VideoView } from "expo-video";
import {
  ArrowLeft,
  Bookmark,
  Captions,
  Check,
  ChevronLeft,
  Gauge,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react-native";
import { type ReactElement, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureDetector, useTapGesture } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatClock, getInitials } from "@/lib/format";
import { getHistoryEntry, recordProgress } from "@/lib/history-store";
import {
  fetchMovieDetail,
  fetchSubtitleText,
  type MovieDetail,
  type MovieStreamVariant,
} from "@/lib/lmscript";
import {
  getPrefs,
  type PlaybackRatePref,
  RATE_OPTIONS,
  updatePrefs,
  usePrefs,
} from "@/lib/prefs-store";
import { toggleSavedMovie, useSavedMovies } from "@/lib/saved-store";
import { parseVtt, type VttCue } from "@/lib/vtt";
import { SectionHeading } from "@/ui/SectionHeading";
import { Sheet } from "@/ui/Sheet";
import { ActionButton, ErrorState } from "@/ui/States";
import { colors, gutter, mono, radius } from "@/ui/theme";
import { Txt } from "@/ui/Txt";
import { SeekBar } from "./SeekBar";
import { Subtitles } from "./Subtitles";

type SheetKind = null | "quality" | "subtitles" | "speed";

function pickVariant(
  streams: MovieStreamVariant[],
  preferredLabel: string,
): MovieStreamVariant | null {
  if (streams.length === 0) return null;
  return streams.find((s) => s.label === preferredLabel) ?? streams[0];
}

function setPlayerRate(player: VideoPlayer, nextRate: number) {
  const wasPaused = !player.playing;
  player.playbackRate = nextRate;
  // Setting playbackRate on iOS can auto-start a paused player.
  if (wasPaused) player.pause();
}

function setPlayerMuted(player: VideoPlayer, nextMuted: boolean) {
  player.muted = nextMuted;
}

function setPlayerTime(player: VideoPlayer, seconds: number) {
  player.currentTime = seconds;
}

async function replacePlayerStream(
  player: VideoPlayer,
  variant: MovieStreamVariant,
  opts: { seekSeconds: number; muted: boolean; rate: number },
) {
  await player.replaceAsync({
    uri: variant.url,
    contentType: "hls",
  });
  player.muted = opts.muted;
  player.playbackRate = opts.rate;
  if (opts.seekSeconds > 0) {
    player.currentTime = opts.seekSeconds;
  }
  player.play();
}

export function WatchScreen({
  movieId,
  restart = false,
}: {
  movieId: number;
  restart?: boolean;
}): ReactElement {
  useKeepAwake();

  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const prefs = usePrefs();
  const saved = useSavedMovies();

  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [quality, setQuality] = useState<string>(prefs.defaultQuality);
  const [subtitleId, setSubtitleId] = useState<string | null>(null);
  const [cueCache, setCueCache] = useState<{ id: string; cues: VttCue[] }>({ id: "", cues: [] });
  const [rate, setRate] = useState<PlaybackRatePref>(prefs.playbackRate);
  const [muted, setMuted] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [refreshingStream, setRefreshingStream] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [hudVisible, setHudVisible] = useState(true);
  const [scrubbing, setScrubbing] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [burst, setBurst] = useState<{ side: "left" | "right"; delta: number } | null>(null);

  const pendingSeekRef = useRef(0);
  const lastSavedRef = useRef(0);
  const lastTapRef = useRef<{ side: "left" | "right"; at: number } | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapshotRef = useRef<{
    movie: MovieDetail | null;
    time: number;
    duration: number;
    quality: string;
    subtitleId: string | null;
    muted: boolean;
    rate: PlaybackRatePref;
  }>({
    movie: null,
    time: 0,
    duration: 0,
    quality: prefs.defaultQuality,
    subtitleId: null,
    muted: false,
    rate: prefs.playbackRate,
  });

  useEffect(() => {
    snapshotRef.current = { movie, time, duration, quality, subtitleId, muted, rate };
  }, [movie, time, duration, quality, subtitleId, muted, rate]);

  const player = useVideoPlayer(null, (p) => {
    p.timeUpdateEventInterval = 0.25;
    p.audioMixingMode = "doNotMix";
    p.preservesPitch = true;
    p.staysActiveInBackground = false;
  });

  const saveCurrentProgress = () => {
    const snap = snapshotRef.current;
    const dur = snap.duration || (snap.movie?.durationMinutes ? snap.movie.durationMinutes * 60 : 0);
    if (!snap.movie || dur <= 0) return;
    recordProgress({
      movieId: snap.movie.id,
      title: snap.movie.title,
      year: snap.movie.year,
      posterUrl: snap.movie.posterUrl,
      backdropUrl: snap.movie.backdropUrl,
      durationMinutes: snap.movie.durationMinutes,
      imdbRating: snap.movie.imdbRating,
      watchedSeconds: snap.time,
      durationSeconds: dur,
      quality: snap.quality,
      subtitleId: snap.subtitleId,
    });
  };

  const startVariant = async (variant: MovieStreamVariant, seekSeconds: number) => {
    setBuffering(true);
    setStreamError(null);
    pendingSeekRef.current = seekSeconds;
    try {
      await replacePlayerStream(player, variant, {
        seekSeconds,
        muted: snapshotRef.current.muted,
        rate: snapshotRef.current.rate,
      });
    } catch (err) {
      setBuffering(false);
      setStreamError(
        err instanceof Error ? err.message : "Stream link expired or failed to start.",
      );
    }
  };

  const refreshMovieStream = async (preserveTime: boolean) => {
    setRefreshingStream(true);
    setError(null);
    setStreamError(null);
    try {
      const detail = await fetchMovieDetail(movieId, { refresh: true });
      setMovie(detail);
      const targetQuality = preserveTime ? snapshotRef.current.quality : getPrefs().defaultQuality;
      const chosen = pickVariant(detail.streams, targetQuality);
      if (!chosen) {
        setStreamError("No playable HLS stream was returned for this movie.");
        return;
      }
      setQuality(chosen.label);
      const targetSeconds = preserveTime ? snapshotRef.current.time : 0;
      await startVariant(chosen, targetSeconds);
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : "Could not refresh stream link.");
    } finally {
      setRefreshingStream(false);
      setLoading(false);
    }
  };

  // Initial movie & stream load.
  useEffect(() => {
    let active = true;
    const initialPrefs = getPrefs();

    void fetchMovieDetail(movieId)
      .then(async (detail) => {
        if (!active) return;
        setMovie(detail);
        setLoading(false);

        const entry = getHistoryEntry(movieId);
        const fallbackDur = detail.durationMinutes ? detail.durationMinutes * 60 : 7200;
        setDuration(entry?.durationSeconds || fallbackDur);

        const chosen = pickVariant(detail.streams, entry?.quality ?? initialPrefs.defaultQuality);
        const subChoice = initialPrefs.subtitlesEnabled
          ? entry?.subtitleId !== undefined
            ? entry.subtitleId
            : (detail.subtitles[0]?.id ?? null)
          : null;
        setSubtitleId(subChoice);

        if (!chosen) {
          setBuffering(false);
          setStreamError("No playable HLS stream was returned for this movie.");
          return;
        }

        setQuality(chosen.label);
        const startSeconds = restart
          ? 0
          : entry && !entry.completed && initialPrefs.autoResume
            ? entry.watchedSeconds
            : 0;
        setTime(startSeconds);
        pendingSeekRef.current = startSeconds;
        try {
          await replacePlayerStream(player, chosen, {
            seekSeconds: startSeconds,
            muted: false,
            rate: initialPrefs.playbackRate,
          });
        } catch (err) {
          if (!active) return;
          setBuffering(false);
          setStreamError(
            err instanceof Error ? err.message : "Stream link expired or failed to start.",
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoading(false);
        setError(err instanceof Error ? err.message : "Could not load movie stream.");
      });

    return () => {
      active = false;
      saveCurrentProgress();
      void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(
        () => {},
      );
    };
  }, [movieId, player, restart]);

  // Subscribe to expo-video events and app backgrounding.
  useEffect(() => {
    const subs = [
      player.addListener("playingChange", ({ isPlaying }) => {
        setPlaying(isPlaying);
        if (!isPlaying) saveCurrentProgress();
      }),
      player.addListener("statusChange", ({ status, error: playerErr }) => {
        if (status === "loading") {
          setBuffering(true);
        } else if (status === "readyToPlay") {
          setBuffering(false);
          setStreamError(null);
          if (player.duration > 0) setDuration(player.duration);
          if (pendingSeekRef.current > 0) {
            setPlayerTime(player, pendingSeekRef.current);
            pendingSeekRef.current = 0;
          }
        } else if (status === "error") {
          setBuffering(false);
          const rawMsg = playerErr?.message || "";
          const isHashReject = rawMsg.includes("400") || rawMsg.includes("-16845");
          setStreamError(
            isHashReject
              ? "Stream rejected (HTTP 400). This happens when the video player uses a different IP than the API (such as Private Relay, VPN, or Wi-Fi Assist)."
              : rawMsg || "Stream link expired (6h TTL). Refresh to resume.",
          );
        }
      }),
      player.addListener("timeUpdate", ({ currentTime }) => {
        setTime(currentTime);
        if (player.duration > 0) setDuration(player.duration);
        const now = Date.now();
        if (now - lastSavedRef.current >= 10_000) {
          lastSavedRef.current = now;
          saveCurrentProgress();
        }
      }),
      player.addListener("sourceLoad", ({ duration: srcDuration }) => {
        if (srcDuration > 0) setDuration(srcDuration);
      }),
    ];

    const appSub = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        saveCurrentProgress();
      }
    });

    return () => {
      for (const s of subs) s.remove();
      appSub.remove();
    };
  }, [player]);

  // Fetch & parse active VTT track.
  useEffect(() => {
    if (!movie || !subtitleId) return;
    const track = movie.subtitles.find((s) => s.id === subtitleId);
    if (!track) return;
    const controller = new AbortController();
    void fetchSubtitleText(track.url, controller.signal)
      .then((text) => {
        if (!controller.signal.aborted) {
          setCueCache({ id: subtitleId, cues: parseVtt(text) });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCueCache({ id: subtitleId, cues: [] });
        }
      });
    return () => controller.abort();
  }, [movie, subtitleId]);

  // Auto-hide HUD after 4 seconds while playing.
  useEffect(() => {
    if (!hudVisible || !playing || scrubbing || sheet !== null || streamError) return;
    const timer = setTimeout(() => setHudVisible(false), 4000);
    return () => clearTimeout(timer);
  }, [hudVisible, playing, scrubbing, sheet, streamError]);

  const toggleFullScreen = () => {
    const next = !fullScreen;
    setFullScreen(next);
    void ScreenOrientation.lockAsync(
      next
        ? ScreenOrientation.OrientationLock.LANDSCAPE
        : ScreenOrientation.OrientationLock.PORTRAIT_UP,
    ).catch(() => {});
  };

  const seekBy = (delta: number, side?: "left" | "right") => {
    const maxSec = Math.max(0, duration - 1);
    const target = Math.min(maxSec, Math.max(0, time + delta));
    setPlayerTime(player, target);
    setTime(target);
    if (side) {
      void Haptics.selectionAsync();
      setBurst((prev) => ({
        side,
        delta: prev && prev.side === side ? prev.delta + Math.abs(delta) : Math.abs(delta),
      }));
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      burstTimerRef.current = setTimeout(() => setBurst(null), 650);
    }
  };

  const isPortraitWindow = win.height >= win.width;
  const rotatedFallback = fullScreen && isPortraitWindow;
  const stageWidth = fullScreen ? (rotatedFallback ? win.height : win.width) : win.width;
  const stageHeight = fullScreen
    ? rotatedFallback
      ? win.width
      : win.height
    : Math.round(win.width * (10 / 16));

  const tapGesture = useTapGesture({
    runOnJS: true,
    maxDistance: 16,
    onActivate: (e) => {
      if (streamError) return;
      const x = e.x;
      if (x < stageWidth * 0.34 || x > stageWidth * 0.66) {
        const side: "left" | "right" = x < stageWidth * 0.34 ? "left" : "right";
        const now = Date.now();
        if (
          lastTapRef.current &&
          lastTapRef.current.side === side &&
          now - lastTapRef.current.at < 320
        ) {
          if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
          seekBy(side === "left" ? -10 : 10, side);
          lastTapRef.current = { side, at: now };
        } else {
          lastTapRef.current = { side, at: now };
          if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = setTimeout(() => setHudVisible((v) => !v), 280);
        }
      } else {
        setHudVisible((v) => !v);
      }
    },
  });

  const BackIcon = Platform.OS === "android" ? ArrowLeft : ChevronLeft;
  const isSaved = movie ? saved.some((m) => m.id === movie.id) : false;
  const activeTrack = movie?.subtitles.find((s) => s.id === subtitleId) ?? null;
  const activeCues = subtitleId && cueCache.id === subtitleId ? cueCache.cues : [];

  const goBack = () => {
    saveCurrentProgress();
    if (fullScreen) {
      toggleFullScreen();
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };

  if (loading && !movie) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Txt style={styles.loadingText}>Preparing HLS stream…</Txt>
      </View>
    );
  }

  if (error || !movie) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={goBack} style={[styles.iconBtn, { marginLeft: 10 }]}>
          <BackIcon size={22} color="#ffffff" />
        </Pressable>
        <ErrorState
          message={error ?? "Could not load movie."}
          onRetry={() => void refreshMovieStream(false)}
        />
      </View>
    );
  }

  const stageStyle = rotatedFallback
    ? {
        position: "absolute" as const,
        top: (win.height - win.width) / 2,
        left: (win.width - win.height) / 2,
        width: win.height,
        height: win.width,
        transform: [{ rotate: "90deg" }],
        zIndex: 50,
      }
    : fullScreen
      ? {
          position: "absolute" as const,
          top: 0,
          left: 0,
          width: win.width,
          height: win.height,
          zIndex: 50,
        }
      : {
          width: stageWidth,
          height: stageHeight,
        };

  return (
    <View style={styles.container}>
      {!fullScreen ? (
        <View style={[styles.topbar, { paddingTop: insets.top + 6 }]}>
          <Pressable onPress={goBack} accessibilityLabel="Back" style={styles.iconBtn}>
            <BackIcon size={22} color="#ffffff" />
          </Pressable>
          <View style={styles.topTitleWrap}>
            <Txt style={styles.topTitle} numberOfLines={1}>
              {movie.title}
            </Txt>
            <Txt style={styles.topSub} numberOfLines={1}>
              {[movie.year, `${quality} HLS`, activeTrack ? "EN VTT" : "CC Off"]
                .filter(Boolean)
                .join(" · ")}
            </Txt>
          </View>
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              toggleSavedMovie(movie);
            }}
            accessibilityLabel={isSaved ? "Remove from saved" : "Save movie"}
            style={styles.iconBtn}
          >
            <Bookmark
              size={19}
              color={isSaved ? colors.accent : "#ffffff"}
              fill={isSaved ? colors.accent : "transparent"}
            />
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.stage, stageStyle]}>
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          nativeControls={false}
          contentFit="contain"
          allowsPictureInPicture
          startsPictureInPictureAutomatically
          allowsVideoFrameAnalysis={false}
        />

        <GestureDetector gesture={tapGesture}>
          <View style={StyleSheet.absoluteFill} />
        </GestureDetector>

        {burst ? (
          <View
            pointerEvents="none"
            style={[styles.burstPill, burst.side === "left" ? styles.burstLeft : styles.burstRight]}
          >
            <Txt style={styles.burstText}>
              {burst.side === "left" ? `« ${burst.delta}s` : `${burst.delta}s »`}
            </Txt>
          </View>
        ) : null}

        <Subtitles
          cues={activeCues}
          time={time}
          playing={playing}
          playbackRate={rate}
          size={prefs.subtitleSize}
          stageHeight={stageHeight}
          bottomInset={hudVisible ? 74 : 16}
        />

        {buffering && !streamError ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.bufferOverlay]}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : null}

        {hudVisible && !streamError ? (
          <View
            pointerEvents="box-none"
            style={[
              StyleSheet.absoluteFill,
              styles.hud,
              fullScreen && {
                paddingHorizontal: Math.max(18, insets.top, insets.bottom),
                paddingVertical: 14,
              },
            ]}
          >
            <View style={styles.hudTop}>
              {fullScreen ? (
                <Pressable onPress={toggleFullScreen} style={styles.hudPill}>
                  <BackIcon size={16} color="#ffffff" />
                  <Txt style={styles.hudPillText} numberOfLines={1}>
                    {movie.title}
                  </Txt>
                </Pressable>
              ) : (
                <View style={styles.hudBadge}>
                  <View style={styles.hudDot} />
                  <Txt style={styles.hudPillText}>
                    {quality} · {rate}×
                  </Txt>
                </View>
              )}

              <View style={styles.hudGroup}>
                <Pressable
                  onPress={() => {
                    const next = !muted;
                    setMuted(next);
                    setPlayerMuted(player, next);
                  }}
                  accessibilityLabel={muted ? "Unmute" : "Mute"}
                  style={styles.hudIconPill}
                >
                  {muted ? (
                    <VolumeX size={16} color="#ffffff" />
                  ) : (
                    <Volume2 size={16} color="#ffffff" />
                  )}
                </Pressable>
                <Pressable
                  onPress={toggleFullScreen}
                  accessibilityLabel={fullScreen ? "Exit fullscreen" : "Enter fullscreen"}
                  style={styles.hudIconPill}
                >
                  {fullScreen ? (
                    <Minimize2 size={16} color="#ffffff" />
                  ) : (
                    <Maximize2 size={16} color="#ffffff" />
                  )}
                </Pressable>
              </View>
            </View>

            {!scrubbing ? (
              <View style={styles.hudCenter} pointerEvents="box-none">
                <Pressable
                  onPress={() => seekBy(-10, "left")}
                  accessibilityLabel="Seek back 10 seconds"
                  style={styles.skipCircle}
                >
                  <Txt style={styles.skipText}>-10</Txt>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (playing) player.pause();
                    else player.play();
                  }}
                  accessibilityLabel={playing ? "Pause" : "Play"}
                  style={styles.playCircle}
                >
                  {playing ? (
                    <Pause size={22} color="#0a0a0a" fill="#0a0a0a" />
                  ) : (
                    <Play size={22} color="#0a0a0a" fill="#0a0a0a" />
                  )}
                </Pressable>
                <Pressable
                  onPress={() => seekBy(10, "right")}
                  accessibilityLabel="Seek forward 10 seconds"
                  style={styles.skipCircle}
                >
                  <Txt style={styles.skipText}>+10</Txt>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.hudBottom}>
              <View style={styles.scrubRow}>
                <Txt style={styles.timecode}>{formatClock(time)}</Txt>
                <SeekBar
                  time={time}
                  duration={duration}
                  onSeek={(sec) => {
                    setPlayerTime(player, sec);
                    setTime(sec);
                  }}
                  onScrubChange={setScrubbing}
                />
                <Txt style={[styles.timecode, styles.timecodeEnd]}>{formatClock(duration)}</Txt>
              </View>
              <View style={styles.hudControls}>
                <View style={styles.hudGroup}>
                  <Pressable
                    onPress={() => setSheet("quality")}
                    style={[styles.hudPill, styles.hudPillOn]}
                  >
                    <SlidersHorizontal size={13} color={colors.accent} />
                    <Txt style={[styles.hudPillText, { color: colors.accent }]}>{quality}</Txt>
                  </Pressable>
                  <Pressable
                    onPress={() => setSheet("subtitles")}
                    style={[styles.hudPill, activeTrack && styles.hudPillOn]}
                  >
                    <Captions size={14} color={activeTrack ? colors.accent : "#ffffff"} />
                    <Txt
                      style={[
                        styles.hudPillText,
                        activeTrack ? { color: colors.accent } : undefined,
                      ]}
                    >
                      {activeTrack ? "EN" : "Off"}
                    </Txt>
                  </Pressable>
                  <Pressable
                    onPress={() => setSheet("speed")}
                    style={[styles.hudPill, rate !== 1 && styles.hudPillOn]}
                  >
                    <Txt style={[styles.hudPillText, rate !== 1 && { color: colors.accent }]}>
                      {rate}×
                    </Txt>
                  </Pressable>
                </View>
                <Pressable onPress={toggleFullScreen} style={styles.hudPill}>
                  <Txt style={styles.hudPillText}>{fullScreen ? "Portrait" : "Full"}</Txt>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}

        {streamError ? (
          <View style={[StyleSheet.absoluteFill, styles.expiredOverlay]}>
            <Txt style={styles.expiredTitle}>Stream link expired or unavailable</Txt>
            <Txt style={styles.expiredSub}>{streamError}</Txt>
            <ActionButton
              label={refreshingStream ? "Refreshing…" : "Refresh stream"}
              onPress={() => void refreshMovieStream(true)}
              variant="accent"
              busy={refreshingStream}
              icon={<RefreshCw size={15} color="#0a0a0a" />}
            />
          </View>
        ) : null}
      </View>

      {!fullScreen ? (
        <ScrollView
          contentContainerStyle={[
            styles.below,
            { paddingBottom: Math.max(28, insets.bottom + 20) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.actionStrip}>
            <Pressable
              onPress={() => setSheet("quality")}
              style={[styles.paction, styles.pactionOn]}
            >
              <SlidersHorizontal size={17} color={colors.accent} />
              <Txt style={[styles.pactionLabel, { color: colors.accent }]}>{quality}</Txt>
            </Pressable>
            <Pressable
              onPress={() => setSheet("subtitles")}
              style={[styles.paction, activeTrack && styles.pactionOn]}
            >
              <Captions size={18} color={activeTrack ? colors.accent : colors.text2} />
              <Txt
                style={[styles.pactionLabel, activeTrack ? { color: colors.accent } : undefined]}
              >
                {activeTrack ? "English" : "CC Off"}
              </Txt>
            </Pressable>
            <Pressable
              onPress={() => setSheet("speed")}
              style={[styles.paction, rate !== 1 && styles.pactionOn]}
            >
              <Gauge size={18} color={rate !== 1 ? colors.accent : colors.text2} />
              <Txt style={[styles.pactionLabel, rate !== 1 && { color: colors.accent }]}>
                {rate}×
              </Txt>
            </Pressable>
            <Pressable onPress={toggleFullScreen} style={styles.paction}>
              <Maximize2 size={17} color={colors.text2} />
              <Txt style={styles.pactionLabel}>Landscape</Txt>
            </Pressable>
          </View>

          <View style={styles.ttlCard}>
            <View style={{ flex: 1 }}>
              <Txt style={styles.ttlTitle}>HLS Stream Health</Txt>
              <Txt style={styles.ttlSub}>Direct IP-bound link (6h TTL) · resume saved locally</Txt>
            </View>
            <Pressable
              onPress={() => void refreshMovieStream(true)}
              disabled={refreshingStream}
              style={styles.ttlBtn}
            >
              <Txt style={styles.ttlBtnText}>
                {refreshingStream ? "Refreshing…" : "Refresh link"}
              </Txt>
            </Pressable>
          </View>

          <View>
            <SectionHeading
              title="Now Playing"
              right={
                <Pressable
                  onPress={() =>
                    router.push({ pathname: "/movie/[id]", params: { id: String(movie.id) } })
                  }
                >
                  <Txt style={styles.detailsLink}>Full details</Txt>
                </Pressable>
              }
            />
            {movie.description ? <Txt style={styles.desc}>{movie.description}</Txt> : null}
          </View>

          {movie.cast.length > 0 ? (
            <View>
              <SectionHeading title="Cast" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.castRail}
                style={styles.bleedRail}
              >
                {movie.cast.slice(0, 8).map((member) => (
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
        </ScrollView>
      ) : null}

      <Sheet
        open={sheet === "quality"}
        onClose={() => setSheet(null)}
        title="Stream Quality (HLS)"
      >
        {movie.streams.map((variant) => {
          const active = variant.label === quality;
          return (
            <Pressable
              key={variant.label}
              onPress={() => {
                setSheet(null);
                if (variant.label === quality) return;
                setQuality(variant.label);
                void startVariant(variant, snapshotRef.current.time);
              }}
              style={[styles.sheetOpt, active && styles.sheetOptOn]}
            >
              <View>
                <Txt style={styles.sheetOptTitle}>{variant.label}</Txt>
                <Txt style={styles.sheetOptSub}>Preserves current timestamp</Txt>
              </View>
              {active ? <Check size={18} color={colors.accent} /> : null}
            </Pressable>
          );
        })}
      </Sheet>

      <Sheet
        open={sheet === "subtitles"}
        onClose={() => setSheet(null)}
        title="English Subtitles (VTT)"
      >
        <Pressable
          onPress={() => {
            setSubtitleId(null);
            updatePrefs({ subtitlesEnabled: false });
            setSheet(null);
          }}
          style={[styles.sheetOpt, !subtitleId && styles.sheetOptOn]}
        >
          <View>
            <Txt style={styles.sheetOptTitle}>Off</Txt>
            <Txt style={styles.sheetOptSub}>Hide on-screen captions</Txt>
          </View>
          {!subtitleId ? <Check size={18} color={colors.accent} /> : null}
        </Pressable>
        {movie.subtitles.map((track, idx) => {
          const active = track.id === subtitleId;
          return (
            <Pressable
              key={track.id}
              onPress={() => {
                setSubtitleId(track.id);
                updatePrefs({ subtitlesEnabled: true });
                setSheet(null);
              }}
              style={[styles.sheetOpt, active && styles.sheetOptOn]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt style={styles.sheetOptTitle} numberOfLines={1}>
                  {track.language} #{idx + 1}
                  {track.approved ? " · Verified" : ""}
                </Txt>
                <Txt style={styles.sheetOptSub} numberOfLines={1}>
                  {track.releaseTitle || track.source || "English VTT"}
                </Txt>
              </View>
              {active ? <Check size={18} color={colors.accent} /> : null}
            </Pressable>
          );
        })}
      </Sheet>

      <Sheet open={sheet === "speed"} onClose={() => setSheet(null)} title="Playback Speed">
        {RATE_OPTIONS.map((opt) => {
          const active = opt === rate;
          return (
            <Pressable
              key={opt}
              onPress={() => {
                setPlayerRate(player, opt);
                setRate(opt);
                updatePrefs({ playbackRate: opt });
                setSheet(null);
              }}
              style={[styles.sheetOpt, active && styles.sheetOptOn]}
            >
              <Txt style={styles.sheetOptTitle}>
                {opt}×{opt === 1 ? " (Normal)" : ""}
              </Txt>
              {active ? <Check size={18} color={colors.accent} /> : null}
            </Pressable>
          );
        })}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 13.5,
    color: colors.text2,
  },
  topbar: {
    paddingHorizontal: 8,
    paddingBottom: 6,
    backgroundColor: colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  topTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  topTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.text,
  },
  topSub: {
    marginTop: 2,
    fontFamily: mono,
    fontSize: 10.5,
    color: colors.text3,
  },
  stage: {
    backgroundColor: "#000000",
    overflow: "hidden",
  },
  bufferOverlay: {
    alignItems: "center",
    justifyContent: "center",
    zIndex: 4,
  },
  burstPill: {
    position: "absolute",
    top: "44%",
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(10, 10, 10, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.18)",
    zIndex: 8,
  },
  burstLeft: {
    left: 18,
  },
  burstRight: {
    right: 18,
  },
  burstText: {
    fontFamily: mono,
    fontSize: 13,
    fontWeight: "700",
    color: "#ffffff",
  },
  hud: {
    backgroundColor: "rgba(0, 0, 0, 0.42)",
    justifyContent: "space-between",
    padding: 10,
    zIndex: 7,
  },
  hudTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  hudBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: "rgba(10, 10, 10, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  hudDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  hudGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  hudIconPill: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: "rgba(10, 10, 10, 0.74)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  hudCenter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
    paddingBottom: 14,
  },
  playCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  skipCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(10, 10, 10, 0.74)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  skipText: {
    fontFamily: mono,
    fontSize: 11,
    fontWeight: "700",
    color: "#ffffff",
  },
  hudBottom: {
    gap: 2,
  },
  scrubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  timecode: {
    fontFamily: mono,
    fontSize: 10.5,
    fontWeight: "600",
    color: "#ffffff",
    minWidth: 44,
  },
  timecodeEnd: {
    textAlign: "right",
    color: colors.text2,
  },
  hudControls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hudPill: {
    minHeight: 30,
    paddingHorizontal: 8,
    borderRadius: 7,
    backgroundColor: "rgba(10, 10, 10, 0.74)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    maxWidth: 220,
  },
  hudPillOn: {
    borderColor: colors.accent,
  },
  hudPillText: {
    fontFamily: mono,
    fontSize: 10.5,
    fontWeight: "700",
    color: "#ffffff",
  },
  expiredOverlay: {
    backgroundColor: "rgba(10, 10, 10, 0.92)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 8,
    zIndex: 12,
  },
  expiredTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#ffffff",
    textAlign: "center",
  },
  expiredSub: {
    fontSize: 12.5,
    color: colors.text2,
    textAlign: "center",
    marginBottom: 4,
  },
  below: {
    flexGrow: 1,
    backgroundColor: colors.bg,
    padding: gutter,
    gap: 16,
  },
  actionStrip: {
    flexDirection: "row",
    gap: 8,
  },
  paction: {
    flex: 1,
    minHeight: 56,
    borderRadius: radius,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 4,
  },
  pactionOn: {
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentDim,
  },
  pactionLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.text2,
  },
  ttlCard: {
    padding: 12,
    borderRadius: 11,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  ttlTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  ttlSub: {
    marginTop: 2,
    fontSize: 11.5,
    color: colors.text3,
  },
  ttlBtn: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderHover,
    backgroundColor: colors.bg3,
    alignItems: "center",
    justifyContent: "center",
  },
  ttlBtnText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: colors.text,
  },
  detailsLink: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.accent,
  },
  desc: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.text2,
  },
  bleedRail: {
    marginHorizontal: -gutter,
  },
  castRail: {
    paddingHorizontal: gutter,
    gap: 9,
  },
  castCard: {
    width: 128,
    padding: 10,
    borderRadius: radius,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  castAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.bg3,
    borderWidth: 1,
    borderColor: colors.borderHover,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  castInitials: {
    fontFamily: mono,
    fontSize: 11,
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
  sheetOpt: {
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  sheetOptOn: {
    borderColor: colors.accent,
    backgroundColor: colors.accentDim,
  },
  sheetOptTitle: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.text,
  },
  sheetOptSub: {
    marginTop: 2,
    fontSize: 11,
    color: colors.text3,
  },
});
