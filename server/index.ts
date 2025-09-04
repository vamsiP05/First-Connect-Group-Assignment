import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";

export function createServer() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", handleDemo);

  app.post("/api/transform", async (req, res) => {
    try {
      const { text, action } = req.body as { text: string; action: "shorten" | "lengthen" | "grammar" | "table" };
      if (!text || !action) return res.status(400).json({ error: "Missing text or action" });
      const suggestion = await transformWithAI(text, action);
      res.json({ suggestion });
    } catch (e) {
      res.status(500).json({ error: "Transform failed" });
    }
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const { messages, selection } = req.body as { messages: { role: string; content: string }[]; selection?: string };
      const content = await chatWithAI(messages, selection);
      res.json({ content });
    } catch (e) {
      res.status(500).json({ error: "Chat failed" });
    }
  });

  app.get("/api/search", async (req, res) => {
    try {
      const q = (req.query.q as string) || "";
      if (!q) return res.status(400).json({ error: "Missing q" });
      const summary = await webSearchSummary(q);
      res.json({ summary });
    } catch (e) {
      res.status(500).json({ error: "Search failed" });
    }
  });

  return app;
}

async function transformWithAI(text: string, action: "shorten" | "lengthen" | "grammar" | "table") {
  const prompt = buildTransformPrompt(text, action);
  const gKey = process.env.GOOGLE_API_KEY?.trim();
  if (gKey) {
    try {
      const resp = await googleGenerate(prompt);
      if (resp) return resp;
    } catch {}
  }
  const oKey = process.env.OPENAI_API_KEY?.trim();
  if (oKey) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${oKey}` },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          messages: [
            { role: "system", content: "You transform text. Return only the transformed text, no explanations." },
            { role: "user", content: prompt },
          ],
          temperature: 0.2,
        }),
      });
      const j = (await r.json()) as any;
      const out = (j.choices?.[0]?.message?.content as string) || "";
      if (out) return out;
    } catch {}
  }
  return localTransform(text, action);
}

async function chatWithAI(messages: { role: string; content: string }[], selection?: string) {
  const gKey = process.env.GOOGLE_API_KEY?.trim();
  if (gKey) {
    try {
      return await googleChat(messages, selection);
    } catch (e) {
      console.error("GoogleChat error:", e);
      return `GoogleChat error: ${e?.message || e}`;
    }
  }
  const oKey = process.env.OPENAI_API_KEY?.trim();
  if (oKey) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${oKey}` },
        body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-4o-mini", messages, temperature: 0.5 }),
      });
      if (!r.ok) {
        const errText = await r.text();
        console.error("OpenAI error:", errText);
        return `OpenAI error: ${errText}`;
      }
      const j = (await r.json()) as any;
      return (j.choices?.[0]?.message?.content as string) ?? "I couldn't generate a response.";
    } catch (e) {
      console.error("OpenAI fetch error:", e);
      return `OpenAI fetch error: ${e?.message || e}`;
    }
  }
  const last = messages[messages.length - 1]?.content || "";
  const sel = selection ? `\n\n(Selection: ${selection.slice(0, 300)})` : "";
  return `Echo: ${last}${sel}`;
}

function buildTransformPrompt(text: string, action: string) {
  switch (action) {
    case "shorten":
      return `Shorten the following while preserving meaning. Return only the edited text.\n\n${text}`;
    case "lengthen":
      return `Expand the following with more detail, concise and clear. Return only the edited text.\n\n${text}`;
    case "grammar":
      return `Fix grammar and clarity for the following. Return only the corrected text.\n\n${text}`;
    case "table":
      return `Convert the following into a clean Markdown table when possible. Return only the table or structured text.\n\n${text}`;
    default:
      return text;
  }
}

function localTransform(text: string, action: "shorten" | "lengthen" | "grammar" | "table") {
  if (action === "shorten") {
    return text.split(/\s+/).slice(0, Math.max(5, Math.floor(text.split(/\s+/).length * 0.6))).join(" ");
  }
  if (action === "lengthen") {
    return text + " This adds brief clarifying detail and context for readability.";
  }
  if (action === "grammar") {
    return text.replace(/\bteh\b/gi, "the").replace(/\bi\b/g, "I").replace(/\s+/g, " ").trim();
  }
  if (action === "table") {
    const lines = text.split(/\n|,|;|\|/).map((s) => s.trim()).filter(Boolean);
    const rows = chunk(lines, 3);
    const header = "| Col 1 | Col 2 | Col 3 |";
    const sep = "| --- | --- | --- |";
    const body = rows.map((r) => `| ${r[0] || ""} | ${r[1] || ""} | ${r[2] || ""} |`).join("\n");
    return [header, sep, body].join("\n");
  }
  return text;
}

function chunk<T>(arr: T[], size: number) { const out: T[][] = []; for (let i=0;i<arr.length;i+=size) out.push(arr.slice(i,i+size)); return out; }

async function googleGenerate(prompt: string) {
  const model = process.env.GOOGLE_MODEL || "gemini-1.5-flash";
  const key = process.env.GOOGLE_API_KEY?.trim();
  if (!key) throw new Error("No GOOGLE_API_KEY");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }]}],
      generationConfig: { temperature: 0.4 },
    }),
  });
  const j = (await resp.json()) as any;
  const txt = j?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? "").join("") ?? "";
  return txt;
}

async function googleChat(messages: { role: string; content: string }[], selection?: string) {
  const model = process.env.GOOGLE_MODEL || "gemini-1.5-flash";
  const key = process.env.GOOGLE_API_KEY?.trim();
  if (!key) throw new Error("No GOOGLE_API_KEY");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const contents = messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }]}));
  if (selection) contents.push({ role: "user", parts: [{ text: `(Selection) ${selection.slice(0, 1000)}` }] });
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents, generationConfig: { temperature: 0.6 } }),
  });
  const j = (await resp.json()) as any;
  const txt = j?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? "").join("") ?? "";
  return txt || "I couldn't generate a response.";
}

async function webSearchSummary(q: string) {
  try {
    const r = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&no_redirect=1`);
    const j = (await r.json()) as any;
    const related = Array.isArray(j.RelatedTopics) ? j.RelatedTopics : [];
    const items: { text: string; url?: string }[] = [];
    for (const t of related) {
      if (t.Text && t.FirstURL) items.push({ text: t.Text as string, url: t.FirstURL as string });
      if (Array.isArray(t.Topics)) {
        for (const s of t.Topics) if (s.Text && s.FirstURL) items.push({ text: s.Text as string, url: s.FirstURL as string });
      }
    }
    const top = items.slice(0, 5);
    const summary = top.length
      ? `Search results for "${q}":\n\n` + top.map((i, idx) => `${idx + 1}. ${i.text} — ${i.url}`).join("\n")
      : `No direct results found for "${q}". Try a different query.`;
    return summary;
  } catch {
    return `Failed to search for "${q}".`;
  }
}
