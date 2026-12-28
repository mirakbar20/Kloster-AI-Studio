import type { Config } from "tailwindcss";
import desktopConfig from "../desktop/tailwind.config";

// The fonts of the site have no Chinese letters, so these come from the system of the reader.
const chinese = ["PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC"];

const config = {
  presets: [desktopConfig],
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Onest supplies the Uzbek letter ʻ, which JetBrains Mono does not have.
        sans: [
          "JetBrains Mono Variable",
          "Onest Variable",
          ...chinese,
          "ui-monospace",
          "Consolas",
          "monospace",
        ],
        read: [
          "Onest Variable",
          ...chinese,
          "ui-sans-serif",
          "system-ui",
          "Segoe UI",
          "sans-serif",
        ],
        display: [
          "Kloster Letters",
          '"Press Start 2P"',
          ...chinese,
          "ui-monospace",
          "Consolas",
          "monospace",
        ],
      },
      fontSize: {
        // Every pixel letter is as wide as it is high, so these sizes follow the longest words.
        hero: ["clamp(1.125rem, 6.1vw, 3.5rem)", { lineHeight: "1.35" }],
        "hero-wide": ["min(4.1vw, 3.7rem)", { lineHeight: "1.35" }],
        tape: ["clamp(2.75rem, 9vw, 9.5rem)", { lineHeight: "1.2" }],
        page: ["clamp(1.0625rem, 0.6rem + 2.3vw, 2.75rem)", { lineHeight: "1.4" }],
        section: ["clamp(1.125rem, 0.7rem + 1.9vw, 2.5rem)", { lineHeight: "1.4" }],
        entry: ["1.25rem", { lineHeight: "1.4" }],
      },
      colors: {
        lime: "hsl(var(--lime) / <alpha-value>)",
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
