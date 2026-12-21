// Run only in an isolated network namespace with a disposable schema fixture.
if (process.env.ISOLATED_APPROVAL_FIXTURE !== "yes")
  throw Error("Requires disposable database");
import assert from "node:assert/strict";
import pg from "pg";
import { team } from "./team.mjs";
import { service } from "./server.mjs";
import { createServer } from "node:http";
const connection = {
  host: "fixture-db",
  user: "postiz_approvals",
  database: "fixture",
};
const owner = new pg.Client({ ...connection, user: "postgres" });
await owner.connect();
const q = (sql) => owner.query(sql);
const outbound = [];
const origin = "https://example.org",
  upstream = "http://127.0.0.1:4122";
const t = team({
  connection,
  org: "org",
  origin,
  upstream,
  smtp: { from: "test@example.org" },
  transport: { sendMail: async (m) => outbound.push(m) },
});
const draft = {
  id: "post12345",
  state: "DRAFT",
  integrationId: "chan",
  updatedAt: "2026-01-01T00:00:00Z",
  content: "test",
};
const api = createServer(async (req, res) => {
  if (req.url === "/api/posts") {
    await q('update "Post" set "createdAt"=now() where id=\'post12345\'');
    res.end(JSON.stringify([{ postId: draft.id }]));
    return;
  }
  res.end(
    JSON.stringify(
      req.url === "/api/user/self"
        ? {
            id: "u",
            orgId: "org",
            role: req.headers.cookie === "admin=1" ? "ADMIN" : "USER",
          }
        : [draft],
    ),
  );
}).listen(4122, "127.0.0.1");
const srv = service({
  team: t,
  origin,
  upstream,
  key: "test",
  group: "cust",
  file: ":memory:",
}).listen(4123, "127.0.0.1");
const call = (path, payload, method = "POST", cookie = "admin=1") =>
  fetch("http://127.0.0.1:4123/" + path, {
    headers: {
      cookie,
      origin,
      "content-type": "application/json",
      "x-review-settings": "1",
    },
    method: payload ? method : "GET",
    body: payload ? JSON.stringify(payload) : undefined,
  });
try {
  assert.equal(
    (await q("select current_database() as db")).rows[0].db,
    "fixture",
  );
  assert.equal(
    (await q("select id from fixture_marker")).rows[0].id,
    "synthetic",
  );
  const path = "_approvals/settings",
    preview = "_approvals/" + draft.id;
  assert.equal((await call(path, null, "GET", "test=1")).status, 403);
  const [row] = await (await call(path)).json();
  const flags = {
    ...row,
    enabled: true,
    required: true,
    comments: true,
    approvals: true,
    comment_to: ["review@example.org", "author@example.org"],
    approval_to: ["approved@example.org"],
  };
  assert.equal((await call(path, flags, "PUT")).status, 200);
  assert.equal((await call(path, flags, "PUT")).status, 409);
  console.log("admin & optimistic lock OK");
  await (await call("api/posts", { type: "draft" })).text();
  await new Promise((r) => setTimeout(r, 150));
  assert.equal((await q("select * from postiz_approvals.authors")).rowCount, 1);
  const queue = "update \"Post\" set state='QUEUE'";
  await assert.rejects(q(queue), /Approval required/);
  const state = await (await call(preview)).json();
  assert.ok(state.revision);
  const a = await call(preview, { revision: state.revision, name: "Tester" });
  assert.equal(a.status, 200);
  assert.equal((await a.json()).approval.reviewer, "Tester");
  await q(queue);
  await assert.rejects(
    q("update \"Post\" set content='changed'"),
    /Approval required/,
  );
  console.log("attribution, gate & approval OK");
  await q(
    `insert into "Comments"(id,content,"organizationId","postId","updatedAt") values('test','a','org','post12345',now());update postiz_approvals.events set created=now()-interval '10 seconds'`,
  );
  await t.tick();
  await t.tick();
  assert.deepEqual(outbound.map((m) => m.to).sort(), [
    "approved@example.org",
    "author@example.org",
    "author@example.org",
    "review@example.org",
  ]);
  console.log("comment + approval, 4 separate mock deliveries, no duplicates");
} finally {
  srv.close();
  api.close();
  await t.close();
  await owner.end();
}
