import { defineConfig } from "vite";
import { copyFileSync, mkdirSync } from "node:fs";
const engine = "stockfish-19-lite-single";
mkdirSync("public/engine", { recursive: true });
for (const ext of ["js", "wasm"])
  copyFileSync(
    "node_modules/stockfish/bin/" + engine + "." + ext,
    "public/engine/" + engine + "." + ext,
  );
copyFileSync("node_modules/stockfish/Copying.txt", "public/engine/COPYING.txt");
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "entry-version",
      generateBundle(_, bundle) {
        const entry = Object.values(bundle).find(
          (item) => item.type === "chunk" && item.isEntry,
        )?.fileName;
        if (entry)
          this.emitFile({
            type: "asset",
            fileName: "version.json",
            source: JSON.stringify({ entry }),
          });
      },
    },
  ],
  build: { target: "es2022" },
});
