// Nạp phần logic thuần của public/js/game-engine.js (không có Phaser, không cần trình duyệt)
// để kiểm thử và mô phỏng cân bằng kinh tế bằng Node.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ENGINE = path.join(__dirname, '../../public/js/game-engine.js');

// exportsList: tên các hàm/bảng trong engine cần lấy ra (tên đã rút gọn của bản build hiện tại).
// patches: [[chuỗi cũ, chuỗi mới, số lần khớp mong đợi = 1]] để thử một bộ số khác mà không sửa tệp.
function loadEngine(exportsList, { file = ENGINE, patches = [] } = {}) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const start = lines.findIndex(line => /^  var Bl = Object\.defineProperty,/.test(line));
  const end = lines.findIndex((line, i) => i > start && /^  var an = class \{/.test(line));
  if (start < 0 || end < 0) throw new Error('Không tìm thấy ranh giới phần logic trong game-engine.js (bản build đã đổi?)');
  let body = lines.slice(start, end).join('\n');
  for (const [from, to, count = 1] of patches) {
    const found = body.split(from).length - 1;
    if (found !== count) throw new Error(`Mẫu vá khớp ${found} lần (mong ${count}): ${from.slice(0, 80)}`);
    body = body.split(from).join(to);
  }
  const storage = new Map();
  // Đối tượng "gì cũng được" cho các API trình duyệt mà logic thuần không thật sự dùng tới.
  const any = new Proxy(function () {}, {
    get: (target, key) => (key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : any),
    apply: () => any,
    construct: () => any,
  });
  const sandbox = {
    console, Math, JSON, Object, Array, Number, String, Boolean, Date, Map, Set, WeakMap, WeakSet, Symbol, Promise,
    Reflect, Proxy, BigInt, Intl, Error, TypeError, RegExp, URL, URLSearchParams, TextEncoder, TextDecoder,
    Uint8Array, Float32Array, structuredClone, parseInt, parseFloat, isFinite, isNaN, Infinity, NaN, undefined,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
    performance: { now: () => 0 },
    navigator: { language: 'vi', userAgent: 'node' },
    location: { protocol: 'http:', hostname: 'localhost', search: '', href: 'http://localhost/' },
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => void storage.set(key, String(value)),
      removeItem: key => void storage.delete(key),
    },
    document: any,
    addEventListener() {}, dispatchEvent() {}, CustomEvent: function () {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const picks = exportsList.map(name => `${JSON.stringify(name)}: (typeof ${name} !== "undefined" ? ${name} : undefined)`);
  const source = `(function(){\n  var Nt = new Proxy({}, { get: () => function(){} });\n${body}\n  return {${picks.join(',')}};\n})()`;
  return vm.runInNewContext(source, sandbox, { filename: 'engine-logic.js' });
}

module.exports = { loadEngine, ENGINE };
