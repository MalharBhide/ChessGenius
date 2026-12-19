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
export default defineConfig({ base: "./", build: { target: "es2022" } });
