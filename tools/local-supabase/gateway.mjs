// Kleiner Ersatz für das Supabase-API-Gateway: leitet /auth/v1, /rest/v1 und
// /storage/v1 an die lokalen Dienste weiter und beantwortet CORS-Anfragen.
import http from "node:http";

const port = Number(process.env.API_PORT ?? 54321);
const routes = [
  ["/auth/v1", Number(process.env.AUTH_PORT ?? 54330)],
  ["/rest/v1", Number(process.env.REST_PORT ?? 54331)],
  ["/storage/v1", Number(process.env.STORAGE_PORT ?? 54332)],
];

function corsHeaders(req) {
  return {
    "access-control-allow-origin": req.headers.origin ?? "*",
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD",
    "access-control-allow-headers":
      req.headers["access-control-request-headers"] ??
      "authorization,apikey,content-type,x-client-info,x-upsert,prefer,range",
    "access-control-expose-headers": "content-range,content-length,x-total-count",
    "access-control-max-age": "3600",
    vary: "origin",
  };
}

http
  .createServer((req, res) => {
    const url = req.url ?? "/";
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders(req)).end();
      return;
    }
    const route = routes.find(
      ([prefix]) =>
        url === prefix || url.startsWith(`${prefix}/`) || url.startsWith(`${prefix}?`),
    );
    if (!route) {
      res.writeHead(404, { "content-type": "application/json", ...corsHeaders(req) });
      res.end(JSON.stringify({ message: `Keine Route für ${url}` }));
      return;
    }
    const [prefix, upstreamPort] = route;
    const upstream = http.request(
      {
        host: "127.0.0.1",
        port: upstreamPort,
        method: req.method,
        path: url.slice(prefix.length) || "/",
        headers: { ...req.headers, host: `127.0.0.1:${upstreamPort}` },
      },
      (up) => {
        const headers = { ...up.headers };
        for (const name of Object.keys(headers)) {
          if (name.startsWith("access-control-")) delete headers[name];
        }
        res.writeHead(up.statusCode ?? 502, { ...headers, ...corsHeaders(req) });
        up.pipe(res);
      },
    );
    upstream.on("error", (error) => {
      res.writeHead(502, { "content-type": "application/json", ...corsHeaders(req) });
      res.end(JSON.stringify({ message: "Dienst nicht erreichbar", detail: String(error) }));
    });
    req.pipe(upstream);
  })
  .listen(port, "127.0.0.1", () => {
    console.log(`Gateway läuft auf http://127.0.0.1:${port}`);
  });
