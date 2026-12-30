import { useLayoutEffect, useRef, useState } from "react";

import { metadata, type Page, pages, structuredData } from "./seo.ts";
export { pages };
function current() {
  const slug = location.pathname
    .replace(/\/(index\.html)?$/, "")
    .split("/")
    .pop();
  return pages.find((name) => name === slug);
}

// Keep relative icons, the engine and version checks rooted at the app even
// when history.pushState changes the visible directory.
const root = new URL(location.href);
root.hash = "";
root.pathname = root.pathname.replace(/index\.html$/, "");
if (current()) root.pathname = root.pathname.replace(/[^/]+\/?$/, "");
const base = document.querySelector("base") ?? document.createElement("base");
base.href = root.href;
if (!base.isConnected) document.head.prepend(base);

export function usePages(pause: () => void) {
  const [page, setPage] = useState(current);
  const scroll = useRef(0);
  function visit(next?: Page) {
    if (page === next) return;
    if (!page) scroll.current = window.scrollY;
    pause();
    setPage(next);
  }
  function go(next?: Page) {
    if (next === page) return;
    const url = next ? new URL(next + "/", root) : root;
    // Return through only the entries we created, so browser Back won't
    // reopen the page we just closed. Direct arrivals have no app history.
    const depth = history.state?.cgPageDepth ?? 0;
    if (!next && depth > 0) {
      history.go(-depth);
      return;
    }
    if (!next || (page && !depth)) history.replaceState(null, "", url);
    else history.pushState({ cgPageDepth: depth + 1 }, "", url);
    visit(next);
  }
  useLayoutEffect(() => {
    history.scrollRestoration = "manual";
    const { title, url, description } = metadata(page);
    document.title = title;
    const schema = document.querySelector('script[type="application/ld+json"]');
    if (schema)
      schema.textContent = JSON.stringify(
        structuredData({ title, url, description }),
      );
    document
      .querySelector<HTMLLinkElement>('link[rel="canonical"]')
      ?.setAttribute("href", url);
    for (const [selector, value] of [
      ['name="description"', description],
      ['property="og:title"', title],
      ['property="og:description"', description],
      ['property="og:url"', url],
    ])
      document
        .querySelector("meta[" + selector + "]")
        ?.setAttribute("content", value);
    window.scrollTo(0, page ? 0 : scroll.current);
    function pop() {
      visit(current());
    }
    function key(e: KeyboardEvent) {
      if (page && e.key === "Escape" && !document.querySelector("dialog[open]"))
        go();
    }
    window.addEventListener("popstate", pop);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("keydown", key);
    };
  }, [page]);
  return { page, go };
}
