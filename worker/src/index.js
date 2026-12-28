export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/.well-known/openai-apps-challenge") {
      const token = env.OPENAI_APPS_CHALLENGE;
      if (!token) {
        return new Response("Challenge token not configured", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
        });
      }
      return new Response(token, {
        status: 200,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
    }

    if (url.pathname === "/" && request.method === "GET") {
      return new Response("Cam Era MCP gateway is online.", {
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
    }

    if (!url.pathname.startsWith("/mcp")) {
      return new Response("Not found", { status: 404 });
    }

    if (!env.SUPABASE_MCP_URL) {
      return new Response("Cam Era upstream is not configured.", { status: 503 });
    }

    const suffix = url.pathname.slice("/mcp".length);
    const upstreamUrl = new URL(env.SUPABASE_MCP_URL);
    upstreamUrl.pathname = upstreamUrl.pathname.replace(/\/$/, "") + suffix;
    upstreamUrl.search = url.search;

    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.delete("content-length");

    const init = {
      method: request.method,
      headers,
      redirect: "manual"
    };
    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }

    const response = await fetch(new Request(upstreamUrl.toString(), init));
    const responseHeaders = new Headers(response.headers);
    responseHeaders.set("cache-control", "no-store");

    const publicResource = url.origin + "/mcp";
    const isResourceMetadata = url.pathname.endsWith("/oauth-protected-resource");

    const challenge = responseHeaders.get("www-authenticate");
    if (challenge) {
      responseHeaders.set(
        "www-authenticate",
        challenge.replace(/resource_metadata="[^"]+"/g, 'resource_metadata="' + publicResource + '/oauth-protected-resource"')
      );
    }

    if (isResourceMetadata && response.ok) {
      const metadata = await response.json();
      metadata.resource = publicResource;
      responseHeaders.delete("content-length");
      responseHeaders.set("content-type", "application/json; charset=utf-8");
      return new Response(JSON.stringify(metadata), {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders
      });
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders
    });
  }
};
