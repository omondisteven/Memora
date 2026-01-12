import type { Config } from "tailwindcss";
import web from "@karakeep/tailwind-config/web";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "../../packages/**/*.{ts,tsx}",
  ],
  presets: [web],
};

export default config;
