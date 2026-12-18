# GPA Tracker

Trang web lưu điểm và tính GPA, chạy hoàn toàn trên trình duyệt (HTML, CSS, JavaScript).

Xem trang: https://nhauyn.github.io/gpa-tracker

## Tính năng
- Chia theo năm học và học kỳ (mỗi năm tối đa 3 học kỳ); xem GPA học kỳ, GPA năm và GPA tích lũy.
- Thêm môn với số tín chỉ và các cột điểm; tỉ lệ % các cột phải cộng lại đúng 100%.
- Nhập điểm từng cột khi có, kèm điểm bonus (điểm + bonus tối đa 10).
- Tính điểm hiện tại của từng môn và GPA tổng theo tín chỉ (thang 10).
- Sửa môn đã lưu (tên, tín chỉ, thêm/xoá/đổi tỉ lệ cột); điểm đã nhập của các cột cũ được giữ lại.
- Đặt điểm kỳ vọng cho từng môn: trang gợi ý điểm cần đạt ở các cột chưa có điểm.
  Cột tỉ lệ thấp cần điểm cao hơn một chút, cột tỉ lệ cao cần thấp hơn một chút, nhưng không lệch nhiều
  (chỉnh bằng hằng số `SPREAD` trong `app.js`).
- Khoá điểm 🔒: đánh dấu điểm chính thức đã biết. Điểm chưa khoá (ô vàng) là điểm dự đoán, vẫn được tính vào kết quả.
- GPA kỳ vọng (cho học kỳ đang xem hoặc tích lũy): các môn đã chốt (mọi điểm đã khoá) giữ nguyên điểm, trang tính các môn còn lại cần trung bình bao nhiêu,
  và có nút đặt mức đó làm điểm kỳ vọng cho từng môn.
- Ba trang: **Nhập điểm**, **Tổng kết GPA** (kèm bảng GPA từng học kỳ), **Tài khoản**.
- Tài khoản (Firebase, đăng nhập Google): dùng chung dữ liệu trên mọi máy. Chưa đăng nhập thì dữ liệu chỉ lưu trong trình duyệt.

## Cấu trúc
- `index.html`: khung trang
- `style.css`: giao diện
- `app.js`: dữ liệu, tính toán, giao diện và chuyển trang
- `sync.js`: đăng nhập và đồng bộ dữ liệu với Firebase
- `firebase-config.js`: cấu hình Firebase của project
- `firestore.rules`: quy tắc bảo mật Firestore (dán vào Firebase Console)

## Cài đặt tài khoản (Firebase)
1. Tạo project ở https://console.firebase.google.com.
2. Authentication: bật đăng nhập **Google**; trong Settings → Authorized domains thêm `nhauyn.github.io`.
3. Firestore Database: tạo database, rồi dán nội dung `firestore.rules` vào tab Rules và bấm Publish.
4. Project settings → Your apps → thêm ứng dụng Web, chép đoạn cấu hình vào `firebase-config.js`.

Lưu ý: phần tài khoản dùng `type="module"`, nên khi mở file `index.html` trực tiếp từ ổ đĩa sẽ chỉ chạy chế độ lưu trên máy. Hãy thử trên trang GitHub Pages.
