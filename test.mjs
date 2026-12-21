import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { service } from "./server.mjs";

const origin = "https://example.org";
const id = "example123";
const post = {
  id,
  integrationId: "channel",
  state: "DRAFT",
  updatedAt: "2026-01-01T00:00:00Z",
  content: "One",
};
const channel = { id: "channel", customer: { id: "customer" } };
async function listen(t, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return "http://127.0.0.1:" + server.address().port;
}
async function fixture(t) {
  const data = { posts: [{ ...post }], channels: [structuredClone(channel)] };
  const upstream = await listen(
    t,
    createServer((req, res) => {
      if (req.url === "/api/public/posts/" + id)
        return res.end(JSON.stringify(data.posts));
      if (
        req.url === "/api/public/v1/integrations" &&
        req.headers.authorization === "test"
      )
        return res.end(JSON.stringify(data.channels));
      res.writeHead(404).end();
    }),
  );
  const base = await listen(
    t,
    service({
      origin,
      upstream,
      group: "customer,second",
      key: "test",
      file: ":memory:",
    }),
  );
  const url = base + "/_approvals/" + id;
  return {
    data,
    base,
    read: () => fetch(url),
    approve: (revision, name = "Test", site = origin) =>
      fetch(url, {
        method: "POST",
        headers: { origin: site, "content-type": "application/json" },
        body: JSON.stringify({ name, revision }),
      }),
  };
}

test("Only eligible group drafts can be approved, even with a previously valid link", async (t) => {
  const { data, read, approve } = await fixture(t);
  const { revision } = await (await read()).json();
  assert.match(revision, /^[0-9a-f]{64}$/);
  assert.equal((await approve(revision, " ")).status, 400);
  assert.equal(
    (await approve(revision, "Test", "https://other.example")).status,
    403,
  );
  data.channels[0].customer.id = "second";
  assert.equal((await approve("old")).status, 409);
  data.channels[0].customer.id = "other";
  assert.equal((await approve(revision)).status, 404);
  assert.equal((await read()).status, 404);
  data.channels = [channel];
  data.posts[0].state = "QUEUE";
  assert.equal((await approve(revision)).status, 404);
  data.posts[0].state = "DRAFT";
  data.posts[0].content = "Two";
  assert.equal((await approve(revision)).status, 409);
});
test("First approval wins. Any change requires a fresh decision.", async (t) => {
  const { data, read, approve } = await fixture(t);
  const { revision } = await (await read()).json();
  const first = await (await approve(revision, " Ada ")).json();
  assert.equal(first.approval.reviewer, "Ada");
  assert.deepEqual(await (await approve(revision, "Bob")).json(), first);
  for (const field of [
    "content",
    "publishDate",
    "settings",
    "image",
    "updatedAt",
  ]) {
    data.posts[0] = {
      ...post,
      [field]: field === "updatedAt" ? "2026-02-01T10:00:00Z" : "edited",
    };
    assert.equal((await (await read()).json()).approval, null);
  }
  data.posts = [post, { ...post, id: "reply001" }];
  assert.equal((await approve(revision)).status, 409);
});
if (process.env.UI_TEST)
  for (const de of [true, false])
    test("Mobile review and stale version " + (de ? "de" : "en"), async (t) => {
      const { chromium } = await import("playwright");
      const { base, data } = await fixture(t);
      const browser = await chromium.launch({
        channel: process.env.CI ? undefined : "chrome",
      });
      t.after(() => browser.close());
      const page = await browser.newPage({
        locale: de ? "de-DE" : "en-US",
        viewport: { width: 360, height: 720 },
      });
      page.setDefaultTimeout(4000);
      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname === "/p/" + id)
          return route.fulfill({
            contentType: "text/html",
            body: `
      <meta name="viewport" content="width=device-width"><form><textarea name="content" maxlength="2000"></textarea>
      <div style="display:flex"><button type="submit">Post</button></div></form>
      <script>localStorage.setItem('preview-reviewer-name','Ada')</script>
      <script data-issued="1800000000" data-elapsed="0" src="/_approvals/review.js"></script>`,
          });
        if (!url.pathname.startsWith("/_approvals/")) return route.abort();
        const req = route.request();
        const r = await fetch(base + url.pathname, {
          method: req.method(),
          headers: { origin, "content-type": "application/json" },
          body: req.postData(),
        });
        return route.fulfill({
          status: r.status,
          contentType: r.headers.get("content-type"),
          body: await r.text(),
        });
      });
      await page.goto(origin + "/p/" + id + "?share=true");
      const open = () =>
        page.getByText(de ? "Freigeben" : "Approve", { exact: true }).click();
      const submit = () =>
        page
          .getByText(de ? "Verbindlich freigeben" : "Confirm approval")
          .click();
      await open();
      if (process.env.DOC_SCREENSHOT) {
        await page.addStyleTag({
          content:
            "*{box-sizing:border-box}dialog button{font:inherit;background:transparent;border:none}dialog h2,dialog p{margin:0}dialog input{font:inherit}",
        });
        await page
          .locator("dialog")
          .screenshot({
            path: de ? "docs/review-de.png" : "docs/review-en.png",
          });
      }
      assert.equal(await page.locator("input").inputValue(), "Ada");
      await page.getByText(de ? "Abbrechen" : "Cancel").click();
      await open();
      data.posts[0].content = "updated";
      await submit();
      await page.getByText(de ? /erneut prüfen/ : /review it again/).waitFor();
      await page.reload();
      await open();
      await submit();
      await page
        .getByText(de ? /Freigegeben von Ada/ : /Approved by Ada/)
        .waitFor();
      await page.reload();
      await page
        .getByText(de ? /Freigegeben von Ada/ : /Approved by Ada/)
        .waitFor();
      assert.equal(await page.locator("textarea").inputValue(), "");
    });
