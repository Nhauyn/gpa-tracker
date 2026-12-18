// =====================================================================
// CẤU HÌNH FIREBASE
// Lấy ở Firebase Console → Project settings (bánh răng) → Your apps → SDK setup and configuration → Config.
// Đoạn này được phép để công khai; dữ liệu được bảo vệ bằng quy tắc trong firestore.rules.
// Khi apiKey còn là "DIEN_VAO_DAY", trang vẫn chạy bình thường nhưng chỉ lưu trên máy.
// =====================================================================
export const firebaseConfig = {
  apiKey: "DIEN_VAO_DAY",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: "",
};
