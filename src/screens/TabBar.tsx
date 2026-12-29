import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Home, Library, Search } from "lucide-react-native";
import type { ReactElement } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useHistory } from "@/lib/history-store";
import { colors, mono } from "@/ui/theme";
import { Txt } from "@/ui/Txt";

type TabMeta = {
  label: string;
  renderIcon: (color: string) => ReactElement;
};

const TAB_ITEMS = new Map<string, TabMeta>([
  ["index", { label: "Home", renderIcon: (c) => <Home size={20} color={c} /> }],
  ["search", { label: "Search", renderIcon: (c) => <Search size={20} color={c} /> }],
  ["library", { label: "Library", renderIcon: (c) => <Library size={20} color={c} /> }],
]);

export function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps): ReactElement {
  const history = useHistory();
  const activeCount = history.filter((entry) => !entry.completed).length;

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const meta = TAB_ITEMS.get(route.name);
        if (!meta) return null;
        const focused = index === state.index;
        const color = focused ? colors.accent : colors.text3;
        const showBadge = route.name === "library" && activeCount > 0;

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={meta.label}
            accessibilityState={{ selected: focused }}
            android_ripple={{ color: "rgba(246,130,31,0.16)", borderless: true, radius: 36 }}
            onPress={() => {
              const event = emitter.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            }}
            style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
          >
            {Platform.OS === "ios" ? (
              <View style={[styles.indicator, focused && styles.indicatorOn]} />
            ) : null}
            <View style={[styles.iconWrap, Platform.OS === "android" && focused && styles.androidPill]}>
              {meta.renderIcon(color)}
              {showBadge ? (
                <View style={styles.badge}>
                  <Txt style={styles.badgeText} maxFontSizeMultiplier={1}>
                    {activeCount > 9 ? "9+" : activeCount}
                  </Txt>
                </View>
              ) : null}
            </View>
            <Txt style={[styles.label, { color }]} numberOfLines={1} maxFontSizeMultiplier={1.25}>
              {meta.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: colors.bg2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderHover,
  },
  tab: {
    flex: 1,
    minHeight: 58,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingTop: 6,
    paddingBottom: 6,
  },
  tabPressed: {
    opacity: 0.72,
  },
  indicator: {
    position: "absolute",
    top: 0,
    width: 24,
    height: 2,
    backgroundColor: "transparent",
  },
  indicatorOn: {
    backgroundColor: colors.accent,
  },
  iconWrap: {
    width: 48,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  androidPill: {
    backgroundColor: colors.accentDim,
  },
  badge: {
    position: "absolute",
    top: -1,
    right: 4,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontFamily: mono,
    fontSize: 9.5,
    fontWeight: "700",
    color: "#0a0a0a",
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
  },
});
