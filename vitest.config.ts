// Vitest: alias `@/` jak w tsconfig, żeby dało się testować też trasy API (src/app/api/**), nie tylko src/lib.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
