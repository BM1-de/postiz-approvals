import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const asset = readFileSync(new URL("./review.js", import.meta.url));
const fields = [
  "id",
  "integrationId",
  "content",
  "title",
  "description",
  "image",
  "settings",
  "publishDate",
  "delay",
  "intervalInDays",
  "parentPostId",
  "updatedAt",
];

export function service({ origin, upstream, group, key, file, team }) {
  const groups = new Set(
    (group || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  );
  if (
    (!team && (!groups.size || !key || !file)) ||
    new URL(origin).origin !== origin
  )
    throw Error("Invalid settings");
  const db = new DatabaseSync(team ? ":memory:" : file);
  db.exec(`CREATE TABLE IF NOT EXISTS approvals (
    post TEXT NOT NULL, revision TEXT NOT NULL, reviewer TEXT NOT NULL,
    approved TEXT NOT NULL, PRIMARY KEY(post, revision))`);
  const find = db.prepare(
    "SELECT reviewer,approved FROM approvals WHERE post=? AND revision=?",
  );
  const save = db.prepare("INSERT OR IGNORE INTO approvals VALUES (?,?,?,?)");
  async function get(path, headers = {}) {
    const response = await fetch(new URL(path, upstream), {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw Error("Postiz unavailable");
    return response.json();
  }
  let cached,
    expires = 0;
  async function snapshot(id, writing) {
    const posts = await get("/api/public/posts/" + id);
    if (!Array.isArray(posts) || posts[0]?.id !== id) return null;
    const channel = posts[0].integrationId;
    if (
      !channel ||
      !posts.every(
        (p) =>
          p.integrationId === channel &&
          !p.deletedAt &&
          p.state === "DRAFT" &&
          Number.isFinite(Date.parse(p.updatedAt)),
      )
    )
      return null;
    if (team) {
      if (!(await team.eligible(channel))) return null;
    } else if (writing || Date.now() >= expires) {
      const channels = await get("/api/public/v1/integrations", {
        Authorization: key,
      });
      cached = new Set(
        channels
          .filter((c) => groups.has(c.customer?.id) && !c.disabled)
          .map((c) => c.id),
      );
      expires = Date.now() + 60000;
    }
    if (!team && !cached.has(channel)) return null;
    const data = posts.map((p) => fields.map((k) => p[k]));
    return {
      revision: createHash("sha256").update(JSON.stringify(data)).digest("hex"),
      posts,
      changed: Math.max(...posts.map((p) => Date.parse(p.updatedAt))),
    };
  }
  const server = createServer(async (req, res) => {
    if (team && /^\/api\/posts\/?(?:\?|$)/.test(req.url))
      return team.editor(req, res);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    function send(status, data = {}) {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    }
    try {
      if (
        team &&
        ["/_approvals/settings", "/_approvals/groups.js"].includes(req.url)
      )
        return await team.settings(req, res, send);
      if (req.url === "/_approvals/review.js" && req.method === "GET") {
        res.writeHead(200, {
          "Content-Type": "application/javascript; charset=utf-8",
        });
        return res.end(asset);
      }
      const id = /^\/_approvals\/([a-zA-Z0-9_-]{8,100})$/.exec(req.url)?.[1];
      if (!id || !["GET", "POST"].includes(req.method)) return send(404);
      let name, expected;
      if (req.method === "POST") {
        if (
          req.headers.origin !== origin ||
          req.headers["content-type"] !== "application/json"
        )
          return send(403);
        if (!(Number(req.headers["content-length"]) <= 2048)) return send(413);
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) body += chunk;
        let input;
        try {
          input = JSON.parse(body);
        } catch {
          return send(400);
        }
        name = typeof input?.name === "string" ? input.name.trim() : "";
        if (!name || name.length > 80 || /[\p{Cc}\p{Cf}]/u.test(name))
          return send(400);
        expected = input.revision;
      }
      const current = await snapshot(id, !!name);
      if (!current) return send(404);
      const { revision, posts, changed } = current;
      if (name) {
        if (expected !== revision) return send(409);
        if (!team) save.run(id, revision, name, new Date().toISOString());
      }
      send(200, {
        revision,
        changed,
        approval: team
          ? await team.decision(id, revision, posts, name)
          : (find.get(id, revision) ?? null),
      });
    } catch (e) {
      console.error("Request failed", e.code);
      send(e.message === "changed" ? 409 : 503);
    }
  });
  server.on("close", () => db.close());
  return server;
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  process.umask(0o077);
  const env = process.env;
  let team;
  if (env.TEAM_FILE) {
    const settings = JSON.parse(readFileSync(env.TEAM_FILE, "utf8"));
    const { team: create } = await import("./team.mjs");
    team = create({
      ...settings,
      origin: env.PUBLIC_ORIGIN,
      upstream: env.POSTIZ_URL,
    });
    setInterval(
      () => team.tick().catch((e) => console.error("Mail worker", e.code)),
      15000,
    );
  }
  service({
    team,
    origin: env.PUBLIC_ORIGIN,
    upstream: env.POSTIZ_URL,
    group: env.GROUP_ID,
    key: team ? undefined : readFileSync(env.KEY_FILE, "utf8").trim(),
    file: env.DB_FILE,
  }).listen(Number(env.PORT || 4191), env.LISTEN_HOST || "127.0.0.1");
}
