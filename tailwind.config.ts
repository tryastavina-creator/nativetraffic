import type { Config } from "tailwindcss";

const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      /** Values live in globals.css, one set per theme. */
      colors: {
        bg: v("bg"),
        panel: v("panel"),
        panel2: v("panel2"),
        line: v("line"),
        /** Border of a control under the pointer. */
        line2: v("line2"),
        muted: v("muted"),
        faint: v("faint"),
        /** Text scale: 100 is the strongest in both themes. */
        zinc: { 100: v("z100"), 200: v("z200"), 300: v("z300"), 400: v("z400"), 500: v("z500"), 600: v("z600"), 700: v("z700") },
        /** Translucent layers: lift stands out from the surface, sink goes below it. */
        lift: v("lift"),
        sink: v("sink"),
        /** Interface: selection, focus, links. */
        brand: v("brand"),
        /** Text on a solid brand or accent fill. */
        onbrand: v("onbrand"),
        /** State only: good, attention, bad. Never decoration. */
        accent: v("accent"),
        warn: v("warn"),
        bad: v("bad"),
        info: v("info"),
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: { pop: "0 24px 60px -12px rgb(0 0 0 / var(--shadow))" },
    },
  },
  plugins: [],
} satisfies Config;
