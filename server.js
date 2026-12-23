import express from "express";
import cors from "cors";
import dotenv from "dotenv";
dotenv.config();
const app = express();
app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use(express.static("."));

const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3-flash"];

async function callGemini(promptText, imageBase64) {
  let lastError = "";
  for (let model of MODELS) {
    try {
      let parts = [{ text: promptText }];
      if (imageBase64) parts.push({ inline_data: { mime_type: "image/jpeg", data: imageBase64 } });
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
        body: JSON.stringify({ contents: [{ parts }] })
      });
      const data = await response.json();
      if (data.error) { lastError = data.error.message; continue; }
      return data.candidates[0].content.parts[0].text;
    } catch (e) { lastError = e.message; continue; }
  }
  throw new Error(lastError);
}

// Main AI - Chat / Edit / Slides
app.post("/ai", async (req, res) => {
  try {
    const { prompt, doc, history, mode } = req.body;
    let system = "";
    if (mode === "chat") {
      system = `You are Ikem, a scientific writing assistant like Prism. Answer clearly in normal English. Use full document context. Do NOT output LaTeX unless asked. Conversation: ${history || ""} Current doc: ${doc || ""}`;
    } else if (mode === "slides") {
      system = `You are Ikem, presentation expert. Create COMPLETE beamer presentation. MUST start with \\documentclass{beamer} \\usetheme{Madrid} \\begin{document} \\title{...} and end with \\end{document}. Minimum 10 slides: Title, Outline, Introduction, Main points (3-4 slides), Example, Conclusion, References, Questions. Each slide: \\begin{frame} \\frametitle{Title} \\begin{itemize} \\item ... \\end{itemize} \\end{frame}. ONLY LaTeX, no explanation. Current doc: ${doc}`;
    } else {
      system = `You are Ikem, LaTeX editor like Prism. Current doc: ${doc}. User request: ${prompt}. Return ONLY the FULL updated LaTeX document, complete from \\documentclass to \\end{document}. Do not cut it short. Fix all errors. No explanation, no markdown.`;
    }
    const text = await callGemini(system + "\n\nUser: " + prompt);
    res.json({ text });
  } catch (e) { res.json({ error: e.message }); }
});

// arXiv Search - like Prism Literature Search
app.get("/arxiv", async (req, res) => {
  try {
    const q = req.query.q || "machine learning";
    const url = `http://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(q)}&start=0&max_results=5&sortBy=relevance&sortOrder=descending`;
    const r = await fetch(url);
    const xml = await r.text();
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => {
      const block = m[1];
      const title = (block.match(/<title>([\s\S]*?)<\/title>/) || [,""])[1].replace(/\s+/g," ").trim();
      const summary = (block.match(/<summary>([\s\S]*?)<\/summary>/) || [,""])[1].replace(/\s+/g," ").trim().slice(0,300);
      const id = (block.match(/<id>(.*?)<\/id>/) || [,""])[1];
      const year = (block.match(/<published>(.*?)<\/published>/) || [,""])[1].slice(0,4);
      const authors = [...block.matchAll(/<name>(.*?)<\/name>/g)].map(a=>a[1]).join(", ");
      const key = (authors.split(",")[0]||"author").toLowerCase().replace(/[^a-z]/g,"") + year;
      const bibtex = `@article{${key},\n  title={${title}},\n  author={${authors}},\n  year={${year}},\n  url={${id}}\n}`;
      return { title, summary, authors, year, id, bibtex, cite: `\\cite{${key}}` };
    });
    res.json({ papers: entries });
  } catch (e) { res.json({ error: e.message, papers: [] }); }
});

// Image to LaTeX - Whiteboard / Handwritten Equation
app.post("/image-to-latex", async (req, res) => {
  try {
    const { image } = req.body;
    const base64 = image.split(",")[1] || image;
    const text = await callGemini("Convert this handwritten equation / diagram / whiteboard photo into clean LaTeX code. Return ONLY LaTeX code. If it is an equation, use \\begin{equation} ... \\end{equation}. If it is a diagram, use TikZ. No explanation.", base64);
    res.json({ text });
  } catch (e) { res.json({ error: e.message }); }
});

app.listen(3000, () => console.log("Ikem Phase 2 running"));