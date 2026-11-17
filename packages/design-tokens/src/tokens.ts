import palette from "./palette.json";

export { palette };

export const typography = {
  fonts: {
    heading: "Cabinet Grotesk Variable",
    body: "Satoshi Variable",
    mono: "JetBrains Mono",
  },
} as const;

export const semanticColors = {
  danger: "#B42318",
  dangerDark: "#FDA29B",
  muted: "#5B625E",
  shadow: "rgba(28, 31, 29, 0.14)",
  shadowDark: "rgba(0, 0, 0, 0.4)",
  success: palette.emeraldGreen,
  warning: "#8A5B00",
} as const;

export const tailwindTheme = {
  borderRadius: {
    card: "20px",
    control: "14px",
    panel: "28px",
  },
  colors: {
    background: {
      dark: palette.blindForest,
      light: palette.whiteChalk,
    },
    border: {
      dark: "rgba(236, 226, 206, 0.2)",
      light: palette.radiantDawn,
    },
    muted: {
      dark: palette.radiantDawn,
      light: semanticColors.muted,
    },
    primary: {
      DEFAULT: palette.emeraldGreen,
      dark: palette.sneezeweeds,
      foreground: palette.white,
      foregroundDark: palette.basaltBlack,
    },
    surface: {
      dark: palette.norfolkGreen,
      light: palette.white,
      raisedDark: palette.fenceGreen,
      raisedLight: palette.macadamiaBeige,
    },
    text: {
      dark: palette.ivory,
      light: palette.basaltBlack,
    },
  },
  fontFamily: {
    heading: [typography.fonts.heading],
    body: [typography.fonts.body],
    mono: [typography.fonts.mono],
  },
} as const;

export const nativeTheme = {
  dark: {
    colors: {
      background: palette.blindForest,
      backgroundAlt: palette.pineNight,
      border: "rgba(236, 226, 206, 0.2)",
      authMuted: palette.radiantDawn,
      authSurface: palette.norfolkGreen,
      authText: palette.ivory,
      cardGradientEnd: palette.fenceGreen,
      cardGradientStart: palette.norfolkGreen,
      cardHighlight: "rgba(242, 182, 53, 0.2)",
      danger: semanticColors.dangerDark,
      heroAmount: palette.lemonPulp,
      heroOverlay: "rgba(15, 38, 27, 0.76)",
      heroOverlaySolid: palette.blindForest,
      heroText: palette.ivory,
      heroMuted: palette.radiantDawn,
      info: palette.pumpkinVapor,
      input: palette.fenceGreen,
      inputIcon: palette.pooh,
      inversePill: palette.ivory,
      inversePillIcon: palette.blindForest,
      muted: palette.radiantDawn,
      onPrimary: palette.basaltBlack,
      patternOpacity: 0.22,
      patternTint: palette.sneezeweeds,
      primary: palette.sneezeweeds,
      primaryMuted: palette.pumpkinVapor,
      shadow: semanticColors.shadowDark,
      success: palette.pooh,
      surface: palette.norfolkGreen,
      surfaceGlass: "rgba(46, 75, 60, 0.82)",
      surfaceRaised: palette.fenceGreen,
      surfaceRaisedGlass: "rgba(9, 51, 44, 0.78)",
      tabActiveIcon: palette.basaltBlack,
      tabBar: palette.pineNight,
      tabBarGlass: "rgba(15, 38, 27, 0.94)",
      tabInactiveIcon: palette.radiantDawn,
      tabShadow: palette.blindForest,
      text: palette.ivory,
    },
    radii: {
      card: 20,
      control: 14,
      panel: 28,
    },
  },
  light: {
    colors: {
      background: palette.whiteChalk,
      backgroundAlt: palette.radiantDawn,
      border: "rgba(125, 130, 133, 0.24)",
      authMuted: semanticColors.muted,
      authSurface: palette.white,
      authText: palette.basaltBlack,
      cardGradientEnd: palette.fenceGreen,
      cardGradientStart: palette.norfolkGreen,
      cardHighlight: "rgba(242, 182, 53, 0.24)",
      danger: semanticColors.danger,
      heroAmount: palette.lemonPulp,
      heroOverlay: "rgba(18, 34, 26, 0.78)",
      heroOverlaySolid: palette.blindForest,
      heroText: palette.ivory,
      heroMuted: palette.radiantDawn,
      info: palette.jadeGreen,
      input: palette.white,
      inputIcon: palette.emeraldGreen,
      inversePill: palette.emeraldGreen,
      inversePillIcon: palette.white,
      muted: semanticColors.muted,
      onPrimary: palette.white,
      patternOpacity: 0.12,
      patternTint: palette.leafGreen,
      primary: palette.emeraldGreen,
      primaryMuted: palette.jadeGreen,
      shadow: semanticColors.shadow,
      success: palette.emeraldGreen,
      surface: palette.white,
      surfaceGlass: "rgba(255, 255, 255, 0.92)",
      surfaceRaised: palette.macadamiaBeige,
      surfaceRaisedGlass: "rgba(236, 226, 206, 0.82)",
      tabActiveIcon: palette.white,
      tabBar: palette.white,
      tabBarGlass: "rgba(255, 255, 255, 0.96)",
      tabInactiveIcon: semanticColors.muted,
      tabShadow: palette.radiantDawn,
      text: palette.basaltBlack,
    },
    radii: {
      card: 20,
      control: 14,
      panel: 28,
    },
  },
} as const;

export type NativeTheme = (typeof nativeTheme)[keyof typeof nativeTheme];
