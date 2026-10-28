import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/modules/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      screens: {
        xs: '375px',
      },
      fontFamily: {
        sans: [
          "var(--font-ibm-plex-arabic)",
          "'IBM Plex Sans Arabic'",
          "'Cairo'",
          "'Noto Kufi Arabic'",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "'Segoe UI'",
          "Roboto",
          "'Geeza Pro'",
          "'Almarai'",
          "Tahoma",
          "Arial",
          "sans-serif",
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "'Liberation Mono'",
          "'Courier New'",
          "monospace",
        ],
      },
      gridTemplateColumns: {
        '5': 'repeat(5, minmax(0, 1fr))',
        '7': 'repeat(7, minmax(0, 1fr))',
        '8': 'repeat(8, minmax(0, 1fr))',
        '9': 'repeat(9, minmax(0, 1fr))',
        '10': 'repeat(10, minmax(0, 1fr))',
      },
      colors: {
        cyber: {
          950: '#050811',
          900: '#070b14',
          850: '#0c1220',
          800: '#0e1626',
          700: '#152238',
          600: '#1d2f4d',
          border: '#1a2744',
        },
        calm: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          card: '#ffffff',
          subtle: '#f8fafc',
          border: '#e2e8f0',
        },
      },
      transitionDuration: {
        fast: '150ms',
      },
    },
  },
  plugins: [],
};
export default config;