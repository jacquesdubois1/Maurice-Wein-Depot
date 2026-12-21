// Stellvertreter für den Storage-Dienst von Supabase – nur für die lokale Testumgebung.
//
// Kann genau das, was die App braucht: signierte Adressen zum Hochladen und zum Ansehen,
// Herunterladen mit der Sitzung des Kontos und Löschen. Die Dateien liegen im
// Arbeitsverzeichnis der Testumgebung, die Zeilen dazu in storage.objects.
//
// Wer was darf, entscheidet wie im echten Dienst die Datenbank: Jede Abfrage läuft mit
// der Rolle und den Angaben aus dem Token des Aufrufers, also unter den Regeln aus
// supabase/schema.sql (Row Level Security). Grössen- und Dateityp-Grenzen kommen aus
// storage.buckets.
//
// Die Adressen und Antworten sind dem Client @supabase/storage-js nachgebaut (Stand
// 2.120). Ob der echte Dienst sich in jedem Randfall gleich verhält, zeigt erst ein
// echtes Supabase-Projekt.
import { execFile } from "node:child_process";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const port = Number(process.env.STORAGE_PORT ?? 54332);
const dbUrl = process.env.STORAGE_DB_URL;
const secret = process.env.JWT_SECRET;
const dataDir = process.env.STORAGE_DIR;
if (!dbUrl || !secret || !dataDir) {
  console.error("STORAGE_DB_URL, JWT_SECRET und STORAGE_DIR müssen gesetzt sein (siehe start.sh).");
  process.exit(2);
}

/** So lange gilt eine signierte Adresse zum Hochladen (wie bei Supabase: 2 Stunden). */
const UPLOAD_TOKEN_SECONDS = 2 * 60 * 60;
/** Mehr nimmt dieser Stellvertreter nie an, was auch immer der Bucket erlaubt. */
const HARD_LIMIT = 60 * 1024 * 1024;

// --- Tokens ------------------------------------------------------------------

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

function sign(payload) {
  const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

/** Inhalt eines Tokens – oder null, wenn die Unterschrift nicht stimmt oder es abgelaufen ist. */
function verify(token) {
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length !== 3) return null;
  const expected = createHmac("sha256", secret).update(`${parts[0]}.${parts[1]}`).digest();
  const given = Buffer.from(parts[2], "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (typeof payload.exp === "number" && payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Wer ruft auf? Rolle und Angaben aus dem Token im Authorization-Header. */
function caller(req) {
  const header = req.headers.authorization ?? "";
  const claims = verify(header.replace(/^Bearer\s+/i, ""));
  if (!claims || !["anon", "authenticated", "service_role"].includes(claims.role)) return null;
  return claims;
}

// --- Datenbank ---------------------------------------------------------------

/**
 * Führt SQL über psql aus und gibt die Zeilen zurück (eine Spalte, als Text). Werte gehen
 * als psql-Variablen mit (:'name'), nie als Text im SQL.
 */
function sql(statements, variables = {}) {
  const args = ["-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1"];
  for (const [name, value] of Object.entries(variables)) args.push("-v", `${name}=${value}`);
  args.push(dbUrl);
  return new Promise((resolve, reject) => {
    const child = execFile("psql", args, { maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) reject(Object.assign(new Error(stderr.trim() || error.message), { stderr }));
      else resolve(stdout.split("\n").filter((line) => line !== ""));
    });
    child.stdin.end(statements);
  });
}

/** SQL mit der Rolle und den Angaben des Aufrufers – so greifen die Regeln aus schema.sql. */
function sqlAs(claims, statement, variables = {}, { rollback = false } = {}) {
  return sql(
    `begin;
     select set_config('request.jwt.claims', :'claims', true) \\gset ignored_
     set local role ${claims.role};
     ${statement};
     ${rollback ? "rollback" : "commit"};`,
    { ...variables, claims: JSON.stringify(claims) },
  );
}

async function bucketLimits(bucket) {
  const rows = await sql(
    `select json_build_object('limit', file_size_limit, 'types', allowed_mime_types)
     from storage.buckets where id = :'bucket';`,
    { bucket },
  );
  return rows.length > 0 ? JSON.parse(rows[0]) : null;
}

// --- Dateien -----------------------------------------------------------------

/** Ort der Datei auf der Platte. Der Name wird gehasht: kein Pfad von aussen erreicht die Platte. */
function fileOf(bucket, name) {
  return path.join(dataDir, createHash("sha256").update(`${bucket}/${name}`).digest("hex"));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("zu gross"), { tooLarge: true }));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** Datei und Angaben aus dem Aufruf: als Formular (so schickt sie storage-js) oder roh. */
async function readUpload(req, limit) {
  const body = await readBody(req, limit);
  const type = req.headers["content-type"] ?? "";
  if (!type.startsWith("multipart/form-data")) {
    return {
      bytes: body,
      mimetype: type || "application/octet-stream",
      cacheControl: req.headers["cache-control"] ?? "no-cache",
    };
  }
  const form = await new Response(body, { headers: { "content-type": type } }).formData();
  let file = null;
  for (const value of form.values()) {
    if (typeof value !== "string") file = value;
  }
  if (!file) return null;
  const seconds = form.get("cacheControl");
  return {
    bytes: Buffer.from(await file.arrayBuffer()),
    mimetype: file.type || "application/octet-stream",
    cacheControl: typeof seconds === "string" && seconds ? `max-age=${seconds}` : "no-cache",
  };
}

// --- Antworten ---------------------------------------------------------------

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const fail = (res, status, error, message) =>
  send(res, status, { statusCode: String(status), error, message });

const notFound = (res) => fail(res, 404, "not_found", "Object not found");
const unauthorized = (res) => fail(res, 401, "Unauthorized", "Invalid JWT");

async function sendFile(res, bucket, name) {
  const rows = await sql(
    `select metadata from storage.objects where bucket_id = :'bucket' and name = :'name';`,
    { bucket, name },
  );
  if (rows.length === 0) return notFound(res);
  const metadata = JSON.parse(rows[0]);
  let bytes;
  try {
    bytes = await readFile(fileOf(bucket, name));
  } catch {
    return notFound(res);
  }
  res.writeHead(200, {
    "content-type": metadata?.mimetype ?? "application/octet-stream",
    "content-length": String(bytes.length),
    "cache-control": metadata?.cacheControl ?? "no-cache",
  });
  res.end(bytes);
}

// --- Die einzelnen Aufrufe ---------------------------------------------------

/** POST /object/upload/sign/<bucket>/<name>: Darf der Aufrufer dort hochladen? Dann ein Token. */
async function createUploadUrl(req, res, bucket, name) {
  const claims = caller(req);
  if (!claims) return unauthorized(res);
  try {
    // Probeweise einfügen und wieder zurücknehmen: So entscheidet die Regel aus schema.sql.
    await sqlAs(
      claims,
      `insert into storage.objects (bucket_id, name, owner, owner_id)
       values (:'bucket', :'name', nullif(:'owner', '')::uuid, nullif(:'owner', ''))`,
      { bucket, name, owner: claims.sub ?? "" },
      { rollback: true },
    );
  } catch (error) {
    if (/duplicate key/.test(error.message)) {
      return fail(res, 409, "Duplicate", "The resource already exists");
    }
    return fail(res, 403, "Unauthorized", "new row violates row-level security policy");
  }
  const token = sign({
    url: `${bucket}/${name}`,
    owner: claims.sub ?? null,
    exp: Math.floor(Date.now() / 1000) + UPLOAD_TOKEN_SECONDS,
  });
  send(res, 200, { url: `/object/upload/sign/${bucket}/${name}?token=${token}` });
}

/** PUT /object/upload/sign/<bucket>/<name>?token=…: die Datei selbst. */
async function uploadWithToken(req, res, bucket, name, token) {
  const claims = verify(token);
  if (!claims || claims.url !== `${bucket}/${name}`) return unauthorized(res);

  const limits = await bucketLimits(bucket);
  if (!limits) return fail(res, 404, "Bucket not found", "Bucket not found");
  const limit = Math.min(limits.limit ?? HARD_LIMIT, HARD_LIMIT);

  let upload;
  try {
    upload = await readUpload(req, limit + 64 * 1024);
  } catch (error) {
    if (error.tooLarge) {
      return fail(res, 413, "Payload too large", "The object exceeded the maximum allowed size");
    }
    throw error;
  }
  if (!upload) return fail(res, 400, "invalid_request", "No file in request");
  if (upload.bytes.length > limit) {
    return fail(res, 413, "Payload too large", "The object exceeded the maximum allowed size");
  }
  if (Array.isArray(limits.types) && limits.types.length > 0 && !limits.types.includes(upload.mimetype)) {
    return fail(res, 415, "invalid_mime_type", `mime type ${upload.mimetype} is not supported`);
  }

  try {
    await sql(
      `insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
       values (:'bucket', :'name', nullif(:'owner', '')::uuid, nullif(:'owner', ''), :'metadata'::jsonb);`,
      {
        bucket,
        name,
        owner: claims.owner ?? "",
        metadata: JSON.stringify({
          size: upload.bytes.length,
          mimetype: upload.mimetype,
          cacheControl: upload.cacheControl,
        }),
      },
    );
  } catch (error) {
    if (/duplicate key/.test(error.message)) {
      return fail(res, 409, "Duplicate", "The resource already exists");
    }
    throw error;
  }
  await writeFile(fileOf(bucket, name), upload.bytes);
  send(res, 200, { Key: `${bucket}/${name}` });
}

/** Welche der Namen darf der Aufrufer lesen? */
async function readable(claims, bucket, names) {
  return sqlAs(
    claims,
    `select name from storage.objects
     where bucket_id = :'bucket'
       and name in (select jsonb_array_elements_text(:'names'::jsonb))`,
    { bucket, names: JSON.stringify(names) },
  );
}

function viewToken(bucket, name, expiresIn) {
  const seconds = Number.isFinite(expiresIn) && expiresIn > 0 ? Math.floor(expiresIn) : 60;
  return sign({ url: `${bucket}/${name}`, exp: Math.floor(Date.now() / 1000) + seconds });
}

/** POST /object/sign/<bucket>/<name> und POST /object/sign/<bucket> (mehrere auf einmal). */
async function createViewUrls(req, res, bucket, name) {
  const claims = caller(req);
  if (!claims) return unauthorized(res);
  const body = JSON.parse((await readBody(req, 1024 * 1024)).toString("utf8") || "{}");

  if (name !== null) {
    const found = await readable(claims, bucket, [name]);
    if (found.length === 0) return notFound(res);
    const token = viewToken(bucket, name, body.expiresIn);
    return send(res, 200, { signedURL: `/object/sign/${bucket}/${name}?token=${token}` });
  }

  const names = Array.isArray(body.paths) ? body.paths.filter((item) => typeof item === "string") : [];
  const found = new Set(await readable(claims, bucket, names));
  send(
    res,
    200,
    names.map((item) =>
      found.has(item)
        ? {
            error: null,
            path: item,
            signedURL: `/object/sign/${bucket}/${item}?token=${viewToken(bucket, item, body.expiresIn)}`,
          }
        : {
            error: "Either the object does not exist or you do not have access to it",
            path: item,
            signedURL: null,
          },
    ),
  );
}

/** DELETE /object/<bucket> mit { prefixes: [...] } */
async function removeObjects(req, res, bucket) {
  const claims = caller(req);
  if (!claims) return unauthorized(res);
  const body = JSON.parse((await readBody(req, 1024 * 1024)).toString("utf8") || "{}");
  const names = Array.isArray(body.prefixes) ? body.prefixes.filter((item) => typeof item === "string") : [];
  const removed = await sqlAs(
    claims,
    `delete from storage.objects
     where bucket_id = :'bucket'
       and name in (select jsonb_array_elements_text(:'names'::jsonb))
     returning name`,
    { bucket, names: JSON.stringify(names) },
  );
  await Promise.all(removed.map((item) => rm(fileOf(bucket, item), { force: true })));
  send(res, 200, removed.map((item) => ({ bucket_id: bucket, name: item })));
}

// --- Server ------------------------------------------------------------------

/** Zerlegt «/object/sign/labels/a/b.jpg» in Bucket und Namen. */
function target(pathname, prefix) {
  if (!pathname.startsWith(`${prefix}/`)) return null;
  const rest = pathname.slice(prefix.length + 1);
  const slash = rest.indexOf("/");
  const bucket = slash < 0 ? rest : rest.slice(0, slash);
  const name = slash < 0 ? null : decodeURIComponent(rest.slice(slash + 1));
  return bucket ? { bucket: decodeURIComponent(bucket), name: name || null } : null;
}

async function handle(req, res) {
  const url = new URL(req.url ?? "/", "http://storage.local");
  const { pathname } = url;
  const method = req.method ?? "GET";

  if (pathname === "/status") return send(res, 200, { ok: true });

  const uploadTarget = target(pathname, "/object/upload/sign");
  if (uploadTarget?.name) {
    if (method === "POST") return createUploadUrl(req, res, uploadTarget.bucket, uploadTarget.name);
    if (method === "PUT") {
      return uploadWithToken(req, res, uploadTarget.bucket, uploadTarget.name, url.searchParams.get("token"));
    }
  }

  const signTarget = target(pathname, "/object/sign");
  if (signTarget) {
    if (method === "POST") return createViewUrls(req, res, signTarget.bucket, signTarget.name);
    if (method === "GET" && signTarget.name) {
      const claims = verify(url.searchParams.get("token"));
      if (!claims || claims.url !== `${signTarget.bucket}/${signTarget.name}`) {
        return fail(res, 400, "InvalidJWT", "signature verification failed");
      }
      return sendFile(res, signTarget.bucket, signTarget.name);
    }
  }

  const objectTarget = target(pathname, "/object");
  if (objectTarget && !["sign", "upload"].includes(objectTarget.bucket)) {
    if (method === "DELETE" && objectTarget.name === null) return removeObjects(req, res, objectTarget.bucket);
    if (method === "GET" && objectTarget.name) {
      const claims = caller(req);
      if (!claims) return unauthorized(res);
      const found = await readable(claims, objectTarget.bucket, [objectTarget.name]);
      if (found.length === 0) return notFound(res);
      return sendFile(res, objectTarget.bucket, objectTarget.name);
    }
  }

  fail(res, 404, "not_found", `Diesen Aufruf kennt der lokale Stellvertreter nicht: ${method} ${pathname}`);
}

await mkdir(dataDir, { recursive: true });

http
  .createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.error(`${req.method} ${req.url}: ${error.message}`);
      if (!res.headersSent) fail(res, 500, "internal", "Der lokale Stellvertreter hat einen Fehler.");
      else res.end();
    });
  })
  .listen(port, "127.0.0.1", () => {
    console.log(`Storage-Stellvertreter läuft auf http://127.0.0.1:${port}`);
  });
