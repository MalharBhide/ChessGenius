import { preview } from "vite";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chromium } from "playwright-core";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
try {
  for (const script of ["smoke", "regression", "achievements", "seo"]) {
    const child = spawn(process.execPath, ["scripts/" + script + ".mjs"], {
      stdio: "inherit",
      env: {
        ...process.env,
        CHROME: process.env.CHROME || chromium.executablePath(),
        PREVIEW: "http://127.0.0.1:4173/",
      },
    });
    const [code] = await once(child, "exit");
    if (code !== 0) throw Error(script + " failed");
  }
} finally {
  await server.close();
}
