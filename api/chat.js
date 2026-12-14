// MaanSathi chat backend: a Vercel serverless function that calls Google's Gemini API (free tier).
// The key stays on the server (GEMINI_API_KEY environment variable); visitors never see it.
import { SYSTEM_PROMPT, REFRAME_PROMPT } from "../lib/prompts.js";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse`;

// Per-visitor limit so one person can't use up the whole free daily quota.
// It lives in memory, so it is best-effort (each server instance counts separately).
const PER_MINUTE = Number(process.env.RATE_PER_MINUTE || 6);
const PER_DAY = Number(process.env.RATE_PER_DAY || 60);
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const h = hits.get(ip) || { min: [], day: [] };
  h.min = h.min.filter((t) => now - t < 60_000);
  h.day = h.day.filter((t) => now - t < 86_400_000);
  const over = h.min.length >= PER_MINUTE || h.day.length >= PER_DAY;
  if (!over) { h.min.push(now); h.day.push(now); }
  hits.set(ip, h);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.day.length) hits.delete(k);
  return over;
}

const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

// Keep a clean, alternating user/model history that ends on the user's message.
function cleanMessages(raw) {
  if (!Array.isArray(raw)) return null;
  const msgs = raw.slice(-20)
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", text: m.content.slice(0, 4000) }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  const out = [];
  for (const m of msgs) {
    if (out.length && out[out.length - 1].role === m.role) out[out.length - 1].parts[0].text += "\n\n" + m.text;
    else out.push({ role: m.role, parts: [{ text: m.text }] });
  }
  return out.length && out[out.length - 1].role === "user" ? out : null;
}

function buildRequest(body) {
  if (body.mode === "reframe") {
    const r = body.record || {};
    if (!str(r.thought, 10).trim()) return null;
    const text = `Thought record:
Situation: ${str(r.sit, 1500) || "(not given)"}
Automatic thought: ${str(r.thought, 1500)}
Emotion: ${str(r.emo, 100) || "(not given)"} at ${Number(r.before) || 0}%
Thinking traps they noticed: ${(Array.isArray(r.traps) ? r.traps.slice(0, 12).map((t) => str(t, 40)) : []).join(", ") || "none yet"}
Evidence for: ${str(r.ev1, 1500) || "(not given)"}
Evidence against: ${str(r.ev2, 1500) || "(not given)"}`;
    return { system: REFRAME_PROMPT, contents: [{ role: "user", parts: [{ text }] }] };
  }
  const contents = cleanMessages(body.messages);
  if (!contents) return null;
  const ctx = str(body.context, 1500);
  return { system: ctx ? `${SYSTEM_PROMPT}\n\n${ctx}` : SYSTEM_PROMPT, contents };
}

const BLOCKED = "\n\nI'm not able to respond to that one, but I'm still here with you. If you are in danger or thinking of harming yourself, please reach a helpline now (India 14416, Pakistan 0311 7786264, US 988, UK 116 123) or your local emergency number.";

export default async function handler(req, res) {
  if (req.method !== "POST") { res.statusCode = 405; return res.end("Method not allowed"); }
  if (!process.env.GEMINI_API_KEY) { res.statusCode = 500; return res.end("no_key"); }
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
  if (limited(ip)) { res.statusCode = 429; return res.end("rate_limited"); }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const request = body && buildRequest(body);
  if (!request) { res.statusCode = 400; return res.end("bad_request"); }

  let upstream;
  try {
    upstream = await fetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: request.system }] },
        contents: request.contents,
        generationConfig: { maxOutputTokens: 2048, temperature: 0.7 },
      }),
    });
  } catch (err) {
    console.error("Gemini network error:", err?.message);
    res.statusCode = 502; return res.end("error");
  }
  if (!upstream.ok) {
    console.error("Gemini error:", upstream.status, (await upstream.text()).slice(0, 500));
    res.statusCode = upstream.status === 429 ? 429 : 502;
    return res.end(upstream.status === 429 ? "busy" : "error");
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  // Gemini streams Server-Sent Events: lines of "data: {json}". Pass only the text through.
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buf = "", wrote = false, blocked = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        let chunk;
        try { chunk = JSON.parse(line.slice(5)); } catch { continue; }
        if (chunk.promptFeedback?.blockReason) blocked = true;
        for (const c of chunk.candidates || []) {
          for (const p of c.content?.parts || []) {
            if (p.text && !p.thought) { res.write(p.text); wrote = true; }
          }
          if (["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(c.finishReason)) blocked = true;
        }
      }
    }
  } catch (err) {
    console.error("Gemini stream error:", err?.message);
  }
  if (blocked || !wrote) res.write(BLOCKED);
  res.end();
}
