import { fileURLToPath } from "node:url";
import designsnitch from "designsnitch";
import designSystem from "../../designsnitch.config.json" with { type: "json" };
import webConfig from "./eslint.config.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));

const designLintConfig = [
  ...webConfig,
  {
    ...designsnitch.configs.recommended,
    files: ["src/**/*.{js,jsx,ts,tsx}"],
    settings: { designsnitch: { ...designSystem, root } },
  },
];

export default designLintConfig;
