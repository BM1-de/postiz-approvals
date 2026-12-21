// Read text only. Never run downloaded code.
import assert from "node:assert/strict";
const ref = process.env.POSTIZ_REF || "main";
assert.match(ref, /^[a-zA-Z0-9._-]+$/);
const files = {
  "apps/frontend/src/components/preview/comments.components.tsx": [
    "preview-reviewer-name",
    'name="content"',
    "maxLength={2000}",
  ],
  "apps/frontend/src/components/launches/launches.component.tsx": [
    "edit_group_name",
    "Edit group name",
    'name="name"',
  ],
  "apps/frontend/src/components/layout/new-modal.tsx": [
    "mantine-Modal-close",
    "modal.title",
  ],
  "apps/backend/src/api/routes/public.controller.ts": [
    "/posts/:id",
    "getPostsRecursively",
  ],
  "apps/backend/src/api/routes/users.controller.ts": [
    "/self",
    "orgId:",
    "role:",
  ],
  "libraries/nestjs-libraries/src/database/prisma/schema.prisma": [
    "model Customer {",
    "model Comments {",
    "model UserOrganization {",
    "model Integration {",
    "model Post {",
    "creationMethod",
    "customerId",
    "QUEUE",
    "DRAFT",
  ],
};
for (const [file, markers] of Object.entries(files)) {
  const response = await fetch(
    "https://raw.githubusercontent.com/gitroomhq/postiz-app/" +
      ref +
      "/" +
      file,
    { signal: AbortSignal.timeout(20000) },
  );
  assert.equal(response.status, 200, file);
  const source = await response.text();
  for (const marker of markers)
    assert.ok(source.includes(marker), file + " changed: " + marker);
  console.log("OK", ref, file);
}
