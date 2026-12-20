import { Settings, Sun, Moon, Volume2, VolumeX, Check } from "lucide-react";
import { themes } from "./Board.tsx";

type BoardTheme = keyof typeof themes;

export function SettingsPage({
  light,
  setLight,
  audio,
  setAudio,
  volume,
  setVolume,
  theme,
  setTheme,
}: {
  light: boolean;
  setLight: (light: boolean) => void;
  audio: boolean;
  setAudio: (audio: boolean) => void;
  volume: number;
  setVolume: (volume: number) => void;
  theme: BoardTheme;
  setTheme: (theme: BoardTheme) => void;
}) {
  return (
    <section className="preferences" aria-labelledby="settings-title">
      <h1 id="settings-title">
        <Settings /> Settings
      </h1>
      <section className="panel">
        <div className="preference">
          <h2>Appearance</h2>
          <div className="switch" role="group" aria-label="Appearance">
            <button
              title="Light mode"
              aria-pressed={light}
              onClick={() => setLight(true)}
            >
              <Sun />
              Light
            </button>
            <button
              title="Dark mode"
              aria-pressed={!light}
              onClick={() => setLight(false)}
            >
              <Moon />
              Dark
            </button>
          </div>
        </div>
        <div className="preference">
          <h2>Move sounds</h2>
          <button
            className="soundControl"
            role="switch"
            aria-label="Move sounds"
            aria-checked={audio}
            onClick={() => setAudio(!audio)}
          >
            {audio ? <Volume2 /> : <VolumeX />}
            {audio ? "On" : "Off"}
            <span />
          </button>
        </div>
        <div className="preference">
          <h2>
            <label htmlFor="move-volume">Volume</label>
          </h2>
          <div className="volume">
            <input
              type="range"
              id="move-volume"
              min="0"
              max="100"
              value={volume}
              onChange={(e) => setVolume(+e.target.value)}
            />
            <output htmlFor="move-volume">{volume}%</output>
          </div>
        </div>
        <h2>Board colors</h2>
        <div className="themes">
          {(Object.keys(themes) as BoardTheme[]).map((name) => {
            const [lightSquare, darkSquare] = themes[name];
            return (
              <button
                key={name}
                aria-pressed={theme === name}
                onClick={() => setTheme(name)}
              >
                <span
                  style={{
                    background: `linear-gradient(135deg,${lightSquare} 50%,${darkSquare} 50%)`,
                  }}
                />
                {name}
                {theme === name && <Check />}
              </button>
            );
          })}
        </div>
        <details className="categories">
          <summary>Board controls</summary>
          <p>
            Right-click to mark a square or right-drag to draw an arrow.
            Left-click to clear.
          </p>
          <p>
            ← / → navigate · F flips · R retries · Z / Y undo and redo a
            variation · Esc returns to review
          </p>
        </details>
        <a href="https://github.com/nmrugg/stockfish.js/tree/v19.0.2">
          Stockfish source and build files
        </a>
      </section>
    </section>
  );
}
