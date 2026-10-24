/* global module, require */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const palette = require("../../packages/design-tokens/src/palette.json");

module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "../../packages/mobile-runtime/src/**/*.{js,jsx,ts,tsx}",
    "../../packages/ui-kit/src/**/*.{js,jsx,ts,tsx}",
  ],
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      colors: palette,
      fontFamily: {
        body: ["Satoshi"],
        heading: ["CabinetGrotesk"],
        mono: ["JetBrainsMono"],
      },
      borderRadius: {
        card: "20px",
        control: "14px",
        panel: "28px",
      },
    },
  },
};
