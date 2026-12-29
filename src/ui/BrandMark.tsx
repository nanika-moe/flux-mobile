import type { ReactElement } from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { colors } from "./theme";

export function BrandMark({ size = 26 }: { size?: number }): ReactElement {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityElementsHidden>
      <Rect width="64" height="64" rx="14" fill="#141414" />
      <Path
        d="M24 17.5v29a2 2 0 0 0 3.05 1.7l23.2-14.5a2 2 0 0 0 0-3.4L27.05 15.8A2 2 0 0 0 24 17.5z"
        fill={colors.accent}
      />
    </Svg>
  );
}
