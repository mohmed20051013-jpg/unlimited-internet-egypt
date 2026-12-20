import type { Config } from "tailwindcss";

/**
 * V2 design tokens. One source of truth for colour, type, spacing and elevation.
 * Palette: deep navy surfaces, white/soft-slate text, teal as the interactive colour,
 * gold reserved for a few accents only (never as a border on every element).
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#050B14",
          900: "#08121F",
          850: "#0B1828",
          800: "#0F2033",
          700: "#152A42",
          600: "#1C3654"
        },
        teal: {
          50: "#ECFDFA",
          200: "#99F6E4",
          300: "#5EEAD4",
          400: "#2DD4BF",
          500: "#14B8A6",
          600: "#0D9488",
          700: "#0F766E"
        },
        gold: {
          DEFAULT: "#C9A54A",
          light: "#E4CB8A",
          dark: "#8C6E22"
        },
        ink: {
          DEFAULT: "#F5F8FB",
          muted: "#A7B9CC",
          faint: "#7A8DA3"
        },
        danger: { DEFAULT: "#F26D6D", bg: "rgba(242,109,109,0.10)", border: "rgba(242,109,109,0.35)" },
        success: { DEFAULT: "#4ADE80", bg: "rgba(74,222,128,0.10)", border: "rgba(74,222,128,0.30)" },
        warn: { DEFAULT: "#FBBF24", bg: "rgba(251,191,36,0.10)", border: "rgba(251,191,36,0.30)" }
      },
      borderColor: {
        DEFAULT: "rgba(167,185,204,0.16)",
        subtle: "rgba(167,185,204,0.10)",
        strong: "rgba(167,185,204,0.28)"
      },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-body)", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"]
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1.15rem" }]
      },
      borderRadius: { xl2: "1.25rem" },
      boxShadow: {
        card: "0 1px 0 rgba(255,255,255,0.03) inset, 0 12px 32px -18px rgba(0,0,0,0.9)",
        pop: "0 24px 60px -20px rgba(0,0,0,0.85)",
        focus: "0 0 0 2px #08121F, 0 0 0 4px #2DD4BF"
      },
      maxWidth: { content: "72rem" },
      spacing: { safe: "env(safe-area-inset-bottom, 0px)" },
      transitionTimingFunction: { out: "cubic-bezier(0.22, 1, 0.36, 1)" },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        shimmer: { "100%": { transform: "translateX(-100%)" } }
      },
      animation: {
        "fade-up": "fade-up 240ms cubic-bezier(0.22,1,0.36,1) both",
        "fade-in": "fade-in 180ms ease-out both"
      }
    }
  },
  plugins: []
};
export default config;
