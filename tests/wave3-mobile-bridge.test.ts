import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { isExternalUrl } from "../lib/mobile-bridge.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readRepoFile(relativePath: string): Promise<string> {
  return readFile(path.join(REPO_ROOT, relativePath), "utf8");
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

// Implements: REQ-CAP-15
test("keeps staging.ceoubb.com portal links inside the WebView", () => {
  assert.equal(isExternalUrl("/campus", "https://staging.ceoubb.com"), false);
  assert.equal(isExternalUrl("?tab=notas", "https://staging.ceoubb.com"), false);
  assert.equal(isExternalUrl("#seccion", "https://staging.ceoubb.com"), false);
  assert.equal(isExternalUrl("https://staging.ceoubb.com/contacto"), false);
  assert.equal(
    isExternalUrl("https://staging.ceoubb.com/campus", "https://staging.ceoubb.com"),
    false
  );
  assert.equal(isExternalUrl("https://STAGING.CEOUBB.COM/campus"), false);
  assert.equal(isExternalUrl("https://ceoubb.com/campus", "https://staging.ceoubb.com"), false);
  assert.equal(isExternalUrl("/campus", "http://localhost:3000"), false);
  assert.equal(isExternalUrl("/campus", "http://127.0.0.1:3000"), false);
});

// Implements: REQ-CAP-15
test("keeps external hosts routed to the system browser regardless of origin", () => {
  for (const href of [
    "https://moodleubb.ubiobio.cl",
    "https://google.com",
    "https://staging.ceoubb.com.attacker.com/",
  ]) {
    assert.equal(isExternalUrl(href), true, `${href} must open outside the app`);
    assert.equal(
      isExternalUrl(href, "https://staging.ceoubb.com"),
      true,
      `${href} must open outside the app when running on staging`
    );
  }

  // Untrusted origins must never bypass the APP_HOSTS allowlist.
  assert.equal(isExternalUrl("https://evil.com/x", "https://evil.com"), true);
  assert.equal(isExternalUrl("/x", "https://evil.com"), true);

  // Non-HTTP(S) schemes remain ignored on staging as well.
  for (const href of ["mailto:soporte@ubiobio.cl", "tel:+56412345678", "javascript:void(0)"]) {
    assert.equal(isExternalUrl(href, "https://staging.ceoubb.com"), false);
  }
});

// Implements: REQ-CAP-03
test("ios/App/Podfile targets iOS 15.0 with valid Capacitor 8 node_modules paths", async () => {
  const podfilePath = path.join(REPO_ROOT, "ios/App/Podfile");
  const podfileDir = path.dirname(podfilePath);
  const podfile = await readRepoFile("ios/App/Podfile");

  assert.match(podfile, /^platform :ios,\s*'15\.0'$/m, "Podfile must target iOS 15.0");
  assert.doesNotMatch(podfile, /platform :ios,\s*'14\.0'/, "Podfile must not target iOS 14.0");
  assert.doesNotMatch(
    podfile,
    /\.pnpm\/@capacitor\+ios@7/,
    "Podfile must not reference removed Capacitor 7 pnpm store paths"
  );
  assert.doesNotMatch(
    podfile,
    /node_modules\/\.pnpm\//,
    "Podfile must use stable node_modules symlink paths instead of pnpm store paths"
  );

  const requireMatch = podfile.match(/^require_relative\s+'([^']+)'/m);
  assert.ok(requireMatch, "Podfile must require pods_helpers");
  assert.equal(
    requireMatch[1],
    "../../node_modules/@capacitor/ios/scripts/pods_helpers",
    "pods_helpers must resolve through ../../node_modules/@capacitor/ios"
  );
  assert.equal(
    await pathExists(path.resolve(podfileDir, `${requireMatch[1]}.rb`)),
    true,
    "pods_helpers.rb must exist at the resolved path"
  );

  const podEntries = [...podfile.matchAll(/^\s*pod\s+'([^']+)',\s*:path\s*=>\s*'([^']+)'/gm)];
  assert.equal(podEntries.length, 9, "Podfile must declare all 9 installed Capacitor pods");

  const declaredPods = new Map<string, string>();
  for (const [, podName, relativePodPath] of podEntries) {
    declaredPods.set(podName, relativePodPath);
    const resolvedDir = path.resolve(podfileDir, relativePodPath);
    assert.equal(
      await pathExists(path.join(resolvedDir, `${podName}.podspec`)),
      true,
      `${podName}.podspec must exist at ${relativePodPath}`
    );
  }

  for (const [podName, expectedPath] of [
    ["Capacitor", "../../node_modules/@capacitor/ios"],
    ["CapacitorCordova", "../../node_modules/@capacitor/ios"],
    ["CapacitorFirebaseAuthentication", "../../node_modules/@capacitor-firebase/authentication"],
    ["CapacitorApp", "../../node_modules/@capacitor/app"],
    ["CapacitorBrowser", "../../node_modules/@capacitor/browser"],
    ["CapacitorFilesystem", "../../node_modules/@capacitor/filesystem"],
    ["CapacitorHaptics", "../../node_modules/@capacitor/haptics"],
    ["CapacitorPushNotifications", "../../node_modules/@capacitor/push-notifications"],
    ["CapacitorStatusBar", "../../node_modules/@capacitor/status-bar"],
  ]) {
    assert.equal(declaredPods.get(podName), expectedPath, `${podName} path must match package`);
  }

  assert.match(podfile, /target 'App' do[\s\S]*capacitor_pods[\s\S]*end/);
  assert.match(
    podfile,
    /post_install do \|installer\|[\s\S]*assertDeploymentTarget\(installer\)[\s\S]*end/
  );
});

// Implements: REQ-CAP-03
test("ios/App/App/Info.plist declares arm64 without deprecated 32-bit armv7", async () => {
  const plist = await readRepoFile("ios/App/App/Info.plist");

  assert.doesNotMatch(plist, /armv7/, "Info.plist must not declare deprecated 32-bit armv7");
  assert.match(
    plist,
    /<key>UIRequiredDeviceCapabilities<\/key>\s*<array>\s*<string>arm64<\/string>\s*<\/array>/,
    "UIRequiredDeviceCapabilities must require arm64"
  );
});
