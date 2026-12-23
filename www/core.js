/* =====================================================================
   KIRI TH28 PRO MAX — core.js (v1.0.3 · [XuanKhanh])
   Cấu hình, tiện ích, giao diện, vận hành lạnh, Soft Stop,
   Hẹn giờ tắt bền bỉ (localStorage + Web Worker + xác nhận B1 + Native hook),
   Preset, bảng B1, biểu đồ, 4 lớp bảo vệ, phiên chơi & khởi tạo app.
   ===================================================================== */

const APP_VERSION = '1.0.4';


const DEFAULT_CFG = {
  svc: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  wrt: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  ntf: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
  devId: [0x0A, 0x03, 0x00, 0x00, 0x27, 0x96],
  txWriteMode: 'writeWithoutResponse',
  pollCmdB1: 0xB1, pollExtB1: [],
  pollCmdB9: 0xB9, pollExtB9: [],
  ord: 'RGB', ramp: true, autoReconn: true, scanAll: true,
  modeLedSync: true, bgLedShow: true, theme: 'auto', lang: 'vi',
  alert: false, thHot: 20, thCold: -15, beep: true,
  voltGuard: true, voltAutoDrop: false,
  softStop: true, fanGuard: true, fanAutoCut: true,
  githubRepo: 'khanh33asd-ops/kiri-th28-apk'
};

const VALID_CMDS = new Set([0xB1, 0xB4, 0xB5, 0xB6, 0xB7, 0xB9]);
const MODE_NAME = { 0x11: 'L1', 0x12: 'L2', 0x13: 'L3', 0x14: 'AI', 0x15: 'Tùy chỉnh' };

const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v) || 0)));
const $ = id => document.getElementById(id);
const h2 = v => (v & 0xFF).toString(16).padStart(2, '0').toUpperCase();
const toHex = a => Array.from(a).map(h2).join(' ');
const toHexSpace = a => Array.from(a).map(v => (v & 0xFF).toString(16).padStart(2, '0')).join(' ');
const toHexCompact = a => Array.from(a).map(v => (v & 0xFF).toString(16).padStart(2, '0')).join('');
const rgbHex = a => '#' + a.map(h2).join('');
const ordCol = ([r, g, b], o) => o === 'GRB' ? [g, r, b] : o === 'BGR' ? [b, g, r] : o === 'RBG' ? [r, b, g] : [r, g, b];
const unOrdCol = ([c0, c1, c2], o) => o === 'GRB' ? [c1, c0, c2] : o === 'BGR' ? [c2, c1, c0] : o === 'RBG' ? [c0, c2, c1] : [c0, c1, c2];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const escHtml = s => String(s).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

window.haptic = (ms = 12) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {} };

// ================= HOOK NATIVE ANDROID (AN TOÀN KHI KHÔNG CÓ) =================
function nativeScheduleSleepTimer(endAtMs, mins) {
  try {
    if (typeof window.KiriAndroid?.scheduleSleepTimer === 'function') {
      window.KiriAndroid.scheduleSleepTimer(Number(endAtMs), Number(mins || 0));
    }
  } catch (_) {}
}
function nativeCancelSleepTimer() {
   function nativeIsIgnoringBattery() {
  try {
    if (typeof window.KiriAndroid?.isIgnoringBatteryOptimizations === 'function') {
      return !!window.KiriAndroid.isIgnoringBatteryOptimizations();
    }
  } catch (_) {}
  return null;
}
function nativeRequestBatteryExemption() {
  try {
    if (typeof window.KiriAndroid?.requestBatteryOptimizationExemption === 'function') {
      window.KiriAndroid.requestBatteryOptimizationExemption();
      return true;
    }
  } catch (_) {}
  return false;
}
window.openBatteryOptSettings = () => {
  if (nativeIsIgnoringBattery() === true) {
    toast(t('toastBatteryOptOk'));
    return;
  }
  if (!nativeRequestBatteryExemption()) {
    toast(t('toastBatteryOptManual'));
  }
};

  try {
    if (typeof window.KiriAndroid?.cancelSleepTimer === 'function') {
      window.KiriAndroid.cancelSleepTimer();
    }
  } catch (_) {}
}
function nativeConsumeTimerFired() {
  try {
    const fn = window.KiriAndroid?.consumeTimerFired;
    if (typeof fn !== 'function') return null;
    const raw = fn.call(window.KiriAndroid);
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (_) { return null; }
}

// ================= THEME (SÁNG / TỐI / THEO HỆ THỐNG) =================
const sysDarkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function isDarkActive() {
  return cfg.theme === 'dark' || (cfg.theme === 'auto' && !!sysDarkMq?.matches);
}
function applyTheme() {
  const dark = isDarkActive();
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('active', b.dataset.themeOpt === cfg.theme));
  const lbl = cfg.theme === 'light'
    ? t('thLight')
    : cfg.theme === 'dark'
      ? t('thDark')
      : t('thAutoBadge', { mode: dark ? t('thDark') : t('thLight') });
  if ($('themeNowBadge')) $('themeNowBadge').textContent = lbl;
  paintRange($('lvlSlider')); paintRange($('b0Slider')); paintRange($('b2Slider')); paintRange($('showSpeedSlider'));
  if (curTab === 'chart') drawChart();
}
window.setThemeMode = mode => {
  cfg.theme = ['light', 'dark', 'auto'].includes(mode) ? mode : 'auto';
  applyTheme(); saveCfg();
};

// ================= NGÔN NGỮ (VI / EN) =================
const I18N = {
  vi: {
    // Tabs & Header
    tabCtrl: 'Kiri TH28 Pro Max', tabLed: 'Điều chỉnh màu', tabChart: 'Biểu đồ & Bảo vệ', tabTx: 'Cài đặt & Kết nối',
    ariaBack: 'Quay lại', ariaMenu: 'Cài đặt & kết nối', ariaClose: 'Đóng', ariaDel: 'Xóa',
    ariaPwrToggle: 'Bật / tắt nguồn sò', ariaTurboToggle: 'Bật / tắt Siêu tốc 100%', ariaLedToggle: 'Bật / tắt đèn LED',
    ariaTimerToggle: 'Bật / tắt hẹn giờ', ariaAlertToggle: 'Bật / tắt bảo vệ & cảnh báo',
    ariaDec1: 'Giảm 1', ariaInc1: 'Tăng 1', ariaAutoReconn: 'Tự kết nối lại', ariaDemo: 'Bật / tắt xem thử',
    // Banners
    pendingWait: 'Đang chuyển: {label}…', pendingFail: 'Không thấy sò xác nhận: {label}', pendingDefault: 'Đang chuyển…',
    btnRetry: 'Thử lại', btnDismiss: 'Đóng', bForceOff: 'Tắt ngay', bAckAlert: 'Tắt báo',
    softStopDefault: 'Đang tắt êm xả nhiệt…', softStopStep: 'Tắt êm xả nhiệt: {lv}% (bước {step}/3)…',
    alertDefault: 'Cảnh báo bảo vệ!',
    // Hero & Tab 1
    heroTempLbl: 'Nhiệt độ mặt lạnh', heroPwrLbl: 'Công suất hiện tại', heroModeWait: 'Chờ gói B1',
    demoPillTxt: 'XEM THỬ', heroAge: 'B1: {sec}s trước', heroAgeWait: 'B1: --',
    heroLvlLbl: 'Mức hiện tại', heroVoltLbl: 'Điện áp (b18)', heroMinTLbl: 'Lạnh nhất', heroSwLbl: 'Công tắc sò',
    pwrWaitB1: 'Chờ B1', pwrNotConn: 'Chưa nối', pwrOn: 'Đang bật', pwrOff: 'Đang tắt',
    heroOff: 'Đã tắt nguồn', heroCustomPct: 'Tùy chỉnh {lvl}%', heroModeFmt: 'Chế độ {name}', modeCustom: 'Tùy chỉnh',
    mL1Sub: 'Im lặng', mL2Sub: 'Trung bình', mL3Sub: 'Cực nhanh', mAiSub: 'Tự động',
    cardTurboTitle: 'Làm mát cực mạnh', turboSubOn: 'Đang chạy tối đa 100%', turboSubOff: 'Siêu tốc 100% · Cánh bướm',
    cardLedTitle: 'Điều chỉnh màu', cardLedSubDef: 'Hiệu ứng ánh sáng LED',
    cardTimerTitle: 'Hẹn giờ tắt', cardProtect: 'Bảo vệ & Cảnh báo',
    customCardTitle: 'Điều chỉnh tự do', lvlInfoReal: 'Mức thật: {lvl}%', lvlInfoMode: 'Đang ở {name}', lvlInfoWait: 'Mức thật: --',
    wSubDefault: 'Kéo thanh để chọn 1–100% (0 = về AI), thả tay để gửi',
    wSubSent: 'Đã gửi {lvl}% — chờ B1 xác nhận…', wSubRamp: 'Tăng/giảm êm: {cur}% → {target}%',
    wSubWillAi: 'Sẽ chuyển về AI…', wSubWillLvl: 'Sẽ gửi mức {lvl}%…',
    wSubRelAi: 'Thả tay để Tắt Turbo → AI', wSubRelLvl: 'Thả tay gửi mức {lvl}%',
    rampLbl: 'Tăng/giảm êm (bậc ≤15 mỗi 0.45s)',
    presetTitle: 'Cấu hình nhanh (Preset)', presetSaveBtn: '+ Lưu',
    cardChartTitle: 'Biểu đồ & CSV', cardChartSub: 'Nhiệt độ, công suất & log',
    cardSettingsTitle: 'Cài đặt & BLE', reconnOnSub: 'Tự nối lại: Bật · Giao diện', reconnOffSub: 'Tự nối lại: Tắt · Giao diện',
    // LED Tab
    ledMasterTitle: 'Công tắc đèn LED', ledWaitB9: 'chờ B9', ledBrightShort: 'Sáng', ledSpeedShort: 'Tốc',
    ledOffZero: 'Đã tắt đèn (độ sáng 0)', ledMultiShort: 'đa sắc', showPrefix: 'Show',
    modeLedTitle: 'Đổi màu theo chế độ', modeLedSub: 'L1 Lục · L2 Lam · L3 Đỏ · AI Trắng (1,5s → tĩnh) · Turbo Cánh bướm',
    ledSecMulti: 'Hiệu ứng đa sắc', ledSecCustom: 'Tự chỉnh màu (RGB)', ledSecHidden: 'Chế độ ẩn (firmware)',
    showTitle: 'Hybrid LED Show (Đa bóng + chớp)', noStrobeLbl: 'Tắt chớp gắt (dịu mắt)',
    bgShowLbl: 'Giữ nhịp Show khi ẩn App', bgShowSub: 'Dùng Web Worker / Native; tắt để bàn giao chạy cứng trên chip',
    showSpeedLbl: 'Tốc độ Show', bStopShow: 'Dừng Show',
    colorLbl: 'Màu:', b0Lbl: 'Độ sáng (b0)', b2Lbl: 'Tốc độ hiệu ứng (b2)', colorOrdLbl: 'Thứ tự byte màu',
    swRed: 'Đỏ', swIce: 'Xanh băng', swBlue: 'Xanh biển', swPurple: 'Tím', swOrange: 'Cam', swYellow: 'Vàng', swGreen: 'Xanh lá', swPink: 'Hồng', swWhite: 'Trắng',
    // LED keys (called from led.js)
    stateOff: 'Đang tắt',
    showBadgeNative: 'Chạy nền (Native)', showBadgeChip: 'Chạy cứng nền', showBadgeBgWorker: 'Chạy nền (Worker)',
    logShowHandoff: 'Ẩn App -> bàn giao LED {led} chạy cứng trên sò',
    logShowNativeBg: 'Ẩn App -> chạy nền Native Show: {name}',
    logShowWorkerBg: 'Ẩn App -> giữ nhịp Show nền (Worker): {name}',
    logShowResume: 'Mở lại App -> tiếp tục Show {name}',
    logShowStart: 'Bật Hybrid Show: {name}', logShowStop: 'Dừng Hybrid Show',
    toastShowRun: 'Đang chạy: {name}', toastShowPreview: 'Xem trước 3D: {name}', toastShowStop: 'Đã dừng LED Show',
    wheelNoteShow: 'Đang chạy Hybrid Show — chọn hiệu ứng bất kỳ hoặc kéo vòng màu để dừng Show',
    wheelNoteCustom: 'Đang chỉnh màu {name} (LED {hex}) — chạm hoặc kéo trên vòng màu',
    wheelNoteFixed: '{name} (LED {hex}) cố định — chọn Xoay nhịp / Nhịp thở / Đơn sắc để đổi màu',
    // Chart & Protection Tab
    rtTitle: 'Thông số thời gian thực (B1)', chargerWait: 'Chờ nguồn', chargerIdle: '{v}V · Chờ tải',
    chargerWeak: 'Củ sạc / Cáp yếu ({v}V · {w}W)', chargerOk: 'Nguồn ổn định ({v}V)',
    sTemp: 'Nhiệt độ sò (b16)', sPwr: 'Công suất (b20)', sVolt: 'Điện áp USB-C (b18)', sMode: 'Chế độ / Mức thật',
    subVoltWait: 'Dòng ~-- A · -- Wh', subModeWait: 'chờ B1 hợp lệ', subPwrAvg: 'TB',
    protTitle: 'Bảo vệ sò & Cảnh báo', protGuardsBadge: '{n}/4 Bật', guardsActiveSub: 'Đang bật {n}/4 lớp bảo vệ',
    protTempT: 'Cảnh báo ngưỡng nhiệt độ', protTempS: 'Báo khi mặt lạnh quá nóng hoặc quá lạnh',
    hotLbl: 'Nóng >', coldLbl: 'Lạnh <', beepLbl: 'Bíp / Rung khi báo', testBeepBtn: 'Test bíp',
    protVoltT: 'Cảnh báo sụt áp bất thường', protVoltS: 'Phát hiện củ sạc / cáp tụt áp sâu khi tải cao (b18)', voltDropLbl: 'Tự hạ về 70% nếu sụt áp nặng',
    protSoftT: 'Tắt êm chống sốc nhiệt (Soft Stop)', protSoftS: 'Hạ bậc 60% → 30% → 15% (~10s) để xả nhiệt trước khi cắt nguồn',
    protFanT: 'Chống quá nhiệt / kẹt quạt', protFanS: 'Báo động khi ăn ≥20W liên tục 45s mà nhiệt tăng ngược hoặc >38°C', fanCutLbl: 'Tự ngắt nguồn (B4 00) khi quá nhiệt',
    alertHot: 'CẢNH BÁO NÓNG: {t}°C > {th}°C', alertCold: 'CẢNH BÁO LẠNH: {t}°C < {th}°C',
    alertVolt: 'SỤT ÁP BẤT THƯỜNG: {v}V (đỉnh {pk}V)', alertOverheat: 'QUÁ NHIỆT NGUY HIỂM: {t}°C!',
    alertFan: 'NGHI KẸT QUẠT / BÍ GIÓ: {w}W nhưng tăng +{dt}°C!',
    chartTitle: 'Biểu đồ Nhiệt độ & Công suất', win2m: '2 phút', win10m: '10 phút', winAll: 'Tất cả',
    chartPts: '{n} mẫu', chartWait: 'Chờ dữ liệu B1 để vẽ biểu đồ…', legTemp: '● Nhiệt độ (°C)', legPwr: '● Công suất (W)',
    btnRecStart: '● Ghi CSV', btnRecStop: '■ Dừng ghi CSV', csvExport: 'Xuất CSV', btnClear: 'Xóa',
    toastCsvCleared: 'Đã xóa log CSV', toastCsvEmpty: 'Chưa có mẫu CSV', toastCsvCopied: 'Đã copy {n} dòng CSV',
    sessTitle: 'Báo cáo phiên & So sánh hạ nhiệt', sessNew: 'Phiên mới', sessDur: 'Thời lượng', sessRange: 'Bắt đầu → Min',
    sessRate: 'Tốc độ hạ', sessT0: 'Chạm 0°C', sessT10: 'Chạm -10°C', sessWh: 'Điện năng', sessSave: 'Lưu phiên',
    sessPlaceholder: 'Nhãn phiên (vd: Củ 120W cáp zin)', sessUnitRate: '°C/p', sessAvgShort: 'TB',
    // Settings Tab
    themeTitle: 'Giao diện hiển thị', thLight: 'Sáng', thDark: 'Tối', thAuto: 'Hệ thống', thAutoBadge: 'Hệ thống ({mode})',
    langTitle: 'Ngôn ngữ / Language',
    connSecTitle: 'Kết nối & Chế độ thử',
    demoTitle: 'Chế độ xem thử (Demo)', demoSub: 'Mô phỏng số liệu & LED không cần nối sò',
    autoReconnTitle: 'Tự kết nối lại', autoReconnSub: 'Tự ghép lại khi rớt sóng Bluetooth',
    autoPollTitle: 'Tự động hỏi B1 / B9', autoPollSub: 'Cập nhật nhiệt độ, công suất & LED định kỳ',
    btnPwrOnRaw: 'Bật nguồn (B4 01)', btnPwrOffRaw: 'Tắt hẳn (B4 00)',
    btnPollPair: 'Hỏi B1 + B9 ngay', btnInstallPwa: 'Cài PWA offline',
    updTitle: 'Phiên bản & Cập nhật', repoLbl: 'Kho GitHub phát hành (owner/repo)', repoPh: 'vd: khanh33asd-ops/kiri-th28-apk',
    btnCheckUpd: 'Kiểm tra cập nhật', btnCheckingUpd: 'Đang kiểm tra…', btnOpenRel: 'Mở trang tải', btnDlApk: 'Tải APK mới',
    updInit: 'Đang chạy phiên bản <b>{ver}</b> · [XuanKhanh].',
    updRepoErr: 'Nhập đúng dạng owner/repo', updChecking: 'Đang kiểm tra phát hành từ {repo}…',
    updNotFound: 'Không thấy kho GitHub hoặc chưa có Release', updNone: 'Chưa có bản Release nào trên <b>{repo}</b>. Hiện tại: <b>v{ver}</b>.',
    updHasNew: 'Có bản mới <b>{tag}</b> (hiện tại v{ver}).', updLatest: 'Bạn đang ở bản mới nhất (<b>v{ver}</b> · GitHub: {tag}).',
    updFail: 'Không kiểm tra được cập nhật: {msg}', updCheckNet: 'Kiểm tra kết nối mạng',
    toastNewVer: 'Có bản mới {tag}!', toastLatest: 'Đã là bản mới nhất', toastUpdErr: 'Lỗi kiểm tra cập nhật',
    accBleTitle: 'Cấu hình BLE & TX nâng cao', txWriteLbl: 'Kiểu ghi BLE (TX)', txWriteAuto: 'Tự chọn theo characteristic',
    chkScanAllLbl: 'Quét mọi thiết bị BLE', txB1Lbl: 'TX hỏi B1', txB9Lbl: 'TX hỏi B9',
    btnSaveCfg: 'Lưu cấu hình', btnDefault: 'Mặc định',
    accB1Title: 'Soi gói B1 / B9 & So sánh Turbo',
    mOk: 'B1 OK:', mBad: 'Lỗi CS:', mFrag: 'Ghép mảnh:', mQ: 'Hàng đợi:', mAge: 'Gần nhất:',
    b1Title: 'Gói B1 (22 byte)', b1Wait: 'Chờ gói B1 hợp lệ…', b9Title: 'Gói B9 gần nhất (LED — 20 byte)', b9Wait: 'Chờ gói B9…',
    thDesc: 'Diễn giải', thSt: 'TT', diffTitle: 'So sánh Mức 100 vs Turbo',
    btnSnap100: 'Chụp Mức 100', btnSnapTurbo: 'Chụp Turbo', diffHint: 'Chụp 2 trạng thái để so sánh từng byte.',
    diffCopyBtn: 'Copy kết quả so sánh', diffNotSnapped: 'chưa chụp', diffSame: 'Giống hệt nhau (trừ seq/ts/cs).', diffFound: 'Khác biệt: {d}',
    accCmdTitle: 'Gửi lệnh tay & Nhật ký TX/RX', cmdPh: 'CMD (vd B7)', extPh: 'Hex phụ',
    btnSendCustom: 'Gửi lệnh tùy chỉnh', logTitle: 'Nhật ký TX/RX',
    // Modals & BLE Sheet
    bleSheetTitle: 'Kết nối Bluetooth', bleReadyTitle: 'Sẵn sàng tìm sò lạnh',
    bleReadySub: 'Đặt điện thoại gần sò để hiện lên đầu danh sách', bleSavedTitle: 'Thiết bị đã kết nối trước đó',
    bleNearbyTitle: 'Thiết bị xung quanh', bleHideWeak: 'Ẩn sóng yếu', bleSysScanBtn: 'Dùng trình quét hệ thống (dự phòng)',
    timerSheetTitle: 'Hẹn giờ tắt sò lạnh',
    timerBatNote: '<b>Bật cho phép quyền sử dụng pin ngầm</b> cho ứng dụng trong Cài đặt điện thoại để hẹn giờ chạy chính xác khi tắt màn hình hoặc vào game.',
    timerLiveTitle: 'Đang đếm ngược tự động tắt', timerEtaTpl: 'Tắt lúc {eta}', timerEtaEst: 'Dự kiến tắt lúc {eta}',
    timerPendingTxt: 'Đang tắt…', timerPendingSub: 'Chờ B1 xác nhận tắt nguồn…',
    timerSendingOff: 'Đang gửi lệnh tắt nguồn…', timerWaitBleOff: 'Chờ kết nối BLE để gửi lệnh tắt…',
    timerRemainSub: 'Còn {str} (tắt {eta})',
    t15m: '15 phút', t30m: '30 phút', t1h: '1 giờ', tCustom: 'Tùy chọn', tUnitH: 'giờ', tUnitM: 'phút',
    tPreviewHint: 'Ví dụ: 1 giờ 11 phút = 71 phút', tPreviewFmt: '= {dur} · Dự kiến tắt lúc {eta}',
    btnCancelTimer: 'Hủy hẹn giờ', btnStartTimer: 'Bắt đầu hẹn giờ',
    toastTimerSet: 'Đã hẹn tắt sau {dur}', toastTimerCancel: 'Đã hủy hẹn giờ tắt', toastTimerExpired: 'Hết giờ hẹn — đang tắt sò lạnh',
    toastTimerMinErr: 'Nhập số phút lớn hơn 0 trước nhé', toastTimerDone: 'Sò lạnh đã tắt theo hẹn giờ',
    logTimerNativeConfirmed: 'Xác nhận Native: Đã tắt sò lạnh theo hẹn giờ',
         logTimerNativeAlarm: 'Báo thức Native: đến giờ hẹn — đang gửi lệnh tắt sò lạnh',
    btnBatteryOpt: 'Cho phép chạy nền / Bỏ tối ưu pin',
    btnBatteryOptOk: 'Đã cấp quyền bỏ tối ưu pin',
    toastBatteryOptOk: 'Ứng dụng đã được bỏ tối ưu pin hệ thống',
    toastBatteryOptManual: 'Hãy bật Cho phép pin nền cao trong Cài đặt ứng dụng',
    ledPowerReactiveOff: 'LED đổi màu theo công suất (W): TẮT',
    ledPowerReactiveOn: 'LED đổi màu theo công suất (W): ĐANG BẬT',

    presetModalTitle: 'Lưu cấu hình hiện tại làm Preset', presetModalPh: 'Ví dụ: Chơi game tối',
    btnCancel: 'Hủy', btnSavePreset: 'Lưu Preset',
    // Toast / Misc
    toastConnectFirst: 'Hãy bấm Kết nối trước nhé', toastPollSent: 'Đã gửi hỏi B1 + B9',
    toastReconnOn: 'Đã bật tự kết nối lại', toastReconnOff: 'Đã tắt tự kết nối lại',
    toastPresetEmpty: 'Nhập tên preset trước nhé', toastPresetSaved: 'Đã lưu "{name}"',
    toastNoB1: 'Chưa có gói B1 hợp lệ', toastSnapped: 'Đã chụp {lbl}', toastCopied: 'Đã copy',
    toastCopyFail: 'Không copy được', toastTxSaved: 'Đã lưu cấu hình TX', toastResetDef: 'Đã khôi phục mặc định',
    toastSentCmd: 'Đã gửi 0x{cmd}', errDevIdLen: 'DEV_ID phải đúng 6 byte hex', errCmdBad: 'CMD không hợp lệ',
    // BLE keys (called from ble.js)
    noBleLabel: 'Không có BLE', demoBadge: 'Xem thử (Demo)', errHexEven: 'Chuỗi hex phải có số ký tự chẵn',
    errNotConn: 'Chưa kết nối sò lạnh!', errNoBridge: 'Chưa có BLE Bridge — mở bằng APK Android hoặc Chrome HTTPS',
    connNone: 'Chưa kết nối', connDemo: 'Đang xem thử', connScanning: 'Đang quét…', connPairing: 'Đang ghép…',
    connOk: 'Đã kết nối', connLost: 'Mất kết nối', connReconn: 'Kết nối lại ({a}/{b})…', connDisc: 'Đã ngắt', connErr: 'Lỗi kết nối',
    btnConnect: 'Kết nối', btnDisc: 'Ngắt', btnConfirmDisc: 'Chắc chắn?',
    toastDemoOff: 'Đã tắt chế độ xem thử', toastDemoOn: 'Đã bật xem thử giao diện',
    bleQuickTag: 'Nối nhanh', bleConnectNow: 'Nối ngay →', bleQuickConnecting: 'Đang nối nhanh thiết bị đã lưu…',
    toastQuickConn: 'Đã nối nhanh {name}', logQuickFail: 'Nối nhanh chưa thấy sò: {msg}', toastQuickRetry: 'Chưa thấy sò — đang quét lại…',
    bleScanningTitle: 'Đang quét thiết bị Bluetooth…', bleScanningSub: 'Tự dừng sau 10 giây · Chạm vào sò để kết nối', bleScanningBtn: 'Đang quét',
    bleScanFailTitle: 'Không quét trực tiếp được', bleScanFailSub: 'Hãy bấm "Dùng trình quét hệ thống" bên dưới',
    bleRescan: 'Quét lại', bleFoundCount: 'Tìm thấy {n} thiết bị',
    bleEmptyScanning: 'Đang tìm sò lạnh xung quanh…', bleEmptyIdle: 'Chưa thấy thiết bị nào. Bấm Quét lại hoặc đưa sò gần máy hơn.',
    bleGenericDev: 'Thiết bị BLE ({tail})', blePairing: 'Đang ghép nối {name}…',
    toastConnOk: 'Kết nối sò lạnh thành công!', logPairErr: 'LỖI GHÉP NỐI: {msg}', toastPairErr: 'Lỗi ghép nối: {msg}',
    blePairFail: 'Ghép nối thất bại — thử lại nhé', logConnErr: 'LỖI KẾT NỐI: {msg}', toastErr: 'Lỗi: {msg}',
    logBleDropped: 'Rớt kết nối BLE ngoài ý muốn!', logBleDiscUser: 'Đã ngắt kết nối theo yêu cầu.', toastDisc: 'Đã ngắt kết nối',
    // B1 Table labels
    stOk: 'hiểu', stUnc: 'chưa XN', stUnk: 'chưa rõ', b1On: 'BẬT', b1Off: 'TẮT', b1Other: 'khác',
    b1dCmd: 'Lệnh B1', b1dFlag: 'Cờ firmware', b1dPwr: 'Nguồn', b1dMode: 'Chế độ', b1dTemp: 'Nhiệt độ',
    b1dLvl: 'Mức chạy', b1dVolt: 'Điện áp USB-C', b1dRsvOk: 'Dự phòng / Lỗi = 0', b1dRsvErr: 'Cờ/Lỗi', b1dPwrW: 'Công suất',
    b1dTsHi: 'TS cao', b1dTsLo: 'TS thấp'
  },
  en: {
    // Tabs & Header
    tabCtrl: 'Kiri TH28 Pro Max', tabLed: 'LED Lighting', tabChart: 'Charts & Protection', tabTx: 'Settings & BLE',
    ariaBack: 'Back', ariaMenu: 'Settings & BLE', ariaClose: 'Close', ariaDel: 'Delete',
    ariaPwrToggle: 'Toggle cooler power', ariaTurboToggle: 'Toggle Turbo 100%', ariaLedToggle: 'Toggle LED light',
    ariaTimerToggle: 'Toggle sleep timer', ariaAlertToggle: 'Toggle protection & alerts',
    ariaDec1: 'Decrease by 1', ariaInc1: 'Increase by 1', ariaAutoReconn: 'Auto reconnect', ariaDemo: 'Toggle demo mode',
    // Banners
    pendingWait: 'Switching: {label}…', pendingFail: 'No confirmation from cooler: {label}', pendingDefault: 'Switching…',
    btnRetry: 'Retry', btnDismiss: 'Dismiss', bForceOff: 'Cut Now', bAckAlert: 'Mute',
    softStopDefault: 'Soft Stop cooling down…', softStopStep: 'Soft Stop: cooling down ({lv}%) — step {step}/3…',
    alertDefault: 'Protection alert!',
    // Hero & Tab 1
    heroTempLbl: 'Cold Plate Temp', heroPwrLbl: 'Current Power', heroModeWait: 'Waiting for B1',
    demoPillTxt: 'DEMO', heroAge: 'B1: {sec}s ago', heroAgeWait: 'B1: --',
    heroLvlLbl: 'Current Level', heroVoltLbl: 'Input Volt (b18)', heroMinTLbl: 'Coldest', heroSwLbl: 'Cooler Switch',
    pwrWaitB1: 'Wait B1', pwrNotConn: 'Offline', pwrOn: 'On', pwrOff: 'Off',
    heroOff: 'Powered Off', heroCustomPct: 'Custom {lvl}%', heroModeFmt: 'Mode {name}', modeCustom: 'Custom',
    mL1Sub: 'Silent', mL2Sub: 'Balanced', mL3Sub: 'Max Cool', mAiSub: 'Auto',
    cardTurboTitle: 'Turbo Cooling', turboSubOn: 'Running at max 100%', turboSubOff: 'Turbo 100% · Butterfly',
    cardLedTitle: 'LED Lighting', cardLedSubDef: 'RGB lighting effects',
    cardTimerTitle: 'Sleep Timer', cardProtect: 'Protection & Alerts',
    customCardTitle: 'Custom Control', lvlInfoReal: 'Actual: {lvl}%', lvlInfoMode: 'Mode: {name}', lvlInfoWait: 'Actual: --',
    wSubDefault: 'Drag to pick 1–100% (0 = AI mode), release to send',
    wSubSent: 'Sent {lvl}% — awaiting B1…', wSubRamp: 'Smooth ramp: {cur}% → {target}%',
    wSubWillAi: 'Switching to AI…', wSubWillLvl: 'Sending {lvl}%…',
    wSubRelAi: 'Release to exit Turbo → AI', wSubRelLvl: 'Release to send {lvl}%',
    rampLbl: 'Smooth ramp (step ≤15 every 0.45s)',
    presetTitle: 'Quick Presets', presetSaveBtn: '+ Save',
    cardChartTitle: 'Charts & CSV', cardChartSub: 'Temp, power & logs',
    cardSettingsTitle: 'Settings & BLE', reconnOnSub: 'Auto reconnect: On · Theme', reconnOffSub: 'Auto reconnect: Off · Theme',
    // LED Tab
    ledMasterTitle: 'LED Master Switch', ledWaitB9: 'wait B9', ledBrightShort: 'Bri', ledSpeedShort: 'Spd',
    ledOffZero: 'LED off (brightness 0)', ledMultiShort: 'multi', showPrefix: 'Show',
    modeLedTitle: 'Mode-reactive LED', modeLedSub: 'L1 Green · L2 Blue · L3 Red · AI White (1.5s → solid) · Turbo Butterfly',
    ledSecMulti: 'Multi-color Effects', ledSecCustom: 'Custom Color (RGB)', ledSecHidden: 'Hidden Firmware Modes',
    showTitle: 'Hybrid LED Show (Multi-frame + strobe)', noStrobeLbl: 'Soften strobe (eye comfort)',
    bgShowLbl: 'Keep Show alive in background', bgShowSub: 'Uses Web Worker / Native; off hands off to hardware mode',
    showSpeedLbl: 'Show Speed', bStopShow: 'Stop Show',
    colorLbl: 'Color:', b0Lbl: 'Brightness (b0)', b2Lbl: 'Effect Speed (b2)', colorOrdLbl: 'Color Byte Order',
    swRed: 'Red', swIce: 'Ice Blue', swBlue: 'Blue', swPurple: 'Purple', swOrange: 'Orange', swYellow: 'Yellow', swGreen: 'Green', swPink: 'Pink', swWhite: 'White',
    // LED keys (called from led.js)
    stateOff: 'Off',
    showBadgeNative: 'BG (Native)', showBadgeChip: 'Chip Handoff', showBadgeBgWorker: 'BG (Worker)',
    logShowHandoff: 'App hidden -> handed off LED {led} to hardware',
    logShowNativeBg: 'App hidden -> Native BG Show: {name}',
    logShowWorkerBg: 'App hidden -> keeping Show alive (Worker): {name}',
    logShowResume: 'App resumed -> continuing Show {name}',
    logShowStart: 'Started Hybrid Show: {name}', logShowStop: 'Stopped Hybrid Show',
    toastShowRun: 'Running: {name}', toastShowPreview: '3D Preview: {name}', toastShowStop: 'LED Show stopped',
    wheelNoteShow: 'Hybrid Show running — pick any effect or drag the wheel to stop Show',
    wheelNoteCustom: 'Adjusting {name} (LED {hex}) — tap or drag on the color wheel',
    wheelNoteFixed: '{name} (LED {hex}) is fixed — select Beat Spin / Breathing / Solid to pick color',
    // Chart & Protection Tab
    rtTitle: 'Real-time Telemetry (B1)', chargerWait: 'Waiting', chargerIdle: '{v}V · Idle',
    chargerWeak: 'Weak Charger ({v}V · {w}W)', chargerOk: 'Power OK ({v}V)',
    sTemp: 'Cold Plate (b16)', sPwr: 'Power (b20)', sVolt: 'USB-C Voltage (b18)', sMode: 'Mode / Actual Level',
    subVoltWait: 'Current ~-- A · -- Wh', subModeWait: 'awaiting valid B1', subPwrAvg: 'Avg',
    protTitle: 'Cooler Protection & Alerts', protGuardsBadge: '{n}/4 On', guardsActiveSub: '{n}/4 guards active',
    protTempT: 'Temperature Threshold Alert', protTempS: 'Alert when cold plate is too hot or too cold',
    hotLbl: 'Hot >', coldLbl: 'Cold <', beepLbl: 'Beep / Vibrate', testBeepBtn: 'Test Beep',
    protVoltT: 'Voltage Sag Guard', protVoltS: 'Detect weak charger/cable voltage drop under load (b18)', voltDropLbl: 'Auto drop to 70% on severe sag',
    protSoftT: 'Soft Stop (Anti Thermal Shock)', protSoftS: 'Step down 60% → 30% → 15% (~10s) to vent heat before power off',
    protFanT: 'Overheat / Fan Stall Guard', protFanS: 'Alarm if ≥20W for 45s with rising temp or >38°C', fanCutLbl: 'Auto cut power (B4 00) on overheat',
    alertHot: 'HIGH TEMP ALERT: {t}°C > {th}°C', alertCold: 'LOW TEMP ALERT: {t}°C < {th}°C',
    alertVolt: 'VOLTAGE SAG: {v}V (peak {pk}V)', alertOverheat: 'DANGER OVERHEAT: {t}°C!',
    alertFan: 'FAN STALL / BLOCKED: {w}W but +{dt}°C rise!',
    chartTitle: 'Temperature & Power Chart', win2m: '2 min', win10m: '10 min', winAll: 'All',
    chartPts: '{n} pts', chartWait: 'Waiting for B1 data to draw chart…', legTemp: '● Temp (°C)', legPwr: '● Power (W)',
    btnRecStart: '● Rec CSV', btnRecStop: '■ Stop CSV', csvExport: 'Export CSV', btnClear: 'Clear',
    toastCsvCleared: 'CSV log cleared', toastCsvEmpty: 'No CSV rows yet', toastCsvCopied: 'Copied {n} CSV rows',
    sessTitle: 'Session Report & Cooling Speed', sessNew: 'New', sessDur: 'Duration', sessRange: 'Start → Min',
    sessRate: 'Cool Rate', sessT0: 'Time to 0°C', sessT10: 'Time to -10°C', sessWh: 'Energy', sessSave: 'Save',
    sessPlaceholder: 'Label (e.g. 120W charger)', sessUnitRate: '°C/m', sessAvgShort: 'Avg',
    // Settings Tab
    themeTitle: 'Appearance', thLight: 'Light', thDark: 'Dark', thAuto: 'System', thAutoBadge: 'System ({mode})',
    langTitle: 'Language / Ngôn ngữ',
    connSecTitle: 'Connection & Demo',
    demoTitle: 'Demo Mode', demoSub: 'Simulate telemetry & LED without cooler',
    autoReconnTitle: 'Auto Reconnect', autoReconnSub: 'Reconnect automatically if BLE drops',
    autoPollTitle: 'Auto Poll B1 / B9', autoPollSub: 'Refresh temp, power & LED periodically',
    btnPwrOnRaw: 'Power On (B4 01)', btnPwrOffRaw: 'Power Off (B4 00)',
    btnPollPair: 'Poll B1 + B9 Now', btnInstallPwa: 'Install Offline PWA',
    updTitle: 'Version & Updates', repoLbl: 'GitHub Releases repo (owner/repo)', repoPh: 'e.g. khanh33asd-ops/kiri-th28-apk',
    btnCheckUpd: 'Check Updates', btnCheckingUpd: 'Checking…', btnOpenRel: 'Open Release', btnDlApk: 'Download APK',
    updInit: 'Running version <b>{ver}</b> · [XuanKhanh].',
    updRepoErr: 'Enter valid owner/repo', updChecking: 'Checking releases on {repo}…',
    updNotFound: 'Repo not found or no releases yet', updNone: 'No releases on <b>{repo}</b> yet. Current: <b>v{ver}</b>.',
    updHasNew: 'New version <b>{tag}</b> available (current v{ver}).', updLatest: 'You are up to date (<b>v{ver}</b> · GitHub: {tag}).',
    updFail: 'Update check failed: {msg}', updCheckNet: 'Check network connection',
    toastNewVer: 'New version {tag}!', toastLatest: 'Already up to date', toastUpdErr: 'Update check failed',
    accBleTitle: 'Advanced BLE & TX Config', txWriteLbl: 'BLE Write Mode (TX)', txWriteAuto: 'Auto by characteristic',
    chkScanAllLbl: 'Scan all BLE devices', txB1Lbl: 'TX poll B1', txB9Lbl: 'TX poll B9',
    btnSaveCfg: 'Save Config', btnDefault: 'Defaults',
    accB1Title: 'B1 / B9 Inspector & Turbo Diff',
    mOk: 'B1 OK:', mBad: 'Bad CS:', mFrag: 'Frag:', mQ: 'Queue:', mAge: 'Last:',
    b1Title: 'B1 Packet (22 bytes)', b1Wait: 'Waiting for valid B1…', b9Title: 'Latest B9 Packet (LED — 20 bytes)', b9Wait: 'Waiting for B9…',
    thDesc: 'Description', thSt: 'St', diffTitle: 'Compare Level 100 vs Turbo',
    btnSnap100: 'Snap Level 100', btnSnapTurbo: 'Snap Turbo', diffHint: 'Capture both states to diff byte-by-byte.',
    diffCopyBtn: 'Copy Diff Result', diffNotSnapped: 'not captured', diffSame: 'Identical (excluding seq/ts/cs).', diffFound: 'Differences: {d}',
    accCmdTitle: 'Manual Hex & TX/RX Log', cmdPh: 'CMD (e.g. B7)', extPh: 'Extra hex',
    btnSendCustom: 'Send Custom Packet', logTitle: 'TX/RX Log',
    // Modals & BLE Sheet
    bleSheetTitle: 'Connect Bluetooth', bleReadyTitle: 'Ready to scan for cooler',
    bleReadySub: 'Keep phone close so the cooler appears first', bleSavedTitle: 'Previously connected device',
    bleNearbyTitle: 'Nearby devices', bleHideWeak: 'Hide weak', bleSysScanBtn: 'Use system scanner (fallback)',
    timerSheetTitle: 'Cooler Sleep Timer',
    timerBatNote: '<b>Allow background battery usage</b> in phone settings so the sleep timer fires reliably when locked or gaming.',
    timerLiveTitle: 'Auto power-off countdown', timerEtaTpl: 'Off at {eta}', timerEtaEst: 'Estimated off at {eta}',
    timerPendingTxt: 'Turning off…', timerPendingSub: 'Waiting for B1 power-off confirm…',
    timerSendingOff: 'Sending power-off command…', timerWaitBleOff: 'Waiting for BLE to send power-off…',
    timerRemainSub: '{str} left (off {eta})',
    t15m: '15 min', t30m: '30 min', t1h: '1 hour', tCustom: 'Custom', tUnitH: 'h', tUnitM: 'm',
    tPreviewHint: 'Example: 1h 11m = 71 min', tPreviewFmt: '= {dur} · Off at {eta}',
    btnCancelTimer: 'Cancel Timer', btnStartTimer: 'Start Timer',
    toastTimerSet: 'Timer set for {dur}', toastTimerCancel: 'Sleep timer cancelled', toastTimerExpired: 'Time up — powering off cooler',
    toastTimerMinErr: 'Enter minutes greater than 0', toastTimerDone: 'Cooler turned off by sleep timer',
    logTimerNativeConfirmed: 'Native confirm: cooler turned off by timer',
       logTimerNativeAlarm: 'Native alarm: timer expired — sending power-off command',
    btnBatteryOpt: 'Allow Background / Ignore Battery Opt',
    btnBatteryOptOk: 'Battery Optimization Ignored',
    toastBatteryOptOk: 'App is already exempt from battery optimization',
    toastBatteryOptManual: 'Enable High Background Power in App Settings',
    ledPowerReactiveOff: 'Power-reactive LED (W): OFF',
    ledPowerReactiveOn: 'Power-reactive LED (W): ON',
     
     presetModalTitle: 'Save Current Settings as Preset', presetModalPh: 'Example: Night Gaming',
    btnCancel: 'Cancel', btnSavePreset: 'Save Preset',
    // Toast / Misc
    toastConnectFirst: 'Please connect first', toastPollSent: 'Polled B1 + B9',
    toastReconnOn: 'Auto reconnect enabled', toastReconnOff: 'Auto reconnect disabled',
    toastPresetEmpty: 'Enter a preset name first', toastPresetSaved: 'Saved "{name}"',
    toastNoB1: 'No valid B1 packet yet', toastSnapped: 'Captured {lbl}', toastCopied: 'Copied',
    toastCopyFail: 'Copy failed', toastTxSaved: 'TX config saved', toastResetDef: 'Restored defaults',
    toastSentCmd: 'Sent 0x{cmd}', errDevIdLen: 'DEV_ID must be exactly 6 hex bytes', errCmdBad: 'Invalid CMD',
    // BLE keys (called from ble.js)
    noBleLabel: 'No BLE', demoBadge: 'Demo Mode', errHexEven: 'Hex string must have an even length',
    errNotConn: 'Cooler not connected!', errNoBridge: 'No BLE Bridge — open in Android APK or Chrome HTTPS',
    connNone: 'Disconnected', connDemo: 'Demo Mode', connScanning: 'Scanning…', connPairing: 'Pairing…',
    connOk: 'Connected', connLost: 'Connection lost', connReconn: 'Reconnecting ({a}/{b})…', connDisc: 'Disconnected', connErr: 'Connection error',
    btnConnect: 'Connect', btnDisc: 'Disconnect', btnConfirmDisc: 'Sure?',
    toastDemoOff: 'Demo mode disabled', toastDemoOn: 'Demo mode enabled',
    bleQuickTag: 'Quick Connect', bleConnectNow: 'Connect →', bleQuickConnecting: 'Quick connecting saved device…',
    toastQuickConn: 'Quick connected to {name}', logQuickFail: 'Quick connect failed: {msg}', toastQuickRetry: 'Cooler not found — rescanning…',
    bleScanningTitle: 'Scanning Bluetooth devices…', bleScanningSub: 'Auto-stops in 10s · Tap cooler to connect', bleScanningBtn: 'Scanning',
    bleScanFailTitle: 'Direct scan failed', bleScanFailSub: 'Tap "Use system scanner" below',
    bleRescan: 'Rescan', bleFoundCount: 'Found {n} device(s)',
    bleEmptyScanning: 'Searching for nearby coolers…', bleEmptyIdle: 'No devices found. Tap Rescan or move closer.',
    bleGenericDev: 'BLE Device ({tail})', blePairing: 'Pairing {name}…',
    toastConnOk: 'Cooler connected!', logPairErr: 'PAIR ERROR: {msg}', toastPairErr: 'Pair failed: {msg}',
    blePairFail: 'Pairing failed — please retry', logConnErr: 'CONNECT ERROR: {msg}', toastErr: 'Error: {msg}',
    logBleDropped: 'Unexpected BLE disconnect!', logBleDiscUser: 'Disconnected by user.', toastDisc: 'Disconnected',
    // B1 Table labels
    stOk: 'ok', stUnc: 'unconf', stUnk: 'unk', b1On: 'ON', b1Off: 'OFF', b1Other: 'other',
    b1dCmd: 'B1 Command', b1dFlag: 'Firmware flag', b1dPwr: 'Power', b1dMode: 'Mode', b1dTemp: 'Temp',
    b1dLvl: 'Level', b1dVolt: 'USB-C Voltage', b1dRsvOk: 'Reserved / Error = 0', b1dRsvErr: 'Flag/Error', b1dPwrW: 'Power Draw',
    b1dTsHi: 'TS High', b1dTsLo: 'TS Low'
  }
};

function t(key, vars = null) {
  let s = (I18N[cfg.lang] && I18N[cfg.lang][key]) || I18N.vi[key] || key;
  if (vars && typeof s === 'string') {
    s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''));
  }
  return s;
}
const modeLabel = code => code === 0x15 ? t('modeCustom') : (MODE_NAME[code] || ('0x' + h2(code)));

function applyLang() {
  const isEn = cfg.lang === 'en';
  document.documentElement.lang = isEn ? 'en' : 'vi';
  TAB_TITLES.ctrl = t('tabCtrl'); TAB_TITLES.led = t('tabLed'); TAB_TITLES.chart = t('tabChart'); TAB_TITLES.tx = t('tabTx');
  if ($('hTitle')) $('hTitle').textContent = TAB_TITLES[curTab] || TAB_TITLES.ctrl;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  if ($('bForceOff')) $('bForceOff').textContent = t('bForceOff');
  if ($('bAckAlert')) $('bAckAlert').textContent = t('bAckAlert');
  if ($('bRec')) $('bRec').textContent = state.recording ? t('btnRecStop') : t('btnRecStart');
  if ($('bCsv')) $('bCsv').textContent = `${t('csvExport')} (${state.csvRows.length})`;
  if ($('updStatus') && !latestReleaseUrl) $('updStatus').innerHTML = t('updInit', { ver: APP_VERSION });
  document.querySelectorAll('#langSeg button').forEach(b => b.classList.toggle('active', b.dataset.langOpt === cfg.lang));
  if ($('langNowBadge')) $('langNowBadge').textContent = isEn ? 'English' : 'Tiếng Việt';

  applyTheme();
  if (typeof buildLedButtons === 'function' && $('ledPresetGrid')) buildLedButtons();
  if (typeof renderConnUi === 'function') renderConnUi();
  if (typeof refreshTransportBadge === 'function') refreshTransportBadge();
  if (typeof updLedUi === 'function') updLedUi();
  if ($('b1Tbody')) { initB1Table(); if (state.actual.b1) renderB1Table(); }
  if ($('diffBox')) renderDiffBox();
  if ($('presetList')) renderPresets();
  if ($('sessList')) renderSessionList();
  renderSessionLive();
  renderPendingBar();
  renderFromTruth();
  renderTimerUi();
  updateTimerPreview();
  if (state.actual.hasB9 && $('ledSyncBadge')) {
    const lName = (typeof ledName === 'function') ? ledName(state.actual.led) : ('LED ' + state.actual.led);
    $('ledSyncBadge').textContent = `${lName} · ${t('ledBrightShort')} ${state.actual.b0} · ${t('ledSpeedShort')} ${state.actual.b2}`;
  }
  if ($('heroAge')) {
    $('heroAge').textContent = state.actual.lastB1At
      ? t('heroAge', { sec: Math.floor((Date.now() - state.actual.lastB1At) / 1000) })
      : t('heroAgeWait');
  }
  if ($('teleChart') && curTab === 'chart') drawChart();
  syncPivaCards();
}
window.setLang = lang => {
  cfg.lang = lang === 'en' ? 'en' : 'vi';
  applyLang(); saveCfg();
  toast(cfg.lang === 'en' ? 'Switched to English' : 'Đã chuyển sang Tiếng Việt');
};

if (sysDarkMq) {
  const onSysTheme = () => { if (cfg.theme === 'auto') applyTheme(); };
  if (sysDarkMq.addEventListener) sysDarkMq.addEventListener('change', onSysTheme);
  else if (sysDarkMq.addListener) sysDarkMq.addListener(onSysTheme);
}

let rangeRaf = null;
function paintRange(el) {
  if (!el) return;
  const min = Number(el.min || 0), max = Number(el.max || 100), val = Number(el.value || 0);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  const track = isDarkActive() ? '#2a313e' : '#dfe2e6';
  el.style.background = `linear-gradient(90deg,#64d12a 0%,#64d12a ${pct}%,${track} ${pct}%,${track} 100%)`;
}
function paintRangeRaf(el) {
  if (rangeRaf) cancelAnimationFrame(rangeRaf);
  rangeRaf = requestAnimationFrame(() => { paintRange(el); rangeRaf = null; });
}

function buildColorRings(rbId, whId, r = 85) {
  const rb = $(rbId), wh = $(whId);
  if (rb) {
    const p = [];
    for (let i = 0; i < 36; i++) {
      const a1 = (i / 36) * Math.PI * 2, a2 = ((i + 1.2) / 36) * Math.PI * 2;
      p.push(`<path d="M${(120 + r * Math.cos(a1)).toFixed(1)} ${(120 + r * Math.sin(a1)).toFixed(1)}A${r} ${r} 0 0 1 ${(120 + r * Math.cos(a2)).toFixed(1)} ${(120 + r * Math.sin(a2)).toFixed(1)}" stroke="hsl(${Math.round(i * 10)},96%,54%)"/>`);
    }
    rb.innerHTML = p.join('');
  }
  if (wh) {
    const cols = ['#ff2a3c', '#f59e0b', '#64d12a', '#00d4ff', '#3b82f6', '#a855f7'];
    const p = [];
    for (let i = 0; i < 6; i++) {
      const a1 = (i / 6) * Math.PI * 2 + 0.08, a2 = ((i + 0.78) / 6) * Math.PI * 2;
      p.push(`<path d="M${(120 + r * Math.cos(a1)).toFixed(1)} ${(120 + r * Math.sin(a1)).toFixed(1)}A${r} ${r} 0 0 1 ${(120 + r * Math.cos(a2)).toFixed(1)} ${(120 + r * Math.sin(a2)).toFixed(1)}" stroke="${cols[i]}"/>`);
    }
    wh.innerHTML = p.join('');
  }
}
function buildFanBlades(elId, count = 11) {
  const g = $(elId);
  if (!g) return;
  const p = [];
  for (let i = 0; i < count; i++) {
    p.push(`<path d="M120 96C136 82 162 72 184 82C170 96 150 108 130 113Z" transform="rotate(${(i * 360 / count).toFixed(2)} 120 120)"/>`);
  }
  g.innerHTML = p.join('');
}

const cfg = { ...DEFAULT_CFG, devId: DEFAULT_CFG.devId.slice() };

const state = {
  demo: false, connected: false, transport: 'none',
  actual: {
    hasB1: false, pwr: null, mode: null, temp: null, lvl: null, b18: null, pwrW: null,
    b1: null, prevB1: null, lastB1At: 0,
    hasB9: false, led: null, b0: null, b2: null, rgb: null, b9: null
  },
  optimistic: null, inferred: null, pending: null,
  stats: { ok: 0, badCs: 0, frag: 0, minT: null, maxT: null, maxW: null, sumW: 0, cntW: 0, wh: 0, lastWhTs: 0, peakV: 0, lowVoltTicks: 0 },
  session: { active: false, startedAt: 0, startTemp: null, minTemp: null, t0Sec: null, t10Sec: null, sumW: 0, maxW: 0, sumV: 0, cnt: 0, wh: 0 },
  fanGuard: { highWStartAt: 0, baseTemp: null, tripped: false },
  softStop: { active: false, token: 0, timer: null },
  history: [], recording: false, csvRows: [], snaps: { c100: null, turbo: null },
  ledUi: { id: 6, rgb: [255, 42, 60], dragging: false, lastInteract: 0 },
  sliderDragging: false, alertMutedUntil: 0, lastBeepAt: 0,
  timer: { active: false, pendingOff: false, endAt: 0, choice: 15, lastMins: 15 }
};

let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

const TAB_TITLES = { ctrl: 'Kiri TH28 Pro Max', led: 'Điều chỉnh màu', chart: 'Biểu đồ & cảnh báo', tx: 'Cài đặt & kết nối' };
let curTab = 'ctrl';
function showTab(name) {
  if (!TAB_TITLES[name]) name = 'ctrl';
  curTab = name;
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
  if ($('hTitle')) $('hTitle').textContent = TAB_TITLES[name];
  if ($('bBack')) $('bBack').classList.toggle('hide', name === 'ctrl');
  if ($('bMenu')) $('bMenu').classList.toggle('hide', name === 'tx');
  if (name === 'led') { updColorUi(); updLedUi(); }
  if (name === 'chart') drawChart();
  if (name === 'tx' && $('accB1')?.open) renderB1Table();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
window.switchTab = name => {
  if (name === curTab) return;
  try {
    if (name === 'ctrl') { if (history.state && history.state.kiriTab) { history.back(); return; } }
    else if (curTab === 'ctrl') history.pushState({ kiriTab: name }, '');
    else history.replaceState({ kiriTab: name }, '');
  } catch (_) {}
  showTab(name);
};
window.goBack = () => window.switchTab('ctrl');
window.openTx = anchor => {
  const isChart = anchor === 'chart' || anchor === 'protectCard';
  window.switchTab(isChart ? 'chart' : 'tx');
  setTimeout(() => {
    const el = $(anchor === 'chart' ? 'protectCard' : anchor);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 80);
};
window.addEventListener('popstate', () => showTab(history.state && history.state.kiriTab ? history.state.kiriTab : 'ctrl'));

// ================= PENDING / TIMEOUT =================
function startPending(label, checkFn, retryFn, uiHint = {}, timeoutMs = 4500) {
  clearPending();
  state.pending = { label, checkFn, retryFn, uiHint, startedAt: Date.now(), failed: false, timerId: setTimeout(onPendingTimeout, timeoutMs) };
  renderPendingBar(); renderFromTruth();
}
function checkPendingSatisfied() {
  const p = state.pending;
  if (p && p.checkFn(state.actual)) { log(`Xác nhận OK: ${p.label}`); clearPending(); }
}
function onPendingTimeout() {
  if (!state.pending) return;
  state.pending.failed = true; state.optimistic = null;
  log(`HẾT THỜI GIAN CHỜ: ${state.pending.label}`);
  renderPendingBar(); renderFromTruth();
}
function clearPending() {
  if (state.pending && state.pending.timerId) clearTimeout(state.pending.timerId);
  state.pending = null; renderPendingBar(); renderFromTruth();
}
function renderPendingBar() {
  const bar = $('pendingBar'), p = state.pending;
  if (!bar) return;
  if (!p) { bar.className = 'banner'; return; }
  if (p.failed) {
    bar.className = 'banner show error';
    $('pendingSpin').style.display = 'none';
    $('pendingTxt').textContent = t('pendingFail', { label: p.label });
    $('bRetry').style.display = 'inline-block'; $('bDismiss').style.display = 'inline-block';
  } else {
    bar.className = 'banner show pending';
    $('pendingSpin').style.display = 'block';
    $('pendingTxt').textContent = t('pendingWait', { label: p.label });
    $('bRetry').style.display = 'none'; $('bDismiss').style.display = 'none';
  }
}

// ================= RENDER UI =================
function renderFromTruth() {
  const a = state.actual, eff = getEffectiveB1(), st = state.stats, p = state.pending;

  document.querySelectorAll('.pending-btn').forEach(el => el.classList.remove('pending-btn'));
  if (p && !p.failed && p.uiHint) {
    if (p.uiHint.btnId && $(p.uiHint.btnId)) $(p.uiHint.btnId).classList.add('pending-btn');
    if (p.uiHint.mode !== undefined) {
      const mBtn = document.querySelector(`[data-mode="${p.uiHint.mode}"]`);
      if (mBtn) mBtn.classList.add('pending-btn');
    }
  }

  const fans = [$('fanBlades'), $('ledFanBlades')];
  if (!eff.hasB1) {
    if ($('pwrBadge')) {
      $('pwrBadge').textContent = state.connected ? t('pwrWaitB1') : t('pwrNotConn');
      $('pwrBadge').className = 'badge';
    }
    if ($('heroMode')) $('heroMode').textContent = t('heroModeWait');
    if ($('chargerBadge')) $('chargerBadge').textContent = t('chargerWait');
    if ($('subMode')) $('subMode').textContent = t('subModeWait');
    fans.forEach(f => f && f.classList.remove('spinning'));
    return;
  }

  $('pwrBadge').textContent = eff.pwr ? t('pwrOn') : t('pwrOff');
  $('pwrBadge').className = 'badge ' + (eff.pwr ? 'on' : 'err');

  const mName = modeLabel(eff.mode);
  const avgW = st.cntW ? (st.sumW / st.cntW).toFixed(1) : '--';

  if (a.hasB1) {
    const v = a.b18 / 10;
    const amp = v > 0.5 ? (a.pwrW / v).toFixed(2) : '--';
    $('heroTemp').textContent = a.temp;
    $('heroPwr').textContent = a.pwrW;
    $('heroVolt').textContent = `${v.toFixed(1)} V`;
    $('valTemp').textContent = `${a.temp} °C`;
    $('subTemp').textContent = `Min ${st.minT ?? '--'}° | Max ${st.maxT ?? '--'}°`;
    $('valPwr').textContent = `${a.pwrW} W`;
    $('subPwr').textContent = `Max ${st.maxW ?? '--'}W | ${t('subPwrAvg')} ${avgW}W`;
    $('valVolt').textContent = `${v.toFixed(1)} V`;
    $('subVolt').textContent = `~${amp} A · ${st.wh.toFixed(2)} Wh`;
    updateChargerBadge(a, v);
  }

  $('heroLvl').textContent = eff.mode === 0x15 ? `${eff.lvl}%` : mName;
  $('heroMode').textContent = !eff.pwr
    ? t('heroOff')
    : (eff.mode === 0x15 ? t('heroCustomPct', { lvl: eff.lvl }) : t('heroModeFmt', { name: mName }));
  $('modeDot').style.background = eff.pwr ? 'var(--acc)' : '#52525b';
  $('valLvl').textContent = eff.mode === 0x15 ? `${eff.lvl}%` : mName;
  $('subMode').textContent = `mode=0x${h2(eff.mode)} | b17=${eff.lvl}`;

  $('bPwrToggle').classList.toggle('is-on', eff.pwr === true);
  if (eff.pwr) {
    let speedNorm = 0.55;
    if (eff.mode === 0x11) speedNorm = 0.3;
    else if (eff.mode === 0x12) speedNorm = 0.58;
    else if (eff.mode === 0x13) speedNorm = 0.88;
    else if (eff.mode === 0x14) speedNorm = clamp((a.pwrW || 18) / 32, 0.3, 0.9);
    else if (eff.mode === 0x15) speedNorm = clamp((eff.lvl || 50) / 100, 0.18, 1);
    const dur = (1.6 - speedNorm * 1.28).toFixed(2) + 's';
    fans.forEach(f => { if (f) { f.style.setProperty('--fan-dur', dur); f.classList.add('spinning'); } });
  } else {
    fans.forEach(f => f && f.classList.remove('spinning'));
  }

  $('inferWrap').innerHTML = (eff.mode === 0x15 && eff.lvl === 100)
    ? `<span class="tag-infer">${state.inferred === 'turbo' ? 'Turbo' : '100%'}</span>` : '';

  $('bPwrOn').classList.toggle('pwr-on', eff.pwr === true);
  $('bPwrOff').classList.toggle('pwr-off', eff.pwr === false);
  document.querySelectorAll('[data-mode]').forEach(btn => {
    btn.classList.toggle('active', eff.pwr && Number(btn.dataset.mode) === eff.mode);
  });

  const is100 = eff.pwr && eff.mode === 0x15 && eff.lvl === 100;
  $('bTurboOn').classList.toggle('turbo-on', is100);
  if ($('turboSwitch')) $('turboSwitch').classList.toggle('is-on', is100);

  document.querySelectorAll('#lvlChips button').forEach(btn => {
    const c = Number(btn.dataset.chip);
    btn.classList.toggle('chip-on', eff.pwr && ((c === 0 && eff.mode === 0x14) || (c > 0 && eff.mode === 0x15 && eff.lvl === c)));
  });

  if (!state.sliderDragging && !rampTimer) {
    $('lvlSlider').value = eff.mode === 0x15 ? eff.lvl : 0;
    paintRange($('lvlSlider'));
    $('lvlVal').textContent = eff.mode === 0x15 ? eff.lvl : mName;
    $('lvlInfo').textContent = eff.mode === 0x15 ? t('lvlInfoReal', { lvl: eff.lvl }) : t('lvlInfoMode', { name: mName });
  }
  if (typeof applyAmbientLedTheme === 'function') applyAmbientLedTheme();
}

// ================= ĐIỀU KHIỂN LẠNH =================
function stopRamp() { rampToken++; if (rampTimer) { clearTimeout(rampTimer); rampTimer = null; } }
function pollSoon(cmd = 'B1') {
  setTimeout(() => {
    if (cmd === 'B9') enqueueCmd(cfg.pollCmdB9, cfg.pollExtB9, { priority: true, quiet: true }).catch(() => {});
    else enqueueCmd(cfg.pollCmdB1, cfg.pollExtB1, { priority: true, quiet: true }).catch(() => {});
  }, 240);
}
window.manualPollPair = () => {
  enqueueCmd(cfg.pollCmdB1, cfg.pollExtB1, { priority: true }).catch(() => {});
  enqueueCmd(cfg.pollCmdB9, cfg.pollExtB9, { priority: true }).catch(() => {});
  toast(t('toastPollSent'));
};
window.onMainPowerToggle = () => {
  if (!state.connected && !state.demo) { toast(t('toastConnectFirst')); return; }
  const eff = getEffectiveB1();
  reqPower(eff.hasB1 ? !eff.pwr : true);
};
function cancelSoftStop() {
  state.softStop.token++;
  if (state.softStop.timer) { clearTimeout(state.softStop.timer); state.softStop.timer = null; }
  state.softStop.active = false;
  if ($('softStopBar')) $('softStopBar').classList.remove('show');
}
window.forcePowerOffNow = () => {
  cancelSoftStop();
  reqPower(false, { forceImmediate: true });
};
window.reqPower = (on, opts = {}) => {
  stopRamp(); clearTimeout(nudgeTimer);
  if (on) {
    cancelSoftStop();
    if (state.timer.pendingOff) cancelSleepTimer(true);
  } else {
    cancelModeLedSeq();
    if (typeof stopLedShow === 'function') stopLedShow(true);
    if (!opts.fromTimer && (state.timer.active || state.timer.pendingOff)) cancelSleepTimer(true);
    const a = state.actual;
    const isHeavy = a.hasB1 && a.pwr && (a.mode === 0x13 || (a.mode === 0x15 && a.lvl >= 70) || a.pwrW >= 24);
    if (!opts.forceImmediate && cfg.softStop && isHeavy && !state.softStop.active) {
      startSoftStop();
      return;
    }
    cancelSoftStop();
  }
  setOptimistic({ pwr: on }, 800);
  startPending(on ? t('pwrOn') : t('pwrOff'), a => a.hasB1 && a.pwr === on, () => reqPower(on, { forceImmediate: true }), { btnId: 'bPwrToggle' });
  enqueueCmd(0xB4, [on ? 1 : 0], { priority: true, coalesce: false }).then(() => pollSoon('B1')).catch(() => {});
};
function startSoftStop() {
  cancelSoftStop();
  const tok = state.softStop.token;
  state.softStop.active = true;
  const steps = [60, 30, 15];
  const bar = $('softStopBar'), txt = $('softStopTxt');
  if (bar) bar.classList.add('show');
  log('Soft Stop: 60% → 30% → 15% → OFF');
  (async () => {
    try {
      if (!state.actual.hasB1 || state.actual.mode !== 0x15) {
        await enqueueCmd(0xB5, [0x15], { priority: true });
        await sleep(120);
      }
      for (let i = 0; i < steps.length; i++) {
        if (tok !== state.softStop.token || (!state.connected && !state.demo)) return;
        const lv = steps[i];
        if (txt) txt.textContent = t('softStopStep', { lv, step: i + 1 });
        await enqueueCmd(0xB6, [lv], { priority: true });
        await new Promise(r => { state.softStop.timer = setTimeout(r, 3400); });
      }
      if (tok !== state.softStop.token) return;
      cancelSoftStop();
      reqPower(false, { forceImmediate: true });
    } catch (_) { cancelSoftStop(); }
  })();
}
window.reqMode = (modeCode, opts = {}) => {
  stopRamp(); clearTimeout(nudgeTimer); state.inferred = null;
  setOptimistic({ pwr: true, mode: modeCode }, 800);
  const label = t('heroModeFmt', { name: modeLabel(modeCode) });
  startPending(label, a => a.hasB1 && a.pwr && a.mode === modeCode, () => reqMode(modeCode, opts), { mode: modeCode });
  (async () => {
    if (state.actual.hasB1 && !state.actual.pwr) { await enqueueCmd(0xB4, [1], { priority: true, coalesce: false }); await sleep(110); }
    await enqueueCmd(0xB5, [modeCode & 0xFF], { priority: true });
    if (!opts.skipModeLed) triggerModeLed(modeCode);
    pollSoon('B1');
  })().catch(() => {});
};
window.reqLevel = (targetLvl, source = 'custom', opts = {}) => {
  clearTimeout(nudgeTimer); stopRamp();
  const tok = rampToken, lvl = clamp(targetLvl, 0, 100);
  if (lvl === 0) {
    state.inferred = null;
    setOptimistic({ pwr: true, mode: 0x14 }, 850);
    startPending('Turbo → AI', a => a.hasB1 && a.mode === 0x14, () => reqLevel(0, 'ai', opts), { btnId: 'bTurboOn', mode: 0x14 });
    (async () => {
      await enqueueCmd(0xB6, [0x03], { priority: true }); await sleep(120);
      if (tok !== rampToken) return;
      await enqueueCmd(0xB5, [0x14], { priority: true });
      if (!opts.skipModeLed) triggerModeLed(0x14);
      pollSoon('B1');
    })().catch(() => {});
    return;
  }
  state.inferred = lvl === 100 ? source : 'custom';
  setOptimistic({ pwr: true, mode: 0x15, lvl }, 850);
  const curActual = (state.actual.hasB1 && state.actual.mode === 0x15) ? state.actual.lvl : 10;
  const useRamp = $('chkRamp').checked && Math.abs(lvl - curActual) > 15;
  const steps = useRamp ? Math.ceil(Math.abs(lvl - curActual) / 15) : 1;
  const label = (lvl === 100 && source === 'turbo') ? 'Turbo (100%)' : t('heroCustomPct', { lvl });

  startPending(label, a => a.hasB1 && a.pwr && a.mode === 0x15 && a.lvl === lvl, () => reqLevel(lvl, source, opts), { btnId: source === 'turbo' ? 'bTurboOn' : null }, 4500 + steps * 550);
  if (lvl === 100 && source === 'turbo' && !opts.skipModeLed) triggerModeLed('turbo');

  (async () => {
    if (state.actual.hasB1 && !state.actual.pwr) { await enqueueCmd(0xB4, [1], { priority: true, coalesce: false }); await sleep(110); }
    if (!state.actual.hasB1 || state.actual.mode !== 0x15) { await enqueueCmd(0xB5, [0x15], { priority: true }); await sleep(120); }
    if (tok !== rampToken) return;
    if (!useRamp) { $('wSub').textContent = t('wSubSent', { lvl }); await enqueueCmd(0xB6, [lvl], { priority: true }); pollSoon('B1'); return; }
    let cur = curActual;
    const step = async () => {
      if (tok !== rampToken) return;
      const rem = lvl - cur; cur += Math.sign(rem) * Math.min(15, Math.abs(rem));
      $('wSub').textContent = t('wSubRamp', { cur, target: lvl });
      await enqueueCmd(0xB6, [cur], { priority: true }).catch(() => {});
      if (cur !== lvl) rampTimer = setTimeout(step, 450);
      else { rampTimer = null; $('wSub').textContent = t('wSubSent', { lvl }); pollSoon('B1'); }
    };
    step();
  })().catch(() => {});
};
window.nudgeLvl = d => {
  const nx = clamp((Number($('lvlSlider').value) || 0) + d, 0, 100);
  $('lvlSlider').value = nx; paintRangeRaf($('lvlSlider'));
  $('lvlVal').textContent = nx; $('wSub').textContent = nx === 0 ? t('wSubWillAi') : t('wSubWillLvl', { lvl: nx });
  clearTimeout(nudgeTimer); nudgeTimer = setTimeout(() => reqLevel(nx, 'custom'), 420);
};

// ================= HẸN GIỜ TẮT BỀN BỈ (LOCALSTORAGE + WEB WORKER + NATIVE + XÁC NHẬN B1) =================
const TIMER_KEY = 'th28_sleep_timer_v1';
let timerTick = null, timerWorker = null, timerWorkerUrl = null;
let lastOffRetryAt = 0;

function fmtDuration(totalSec) {
  const s = Math.max(0, Math.ceil(totalSec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = n => String(n).padStart(2, '0');
  return h > 0 ? `${p(h)}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}
function fmtMinsVi(mins) {
  const m = Math.max(1, Math.round(mins)), h = Math.floor(m / 60), rem = m % 60;
  if (h > 0 && rem > 0) return `${h} ${t('tUnitH')} ${rem} ${t('tUnitM')}`;
  return h > 0 ? `${h} ${t('tUnitH')}` : `${rem} ${t('tUnitM')}`;
}
function fmtEta(ms) { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

function persistTimer() {
  try {
    if (!state.timer.active && !state.timer.pendingOff) {
      localStorage.removeItem(TIMER_KEY);
      return;
    }
    localStorage.setItem(TIMER_KEY, JSON.stringify({
      active: !!state.timer.active,
      pendingOff: !!state.timer.pendingOff,
      endAt: state.timer.endAt || 0,
      lastMins: state.timer.lastMins || 15
    }));
  } catch (_) {}
}
function startTimerLoop() {
  stopTimerLoop();
  try {
    const blob = new Blob(['setInterval(()=>postMessage(1),1000);'], { type: 'application/javascript' });
    timerWorkerUrl = URL.createObjectURL(blob);
    timerWorker = new Worker(timerWorkerUrl);
    timerWorker.onmessage = onTimerTick;
  } catch (_) {
    timerTick = setInterval(onTimerTick, 1000);
  }
}
function stopTimerLoop() {
  if (timerWorker) { try { timerWorker.terminate(); } catch (_) {} timerWorker = null; }
  if (timerWorkerUrl) { try { URL.revokeObjectURL(timerWorkerUrl); } catch (_) {} timerWorkerUrl = null; }
  if (timerTick) { clearInterval(timerTick); timerTick = null; }
}

window.openTimerSheet = () => { $('timerSheet').classList.add('show'); updateTimerPreview(); renderTimerUi(); };
window.closeTimerSheet = () => $('timerSheet').classList.remove('show');
window.selectTimerPreset = val => {
  state.timer.choice = val;
  document.querySelectorAll('#timerPills .t-pill').forEach(b => b.classList.toggle('active', String(b.dataset.min) === String(val)));
  $('tCustomBox').classList.toggle('show', val === 'custom');
  updateTimerPreview();
};
window.nudgeTimerMin = d => {
  const el = $('tCustomMin');
  el.value = clamp((Number(el.value) || 0) + d, 0, 720);
  updateTimerPreview();
};
window.updateTimerPreview = () => {
  const el = $('tCustomMin'), pv = $('tCustomPreview');
  if (!el || !pv) return;
  const raw = Number(el.value);
  if (!raw || raw <= 0) {
    pv.className = 't-preview hint';
    pv.textContent = t('tPreviewHint');
    return;
  }
  const m = clamp(raw, 1, 720);
  pv.className = 't-preview';
  pv.textContent = t('tPreviewFmt', { dur: fmtMinsVi(m), eta: fmtEta(Date.now() + m * 60000) });
};
window.confirmSleepTimer = () => {
  if (!state.connected && !state.demo) { toast(t('toastConnectFirst')); return; }
  let mins = Number(state.timer.choice);
  if (state.timer.choice === 'custom') {
    const raw = Number($('tCustomMin').value);
    if (!raw || raw <= 0) { toast(t('toastTimerMinErr')); $('tCustomMin').focus(); return; }
    mins = clamp(raw, 1, 720);
  }
  startSleepTimer(mins);
  closeTimerSheet();
};
window.toggleTimerQuick = () => {
  if (state.timer.active || state.timer.pendingOff) cancelSleepTimer();
  else openTimerSheet();
};
function startSleepTimer(mins) {
  state.timer.active = true;
  state.timer.pendingOff = false;
  state.timer.lastMins = mins;
  state.timer.endAt = Date.now() + mins * 60000;
  lastOffRetryAt = 0;
  persistTimer();
  nativeScheduleSleepTimer(state.timer.endAt, mins);
  startTimerLoop();
  renderTimerUi();
  const dur = fmtMinsVi(mins);
  toast(t('toastTimerSet', { dur }));
  log(`Sleep timer set: ${dur} (${fmtEta(state.timer.endAt)})`);
}
window.cancelSleepTimer = (silent = false) => {
  state.timer.active = false;
  state.timer.pendingOff = false;
  state.timer.endAt = 0;
  lastOffRetryAt = 0;
  persistTimer();
  nativeCancelSleepTimer();
  stopTimerLoop();
  renderTimerUi();
  if (!silent) toast(t('toastTimerCancel'));
};
function restoreSleepTimer() {
  try {
    const nf = nativeConsumeTimerFired();
    if (nf?.confirmed) {
      localStorage.removeItem(TIMER_KEY);
      toast(t('toastTimerDone'));
      return;
    }
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && (saved.active || saved.pendingOff) && Number(saved.endAt) > 0) {
      state.timer.active = nf?.fired ? false : !!saved.active;
      state.timer.pendingOff = nf?.fired ? true : !!saved.pendingOff;
      state.timer.endAt = Number(saved.endAt);
      state.timer.lastMins = Number(saved.lastMins) || 15;
      if (state.timer.active && state.timer.endAt > Date.now()) {
        nativeScheduleSleepTimer(state.timer.endAt, state.timer.lastMins);
      }
      startTimerLoop();
      renderTimerUi();
      log(`Restored sleep timer (${fmtEta(state.timer.endAt)})`);
      if (state.timer.pendingOff || state.timer.endAt <= Date.now()) onTimerTick();
    }
     catch (_) {}
}
function checkSleepTimerConfirm(a) {
  if (!state.timer.pendingOff) return;
  if (a.hasB1 && a.pwr === false) {
    cancelSleepTimer(true);
    log('B1 confirm: sleep timer turned cooler OFF');
    toast(t('toastTimerDone'));
  }
}
function onTimerTick() {
  if (!state.timer.active && !state.timer.pendingOff) return;
  const now = Date.now();
  if (state.timer.pendingOff || state.timer.endAt - now <= 0) {
    if (!state.timer.pendingOff) {
      state.timer.pendingOff = true;
      state.timer.active = false;
      persistTimer();
      log('Sleep timer expired -> sending OFF until B1 confirms');
      toast(t('toastTimerExpired'));
      if ($('chkBeep')?.checked) { playBeep(); haptic(180); }
    }
    const overdueMs = Math.max(0, now - state.timer.endAt);
    if ((state.connected || state.demo) && now - lastOffRetryAt >= 1500) {
      const waitSoftStop = state.softStop.active && !document.hidden && overdueMs < 18000;
      if (!waitSoftStop) {
        lastOffRetryAt = now;
        const forceImmediate = document.hidden || overdueMs >= 18000 || (!cfg.softStop);
        reqPower(false, { forceImmediate, fromTimer: true });
        if (!$('chkPoll')?.checked || document.hidden) {
          enqueueCmd(cfg.pollCmdB1, cfg.pollExtB1, { quiet: true }).catch(() => {});
        }
      }
    }
    renderTimerUi();
    return;
  }
  renderTimerUi();
}
function onNativeTimerAlarm() {
  state.timer.pendingOff = true;
  state.timer.active = false;
  if (!state.timer.endAt) state.timer.endAt = Date.now();
  lastOffRetryAt = 0;
  persistTimer();
  log(t('logTimerNativeAlarm'));
  if ($('chkBeep')?.checked) { playBeep(); haptic(180); }
  onTimerTick();
}
function renderTimerBatButton() {
  const note = document.querySelector('#timerSheet .bat-note');
  if (!note) return;
  let btn = $('btnBatteryOpt');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'btnBatteryOpt';
    btn.type = 'button';
    btn.className = 'sm ghost';
    btn.style.cssText = 'width:100%;margin:-4px 0 12px;font-weight:700;';
    btn.onclick = () => { haptic(); window.openBatteryOptSettings(); };
    note.insertAdjacentElement('afterend', btn);
  }
  const ok = nativeIsIgnoringBattery() === true;
  btn.textContent = ok ? t('btnBatteryOptOk') : t('btnBatteryOpt');
  btn.style.borderColor = ok ? 'var(--acc)' : 'var(--bd-hi)';
  btn.style.color = ok ? 'var(--acc-ink)' : 'var(--txt)';
}

function renderTimerUi() {
     if ($('bCancelTimer')) $('bCancelTimer').disabled = !on;
  renderTimerBatButton();
}

  const on = state.timer.active || state.timer.pendingOff;
  const pending = !!state.timer.pendingOff;
  const str = pending
    ? t('timerPendingTxt')
    : fmtDuration(on ? Math.max(0, (state.timer.endAt - Date.now()) / 1000) : 0);
  if ($('timerSwitch')) $('timerSwitch').classList.toggle('is-on', on);
  if ($('timerCard')) $('timerCard').classList.toggle('active', on);
  if ($('timerCardSub')) {
    $('timerCardSub').textContent = pending
      ? t('timerPendingSub')
      : (on ? t('timerRemainSub', { str, eta: fmtEta(state.timer.endAt) }) : t('stateOff'));
  }
  if ($('heroTimerPill')) $('heroTimerPill').classList.toggle('show', on);
  if ($('heroTimerTxt')) $('heroTimerTxt').textContent = str;
  if ($('tLiveBox')) $('tLiveBox').classList.toggle('show', on);
  if ($('tLiveClock')) $('tLiveClock').textContent = pending ? '00:00:00' : str;
  if ($('tLiveEta')) {
    $('tLiveEta').textContent = pending
      ? (state.connected || state.demo ? t('timerSendingOff') : t('timerWaitBleOff'))
      : (on ? t('timerEtaEst', { eta: fmtEta(state.timer.endAt) }) : '');
  }
  if ($('bCancelTimer')) $('bCancelTimer').disabled = !on;
}

// ================= PRESETS =================
const DEFAULT_PRESETS = [
  { name: 'Chơi game (85%)', nameEn: 'Gaming (85%)', type: 'level', lvl: 85, source: 'custom', led: 6, b0: 85, b2: 74, rgb: [255, 42, 60] },
  { name: 'Mát êm (AI)', nameEn: 'Quiet Cool (AI)', type: 'mode', mode: 0x14, led: 1, b0: 55, b2: 50, rgb: [92, 0, 0] },
  { name: 'Đóng băng (Turbo)', nameEn: 'Deep Freeze (Turbo)', type: 'level', lvl: 100, source: 'turbo', led: 2, b0: 100, b2: 85, rgb: [0, 212, 255] }
];
const presetDisplayName = p => (cfg.lang === 'en' ? (p?.nameEn || DEFAULT_PRESETS.find(d => d.name === p?.name)?.nameEn || p?.name) : p?.name) || '';
let presets = [];
function loadPresets() {
  try { const raw = localStorage.getItem('th28_presets_v2'); presets = raw ? JSON.parse(raw) : DEFAULT_PRESETS.slice(); }
  catch (_) { presets = DEFAULT_PRESETS.slice(); }
  renderPresets();
}
function savePresets() { try { localStorage.setItem('th28_presets_v2', JSON.stringify(presets)); } catch (_) {} renderPresets(); }
function renderPresets() {
  if (!$('presetList')) return;
  $('presetList').innerHTML = presets.map((p, i) =>
    `<div class="preset-chip"><button class="p-apply" onclick="haptic();applyPreset(${i})">${escHtml(presetDisplayName(p))}</button><button class="p-del" onclick="delPreset(${i})" aria-label="${escHtml(t('ariaDel'))}">×</button></div>`
  ).join('');
}
window.openPresetModal = () => { $('presetNameInput').value = ''; $('presetModal').classList.add('show'); setTimeout(() => $('presetNameInput').focus(), 80); };
window.closePresetModal = () => $('presetModal').classList.remove('show');
window.confirmSavePreset = () => {
  const name = $('presetNameInput').value.trim();
  if (!name) { toast(t('toastPresetEmpty')); return; }
  const a = state.actual;
  presets.push({
    name, type: a.mode === 0x15 ? 'level' : 'mode',
    mode: a.mode || 0x14, lvl: a.lvl || 50, source: state.inferred || 'custom',
    led: state.ledUi.id, b0: Number($('b0Slider').value), b2: Number($('b2Slider').value), rgb: state.ledUi.rgb.slice()
  });
  savePresets(); closePresetModal(); toast(t('toastPresetSaved', { name }));
};
window.delPreset = i => { presets.splice(i, 1); savePresets(); };
window.applyPreset = i => {
  const p = presets[i]; if (!p) return;
  cancelModeLedSeq(); log(`Preset: ${p.name}`); toast(`Preset: ${presetDisplayName(p)}`);
  if (p.type === 'level') reqLevel(p.lvl, p.source || 'custom', { skipModeLed: true });
  else reqMode(p.mode, { skipModeLed: true });
  if (typeof stopLedShow === 'function') stopLedShow(true);
  if (p.led >= 0 && p.led <= 7) {
    state.ledUi.id = p.led;
    if (Array.isArray(p.rgb)) state.ledUi.rgb = p.rgb.slice();
    $('b0Slider').value = clamp(p.b0 ?? 100, 0, 100);
    $('b2Slider').value = clamp(p.b2 ?? 74, 0, 100);
    state.ledUi.lastInteract = Date.now();
    updColorUi(); updLedUi();
    setTimeout(() => enqueueCmd(0xB7, buildLedExtra(), { priority: true }).then(() => pollSoon('B9')).catch(() => {}), 260);
  }
};

// ================= BẢNG SOI 22 BYTE B1 =================
const B1_META = [
  { idx:0, st:'ok', desc: () => 'Header (0x6A)' }, { idx:1, st:'ok', desc: () => t('b1dCmd') },
  { idx:2, st:'ok', desc: () => 'DEV_ID [0]' }, { idx:3, st:'ok', desc: () => 'DEV_ID [1]' },
  { idx:4, st:'ok', desc: () => 'DEV_ID [2]' }, { idx:5, st:'ok', desc: () => 'DEV_ID [3]' },
  { idx:6, st:'ok', desc: () => 'DEV_ID [4]' }, { idx:7, st:'ok', desc: () => 'DEV_ID [5]' },
  { idx:8, st:'ok', desc: v => `Payload = ${v}B` }, { idx:9, st:'ok', desc: () => 'Version (0x01)' },
  { idx:10, st:'ok', desc: () => 'Echo seq' }, { idx:11, st:'ok', desc: () => t('b1dTsHi') },
  { idx:12, st:'ok', desc: () => t('b1dTsLo') }, { idx:13, st:'ok', desc: v => `${t('b1dFlag')} (0x${h2(v)})` },
  { idx:14, st:'ok', desc: v => `${t('b1dPwr')}: ${v === 1 ? t('b1On') : v === 0 ? t('b1Off') : t('b1Other')}` },
  { idx:15, st:'ok', desc: v => `${t('b1dMode')}: ${v === 0x15 ? t('modeCustom') : (MODE_NAME[v] || t('b1Other'))}` },
  { idx:16, st:'ok', desc: v => `${t('b1dTemp')}: ${v - 64} °C` },
  { idx:17, st:'ok', desc: v => `${t('b1dLvl')}: ${v}` },
  { idx:18, st:'ok', desc: v => `${t('b1dVolt')}: ${(v / 10).toFixed(1)} V` },
  { idx:19, st:'ok', desc: v => v === 0 ? t('b1dRsvOk') : `${t('b1dRsvErr')} (0x${h2(v)})` },
  { idx:20, st:'ok', desc: v => `${t('b1dPwrW')}: ${v} W` },
  { idx:21, st:'ok', desc: () => 'Checksum' }
];
const ST_CLASS = { ok: ['stOk', 'st-ok'], unc: ['stUnc', 'st-unc'], unk: ['stUnk', 'st-unk'] };
function initB1Table() {
  if (!$('b1Tbody')) return;
  $('b1Tbody').innerHTML = B1_META.map(m => {
    const [k, cls] = ST_CLASS[m.st];
    return `<tr id="b1r_${m.idx}"><td class="mono">b${String(m.idx).padStart(2,'0')}</td><td class="mono" id="b1h_${m.idx}">--</td><td id="b1d_${m.idx}">--</td><td id="b1m_${m.idx}">${m.desc(0)}</td><td><span class="st ${cls}">${escHtml(t(k))}</span></td></tr>`;
  }).join('');
}
function renderB1Table() {
  const cur = state.actual.b1, prev = state.actual.prevB1;
  if (!cur) return;
  $('rawB1').textContent = `B1 (${cur.length}B): ${toHex(cur)}`;
  B1_META.forEach(m => {
    const i = m.idx, v = cur[i], changed = prev && prev[i] !== v;
    $('b1h_' + i).textContent = h2(v); $('b1d_' + i).textContent = v;
    $('b1m_' + i).textContent = m.desc(v) + (changed ? ` [${h2(prev[i])}→${h2(v)}]` : '');
    $('b1r_' + i).classList.toggle('changed', !!changed);
  });
}
window.snapB1 = key => {
  if (!state.actual.b1) { toast(t('toastNoB1')); return; }
  state.snaps[key] = new Uint8Array(state.actual.b1);
  renderDiffBox(); toast(t('toastSnapped', { lbl: key === 'c100' ? '100%' : 'Turbo' }));
};
function renderDiffBox() {
  const el = $('diffBox'); if (!el) return;
  const a = state.snaps.c100, b = state.snaps.turbo;
  const ns = escHtml(t('diffNotSnapped'));
  const fmt = (pkt, other) => !pkt ? `<span style="color:var(--dim)">${ns}</span>` :
    Array.from(pkt).map((v, i) => (other && other[i] !== v && !(i >= 10 && i <= 12) && i !== 21) ? `<span class="diff-hi">${h2(v)}</span>` : h2(v)).join(' ');
  let summary = '';
  if (a && b) {
    const diffs = [];
    for (let i = 0; i < 22; i++) { if ((i >= 10 && i <= 12) || i === 21) continue; if (a[i] !== b[i]) diffs.push(`b${i}: ${h2(a[i])} vs ${h2(b[i])}`); }
    summary = diffs.length
      ? `<div style="margin-top:6px;color:#ef4444">${escHtml(t('diffFound', { d: diffs.join(', ') }))}</div>`
      : `<div style="margin-top:6px;color:var(--acc-ink)">${escHtml(t('diffSame'))}</div>`;
  }
  el.innerHTML = `<div><b>100%  :</b> ${fmt(a, b)}</div><div style="margin-top:4px"><b>Turbo :</b> ${fmt(b, a)}</div>${summary}`;
}
window.copyDiff = () => {
  const ns = t('diffNotSnapped');
  copyText(`B1 Custom 100: ${state.snaps.c100 ? toHex(state.snaps.c100) : `(${ns})`}\nB1 Turbo     : ${state.snaps.turbo ? toHex(state.snaps.turbo) : `(${ns})`}`, t('toastCopied'));
};

// ================= BIỂU ĐỒ & CSV & CẢNH BÁO =================
function drawChart() {
  const cv = $('teleChart'); if (!cv) return;
  const ctx = cv.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = cv.clientWidth || 320, cssH = 190;
  if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) {
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const dark = isDarkActive();
  const winSec = Number($('chartWin').value), now = Date.now();
  const data = winSec > 0 ? state.history.filter(d => now - d.ts <= winSec * 1000) : state.history;
  $('chartPts').textContent = t('chartPts', { n: data.length });

  const pad = { l: 34, r: 34, t: 10, b: 18 }, pw = cssW - pad.l - pad.r, ph = cssH - pad.t - pad.b;
  ctx.strokeStyle = dark ? '#2d3545' : '#dfe2e6'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const y = pad.t + (ph * i / 4); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(cssW - pad.r, y); ctx.stroke(); }
  if (data.length < 2) { ctx.fillStyle = dark ? '#8d96a5' : '#8a9099'; ctx.font = '12px system-ui'; ctx.fillText(t('chartWait'), pad.l + 8, pad.t + ph / 2); return; }

  const temps = data.map(d => d.temp), pwrs = data.map(d => d.pwrW);
  const minT = Math.min(-20, Math.floor(Math.min(...temps) - 2)), maxT = Math.max(25, Math.ceil(Math.max(...temps) + 2));
  const maxW = Math.max(40, Math.ceil(Math.max(...pwrs) + 5));
  const t0 = data[0].ts, tSpan = Math.max(1000, data[data.length - 1].ts - t0);
  const xOf = ts => pad.l + ((ts - t0) / tSpan) * pw, yOfT = tmp => pad.t + (1 - (tmp - minT) / (maxT - minT)) * ph, yOfW = w => pad.t + (1 - w / maxW) * ph;

  ctx.font = '10px monospace';
  ctx.fillStyle = '#4cc91f'; ctx.textAlign = 'right';
  ctx.fillText(maxT + '°', pad.l - 4, pad.t + 8); ctx.fillText(Math.round((maxT + minT) / 2) + '°', pad.l - 4, pad.t + ph / 2 + 3); ctx.fillText(minT + '°', pad.l - 4, pad.t + ph);
  ctx.fillStyle = '#3b82f6'; ctx.textAlign = 'left';
  ctx.fillText(maxW + 'W', cssW - pad.r + 4, pad.t + 8); ctx.fillText(Math.round(maxW / 2) + 'W', cssW - pad.r + 4, pad.t + ph / 2 + 3); ctx.fillText('0W', cssW - pad.r + 4, pad.t + ph);

  if ($('chkAlert').checked) {
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,42,60,.5)';
    [Number($('thHot').value), Number($('thCold').value)].forEach(v => { if (v >= minT && v <= maxT) { const y = yOfT(v); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(cssW - pad.r, y); ctx.stroke(); } });
    ctx.restore();
  }
  ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 2; ctx.beginPath();
  data.forEach((d, i) => { const x = xOf(d.ts), y = yOfW(d.pwrW); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
  ctx.strokeStyle = '#4cc91f'; ctx.lineWidth = 2.2; ctx.beginPath();
  data.forEach((d, i) => { const x = xOf(d.ts), y = yOfT(d.temp); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
}
window.resetStats = () => { state.history = []; Object.assign(state.stats, { minT: null, maxT: null, maxW: null, sumW: 0, cntW: 0, wh: 0, lastWhTs: 0, peakV: 0, lowVoltTicks: 0 }); renderFromTruth(); drawChart(); };
function buildCsvString() {
  return 'timestamp,power,mode,level,temp_c,power_w,input_voltage_v,inferred_flag,raw_b1_hex\n' +
    state.csvRows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
}
window.toggleRec = () => {
  state.recording = !state.recording;
  $('bRec').textContent = state.recording ? t('btnRecStop') : t('btnRecStart');
  $('bRec').classList.toggle('pwr-off', state.recording);
};
window.clearRec = () => { state.csvRows = []; $('bCsv').textContent = `${t('csvExport')} (0)`; toast(t('toastCsvCleared')); };
window.copyCsv = () => { if (!state.csvRows.length) { toast(t('toastCsvEmpty')); return; } copyText(buildCsvString(), t('toastCsvCopied', { n: state.csvRows.length })); };
window.exportCsv = () => {
  if (!state.csvRows.length) { toast(t('toastCsvEmpty')); return; }
  const blob = new Blob([buildCsvString()], { type: 'text/csv;charset=utf-8' }), url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `th28_log_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2500);
};
let sharedAudioCtx = null;
function playBeep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AC();
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
    const osc = sharedAudioCtx.createOscillator(), g = sharedAudioCtx.createGain();
    osc.type = 'sine'; osc.frequency.value = 880; g.gain.value = 0.12;
    osc.connect(g); g.connect(sharedAudioCtx.destination);
    osc.start(); osc.stop(sharedAudioCtx.currentTime + 0.18);
  } catch (_) {}
}
window.ackAlert = () => { state.alertMutedUntil = Date.now() + 60000; $('alertBar').classList.remove('show'); };
window.testBeep = () => { playBeep(); haptic(120); toast(cfg.lang === 'en' ? 'Beep / vibrate tested' : 'Đã test bíp / rung'); };

function triggerAlertBanner(msg) {
  if (Date.now() < state.alertMutedUntil) return;
  $('alertTxt').textContent = msg;
  $('alertBar').classList.add('show');
  if ($('chkBeep').checked && Date.now() - state.lastBeepAt > 4000) {
    state.lastBeepAt = Date.now(); playBeep(); haptic(180);
  }
}

function updateChargerBadge(a, volt) {
  const el = $('chargerBadge'); if (!el) return;
  if (!a.pwr) {
    el.textContent = t('chargerIdle', { v: volt.toFixed(1) });
    el.className = 'badge info';
    return;
  }
  const highDemand = a.mode === 0x13 || (a.mode === 0x15 && a.lvl >= 85);
  const weak = highDemand && (volt <= 9.5 || a.pwrW < 22);
  if (weak) {
    el.textContent = t('chargerWeak', { v: volt.toFixed(1), w: a.pwrW });
    el.className = 'badge warn';
  } else {
    el.textContent = t('chargerOk', { v: volt.toFixed(1) });
    el.className = 'badge on';
  }
}

function runProtectionGuards(a, volt) {
  let msg = '';
  const now = Date.now();

  if ($('chkAlert').checked) {
    const hot = Number($('thHot').value), cold = Number($('thCold').value);
    if (!Number.isNaN(hot) && a.temp > hot) msg = t('alertHot', { t: a.temp, th: hot });
    else if (!Number.isNaN(cold) && a.temp < cold) msg = t('alertCold', { t: a.temp, th: cold });
  }

  if (cfg.voltGuard && a.pwr && a.pwrW >= 12) {
    const sagDrop = state.stats.peakV >= 11 && (state.stats.peakV - volt) >= 1.5;
    const lowRail = state.stats.peakV >= 11 && volt <= 8.2;
    if (sagDrop || lowRail) {
      state.stats.lowVoltTicks++;
      if (state.stats.lowVoltTicks >= 3) {
        if (!msg) msg = t('alertVolt', { v: volt.toFixed(1), pk: state.stats.peakV.toFixed(1) });
        if (cfg.voltAutoDrop && (a.mode === 0x13 || (a.mode === 0x15 && a.lvl > 70))) {
          state.stats.lowVoltTicks = 0;
          log(`VOLT GUARD (${volt.toFixed(1)}V) -> Drop to 70%`);
          reqLevel(70, 'custom');
        }
      }
    } else {
      state.stats.lowVoltTicks = 0;
    }
  } else {
    state.stats.lowVoltTicks = 0;
  }

  const fg = state.fanGuard;
  if (cfg.fanGuard && a.pwr && a.pwrW >= 20) {
    if (!fg.highWStartAt) { fg.highWStartAt = now; fg.baseTemp = a.temp; fg.tripped = false; }
    else {
      const elapsed = (now - fg.highWStartAt) / 1000;
      const risingAnomaly = elapsed >= 45 && (a.temp - fg.baseTemp >= 4);
      const overheat = a.temp > 38;
      if (risingAnomaly || overheat) {
        msg = overheat
          ? t('alertOverheat', { t: a.temp })
          : t('alertFan', { w: a.pwrW, dt: a.temp - fg.baseTemp });
        if (cfg.fanAutoCut && !fg.tripped) {
          fg.tripped = true;
          log('FAN/OVERHEAT GUARD -> Auto cut power (B4 00)');
          reqPower(false, { forceImmediate: true });
        }
      }
    }
  } else {
    fg.highWStartAt = 0; fg.baseTemp = null; fg.tripped = false;
  }

  if (msg) triggerAlertBanner(msg);
  else $('alertBar').classList.remove('show');
}

// ================= BÁO CÁO PHIÊN CHƠI & SO SÁNH =================
let savedSessions = [];
function loadSessions() {
  try { savedSessions = JSON.parse(localStorage.getItem('th28_sessions_v1') || '[]'); }
  catch (_) { savedSessions = []; }
  renderSessionList();
}
function persistSessions() {
  try { localStorage.setItem('th28_sessions_v1', JSON.stringify(savedSessions.slice(0, 12))); } catch (_) {}
  renderSessionList();
}
function updateSessionMetrics(a, volt, dWh) {
  const s = state.session;
  if (a.pwr) {
    if (!s.active) {
      s.active = true; s.startedAt = a.lastB1At; s.startTemp = a.temp; s.minTemp = a.temp;
      s.t0Sec = a.temp <= 0 ? 0 : null; s.t10Sec = a.temp <= -10 ? 0 : null;
      s.sumW = 0; s.maxW = 0; s.sumV = 0; s.cnt = 0; s.wh = 0;
    }
    if (s.minTemp === null || a.temp < s.minTemp) s.minTemp = a.temp;
    const elapsedSec = Math.max(0, Math.round((a.lastB1At - s.startedAt) / 1000));
    if (s.t0Sec === null && a.temp <= 0) s.t0Sec = elapsedSec;
    if (s.t10Sec === null && a.temp <= -10) s.t10Sec = elapsedSec;
    s.sumW += a.pwrW; if (a.pwrW > s.maxW) s.maxW = a.pwrW;
    s.sumV += volt; s.cnt++; s.wh += dWh;
  }
  renderSessionLive();
}
function renderSessionLive() {
  const s = state.session;
  if (!$('ssDur')) return;
  if (!s.active || !s.startedAt) {
    $('ssDur').textContent = '00:00'; $('ssRange').textContent = '-- → --';
    $('ssRate').textContent = `-- ${t('sessUnitRate')}`; $('ssT0').textContent = '--';
    $('ssT10').textContent = '--'; $('ssWh').textContent = '0.00 Wh';
    return;
  }
  const sec = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
  const drop = (s.startTemp ?? 0) - (s.minTemp ?? 0);
  const rate = sec >= 10 ? (drop / (sec / 60)).toFixed(1) : '--';
  $('ssDur').textContent = fmtDuration(sec);
  $('ssRange').textContent = `${s.startTemp}° → ${s.minTemp}°`;
  $('ssRate').textContent = `${rate} ${t('sessUnitRate')}`;
  $('ssT0').textContent = s.t0Sec !== null ? `${s.t0Sec}s` : '--';
  $('ssT10').textContent = s.t10Sec !== null ? `${s.t10Sec}s` : '--';
  $('ssWh').textContent = `${s.wh.toFixed(2)} Wh`;
}
window.resetSession = () => {
  state.session = { active: false, startedAt: 0, startTemp: null, minTemp: null, t0Sec: null, t10Sec: null, sumW: 0, maxW: 0, sumV: 0, cnt: 0, wh: 0 };
  renderSessionLive();
  toast(cfg.lang === 'en' ? 'Started new session' : 'Đã tạo phiên đo mới');
};
window.saveCurrentSession = () => {
  const s = state.session;
  if (!s.active || !s.cnt) { toast(cfg.lang === 'en' ? 'No active session data' : 'Chưa có dữ liệu phiên để lưu'); return; }
  const sec = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
  const avgW = (s.sumW / s.cnt).toFixed(1), avgV = (s.sumV / s.cnt).toFixed(1);
  const pfx = cfg.lang === 'en' ? 'Session' : 'Phiên';
  const label = ($('sessLabelInput').value || '').trim() || `${pfx} ${new Date().toTimeString().slice(0, 5)} (${avgV}V)`;
  savedSessions.unshift({
    label, dur: fmtDuration(sec), startT: s.startTemp, minT: s.minTemp,
    t0: s.t0Sec, t10: s.t10Sec, avgW, maxW: s.maxW, avgV, wh: s.wh.toFixed(2)
  });
  $('sessLabelInput').value = '';
  persistSessions();
  toast(cfg.lang === 'en' ? 'Session saved' : 'Đã lưu báo cáo phiên');
};
window.delSession = i => { savedSessions.splice(i, 1); persistSessions(); };
function renderSessionList() {
  const el = $('sessList'); if (!el) return;
  if (!savedSessions.length) { el.innerHTML = ''; return; }
  el.innerHTML = savedSessions.map((x, i) => `<div class="sess-item">
    <div style="min-width:0">
      <b>${escHtml(x.label)} · ${x.dur}</b>
      <small>${x.startT}°→${x.minT}° · 0°C:${x.t0 ?? '--'}s · -10°C:${x.t10 ?? '--'}s · ${x.avgV}V · ${t('sessAvgShort')} ${x.avgW}W · ${x.wh}Wh</small>
    </div>
    <button class="sm ghost" onclick="delSession(${i})" aria-label="${escHtml(t('ariaDel'))}">×</button>
  </div>`).join('');
}

// ================= KIỂM TRA CẬP NHẬT (GITHUB RELEASES) =================
function parseSemver(v) {
  const clean = String(v || '').trim().replace(/^v/i, '');
  const [core, pre = ''] = clean.split('-');
  const nums = core.split('.').map(n => parseInt(n, 10) || 0);
  while (nums.length < 3) nums.push(0);
  return { nums, pre };
}
function isNewerVersion(remote, local) {
  const a = parseSemver(remote), b = parseSemver(local);
  for (let i = 0; i < 3; i++) if (a.nums[i] !== b.nums[i]) return a.nums[i] > b.nums[i];
  if (b.pre && !a.pre) return true;
  if (!b.pre && a.pre) return false;
  return a.pre > b.pre;
}
window.checkUpdates = async () => {
  const repo = $('cfgRepo').value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  if (!repo || !repo.includes('/')) { toast(t('updRepoErr')); return; }
  cfg.githubRepo = repo; saveCfg();
  const btn = $('bCheckUpd'), box = $('updStatus');
  btn.disabled = true; btn.textContent = t('btnCheckingUpd');
  box.className = 'upd-box'; box.textContent = t('updChecking', { repo });
  $('bOpenRel').style.display = 'none';
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(res.status === 404 ? t('updNotFound') : `HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list) || !list.length) {
      box.innerHTML = t('updNone', { repo: escHtml(repo), ver: APP_VERSION });
    } else {
      const latest = list[0], tag = latest.tag_name || latest.name || '';
      const apk = (latest.assets || []).find(a => /\.apk$/i.test(a.name || ''));
      latestReleaseUrl = apk?.browser_download_url || latest.html_url || `https://github.com/${repo}/releases`;
      if (isNewerVersion(tag, APP_VERSION)) {
        box.className = 'upd-box has-new';
        box.innerHTML = `${t('updHasNew', { tag: escHtml(tag), ver: APP_VERSION })}${latest.body ? '<br>' + escHtml(latest.body.slice(0, 140)) : ''}`;
        $('bOpenRel').textContent = apk ? t('btnDlApk') : t('btnOpenRel');
        $('bOpenRel').style.display = 'block';
        toast(t('toastNewVer', { tag }));
      } else {
        box.innerHTML = t('updLatest', { ver: APP_VERSION, tag: escHtml(tag) });
        toast(t('toastLatest'));
      }
    }
  } catch (e) {
    box.textContent = t('updFail', { msg: e.message || t('updCheckNet') });
    toast(t('toastUpdErr'));
  } finally { btn.disabled = false; btn.textContent = t('btnCheckUpd'); }
};
window.openReleaseUrl = () => { if (latestReleaseUrl) window.open(latestReleaseUrl, '_blank', 'noopener'); };

// ================= CẤU HÌNH, LOG & KHỞI TẠO =================
function applyCfgToForm() {
  $('txWriteMode').value = cfg.txWriteMode;
  $('chkAutoReconn').checked = !!cfg.autoReconn;
  $('chkScanAll').checked = !!cfg.scanAll;
  $('chkRamp').checked = !!cfg.ramp;
  $('chkModeLed').checked = cfg.modeLedSync !== false;
  if ($('chkBgLedShow')) $('chkBgLedShow').checked = cfg.bgLedShow !== false;
  $('chkAlert').checked = !!cfg.alert;
  $('chkBeep').checked = !!cfg.beep;
  $('chkVoltGuard').checked = cfg.voltGuard !== false;
  $('chkVoltAutoDrop').checked = !!cfg.voltAutoDrop;
  $('chkSoftStop').checked = cfg.softStop !== false;
  $('chkFanGuard').checked = cfg.fanGuard !== false;
  $('chkFanAutoCut').checked = cfg.fanAutoCut !== false;
  $('thHot').value = cfg.thHot; $('thCold').value = cfg.thCold;
  $('colorOrd').value = cfg.ord; $('cfgRepo').value = cfg.githubRepo || '';
  $('cfgDevId').value = toHex(cfg.devId);
  $('cfgSvc').value = cfg.svc; $('cfgWrt').value = cfg.wrt; $('cfgNtf').value = cfg.ntf;
  $('txCfgB1').value = h2(cfg.pollCmdB1) + (cfg.pollExtB1.length ? ' ' + toHex(cfg.pollExtB1) : '');
  $('txCfgB9').value = h2(cfg.pollCmdB9) + (cfg.pollExtB9.length ? ' ' + toHex(cfg.pollExtB9) : '');
}
function parsePollField(str, defCmd) { const b = parseHex(str); return b.length ? { cmd: b[0], ext: b.slice(1) } : { cmd: defCmd, ext: [] }; }
window.saveTxConfig = () => {
  try {
    const devId = parseHex($('cfgDevId').value);
    if (devId.length !== 6) throw new Error(t('errDevIdLen'));
    const b1 = parsePollField($('txCfgB1').value, 0xB1), b9 = parsePollField($('txCfgB9').value, 0xB9);
    cfg.devId = devId;
    cfg.svc = $('cfgSvc').value.trim() || DEFAULT_CFG.svc;
    cfg.wrt = $('cfgWrt').value.trim() || DEFAULT_CFG.wrt;
    cfg.ntf = $('cfgNtf').value.trim() || DEFAULT_CFG.ntf;
    cfg.pollCmdB1 = b1.cmd; cfg.pollExtB1 = b1.ext; cfg.pollCmdB9 = b9.cmd; cfg.pollExtB9 = b9.ext;
    cfg.txWriteMode = $('txWriteMode').value;
    saveCfg(); toast(t('toastTxSaved'));
  } catch (e) { toast(e.message); log('TX SAVE ERR: ' + e.message); }
};
window.resetTxConfig = () => {
  Object.assign(cfg, DEFAULT_CFG, { devId: DEFAULT_CFG.devId.slice(), pollExtB1: [], pollExtB9: [] });
  applyCfgToForm(); applyTheme(); applyLang(); saveCfg(); toast(t('toastResetDef'));
};
window.sendCustomHex = () => {
  try {
    const cmd = parseInt($('cCmd').value.trim(), 16);
    if (Number.isNaN(cmd)) throw new Error(t('errCmdBad'));
    enqueueCmd(cmd, parseHex($('cExt').value), { priority: true, coalesce: false });
    toast(t('toastSentCmd', { cmd: h2(cmd) }));
  } catch (e) { log('ERR: ' + e.message); toast(e.message); }
};
function copyText(txt, msg) {
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).then(() => toast(msg)).catch(() => fallbackCopy(txt, msg));
  else fallbackCopy(txt, msg);
}
function fallbackCopy(txt, msg) {
  const ta = document.createElement('textarea');
  ta.value = txt; ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
  document.body.appendChild(ta); ta.focus(); ta.select();
  try { ta.setSelectionRange(0, txt.length); } catch (_) {}
  try { const ok = document.execCommand('copy'); toast(ok ? msg : t('toastCopyFail')); } catch (_) { toast(t('toastCopyFail')); }
  ta.remove();
}
function log(s) {
  const ts = new Date().toTimeString().slice(0, 8), el = $('log');
  if (!el) return;
  el.textContent = `[${ts}] ${s}\n` + el.textContent.slice(0, 6000);
}
function updateMetaStrip() {
  if ($('stOk')) $('stOk').textContent = state.stats.ok;
  if ($('stBad')) $('stBad').textContent = state.stats.badCs;
  if ($('stFrag')) $('stFrag').textContent = state.stats.frag;
  if ($('stQ')) $('stQ').textContent = txQueue.length;
}

function loadCfg() {
  try {
    const s = { ...JSON.parse(localStorage.getItem('th28_cfg_v2') || '{}'), ...JSON.parse(localStorage.getItem('th28_cfg_v3') || '{}') };
    if (s.led >= 0 && s.led <= 7) state.ledUi.id = s.led;
    if (typeof ledShow !== 'undefined') {
      if (typeof s.noStrobe === 'boolean') ledShow.noStrobe = s.noStrobe;
      if (typeof s.showSpeed === 'number' && !Number.isNaN(s.showSpeed)) ledShow.speed = Math.max(0.6, Math.min(1.5, s.showSpeed));
    }
    if (Array.isArray(s.rgb) && s.rgb.length === 3) state.ledUi.rgb = s.rgb.map(v => clamp(v, 0, 255));
    if (s.b0 !== undefined) $('b0Slider').value = clamp(s.b0, 0, 100);
    if (s.b2 !== undefined) $('b2Slider').value = clamp(s.b2, 0, 100);
    if (['RGB', 'GRB', 'BGR', 'RBG'].includes(s.ord)) cfg.ord = s.ord;
    if (['light', 'dark', 'auto'].includes(s.theme)) cfg.theme = s.theme;
    if (s.lang === 'en' || s.lang === 'vi') cfg.lang = s.lang;
    ['ramp', 'autoReconn', 'scanAll', 'modeLedSync', 'bgLedShow', 'alert', 'beep', 'voltGuard', 'voltAutoDrop', 'softStop', 'fanGuard', 'fanAutoCut'].forEach(k => { if (typeof s[k] === 'boolean') cfg[k] = s[k]; });
    if (s.thHot !== undefined) cfg.thHot = s.thHot;
    if (s.thCold !== undefined) cfg.thCold = s.thCold;
    if (['writeWithoutResponse', 'writeWithResponse', 'auto'].includes(s.txWriteMode)) cfg.txWriteMode = s.txWriteMode;
    if (typeof s.svc === 'string' && s.svc) cfg.svc = s.svc;
    if (typeof s.wrt === 'string' && s.wrt) cfg.wrt = s.wrt;
    if (typeof s.ntf === 'string' && s.ntf) cfg.ntf = s.ntf;
    if (typeof s.githubRepo === 'string' && s.githubRepo) cfg.githubRepo = s.githubRepo;
    if (Array.isArray(s.devId) && s.devId.length === 6) cfg.devId = s.devId;
    if (typeof s.pollCmdB1 === 'number') cfg.pollCmdB1 = s.pollCmdB1;
    if (Array.isArray(s.pollExtB1)) cfg.pollExtB1 = s.pollExtB1;
    if (typeof s.pollCmdB9 === 'number') cfg.pollCmdB9 = s.pollCmdB9;
    if (Array.isArray(s.pollExtB9)) cfg.pollExtB9 = s.pollExtB9;
  } catch (_) {}
  applyCfgToForm();
}
window.saveCfg = () => {
  try {
    cfg.txWriteMode = $('txWriteMode').value; cfg.ord = $('colorOrd').value;
    cfg.ramp = $('chkRamp').checked; cfg.modeLedSync = $('chkModeLed').checked;
    if ($('chkBgLedShow')) cfg.bgLedShow = $('chkBgLedShow').checked;
    cfg.autoReconn = $('chkAutoReconn').checked; cfg.scanAll = $('chkScanAll').checked;
    cfg.alert = $('chkAlert').checked; cfg.thHot = Number($('thHot').value);
    cfg.thCold = Number($('thCold').value); cfg.beep = $('chkBeep').checked;
    cfg.voltGuard = $('chkVoltGuard').checked; cfg.voltAutoDrop = $('chkVoltAutoDrop').checked;
    cfg.softStop = $('chkSoftStop').checked; cfg.fanGuard = $('chkFanGuard').checked;
    cfg.fanAutoCut = $('chkFanAutoCut').checked;
    cfg.githubRepo = $('cfgRepo').value.trim();
    localStorage.setItem('th28_cfg_v3', JSON.stringify({
      ...cfg, led: state.ledUi.id, rgb: state.ledUi.rgb,
      b0: Number($('b0Slider').value), b2: Number($('b2Slider').value),
      noStrobe: typeof ledShow !== 'undefined' ? !!ledShow.noStrobe : false,
      showSpeed: typeof ledShow !== 'undefined' ? Number(ledShow.speed) : 1.0
    }));
  } catch (_) {}
  syncPivaCards();
};

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $('bInstall').style.display = 'block'; });
window.installPwa = async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $('bInstall').style.display = 'none'; };
const isCapacitorNative = !!(window.Capacitor?.isNativePlatform?.());
if (!isCapacitorNative && 'serviceWorker' in navigator && /^https?:/.test(location.protocol) && !location.hostname.includes('localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

window.toggleTurbo = () => {
  const eff = getEffectiveB1();
  if (eff.hasB1 && eff.pwr && eff.mode === 0x15 && eff.lvl === 100) reqLevel(0, 'ai');
  else reqLevel(100, 'turbo');
};
window.toggleAlertCard = () => { $('chkAlert').checked = !$('chkAlert').checked; saveCfg(); if (curTab === 'chart') drawChart(); };
window.toggleAutoReconnCard = () => {
  $('chkAutoReconn').checked = !$('chkAutoReconn').checked; saveCfg();
  toast($('chkAutoReconn').checked ? t('toastReconnOn') : t('toastReconnOff'));
};
function syncPivaCards() {
  const eff = getEffectiveB1(), st = state.stats;
  const id = state.ledUi.id, b0 = clamp($('b0Slider')?.value ?? 100, 0, 100);
  const name = (typeof ledName === 'function') ? ledName(id) : (LED_META[id]?.name || ('LED ' + id));
  const showActive = (typeof getActiveShow === 'function') ? getActiveShow() : null;
  const sName = showActive ? ((typeof showName === 'function') ? showName(showActive) : showActive.name) : '';
  const ledDesc = showActive
    ? `${t('showPrefix')}: ${sName}`
    : (b0 === 0 ? t('ledOffZero') : `${name} · ${isLedCustom(id) ? rgbHex(state.ledUi.rgb) : t('ledMultiShort')}`);
  if ($('ledCardSub')) $('ledCardSub').textContent = ledDesc;
  if ($('ledHeroCap')) $('ledHeroCap').textContent = ledDesc;
  const ledOnUi = b0 > 0 || !!showActive;
  if ($('ledSwitch')) $('ledSwitch').classList.toggle('is-on', ledOnUi);
  if ($('ledMasterSwitch')) $('ledMasterSwitch').classList.toggle('is-on', ledOnUi);

  const activeGuards = [
    $('chkAlert')?.checked, $('chkVoltGuard')?.checked, $('chkSoftStop')?.checked, $('chkFanGuard')?.checked
  ].filter(Boolean).length;
  if ($('alertSwitch')) $('alertSwitch').classList.toggle('is-on', activeGuards > 0);
  if ($('alertCardSub')) {
    $('alertCardSub').textContent = activeGuards > 0 ? t('guardsActiveSub', { n: activeGuards }) : t('stateOff');
  }
  if ($('protStateBadge')) {
    $('protStateBadge').textContent = activeGuards > 0 ? t('protGuardsBadge', { n: activeGuards }) : t('stateOff');
    $('protStateBadge').className = 'badge ' + (activeGuards > 0 ? 'on' : '');
  }

  const autoR = !!$('chkAutoReconn')?.checked;
  if ($('reconnCardSwitch')) $('reconnCardSwitch').classList.toggle('is-on', autoR);
  if ($('reconnCardSub')) $('reconnCardSub').textContent = autoR ? t('reconnOnSub') : t('reconnOffSub');

  if ($('heroMinT')) $('heroMinT').textContent = (st.minT !== null && st.minT !== undefined) ? `${st.minT}°C` : '--';
  const is100 = eff.hasB1 && eff.pwr && eff.mode === 0x15 && eff.lvl === 100;
  if ($('turboSub')) $('turboSub').textContent = is100 ? t('turboSubOn') : t('turboSubOff');
  if ($('turboSwitch')) $('turboSwitch').classList.toggle('is-on', is100);
}

// ================= GẮN SỰ KIỆN & KHỞI TẠO ỨNG DỤNG =================
function initTouchGestures() {
  let sx = 0, sy = 0, edge = false;
  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    edge = sx < 26 && curTab !== 'ctrl';
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!edge || !e.changedTouches.length) return;
    edge = false;
    const dx = e.changedTouches[0].clientX - sx, dy = Math.abs(e.changedTouches[0].clientY - sy);
    if (dx > 75 && dy < 60) goBack();
  }, { passive: true });

  [['bleSheet', closeBleSheet], ['timerSheet', closeTimerSheet]].forEach(([id, closeFn]) => {
    const bg = $(id), sheet = bg?.querySelector('.bs');
    if (!sheet) return;
    let by = 0;
    sheet.addEventListener('touchstart', e => { if (sheet.scrollTop <= 0) by = e.touches[0].clientY; else by = 0; }, { passive: true });
    sheet.addEventListener('touchend', e => { if (by && e.changedTouches[0].clientY - by > 85) closeFn(); by = 0; }, { passive: true });
  });
}

function bindCoreControls() {
  $('bRetry').onclick = () => { if (state.pending?.retryFn) { const fn = state.pending.retryFn; clearPending(); fn(); } };
  $('bDismiss').onclick = clearPending;
  $('lvlSlider').addEventListener('pointerdown', () => { state.sliderDragging = true; });
  $('lvlSlider').addEventListener('input', e => {
    clearTimeout(nudgeTimer); paintRangeRaf(e.target);
    const n = Number(e.target.value);
    $('lvlVal').textContent = n; $('wSub').textContent = n === 0 ? t('wSubRelAi') : t('wSubRelLvl', { lvl: n });
  });
  $('lvlSlider').addEventListener('change', e => { state.sliderDragging = false; reqLevel(Number(e.target.value), 'custom'); });
  $('lvlSlider').addEventListener('pointercancel', () => { state.sliderDragging = false; });
  $('lvlSlider').addEventListener('blur', () => { state.sliderDragging = false; });
}

let b1AgeTimer = null;
function initApp() {
  $('hdrVer').textContent = 'v' + APP_VERSION;
  $('verBadge').textContent = 'v' + APP_VERSION;
  buildColorRings('mainRb', 'mainWh');
  buildColorRings('ledRb', 'ledWh');
  buildFanBlades('fanBlades');
  buildFanBlades('ledFanBlades');
  initB1Table();
  loadCfg();
  if (typeof initLedUi === 'function') initLedUi();
  loadPresets();
  loadSessions();
  bindCoreControls();
  initTouchGestures();
  applyLang();
  if (typeof updColorUi === 'function') updColorUi();
  if (typeof updLedUi === 'function') updLedUi();
  restoreSleepTimer();
  showTab('ctrl');
  syncPivaCards();
  clearInterval(b1AgeTimer);
  b1AgeTimer = setInterval(() => {
    if (!state.actual.lastB1At) return;
    const sec = Math.floor((Date.now() - state.actual.lastB1At) / 1000);
    if ($('stAge')) $('stAge').textContent = sec + 's';
    const hAge = $('heroAge');
    if (hAge) {
      hAge.textContent = t('heroAge', { sec });
      hAge.classList.toggle('stale-warn', state.connected && sec >= 6 && sec < 12);
      hAge.classList.toggle('stale-err', state.connected && sec >= 12);
    }
  }, 1000);
  log(`Boot Kiri TH28 Pro Max v${APP_VERSION} [XuanKhanh] — DEV_ID: ${toHex(cfg.devId)}`);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
