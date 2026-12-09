const { GoogleGenAI } = require("@google/genai");
const env = require("../config/env");
const logger = require("../config/logger");
const Task = require("../models/Task");
const AppError = require("../utils/AppError");
const { findTaskFor } = require("./taskController");

// Turn Gemini errors into short messages a user can understand.
function friendlyGeminiError(error) {
  let message = error.message || "";
  let status = error.status || 500;
  try {
    const parsed = JSON.parse(message);
    if (parsed.error) {
      message = parsed.error.message || message;
      status = parsed.error.code || status;
    }
  } catch (e) {}

  if ((status === 400 || status === 401) && message.includes("API key")) {
    return new AppError("The Gemini API key is not valid. Update GEMINI_API_KEY in backend/.env.", 502);
  }
  if (status === 403 && message.includes("billing")) {
    return new AppError("This Gemini API key's Google project has no free tier. Create a key in a new project at aistudio.google.com/apikey, or enable billing.", 502);
  }
  if (status === 403) return new AppError("Gemini rejected the API key.", 502);
  if (status === 429) return new AppError("Gemini limit reached. Please wait a minute and try again.", 429);
  if (status === 503) return new AppError("Gemini is busy right now. Please try again shortly.", 503);
  return new AppError("The AI service could not create a summary right now.", 502);
}

// POST /api/ai/tasks/:id/summary
async function summarizeTask(req, res) {
  const task = await findTaskFor(req); // same permission check as viewing the task

  if (!task.description || task.description.trim().length < 20) {
    throw new AppError("Add a longer description (at least 20 characters) before summarising.", 400);
  }
  if (!env.geminiKey) throw new AppError("GEMINI_API_KEY is missing in backend/.env.", 500);

  const prompt = [
    "Summarise this work task for a busy teammate.",
    "Write 2 to 3 short plain sentences. No markdown, no bullet points, no headings.",
    "",
    `Title: ${task.title}`,
    `Priority: ${task.priority}`,
    `Status: ${task.status}`,
    `Description: ${task.description}`,
  ].join("\n");

  let text;
  try {
    const ai = new GoogleGenAI({ apiKey: env.geminiKey });
    const response = await ai.models.generateContent({ model: env.geminiModel, contents: prompt });
    text = (response.text || "").trim();
  } catch (error) {
    const friendly = friendlyGeminiError(error);
    logger.error("Gemini request failed", { action: "ai_error", user: req.user.email, error: error.message.slice(0, 300) });
    throw friendly;
  }

  if (!text) throw new AppError("The AI returned an empty summary. Please try again.", 502);

  // Strip any markdown symbols and keep it short. React shows it as plain text (no HTML).
  task.aiSummary = text.replace(/[*#_`>]/g, "").slice(0, 1200);
  task.aiSummaryAt = new Date();
  await Task.updateOne({ _id: task._id }, { aiSummary: task.aiSummary, aiSummaryAt: task.aiSummaryAt }, { timestamps: false });

  logger.audit("ai_summary", req, { taskId: String(task._id) });
  res.json({ summary: task.aiSummary, generatedAt: task.aiSummaryAt });
}

module.exports = { summarizeTask };
