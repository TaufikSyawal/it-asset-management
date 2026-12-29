import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Inter"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        mono: [
          '"IBM Plex Sans"',
          '"Inter"',
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
        num: [
          '"IBM Plex Sans"',
          '"Inter"',
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        brand: {
          50: "#FDF2F5",
          100: "#FAE2E8",
          200: "#F4C2CF",
          300: "#E893A9",
          400: "#C94B6D",
          500: "#881237",
          600: "#5B0017",
          700: "#420010",
          800: "#30000C",
          900: "#200008",
        },
        accent: {
          DEFAULT: "#E51227",
          hover: "#C40F21",
          soft: "#FEF2F3",
        },
        success: {
          DEFAULT: "#097350",
          bright: "#1BB17D",
          soft: "#EBF9F4",
        },
        info: {
          DEFAULT: "#3C61BE",
          bright: "#5274DB",
          navy: "#283890",
          soft: "#EEF2FC",
        },
      },
    },
  },
  plugins: [],
};
export default config;
