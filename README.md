# gpa-tracker
GPA Tracker
Trang web lưu điểm và tính GPA, chạy hoàn toàn trên trình duyệt (HTML, CSS, JavaScript).

Xem trang: https://nhauyn.github.io/gpa-tracker

Tính năng
Thêm môn với số tín chỉ và các cột điểm; tỉ lệ % các cột phải cộng lại đúng 100%.
Nhập điểm từng cột khi có, kèm điểm bonus (điểm + bonus tối đa 10).
Tính điểm hiện tại của từng môn và GPA tổng theo tín chỉ (thang 10).
Đặt điểm kỳ vọng cho từng môn: trang tính điểm cần đạt ở các cột chưa có điểm. Mỗi cột còn lại góp phần bằng nhau vào số điểm còn thiếu, nên cột tỉ lệ thấp cần điểm cao hơn, cột tỉ lệ cao cần điểm thấp hơn. Cột nào cần quá 10 thì tính là 10 và chia lại cho các cột khác.
Dữ liệu lưu trong trình duyệt (localStorage): đổi máy hoặc xoá dữ liệu trình duyệt sẽ mất dữ liệu.
Cấu trúc
index.html: khung trang
style.css: giao diện
app.js: dữ liệu, tính toán và xử lý nhập liệu
