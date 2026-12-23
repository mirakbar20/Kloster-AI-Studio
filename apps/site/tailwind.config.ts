import type { Config } from "tailwindcss";
import desktopConfig from "../desktop/tailwind.config";

const config = {
  presets: [desktopConfig],
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
} satisfies Config;

export default config;
