const encoder = new TextEncoder();
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const ALLOWED_ORIGINS = new Set(["https://padoxvytaly-sys.github.io"]);

function response(data, status = 200, origin = "") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, PUT, DELETE, OPTIONS",
      "access-control-allow-headers": "Authorization, Content-Type",
      "vary": "Origin"
    }
  });
}
function fail(message, status, origin) { return response({ error: message }, status, origin); }
function hex(bytes) { return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join(""); }
async function sha256(value) { return hex(await crypto.subtle.digest("SHA-256", typeof value === "string" ? encoder.encode(value) : value)); }
async function hmac(key, value) {
  const imported = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", imported, encoder.encode(value)));
}
function b64urlToBytes(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
let jwksCache = null;
let jwksExpires = 0;
async function getJwks() {
  if (jwksCache && Date.now() < jwksExpires) return jwksCache;
  const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!r.ok) throw new Error("Impossible de vérifier le jeton Firebase.");
  jwksCache = await r.json();
  jwksExpires = Date.now() + 45 * 60 * 1000;
  return jwksCache;
}
async function verifyFirebaseToken(token, projectId) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Jeton de connexion invalide.");
  const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
  if (header.alg !== "RS256" || !header.kid) throw new Error("Signature de connexion invalide.");
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== projectId || claims.iss !== "https://securetoken.google.com/" + projectId ||
      !claims.sub || claims.sub.length > 128 || claims.exp <= now || claims.iat > now + 60 ||
      claims.auth_time > now + 60) throw new Error("Session Firebase expirée ou invalide.");
  const jwks = await getJwks();
  const jwk = jwks.keys.find(k => k.kid === header.kid);
  if (!jwk) throw new Error("Clé de signature Firebase inconnue.");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), encoder.encode(parts[0] + "." + parts[1]));
  if (!valid) throw new Error("Signature Firebase invalide.");
  return claims;
}
async function getProfile(uid, token, env) {
  const url = "https://firestore.googleapis.com/v1/projects/" + env.FIREBASE_PROJECT_ID +
    "/databases/(default)/documents/users/" + encodeURIComponent(uid);
  const r = await fetch(url, { headers: { authorization: "Bearer " + token } });
  if (!r.ok) throw new Error("Profil DMA inaccessible.");
  const doc = await r.json();
  const f = doc.fields || {};
  const roles = f.roles?.arrayValue?.values?.map(v => v.stringValue) || (f.role?.stringValue ? [f.role.stringValue] : []);
  if (f.active?.booleanValue !== true || !roles.some(x => ["coach", "admin"].includes(x))) {
    throw new Error("Le Cloud DMA est réservé aux coachs et administrateurs actifs.");
  }
  return { roles };
}
function safePath(value) {
  const p = (value || "").replace(/^\/+|\/+$/g, "");
  if (!p) return "";
  const parts = p.split("/");
  if (parts.some(x => !x || x === "." || x === ".." || x.startsWith(".") || /[\\\\\u0000-\u001f]/.test(x))) {
    throw new Error("Chemin de fichier non autorisé.");
  }
  return parts.join("/");
}
function xmlDecode(s) { return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"); }
function xmlValues(xml, tag) {
  return [...xml.matchAll(new RegExp("<" + tag + ">([\\s\\S]*?)</" + tag + ">", "g"))].map(m => xmlDecode(m[1]));
}
function encodePath(path) { return path.split("/").map(encodeURIComponent).join("/"); }
function canonicalQuery(params) {
  return [...params.entries()].map(([k, v]) => [encodeURIComponent(k), encodeURIComponent(v)])
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
    .map(x => x[0] + "=" + x[1]).join("&");
}
async function s3Request(method, objectKey, query, body, contentType, env) {
  const endpoint = new URL(env.B2_ENDPOINT);
  const path = "/" + encodeURIComponent(env.B2_BUCKET) + (objectKey ? "/" + encodePath(objectKey) : "");
  const params = query || new URLSearchParams();
  const queryString = canonicalQuery(params);
  const url = endpoint.origin + path + (queryString ? "?" + queryString : "");
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const payloadHash = await sha256(body || new Uint8Array());
  const headers = { "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  if (contentType) headers["content-type"] = contentType;
  const allHeaders = { ...headers, host: endpoint.host };
  const headerNames = Object.keys(allHeaders).sort();
  const allSignedHeaders = headerNames.join(";");
  const canonicalHeaders = headerNames.map(k => k + ":" + String(allHeaders[k]).trim() + "\n").join("");
  const canonicalRequest = [method, path, queryString, canonicalHeaders, allSignedHeaders, payloadHash].join("\n");
  const scope = date + "/" + env.B2_REGION + "/s3/aws4_request";
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256(canonicalRequest)].join("\n");
  const kDate = await hmac(encoder.encode("AWS4" + env.B2_APPLICATION_KEY), date);
  const kRegion = await hmac(kDate, env.B2_REGION);
  const kService = await hmac(kRegion, "s3");
  const kSigning = await hmac(kService, "aws4_request");
  const signature = hex(await hmac(kSigning, stringToSign));
  headers.authorization = "AWS4-HMAC-SHA256 Credential=" + env.B2_KEY_ID + "/" + scope +
    ", SignedHeaders=" + allSignedHeaders + ", Signature=" + signature;
  return fetch(url, { method, headers, body: method === "GET" || method === "HEAD" ? undefined : body });
}
function scopePrefix(scope, uid) {
  if (scope === "private") return "private/" + uid + "/";
  if (scope === "shared") return "shared/";
  throw new Error("Espace demandé invalide.");
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET, PUT, DELETE, OPTIONS",
        "access-control-allow-headers": "Authorization, Content-Type",
        "access-control-max-age": "86400", vary: "Origin"
      }});
    }
    if (!ALLOWED_ORIGINS.has(origin)) return fail("Origine non autorisée.", 403, origin);
    if (!env.FIREBASE_PROJECT_ID || !env.B2_ENDPOINT || !env.B2_BUCKET || !env.B2_REGION ||
        !env.B2_KEY_ID || !env.B2_APPLICATION_KEY) return fail("Le serveur Cloud DMA n'est pas encore configuré.", 503, origin);
    try {
      const auth = request.headers.get("Authorization") || "";
      if (!auth.startsWith("Bearer ")) return fail("Connexion DMA requise.", 401, origin);
      const token = auth.slice(7);
      const claims = await verifyFirebaseToken(token, env.FIREBASE_PROJECT_ID);
      const profile = await getProfile(claims.sub, token, env);
      const url = new URL(request.url);
      const action = url.searchParams.get("action") || "list";
      const scope = url.searchParams.get("scope") || "private";
      const root = scopePrefix(scope, claims.sub);
      const relative = safePath(url.searchParams.get("path") || "");
      const key = root + relative;
      if (action === "list" && request.method === "GET") {
        const prefix = key ? key.replace(/\/$/, "") + "/" : root;
        const q = new URLSearchParams({ "list-type": "2", prefix, delimiter: "/" });
        const r = await s3Request("GET", "", q, null, null, env);
        if (!r.ok) return fail("Lecture du stockage impossible (" + r.status + ").", 502, origin);
        const xml = await r.text();
        const files = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map(m => {
          const block = m[1];
          const k = xmlValues(block, "Key")[0] || "";
          return { name: k.slice(prefix.length), key: k, size: Number(xmlValues(block, "Size")[0] || 0), updatedAt: xmlValues(block, "LastModified")[0] || "" };
        }).filter(x => x.name && !x.name.endsWith("/.keep"));
        const folders = xmlValues(xml, "CommonPrefixes").flatMap(block => xmlValues(block, "Prefix"))
          .map(p => p.slice(prefix.length).replace(/\/$/, "")).filter(Boolean);
        return response({ files, folders }, 200, origin);
      }
      if (action === "folder" && request.method === "PUT") {
        if (!relative) return fail("Nom de dossier manquant.", 400, origin);
        const r = await s3Request("PUT", key + "/.keep", null, new Uint8Array(), "application/octet-stream", env);
        return r.ok ? response({ ok: true }, 200, origin) : fail("Création du dossier impossible (" + r.status + ").", 502, origin);
      }
      if (action === "upload" && request.method === "PUT") {
        if (!relative || relative.split("/").some(part => !part)) return fail("Nom de fichier invalide.", 400, origin);
        const size = Number(request.headers.get("Content-Length") || 0);
        if (size > MAX_UPLOAD_BYTES) return fail("Fichier limité à 20 Mo.", 413, origin);
        const body = await request.arrayBuffer();
        if (body.byteLength > MAX_UPLOAD_BYTES) return fail("Fichier limité à 20 Mo.", 413, origin);
        const type = request.headers.get("Content-Type") || "application/octet-stream";
        const r = await s3Request("PUT", key, null, body, type, env);
        return r.ok ? response({ ok: true, name: relative, size: body.byteLength }, 200, origin) : fail("Envoi impossible (" + r.status + ").", 502, origin);
      }
      if (action === "download" && request.method === "GET") {
        const r = await s3Request("GET", key, null, null, null, env);
        if (!r.ok) return fail("Téléchargement impossible (" + r.status + ").", r.status === 404 ? 404 : 502, origin);
        const headers = new Headers({
          "access-control-allow-origin": origin,
          "content-type": r.headers.get("content-type") || "application/octet-stream",
          "content-disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(relative.split("/").pop() || "fichier"),
          "cache-control": "private, no-store",
          vary: "Origin"
        });
        return new Response(r.body, { status: 200, headers });
      }
      if (action === "delete" && request.method === "DELETE") {
        if (!relative || relative.endsWith("/.keep")) return fail("Suppression non autorisée.", 400, origin);
        const r = await s3Request("DELETE", key, null, null, null, env);
        return r.ok || r.status === 404 ? response({ ok: true }, 200, origin) : fail("Suppression impossible (" + r.status + ").", 502, origin);
      }
      return fail("Action non reconnue.", 400, origin);
    } catch (error) {
      return fail(error.message || "Erreur serveur.", 403, origin);
    }
  }
};
