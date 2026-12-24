# Kiri TH28 Pro Max (v2.1.0)

Ứng dụng Android điều khiển sò lạnh BLE **Kiri TH28 Pro Max** (Capacitor 6 + Single-Owner Native Foreground Service + giao diện bố cục Piva B25 Pro).

## Tính năng chính (v2.1.0)
- **Kiến trúc Single-Owner Native BLE (`KiriBleService`):** Duy trì kết nối BLE, hàng đợi TX ưu tiên, tự kết nối lại, LED Show nền, hẹn giờ ngủ (AlarmManager + Soft Stop) và bảo vệ 4 lớp ngay cả khi khóa màn hình hoặc treo AFK qua đêm.
- **Giao diện Piva B25 Pro:** Thanh tiêu đề tối giản (`< | Tên thiết bị | ≡`), màu nhấn xanh lá neon, nhiệt độ thực đồng bộ màn hình rời của sò (`°C ↓/↑`), lưới 2×3 chế độ nhanh, trang Cài đặt Đèn LED riêng (wheel picker + bánh xe màu HSV).
- **Phân tích & An toàn:** Charger Analyzer tách chuẩn nấc PD (`5V / 9V / 12V / 15V / 20V`), biểu đồ nhiệt độ & công suất thời gian thực, xuất CSV qua Native Share/SAF, và Developer Mode ẩn kèm Crash Log Java.

## Kiểm thử & Build
- Kiểm thử giao thức: `npm test`
- Build & ký APK tự động: GitHub Actions (`.github/workflows/build-apk.yml`) với JDK 17 + Capacitor 6.
