import { defineConfig } from "vite";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
      // GitHub Pages serves real directory indexes on refresh.
      writeBundle({ dir }) {
        if (!dir) return;
        const html = readFileSync(dir + "/index.html", "utf8");
        for (const name of ["Achievements", "Settings"]) {
          const path = dir + "/" + name;
          mkdirSync(path, { recursive: true });
          writeFileSync(
            path + "/index.html",
            html
              .replace("<head>", '<head><base href="../">')
              .replace(
                "ChessGenius | Free chess analysis",
                name + " | ChessGenius",
              ),
          );
        }
      },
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
