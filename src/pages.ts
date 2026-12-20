import { useLayoutEffect, useRef, useState } from "react";

export const pages = ["Achievements", "Settings"] as const;
type Page = (typeof pages)[number];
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
    history.pushState(null, "", url);
    visit(next);
  }
  useLayoutEffect(() => {
    history.scrollRestoration = "manual";
    document.title = page
      ? page + " | ChessGenius"
      : "ChessGenius | Free chess analysis";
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
