export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin") || "";
    const appOrigin = "https://churchillgodwin16-stack.github.io";
    const cors = {};
    if (origin === appOrigin) {
      cors["Access-Control-Allow-Origin"] = appOrigin;
      cors["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS";
      cors["Access-Control-Allow-Headers"] = "authorization, content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id";
      cors["Access-Control-Expose-Headers"] = "mcp-session-id, www-authenticate, content-type";
      cors["Access-Control-Max-Age"] = "86400";
      cors["Vary"] = "Origin";
    }

    if (request.method === "OPTIONS" && (url.pathname.startsWith("/mcp") || url.pathname === "/assistant" || url.pathname === "/transcribe")) {
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === "/.well-known/openai-apps-challenge") {
      const token = env.OPENAI_APPS_CHALLENGE;
      if (!token) return new Response("Challenge token not configured", {
        status: 404, headers: { ...cors, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
      return new Response(token, { status: 200, headers: { ...cors, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    }

    if (url.pathname === "/" && request.method === "GET") {
      return new Response("Cam Era gateway is online.", {
        headers: { ...cors, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
    }
    
    if (url.pathname === "/health" && request.method === "GET") {
      return Response.json({
        status: "online",
        aiConfigured: Boolean(env.AI),
        supabaseConfigured: Boolean(env.SUPABASE_ANON_KEY),
        assistantModel: "@cf/meta/llama-3.1-8b-instruct-fast",
        checkedAt: new Date().toISOString()
      }, { headers: { ...cors, "cache-control": "no-store" } });
    }

    if (url.pathname === "/transcribe" && request.method === "POST") {
      const auth = request.headers.get("authorization") || "";
      const token = auth.match(/^Bearer\s+(.+)$/i)?.[1];
      if (!token) return Response.json({ error: "Please sign in to use Cam Era's microphone." }, { status: 401, headers: cors });
      const authCheck = await fetch("https://daijqzghdydvmugogdky.supabase.co/auth/v1/user", {
        headers: { apikey: env.SUPABASE_ANON_KEY, authorization: "Bearer " + token }
      });
      if (!authCheck.ok) return Response.json({ error: "Your session could not be verified. Please sign in again." }, { status: 401, headers: cors });
      if (!env.AI) return Response.json({ error: "Cam Era's speech service is not configured." }, { status: 503, headers: cors });
      const contentType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      const allowedTypes = ["audio/mp4", "audio/mpeg", "audio/wav", "audio/webm", "audio/ogg", "audio/aac", "video/mp4"];
      if (!allowedTypes.includes(contentType)) return Response.json({ error: "This phone's recording format is not supported. Please try recording again." }, { status: 415, headers: cors });
      const audio = await request.arrayBuffer();
      if (!audio.byteLength || audio.byteLength > 8 * 1024 * 1024) return Response.json({ error: "Please record a shorter voice message (maximum 8 MB)." }, { status: 413, headers: cors });
      try {
        const result = await env.AI.run("@cf/openai/whisper", { audio: [...new Uint8Array(audio)] });
        const transcript = typeof result?.text === "string" ? result.text.trim() : "";
        if (!transcript) return Response.json({ error: "I couldn't make out any words. Please try speaking a little closer to the microphone." }, { status: 422, headers: cors });
        return Response.json({ transcript }, { headers: { ...cors, "cache-control": "no-store" } });
      } catch (error) {
        console.error("Cam Era speech transcription failed:", error);
        return Response.json({ error: "Cam Era's free speech allowance may be temporarily unavailable, or the recording could not be processed. Please try again later." }, { status: 503, headers: cors });
      }
    }

    if (url.pathname === "/assistant" && request.method === "POST") {
      if (!env.AI) return Response.json({ error: "The assistant model is not configured yet." }, { status: 503, headers: cors });
      const auth = request.headers.get("authorization") || "";
      const token = auth.match(/^Bearer\s+(.+)$/i)?.[1];
      if (!token) return Response.json({ error: "Please sign in to use Cam Era's assistant." }, { status: 401, headers: cors });
      const authCheck = await fetch("https://daijqzghdydvmugogdky.supabase.co/auth/v1/user", {
        headers: { apikey: env.SUPABASE_ANON_KEY, authorization: "Bearer " + token }
      });
      if (!authCheck.ok) return Response.json({ error: "Your session could not be verified. Please sign in again." }, { status: 401, headers: cors });
      const user = await authCheck.json();
      let body;
      try { body = await request.json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400, headers: cors }); }
      const incoming = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
      const messages = [];
      for (const item of incoming) {
        if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") continue;
        const content = item.content.trim().slice(0, 1800);
        if (content) messages.push({ role: item.role, content });
      }
      if (!messages.length || messages[messages.length - 1].role !== "user") {
        return Response.json({ error: "Send a message to continue." }, { status: 400, headers: cors });
      }
      const totalChars = messages.reduce((sum, item) => sum + item.content.length, 0);
      if (totalChars > 10000) return Response.json({ error: "Please shorten the conversation and try again." }, { status: 413, headers: cors });
      const category = typeof body.category === "string" ? body.category.slice(0, 60) : "General";
      const media = body.media && typeof body.media === "object" ? body.media : {};
      const system = [
        "You are Cam Era, a capable, friendly camera-first assistant. You can also answer ordinary questions naturally; do not reject a message merely because it is not a camera command. Be useful, accurate, clear and conversational.",
        "Cam Era helps people use cameras and visual media: start and stop the camera, switch front and rear cameras, capture photos, upload images and videos, read visible English text from images with on-device OCR, identify and count common objects supported by the on-device detector, make basic photo adjustments, compare simple portrait colour treatments, create simple event artwork, record short event clips, save creations and review saved media.",
        "Treat the selected workspace as context, never as a restriction. If a request belongs to another Cam Era workspace, explain the best place to do it and give a short practical next step. Do not tell users to repeat a command that the app already supports.",
        "When the user asks you to perform a camera action, use direct and concise language. Do not claim the camera has started, stopped, captured, saved, edited or recorded anything unless the app has confirmed that action. If a task needs a photo, ask the user to capture or upload one.",
        "The conversation service receives text messages and media-presence flags only; it does not receive the actual image or video pixels in this route. Never pretend that you can see or analyse an image from those flags. For image inspection, guide the user to the workspace's on-device OCR or object-detection tools, and explain when a requested visual capability is not yet implemented.",
        "Be clear about current limitations: on-device object detection recognises only the classes supported by its model; OCR currently extracts visible English text; measurements are approximate and require a known-size reference; video can be recorded and saved but automatic video understanding/editing is not connected; arbitrary text-to-image generation and advanced generative photo editing are not connected.",
        "If a request is outside Cam Era's current tools, explain the limitation honestly and offer the closest available action. Do not repeatedly answer with generic error-like wording. Never invent results or claim to have accessed the user's camera, files or account.",
        "Keep replies concise but substantive. Ask only one useful follow-up question when needed.",
        "Current workspace: " + category + ". The current display contains an image: " + Boolean(media.hasImage) + "; a video: " + Boolean(media.hasVideo) + "."
      ].join("\n");
      try {
        const result = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
          messages: [{ role: "system", content: system }, ...messages],
          max_tokens: 480,
          temperature: 0.55
        });
        const answer = typeof result?.response === "string" ? result.response.trim() : "";
        if (!answer) throw new Error("The model returned an empty answer.");
        return Response.json({ reply: answer, model: "llama-3.1-8b-instruct-fp8-fast" }, {
          headers: { ...cors, "cache-control": "no-store" }
        });
      } catch (error) {
        console.error("Cam Era Workers AI request failed:", error);
        return Response.json({
          error: "Cam Era's assistant model request failed.",
          detail: String(error?.message || "Unknown Workers AI error").slice(0, 220)
        }, { status: 503, headers: cors });
      }
    }

    if (!url.pathname.startsWith("/mcp")) return new Response("Not found", { status: 404, headers: cors });
    if (!env.SUPABASE_MCP_URL) return new Response("Cam Era upstream is not configured.", { status: 503, headers: cors });

    const suffix = url.pathname.slice("/mcp".length);
    const upstreamUrl = new URL(env.SUPABASE_MCP_URL);
    upstreamUrl.pathname = upstreamUrl.pathname.replace(/\/$/, "") + suffix;
    upstreamUrl.search = url.search;

    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.delete("content-length");
    const init = { method: request.method, headers, redirect: "manual" };
    if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;

    const response = await fetch(new Request(upstreamUrl.toString(), init));
    const responseHeaders = new Headers(response.headers);
    for (const [key, value] of Object.entries(cors)) responseHeaders.set(key, value);
    responseHeaders.set("cache-control", "no-store");

    const publicResource = url.origin + "/mcp";
    const isResourceMetadata = url.pathname.endsWith("/oauth-protected-resource");
    const challenge = responseHeaders.get("www-authenticate");
    if (challenge) responseHeaders.set("www-authenticate", challenge.replace(/resource_metadata="[^"]+"/g, 'resource_metadata="' + publicResource + '/oauth-protected-resource"'));

    if (isResourceMetadata && response.ok) {
      const metadata = await response.json();
      metadata.resource = publicResource;
      responseHeaders.delete("content-length");
      responseHeaders.set("content-type", "application/json; charset=utf-8");
      return new Response(JSON.stringify(metadata), { status: response.status, statusText: response.statusText, headers: responseHeaders });
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
  }
};
