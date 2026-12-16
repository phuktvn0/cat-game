// Run with: npm test  (Node 22.13 trở lên; không cần trình duyệt hay tài khoản).
// Kiểm cú pháp mọi tệp JS của game và máy chủ, rồi chạy lần lượt các tools/test-*.cjs.
"use strict";
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Cần Node 22.13 trở lên (đang chạy ${process.versions.node}).`);
  process.exit(1);
}

const listJs = dir => fs.readdirSync(path.join(root, dir))
  .filter(name => /\.(c?js)$/.test(name))
  .map(name => path.join(dir, name));

let failed = 0;
const run = (label, args) => {
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8" });
  if (result.status === 0) return result;
  failed += 1;
  console.error(`FAIL: ${label}\n${result.stdout || ""}${result.stderr || ""}`);
  return result;
};

const sources = [...listJs("public/js"), ...listJs("server"), ...listJs("tools"), "public/sw.js"]
  .filter(file => fs.existsSync(path.join(root, file)));
for (const file of sources) run(`cú pháp ${file}`, ["--check", file]);
if (!failed) console.log(`PASS: cú pháp ${sources.length} tệp JS`);

const tests = listJs("tools").filter(file => /^test-.*\.cjs$/.test(path.basename(file))).sort();
for (const file of tests) {
  const result = run(file, [file]);
  if (result.status === 0) process.stdout.write(result.stdout);
}

if (failed) {
  console.error(`\n${failed} mục lỗi.`);
  process.exit(1);
}
console.log(`\nĐạt: ${tests.length} tệp test.`);
