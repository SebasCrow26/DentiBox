import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Marca DentiBox (logo): azul marino + azul + celeste.
        navy: "#12224D",
        deep: "#155ED0",
        sky: "#57C6F5",
        paper: "#F6F8FB",
        surface: "#FFFFFF",
        "bg-soft": "#EEF3F9",
        border: { DEFAULT: "#E2E8F0", strong: "#CBD5E1" },
        ink: "#0F1B3D",
        muted: { DEFAULT: "#475569", light: "#64748B" },
        "accent-soft": "#E8F1FD",
        "sky-soft": "#E6F7FE",
        ok: { DEFAULT: "#0F7A4A", soft: "#E3F5EC" },
        warn: { DEFAULT: "#8A5A00", soft: "#FDF1D8" },
        danger: { DEFAULT: "#B42318", soft: "#FDECEA" },
        whatsapp: { DEFAULT: "#08784A", dark: "#065C39" },
      },
      fontFamily: {
        heading: ["var(--font-heading)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      borderRadius: { sm: "8px", md: "12px", lg: "16px" },
      boxShadow: {
        sm: "0 1px 2px rgba(15,27,61,0.06)",
        md: "0 4px 16px rgba(15,27,61,0.08)",
        lift: "0 12px 32px rgba(15,27,61,0.14)",
      },
      maxWidth: { page: "1360px" },
    },
  },
  plugins: [],
};

export default config;
