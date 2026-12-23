# Kiri TH28 Pro Max (v2.0)

Ứng dụng điều khiển sò lạnh **Kiri TH28 Pro Max** qua Bluetooth LE cho Android (tối ưu cho Android 12–15 / OriginOS).

## Cấu trúc dự án

- `www/` — Giao diện Liquid Glass + Ambient LED, điều khiển sò, Charger Analyzer, chế độ AFK, LED RGB & 10 màn trình diễn (`index.html`, `core.js`, `ble.js`, `led.js`).
- `native-android/` — Single-Owner Native Foreground Service (`KiriBleService.java`), Capacitor Plugin nội bộ (`KiriNativePlugin.java`), báo thức hẹn giờ (`TimerAlarmReceiver.java`), `MainActivity.java` và script patch Android (`patch-android.mjs`).
- `tests/` — Kiểm thử giao thức gói tin `6A`, checksum, 6 thứ tự màu RGB và nhận diện thiết bị (`protocol.test.mjs`).
- `.github/workflows/build-apk.yml` — Quy trình tự động đồng bộ `package-lock.json`, chạy test, kiểm tra Merged Manifest, ký và phát hành APK trên GitHub Releases.

## Quy trình cập nhật trên điện thoại (không cần máy tính)

1. Sửa hoặc tải file trực tiếp qua **GitHub Web** trên trình duyệt (hoặc đẩy bằng `git push` trong Termux).
2. Khi commit lên nhánh `main`, **GitHub Actions** tự động:
   - Sinh / đồng bộ `package-lock.json` nếu cần.
   - Kiểm tra cú pháp JS và chạy `npm test`.
   - Đóng gói Android với Capacitor 6 + JDK 17, chạy `patch-android.mjs`.
   - Kiểm tra Merged Manifest, ký APK Release bằng 4 GitHub Secrets và đăng lên **GitHub Releases**.
3. Tải file `.apk` trong mục **Releases** (hoặc **Actions → Artifacts**) về cài đè giữ nguyên cài đặt cũ.

## Developer Mode ẩn & Crash Log

- Vào tab **Cài đặt**, chạm liên tiếp **5 lần** vào dòng phiên bản (`v2.0.0`) để bật/tắt **Developer Mode**.
- Trong Developer Mode có bảng soi gói `B1`/`B9`, đo độ trễ, gửi lệnh Hex thủ công và khung **Xem / Sao chép Crash Log Java** trực tiếp trên điện thoại mà không cần `adb logcat`.
