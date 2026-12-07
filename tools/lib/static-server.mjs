/* Minimal static file server for the test + perf tooling.
   Serves the repo root so index.html can load js/*.js as classic scripts. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".webp": "image/webp",
};

export function createStaticServer(root, { port = 0 } = {}) {
  const base = resolve(root);
  return new Promise((ok, fail) => {
    const srv = createServer(async (req, res) => {
      try {
        const url = new URL(req.url, "http://localhost");
        let p = decodeURIComponent(url.pathname);
        if (p.endsWith("/")) p += "index.html";
        const full = resolve(base, "." + p);
        if (full !== base && !full.startsWith(base + sep)) {
          res.writeHead(403).end("forbidden");
          return;
        }
        const buf = await readFile(full);
        res.writeHead(200, {
          "content-type": MIME[extname(full).toLowerCase()] || "application/octet-stream",
          "cache-control": "no-store",
        });
        res.end(buf);
      } catch {
        res.writeHead(404).end("not found");
      }
    });
    srv.on("error", fail);
    srv.listen(port, "127.0.0.1", () => {
      const addr = srv.address();
      ok({ server: srv, port: addr.port, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

export async function isUp(url) {
  try {
    const res = await fetch(url, { method: "HEAD" });
    return res.ok || res.status === 405;
  } catch {
    return false;
  }
}
