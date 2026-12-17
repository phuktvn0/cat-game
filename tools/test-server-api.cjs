"use strict";
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomInt } = require("node:crypto");
const http = require("node:http");
const zlib = require("node:zlib");
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");

const entry = path.resolve(__dirname, "../server/index.js");
const port = randomInt(20000, 40000);
const origin = "http://127.0.0.1:" + port;

// Keep dotenv, SQLite and generated secrets in the temporary directory.
function launch(dir, overrides = {}) {
  const child = spawn(process.execPath, [entry], {
    cwd: dir,
    env: {
      ...process.env, PORT: String(port), DB_PATH: path.join(dir, "test.sqlite"),
      JWT_SECRET: "", NODE_ENV: "test", CORS_ORIGIN: "",
      ADSENSE_PUBLISHER_ID: "", ADS_TEST_MODE: "", CONTACT_EMAIL: "", ...overrides
    }
  });
  let errors = "";
  child.stdout.resume();
  child.stderr.on("data", chunk => { errors += chunk; });
  child.on("error", error => { errors += error.message; });
  const closed = new Promise(resolve => child.once("close", code => resolve({ code, errors })));
  return {
    closed,
    async stop() {
      if (child.exitCode === null && !child.signalCode) child.kill("SIGKILL");
      await closed;
    }
  };
}

async function waitForHealth(server, base = origin) {
  const signal = AbortSignal.timeout(10000);
  const exited = server.closed.then(({ errors }) => errors || "Server exited");
  while (!signal.aborted) {
    const error = await Promise.race([exited, delay(100)]);
    if (error) throw new Error(error);
    try {
      const response = await fetch(base + "/api/health", { signal });
      if (response.ok && (await response.json()).ok) return;
    } catch (_) {
      // Retry while the server is starting.
    }
  }
  assert.fail("Health timeout");
}

// "from" plays the reverse proxy on this machine naming the real client address.
async function request(method, route, status, token, body, from) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  if (from) headers["X-Forwarded-For"] = from;
  const response = await fetch(origin + "/api/" + route, {
    method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(5000)
  });
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  const data = status === 204 ? null : await response.json();
  assert.equal(response.status, status, method + " " + route + " returned " + response.status);
  if (status === 204) return;
  if (response.ok) assert(Number.isFinite(data.serverNow));
  else assert(data.error);
  return data;
}

// Preserve encoded paths and compressed bytes exactly as sent.
async function raw(route, headers = {}, target = port, method = "GET") {
  const response = await new Promise((resolve, reject) => {
    http.request({
      hostname: "127.0.0.1", port: target, path: route, method, headers,
      signal: AbortSignal.timeout(5000)
    }, resolve).on("error", reject).end();
  });
  const chunks = [];
  for await (const chunk of response) chunks.push(chunk);
  assert.equal(response.headers["x-content-type-options"], "nosniff");
  return { status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) };
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cat-api-"));
  let server;
  try {
    const prod = launch(dir, {
      PORT: String(port + 1), NODE_ENV: "production",
      JWT_SECRET: "doi-chuoi-bi-mat-nay-khi-deploy-len-server-that-2026"
    });
    try {
      const result = await Promise.race([prod.closed, delay(5000, null, { ref: false })]);
      assert(result && result.code > 0);
      assert.match(result.errors, /Cần cấu hình JWT_SECRET riêng/);
      console.log("PASS: Production rejects placeholder secret");
    } finally {
      await prod.stop();
    }

    server = launch(dir);
    await waitForHealth(server);
    assert(fs.statSync(path.join(dir, ".jwt-secret")).size >= 64);
    console.log("PASS: Development secret generated");

    const username = "cat_test";
    const password = "test-password";
    const newPassword = "new-password";
    const registered = await request("POST", "auth/register", 201, null, { username, password });
    const token = registered.token;
    assert(token);
    assert.equal((await request("GET", "auth/me", 200, token)).authenticated, true);
    console.log("PASS: Register and authenticate");

    const stage = { level: 1, hasManager: false };
    const save = {
      version: 7, tier: 1, cash: 0, totalEarned: 100, totalDelivered: 0, reputation: 0,
      stages: { inbound: stage, sorting: stage, dispatch: stage },
      contracts: [], trucks: [], lastSavedAt: Date.now(), quest: {}, tutorial: {},
      stats: { upgradesBought: 0, skillsUsed: 0 }, simTimeSec: 10
    };
    const put = (baseRevision, status) => request("PUT", "save", status, token, {
      userId: registered.user.id, save, baseRevision
    });
    const first = await put(0, 200);
    assert(first.updatedAt > 0);
    save.totalEarned = 10;
    await put(first.updatedAt, 409);
    await request("DELETE", "save", 200, token);
    await request("DELETE", "save", 200, token);
    await put(0, 200);
    console.log("PASS: Save conflict and cloud reset");

    const change = (currentPassword, status) => request("POST", "auth/password", status, token, {
      currentPassword, newPassword
    });
    const login = (password, status) => request("POST", "auth/login", status, null, { username, password });
    await change("wrong", 401);
    const changed = await change(password, 200);
    assert(changed.token && changed.token !== token);
    await request("GET", "save", 401, token);
    await request("GET", "save", 200, changed.token);
    const wrong = await login(password, 401);
    const session = await login(newPassword, 200);
    console.log("PASS: Password change revokes old token");

    await request("POST", "auth/logout", 200, session.token, { all: true });
    await request("GET", "save", 401, session.token);
    await request("GET", "save", 401, changed.token);
    console.log("PASS: Logout all");

    const active = (await login(newPassword, 200)).token;
    await request("DELETE", "auth/account", 401, active, { password });
    await request("DELETE", "auth/account", 200, active, { password: newPassword });
    await login(newPassword, 401);
    assert.equal((await request("GET", "auth/me", 200, active)).authenticated, false);
    console.log("PASS: Delete account");

    const missing = await request("POST", "auth/login", 401, null, { username: "missing", password });
    assert.equal(missing.error, wrong.error);
    console.log("PASS: Identical login errors");

    const journal = "/js/journal.js";
    const source = fs.readFileSync(path.join(__dirname, "../public", journal));
    const plain = await raw(journal);
    assert.equal(plain.headers["content-encoding"], undefined);
    assert.equal(plain.headers["cache-control"], "no-cache");
    assert.deepEqual(plain.body, source);
    for (const encoding of ["br", "gzip"]) {
      const headers = { "Accept-Encoding": encoding };
      const result = await raw(journal, headers);
      assert.equal(result.headers["content-encoding"], encoding);
      assert.equal(result.headers["cache-control"], "no-cache");
      const decompress = encoding === "br" ? zlib.brotliDecompressSync : zlib.gunzipSync;
      assert.deepEqual(decompress(result.body), source);
      const cached = await raw(journal, { ...headers, "If-None-Match": result.headers.etag });
      assert.equal(cached.status, 304);
      assert.equal(cached.body.length, 0);
      const head = await raw(journal, headers, port, "HEAD");
      assert.equal(head.body.length, 0);
      assert.equal(Number(head.headers["content-length"]), result.body.length);
    }
    assert.match((await raw(journal + "?v=abc")).headers["cache-control"], /immutable/);
    assert.match((await raw("/cat-cards-art/cat-rank-A.webp")).headers["cache-control"], /max-age=86400/);
    console.log("PASS: Compression and cache");

    for (const route of ["/js/..%2f..%2fserver/index.js", "/%2e%2e/server/index.js"]) {
      const result = await raw(route, { "Accept-Encoding": "br" });
      const body = result.headers["content-encoding"] ? zlib.brotliDecompressSync(result.body) : result.body;
      assert(!body.includes("JWT_SECRET"));
    }
    console.log("PASS: Path traversal");

    assert.equal((await raw("/ads.txt")).status, 404);
    const config = await raw("/js/runtime-config.js");
    assert(config.body.includes('"adsPublisherId":""'));
    assert(config.body.includes('"adsTestMode":false'));
    const other = launch(dir, {
      PORT: String(port + 1), DB_PATH: path.join(dir, "other.sqlite"),
      ADSENSE_PUBLISHER_ID: "ca-pub-1234567890123456", ADS_TEST_MODE: "1", CONTACT_EMAIL: "lien-he@example.com"
    });
    try {
      await waitForHealth(other, "http://127.0.0.1:" + (port + 1));
      const ads = await raw("/ads.txt", {}, port + 1);
      assert.equal(ads.status, 200);
      assert.equal(ads.body.toString(), "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
      const runtime = await raw("/js/runtime-config.js", {}, port + 1);
      assert(runtime.body.includes('"adsPublisherId":"ca-pub-1234567890123456"'));
      assert(runtime.body.includes('"adsTestMode":true'));
      assert(runtime.body.includes('"contactEmail":"lien-he@example.com"'));
    } finally {
      await other.stop();
    }
    console.log("PASS: Release configuration");

    await request("POST", "event", 204, null, { name: "session_start" });
    await request("POST", "event", 400, null, { name: "khong-hop-le" });
    await request("POST", "event", 204, null, { name: "session_start" });
    const database = new DatabaseSync(path.join(dir, "test.sqlite"), { readOnly: true });
    try {
      assert.equal(database.prepare("SELECT count FROM funnel_events WHERE name = 'session_start'").get().count, 2);
    } finally {
      database.close();
    }
    console.log("PASS: Anonymous funnel");

    const fallback = await raw("/missing-page");
    assert.equal(fallback.headers["referrer-policy"], "strict-origin-when-cross-origin");
    assert.equal(fallback.headers["cache-control"], "no-cache");
    assert.equal(fallback.status, 200);
    // A missing asset is a 404, never the game page with status 200.
    assert.equal((await raw("/assets/khong-co-that.png")).status, 404);
    assert.equal((await raw("/js/khong-co-that.js")).status, 404);
    console.log("PASS: Security headers");

    // Ten auth attempts above share the same IP window. Each name is tried once, so only
    // the per-address limit can answer 429 here.
    for (let i = 1; i <= 31; i++) {
      await request("POST", "auth/login", i <= 20 ? 401 : 429, null, { username: "ip_" + i, password });
    }
    console.log("PASS: Login rate limit");

    // A proxy on this machine names each client, and every client gets its own window.
    const attempt = (name, status, from, pass = password) =>
      request("POST", "auth/login", status, null, { username: name, password: pass }, from);
    for (let i = 1; i <= 31; i++) await attempt("fw_" + i, i <= 30 ? 401 : 429, "203.0.113.7");
    await attempt("fw_other", 401, "203.0.113.8");
    console.log("PASS: Forwarded client address");

    // A client that connects directly cannot choose its own address with a forged header.
    const lan = Object.values(os.networkInterfaces()).flat().find(net => net && net.family === "IPv4" && !net.internal);
    const direct = async i => (await fetch("http://" + lan.address + ":" + port + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "198.51.100." + i },
      body: JSON.stringify({ username: "direct_" + i, password }),
      signal: AbortSignal.timeout(5000)
    })).status;
    const reachable = lan && await direct(1).catch(() => 0);
    if (reachable) {
      assert.equal(reachable, 401);
      for (let i = 2; i <= 30; i++) assert.equal(await direct(i), 401);
      assert.equal(await direct(31), 429);
      console.log("PASS: Forged forwarding header is ignored on a direct connection");
    } else {
      console.log("SKIP: no reachable external interface to test a direct connection");
    }

    // Guessing one account is slowed even when the guesses come from many addresses.
    for (let i = 1; i <= 20; i++) await attempt("victim_acc", 401, "203.0.113." + (20 + i));
    const locked = await attempt("Victim_Acc", 429, "203.0.113.99");
    assert.match(locked.error, /15 phút/);
    await attempt("another_acc", 401, "203.0.113.99");
    const owner = await request("POST", "auth/register", 201, null, { username: "limit_ok", password }, "203.0.113.10");
    for (let i = 1; i <= 15; i++) await attempt("limit_ok", 401, "203.0.113.10", "wrong-" + i);
    await attempt("limit_ok", 200, "203.0.113.10");
    for (let i = 1; i <= 10; i++) await attempt("limit_ok", 401, "203.0.113.10", "wrong-" + i);
    console.log("PASS: Per-account login limit");

    // Bcrypt would silently drop everything after 72 bytes.
    const register = (name, pass, status) =>
      request("POST", "auth/register", status, null, { username: name, password: pass }, "203.0.113.11");
    assert.match((await register("long_pass", "ậ".repeat(25), 400)).error, /72 byte/);
    await register("long_pass", "ậ".repeat(24), 201);
    await register("short_pass", "12345", 400);
    console.log("PASS: Password length in bytes");

    // A save cannot stall the server or fill the disk, and a bad one is the client's error.
    const good = { ...save, totalEarned: 100, lastSavedAt: Date.now() };
    const send = (body, status) => request("PUT", "save", status, owner.token, body);
    const job = id => ({ id, isTimed: true, progress: 0, targetParcels: 1 });
    await send({ userId: owner.user.id, baseRevision: 0, save: { ...good, contracts: Array.from({ length: 17 }, (_, i) => job(i)) } }, 400);
    await send({ userId: owner.user.id, baseRevision: 0, save: { ...good, trucks: Array(65).fill({}) } }, 400);
    await send({ userId: owner.user.id, baseRevision: 0, save: "{" }, 400);
    assert.match((await send({ userId: owner.user.id, baseRevision: 0, save: { ...good, junk: "x".repeat(600000) } }, 413)).error, /quá lớn/);
    const stored = await send({ userId: owner.user.id, baseRevision: 0, save: { ...good, contracts: Array.from({ length: 16 }, (_, i) => job(i)) } }, 200);
    await send({ userId: owner.user.id, baseRevision: stored.updatedAt, save: { ...good, contracts: Array.from({ length: 16 }, (_, i) => job(i)) } }, 200);
    await request("POST", "event", 413, null, { name: "session_start", junk: "x".repeat(20000) }, "203.0.113.12");
    console.log("PASS: Save size and shape limits");
  } finally {
    if (server) await server.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
