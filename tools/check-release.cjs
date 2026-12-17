// Run with: npm run check:release
// Kiểm cấu hình trước khi mở công khai. Chỉ in tên mục và kết quả, không bao giờ in giá trị.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");

// Cùng quy tắc với server/index.js để hai nơi không lệch nhau.
const weakSecret = value => !value || value.trim().length < 32 ||
  value.trim() === "dev-cat-warehouse-secret-change-in-production" || value.trim().startsWith("doi-chuoi-");
const validPublisher = value => /^(ca-)?pub-\d{10,}$/.test(value || "");
const validEmail = value => /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(value || "");

function largeFiles(dir, limit, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) largeFiles(file, limit, found);
    else if (fs.statSync(file).size > limit) found.push(file);
  }
  return found;
}

// Trả về danh sách { level: "error" | "warn" | "ok", name, hint }.
function checkRelease({ env = process.env, root = ROOT } = {}) {
  const results = [];
  const add = (passed, name, hint, level = "error") =>
    results.push({ level: passed ? "ok" : level, name, hint: passed ? "" : hint });
  const read = file => {
    try { return fs.readFileSync(path.join(root, file), "utf8"); } catch { return null; }
  };

  add(env.NODE_ENV === "production", "NODE_ENV", "Đặt NODE_ENV=production trong .env.");
  add(!weakSecret(env.JWT_SECRET), "JWT_SECRET", "Cần chuỗi ngẫu nhiên từ 32 ký tự (openssl rand -hex 32).");
  add(validPublisher(env.ADSENSE_PUBLISHER_ID), "ADSENSE_PUBLISHER_ID", "Cần mã dạng ca-pub- kèm ít nhất 10 chữ số.");
  add(!["1", "true"].includes(env.ADS_TEST_MODE), "ADS_TEST_MODE", "Để trống khi phát hành, nếu không quảng cáo chỉ chạy thử.");
  add(validEmail(env.CONTACT_EMAIL), "CONTACT_EMAIL", "Cần email liên hệ cho các trang pháp lý.");
  add(!env.CORS_ORIGIN || /^https:\/\/[^/\s]+$/.test(env.CORS_ORIGIN), "CORS_ORIGIN",
    "Nếu đặt thì phải là một origin https, không có đường dẫn.", "warn");
  add(Boolean((env.HOST || "").trim()), "HOST",
    "Để trống thì cổng của Node nhận kết nối từ mọi địa chỉ. Chạy sau Nginx cùng máy: đặt HOST=127.0.0.1; nếu không, chặn cổng bằng tường lửa.", "warn");
  add(!env.TRUST_PROXY || /^\d+$/.test(env.TRUST_PROXY.trim()) || !/^(true|\*)$/i.test(env.TRUST_PROXY.trim()), "TRUST_PROXY",
    "Không tin mọi proxy: ai cũng giả được địa chỉ để né giới hạn tần suất. Dùng số lớp proxy hoặc dải địa chỉ.");

  const licenses = read("public/licenses.html");
  add(licenses !== null && !licenses.includes('data-todo="asset-credits"'), "Ghi nguồn hình ảnh và âm thanh",
    'public/licenses.html còn mục data-todo="asset-credits" chưa điền.');
  const ads = read("public/ads.txt");
  add(ads === null, "public/ads.txt",
    "Xoá tệp tĩnh này: máy chủ tự tạo /ads.txt từ ADSENSE_PUBLISHER_ID, tệp tĩnh có thể bị máy chủ phía trước phục vụ nhầm.");
  for (const page of ["privacy.html", "about.html", "licenses.html"])
    add(read("public/" + page) !== null, "Trang " + page, "Thiếu public/" + page + ".");

  const assets = path.join(root, "public");
  const heavy = fs.existsSync(assets) ? largeFiles(assets, 1024 * 1024).filter(file => !file.endsWith("game-engine.js")) : [];
  add(heavy.length === 0, "Tệp tĩnh trên 1 MB",
    "Nên nén lại: " + heavy.map(file => path.relative(root, file)).join(", "), "warn");
  return results;
}

if (require.main === module) {
  // Đọc .env giống server; quiet để không in gì từ dotenv.
  try { require("dotenv").config({ path: path.join(ROOT, ".env"), quiet: true }); } catch {}
  const results = checkRelease();
  const label = { ok: "OK      ", warn: "CẢNH BÁO", error: "LỖI     " };
  for (const item of results) console.log(`${label[item.level]} ${item.name}${item.hint ? " — " + item.hint : ""}`);
  const errors = results.filter(item => item.level === "error").length;
  const warnings = results.filter(item => item.level === "warn").length;
  console.log(errors
    ? `\nChưa sẵn sàng phát hành: ${errors} lỗi, ${warnings} cảnh báo.`
    : `\nCấu hình đạt${warnings ? `, còn ${warnings} cảnh báo` : ""}. Chạy thêm npm test trước khi phát hành.`);
  process.exit(errors ? 1 : 0);
}

module.exports = { checkRelease };
