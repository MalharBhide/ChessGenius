import { useEffect, useState } from "react";
import { clearSession, storeSession, type Session } from "./position.ts";

export function useSession(session: Session | undefined) {
  const [update, setUpdate] = useState(false);
  function save() {
    if (!session) {
      clearSession();
      return true;
    }
    return storeSession(session);
  }
  useEffect(() => {
    if (!session) clearSession();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  });
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let active = true;
    async function check() {
      if (document.hidden) return;
      try {
        const response = await fetch(
          new URL("./version.json", document.baseURI),
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const { entry } = await response.json();
        if (
          active &&
          typeof entry === "string" &&
          /^assets\/index-[\w-]+\.js$/.test(entry) &&
          !import.meta.url.endsWith("/" + entry)
        )
          setUpdate(true);
      } catch {
        /* Unavailable offline. Never interrupt analysis. */
      }
    }
    const id = setInterval(check, 15 * 60 * 1000);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return { update, save };
}
