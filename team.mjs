import pg from "pg";
import nodemailer from "nodemailer";
import { readFileSync } from "node:fs";
import { request } from "node:http";
const script = readFileSync(new URL("./groups.js", import.meta.url));
const email = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
export function addresses(raw) {
  if (!Array.isArray(raw) || raw.length > 31) throw Error("address");
  const out = raw.map((x) => x.trim().toLowerCase());
  if (out.some((x) => x.length > 254 || !email.test(x))) throw Error("address");
  return [...new Set(out)];
}
export function recipients(row) {
  const comment = row.kind === "comment";
  if (!row[comment ? "comments" : "approvals"]) return [];
  return addresses([
    ...new Set(
      [
        ...(row[comment ? "comment_to" : "approval_to"] || []),
        row.email,
      ].filter(Boolean),
    ),
  ]);
}
export function team({
  connection,
  smtp,
  origin,
  upstream,
  org,
  transport,
  language = "en",
}) {
  const pool = new pg.Pool({
    ...connection,
    max: 5,
    connectionTimeoutMillis: 3000,
    options:
      "-c search_path=postiz_approvals,public -c timezone=UTC -c statement_timeout=5000",
  });
  pool.on("error", (e) => console.error("Database connection", e.code));
  const mail =
    transport ||
    nodemailer.createTransport({
      ...smtp,
      requireTLS: true,
      connectionTimeout: 8000,
      socketTimeout: 20000,
    });
  const query = (q, a) => pool.query(q, a).then((x) => x.rows);
  async function transaction(fn) {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const value = await fn((q, a) => c.query(q, a).then((x) => x.rows));
      await c.query("COMMIT");
      return value;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  }
  async function self(req) {
    if (!req.headers.cookie) return null;
    const r = await fetch(upstream + "/api/user/self", {
      headers: { cookie: req.headers.cookie },
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) return null;
    const user = await r.json();
    return user.orgId === org && user.id && !user.impersonate ? user : null;
  }
  async function settings(req, res, send) {
    if (req.url === "/_approvals/groups.js") {
      res.writeHead(200, {
        "Content-Type": "application/javascript; charset=utf-8",
      });
      res.end(script);
      return;
    }
    if (
      req.headers["x-review-settings"] !== "1" ||
      !["GET", "PUT"].includes(req.method)
    )
      return send(403);
    const admin = await self(req);
    if (!admin || !["ADMIN", "SUPERADMIN"].includes(admin.role))
      return send(403);
    if (req.method === "GET") {
      const rows = await query(
        `SELECT g.id,g.name,c.enabled,c.required,coalesce(c.comments,false) comments,c.approvals,
       c.comment_to,c.approval_to,coalesce(c.version,0) version FROM groups g LEFT JOIN configuration c USING(id) WHERE g.org=$1`,
        [org],
      );
      return send(200, rows);
    }
    if (
      req.headers.origin !== origin ||
      req.headers["content-type"] !== "application/json" ||
      !(+req.headers["content-length"] <= 16384)
    )
      return send(403);
    let body = "";
    req.setEncoding("utf8");
    for await (const s of req) body += s;
    let v;
    try {
      v = JSON.parse(body);
      if (
        !Number.isInteger(v.version) ||
        typeof v.id !== "string" ||
        ["enabled", "required", "comments", "approvals"].some(
          (k) => typeof v[k] !== "boolean",
        ) ||
        (!v.enabled && v.required)
      )
        return send(400);
      if (v.comment_to.length > 30 || v.approval_to.length > 30)
        return send(400);
      v.comment_to = addresses(v.comment_to);
      v.approval_to = addresses(v.approval_to);
    } catch {
      return send(400);
    }
    const rows = await query(
      `INSERT INTO configuration AS c(id,enabled,required,comments,approvals,comment_to,approval_to,version)
     SELECT id,$2,$3,$4,$5,$6,$7,1 FROM groups WHERE id=$1 AND org=$8
     ON CONFLICT(id) DO UPDATE SET enabled=$2,required=$3,comments=$4,approvals=$5,comment_to=$6,approval_to=$7,
     version=c.version+1 WHERE c.version=$9 RETURNING version`,
      [
        v.id,
        v.enabled,
        v.required,
        v.comments,
        v.approvals,
        v.comment_to,
        v.approval_to,
        org,
        v.version,
      ],
    );
    return send(rows.length ? 200 : 409, rows[0]);
  }
  async function eligible(channel) {
    return (
      (
        await query(
          "select 1 from channels i join configuration c on c.id=i.customer where i.id=$1 and i.org=$2 and c.enabled",
          [channel, org],
        )
      ).length > 0
    );
  }
  async function decision(id, revision, posts, name) {
    if (name)
      return transaction(async (q) => {
        for (const p of posts) {
          const row = (
            await q(
              `select e.stamp,e.changed from entries e join channels i on i.id=e.channel join configuration c on c.id=i.customer
       where e.id=$1 and e.org=$2 and e.state='DRAFT' and c.enabled and i.id=$3`,
              [p.id, org, p.integrationId],
            )
          )[0];
          if (!row || +new Date(row.changed) !== Date.parse(p.updatedAt))
            throw Error("changed");
          await q(
            "insert into permits values($1,$2,$3) on conflict(post) do update set stamp=$3,root=$2",
            [p.id, id, row.stamp],
          );
        }
        const rows = await q(
          "insert into decisions(post,revision,reviewer) values($1,$2,$3) on conflict do nothing returning reviewer,approved",
          [id, revision, name],
        );
        if (rows.length)
          await q("insert into events(id,post,kind) values($1,$2,'approval')", [
            "approval:" + id + ":" + revision,
            id,
          ]);
        return (
          rows[0] ||
          (
            await q(
              "select reviewer,approved from decisions where post=$1 and revision=$2",
              [id, revision],
            )
          )[0]
        );
      });
    return (
      (
        await query(
          "select reviewer,approved from decisions where post=$1 and revision=$2",
          [id, revision],
        )
      )[0] || null
    );
  }
  // Only successful responses from the native editor are used for attribution.
  function editor(req, res) {
    const start = new Date();
    const headers = { ...req.headers, "accept-encoding": "identity" };
    delete headers.connection;
    const proxy = request(
      upstream + req.url,
      { method: req.method, headers },
      (r) => {
        res.writeHead(r.statusCode, r.headers);
        if (
          !req.headers.auth &&
          !req.headers.impersonate &&
          req.method === "POST" &&
          r.statusCode >= 200 &&
          r.statusCode < 300
        ) {
          let body = "";
          r.on("data", (x) => {
            if (body.length < 131072) body += x.toString();
          });
          r.on("end", async () => {
            try {
              const posts = JSON.parse(body);
              if (!Array.isArray(posts) || !posts.length) return;
              const user = await self(req);
              if (!user) return;
              await query(
                `INSERT INTO authors SELECT id,$1 FROM entries WHERE org=$2 and method='WEB' and id=ANY($3::text[])
        AND created >= $4::timestamptz AT TIME ZONE 'UTC' ON CONFLICT DO NOTHING`,
                [user.id, org, posts.map((x) => x.postId), start],
              );
            } catch (e) {
              console.error("Author capture failed", e.code);
            }
          });
        }
        r.pipe(res);
      },
    );
    proxy.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    req.pipe(proxy);
  }
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      const events = await query(
        `WITH RECURSIVE tree AS (
    SELECT ev.id event,ev.kind,p.id,p.parent,p.channel,0 depth FROM events ev JOIN entries p ON p.id=ev.post
    WHERE NOT ev.processed AND p.org=$1 AND ev.created < now()-interval '5 seconds'
    UNION ALL SELECT t.event,t.kind,p.id,p.parent,p.channel,t.depth+1 FROM tree t JOIN entries p ON p.id=t.parent WHERE t.depth<32)
    SELECT t.*,coalesce(c.comments,false) comments,c.approvals,c.comment_to,c.approval_to,m.email FROM tree t
    LEFT JOIN channels i ON i.id=t.channel LEFT JOIN configuration c ON c.id=i.customer
    LEFT JOIN authors a ON a.post=t.id LEFT JOIN members m ON m.id=a.member AND m.org=$1
    WHERE t.parent IS NULL LIMIT 100`,
        [org],
      );
      for (const row of events)
        await transaction(async (q) => {
          for (const to of recipients(row))
            await q(
              "insert into deliveries(event,recipient) values($1,$2) on conflict do nothing",
              [row.event, to],
            );
          await q("update events set processed=true,post=$2 where id=$1", [
            row.event,
            row.id,
          ]);
        });
      const jobs = await query(
        `SELECT d.*,e.post,e.kind FROM deliveries d JOIN events e ON d.event=e.id WHERE d.sent IS NULL AND d.due<=now() AND d.attempts<5 LIMIT 20`,
      );
      for (const job of jobs) {
        const title =
          language === "de"
            ? job.kind === "comment"
              ? "Neuer Kommentar"
              : "Beitrag freigegeben"
            : job.kind === "comment"
              ? "New comment"
              : "Post approved";
        const args = [job.event, job.recipient];
        await query(
          "update deliveries set attempts=attempts+1,due=now()+interval '10 minutes' where event=$1 and recipient=$2",
          args,
        );
        try {
          await mail.sendMail({
            from: smtp.from,
            to: job.recipient,
            subject: "Postiz – " + title,
            text:
              title +
              "\n\n" +
              origin +
              "/p/" +
              encodeURIComponent(job.post) +
              "?share=true\n",
            disableFileAccess: true,
            disableUrlAccess: true,
          });
          await query(
            "update deliveries set sent=now() where event=$1 and recipient=$2",
            args,
          );
        } catch (e) {
          console.error("Delivery failed", e.code);
        }
      }
    } finally {
      busy = false;
    }
  }
  return {
    settings,
    eligible,
    decision,
    editor,
    tick,
    close: () => pool.end(),
  };
}
