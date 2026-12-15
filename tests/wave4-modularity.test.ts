import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readRepoFile(relativePath: string): Promise<string> {
  return readFile(path.join(REPO_ROOT, relativePath), "utf8");
}

test("command palette reaches ClientPortal without importing Portal", async () => {
  const [palette, portal, clientPortal] = await Promise.all([
    readRepoFile("app/command-palette.tsx"),
    readRepoFile("app/Portal.tsx"),
    readRepoFile("app/client-portal.tsx"),
  ]);

  assert.doesNotMatch(palette, /from "\.\/Portal"/);
  assert.match(palette, /import \{ ClientPortal \} from "\.\/client-portal"/);
  assert.doesNotMatch(portal, /export function ClientPortal/);
  assert.match(clientPortal, /export function ClientPortal/);
  assert.match(clientPortal, /Implements: REQ-BROWSER-01/);
});

test("multimodal editor keeps modals in their own module and shares escapeHtml", async () => {
  const [editor, modals, model] = await Promise.all([
    readRepoFile("app/views/classroom/MultimodalEditor.tsx"),
    readRepoFile("app/views/classroom/multimodal-editor/EditorModals.tsx"),
    readRepoFile("lib/multimodal-editor.ts"),
  ]);

  for (const modal of ["CodeModal", "FormulaModal", "LinkModal", "TableModal"]) {
    assert.match(modals, new RegExp(`export function ${modal}\\(`));
    assert.doesNotMatch(editor, new RegExp(`function ${modal}\\(`));
    assert.match(editor, new RegExp(`<${modal}\\b`));
  }
  assert.match(model, /export function escapeHtml\(/);
  assert.doesNotMatch(editor, /function escapeHtml\(/);
});

test("client Firebase identity flows without unsafe double assertions", async () => {
  const files = await Promise.all(
    [
      "app/views/classroom/MultimodalEditor.tsx",
      "lib/firebase/sdk.ts",
      "lib/firebase/posts.ts",
      "lib/firebase/profile.ts",
    ].map(async (file) => [file, await readRepoFile(file)] as const)
  );

  for (const [file, source] of files) {
    assert.doesNotMatch(source, /as unknown as/, `${file} still bypasses the type system`);
  }
  const sdk = files[1][1];
  assert.match(sdk, /export type SessionIdentity = Pick<FirebaseUser,/);
  assert.match(sdk, /export function currentUser\(\): Promise<SessionIdentity>/);
});
