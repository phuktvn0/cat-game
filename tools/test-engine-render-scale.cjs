// Run with: /opt/homebrew/bin/node tools/test-engine-render-scale.cjs (hoặc npm test).
// Kiểm phần "làm nét" của game: chọn độ phân giải kết xuất và các chỗ nối với Phaser.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../public/js/game-engine.js"), "utf8");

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

const picker = source.match(/\n  function catRenderScale\(\) \{[\s\S]*?\n  \}\n/);
assert.ok(picker, "không tìm thấy catRenderScale trong game-engine.js");

// Chạy hàm chọn độ phân giải trong một trình duyệt giả.
function scale({ dpr, search = "", stored = null, memory, storageThrows = false } = {}) {
  const context = {
    URLSearchParams, Number,
    navigator: { deviceMemory: memory },
    window: {
      devicePixelRatio: dpr,
      location: { search },
      localStorage: {
        getItem() {
          if (storageThrows) throw new Error("bị chặn");
          return stored;
        },
      },
    },
  };
  return vm.runInNewContext(`(${picker[0].trim()})()`, context);
}

group("ordinary screens keep 1×, dense screens render at 2×", () => {
  assert.equal(scale({ dpr: 1 }), 1);
  assert.equal(scale({ dpr: 1.25 }), 1);
  assert.equal(scale({ dpr: undefined }), 1);
  assert.equal(scale({ dpr: 1.5 }), 2);
  assert.equal(scale({ dpr: 2 }), 2);
  // Không vượt 2×: khung 3× tốn gấp 9 lần điểm ảnh mà mắt khó thấy khác.
  assert.equal(scale({ dpr: 3 }), 2);
});

group("low-memory devices stay at 1×", () => {
  assert.equal(scale({ dpr: 3, memory: 2 }), 1);
  assert.equal(scale({ dpr: 3, memory: 1 }), 1);
  assert.equal(scale({ dpr: 3, memory: 4 }), 2);
});

group("?res= and the stored setting override the automatic choice", () => {
  assert.equal(scale({ dpr: 3, search: "?res=1" }), 1);
  assert.equal(scale({ dpr: 1, search: "?lang=en&res=2" }), 2);
  assert.equal(scale({ dpr: 1, search: "?res=3" }), 3);
  assert.equal(scale({ dpr: 1, search: "?res=1.5" }), 1.5);
  assert.equal(scale({ dpr: 2, stored: "1" }), 1);
  assert.equal(scale({ dpr: 2, search: "?res=3", stored: "1" }), 3);
  // Giá trị vô lý bị bỏ qua, không làm vỡ khung hình.
  for (const bad of ["?res=0", "?res=9", "?res=abc", "?res=-2", "?res="]) {
    assert.equal(scale({ dpr: 2, search: bad }), 2, bad);
    assert.equal(scale({ dpr: 1, search: bad }), 1, bad);
  }
  assert.equal(scale({ dpr: 2, stored: "99" }), 2);
});

group("a blocked localStorage does not crash or change the automatic choice", () => {
  assert.equal(scale({ dpr: 2, storageThrows: true }), 2);
  assert.equal(scale({ dpr: 1, storageThrows: true }), 1);
  assert.equal(scale({ dpr: 2, storageThrows: true, search: "?res=1" }), 1);
});

group("the scale is wired into the game (source checks)", () => {
  const count = text => source.split(text).length - 1;
  // Khung kết xuất lớn hơn RES lần, toạ độ thiết kế vẫn là 540×960.
  assert.equal(count("width: Ot * RES,"), 1);
  assert.equal(count("height: qt * RES,"), 1);
  assert.match(source, /var RES = \(window\.__CAT_RENDER_SCALE__ = catRenderScale\(\)\),\s+Ot = 540,\s+qt = 960,/);
  // Cả hai màn đều đặt camera nét trước khi vẽ.
  assert.equal(count("catSharpen(this);"), 2);
  assert.match(source, /preload\(\) \{\s+catSharpen\(this\);/);
  assert.match(source, /create\(\) \{\s+var m;\s+catSharpen\(this\);/);
  // Con trỏ được đổi về đơn vị thiết kế, và phép đổi con trỏ → thế giới nhân lại RES.
  assert.equal(count("return toX.call(this, v) / RES;"), 1);
  assert.equal(count("return toY.call(this, v) / RES;"), 1);
  assert.equal(count("return toWorld.call(this, x * RES, y * RES, out);"), 1);
  // Chữ mặc định vẽ theo cùng độ phân giải.
  assert.equal(count("(this.style.resolution = window.__CAT_RENDER_SCALE__ || 1),"), 1);
  // Mã game không được tự đọc kích thước khung kết xuất (sẽ lệch RES lần).
  const game = source.slice(source.indexOf("\n  function catRenderScale() {"));
  for (const risky of ["this.scale.width", "this.scale.height", "cameras.main.width", "cameras.main.height",
    "game.config.width", "game.config.height", "game.canvas.width", "game.canvas.height"]) {
    assert.equal(game.split(risky).length - 1, 0, `mã game dùng ${risky}`);
  }
});

if (failed) {
  console.error(`\n${failed} nhóm lỗi.`);
  process.exit(1);
}
