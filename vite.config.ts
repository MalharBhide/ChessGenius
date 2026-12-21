import { metadata, pages, site, type Page } from "./src/seo.ts";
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
function renderPage(html: string, page?: Page) {
  const meta = metadata(page);
  const title = meta.title.replaceAll("&", "&amp;");
  const app = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "ChessGenius",
    url: site,
    applicationCategory: "GameApplication",
    operatingSystem: "Any",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description: metadata().description,
  };
  const head = `
    <title>${title}</title>
    <meta name="description" content="${meta.description}">
    <link rel="canonical" href="${meta.url}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="ChessGenius">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${meta.description}">
    <meta property="og:url" content="${meta.url}">
    <meta property="og:image" content="${site}chess-review.jpg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="ChessGenius free game review with a chessboard in the starting position">
    <meta name="twitter:card" content="summary_large_image">
    <script type="application/ld+json">${JSON.stringify(app)}</script>`;
  // React replaces this initial markup at mount. Keep interactive controls in the app.
  const intro = page
    ? ""
    : `<nav><div class="navInner"><div class="logo"><img src="./logo.svg" alt=""><span>Chess<em>Genius</em></span></div></div></nav>
    <div class="intro"><h1>Find your <em>best moves.</em></h1>
    <p>Review Chess.com and Lichess games with Stockfish 19. Compare three lines and replay the moments that changed the game.</p></div>`;
  return html
    .replace("<!--page-metadata-->", head)
    .replace(
      "<!--page-intro-->",
      intro +
        '<noscript><p>Enable JavaScript to use ChessGenius in your browser. <a href="https://github.com/MalharBhide/ChessGenius#readme">Read the game review guide</a>.</p></noscript>',
    );
}
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "entry-version",
      transformIndexHtml(html, ctx) {
        if (ctx.server)
          return renderPage(
            html,
            pages.find((name) => ctx.path === "/" + name + "/"),
          );
      },
      // GitHub Pages serves real directory indexes on refresh.
      writeBundle({ dir }) {
        if (!dir) return;
        const html = readFileSync(dir + "/index.html", "utf8");
        writeFileSync(dir + "/index.html", renderPage(html));
        for (const name of pages) {
          const path = dir + "/" + name;
          mkdirSync(path, { recursive: true });
          writeFileSync(
            path + "/index.html",
            renderPage(html.replace("<head>", '<head><base href="../">'), name),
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
