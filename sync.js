// =====================================================================
// ĐỒNG BỘ TÀI KHOẢN (Firebase)
// - Đăng nhập bằng Google (Firebase Authentication).
// - Dữ liệu của mỗi người lưu ở Firestore, tại users/<mã người dùng>.
// - Sửa trên máy nào thì máy khác đang mở cũng tự cập nhật.
// File này là "module" (type="module"), nên dùng được import/export.
// Nó nói chuyện với app.js qua window.gpaApp (đọc/thay dữ liệu)
// và window.gpaSync (app.js gọi khi vừa lưu dữ liệu).
// =====================================================================

import { firebaseConfig } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2";
const OWNER_KEY = "gpa-tracker-owner"; // mã tài khoản đang giữ dữ liệu trên máy này
const PUSH_DELAY = 400;                // đợi 0.4 giây sau lần sửa cuối rồi mới gửi lên

const statusText = document.getElementById("account-status");
const loginButton = document.getElementById("login-btn");
const logoutButton = document.getElementById("logout-btn");

function showStatus(text, signedIn) {
  statusText.textContent = text;
  loginButton.hidden = signedIn !== false;
  logoutButton.hidden = signedIn !== true;
}

// Chỉ gửi lên mạng phần dữ liệu chung; học kỳ đang xem là riêng của từng máy
function toCloud(data) {
  return {
    years: data.years,
    overallTarget: data.overallTarget ?? null,
    targetScope: data.targetScope ?? "semester",
    updatedAt: data.updatedAt ?? Date.now(),
  };
}

function hasSubjects(data) {
  return data.years.some(year => year.semesters.some(semester => semester.subjects.length > 0));
}

if (!firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith("DIEN")) {
  showStatus("Chưa cấu hình tài khoản: dữ liệu chỉ lưu trên máy này.", null);
} else {
  start().catch(err => showStatus(`Không tải được phần tài khoản (${err.message}). Dữ liệu vẫn lưu trên máy này.`, null));
}

async function start() {
  // Tải thư viện Firebase khi cần (import động)
  const { initializeApp } = await import(`${SDK}/firebase-app.js`);
  const { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, onAuthStateChanged } =
    await import(`${SDK}/firebase-auth.js`);
  const { getFirestore, doc, getDoc, setDoc, onSnapshot } = await import(`${SDK}/firebase-firestore.js`);

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  let docRef = null;       // users/<uid>
  let unsubscribe = null;  // hàm để ngừng nghe thay đổi
  let pushTimer = null;

  async function push() {
    pushTimer = null;
    if (!docRef) return;
    try {
      await setDoc(docRef, toCloud(window.gpaApp.getData()));
    } catch (err) {
      showStatus(`Chưa lưu được lên tài khoản (${err.code ?? err.message}). Dữ liệu vẫn còn trên máy này.`, true);
    }
  }

  function schedulePush() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, PUSH_DELAY);
  }

  // Sắp đóng trang mà còn thay đổi chưa gửi: gửi ngay
  window.addEventListener("pagehide", () => {
    if (pushTimer) {
      clearTimeout(pushTimer);
      push();
    }
  });

  loginButton.addEventListener("click", async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      // Trình duyệt chặn cửa sổ bật lên (hay gặp trên điện thoại): chuyển trang để đăng nhập
      if (err.code === "auth/popup-blocked") await signInWithRedirect(auth, provider);
      else if (err.code !== "auth/popup-closed-by-user") showStatus(`Đăng nhập không thành công (${err.code}).`, false);
    }
  });

  logoutButton.addEventListener("click", async () => {
    if (!confirm("Đăng xuất? Dữ liệu vẫn còn trên tài khoản, nhưng sẽ được xoá khỏi máy này.")) return;
    if (pushTimer) {
      clearTimeout(pushTimer);
      await push();
    }
    await signOut(auth);
  });

  onAuthStateChanged(auth, async user => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    // ----- Chưa đăng nhập / vừa đăng xuất -----
    if (!user) {
      window.gpaSync = null;
      docRef = null;
      if (localStorage.getItem(OWNER_KEY)) {
        // Máy này đang giữ dữ liệu của tài khoản vừa đăng xuất: xoá khỏi máy (máy dùng chung vẫn an toàn)
        localStorage.removeItem(OWNER_KEY);
        window.gpaApp.replaceData(window.gpaApp.emptyData());
      }
      showStatus("Chưa đăng nhập: dữ liệu chỉ lưu trên máy này.", false);
      return;
    }

    // ----- Đã đăng nhập -----
    showStatus("Đang tải dữ liệu từ tài khoản…", true);
    docRef = doc(db, "users", user.uid);
    try {
      const snap = await getDoc(docRef);
      const local = window.gpaApp.getData();

      if (!snap.exists()) {
        // Tài khoản mới: đưa dữ liệu trên máy này lên
        await setDoc(docRef, toCloud(local));
      } else {
        const cloud = snap.data();
        if (localStorage.getItem(OWNER_KEY) === user.uid) {
          // Máy này đã đồng bộ với tài khoản từ trước: giữ bản sửa sau cùng
          if ((local.updatedAt ?? 0) > (cloud.updatedAt ?? 0)) await setDoc(docRef, toCloud(local));
          else window.gpaApp.replaceData(cloud);
        } else if (hasSubjects(local)) {
          // Máy này có dữ liệu riêng (nhập trước khi đăng nhập): GỘP vào tài khoản, không làm mất gì
          const merged = { ...cloud, updatedAt: Date.now() };
          merged.years = [
            ...cloud.years,
            ...local.years
              .filter(year => year.semesters.some(semester => semester.subjects.length > 0))
              .map(year => ({ ...year, name: `${year.name} (từ máy này)` })),
          ];
          window.gpaApp.replaceData(merged);
          await setDoc(docRef, toCloud(merged));
          alert('Dữ liệu đang có trên máy này đã được gộp vào tài khoản (các năm có ghi "từ máy này"). Bạn có thể xoá phần bị trùng.');
        } else {
          window.gpaApp.replaceData(cloud);
        }
      }

      localStorage.setItem(OWNER_KEY, user.uid);
      window.gpaSync = { schedulePush };

      // Nghe thay đổi từ máy khác
      unsubscribe = onSnapshot(docRef, snapshot => {
        if (!snapshot.exists() || snapshot.metadata.hasPendingWrites) return; // bỏ qua thay đổi do chính máy này gửi
        const cloud = snapshot.data();
        if ((cloud.updatedAt ?? 0) > (window.gpaApp.getData().updatedAt ?? 0)) window.gpaApp.replaceData(cloud);
      });

      showStatus(`Đã đăng nhập: ${user.email}. Dữ liệu tự đồng bộ giữa các máy.`, true);
    } catch (err) {
      showStatus(`Không tải được dữ liệu tài khoản (${err.code ?? err.message}).`, true);
    }
  });
}
