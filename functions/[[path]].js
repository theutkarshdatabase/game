export async function onRequest(context) {
  const { request, next } = context;

  // 1. Try to serve your own files first (index.html, utk.html, game_patched.js, etc.)
  const localResponse = await next();
  if (localResponse.status !== 404) {
    return localResponse;
  }

  // 2. If the file isn't in your repo (models, audio, fonts, API), fetch it from bapkarasta.com
  const url = new URL(request.url);
  const targetUrl = `https://bapkarasta.com${url.pathname}${url.search}`;

  const proxyHeaders = new Headers(request.headers);
  proxyHeaders.set("Host", "bapkarasta.com");
  proxyHeaders.set("Origin", "https://bapkarasta.com");
  proxyHeaders.set("Referer", "https://bapkarasta.com/");

  const proxyRequest = new Request(targetUrl, {
    method: request.method,
    headers: proxyHeaders,
    body: request.method !== "GET" && request.method !== "HEAD" ? request.body : undefined,
    redirect: "follow",
  });

  const response = await fetch(proxyRequest);

  // 3. Return the response with clean headers
  const newHeaders = new Headers(response.headers);
  newHeaders.set("Access-Control-Allow-Origin", "*");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}
