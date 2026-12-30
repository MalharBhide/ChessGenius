import { guidePage } from "./scripts/guides.ts";
import {
  guides,
  intro,
  metadata,
  pages,
  site,
  structuredData,
  type Page,
} from "./src/seo.ts";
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
function pageHead(
  meta: ReturnType<typeof metadata>,
  kind: "WebApplication" | "WebPage" | "Article",
) {
  const title = meta.title.replaceAll("&", "&amp;");
  const data =
    kind === "Article"
      ? {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: meta.title.split(" | ")[0],
          url: meta.url,
          description: meta.description,
        }
      : structuredData(meta);
  return `
    <title>${title}</title>
    <meta name="description" content="${meta.description}">
    <link rel="canonical" href="${meta.url}">
    <meta property="og:type" content="${kind === "Article" ? "article" : "website"}">
    <meta property="og:site_name" content="ChessGenius">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${meta.description}">
    <meta property="og:url" content="${meta.url}">
    <meta property="og:image" content="${site}chess-review.jpg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="ChessGenius free game review with a chessboard in the starting position">
    <meta name="twitter:card" content="summary_large_image">
    <script type="application/ld+json">${JSON.stringify(data)}</script>`;
}
function renderGuide(guide: (typeof guides)[number]) {
  return guidePage(
    guide,
    pageHead(
      {
        title: guide.title + " | ChessGenius",
        description: guide.description,
        url: site + guide.slug + "/",
      },
      "Article",
    ),
  );
}
function renderPage(html: string, page?: Page) {
  const head = pageHead(metadata(page), page ? "WebPage" : "WebApplication");
  // Keep the first paint and crawlable links available before React mounts.
  const content = page
    ? `<div class="intro"><h1>${page}</h1><p>${metadata(page).description}</p><a href="./">Free chess game analyzer</a></div>`
    : `<nav><div class="navInner"><div class="logo"><img src="./logo.svg" alt=""><span>Chess<em>Genius</em></span></div></div></nav>
    <div class="intro"><h1>Free chess <em>game analyzer</em></h1><p>${intro}</p></div>
    <section class="features initialGuides" aria-label="Chess guides">${guides.map((g) => `<article><h2><a href="./${g.slug}/">${g.link}</a></h2><p>${g.description}</p></article>`).join("")}</section>`;
  return html
    .replace("<!--page-metadata-->", head)
    .replace(
      "<!--page-intro-->",
      content +
        '<noscript><p>Enable JavaScript to use ChessGenius in your browser. <a href="https://github.com/MalharBhide/ChessGenius#readme">Read the game review guide</a>.</p></noscript>',
    );
}
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "entry-version",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const path = req.url?.split("?")[0];
          const guide = guides.find(
            (g) =>
              path === "/" + g.slug + "/" ||
              path === "/" + g.slug + "/index.html",
          );
          if (!guide) return next();
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(renderGuide(guide));
        });
      },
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
        for (const guide of guides) {
          const path = dir + "/" + guide.slug;
          mkdirSync(path, { recursive: true });
          writeFileSync(path + "/index.html", renderGuide(guide));
        }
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
