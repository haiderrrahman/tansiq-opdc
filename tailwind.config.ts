import type { Config } from "tailwindcss";
const twColors = require("tailwindcss/colors");

/* هوية نفطية: الأخضر البترولي أساسي، والذهبي للتنبيهات والإبراز، والرمادي بلمسة خضراء */
const petrol = { 50: "#edf8f2", 100: "#d3eedf", 200: "#a9dcc1", 300: "#74c29d", 400: "#43a378", 500: "#23855c", 600: "#156c4a", 700: "#10573d", 800: "#0e4632", 900: "#0c3a2a", 950: "#052118" };
const gold = { 50: "#fdf8ea", 100: "#faedc6", 200: "#f4da8c", 300: "#ecc455", 400: "#e2ae2f", 500: "#c9951a", 600: "#a77613", 700: "#855913", 800: "#6d4716", 900: "#5c3b17", 950: "#351f09" };
const neutral = { 50: "#f6f9f7", 100: "#eef3f0", 200: "#dfe7e2", 300: "#c5d1ca", 400: "#93a59b", 500: "#66776e", 600: "#4b5c53", 700: "#36443d", 800: "#1f2c25", 900: "#12201a", 950: "#08130d" };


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
          "'OPDC Plex Arabic'",
          "'IBM Plex Sans Arabic'",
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
        // الأرقام والتواريخ بنفس خط النظام (موحّد)؛ الشيفرة البرمجية فقط لها خط مستقل في globals.css
        mono: [
          "'OPDC Plex Arabic'",
          "'IBM Plex Sans Arabic'",
          "'Segoe UI'",
          "Tahoma",
          "Arial",
          "sans-serif",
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
        petrol,
        gold,
        indigo: petrol,
        blue: twColors.teal,
        amber: gold,
        yellow: gold,
        slate: neutral,
        gray: neutral,
        zinc: neutral,
        cyber: {
          950: '#050d09',
          900: '#07110c',
          850: '#0c1a13',
          800: '#0e1f17',
          700: '#15301f',
          600: '#1d4030',
          border: '#1f3a2c',
        },
        calm: {
          50: '#f6f9f7',
          100: '#eef3f0',
          200: '#dfe7e2',
          300: '#c5d1ca',
          card: '#ffffff',
          subtle: '#f6f9f7',
          border: '#dfe7e2',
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