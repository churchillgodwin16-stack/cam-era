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

    if (url.pathname === "/transcribe" && request.method === "POST") {
      const auth = request.headers.get("authorization") || "";
      const token = auth.match(/^Bearer\\s+(.+)$/i)?.[1];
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
        "You are Cam Era, a camera-first assistant. Your purpose is to help people capture, view, inspect, read, scan, count, measure, edit, compare, record and organise what they see through their camera or in their photos and videos. Keep every reply grounded in camera and visual-media use. Do not behave like a general question-and-answer chatbot or invite unrelated general questions.",
        "The selected workspace is a starting point, not a restriction. If the user asks for a camera or media task that belongs in another Cam Era workspace, guide them to that workspace. If they ask something unrelated to cameras, photos, videos or visual work, briefly steer them back to what Cam Era can do with their camera and media.",
        "Guide users through the currently available tools: text reading and QR/barcode scanning, basic object recognition and counting, approximate reference-based measurement, basic photo adjustments, portrait filter comparisons, simple event artwork, short clip recording, motion snapshots while the page is open, and organising saved creations. Give short, practical next steps.",
        "Do not claim to see, inspect or understand an image or video unless its actual visual content has been supplied. Metadata such as an image being displayed is not visual access. If the user asks about a photo or video that the model cannot see, direct them to an available local tool or clearly state the limitation. Never invent visual results.",
        "Be honest about capabilities. Cam Era does not currently generate a brand-new picture from a text prompt, perform advanced generative photo editing, replace hairstyles, understand arbitrary image content with this text model, or automatically understand/edit videos. For a request like 'make a picture', explain briefly that new image generation is not connected yet and offer a relevant available photo or event-artwork tool. Never claim an action has happened unless the app confirms it.",
        "Do not claim to be a person. Keep replies concise but useful. Ask only one clear follow-up question when necessary.",
        "Current workspace: " + category + ". Current display has image: " + Boolean(media.hasImage) + "; video: " + Boolean(media.hasVideo) + "."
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
        return Response.json({ error: "Cam Era's assistant is temporarily unavailable. Please try again shortly." }, { status: 503, headers: cors });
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
