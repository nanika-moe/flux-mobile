import { Platform } from "react-native";

export const colors = {
  bg: "#0a0a0a",
  bg2: "#101010",
  bg3: "#161616",
  raised: "#1d1d1d",
  border: "#1f1f1f",
  borderHover: "#2b2b2b",
  borderActive: "#3a3a3a",
  text: "#ffffff",
  text2: "#a1a1aa",
  text3: "#71717a",
  accent: "#f6821f",
  accentDim: "rgba(246, 130, 31, 0.16)",
  accentBorder: "rgba(246, 130, 31, 0.45)",
  discord: "#5865f2",
  danger: "#f87171",
  ok: "#22c55e",
} as const;

export const radius = 10;
export const gutter = 16;

export const mono = Platform.select({
  ios: "Menlo",
  default: "monospace",
});
