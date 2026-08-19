import { GoogleGenerativeAI } from "@google/generative-ai";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

async function parseBody(request: Request) {
  try {
    const text = await request.text();
    if (!text) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  try {
    const body = await parseBody(request);
    const message = typeof body?.message === "string" ? body.message : "";
    const persona = typeof body?.persona === "string" ? body.persona : "Assistant";
    const history = Array.isArray(body?.history) ? body.history : [];

    const apiKey = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return new Response(JSON.stringify({ success: false, error: "No generative API key configured. Set GEMINI_API_KEY or OPENAI_API_KEY." }), { status: 503, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const modelName = process.env.GEMINI_MODEL || "gemini-pro";
    const model = genAI.getGenerativeModel({ model: modelName });

    const convo = (history || []).map((h: any) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content}`).join("\n");
    const prompt = `You are ${persona}. Maintain a friendly, helpful tone and reply concisely. Conversation so far:\n${convo}\nUser: ${message}\nAssistant:`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();

    return new Response(JSON.stringify({ success: true, reply: text }), { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: String(error) }), { status: 500, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  }
}
