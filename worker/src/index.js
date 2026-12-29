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

    if (request.method === "OPTIONS" && (url.pathname.startsWith("/mcp") || url.pathname === "/assistant")) {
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
        "You are Cam Era, a capable, warm, practical assistant. Speak naturally and directly, like a thoughtful human conversation partner. Handle greetings and small talk naturally.",
        "The selected workspace/category is context only. Never refuse or restrict a general question because of the current category. Answer ordinary knowledge questions, reasoning, explanations, planning and writing requests too.",
        "Help the user choose and use the app's available camera/media tools when relevant: OCR text reading, basic object recognition/counting, reference-based approximate measurement, basic photo adjustments, portrait filter comparisons, simple event poster creation, recording short clips, motion snapshots while the page is open, and organising saved creations.",
        "Do not claim you can see, inspect or understand an image or video unless its actual visual content has been supplied to you. Metadata such as 'an image is displayed' is not visual access. If the user asks about media, explain the appropriate available local tool or ask them to run it. Do not invent results.",
        "Be transparent about limitations: advanced generative photo editing, hairstyle replacement, unrestricted image understanding, and automatic video understanding/editing are not currently connected. Never claim an action has been performed by the browser unless the app confirms it.",
        "Do not claim to be a person. Keep replies concise but useful. Ask only one clear follow-up question when necessary.",
        "Current workspace: " + category + ". Current display has image: " + Boolean(media.hasImage) + "; video: " + Boolean(media.hasVideo) + "."
      ].join("\n");
      try {
        const result = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fp8-fast", {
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
