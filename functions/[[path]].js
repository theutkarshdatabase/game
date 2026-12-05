export async function onRequest(context) {
  const { request, next } = context;

  // 1. Serve files that exist in your GitHub repo first (index.html, utk.html, etc.)
  const localResponse = await next();
  if (localResponse.status !== 404) {
    return localResponse;
  }

  // 2. Proxy missing files (game.js, audio, fonts, icons, 3D assets, API) from bapkarasta.com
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
  const newHeaders = new Headers(response.headers);
  newHeaders.set("Access-Control-Allow-Origin", "*");

  // 3. Auto-patch JS files on the fly
  if (url.pathname.endsWith(".js") && response.ok) {
    let js = await response.text();

    js = js.replace(/\b(window|document|self)\.location\b/g, "__FAKE_LOC");
    js = js.replace(
      /(?<![.\w$])location\.(href|origin|hostname|host|protocol|pathname|search|hash)\b/g,
      "__FAKE_LOC.$1"
    );

    const patchHeader =
      'const __FAKE_LOC = new URL("https://bapkarasta.com/");\n' +
      '__FAKE_LOC.reload = () => window.location.reload();\n' +
      '__FAKE_LOC.assign = (u) => window.location.assign(u);\n' +
      '__FAKE_LOC.replace = (u) => window.location.replace(u);\n' +
      'if (!window.__NET_PATCHED) {\n' +
      '  window.__NET_PATCHED = true;\n' +
      '  const __fixUrl = (u) => typeof u === "string" ? u.replace(/^https?:\\/\\/bapkarasta\\.com/, window.location.origin) : u;\n' +
      '  const __origFetch = window.fetch.bind(window);\n' +
      '  window.fetch = (input, init) => {\n' +
      '    if (typeof input === "string") input = __fixUrl(input);\n' +
      '    else if (input instanceof URL) input = __fixUrl(input.href);\n' +
      '    else if (input instanceof Request) input = new Request(__fixUrl(input.url), input);\n' +
      '    return __origFetch(input, init);\n' +
      '  };\n' +
      '  const __OrigAudio = window.Audio;\n' +
      '  window.Audio = function(src) { return src !== undefined ? new __OrigAudio(__fixUrl(src)) : new __OrigAudio(); };\n' +
      '  const __origOpen = XMLHttpRequest.prototype.open;\n' +
      '  XMLHttpRequest.prototype.open = function(m, u, ...rest) {\n' +
      '    return __origOpen.call(this, m, __fixUrl(u), ...rest);\n' +
      '  };\n' +
      '}\n';

    newHeaders.delete("content-length");
    newHeaders.delete("content-encoding");
    newHeaders.delete("etag");

    return new Response(patchHeader + js, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}
