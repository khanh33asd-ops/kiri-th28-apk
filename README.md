# Kiri TH28 Pro Max (v2.0.0)

Ứng dụng điều khiển sò lạnh **Kiri TH28 Pro Max** qua Bluetooth Low Energy (BLE) với kiến trúc **Single-Owner Native Foreground Service (`KiriBleService`)**, giao diện **Liquid Glass + Ambient LED** và quy trình build APK hoàn toàn trên **GitHub Actions** (không cần máy tính).

## Cấu trúc thư mục

- `www/index.html` — Giao diện Liquid Glass, Sticky Mini Status Bar, OLED Black, mô hình sò 3D SVG, Developer Mode ẩn.
- `www/core.js` — State store, điều khiển lạnh, AFK treo máy, Soft Stop, Hẹn giờ tắt bền bỉ, Charger Analyzer, bảo vệ quá nhiệt độc lập, biểu đồ & phiên đo.
- `www/ble.js` — Lớp cầu nối tới Capacitor Plugin nội bộ `KiriNative` (và dự phòng Web BLE trên trình duyệt).
- `www/led.js` — Vòng màu 60fps, chế độ ẩn `00`/`07`, Hybrid LED Show nền 2 chiều với Native, LED sống động theo công suất (W) ở chế độ `AI`, bộ dò `08–1F`.
- `native-android/` — Toàn bộ mã Java Native (`KiriBleService`, `KiriNativePlugin`, `KiriProtocol`, `KiriCrashLogger`, `TimerAlarmReceiver`, `MainActivity`) và script `patch-android.mjs`.
- `tests/protocol.test.mjs` — Bộ unit test (`node --test`) kiểm tra gói lệnh, checksum, `devId`, 6 thứ tự màu và nhận diện `DS...`.
- `.github/workflows/build-apk.yml` — Workflow tự động sync `package-lock.json`, kiểm thử, build Gradle với JDK 17, kiểm tra Merged Manifest và ký APK Release.

## Quy trình cập nhật bằng điện thoại (Termux)

1. Giải nén các file tải về vào thư mục repo trên điện thoại (hoặc chạy `bash deploy-v2.sh` trong Termux).
2. Đẩy mã nguồn lên GitHub:
   ```bash
   git status
   git add -A
   git commit -m "feat: upgrade Kiri TH28 Pro Max v2.0.0"
   git push origin main
