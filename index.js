const corsHeaders = {
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8"
};

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {...corsHeaders, "Access-Control-Allow-Origin": origin}
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGIN || "").split(",").map(x => x.trim()).filter(Boolean);
    const allowOrigin = allowed.includes(origin) ? origin : (allowed.length ? "" : "*");

    if (request.method === "OPTIONS") {
      if (!allowOrigin) return new Response(null, {status: 403});
      return new Response(null, {headers: {...corsHeaders, "Access-Control-Allow-Origin": allowOrigin}});
    }
    if (!allowOrigin) return json({error: "Origin is not allowed."}, 403, "null");
    const url = new URL(request.url);
    if (url.pathname !== "/api/ai") return json({error: "Not found"}, 404, allowOrigin);
    if (request.method !== "POST") return json({error: "Method not allowed"}, 405, allowOrigin);

    let body;
    try { body = await request.json(); } catch { return json({error: "Invalid JSON"}, 400, allowOrigin); }
    const {provider, model, prompt} = body || {};
    if (!["openai", "anthropic", "gemini"].includes(provider)) return json({error: "Unsupported provider"}, 400, allowOrigin);
    if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 20000) return json({error: "Prompt is required (max 20000 characters)."}, 400, allowOrigin);

    try {
      let result;
      if (provider === "openai") result = await callOpenAI(env, model, prompt);
      if (provider === "anthropic") result = await callAnthropic(env, model, prompt);
      if (provider === "gemini") result = await callGemini(env, model, prompt);
      return json({provider, model: result.model, text: result.text}, 200, allowOrigin);
    } catch (error) {
      return json({error: error.message || "AI provider request failed"}, 502, allowOrigin);
    }
  }
};

async function callOpenAI(env, model, prompt) {
  if (!env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not configured.");
  const chosen = model || "gpt-4.1-mini";
  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {"Authorization": `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json"},
    body: JSON.stringify({model: chosen, input: [{role: "user", content: [{type: "input_text", text: researchInstruction(prompt)}]}]})
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error?.message || `OpenAI error ${r.status}`);
  const text = (data.output || []).flatMap(item => item.content || []).filter(item => item.type === "output_text").map(item => item.text).join("\n");
  return {model: chosen, text};
}

async function callAnthropic(env, model, prompt) {
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not configured.");
  const chosen = model || "claude-3-5-haiku-latest";
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {"x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"},
    body: JSON.stringify({model: chosen, max_tokens: 1800, messages: [{role: "user", content: researchInstruction(prompt)}]})
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error?.message || `Anthropic error ${r.status}`);
  return {model: chosen, text: (data.content || []).filter(x => x.type === "text").map(x => x.text).join("\n")};
}

async function callGemini(env, model, prompt) {
  if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured.");
  const chosen = model || "gemini-2.5-flash";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosen)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`, {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify({contents: [{parts: [{text: researchInstruction(prompt)}]}]})
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error?.message || `Gemini error ${r.status}`);
  const text = (data.candidates || []).flatMap(c => c.content?.parts || []).map(p => p.text || "").join("\n");
  return {model: chosen, text};
}

function researchInstruction(prompt) {
  return `あなたは研究補助アシスタントです。事実と推論を区別し、確証がない場合は不明と明記してください。出典を確認していない情報について、架空の出典やURLを作らないでください。回答は日本語で、見出しと箇条書きを使って整理してください。\n\n依頼:\n${prompt}`;
}
