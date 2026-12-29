import { Tabs } from "expo-router/js-tabs";
import type { ReactElement } from "react";
import { TabBar } from "@/screens/TabBar";
import { colors } from "@/ui/theme";

export const unstable_settings = {
  anchor: "index",
};

export default function TabsLayout(): ReactElement {
  return (
    <Tabs
      backBehavior="initialRoute"
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="search" options={{ title: "Search" }} />
      <Tabs.Screen name="library" options={{ title: "Library" }} />
    </Tabs>
  );
}
