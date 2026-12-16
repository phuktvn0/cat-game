(function () {
  function enabled() {
    return /^https?:$/.test(location.protocol) && navigator.doNotTrack !== '1'
      && navigator.globalPrivacyControl !== true;
  }

  async function track(name) {
    if (!enabled()) return;
    try {
      await fetch('/api/event', {
        method: 'POST', credentials: 'omit', keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      });
    } catch (_) {}
  }

  window.CatFunnel = { track };
  if (!enabled()) return;
  track('session_start');
  window.addEventListener('appinstalled', () => track('pwa_install'));

  const key = 'cat_funnel_sent_v1';
  const sent = new Set();
  // Merge other tabs' milestones and keep a memory fallback if storage is unavailable.
  function refresh() {
    try {
      const names = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(names)) names.forEach(name => sent.add(name));
    } catch (_) {}
  }

  function once(name) {
    if (sent.has(name)) return false;
    sent.add(name);
    try { localStorage.setItem(key, JSON.stringify([...sent])); } catch (_) {}
    track(name);
    return true;
  }

  refresh();
  try {
    // Use device calendar dates, independent of server sync and daylight saving.
    const today = new Date.prototype.constructor();
    const day = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())).toISOString().slice(0, 10);
    const first = localStorage.getItem('cat_funnel_first_day');
    if (!first) localStorage.setItem('cat_funnel_first_day', day);
    const days = (Date.parse(day) - Date.parse(first)) / 86400000;
    if ([1, 3, 7, 30].includes(days)) once('return_d' + days);
  } catch (_) {}

  setInterval(function () {
    if (!enabled()) return;
    const state = window.__V46_BRIDGE__?.getState?.();
    if (!state) return;
    refresh();
    const tutorial = state.tutorial || {};
    const stages = state.stages || {};
    if (tutorial.welcomed === true) once('prologue_done');
    if (tutorial.manualInbound) once('tutorial_step_1');
    if (tutorial.manualSort) once('tutorial_step_2');
    if (tutorial.manualDispatch) once('tutorial_step_3');
    if (stages.inbound?.hasManager) once('tutorial_step_4');
    if (tutorial.welcomed && tutorial.dismissed) {
      once('tutorial_step_5');
      once('tutorial_done');
    }
    if (stages.inbound?.hasManager || stages.sorting?.hasManager || stages.dispatch?.hasManager) once('first_manager');
    let count = 0;
    for (let n = 1; n <= 30 && n <= state.quest?.currentIndex && count < 5; n++) {
      if (once('quest_' + n)) count++;
    }
    for (let n = 2; n <= 5 && n <= state.tier; n++) once('tier_' + n);
    if (state.prestigeCount >= 1) once('first_prestige');
  }, 5000);
})();
