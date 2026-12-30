/* =====================================================================
   KIRI TH28 PRO MAX — core.js (v2.2.0)
   State, i18n, Theme, Dashboard UI, Safety, Charger Analyzer, Chart, CSV
   ===================================================================== */

(function () {
  'use strict';

  const APP_VERSION = '2.2.0';
  const STORAGE_KEY = 'kiri_th28_cfg_v21';
  const REPO_API_LATEST = 'https://api.github.com/repos/khanh33asd/kiri-th28-ble/releases/latest';
  const MAX_CHART_POINTS = 1800;
  const MODE_WATTS = { 0x11: '~16W', 0x12: '~24W', 0x13: '34W', turbo: '37W' };
  const MODE_DEMO_WATTS = { 0x11: 16, 0x12: 24, 0x13: 34, turbo: 37 };

  const P = window.KiriProtocol;

  const DEFAULT_CFG = {
    lang: 'vi',
    theme: 'light',
    oled: false,
    ord: 'RGB',
    svc: '0000ffe0-0000-1000-8000-00805f9b34fb',
    wrt: '0000ffe1-0000-1000-8000-00805f9b34fb',
    ntf: '0000ffe1-0000-1000-8000-00805f9b34fb',
    devId: '0A0300002796',
    autoReconn: true,
    txWriteMode: 'writeWithoutResponse',
    tempEncoding: 'offset40',
    tempCal: 0,
    alertEnabled: true,
    overheatC: 38,
    overheatCut: true,
    freezeC: -5,
    lowVolt: 4.5,
    sagWarnV: 0.6,
    looseCableAlert: true,
    softStop: true,
    antiSleepEnabled: true,
    powerReactiveOn: true,
    noStrobe: true,
    showSpeed: 1.0,
    lastAddr: '',
    lastName: '',
    devMode: false
  };

  const I18N = {
    vi: {
      dismiss: 'Đóng',
      bleDisconnected: 'Chưa kết nối',
      bleConnected: 'Đã kết nối',
      bleConnecting: 'Đang kết nối...',
      bleReconnecting: 'Đang kết nối lại...',
      bleDemo: 'Đang mô phỏng (Demo)',
      lblTemp: 'Nhiệt độ',
      lblPower: 'Công suất',
      pwrOn: 'Đang bật',
      pwrOff: 'Đang tắt',
      cardPerf: 'Chế độ hiệu năng',
      cardLed: 'Đèn LED',
      cardTurbo: 'Turbo',
      subTurbo: 'Cực đại · 37W',
      cardAi: 'AI thông minh',
      subAi: 'Tự điều tiết + LED',
      cardAfk: 'Game / AFK (2 cấp)',
      subAfk: 'Tắt LED · Bảo vệ nền',
      subAfkOn: 'Cấp 1 · Tắt LED + Bảo vệ',
      subAfkL1: 'Cấp 1 (Game) · Tắt LED + Bảo vệ',
      subAfkL2: 'Cấp 2 (AFK Sâu) · L1 + Chống ngủ quên',
      setAntiSleep: 'Chống ngủ quên (Anti-Sleep)',
      setAntiSleepNote: 'Nhắc sau 90p · Tự hạ L1 sau 5p · Tự tắt sau 10p',
      btnSnooze: 'Vẫn dùng (+60p)',
      btnResume: 'Khôi phục',
      btnShutoffNow: 'Tắt ngay',
      cardTimer: 'Hẹn giờ tắt',
      timerOff: 'Chưa đặt',
      ledPageTitle: 'Cài đặt đèn LED',
      ledModeRow: 'Chế độ đèn',
      ledModeNote: 'Vòng cuộn chọn hiệu ứng phần cứng',
      ledShowRow: 'Phối màu / 5 Show T28',
      ledShowNote: 'Chạy nền liên tục cả khi khóa màn hình',
      showNone: 'Chưa chọn',
      ledSpeed: 'Tốc độ (B2)',
      ledBright: 'Độ sáng (B0)',
      menuTitle: 'Phân tích & Cài đặt',
      tabAnalytics: 'Phân tích',
      tabSettings: 'Cài đặt',
      chargerTitle: 'Charger Analyzer (PD)',
      resetSession: 'Đặt lại',
      pdRailLbl: 'Nấc điện áp PD',
      sagLbl: 'Sụt áp ΔV',
      peakWLbl: 'Công suất đỉnh',
      voltRangeLbl: 'Đỉnh / Đáy V',
      anaWaiting: 'Chờ dữ liệu từ sò lạnh...',
      chartTitle: 'Biểu đồ Nhiệt độ & Công suất',
      tempMinMaxLbl: 'Thấp nhất / Cao nhất',
      avgWLbl: 'Công suất TB / Phiên',
      csvTitle: 'Nhật ký dữ liệu CSV',
      copyCsv: 'Sao chép CSV',
      saveCsv: 'Lưu tệp CSV',
      secGeneral: 'Giao diện & Chung',
      setLang: 'Ngôn ngữ',
      setTheme: 'Chủ đề giao diện',
      themeLight: 'Sáng',
      themeDark: 'Tối',
      themeSystem: 'Theo hệ thống',
      setOled: 'Nền đen OLED (#000)',
      setOledNote: 'Chỉ áp dụng khi đang ở chế độ Tối',
      setDemo: 'Chế độ Demo mô phỏng',
      setDemoNote: 'Thử giao diện không cần kết nối sò thật',
      setOrd: 'Thứ tự kênh màu LED',
      setOrdNote: 'Sửa khi màu trên sò lệch với bánh xe màu',
      secSafety: 'Bảo vệ 4 lớp (chạy cả khi tắt màn hình)',
      setAlertEn: 'Bật bảo vệ & cảnh báo',
      setAlertNote: 'Tách quá nhiệt độc lập với công suất W',
      setOverheatC: 'Ngưỡng quá nhiệt (°C)',
      setOverheatCut: 'Tự ngắt sò khi quá nhiệt',
      setOverheatCutNote: 'Gửi lệnh tắt khẩn ưu tiên kể cả khi khóa máy',
      setFreezeC: 'Cảnh báo quá lạnh (°C)',
      setLowVolt: 'Cảnh báo sụt áp thấp (V)',
      setSagWarn: 'Ngưỡng sụt áp cáp ΔV (V)',
      setSagWarnNote: 'Nhận cả dấu phẩy (,) và dấu chấm (.)',
      setLooseCable: 'Báo lỏng cáp / nguồn yếu (≤ 2W)',
      setLooseNote: 'Tự bỏ qua ở chế độ AI để tránh báo giả; tự bật trong Game/AFK',
      secBleBg: 'Kết nối BLE & Chạy nền Android',
      setAutoReconn: 'Tự động kết nối lại',
      setTxMode: 'Chế độ ghi BLE',
      setTempEnc: 'Định dạng byte nhiệt độ',
      setTempCal: 'Hiệu chỉnh nhiệt độ (°C)',
      setTempCalNote: 'Mặc định 0°C khớp màn hình rời trên sò',
      setBatOpt: 'Bỏ tối ưu pin Android',
      setBatOptNote: 'Giữ BLE & bảo vệ nền không bị hệ thống tắt',
      setExactAlarm: 'Quyền báo thức chính xác',
      setExactAlarmNote: 'Đảm bảo hẹn giờ ngủ tắt sò đúng giờ',
      secAbout: 'Ứng dụng & Cập nhật',
      checkUpdateLbl: 'Kiểm tra bản cập nhật',
      btnCheck: 'Kiểm tra',
      hideDev: 'Ẩn',
      bleSheetTitle: 'Kết nối sò lạnh BLE',
      bleTapScan: 'Nhấn Quét lại để tìm sò lạnh',
      bleScanning: 'Đang quét thiết bị BLE...',
      bleScanEmpty: 'Chưa thấy sò lạnh. Đảm bảo sò đã cấp nguồn và Bluetooth đang bật.',
      scanAllLbl: 'Hiện mọi thiết bị',
      btnRescan: 'Quét lại',
      btnQuickReconn: 'Kết nối lại',
      btnDisconnect: 'Ngắt kết nối',
      perfSheetTitle: 'Điều chỉnh công suất (0–100%)',
      customLevelLbl: 'Mức tùy chỉnh (0x15)',
      ledWheelTitle: 'Chọn chế độ đèn',
      btnApply: 'Áp dụng',
      showSheetTitle: 'Phối màu & 5 Show T28',
      showReactive: 'LED sống động theo W/°C (chế độ AI)',
      showNoStrobe: 'Chống nhấp nháy gắt (No-Strobe)',
      showSpeed: 'Tốc độ Show',
      btnStopShow: 'Dừng Show',
      timerSheetTitle: 'Hẹn giờ tắt sò',
      timerCustomMin: 'Tùy chọn (phút)',
      btnSetTimer: 'Đặt',
      softStopLbl: 'Hạ nhiệt êm (Soft Stop)',
      softStopNote: 'Chỉ hạ qua các nấc thấp hơn công suất hiện tại trước khi tắt',
      timerBgStatus: 'Trạng thái chạy nền',
      timerBgStatusNote: 'Bỏ tối ưu pin & Báo thức chính xác',
      btnCancelTimer: 'Hủy hẹn giờ'
    },
    en: {
      dismiss: 'Dismiss',
      bleDisconnected: 'Disconnected',
      bleConnected: 'Connected',
      bleConnecting: 'Connecting...',
      bleReconnecting: 'Reconnecting...',
      bleDemo: 'Demo Simulation',
      lblTemp: 'Temp',
      lblPower: 'Power',
      pwrOn: 'Power ON',
      pwrOff: 'Power OFF',
      cardPerf: 'Cooling Mode',
      cardLed: 'LED Lighting',
      cardTurbo: 'Turbo',
      subTurbo: 'Maximum · 37W',
      cardAi: 'Smart AI',
      subAi: 'Auto cooling + LED',
      cardAfk: 'Game / AFK (2-Level)',
      subAfk: 'LED off · BG guard',
      subAfkOn: 'Lvl 1 · LED off + Guard',
      subAfkL1: 'Lvl 1 (Game) · LED off + Guard',
      subAfkL2: 'Lvl 2 (Deep AFK) · L1 + Anti-Sleep',
      setAntiSleep: 'Anti-Sleep Protection',
      setAntiSleepNote: 'Warn 90m · Step to L1 (+5m) · Auto OFF (+10m)',
      btnSnooze: 'Keep ON (+60m)',
      btnResume: 'Resume',
      btnShutoffNow: 'Turn OFF',
      cardTimer: 'Sleep Timer',
      timerOff: 'Not set',
      ledPageTitle: 'LED Settings',
      ledModeRow: 'LED Mode',
      ledModeNote: 'Wheel picker for hardware effects',
      ledShowRow: 'Color Shows / 5 T28 Shows',
      ledShowNote: 'Runs continuously in background',
      showNone: 'None',
      ledSpeed: 'Speed (B2)',
      ledBright: 'Brightness (B0)',
      menuTitle: 'Analytics & Settings',
      tabAnalytics: 'Analytics',
      tabSettings: 'Settings',
      chargerTitle: 'Charger Analyzer (PD)',
      resetSession: 'Reset',
      pdRailLbl: 'PD Voltage Rail',
      sagLbl: 'Voltage Sag ΔV',
      peakWLbl: 'Peak Power',
      voltRangeLbl: 'Max / Min V',
      anaWaiting: 'Waiting for cooler telemetry...',
      chartTitle: 'Temperature & Power Chart',
      tempMinMaxLbl: 'Min / Max Temp',
      avgWLbl: 'Avg Power / Session',
      csvTitle: 'CSV Data Log',
      copyCsv: 'Copy CSV',
      saveCsv: 'Save CSV File',
      secGeneral: 'Appearance & General',
      setLang: 'Language',
      setTheme: 'Theme',
      themeLight: 'Light',
      themeDark: 'Dark',
      themeSystem: 'System',
      setOled: 'OLED Pure Black (#000)',
      setOledNote: 'Applies in Dark mode only',
      setDemo: 'Demo Simulation Mode',
      setDemoNote: 'Preview UI without real cooler connected',
      setOrd: 'LED Channel Order',
      setOrdNote: 'Fix color mismatch between wheel and cooler',
      secSafety: '4-Layer Protection (Active Screen-Off)',
      setAlertEn: 'Enable Safety & Alerts',
      setAlertNote: 'Overheat check independent of W power',
      setOverheatC: 'Overheat Threshold (°C)',
      setOverheatCut: 'Auto Shutoff on Overheat',
      setOverheatCutNote: 'Sends priority power-off even while locked',
      setFreezeC: 'Freeze Warning (°C)',
      setLowVolt: 'Low Voltage Warning (V)',
      setSagWarn: 'Cable Sag Threshold ΔV (V)',
      setSagWarnNote: 'Accepts both comma (,) and dot (.)',
      setLooseCable: 'Loose Cable / Low Power (≤ 2W)',
      setLooseNote: 'Skipped in AI mode to prevent false alerts; active in AFK',
      secBleBg: 'BLE & Android Background',
      setAutoReconn: 'Auto Reconnect',
      setTxMode: 'BLE Write Mode',
      setTempEnc: 'Temp Byte Encoding',
      setTempCal: 'Temp Offset (°C)',
      setTempCalNote: 'Default 0°C matches cooler LED display',
      setBatOpt: 'Ignore Battery Optimization',
      setBatOptNote: 'Prevents OS from killing BLE background service',
      setExactAlarm: 'Exact Alarm Permission',
      setExactAlarmNote: 'Ensures sleep timer triggers on time',
      secAbout: 'App & Updates',
      checkUpdateLbl: 'Check for Updates',
      btnCheck: 'Check',
      hideDev: 'Hide',
      bleSheetTitle: 'Connect BLE Cooler',
      bleTapScan: 'Tap Rescan to discover cooler',
      bleScanning: 'Scanning BLE devices...',
      bleScanEmpty: 'No cooler found. Ensure cooler is powered and Bluetooth is on.',
      scanAllLbl: 'Show all devices',
      btnRescan: 'Rescan',
      btnQuickReconn: 'Reconnect',
      btnDisconnect: 'Disconnect',
      perfSheetTitle: 'Custom Power Level (0–100%)',
      customLevelLbl: 'Custom Level (0x15)',
      ledWheelTitle: 'Select LED Mode',
      btnApply: 'Apply',
      showSheetTitle: 'Color Mix & 5 T28 Shows',
      showReactive: 'AI Power/Temp Reactive LED',
      showNoStrobe: 'Anti-Strobe Smooth Mode',
      showSpeed: 'Show Speed',
      btnStopShow: 'Stop Show',
      timerSheetTitle: 'Sleep Timer',
      timerCustomMin: 'Custom (minutes)',
      btnSetTimer: 'Set',
      softStopLbl: 'Soft Stop Ramp-Down',
      softStopNote: 'Steps down only through levels below current power',
      timerBgStatus: 'Background Readiness',
      timerBgStatusNote: 'Battery optimization & Exact alarm',
      btnCancelTimer: 'Cancel Timer'
    }
  };

  function loadCfg() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CFG };
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_CFG, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    } catch (_) {
      return { ...DEFAULT_CFG };
    }
  }

  const cfg = loadCfg();

  function saveCfg() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch (_) {}
  }

  const state = {
    view: 'home',
    menuTab: 'analytics',
    bleState: 'disconnected',
    demo: false,
    addr: cfg.lastAddr || '',
    name: cfg.lastName || '',
    activeDevId: cfg.devId || '0A0300002796',
    scanning: false,
    pwr: false,
    mode: 0x11,
    level: 35,
    temp: null,
    prevTemp: null,
    tempTrend: 0,
    volt: 0,
    pwrW: 0,
    lastB1At: 0,
    lastB1Raw: null,
    afkLevel: 0,
    afkActive: false,
    afkSnapshot: null,
    antiSleep: {
      enabled: cfg.antiSleepEnabled !== false,
      state: 'IDLE',
      targetMs: 0,
      prevMode: 0x11
    },
    led: {
      b0: 90,
      lastB0On: 90,
      id: 6,
      b2: 65,
      rgb: [24, 217, 100],
      activeShowId: '',
      showRunning: false,
      showStepIdx: 0,
      lastInteract: 0
    },
    timer: {
      endAtMs: 0,
      nativeHandling: false,
      softStopping: false,
      softStopTimers: []
    },
    alerts: {
      overheatStreak: 0,
      freezeStreak: 0,
      lowVoltStreak: 0,
      looseStreak: 0,
      lastAt: 0,
      activeMsg: '',
      activeSeverity: ''
    },
    charger: {
      rail: 0,
      peakV: 0,
      minV: 99,
      maxW: 0,
      sumW: 0,
      samplesW: 0,
      minT: 999,
      maxT: -999,
      lastSyncStr: ''
    },
    chartPts: [],
    stats: { tx: 0, rx: 0, err: 0, lastTxAt: 0, rttMs: 0 },
    logs: []
  };

  const $ = (id) => document.getElementById(id);

  function tr(vi, en) {
    return cfg.lang === 'en' ? (en ?? vi) : vi;
  }

  function trKey(key, fallback) {
    const dict = I18N[cfg.lang] || I18N.vi;
    if (dict && Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
    if (I18N.vi && Object.prototype.hasOwnProperty.call(I18N.vi, key)) return I18N.vi[key];
    return fallback !== undefined ? fallback : key;
  }

  let toastTimer = null;
  function showToast(msg, durMs) {
    const el = $('toastEl');
    if (!el || !msg) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), durMs || 2400);
  }

  function addLog(msg) {
    const d = new Date();
    const ts = [d.getHours(), d.getMinutes(), d.getSeconds()]
      .map(n => String(n).padStart(2, '0')).join(':');
    state.logs.push(`[${ts}] ${msg}`);
    if (state.logs.length > 160) state.logs.splice(0, state.logs.length - 160);
    const box = $('devLogBox');
    if (box && !$('devPanel')?.classList.contains('hidden')) {
      box.textContent = state.logs.slice(-50).join('\n');
      box.scrollTop = box.scrollHeight;
    }
  }

  // ================= I18N & THEME =================

  function applyI18n() {
    document.documentElement.lang = cfg.lang === 'en' ? 'en' : 'vi';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = trKey(key, el.textContent);
    });
    renderDashboard();
    renderAnalytics();
    window.KiriLed?.renderLedUi?.();
  }

  const darkMql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function applyTheme() {
    let eff = cfg.theme;
    if (eff === 'system') {
      eff = darkMql && darkMql.matches ? 'dark' : 'light';
    }
    const isDark = eff === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-oled', isDark && cfg.oled ? '1' : '0');
    const meta = $('metaThemeColor');
    if (meta) {
      meta.setAttribute('content', isDark ? (cfg.oled ? '#000000' : '#111317') : '#F5F7FA');
    }
    drawTelemetryChart();
  }

  if (darkMql && darkMql.addEventListener) {
    darkMql.addEventListener('change', () => {
      if (cfg.theme === 'system') applyTheme();
    });
  }

  // ================= NAVIGATION & SHEETS =================

  function setView(name, fromPopState) {
    state.view = name;
    $('viewHome')?.classList.toggle('active', name === 'home');
    $('viewLed')?.classList.toggle('active', name === 'led');
    $('viewMenu')?.classList.toggle('active', name === 'menu');
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (!fromPopState && window.history?.pushState) {
      if (name !== 'home') window.history.pushState({ kiriView: name }, '');
    }
    if (name === 'led') {
      window.KiriLed?.renderLedUi?.();
      window.KiriLed?.drawColorWheel?.();
    } else if (name === 'menu' && state.menuTab === 'analytics') {
      requestAnimationFrame(() => drawTelemetryChart());
    }
  }

  function handleBackPress() {
    const openSheetEl = document.querySelector('.sheet-backdrop.open');
    if (openSheetEl) {
      openSheetEl.classList.remove('open');
      return true;
    }
    if (state.view !== 'home') {
      setView('home', true);
      return true;
    }
    return false;
  }

  window.addEventListener('popstate', () => {
    handleBackPress();
  });

  if (window.Capacitor?.Plugins?.App?.addListener) {
    window.Capacitor.Plugins.App.addListener('backButton', ({ canGoBack }) => {
      if (!handleBackPress() && !canGoBack) {
        window.Capacitor.Plugins.App.exitApp?.();
      }
    });
  }

  function setMenuTab(tab) {
    state.menuTab = tab;
    $('tabBtnAnalytics')?.classList.toggle('active', tab === 'analytics');
    $('tabBtnSettings')?.classList.toggle('active', tab === 'settings');
    $('tabAnalytics')?.classList.toggle('hidden', tab !== 'analytics');
    $('tabSettings')?.classList.toggle('hidden', tab !== 'settings');
    if (tab === 'analytics') {
      renderAnalytics();
      requestAnimationFrame(() => drawTelemetryChart());
    } else {
      syncSettingsInputsFromCfg();
      window.KiriBle?.refreshBgPermissionsUi?.();
    }
  }

  function openSheet(id) {
    $(id)?.classList.add('open');
  }

  function closeSheet(id) {
    $(id)?.classList.remove('open');
  }

  // ================= SAFETY & ALERTS =================

  function resetSafetyStreaks() {
    state.alerts.overheatStreak = 0;
    state.alerts.freezeStreak = 0;
    state.alerts.lowVoltStreak = 0;
    state.alerts.looseStreak = 0;
  }

  function resetChargerSession() {
    state.charger = {
      rail: 0,
      peakV: 0,
      minV: 99,
      maxW: 0,
      sumW: 0,
      samplesW: 0,
      minT: 999,
      maxT: -999,
      lastSyncStr: ''
    };
    state.chartPts = [];
    renderAnalytics();
    drawTelemetryChart();
  }

  function showSafetyBanner(msg, severity) {
    state.alerts.activeMsg = msg;
    state.alerts.activeSeverity = severity || 'danger';
    const b = $('safetyBanner');
    const txt = $('safetyBannerText');
    if (!b || !txt) return;
    txt.textContent = msg;
    b.classList.remove('hidden', 'warn');
    if (severity === 'warn') b.classList.add('warn');
  }

  function clearSafetyBanner() {
    state.alerts.activeMsg = '';
    state.alerts.activeSeverity = '';
    $('safetyBanner')?.classList.add('hidden');
    window.KiriBle?.clearNativeSafetyAlert?.();
  }

  function onSafetyTick() {
    if (!cfg.alertEnabled || !state.pwr || state.temp === null) {
      resetSafetyStreaks();
      return;
    }
    const now = Date.now();

    // Lớp 1: Quá nhiệt (độc lập hoàn toàn với pwrW)
    if (state.temp >= cfg.overheatC) {
      state.alerts.overheatStreak++;
      if (state.alerts.overheatStreak >= 2) {
        state.alerts.overheatStreak = 0;
        const doCut = Boolean(cfg.alertEnabled && cfg.overheatCut);
        if (doCut) {
          window.KiriLed?.stopShow?.(false);
          window.KiriBle?.sendPacket?.(0xB4, [0x00], { tag: 'safety_off', priority: true });
        }
        const msg = doCut
          ? tr(`Quá nhiệt ${state.temp.toFixed(1)}°C — Đã tự ngắt sò`, `Overheat ${state.temp.toFixed(1)}°C — Auto shutoff`)
          : tr(`Cảnh báo quá nhiệt ${state.temp.toFixed(1)}°C`, `Overheat warning ${state.temp.toFixed(1)}°C`);
        showSafetyBanner(msg, 'danger');
        showToast(msg, 3500);
        addLog('SAFETY: ' + msg);
        return;
      }
    } else {
      state.alerts.overheatStreak = 0;
    }

    // Lớp 2: Quá lạnh / nguy cơ đọng sương
    if (state.temp <= cfg.freezeC) {
      state.alerts.freezeStreak++;
      if (state.alerts.freezeStreak >= 3 && now - state.alerts.lastAt > 20000) {
        state.alerts.freezeStreak = 0;
        state.alerts.lastAt = now;
        const msg = tr(`Nhiệt độ rất thấp ${state.temp.toFixed(1)}°C (nguy cơ đọng sương)`, `Very low temp ${state.temp.toFixed(1)}°C (condensation risk)`);
        showSafetyBanner(msg, 'warn');
      }
    } else {
      state.alerts.freezeStreak = 0;
    }

    // Lớp 3: Sụt áp nguồn thấp
    if (state.volt > 0.5 && state.volt < cfg.lowVolt) {
      state.alerts.lowVoltStreak++;
      if (state.alerts.lowVoltStreak >= 3 && now - state.alerts.lastAt > 20000) {
        state.alerts.lowVoltStreak = 0;
        state.alerts.lastAt = now;
        const msg = tr(`Điện áp nguồn thấp (${state.volt.toFixed(1)}V)`, `Low input voltage (${state.volt.toFixed(1)}V)`);
        showSafetyBanner(msg, 'warn');
      }
    } else {
      state.alerts.lowVoltStreak = 0;
    }

    // Lớp 4: Lỏng cáp / công suất <= 2W (bỏ qua chế độ AI 0x14 để không báo giả)
    if ((cfg.looseCableAlert || state.afkActive || state.afkLevel > 0) && state.mode !== 0x14 && state.pwrW <= 2) {
      state.alerts.looseStreak++;
      if (state.alerts.looseStreak >= 4 && now - state.alerts.lastAt > 20000) {
        state.alerts.looseStreak = 0;
        state.alerts.lastAt = now;
        const msg = tr(`Nghi lỏng cáp / nguồn yếu (${state.pwrW}W)`, `Possible loose cable / weak adapter (${state.pwrW}W)`);
        showSafetyBanner(msg, 'warn');
      }
    } else {
      state.alerts.looseStreak = 0;
    }
  }

  // ================= TELEMETRY PROCESSING (B1) =================

  function onB1Decoded(d, rawPkt) {
    if (!d || !d.ok) return;
    const now = Date.now();
    state.lastB1At = now;
    state.lastB1Raw = rawPkt;
    if (d.devIdHex && d.devIdHex.length === 12) {
      state.activeDevId = d.devIdHex;
    }

    // Nhiệt độ thực đồng bộ màn hình rời (không làm mượt giả)
    if (state.temp !== null) {
      const diff = d.temp - state.temp;
      if (diff <= -0.3) state.tempTrend = -1;
      else if (diff >= 0.3) state.tempTrend = 1;
    }
    state.prevTemp = state.temp;
    state.temp = d.temp;
    state.pwr = d.pwr;
    state.mode = d.mode;
    state.level = d.level;
    state.volt = d.volt;
    state.pwrW = d.pwrW;

    // Charger Analyzer
    const ch = state.charger;
    const prevRail = ch.rail;
    const newRail = P.classifyPdRail(d.volt, prevRail);
    if (newRail > 0) {
      if (prevRail > 0 && newRail !== prevRail) {
        // Khi đổi củ/nấc PD thực sự, reset peak/min V cho nấc mới
        ch.peakV = d.volt;
        ch.minV = d.volt;
      }
      ch.rail = newRail;
    }
    if (d.volt > 0.5) {
      if (d.volt > ch.peakV) ch.peakV = d.volt;
      if (d.volt < ch.minV) ch.minV = d.volt;
    }
    if (d.pwrW > ch.maxW) ch.maxW = d.pwrW;
    if (d.pwr) {
      ch.sumW += d.pwrW;
      ch.samplesW++;
    }
    if (d.temp < ch.minT) ch.minT = d.temp;
    if (d.temp > ch.maxT) ch.maxT = d.temp;

    const dt = new Date(now);
    ch.lastSyncStr = [dt.getHours(), dt.getMinutes(), dt.getSeconds()]
      .map(n => String(n).padStart(2, '0')).join(':');

    // Ghi điểm biểu đồ (giới hạn MAX_CHART_POINTS cho treo AFK dài)
    const lastPt = state.chartPts[state.chartPts.length - 1];
    if (!lastPt || now - lastPt.t >= 2000 || Math.abs(lastPt.temp - d.temp) >= 0.5 || Math.abs(lastPt.w - d.pwrW) >= 2) {
      state.chartPts.push({ t: now, temp: d.temp, w: d.pwrW, v: d.volt, tsStr: ch.lastSyncStr });
      if (state.chartPts.length > MAX_CHART_POINTS) {
        state.chartPts.splice(0, state.chartPts.length - MAX_CHART_POINTS);
      }
    }

    const dbgEl = $('b1QuickDebug');
    if (dbgEl) {
      if (cfg.devMode && rawPkt && rawPkt.length >= 22) {
        const hexAll = P.bytesToHex(rawPkt, ' ').toUpperCase();
        dbgEl.classList.remove('hidden');
        dbgEl.textContent = `0xB1 [pkt16=${rawPkt[16] & 0xFF} / 0x${(rawPkt[16] & 0xFF).toString(16).toUpperCase().padStart(2, '0')}]: ${hexAll}`;
      } else {
        dbgEl.classList.add('hidden');
      }
    }

    renderDashboard();
    if (state.view === 'menu' && state.menuTab === 'analytics') {
      renderAnalytics();
      drawTelemetryChart();
    }
    renderDevTelemetry();
    onSafetyTick();
    window.KiriLed?.onTelemetryUpdate?.(d);
  }

  // ================= DASHBOARD RENDER =================

  function isTurboActive() {
    return state.mode === 0x15 && state.level >= 100;
  }

  function getPerfLabel() {
    if (state.afkLevel === 2) return `AFK L2 · ${MODE_WATTS[0x11]}`;
    if (state.mode === 0x11) return `L1 · ${MODE_WATTS[0x11]}`;
    if (state.mode === 0x12) return `L2 · ${MODE_WATTS[0x12]}`;
    if (state.mode === 0x13) return `L3 · ${MODE_WATTS[0x13]}`;
    if (state.mode === 0x14) return 'AI · Auto';
    if (isTurboActive()) return `Turbo · ${MODE_WATTS.turbo}`;
    if (state.mode === 0x15) return `${tr('Tùy chỉnh', 'Custom')} · ${state.level}%`;
    return `0x${state.mode.toString(16).toUpperCase()}`;
  }

  function estimatePowerPct() {
    if (!state.pwr) return 0;
    if (state.mode === 0x15) return P.clamp(state.level, 0, 100);
    if (state.mode === 0x11) return 35;
    if (state.mode === 0x12) return 65;
    if (state.mode === 0x13) return 90;
    return 60;
  }

  function renderDashboard() {
    const isConn = state.bleState === 'connected' || state.demo;
    const pill = $('heroConnPill');
    const pillTxt = $('heroConnText');
    const hdr = $('hdrTitle');

    if (hdr) {
      hdr.textContent = (isConn && state.name) ? state.name : 'Kiri TH28 Pro Max';
    }
    if (pill && pillTxt) {
      pill.classList.remove('connected', 'connecting');
      if (state.demo) {
        pill.classList.add('connected');
        pillTxt.textContent = trKey('bleDemo');
      } else if (state.bleState === 'connected') {
        pill.classList.add('connected');
        pillTxt.textContent = trKey('bleConnected');
      } else if (state.bleState === 'connecting') {
        pill.classList.add('connecting');
        pillTxt.textContent = trKey('bleConnecting');
      } else if (state.bleState === 'reconnecting') {
        pill.classList.add('connecting');
        pillTxt.textContent = trKey('bleReconnecting');
      } else {
        pillTxt.textContent = trKey('bleDisconnected');
      }
    }

    // Hero 3D RGB, Thermal Aura & Fan
    const rgbHex = P.rgbToHex(state.led.rgb);
    const ledOn = isConn && state.pwr && state.led.id !== 0 && state.led.b0 > 0;
    const stage = $('heroStage');
    const ring = $('heroRgbRing');
    const ringCore = $('heroRgbRingCore');
    const glow = $('heroGlow');
    const blades = $('heroFanBlades');

    if (stage) {
      stage.classList.toggle('is-running', isConn && state.pwr);
      stage.classList.toggle('is-freezing', isConn && state.pwr && state.temp !== null && state.temp <= 5);
      stage.classList.toggle('is-hot', isConn && state.temp !== null && state.temp >= 35);
    }
    if (ring) {
      ring.setAttribute('stroke', ledOn ? rgbHex : '#334155');
      ring.setAttribute('stroke-opacity', ledOn ? String(Math.max(0.28, state.led.b0 / 100)) : '0.35');
    }
    if (ringCore) {
      ringCore.setAttribute('stroke-opacity', ledOn ? String(Math.max(0.18, (state.led.b0 / 100) * 0.55)) : '0.08');
    }
    if (glow) {
      const [r, g, b] = state.led.rgb;
      glow.style.background = `radial-gradient(circle, rgba(${r},${g},${b},0.46) 0%, rgba(${r},${g},${b},0.16) 48%, rgba(${r},${g},${b},0) 74%)`;
      glow.style.opacity = ledOn ? String(Math.max(0.26, state.led.b0 / 100)) : '0.08';
    }
    if (blades) {
      if (isConn && state.pwr) {
        const pct = estimatePowerPct();
        const dur = (2.2 - (pct / 100) * 1.65).toFixed(2) + 's';
        blades.style.setProperty('--fan-dur', dur);
        blades.classList.add('spinning');
      } else {
        blades.classList.remove('spinning');
      }
    }

    document.querySelectorAll('[data-quick-mode]').forEach((btn) => {
      const m = parseInt(btn.getAttribute('data-quick-mode'), 16);
      btn.classList.toggle('active', isConn && state.pwr && state.mode === m);
    });
    document.querySelectorAll('[data-mode-pick]').forEach((btn) => {
      const m = parseInt(btn.getAttribute('data-mode-pick'), 16);
      btn.classList.toggle('active', isConn && state.pwr && state.mode === m);
    });

    // 4-Column Flat Telemetry
    const tempWrap = $('valTempWrap');
    const tempEl = $('valTemp');
    const trendEl = $('tempTrend');
    if (tempEl && tempWrap && trendEl) {
      tempWrap.classList.remove('hot', 'cold');
      if (isConn && state.temp !== null) {
        tempEl.textContent = Number.isInteger(state.temp) ? String(state.temp) : state.temp.toFixed(1);
        if (state.temp >= cfg.overheatC) tempWrap.classList.add('hot');
        else if (state.temp <= 8) tempWrap.classList.add('cold');
        trendEl.classList.remove('up', 'down');
        if (state.tempTrend < 0) {
          trendEl.textContent = '↓';
          trendEl.classList.add('down');
        } else if (state.tempTrend > 0) {
          trendEl.textContent = '↑';
          trendEl.classList.add('up');
        } else {
          trendEl.textContent = '';
        }
      } else {
        tempEl.textContent = '--';
        trendEl.textContent = '';
      }
    }

    const voltEl = $('valVolt');
    const pdEl = $('valPdRail');
    if (voltEl) voltEl.textContent = isConn && state.volt > 0 ? state.volt.toFixed(1) : '--';
    if (pdEl) pdEl.textContent = isConn && state.charger.rail > 0 ? `${state.charger.rail}V PD` : 'PD --';

    const pwrEl = $('valPower');
    if (pwrEl) pwrEl.textContent = isConn ? String(state.pwrW) : '--';

    const sw = $('pwrToggleBtn');
    const pwrLbl = $('valPwrState');
    if (sw) sw.classList.toggle('on', isConn && state.pwr);
    if (pwrLbl) pwrLbl.textContent = (isConn && state.pwr) ? trKey('pwrOn') : trKey('pwrOff');

    // Feature Cards & Performance Sheet Modes
    const turboOn = isTurboActive();
    if ($('subPerf')) $('subPerf').textContent = getPerfLabel();
    $('cardPerf')?.classList.toggle('active', isConn && state.pwr);
    $('cardTurbo')?.classList.toggle('active', isConn && state.pwr && turboOn);
    $('cardAi')?.classList.toggle('active', isConn && state.pwr && state.mode === 0x14);
    $('cardAfk')?.classList.toggle('active', state.afkLevel > 0 || state.afkActive);

    const subAfk = $('subAfk');
    if (subAfk) {
      if (state.afkLevel === 2) subAfk.textContent = trKey('subAfkL2');
      else if (state.afkLevel === 1 || state.afkActive) subAfk.textContent = trKey('subAfkL1');
      else subAfk.textContent = trKey('subAfk');
    }

    const ledCardSwatch = $('cardLedSwatch');
    const subLed = $('subLed');
    if (ledCardSwatch) ledCardSwatch.style.background = ledOn ? rgbHex : '#94A3B8';
    if (subLed) {
      if (state.led.showRunning && state.led.activeShowId) {
        const sh = P.HYBRID_SHOWS.find(x => x.id === state.led.activeShowId);
        subLed.textContent = sh ? (cfg.lang === 'en' ? sh.en : sh.vi) : 'Show';
      } else {
        const m = P.LED_MODES.find(x => x.id === state.led.id);
        subLed.textContent = m ? (cfg.lang === 'en' ? m.en : m.vi) : `Mode 0x${state.led.id.toString(16).toUpperCase()}`;
      }
    }
    $('cardLed')?.classList.toggle('active', ledOn || state.led.showRunning);

    renderTimerUi();
  }

  // ================= ANALYTICS & CHART =================

  function renderAnalytics() {
    const ch = state.charger;
    const hasData = ch.peakV > 0 || state.chartPts.length > 0;
    const sag = ch.peakV > 0 && ch.minV < 90 ? Math.max(0, ch.peakV - ch.minV) : 0;

    $('anaPdRail').textContent = ch.rail > 0 ? `${ch.rail}V PD` : '--';
    $('anaSag').textContent = `${sag.toFixed(2)} V`;
    $('anaMaxW').textContent = `${ch.maxW} W`;
    $('anaVoltRange').textContent = ch.peakV > 0 && ch.minV < 90
      ? `${ch.peakV.toFixed(1)}V / ${ch.minV.toFixed(1)}V`
      : '--';

    const verdictEl = $('anaVerdict');
    if (verdictEl) {
      verdictEl.classList.remove('warn', 'bad');
      if (!hasData) {
        verdictEl.textContent = trKey('anaWaiting');
      } else if (state.pwr && state.mode !== 0x14 && state.pwrW <= 2) {
        verdictEl.classList.add('bad');
        verdictEl.textContent = tr('Cảnh báo: Công suất ≤ 2W, kiểm tra lại dây cáp hoặc củ sạc.', 'Warning: Power ≤ 2W, check cable or adapter.');
      } else if (sag >= cfg.sagWarnV) {
        verdictEl.classList.add('warn');
        verdictEl.textContent = tr(`Sụt áp ΔV = ${sag.toFixed(2)}V (≥ ${cfg.sagWarnV}V) — Nên dùng dây 3A/5A ngắn hơn.`, `Voltage sag ΔV = ${sag.toFixed(2)}V (≥ ${cfg.sagWarnV}V) — Use a better cable.`);
      } else if (ch.rail >= 9 && ch.maxW >= 18) {
        verdictEl.textContent = tr(`Nguồn ${ch.rail}V PD rất ổn định (ΔV ${sag.toFixed(2)}V, đỉnh ${ch.maxW}W).`, `Strong ${ch.rail}V PD supply (ΔV ${sag.toFixed(2)}V, peak ${ch.maxW}W).`);
      } else if (ch.rail === 5) {
        verdictEl.classList.add('warn');
        verdictEl.textContent = tr('Đang chạy nguồn 5V thường — dùng củ PD ≥ 27W để đạt tối đa.', 'Running on 5V rail — use a ≥27W PD charger for max cooling.');
      } else {
        verdictEl.textContent = tr(`Nguồn ${ch.rail || '--'}V ổn định (ΔV ${sag.toFixed(2)}V).`, `Stable ${ch.rail || '--'}V supply (ΔV ${sag.toFixed(2)}V).`);
      }
    }

    $('chartCount').textContent = tr(`${state.chartPts.length} mẫu`, `${state.chartPts.length} pts`);
    $('chartSyncTime').textContent = ch.lastSyncStr || '--:--:--';
    $('anaTempMinMax').textContent = ch.minT < 500
      ? `${ch.minT.toFixed(1)}° / ${ch.maxT.toFixed(1)}°C`
      : '--';
    const avgW = ch.samplesW > 0 ? (ch.sumW / ch.samplesW).toFixed(1) : '0.0';
    $('anaAvgW').textContent = `${avgW} W`;
  }

  let chartScrubIdx = -1;
  function drawTelemetryChart() {
    const canvas = $('telemetryChart');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round(rect.width);
    const H = Math.round(rect.height);
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const cs = getComputedStyle(document.documentElement);
    const borderCol = cs.getPropertyValue('--border').trim() || '#E5EAF1';
    const subCol = cs.getPropertyValue('--text-sub').trim() || '#64748B';

    const padL = 38;
    const padR = 34;
    const padT = 18;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const pts = state.chartPts;
    if (!pts.length) {
      ctx.fillStyle = subCol;
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tr('Chưa có dữ liệu biểu đồ', 'No telemetry data yet'), W / 2, H / 2);
      return;
    }

    // Tính dải nhiệt độ gọn không đè nhãn
    let minT = Infinity;
    let maxT = -Infinity;
    let maxW = 10;
    for (const pt of pts) {
      if (pt.temp < minT) minT = pt.temp;
      if (pt.temp > maxT) maxT = pt.temp;
      if (pt.w > maxW) maxW = pt.w;
    }
    minT = Math.floor((minT - 3) / 5) * 5;
    maxT = Math.ceil((maxT + 3) / 5) * 5;
    if (maxT - minT < 15) {
      const mid = (maxT + minT) / 2;
      minT = Math.floor((mid - 10) / 5) * 5;
      maxT = Math.ceil((mid + 10) / 5) * 5;
    }
    maxW = Math.ceil(Math.max(20, maxW + 4) / 10) * 10;

    // Lưới ngang + Nhãn trục trái (°C) và phải (W) — 4 mức đều không đè nhau
    const rows = 3;
    ctx.font = '600 10px -apple-system, BlinkMacSystemFont, sans-serif';
    for (let i = 0; i <= rows; i++) {
      const y = padT + (plotH * i) / rows;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();

      const tVal = Math.round(maxT - ((maxT - minT) * i) / rows);
      const wVal = Math.round(maxW - (maxW * i) / rows);
      ctx.fillStyle = '#18D964';
      ctx.textAlign = 'right';
      ctx.fillText(`${tVal}°C`, padL - 5, y + 3);
      ctx.fillStyle = '#F97316';
      ctx.textAlign = 'left';
      ctx.fillText(`${wVal}W`, padL + plotW + 5, y + 3);
    }

    const n = pts.length;
    const xAt = (idx) => (n === 1 ? padL + plotW / 2 : padL + (idx / (n - 1)) * plotW);
    const yTemp = (t) => padT + ((maxT - t) / (maxT - minT)) * plotH;
    const yPow = (w) => padT + ((maxW - w) / maxW) * plotH;

    // Đường công suất (cam)
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const x = xAt(idx);
      const y = yPow(pt.w);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Đường nhiệt độ (xanh lá neon)
    ctx.strokeStyle = '#18D964';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const x = xAt(idx);
      const y = yTemp(pt.temp);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Scrub crosshair
    if (chartScrubIdx >= 0 && chartScrubIdx < n) {
      const pt = pts[chartScrubIdx];
      const cx = xAt(chartScrubIdx);
      ctx.strokeStyle = subCol;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#18D964';
      ctx.beginPath();
      ctx.arc(cx, yTemp(pt.temp), 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(cx, yPow(pt.w), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function setupChartInteraction() {
    const box = $('chartBox');
    const tip = $('chartTooltip');
    if (!box || !tip) return;

    function updateScrub(clientX) {
      if (!state.chartPts.length) return;
      const rect = box.getBoundingClientRect();
      const padL = 38;
      const padR = 34;
      const rel = P.clamp((clientX - rect.left - padL) / Math.max(1, rect.width - padL - padR), 0, 1);
      chartScrubIdx = Math.round(rel * (state.chartPts.length - 1));
      const pt = state.chartPts[chartScrubIdx];
      tip.textContent = `${pt.tsStr} · ${pt.temp.toFixed(1)}°C · ${pt.w}W · ${pt.v.toFixed(1)}V`;
      tip.classList.remove('hidden');
      drawTelemetryChart();
    }

    function hideScrub() {
      chartScrubIdx = -1;
      tip.classList.add('hidden');
      drawTelemetryChart();
    }

    box.addEventListener('pointerdown', (e) => updateScrub(e.clientX));
    box.addEventListener('pointermove', (e) => {
      if (e.buttons > 0 || e.pointerType === 'touch') updateScrub(e.clientX);
    });
    box.addEventListener('pointerup', hideScrub);
    box.addEventListener('pointercancel', hideScrub);
    box.addEventListener('pointerleave', hideScrub);
  }

  // ================= CSV EXPORT =================

  function buildCsvText() {
    const rows = ['timestamp,time,temp_c,power_w,volt_v'];
    for (const pt of state.chartPts) {
      rows.push(`${new Date(pt.t).toISOString()},${pt.tsStr},${pt.temp.toFixed(1)},${pt.w},${pt.v.toFixed(1)}`);
    }
    return rows.join('\n');
  }

  async function copyCsv() {
    if (!state.chartPts.length) {
      showToast(tr('Chưa có dữ liệu để sao chép', 'No data to copy'));
      return;
    }
    const text = buildCsvText();
    try {
      await navigator.clipboard.writeText(text);
      showToast(tr('Đã sao chép CSV', 'CSV copied'));
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(tr('Đã sao chép CSV', 'CSV copied'));
    }
  }

  async function saveCsv() {
    if (!state.chartPts.length) {
      showToast(tr('Chưa có dữ liệu để xuất CSV', 'No data to export'));
      return;
    }
    const content = buildCsvText();
    const d = new Date();
    const filename = `kiri_th28_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.csv`;

    const native = window.KiriBle?.getNative?.();
    if (native && typeof native.shareCsv === 'function') {
      try {
        const res = await native.shareCsv({ content, filename, mode: 'save' });
        if (res?.saved) showToast(tr('Đã lưu tệp CSV thành công', 'CSV saved successfully'));
        else if (!res?.cancelled) showToast(tr('Không thể lưu CSV', 'Failed to save CSV'));
      } catch (err) {
        showToast(tr('Lỗi lưu CSV: ', 'CSV save error: ') + (err?.message || err));
      }
      return;
    }

    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(tr('Đã tải xuống CSV', 'CSV downloaded'));
  }

  // ================= SLEEP TIMER & SOFT STOP =================

  let timerTickInterval = null;

  function formatCountdown(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function clearJsSoftStop() {
    state.timer.softStopping = false;
    for (const id of state.timer.softStopTimers) clearTimeout(id);
    state.timer.softStopTimers = [];
  }

  function startSoftStop() {
    // Tránh chạy chồng Soft Stop nếu Native đã nhận xử lý hẹn giờ
    if (state.timer.nativeHandling || state.timer.softStopping) return;
    clearJsSoftStop();
    state.timer.softStopping = true;

    const curPct = estimatePowerPct();
    const steps = cfg.softStop && state.pwr ? P.computeSoftStopSteps(curPct) : [];
    let delay = 0;

    steps.forEach((lvl) => {
      const tid = setTimeout(() => {
        if (!state.timer.softStopping) return;
        window.KiriBle?.sendPacket?.(0xB6, [lvl], { tag: 'soft_stop', priority: true });
      }, delay);
      state.timer.softStopTimers.push(tid);
      delay += 2600;
    });

    const endTid = setTimeout(() => {
      state.timer.softStopping = false;
      window.KiriLed?.stopShow?.(false);
      window.KiriBle?.sendPacket?.(0xB4, [0x00], { tag: 'timer_off', priority: true });
      window.KiriBle?.pollSoon?.('b1');
      showToast(tr('Hẹn giờ kết thúc — Đã tắt sò lạnh', 'Sleep timer finished — Cooler turned OFF'), 3200);
    }, delay);
    state.timer.softStopTimers.push(endTid);
  }

  async function startSleepTimer(minutes) {
    const mins = P.clamp(Math.round(Number(minutes)), 1, 480);
    const endAtMs = Date.now() + mins * 60000;
    clearJsSoftStop();
    state.timer.endAtMs = endAtMs;
    state.timer.nativeHandling = false;

    const native = window.KiriBle?.getNative?.();
    if (native && typeof native.scheduleSleepTimer === 'function' && !state.demo) {
      try {
        await native.scheduleSleepTimer({ endAtMs, softStop: cfg.softStop });
      } catch (err) {
        addLog('scheduleSleepTimer err: ' + (err?.message || err));
      }
    }

    ensureTimerTick();
    renderTimerUi();
    showToast(tr(`Đã hẹn tắt sau ${mins} phút`, `Sleep timer set for ${mins} min`));
    closeSheet('timerSheet');
  }

  async function cancelSleepTimer() {
    clearJsSoftStop();
    state.timer.endAtMs = 0;
    state.timer.nativeHandling = false;
    const native = window.KiriBle?.getNative?.();
    if (native && typeof native.cancelSleepTimer === 'function') {
      try {
        await native.cancelSleepTimer();
      } catch (_) {}
    }
    renderTimerUi();
    showToast(tr('Đã hủy hẹn giờ', 'Sleep timer cancelled'));
  }

  function ensureTimerTick() {
    if (timerTickInterval) return;
    timerTickInterval = setInterval(() => {
      if (!state.timer.endAtMs) {
        clearInterval(timerTickInterval);
        timerTickInterval = null;
        return;
      }
      const rem = state.timer.endAtMs - Date.now();
      if (rem <= 0) {
        state.timer.endAtMs = 0;
        clearInterval(timerTickInterval);
        timerTickInterval = null;
        renderTimerUi();
        // Nếu Native đang quản lý báo thức, đợi Native (chỉ chạy JS fallback trong Demo hoặc web thuần)
        const hasNative = Boolean(window.KiriBle?.getNative?.()) && !state.demo;
        if (!hasNative && !state.timer.nativeHandling) {
          startSoftStop();
        }
        return;
      }
      renderTimerUi();
    }, 1000);
  }

  function renderTimerUi() {
    const active = state.timer.endAtMs > Date.now();
    const remStr = active ? formatCountdown(state.timer.endAtMs - Date.now()) : '';

    const heroPill = $('heroTimerPill');
    const heroTxt = $('heroTimerText');
    if (heroPill && heroTxt) {
      heroPill.classList.toggle('hidden', !active);
      if (active) heroTxt.textContent = tr(`Tắt sau ${remStr}`, `Off in ${remStr}`);
    }

    const cardTimer = $('cardTimer');
    const subTimer = $('subTimer');
    if (cardTimer) cardTimer.classList.toggle('active', active);
    if (subTimer) subTimer.textContent = active ? remStr : trKey('timerOff');

    const activeBox = $('timerActiveBox');
    const big = $('timerRemainBig');
    if (activeBox && big) {
      activeBox.classList.toggle('hidden', !active);
      if (active) big.textContent = tr(`Còn lại: ${remStr}`, `Remaining: ${remStr}`);
    }
  }

  // ================= COOLER ACTIONS & AFK =================

  function requireConnected() {
    if (state.bleState === 'connected' || state.demo) return true;
    showToast(tr('Chưa kết nối sò lạnh', 'Cooler not connected'));
    window.KiriBle?.openBleSheet?.();
    return false;
  }

  function haptic(style = 'light') {
    try {
      const n = window.KiriBle?.getNative?.();
      if (n && typeof n.haptic === 'function') {
        n.haptic({ style });
        return;
      }
      if (navigator.vibrate) {
        navigator.vibrate(style === 'heavy' ? 35 : style === 'medium' ? 22 : 12);
      }
    } catch (_) {}
  }

  function togglePower() {
    if (!requireConnected()) return;
    const next = state.pwr ? 0 : 1;
    window.KiriBle?.sendPacket?.(0xB4, [next], { tag: 'pwr', priority: true });
    state.pwr = next === 1;
    renderDashboard();
    window.KiriBle?.pollSoon?.('b1');
  }

  function setCoolingMode(modeByte) {
    if (!requireConnected()) return;
    if (!state.pwr) {
      window.KiriBle?.sendPacket?.(0xB4, [1], { tag: 'pwr', priority: true });
      state.pwr = true;
    }
    window.KiriBle?.sendPacket?.(0xB5, [modeByte], { tag: 'mode' });
    state.mode = modeByte;
    if (state.afkLevel === 2 && modeByte !== 0x11) {
      state.afkLevel = 1;
      state.afkActive = true;
      window.KiriBle?.syncConfigToNative?.();
    }
    renderDashboard();
    window.KiriBle?.pollSoon?.('b1');
  }

  function setCustomCoolingLevel(pct) {
    if (!requireConnected()) return;
    const lvl = P.clamp(Math.round(pct), 0, 100);
    if (!state.pwr) {
      window.KiriBle?.sendPacket?.(0xB4, [1], { tag: 'pwr', priority: true });
      state.pwr = true;
    }
    window.KiriBle?.sendPacket?.(0xB6, [lvl], { tag: 'lvl', coalesce: true });
    state.mode = 0x15;
    state.level = lvl;
    if (state.afkLevel === 2) {
      state.afkLevel = 1;
      state.afkActive = true;
      window.KiriBle?.syncConfigToNative?.();
    }
    renderDashboard();
  }

  async function toggleAfkMode() {
    if (!requireConnected()) return;
    const curLvl = Number(state.afkLevel || (state.afkActive ? 1 : 0));

    if (curLvl === 0) {
      // Cấp 1 (Game / Êm): Tắt LED + dừng Show + bảo vệ lỏng cáp nền, giữ nguyên mức làm mát hiện tại
      if (state.led.b0 > 0) state.led.lastB0On = state.led.b0;
      state.afkSnapshot = {
        mode: state.mode,
        level: state.level,
        ledId: state.led.id,
        b0: state.led.lastB0On || 90,
        b2: state.led.b2,
        rgb: [...state.led.rgb],
        alertEnabled: cfg.alertEnabled,
        looseCableAlert: cfg.looseCableAlert,
        antiSleepEnabled: cfg.antiSleepEnabled
      };
      state.afkLevel = 1;
      state.afkActive = true;
      cfg.alertEnabled = true;
      cfg.looseCableAlert = true;
      saveCfg();
      syncSettingsInputsFromCfg();

      await window.KiriLed?.stopShow?.(false);
      state.led.b0 = 0;
      window.KiriLed?.sendLedCommand?.({ id: 0, b0: 0, b2: state.led.b2, rgb: state.led.rgb, silent: true });
      window.KiriBle?.syncConfigToNative?.();
      showToast(tr('AFK Cấp 1 (Game): Tắt LED · Giữ mức mát · Bảo vệ nền', 'AFK Level 1 (Game): LED off + BG guard'), 2600);
    } else if (curLvl === 1) {
      // Cấp 2 (AFK Sâu / Qua đêm): Tắt LED + ép hạ về L1 (0x11) + bảo vệ 4 lớp + bật Anti-Sleep
      state.afkLevel = 2;
      state.afkActive = true;
      cfg.alertEnabled = true;
      cfg.looseCableAlert = true;
      cfg.antiSleepEnabled = true;
      state.antiSleep.enabled = true;
      saveCfg();
      syncSettingsInputsFromCfg();

      setCoolingMode(0x11);
      window.KiriBle?.setAntiSleepEnabled?.(true);
      window.KiriBle?.syncConfigToNative?.();
      showToast(tr('AFK Cấp 2 (Sâu): Ép L1 · Tắt LED · Bật Chống ngủ quên', 'AFK Level 2 (Deep): L1 + Anti-Sleep ON'), 2800);
    } else {
      // Tắt AFK -> khôi phục snapshot
      const snap = state.afkSnapshot;
      state.afkLevel = 0;
      state.afkActive = false;
      state.afkSnapshot = null;
      if (snap) {
        cfg.alertEnabled = snap.alertEnabled;
        cfg.looseCableAlert = snap.looseCableAlert;
        if (snap.antiSleepEnabled !== undefined) {
          cfg.antiSleepEnabled = snap.antiSleepEnabled;
          state.antiSleep.enabled = snap.antiSleepEnabled;
          window.KiriBle?.setAntiSleepEnabled?.(snap.antiSleepEnabled);
        }
        saveCfg();
        syncSettingsInputsFromCfg();
        const restoreB0 = snap.b0 > 0 ? snap.b0 : (state.led.lastB0On || 90);
        state.led.b0 = restoreB0;
        window.KiriLed?.sendLedCommand?.({
          id: snap.ledId || 6,
          b0: restoreB0,
          b2: snap.b2,
          rgb: snap.rgb,
          silent: true
        });
        if (snap.mode === 0x15) setCustomCoolingLevel(snap.level);
        else setCoolingMode(snap.mode || 0x12);
      }
      window.KiriBle?.syncConfigToNative?.();
      showToast(tr('Đã tắt chế độ Game / AFK', 'Game / AFK disabled'));
    }
    renderDashboard();
  }

  // ================= ANTI-SLEEP UI =================

  let antiSleepTickTimer = null;

  function formatMmSs(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderAntiSleepUi() {
    const banner = $('antiSleepBanner');
    const txt = $('antiSleepBannerText');
    const btnSnooze = $('btnAntiSleepSnooze');
    const btnResume = $('btnAntiSleepResume');
    const st = state.antiSleep?.state || 'IDLE';
    const remMs = Math.max(0, (state.antiSleep?.targetMs || 0) - Date.now());

    if (banner && txt) {
      if (st === 'WARN_PENDING') {
        banner.classList.remove('hidden');
        banner.classList.add('warn');
        txt.textContent = tr(
          `Chống ngủ quên: Sò chạy 90p · Hạ L1 sau ${formatMmSs(remMs)}`,
          `Anti-Sleep: 90m active · Step to L1 in ${formatMmSs(remMs)}`
        );
        btnSnooze?.classList.remove('hidden');
        btnResume?.classList.add('hidden');
      } else if (st === 'STEPPED_DOWN') {
        banner.classList.remove('hidden');
        banner.classList.remove('warn');
        txt.textContent = tr(
          `Chống ngủ quên: Đã hạ L1 · Tự tắt sau ${formatMmSs(remMs)}`,
          `Anti-Sleep: Stepped to L1 · Auto OFF in ${formatMmSs(remMs)}`
        );
        btnSnooze?.classList.add('hidden');
        btnResume?.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }
    }

    if (st === 'WARN_PENDING' || st === 'STEPPED_DOWN') {
      if (!antiSleepTickTimer) {
        antiSleepTickTimer = setInterval(() => {
          const cur = state.antiSleep?.state || 'IDLE';
          if (cur !== 'WARN_PENDING' && cur !== 'STEPPED_DOWN') {
            clearInterval(antiSleepTickTimer);
            antiSleepTickTimer = null;
            return;
          }
          renderAntiSleepUi();
        }, 1000);
      }
    } else if (antiSleepTickTimer) {
      clearInterval(antiSleepTickTimer);
      antiSleepTickTimer = null;
    }
  }

  function onNativeAntiSleepEvent(ev) {
    if (!ev) return;
    if (ev.enabled !== undefined) {
      state.antiSleep.enabled = Boolean(ev.enabled);
      cfg.antiSleepEnabled = state.antiSleep.enabled;
      saveCfg();
      syncSettingsInputsFromCfg();
    }
    if (ev.state) state.antiSleep.state = ev.state;
    if (ev.targetMs !== undefined) state.antiSleep.targetMs = Number(ev.targetMs || 0);
    if (ev.prevMode !== undefined) state.antiSleep.prevMode = Number(ev.prevMode || 0x11);
    renderAntiSleepUi();
  }

  // ================= DEMO SIMULATION =================

  let demoInterval = null;
  function toggleDemo(forceVal) {
    const next = typeof forceVal === 'boolean' ? forceVal : !state.demo;
    if (next === state.demo) return;
    if (next) {
      if (state.bleState === 'connected') {
        window.KiriBle?.disconnectBle?.();
      }
      state.demo = true;
      state.name = 'Kiri TH28 (Demo)';
      state.pwr = true;
      state.mode = 0x12;
      state.level = 65;
      state.temp = 19.5;
      state.volt = 12.1;
      state.pwrW = 24;
      syncSettingsInputsFromCfg();
      emitDemoFrame();
      demoInterval = setInterval(emitDemoFrame, 2000);
      showToast(tr('Đã bật chế độ Demo mô phỏng', 'Demo mode enabled'));
    } else {
      state.demo = false;
      clearInterval(demoInterval);
      demoInterval = null;
      window.KiriBle?.cleanupOnDisconnect?.();
      syncSettingsInputsFromCfg();
      showToast(tr('Đã tắt chế độ Demo', 'Demo mode disabled'));
    }
    renderDashboard();
  }

  function emitDemoFrame() {
    if (!state.demo) return;
    const turboOn = isTurboActive();
    const targetTemp = !state.pwr ? 27.0
      : turboOn ? 2.0
      : state.mode === 0x13 ? 4.5
      : state.mode === 0x14 ? 11.0
      : state.mode === 0x15 ? (26 - state.level * 0.22)
      : state.mode === 0x12 ? 12.0 : 18.0;
    const curT = state.temp === null ? 24.0 : state.temp;
    const nextT = +(curT + (targetTemp - curT) * 0.18 + (Math.random() - 0.5) * 0.3).toFixed(1);
    const targetW = !state.pwr ? 0
      : turboOn ? MODE_DEMO_WATTS.turbo
      : state.mode === 0x13 ? MODE_DEMO_WATTS[0x13]
      : state.mode === 0x14 ? Math.round(14 + Math.random() * 10)
      : state.mode === 0x15 ? Math.round(state.level * 0.37)
      : state.mode === 0x12 ? MODE_DEMO_WATTS[0x12] : MODE_DEMO_WATTS[0x11];
    const nextV = +(12.2 - targetW * 0.008 + (Math.random() - 0.5) * 0.06).toFixed(1);

    const rawTemp = cfg.tempEncoding === 'int8'
      ? (Math.round(nextT) & 0xFF)
      : P.clamp(Math.round(nextT + 64), 0, 255);
    const pl = [0x01, 0x01, 0x00, 0x01, 0x00, state.pwr ? 1 : 0, state.mode, rawTemp, state.level, Math.round(nextV * 10), 0x00, targetW];
    const pkt = P.buildPacket(0xB1, pl.slice(4), { devId: state.activeDevId });
    const decoded = P.decodeB1Packet(pkt, { tempEncoding: cfg.tempEncoding, tempCal: cfg.tempCal });
    onB1Decoded(decoded, pkt);
  }

  // ================= SETTINGS & DEV MODE =================

  function syncSettingsInputsFromCfg() {
    if ($('setLang')) $('setLang').value = cfg.lang;
    if ($('setTheme')) $('setTheme').value = cfg.theme;
    $('setOled')?.classList.toggle('on', Boolean(cfg.oled));
    $('setDemoToggle')?.classList.toggle('on', Boolean(state.demo));
    if ($('setOrd')) $('setOrd').value = cfg.ord;
    $('setAlertEnabled')?.classList.toggle('on', Boolean(cfg.alertEnabled));
    if ($('setOverheatC')) $('setOverheatC').value = String(cfg.overheatC);
    $('setOverheatCut')?.classList.toggle('on', Boolean(cfg.overheatCut));
    if ($('setFreezeC')) $('setFreezeC').value = String(cfg.freezeC);
    if ($('setLowVolt')) $('setLowVolt').value = String(cfg.lowVolt);
    if ($('setSagWarnV')) $('setSagWarnV').value = String(cfg.sagWarnV);
    $('setLooseCableAlert')?.classList.toggle('on', Boolean(cfg.looseCableAlert));
    $('setAutoReconn')?.classList.toggle('on', Boolean(cfg.autoReconn));
    if ($('setTxWriteMode')) $('setTxWriteMode').value = cfg.txWriteMode;
    if ($('setTempEncoding')) $('setTempEncoding').value = cfg.tempEncoding;
    if ($('setTempCal')) $('setTempCal').value = String(cfg.tempCal);
    $('setSoftStop')?.classList.toggle('on', Boolean(cfg.softStop));
    $('setAntiSleepEnabled')?.classList.toggle('on', cfg.antiSleepEnabled !== false);
    $('setAntiSleepTimer')?.classList.toggle('on', cfg.antiSleepEnabled !== false);
    $('setPowerReactive')?.classList.toggle('on', Boolean(cfg.powerReactiveOn));
    $('setNoStrobe')?.classList.toggle('on', Boolean(cfg.noStrobe));
    const safeShowSpeed = Number.isFinite(Number(cfg.showSpeed)) && Number(cfg.showSpeed) > 0
      ? Number(cfg.showSpeed)
      : 1.0;
    if ($('showSpeedSlider')) $('showSpeedSlider').value = String(Math.round(safeShowSpeed * 100));
    if ($('showSpeedVal')) $('showSpeedVal').textContent = `${safeShowSpeed.toFixed(1)}x`;
    if ($('appVersionText')) $('appVersionText').textContent = `v${APP_VERSION}`;
    if ($('devSvc')) $('devSvc').value = cfg.svc;
    if ($('devWrt')) $('devWrt').value = cfg.wrt;
    if ($('devNtf')) $('devNtf').value = cfg.ntf;
    if ($('devIdInput')) $('devIdInput').value = state.activeDevId || cfg.devId;
    $('devPanel')?.classList.toggle('hidden', !cfg.devMode);
    if (!cfg.devMode) $('b1QuickDebug')?.classList.add('hidden');
  }

  function onSettingChange(key, value) {
    if (key === 'svc' || key === 'wrt' || key === 'ntf') {
      cfg[key] = P.normalizeUuid(value) || DEFAULT_CFG[key];
    } else if (key === 'devId') {
      const hex = String(value || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
      if (hex.length === 12) {
        cfg.devId = hex;
        state.activeDevId = hex;
      }
    } else {
      cfg[key] = value;
    }
    saveCfg();
    window.KiriBle?.syncConfigToNative?.();
  }

  function renderDevTelemetry() {
    if (!cfg.devMode) return;
    if ($('devTxRx')) $('devTxRx').textContent = `${state.stats.tx} / ${state.stats.rx}`;
    if ($('devRttErr')) $('devRttErr').textContent = `${state.stats.rttMs}ms / ${state.stats.err}`;
    const tb = $('b1TableBody');
    if (tb && state.lastB1Raw && state.lastB1Raw.length >= 22) {
      const h = (a, b) => P.bytesToHex(state.lastB1Raw.slice(a, b), ' ').toUpperCase();
      tb.innerHTML = `<tr><td>HEX</td><td>${h(0, 6)}</td><td>${h(6, 12)}</td><td>${h(12, 18)}</td><td>${h(18, 22)}</td></tr>`;
    }
  }

  async function checkForUpdates() {
    const st = $('updateStatus');
    if (st) st.textContent = tr('Đang kiểm tra...', 'Checking...');
    try {
      const resp = await fetch(REPO_API_LATEST, { headers: { Accept: 'application/vnd.github+json' } });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const tag = String(data.tag_name || '').trim();
      if (tag && P.isNewerVersion(tag, APP_VERSION)) {
        if (st) st.textContent = tr(`Có bản mới ${tag}!`, `Update available: ${tag}`);
        showToast(tr(`Có bản cập nhật mới ${tag}`, `New version ${tag} available`), 3500);
        if (data.html_url) window.open(data.html_url, '_blank', 'noopener');
      } else {
        if (st) st.textContent = tr(`Đang ở bản mới nhất (v${APP_VERSION})`, `Up to date (v${APP_VERSION})`);
        showToast(tr('Bạn đang dùng bản mới nhất', 'You are on the latest version'));
      }
    } catch (err) {
      if (st) st.textContent = tr('Không kiểm tra được (kiểm tra mạng)', 'Unable to check (offline)');
      addLog('Update check failed: ' + (err?.message || err));
    }
  }

  // ================= EVENT BINDING =================

  function bindCoreEvents() {
    // Topbar & Navigation
    $('btnBleTrigger')?.addEventListener('click', () => window.KiriBle?.openBleSheet?.());
    $('heroConnPill')?.addEventListener('click', () => window.KiriBle?.openBleSheet?.());
    $('heroTimerPill')?.addEventListener('click', () => openSheet('timerSheet'));
    $('btnMenuOpen')?.addEventListener('click', () => {
      setView('menu');
      setMenuTab(state.menuTab);
    });
    $('btnMenuBack')?.addEventListener('click', () => setView('home'));
    $('btnLedBack')?.addEventListener('click', () => setView('home'));
    $('tabBtnAnalytics')?.addEventListener('click', () => setMenuTab('analytics'));
    $('tabBtnSettings')?.addEventListener('click', () => setMenuTab('settings'));
    $('btnDismissAlert')?.addEventListener('click', clearSafetyBanner);

    // 4-Col Bar
    $('btnColVolt')?.addEventListener('click', () => { setView('menu'); setMenuTab('analytics'); });
    $('btnColPower')?.addEventListener('click', () => { setView('menu'); setMenuTab('analytics'); });
    $('pwrToggleBtn')?.addEventListener('click', () => {
      haptic('medium');
      togglePower();
    });

    // Quick Mode Strip (L1 / L2 / L3)
    document.querySelectorAll('[data-quick-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = parseInt(btn.getAttribute('data-quick-mode'), 16);
        haptic('light');
        setCoolingMode(m);
      });
    });

    const openPerfSheet = () => {
      if ($('customLevelSlider')) $('customLevelSlider').value = String(state.level);
      if ($('customLevelVal')) $('customLevelVal').textContent = `${state.level}%`;
      renderDashboard();
      openSheet('perfSheet');
    };

    // Feature Grid
    $('cardPerf')?.addEventListener('click', openPerfSheet);
    $('cardPerf')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPerfSheet();
      }
    });
    $('btnPerfDetail')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openPerfSheet();
    });
    $('cardLed')?.addEventListener('click', () => setView('led'));
    $('cardTurbo')?.addEventListener('click', () => {
      haptic('heavy');
      setCustomCoolingLevel(100);
      closeSheet('perfSheet');
    });
    $('cardAi')?.addEventListener('click', () => {
      haptic('light');
      setCoolingMode(0x14);
      closeSheet('perfSheet');
    });
    $('cardAfk')?.addEventListener('click', () => {
      toggleAfkMode();
      closeSheet('perfSheet');
    });
    $('cardTimer')?.addEventListener('click', () => {
      window.KiriBle?.refreshBgPermissionsUi?.();
      openSheet('timerSheet');
    });

    // Perf Sheet
    $('btnClosePerfSheet')?.addEventListener('click', () => closeSheet('perfSheet'));
    $('perfSheet')?.addEventListener('click', (e) => { if (e.target.id === 'perfSheet') closeSheet('perfSheet'); });
    document.querySelectorAll('[data-mode-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = parseInt(btn.getAttribute('data-mode-pick'), 16);
        haptic('light');
        setCoolingMode(m);
        closeSheet('perfSheet');
      });
    });

    let lvlDebounce = null;
    $('customLevelSlider')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if ($('customLevelVal')) $('customLevelVal').textContent = `${v}%`;
      clearTimeout(lvlDebounce);
      lvlDebounce = setTimeout(() => setCustomCoolingLevel(v), 75);
    });

    // Timer Sheet
    $('btnCloseTimerSheet')?.addEventListener('click', () => closeSheet('timerSheet'));
    $('timerSheet')?.addEventListener('click', (e) => { if (e.target.id === 'timerSheet') closeSheet('timerSheet'); });
    document.querySelectorAll('[data-timer-min]').forEach((btn) => {
      btn.addEventListener('click', () => startSleepTimer(Number(btn.getAttribute('data-timer-min'))));
    });
    $('btnStartCustomTimer')?.addEventListener('click', () => {
      startSleepTimer(Number($('timerCustomInput')?.value || 30));
    });
    $('btnCancelTimer')?.addEventListener('click', cancelSleepTimer);
    $('setSoftStop')?.addEventListener('click', () => {
      onSettingChange('softStop', !cfg.softStop);
      syncSettingsInputsFromCfg();
    });
    const toggleAntiSleepCfg = () => {
      const next = !(cfg.antiSleepEnabled !== false);
      onSettingChange('antiSleepEnabled', next);
      state.antiSleep.enabled = next;
      syncSettingsInputsFromCfg();
      window.KiriBle?.setAntiSleepEnabled?.(next);
      showToast(next
        ? tr('Đã bật Chống ngủ quên (90p)', 'Anti-Sleep enabled (90m)')
        : tr('Đã tắt Chống ngủ quên', 'Anti-Sleep disabled'));
    };
    $('setAntiSleepEnabled')?.addEventListener('click', toggleAntiSleepCfg);
    $('setAntiSleepTimer')?.addEventListener('click', toggleAntiSleepCfg);
    $('btnAntiSleepSnooze')?.addEventListener('click', () => {
      haptic('light');
      window.KiriBle?.antiSleepSnooze?.();
      showToast(tr('Đã gia hạn thêm 60 phút', 'Snoozed for +60 minutes'));
    });
    $('btnAntiSleepResume')?.addEventListener('click', () => {
      haptic('medium');
      window.KiriBle?.antiSleepResume?.();
      showToast(tr('Đã khôi phục chế độ làm mát trước đó', 'Previous cooling mode restored'));
    });
    $('btnAntiSleepConfirm')?.addEventListener('click', () => {
      haptic('heavy');
      window.KiriBle?.antiSleepConfirm?.();
      showToast(tr('Đang tắt sò an toàn...', 'Turning cooler OFF safely...'));
    });
    $('timerBatBadge')?.addEventListener('click', () => window.KiriBle?.requestBatteryOpt?.());
    $('timerAlarmBadge')?.addEventListener('click', () => window.KiriBle?.openExactAlarmSettings?.());

    // Analytics & CSV
    $('btnResetSession')?.addEventListener('click', () => {
      resetChargerSession();
      showToast(tr('Đã đặt lại phiên phân tích', 'Analytics session reset'));
    });
    $('btnCopyCsv')?.addEventListener('click', copyCsv);
    $('btnSaveCsv')?.addEventListener('click', saveCsv);
    setupChartInteraction();

    // Settings
    $('setLang')?.addEventListener('change', (e) => {
      onSettingChange('lang', e.target.value);
      applyI18n();
    });
    $('setTheme')?.addEventListener('change', (e) => {
      onSettingChange('theme', e.target.value);
      applyTheme();
    });
    $('setOled')?.addEventListener('click', () => {
      onSettingChange('oled', !cfg.oled);
      syncSettingsInputsFromCfg();
      applyTheme();
    });
    $('setDemoToggle')?.addEventListener('click', () => toggleDemo());
    $('setOrd')?.addEventListener('change', (e) => {
      onSettingChange('ord', e.target.value);
      window.KiriLed?.sendLedCommand?.({ silent: true });
    });
    $('setAlertEnabled')?.addEventListener('click', () => {
      onSettingChange('alertEnabled', !cfg.alertEnabled);
      syncSettingsInputsFromCfg();
    });
    $('setOverheatCut')?.addEventListener('click', () => {
      onSettingChange('overheatCut', !cfg.overheatCut);
      syncSettingsInputsFromCfg();
    });
    $('setLooseCableAlert')?.addEventListener('click', () => {
      onSettingChange('looseCableAlert', !cfg.looseCableAlert);
      syncSettingsInputsFromCfg();
    });
    $('setOverheatC')?.addEventListener('change', (e) => {
      const v = P.clamp(P.parseLocaleNumber(e.target.value, 38), 25, 70);
      onSettingChange('overheatC', v);
      e.target.value = String(v);
    });
    $('setFreezeC')?.addEventListener('change', (e) => {
      const v = P.clamp(P.parseLocaleNumber(e.target.value, -5), -20, 15);
      onSettingChange('freezeC', v);
      e.target.value = String(v);
    });
    $('setLowVolt')?.addEventListener('change', (e) => {
      const v = P.clamp(P.parseLocaleNumber(e.target.value, 4.5), 3.0, 12.0);
      onSettingChange('lowVolt', v);
      e.target.value = String(v);
    });
    $('setSagWarnV')?.addEventListener('change', (e) => {
      const v = P.clamp(P.parseLocaleNumber(e.target.value, 0.6), 0.1, 3.0);
      onSettingChange('sagWarnV', v);
      e.target.value = String(v);
      renderAnalytics();
    });
    $('setTempCal')?.addEventListener('change', (e) => {
      const v = P.clamp(P.parseLocaleNumber(e.target.value, 0), -15, 15);
      onSettingChange('tempCal', v);
      e.target.value = String(v);
    });
    $('setAutoReconn')?.addEventListener('click', () => {
      onSettingChange('autoReconn', !cfg.autoReconn);
      syncSettingsInputsFromCfg();
    });
    $('setTxWriteMode')?.addEventListener('change', (e) => onSettingChange('txWriteMode', e.target.value));
    $('setTempEncoding')?.addEventListener('change', (e) => onSettingChange('tempEncoding', e.target.value));
    $('btnBatteryOpt')?.addEventListener('click', () => window.KiriBle?.requestBatteryOpt?.());
    $('btnExactAlarm')?.addEventListener('click', () => window.KiriBle?.openExactAlarmSettings?.());
    $('btnCheckUpdate')?.addEventListener('click', checkForUpdates);

    // Hidden 5-tap Dev Mode trigger on Version Row
    let tapCount = 0;
    let tapTimer = null;
    $('versionTapRow')?.addEventListener('click', () => {
      tapCount++;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => { tapCount = 0; }, 1600);
      if (tapCount >= 5) {
        tapCount = 0;
        onSettingChange('devMode', !cfg.devMode);
        syncSettingsInputsFromCfg();
        if (cfg.devMode) {
          renderDevTelemetry();
          window.KiriBle?.loadCrashLog?.();
          showToast('Developer Mode ON');
        } else {
          showToast('Developer Mode OFF');
        }
      }
    });

    $('btnHideDev')?.addEventListener('click', () => {
      onSettingChange('devMode', false);
      syncSettingsInputsFromCfg();
    });
    $('btnSaveDevCfg')?.addEventListener('click', () => {
      onSettingChange('svc', $('devSvc')?.value || DEFAULT_CFG.svc);
      onSettingChange('wrt', $('devWrt')?.value || DEFAULT_CFG.wrt);
      onSettingChange('ntf', $('devNtf')?.value || DEFAULT_CFG.ntf);
      onSettingChange('devId', $('devIdInput')?.value || DEFAULT_CFG.devId);
      syncSettingsInputsFromCfg();
      showToast(tr('Đã lưu & đồng bộ cấu hình BLE', 'BLE config saved & synced'));
    });
    $('btnSendCustomHex')?.addEventListener('click', () => {
      const hex = $('devHexInput')?.value || '';
      window.KiriBle?.sendCustomHex?.(hex);
    });
    $('btnLoadCrashLog')?.addEventListener('click', () => window.KiriBle?.loadCrashLog?.());
    $('btnClearCrashLog')?.addEventListener('click', () => window.KiriBle?.clearCrashLog?.());
  }

  window.tr = tr;
  window.trKey = trKey;

  window.KiriApp = {
    APP_VERSION,
    cfg,
    state,
    $,
    tr,
    trKey,
    saveCfg,
    showToast,
    addLog,
    applyI18n,
    applyTheme,
    setView,
    setMenuTab,
    openSheet,
    closeSheet,
    onB1Decoded,
    renderDashboard,
    renderAnalytics,
    drawTelemetryChart,
    renderTimerUi,
    renderAntiSleepUi,
    onNativeAntiSleepEvent,
    toggleAfkMode,
    renderDevTelemetry,
    syncSettingsInputsFromCfg,
    onSettingChange,
    resetSafetyStreaks,
    resetChargerSession,
    showSafetyBanner,
    clearSafetyBanner,
    startSoftStop,
    clearJsSoftStop,
    ensureTimerTick,
    requireConnected,
    haptic,
    toggleDemo,
    handleBackPress
  };

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    syncSettingsInputsFromCfg();
    bindCoreEvents();
    applyI18n();
    window.KiriLed?.initLedUi?.();
    window.KiriBle?.initBleBridge?.();
  });
})();
// Kiri TH28 Pro Max
