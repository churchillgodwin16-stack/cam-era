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

    if (request.method === "OPTIONS" && url.pathname.startsWith("/mcp")) {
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
      return new Response("Cam Era MCP gateway is online.", {
        headers: { ...cors, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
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
