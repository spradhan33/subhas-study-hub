import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-ibm-plex-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-ibm-plex-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        desk: {
          sidebar: "var(--sidebar)",
          bg: "var(--bg)",
          surface: "var(--surface)",
          elevated: "var(--elevated)",
          border: "var(--border)",
          "border-strong": "var(--border-strong)",
          ink: "var(--ink)",
          secondary: "var(--secondary)",
          mute: "var(--mute)",
          amber: "var(--amber)",
          "amber-soft": "var(--amber-soft)",
          emerald: "var(--emerald)",
          "emerald-soft": "var(--emerald-soft)",
          danger: "var(--danger)",
          "danger-soft": "var(--danger-soft)",
          "btn-primary": "var(--btn-primary)",
          "btn-primary-ink": "var(--btn-primary-ink)",
        },
      },
      transitionTimingFunction: {
        unslop: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
