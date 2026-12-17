// Run with: /opt/homebrew/bin/node tools/test-check-release.cjs (hoặc npm test).
"use strict";
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { checkRelease } = require("./check-release.cjs");

let failed = 0;
const group = (name, fn) => {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}\n  ${error.message}`);
  }
};

// Thư mục dự án giả, không đụng tệp thật.
function project({ todo = false, ads = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cat-release-"));
  fs.mkdirSync(path.join(root, "public"));
  for (const page of ["privacy.html", "about.html"]) fs.writeFileSync(path.join(root, "public", page), "<p>ok</p>");
  fs.writeFileSync(path.join(root, "public", "licenses.html"), todo ? '<p data-todo="asset-credits">…</p>' : "<p>Nguồn ảnh</p>");
  if (ads) fs.writeFileSync(path.join(root, "public", "ads.txt"), "google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0\n");
  return root;
}
const goodEnv = () => ({
  NODE_ENV: "production",
  JWT_SECRET: crypto.randomBytes(32).toString("hex"),
  ADSENSE_PUBLISHER_ID: "ca-pub-" + "1".repeat(16),
  ADS_TEST_MODE: "",
  CONTACT_EMAIL: "lien-he@example.test",
});
const failing = results => results.filter(item => item.level === "error").map(item => item.name);

group("a complete configuration passes", () => {
  const root = project();
  assert.deepEqual(failing(checkRelease({ env: goodEnv(), root })), []);
  fs.rmSync(root, { recursive: true });
});

group("each missing or unsafe setting is reported by name", () => {
  const root = project();
  const cases = [
    ["NODE_ENV", { NODE_ENV: "development" }],
    ["JWT_SECRET", { JWT_SECRET: "ngan" }],
    ["JWT_SECRET", { JWT_SECRET: "dev-cat-warehouse-secret-change-in-production" }],
    ["ADSENSE_PUBLISHER_ID", { ADSENSE_PUBLISHER_ID: "ca-pub-XXXXXXXXXXXXXXXX" }],
    ["ADSENSE_PUBLISHER_ID", { ADSENSE_PUBLISHER_ID: "" }],
    ["ADS_TEST_MODE", { ADS_TEST_MODE: "true" }],
    ["CONTACT_EMAIL", { CONTACT_EMAIL: "khong-phai-email" }],
    ["TRUST_PROXY", { TRUST_PROXY: "true" }],
  ];
  for (const [name, change] of cases)
    assert.deepEqual(failing(checkRelease({ env: { ...goodEnv(), ...change }, root })), [name], JSON.stringify(Object.keys(change)));
  fs.rmSync(root, { recursive: true });
});

group("an open port is a warning, a private one is not", () => {
  const root = project();
  const warned = env => checkRelease({ env, root }).filter(item => item.level === "warn").map(item => item.name);
  assert.deepEqual(warned(goodEnv()), ["HOST"]);
  assert.deepEqual(warned({ ...goodEnv(), HOST: "127.0.0.1", TRUST_PROXY: "2" }), []);
  fs.rmSync(root, { recursive: true });
});

group("unfinished credits and a static ads.txt block the release", () => {
  const root = project({ todo: true, ads: true });
  assert.deepEqual(failing(checkRelease({ env: goodEnv(), root })), ["Ghi nguồn hình ảnh và âm thanh", "public/ads.txt"]);
  fs.rmSync(root, { recursive: true });
});

group("the command never prints setting values", () => {
  const secret = crypto.randomBytes(32).toString("hex");
  const env = { PATH: process.env.PATH, ...goodEnv(), JWT_SECRET: secret, CONTACT_EMAIL: "bi-mat@example.test" };
  const run = spawnSync(process.execPath, [path.join(__dirname, "check-release.cjs")], { env, encoding: "utf8" });
  const output = run.stdout + run.stderr;
  assert.ok(!output.includes(secret), "lộ JWT_SECRET");
  assert.ok(!output.includes("bi-mat@example.test"), "lộ CONTACT_EMAIL");
  assert.ok(!output.includes("1".repeat(16)), "lộ mã nhà xuất bản");
  assert.match(output, /JWT_SECRET/);
});

if (failed) {
  console.error(`\n${failed} nhóm lỗi.`);
  process.exit(1);
}
