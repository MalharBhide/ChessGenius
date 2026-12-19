import { useEffect } from "react";

type Controls = {
  disabled: boolean;
  auto: boolean;
  flip: () => void;
  retry: () => void;
  move?: (delta: number, again?: boolean) => void;
  undo?: (delta: number) => void;
  back: () => void;
};
export function useNavigation({
  disabled,
  auto,
  move,
  undo,
  flip,
  retry,
  back,
}: Controls) {
  useEffect(() => {
    if (disabled) return;
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.isComposing ||
        document.querySelector(".promotion, dialog[open]") ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable=true]"))
      )
        return;
      switch (e.key.toLowerCase()) {
        case "f":
          if (!e.repeat) flip();
          break;
        case "r":
          if (!e.repeat) retry();
          break;
        case "z":
          undo?.(-1);
          break;
        case "y":
          undo?.(1);
          break;
        case "arrowleft":
        case "arrowright":
          if (move) {
            e.preventDefault();
            move(e.key === "ArrowRight" ? 1 : -1);
          }
          break;
        case "escape":
          back();
          break;
      }
    }
    addEventListener("keydown", key);
    const timer = auto ? setTimeout(() => move?.(1, true), 1300) : undefined;
    return () => {
      removeEventListener("keydown", key);
      clearTimeout(timer);
    };
  });
}
