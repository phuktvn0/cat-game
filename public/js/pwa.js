(function () {
  if (!('serviceWorker' in navigator)) return;
  const dev = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(location.hostname)
    || /\.(localhost|test)$/.test(location.hostname);
  // Máy phát triển chỉ bật khi mở trang với ?sw=1 (tắt lại bằng ?sw=0), để tệp vừa sửa
  // không bị bản đã lưu che mất.
  const flag = new URLSearchParams(location.search).get('sw');
  if (dev && flag === '0') {
    navigator.serviceWorker.getRegistrations()
      .then(list => list.forEach(item => item.unregister())).catch(() => {});
    return;
  }
  const allowed = dev ? /^https?:$/.test(location.protocol) && flag === '1' : location.protocol === 'https:';
  if (!allowed) return;

  window.addEventListener('load', async function () {
    try { await navigator.serviceWorker.register('/sw.js'); } catch (_) {}
  });
})();
