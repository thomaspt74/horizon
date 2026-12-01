import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { ink: "#172B3A", ink2: "#64748B", accent: "#176B5B", pos: "#247A54", neg: "#B85450", line: "#E0E5E8", chart: "#8294A0", canvas: "#F7F8FA" },
    },
  },
  plugins: [],
};
export default config;
