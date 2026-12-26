import type { Config } from "tailwindcss";
import desktopConfig from "../desktop/tailwind.config";

const config = {
  presets: [desktopConfig],
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Onest Variable", "ui-sans-serif", "system-ui", "Segoe UI", "sans-serif"],
        // Onest supplies the Uzbek letter ʻ, which the display face does not have.
        display: ["Sofia Sans Condensed Variable", "Onest Variable", "Arial Narrow", "sans-serif"],
      },
      fontSize: {
        hero: ["clamp(3.25rem, 1.7rem + 5.4vw, 6.5rem)", { lineHeight: "0.94" }],
        section: ["clamp(2.25rem, 1.7rem + 2.2vw, 3.75rem)", { lineHeight: "1" }],
        entry: ["1.75rem", { lineHeight: "1.15" }],
      },
      keyframes: {
        enter: {
          from: { opacity: "0", transform: "translateY(16px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        land: {
          from: { opacity: "0", transform: "translateX(-8px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
      },
      animation: {
        enter: "enter 500ms cubic-bezier(0.16, 1, 0.3, 1) backwards",
        land: "land 300ms cubic-bezier(0.16, 1, 0.3, 1) backwards",
      },
    },
  },
} satisfies Config;

export default config;
