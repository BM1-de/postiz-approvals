import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { recipients } from "./team.mjs";
for (const de of [true, false])
  test("Group settings and notifications " + (de ? "de" : "en"), async (t) => {
    const browser = await chromium.launch({
      channel: process.env.CI ? undefined : "chrome",
    });
    t.after(() => browser.close());
    const p = await browser.newPage({
      locale: de ? "de-DE" : "en-US",
      viewport: { width: 720, height: 840 },
    });
    p.setDefaultTimeout(4000);
    let saved;
    await p.route("**/*", async (r) => {
      if (r.request().url().endsWith("/settings")) {
        if (r.request().method() === "PUT") saved = r.request().postDataJSON();
        return r.fulfill({
          json: saved || [
            {
              id: "test",
              name: "Example Studio",
              enabled: true,
              required: false,
              version: 1,
              comments: true,
              approvals: false,
            },
          ],
        });
      }
      return r.fulfill({
        contentType: "text/html",
        body: `<style>body{background:#151515;color:white;font:16px system-ui;padding:24px}main{background:#222;border-radius:20px;margin:auto;padding:28px;max-width:560px}button{background:#6334cf;color:white;padding:10px 24px;border:0;border-radius:6px;margin-top:14px}input[name]{color:inherit;background:transparent;border:1px solid #666;padding:10px;width:94%;border-radius:8px}.mantine-Modal-close{display:none}</style><main><div><h2>${de ? "Gruppennamen bearbeiten" : "Edit group name"}</h2><div><button class="mantine-Modal-close"></button></div></div><div class="whitespace-pre-line"><div><div><div><input name="name" value="Example Studio"></div></div><button onclick="window.saved=true">${de ? "Speichern" : "Save"}</button></div></div></main>`,
      });
    });
    await p.goto("https://example.org/launches");
    await p.addScriptTag({ content: readFileSync("groups.js", "utf8") });
    await p
      .getByText(
        de
          ? "Freigabe vor Veröffentlichung erforderlich"
          : "Require approval before scheduling",
      )
      .click();
    await p
      .getByText(de ? "Bei Freigaben benachrichtigen" : "Email on approval")
      .click();
    await p
      .locator("textarea")
      .first()
      .fill("team@example.org; review@example.org");
    await p.locator("textarea").last().fill("team@example.org");
    assert.equal(await p.locator(".pa-panel").count(), 1);
    if (process.env.DOC_SCREENSHOT)
      await p
        .locator("main")
        .screenshot({
          path: de ? "docs/settings-de.png" : "docs/settings-en.png",
        });
    await p.getByText(de ? "Speichern" : "Save").click();
    await p.waitForFunction(() => window.saved);
    assert.equal(saved.required, true);
    assert.equal(saved.approvals, true);
    assert.deepEqual(saved.comment_to, [
      "team@example.org",
      "review@example.org",
    ]);
    assert.deepEqual(
      recipients({ ...saved, email: "TEAM@example.org", kind: "approval" }),
      ["team@example.org"],
    );
  });
