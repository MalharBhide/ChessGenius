import type { Grade } from "./scoring.ts";
import type { ReactElement } from "react";

// Artwork from move-quality-icons.svg, keyed by the sheet's labels.
const artwork = {
  Genius: {
    background: "#21d4ee",
    ink: "#082e43",
    glyph: (
      <path
        fill="currentColor"
        stroke="none"
        d="M10.9 5.2C9.4 2.4 5.4 3.6 5 6.5 2.3 7 1.6 10.3 3.3 12.2 1.2 14.5 2.9 18.1 5.8 18.2c.8 3.3 5.1 2.8 5.1-.1v-3.4c-1.2 0-2.2.4-2.9 1.5l-1.6-1c1-1.6 2.6-2.4 4.5-2.4v-2.3c-2.1 0-3.7-.9-4.4-2.3l1.6-.9c.6.9 1.5 1.4 2.8 1.4V5.2Zm2.2 0c1.5-2.8 5.5-1.6 5.9 1.3 2.7.5 3.4 3.8 1.7 5.7 2.1 2.3.4 5.9-2.5 6-.8 3.3-5.1 2.8-5.1-.1v-3.4c1.2 0 2.2.4 2.9 1.5l1.6-1c-1-1.6-2.6-2.4-4.5-2.4v-2.3c2.1 0 3.7-.9 4.4-2.3l-1.6-.9c-.6.9-1.5 1.4-2.8 1.4V5.2Z"
      />
    ),
  },
  Spectacular: {
    background: "#386bc1",
    ink: "#fff",
    glyph: (
      <path
        d="m13.7 2.8-9 11.1h6l-.6 7.3 9.2-11h-6.1l.5-7.4Z"
        fill="currentColor"
        stroke="none"
      />
    ),
  },
  Best: {
    background: "#249e8d",
    ink: "#0b2521",
    glyph: <path d="m4.5 12.3 4.7 4.5 10.3-10" />,
  },
  Smart: {
    background: "#73bd75",
    ink: "#17321c",
    glyph: (
      <path d="M9 16c0-2-3-2.8-3-6a6 6 0 0 1 12 0c0 3.2-3 4-3 6Zm1.6 4h2.8" />
    ),
  },
  Decent: {
    background: "#a9ca70",
    ink: "#253614",
    glyph: <path d="M12 5v14M5 12h14" />,
  },
  Textbook: {
    background: "#815333",
    ink: "#fff1dc",
    glyph: (
      <path d="M12 7v12m0-12C9.5 5 6.8 4.8 3.8 5.3v11.8c3-.5 5.7-.3 8.2 1.9 2.5-2.2 5.2-2.4 8.2-1.9V5.3c-3-.5-5.7-.3-8.2 1.7Z" />
    ),
  },
  Forced: {
    background: "#a7a5c8",
    ink: "#282442",
    glyph: <path d="M4.5 12h14m-5.5-5.5 5.5 5.5-5.5 5.5" />,
  },
  Inaccurate: {
    background: "#f3d264",
    ink: "#3b2c0d",
    glyph: <path d="M5 13c2.5-4.5 4.8-4.5 7 0s4.5 4.5 7 0" />,
  },
  Foolish: {
    background: "#f2a350",
    ink: "#3d220f",
    glyph: (
      <>
        <path d="M8.2 8a3.9 3.9 0 0 1 7.7 1c0 2.9-3.9 2.7-3.9 5.1" />
        <circle cx="12" cy="18.3" r="1.2" fill="currentColor" stroke="none" />
      </>
    ),
  },
  Idiotic: {
    background: "#f28065",
    ink: "#431b14",
    glyph: <path d="m7 7 10 10M17 7 7 17" />,
  },
  Deadly: {
    background: "#ba3453",
    ink: "#fff",
    glyph: (
      <path
        fill="currentColor"
        stroke="none"
        fillRule="evenodd"
        d="M12 4c-4.4 0-7.5 3-7.5 7.1 0 2.8 1.6 4.4 4.2 5.4V20h6.6v-3.5c2.6-1 4.2-2.6 4.2-5.4C19.5 7 16.4 4 12 4Zm-3 6.3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"
      />
    ),
  },
  Miss: {
    background: "#e995b0",
    ink: "#42162b",
    glyph: (
      <path d="M16.3 5.7A7.6 7.6 0 1 0 19.5 12M12 8.5v7m-3.5-3.5h7m2-4 3-3" />
    ),
  },
  Fumble: {
    background: "#d38f7f",
    ink: "#3b211e",
    glyph: <path d="m4.5 6.5 5 5 3.2-3.2 6.2 7.8m-5 .1h5.3v-5.3" />,
  },
} satisfies Record<
  Grade,
  { background: string; ink: string; glyph: ReactElement }
>;

export function Badge({ grade }: { grade: Grade }) {
  const { background, ink, glyph } = artwork[grade];
  return (
    <span
      className={"badge " + grade}
      title={grade}
      role="img"
      aria-label={grade}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill={background} />
        <g
          transform="translate(14 14) scale(1.5)"
          color={ink}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {glyph}
        </g>
      </svg>
    </span>
  );
}
