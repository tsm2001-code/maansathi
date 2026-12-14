// Local test server: serves public/ and routes POST /api/chat to the same handler Vercel uses.
// Run (needs Node 20+): set GEMINI_API_KEY, then npm start and open http://localhost:3000
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import handler from "./api/chat.js";

const root = join(process.cwd(), "public");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };

http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/chat")) {
    let data = "";
    for await (const chunk of req) data += chunk;
    try { req.body = JSON.parse(data || "null"); } catch { req.body = null; }
    return handler(req, res);
  }
  const path = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^([\\/])+/, "") || "index.html";
  try {
    const file = await readFile(join(root, path));
    res.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream" });
    res.end(file);
  } catch {
    res.writeHead(404); res.end("Not found");
  }
}).listen(process.env.PORT || 3000, () => console.log("MaanSathi on http://localhost:" + (process.env.PORT || 3000)));
