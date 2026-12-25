function parseQuality(params) {
  for (const param of params) {
    const [key, value] = param.trim().split("=");
    if (key && key.toLowerCase() === "q" && value !== undefined) {
      const q = Number.parseFloat(value);
      return Number.isNaN(q) ? 0 : q;
    }
  }
  return 1;
}

function prefersMarkdown(acceptHeader) {
  if (!acceptHeader) return false;

  let mdQ = 0;
  let htmlQ = 0;

  for (const part of acceptHeader.split(",")) {
    const [rawType, ...params] = part.trim().split(";");
    const type = rawType.trim().toLowerCase();
    const q = parseQuality(params);

    if (type === "text/markdown") {
      mdQ = Math.max(mdQ, q);
    } else if (type === "text/html") {
      htmlQ = Math.max(htmlQ, q);
    }
  }

  return mdQ > 0 && mdQ >= htmlQ;
}

function appendVaryAccept(headers) {
  const existing = headers.get("Vary");
  if (!existing) {
    headers.set("Vary", "Accept");
    return;
  }
  const tokens = existing.split(",").map((v) => v.trim().toLowerCase());
  if (!tokens.includes("accept")) {
    headers.set("Vary", `${existing}, Accept`);
  }
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  if (url.pathname === "/game" || url.pathname === "/game/") {
    return Response.redirect(new URL(`/games/${url.search}`, url.origin), 301);
  }
  const isHome = url.pathname === "/" || url.pathname === "/index.html";
  const isRead = request.method === "GET" || request.method === "HEAD";

  if (!isHome || !isRead) {
    return next();
  }

  if (prefersMarkdown(request.headers.get("Accept"))) {
    const mdUrl = new URL("/index.md", url.origin);
    const asset = await env.ASSETS.fetch(mdUrl);
    if (asset.ok) {
      const headers = new Headers(asset.headers);
      headers.set("Content-Type", "text/markdown; charset=utf-8");
      headers.set("Content-Signal", "ai-train=no, search=yes, ai-input=yes");
      headers.set("X-Content-Type-Options", "nosniff");
      if (!headers.has("Link")) {
        headers.set("Link", '</index.md>; rel="alternate"; type="text/markdown"');
      }
      appendVaryAccept(headers);

      return new Response(request.method === "HEAD" ? null : asset.body, {
        status: asset.status,
        headers,
      });
    }
  }

  const response = await next();
  const headers = new Headers(response.headers);
  appendVaryAccept(headers);
  const nullBody =
    request.method === "HEAD" ||
    response.status === 204 ||
    response.status === 205 ||
    response.status === 304;

  return new Response(nullBody ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
