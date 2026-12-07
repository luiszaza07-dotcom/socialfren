const DEFAULT_ORIGIN = "https://socialfren-prueba.onrender.com";

export default {
  async fetch(request, env) {
    const originUrl = env.ORIGIN_URL || DEFAULT_ORIGIN;
    let origin;

    try {
      origin = new URL(originUrl);
      if (origin.protocol !== "https:") {
        return new Response("ORIGIN_URL debe usar HTTPS.", { status: 500 });
      }
    } catch {
      return new Response("ORIGIN_URL no es una URL válida.", { status: 500 });
    }

    const incomingUrl = new URL(request.url);
    const upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, origin);
    const headers = new Headers(request.headers);
    headers.delete("host");

    const init = {
      method: request.method,
      headers,
      redirect: "manual",
    };
    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }

    try {
      return await fetch(new Request(upstreamUrl, init));
    } catch {
      return new Response("No se pudo conectar con el servidor de Socialfren en Render.", {
        status: 502,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
  },
};
