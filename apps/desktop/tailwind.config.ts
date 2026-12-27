import type { Config } from "tailwindcss";

const config = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background) / <alpha-value>)",
        sidebar: "hsl(var(--sidebar) / <alpha-value>)",
        surface: {
          DEFAULT: "hsl(var(--surface) / <alpha-value>)",
          raised: "hsl(var(--surface-raised) / <alpha-value>)",
        },
        elevated: "hsl(var(--elevated) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        ink: {
          DEFAULT: "hsl(var(--foreground) / <alpha-value>)",
          muted: "hsl(var(--muted-foreground) / <alpha-value>)",
          subtle: "hsl(var(--subtle-foreground) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "hsl(var(--accent) / <alpha-value>)",
          strong: "hsl(var(--accent-strong) / <alpha-value>)",
          foreground: "hsl(var(--accent-foreground) / <alpha-value>)",
        },
        ring: "hsl(var(--ring) / <alpha-value>)",
        success: "hsl(var(--success) / <alpha-value>)",
        warning: "hsl(var(--warning) / <alpha-value>)",
        danger: "hsl(var(--danger) / <alpha-value>)",
        code: "hsl(var(--code) / <alpha-value>)",
        lime: "hsl(var(--lime) / <alpha-value>)",
        info: "hsl(var(--info) / <alpha-value>)",
        line: {
          DEFAULT: "hsl(var(--border) / <alpha-value>)",
          strong: "hsl(var(--border-strong) / <alpha-value>)",
        },
      },
      borderColor: {
        DEFAULT: "hsl(var(--border) / <alpha-value>)",
      },
      fontFamily: {
        // JetBrains Mono has no letter ʻ, so Onest fills it in. Other scripts come from the system.
        sans: ["JetBrains Mono Variable", "Onest Variable", "system-ui", "Segoe UI", "sans-serif"],
        read: ["Onest Variable", "system-ui", "Segoe UI", "sans-serif"],
        display: ['"Press Start 2P"', "JetBrains Mono Variable", "monospace"],
        mono: [
          "JetBrains Mono Variable",
          "ui-monospace",
          "SFMono-Regular",
          "Consolas",
          "monospace",
        ],
      },
      borderRadius: {
        sm: "0",
        DEFAULT: "0",
        md: "0",
        lg: "0",
        xl: "0",
        "2xl": "0",
        full: "0",
      },
      boxShadow: {
        panel: "0 18px 60px -24px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.02)",
        composer: "0 20px 60px -30px rgba(0, 0, 0, 0.85)",
        menu: "0 16px 40px -16px rgba(0, 0, 0, 0.75)",
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem", letterSpacing: "0.01em" }],
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        rise: {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        pop: {
          from: { opacity: "0", transform: "scale(0.6)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        "fade-out": {
          from: { opacity: "1" },
          to: { opacity: "0" },
        },
        "slide-in": {
          from: { opacity: "0", transform: "translateX(8px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 150ms cubic-bezier(0.16, 1, 0.3, 1)",
        // Only a wait that lasts is worth a spinner.
        "fade-in-late": "fade-in 150ms cubic-bezier(0.16, 1, 0.3, 1) 200ms backwards",
        "fade-out": "fade-out 100ms cubic-bezier(0.7, 0, 0.84, 0) forwards",
        pop: "pop 150ms cubic-bezier(0.16, 1, 0.3, 1)",
        rise: "rise 200ms cubic-bezier(0.16, 1, 0.3, 1)",
        "slide-in": "slide-in 200ms cubic-bezier(0.16, 1, 0.3, 1)",
      },
      transitionTimingFunction: {
        DEFAULT: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
} satisfies Config;

export default config;
