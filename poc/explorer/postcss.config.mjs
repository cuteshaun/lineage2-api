import path from "node:path";
import { fileURLToPath } from "node:url";

// Builds run from the repository root (so the API finds data/generated);
// pin Tailwind's source detection to this app.
export default {
  plugins: {
    "@tailwindcss/postcss": { base: path.dirname(fileURLToPath(import.meta.url)) },
  },
};
