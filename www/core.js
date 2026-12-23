const TIMER_KEY = 'th28_sleep_timer_v1';
let timerWorker = null, lastOffRetryAt = 0;

function persistTimer() {
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify({
      active: state.timer.active,
      pendingOff: !!state.timer.pendingOff,
      endAt: state.timer.endAt,
      lastMins: state.timer.lastMins
    }));
  } catch (_) {}
}
function startTimerLoop() {
  stopTimerLoop();
  try {
    const blob = new Blob(['setInterval(()=>postMessage(1),1000)'], { type: 'application/javascript' });
    timerWorker = new Worker(URL.createObjectURL(blob));
    timerWorker.onmessage = onTimerTick;
  } catch (_) {
    timerTick = setInterval(onTimerTick, 1000);
  }
}
function stopTimerLoop() {
  if (timerWorker) { timerWorker.terminate(); timerWorker = null; }
  clearInterval(timerTick); timerTick = null;
}
function startSleepTimer(mins) {
  state.timer.active = true; state.timer.pendingOff = false;
  state.timer.lastMins = mins; state.timer.endAt = Date.now() + mins * 60000;
  persistTimer(); startTimerLoop(); renderTimerUi();
  toast(`Đã hẹn tắt sau ${fmtMinsVi(mins)}`);
  log(`Bật hẹn giờ tắt: ${fmtMinsVi(mins)} (lúc ${fmtEta(state.timer.endAt)})`);
}
window.cancelSleepTimer = (silent = false) => {
  state.timer.active = false; state.timer.pendingOff = false; state.timer.endAt = 0;
  lastOffRetryAt = 0; persistTimer(); stopTimerLoop(); renderTimerUi();
  if (!silent) toast('Đã hủy hẹn giờ tắt');
};
function restoreSleepTimer() {
  try {
    const t = JSON.parse(localStorage.getItem(TIMER_KEY) || 'null');
    if (t && (t.active || t.pendingOff) && t.endAt > 0) {
      state.timer.active = !!t.active; state.timer.pendingOff = !!t.pendingOff;
      state.timer.endAt = t.endAt; state.timer.lastMins = t.lastMins || 15;
      startTimerLoop(); onTimerTick();
    }
  } catch (_) {}
}
function checkSleepTimerConfirm(a) {
  if (!state.timer.pendingOff) return;
  if (a.hasB1 && a.pwr === false) {
    cancelSleepTimer(true);
    log('Xác nhận B1: Đã tắt sò lạnh theo hẹn giờ');
    toast('Sò lạnh đã tắt theo hẹn giờ');
  }
}
function onTimerTick() {
  if (!state.timer.active && !state.timer.pendingOff) return;
  const now = Date.now();
  if (state.timer.pendingOff || state.timer.endAt - now <= 0) {
    if (!state.timer.pendingOff) {
      state.timer.pendingOff = true; state.timer.active = false; persistTimer();
      log('HẾT GIỜ HẸN -> Gửi lệnh tắt nguồn đến khi B1 xác nhận');
      if ($('chkBeep').checked) { playBeep(); haptic(180); }
    }
    if ((state.connected || state.demo) && now - lastOffRetryAt >= 1500) {
      lastOffRetryAt = now;
      const force = document.hidden || (now - state.timer.endAt > 3000);
      reqPower(false, { forceImmediate: force, fromTimer: true });
    }
    renderTimerUi();
    return;
  }
  renderTimerUi();
}
