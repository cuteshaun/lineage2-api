import path from "node:path";
import { fileURLToPath } from "node:url";

export default {
  plugins: {
    // Scan this app's sources for class names, whatever the working directory.
    "@tailwindcss/postcss": { base: path.dirname(fileURLToPath(import.meta.url)) },
  },
};
