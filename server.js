import express from "express";
import cors from "cors";
import dotenv from "dotenv";
dotenv.config();
const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.static("."));

const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3-flash", "gemini-3.8-flash-lite"];

app.post("/ai", async (req, res) => {
  try {
    const { prompt, doc, history, mode } = req.body;
    let system = "";
    if (mode === "chat") {
      system = `You are Ikem, a friendly LaTeX tutor like Prism.
Chat with the user, explain things simply, ask clarifying questions, give suggestions.
Do NOT output full LaTeX unless the user asks.
Keep answer short and clear.
Conversation so far: ${history || ""}`;
    } else if (mode === "slides") {
      system = `You are Ikem, a presentation expert like Prism.
Current document:
${doc}

User request: ${prompt}

Create a COMPLETE beamer presentation.
MUST start with \\documentclass{beamer} \\usetheme{Madrid} \\begin{document}
Use \\begin{frame} \\frametitle{...} for EACH slide.
Use \\itemize, big fonts, short bullets.
Minimum 8 slides: Title, Outline, Introduction, Main points, Example, Conclusion, Questions.
Write ONLY valid LaTeX. No explanation, no markdown, only LaTeX.`;
    } else {
      system = `You are Ikem, a LaTeX assistant like Prism.
Current document:
${doc}

User request: ${prompt}

Write ONLY valid LaTeX article.
If user says continue / longer / fix, edit the current document, don't start a new one.
No explanation, no markdown, only LaTeX.`;
    }

    let lastError = "";
    for (let model of MODELS) {
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: system + "\n\nUser: " + prompt }] }]
          })
        });
        const data = await response.json();
        if (data.error) { lastError = data.error.message; continue; }
        return res.json({ text: data.candidates[0].content.parts[0].text });
      } catch (e) { lastError = e.message; continue; }
    }
    return res.json({ error: "Gemini dey busy now. Wait 1 minute and try again. (" + lastError + ")" });
  } catch (e) {
    res.json({ error: e.message });
  }
});

app.listen(3000, () => console.log("Ikem running on http://localhost:3000"));