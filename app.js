// =====================================================================
// GPA Tracker
// Cấu trúc file:
//   1. Dữ liệu và lưu trữ (localStorage)
//   2. Các hàm tính toán (không đụng tới giao diện)
//   3. Form thêm môn
//   4. Hiển thị danh sách môn và tổng kết
//   5. Xử lý khi người dùng nhập điểm
//   6. Năm học và học kỳ
//   7. Kết nối với phần đồng bộ tài khoản (sync.js)
//   8. Chuyển trang (Nhập điểm / Tổng kết GPA / Tài khoản)
// =====================================================================

// ===== 1. DỮ LIỆU VÀ LƯU TRỮ =====

const STORAGE_KEY = "gpa-tracker-v2";
const MAX_SCORE = 10; // thang điểm 10

// Toàn bộ dữ liệu nằm trong MỘT object (sau này dễ đồng bộ lên mạng):
// data = {
//   years: [
//     { id, name: "Năm 1", semesters: [
//         { id, name: "Học kỳ 1", subjects: [ ...các môn... ] },
//         { id, name: "Học kỳ 2", subjects: [] }
//     ] }
//   ],
//   selectedSemesterId: "...",   // học kỳ đang xem
//   overallTarget: 8,            // GPA kỳ vọng (null nếu chưa đặt)
//   targetScope: "semester"      // kỳ vọng cho "semester" (học kỳ đang xem) hay "all" (tích lũy)
// }
//
// Cấu trúc một môn (giống struct trong C++):
// {
//   id: "abc123",
//   name: "Giải tích 1",
//   credits: 3,
//   target: 8,          // điểm kỳ vọng, null nếu chưa đặt
//   columns: [
//     { id: "x1", name: "Giữa kỳ", weight: 30, score: 7.5, bonus: 0.5, locked: true },
//     { id: "x2", name: "Cuối kỳ", weight: 50, score: 6, bonus: 0, locked: false },   // điểm dự đoán
//     { id: "x3", name: "Bài tập", weight: 20, score: null, bonus: 0, locked: false } // null = chưa có điểm
//   ]
// }
let data = loadData();

function newYear(name) {
  return {
    id: newId(),
    name,
    semesters: [
      { id: newId(), name: "Học kỳ 1", subjects: [] },
      { id: newId(), name: "Học kỳ 2", subjects: [] },
    ],
  };
}

function loadData() {
  const text = localStorage.getItem(STORAGE_KEY);
  if (text) {
    try {
      return JSON.parse(text); // chuỗi JSON -> object
    } catch {
      // dữ liệu hỏng: bỏ qua, tạo mới ở dưới
    }
  }
  // Chưa có dữ liệu bản mới: tạo "Năm 1" và chuyển các môn của bản cũ (nếu có) vào Học kỳ 1
  const year = newYear("Năm 1");
  let oldSubjects = [];
  try {
    oldSubjects = JSON.parse(localStorage.getItem("gpa-tracker-data")) || [];
  } catch {}
  year.semesters[0].subjects = oldSubjects;
  const oldTarget = localStorage.getItem("gpa-tracker-overall-target");
  return {
    years: [year],
    selectedSemesterId: year.semesters[0].id,
    overallTarget: oldTarget === null ? null : Number(oldTarget),
    targetScope: "semester",
  };
}

function saveData() {
  data.updatedAt = Date.now(); // thời điểm sửa gần nhất, dùng khi đồng bộ giữa các máy
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); // object -> chuỗi JSON
  if (window.gpaSync) window.gpaSync.schedulePush(); // đã đăng nhập thì gửi lên tài khoản
}

// Tìm học kỳ đang xem và năm chứa nó. Trả về null nếu không có.
function currentPlace() {
  for (const year of data.years) {
    for (const semester of year.semesters) {
      if (semester.id === data.selectedSemesterId) return { year, semester };
    }
  }
  return null;
}

// Các môn của học kỳ đang xem
function currentSubjects() {
  const place = currentPlace();
  return place ? place.semester.subjects : [];
}

// Mọi môn của một năm / của tất cả các năm
function yearSubjects(year) {
  return year.semesters.flatMap(semester => semester.subjects);
}
function allSubjects() {
  return data.years.flatMap(yearSubjects);
}

// Tạo id ngẫu nhiên để phân biệt các môn / các cột
function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ===== 2. TÍNH TOÁN =====

// Điểm thực tế của một cột = điểm + bonus, nhưng không vượt quá 10
function effectiveScore(col) {
  return Math.min(MAX_SCORE, col.score + col.bonus);
}

function hasScore(col) {
  return col.score !== null;
}

// Điểm đã nhập nhưng chưa khoá = điểm dự đoán
function isGuess(col) {
  return hasScore(col) && !col.locked;
}

// Môn đã chốt: mọi cột đều có điểm và đều đã khoá (điểm chính thức)
function isFinalized(subject) {
  return subject.columns.every(col => hasScore(col) && col.locked);
}

// Thống kê một môn:
// - earned: số điểm đã "gom" được (đã nhân tỉ lệ), VD cột 30% được 8 -> góp 2.4
// - enteredWeight: tổng tỉ lệ (%) các cột đã có điểm
// - current: điểm trung bình trên các cột đã có (null nếu chưa có cột nào)
// - complete: đã nhập đủ tất cả các cột chưa
function subjectStats(subject) {
  let earned = 0;
  let enteredWeight = 0;
  for (const col of subject.columns) {
    if (hasScore(col)) {
      earned += (col.weight / 100) * effectiveScore(col);
      enteredWeight += col.weight;
    }
  }
  return {
    earned,
    enteredWeight,
    current: enteredWeight > 0 ? earned / (enteredWeight / 100) : null,
    complete: subject.columns.every(hasScore),
  };
}

// GPA của một danh sách môn = trung bình có trọng số là số tín chỉ.
// Chỉ tính những môn đã có ít nhất một cột điểm.
function gpaOf(subjects) {
  let total = 0;
  let credits = 0;
  for (const subject of subjects) {
    const stats = subjectStats(subject);
    if (stats.current !== null) {
      total += stats.current * subject.credits;
      credits += subject.credits;
    }
  }
  return { gpa: credits > 0 ? total / credits : null, credits };
}

// GPA TỔNG KỲ VỌNG
// Các môn đã chốt (mọi điểm đã khoá) có điểm cố định.
// Các môn còn lại cần trung bình (theo tín chỉ) bao nhiêu để GPA tổng đạt mục tiêu?
//   mục tiêu × tổng tín chỉ = Σ(điểm môn đã chốt × tín chỉ) + cần × tín chỉ các môn còn lại
function overallRequired(subjects) {
  if (data.overallTarget === null) return { status: "no-target" };
  let fixedTotal = 0, fixedCredits = 0, openCredits = 0;
  for (const subject of subjects) {
    if (isFinalized(subject)) {
      fixedTotal += subjectStats(subject).current * subject.credits;
      fixedCredits += subject.credits;
    } else {
      openCredits += subject.credits;
    }
  }
  if (fixedCredits + openCredits === 0) return { status: "no-subjects" };
  if (openCredits === 0) {
    return { status: "complete", gpa: fixedTotal / fixedCredits };
  }
  const need = (data.overallTarget * (fixedCredits + openCredits) - fixedTotal) / openCredits;
  const base = { fixedCredits, openCredits };
  if (need <= 1e-9) return { status: "reached", ...base };
  if (need > MAX_SCORE + 1e-9) return { status: "impossible", need, ...base };
  return { status: "ok", need: Math.ceil(need * 100 - 1e-9) / 100, ...base };
}

// ---------------------------------------------------------------------
// TÍNH ĐIỂM CẦN ĐẠT Ở CÁC CỘT CÒN LẠI
//
// Quy tắc:
//   1. Cột tỉ lệ thấp cần điểm cao hơn một chút, cột tỉ lệ cao cần thấp hơn một chút.
//   2. Không lệch nhiều: độ lệch do hằng số SPREAD quyết định.
//   3. Điểm cần đạt không vượt quá 10.
//
// Công thức cho cột có tỉ lệ w (dạng 0.1, 0.3, ...):
//   điểm cần = k × w^(-SPREAD), tối đa 10
// - w nhỏ thì w^(-SPREAD) lớn  ->  cần điểm cao hơn.
// - SPREAD = 0: mọi cột cần điểm như nhau. SPREAD càng lớn càng lệch.
//   Với SPREAD = 0.1, cột 10% cần cao hơn cột 60% khoảng 20%.
// - k là "mức chung", được tìm sao cho tổng điểm vừa đủ đạt kỳ vọng.
//   Tăng k thì tổng điểm chỉ tăng, nên dùng tìm kiếm nhị phân để tìm k nhỏ nhất.
//
// Bonus đã biết của cột chưa có điểm được tính vào: điểm thực tế = min(10, điểm + bonus).
//
// Kết quả trả về: { status, needed, maxPossible }
//   status: "no-target" | "complete" | "reached" | "impossible" | "ok"
//   needed: { [idCột]: điểm cần nhập }
// ---------------------------------------------------------------------
const SPREAD = 0.1;      // độ lệch giữa các cột (0 = bằng nhau)

function requiredScores(subject) {
  const stats = subjectStats(subject);
  const remaining = subject.columns.filter(col => !hasScore(col));

  if (subject.target === null) return { status: "no-target", needed: {} };
  if (remaining.length === 0) return { status: "complete", needed: {} };

  const missing = subject.target - stats.earned; // số điểm còn thiếu
  if (missing <= 1e-9) return { status: "reached", needed: {} };

  // Điểm cần nhập ở một cột, với mức chung k
  const scoreFor = (col, k) => {
    const x = k * Math.pow(col.weight / 100, -SPREAD);
    return Math.min(MAX_SCORE, x);
  };
  // Tổng điểm các cột còn lại góp được, với mức chung k
  const gainFor = k => remaining.reduce(
    (sum, col) => sum + (col.weight / 100) * Math.min(MAX_SCORE, scoreFor(col, k) + col.bonus), 0);

  // k = MAX_SCORE thì mọi cột đều 10 (vì w^(-SPREAD) >= 1): đó là mức tối đa
  if (gainFor(MAX_SCORE) < missing - 1e-9) {
    return { status: "impossible", needed: {}, maxPossible: stats.earned + gainFor(MAX_SCORE) };
  }

  // Tìm kiếm nhị phân k nhỏ nhất sao cho gainFor(k) >= missing
  let low = 0, high = MAX_SCORE;
  for (let i = 0; i < 50; i++) {
    const mid = (low + high) / 2;
    if (gainFor(mid) >= missing) high = mid;
    else low = mid;
  }

  // Làm tròn LÊN 2 chữ số để chắc chắn đủ điểm
  const needed = {};
  for (const col of remaining) {
    needed[col.id] = Math.min(MAX_SCORE, Math.ceil(scoreFor(col, high) * 100 - 1e-9) / 100);
  }
  return { status: "ok", needed };
}

// Hiển thị số đẹp: 8.2500 -> "8.25", 7 -> "7"
function fmt(x) {
  return String(Math.round(x * 100) / 100);
}

// Chống chèn mã HTML khi hiển thị tên môn/cột do người dùng gõ
function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// ===== 3. FORM THÊM / SỬA MÔN =====
// Cùng một form dùng cho cả hai việc:
// - editingId = null      -> đang THÊM môn mới
// - editingId = "abc123"  -> đang SỬA môn có id đó

const columnList = document.getElementById("column-list");
const weightSumText = document.getElementById("weight-sum");
const formError = document.getElementById("form-error");
const formTitle = document.getElementById("form-title");
const nameInput = document.getElementById("subject-name");
const creditsInput = document.getElementById("subject-credits");
const saveButton = document.getElementById("save-subject-btn");
const cancelButton = document.getElementById("cancel-edit-btn");

let editingId = null;

// Thêm một dòng "tên cột + tỉ lệ %" vào form.
// colId: id của cột có sẵn (khi sửa môn), để giữ lại điểm đã nhập của cột đó.
function addColumnRow(name = "", weight = "", colId = "") {
  const row = document.createElement("div");
  row.className = "column-row";
  row.dataset.colId = colId;
  row.innerHTML = `
    <input type="text" class="col-name" placeholder="Tên cột (VD: Giữa kỳ)" value="${escapeHtml(name)}">
    <input type="number" class="col-weight" min="0" max="100" step="any" placeholder="%" value="${weight}">
    <span>%</span>
    <button type="button" class="danger remove-col-btn" title="Xoá cột">✕</button>
  `;
  columnList.appendChild(row);
  updateWeightSum();
}

// Cộng tất cả tỉ lệ đang nhập trong form
function readWeightSum() {
  let sum = 0;
  for (const input of columnList.querySelectorAll(".col-weight")) {
    sum += Number(input.value) || 0; // ô trống -> 0
  }
  return sum;
}

function updateWeightSum() {
  const sum = readWeightSum();
  weightSumText.textContent = `Tổng tỉ lệ: ${fmt(sum)}%` + (Math.abs(sum - 100) < 0.01 ? " ✓" : " (cần đúng 100%)");
  weightSumText.className = Math.abs(sum - 100) < 0.01 ? "ok" : "bad";
}

// Đặt lại form về chế độ THÊM môn mới
function resetForm() {
  editingId = null;
  const place = currentPlace();
  formTitle.textContent = place ? `Thêm môn vào ${place.year.name} · ${place.semester.name}` : "Thêm môn";
  saveButton.textContent = "Lưu môn";
  cancelButton.hidden = true;
  nameInput.value = "";
  creditsInput.value = 3;
  columnList.innerHTML = "";
  addColumnRow("Chuyên cần", 10);
  addColumnRow("Giữa kỳ", 30);
  addColumnRow("Cuối kỳ", 60);
  formError.textContent = "";
}

// Chuyển form sang chế độ SỬA một môn có sẵn
function startEdit(subject) {
  editingId = subject.id;
  formTitle.textContent = `Sửa môn: ${subject.name}`;
  saveButton.textContent = "Cập nhật môn";
  cancelButton.hidden = false;
  nameInput.value = subject.name;
  creditsInput.value = subject.credits;
  columnList.innerHTML = "";
  for (const col of subject.columns) addColumnRow(col.name, col.weight, col.id);
  formError.textContent = "";
  formTitle.scrollIntoView({ behavior: "smooth" });
}

// Đọc form, kiểm tra hợp lệ.
// Trả về { name, credits, columns } nếu hợp lệ, hoặc chuỗi lỗi.
// Mỗi cột trong columns có colId (rỗng nếu là cột mới thêm).
function readSubjectForm() {
  const name = nameInput.value.trim();
  const credits = Number(creditsInput.value);
  if (name === "") return "Hãy nhập tên môn.";
  if (!Number.isFinite(credits) || credits <= 0) return "Số tín chỉ phải lớn hơn 0.";

  const columns = [];
  for (const row of columnList.querySelectorAll(".column-row")) {
    const colName = row.querySelector(".col-name").value.trim();
    const weight = Number(row.querySelector(".col-weight").value);
    if (colName === "") return "Có cột chưa đặt tên.";
    if (!Number.isFinite(weight) || weight <= 0) return `Cột "${colName}" cần tỉ lệ lớn hơn 0%.`;
    columns.push({ colId: row.dataset.colId, name: colName, weight });
  }
  if (columns.length === 0) return "Môn cần ít nhất một cột điểm.";
  if (Math.abs(readWeightSum() - 100) >= 0.01) return "Tổng tỉ lệ các cột phải bằng 100%.";

  return { name, credits, columns };
}

document.getElementById("add-column-btn").addEventListener("click", () => addColumnRow());
cancelButton.addEventListener("click", resetForm);

saveButton.addEventListener("click", () => {
  const form = currentPlace() ? readSubjectForm() : "Hãy thêm một năm học và chọn học kỳ trước.";
  if (typeof form === "string") {
    formError.textContent = form; // có lỗi
    return;
  }

  if (editingId === null) {
    // THÊM môn mới: mọi cột đều chưa có điểm
    currentSubjects().push({
      id: newId(),
      name: form.name,
      credits: form.credits,
      target: null,
      columns: form.columns.map(c => ({ id: newId(), name: c.name, weight: c.weight, score: null, bonus: 0, locked: false })),
    });
  } else {
    // SỬA môn: cột cũ giữ nguyên điểm và bonus, cột mới thì chưa có điểm
    const subject = currentSubjects().find(s => s.id === editingId);
    const keptIds = form.columns.map(c => c.colId);
    const lost = subject.columns.filter(col => hasScore(col) && !keptIds.includes(col.id));
    if (lost.length > 0) {
      const names = lost.map(col => col.name).join(", ");
      if (!confirm(`Các cột đã có điểm sẽ bị xoá: ${names}. Tiếp tục?`)) return;
    }

    subject.name = form.name;
    subject.credits = form.credits;
    subject.columns = form.columns.map(c => {
      const old = subject.columns.find(col => col.id === c.colId);
      return old
        ? { ...old, name: c.name, weight: c.weight } // giữ score, bonus; đổi tên và tỉ lệ
        : { id: newId(), name: c.name, weight: c.weight, score: null, bonus: 0, locked: false };
    });
  }

  saveData();
  resetForm();
  renderAll();
});

// Nút ✕ và ô tỉ lệ được tạo sau, nên lắng nghe ở phần tử cha (event delegation)
columnList.addEventListener("click", event => {
  if (event.target.classList.contains("remove-col-btn")) {
    event.target.closest(".column-row").remove();
    updateWeightSum();
  }
});
columnList.addEventListener("input", updateWeightSum);

// ===== 4. HIỂN THỊ =====

const subjectList = document.getElementById("subject-list");

// Tạo HTML cho một thẻ môn (chỉ tạo khung và ô nhập; số liệu do refreshCard điền)
function renderCard(subject) {
  // Cột đã khoá: ô nhập bị vô hiệu (disabled) để không lỡ tay sửa
  const rows = subject.columns.map(col => {
    const disabled = col.locked ? "disabled" : "";
    return `
    <tr data-col-id="${col.id}" class="${col.locked ? "locked" : ""}">
      <td>${escapeHtml(col.name)}</td>
      <td>${fmt(col.weight)}%</td>
      <td><input type="number" data-field="score" min="0" max="${MAX_SCORE}" step="any"
                 placeholder="–" value="${col.score ?? ""}" ${disabled}></td>
      <td><input type="number" data-field="bonus" min="0" step="any"
                 placeholder="0" value="${col.bonus || ""}" ${disabled}></td>
      <td><button type="button" class="lock-btn" data-action="lock"
                  title="${col.locked ? "Mở khoá điểm" : "Khoá: xác nhận đây là điểm chính thức"}">${col.locked ? "🔒" : "🔓"}</button></td>
      <td class="cell-effective"></td>
      <td class="cell-need"></td>
    </tr>`;
  }).join("");

  return `
    <article class="subject-card" data-subject-id="${subject.id}">
      <header>
        <h3>${escapeHtml(subject.name)}</h3>
        <span class="credits">${fmt(subject.credits)} tín chỉ</span>
        <span class="badge" hidden>Đã chốt điểm</span>
        <button type="button" class="secondary small" data-action="edit">Sửa</button>
        <button type="button" class="danger" data-action="delete">Xoá môn</button>
      </header>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Cột</th><th>Tỉ lệ</th><th>Điểm</th><th>Bonus</th><th>Khoá</th><th>Điểm tính</th><th>Cần đạt</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="subject-footer">
        <label>Điểm kỳ vọng:
          <input type="number" data-field="target" min="0" max="${MAX_SCORE}" step="any"
                 placeholder="VD: 8" value="${subject.target ?? ""}">
        </label>
        <p class="muted legend">🔒 điểm chính thức đã khoá · ô vàng: điểm dự đoán (chưa khoá)</p>
        <p class="subject-current"></p>
        <p class="subject-message"></p>
      </div>
    </article>`;
}

// Cập nhật các con số trong một thẻ môn mà KHÔNG tạo lại ô nhập
// (tạo lại sẽ làm mất con trỏ khi đang gõ)
function refreshCard(card, subject) {
  const stats = subjectStats(subject);
  const result = requiredScores(subject);

  for (const col of subject.columns) {
    const row = card.querySelector(`tr[data-col-id="${col.id}"]`);
    row.querySelector(".cell-effective").textContent = hasScore(col) ? fmt(effectiveScore(col)) : "—";
    row.querySelector('[data-field="score"]').classList.toggle("guess", isGuess(col));
    row.querySelector(".lock-btn").disabled = !hasScore(col); // chưa có điểm thì chưa khoá được
    row.querySelector(".cell-need").textContent =
      !hasScore(col) && col.id in result.needed ? fmt(result.needed[col.id]) : "";
  }

  card.querySelector(".badge").hidden = !isFinalized(subject);
  const guessNote = subject.columns.some(isGuess) ? " <em>(có điểm dự đoán)</em>" : "";

  const current = card.querySelector(".subject-current");
  if (stats.current === null) {
    current.textContent = "Chưa có điểm nào.";
  } else if (stats.complete) {
    current.innerHTML = `Điểm tổng kết: <strong>${fmt(stats.current)}</strong>${guessNote}`;
  } else {
    current.innerHTML = `Điểm hiện tại: <strong>${fmt(stats.current)}</strong>
      (trung bình trên ${fmt(stats.enteredWeight)}% đã có điểm)${guessNote}`;
  }

  const message = card.querySelector(".subject-message");
  const target = subject.target === null ? "" : fmt(subject.target);
  switch (result.status) {
    case "no-target":
      message.className = "subject-message";
      message.textContent = "Nhập điểm kỳ vọng để xem điểm cần đạt ở các cột còn lại.";
      break;
    case "complete":
      if (stats.current + 1e-9 >= subject.target) {
        message.className = "subject-message good";
        message.textContent = `Đã nhập đủ điểm và đạt mục tiêu ${target}.`;
      } else {
        message.className = "subject-message bad";
        message.textContent = `Đã nhập đủ điểm, thiếu ${fmt(subject.target - stats.current)} so với mục tiêu ${target}.`;
      }
      break;
    case "reached":
      message.className = "subject-message good";
      message.textContent = `Bạn đã chắc chắn đạt ${target}, kể cả khi các cột còn lại 0 điểm.`;
      break;
    case "impossible":
      message.className = "subject-message bad";
      message.textContent = `Không thể đạt ${target}: dù được 10 ở mọi cột còn lại, điểm tối đa chỉ là ${fmt(result.maxPossible)}.`;
      break;
    case "ok":
      message.className = "subject-message warn";
      message.textContent = `Để đạt ${target}, hãy nhắm tới số điểm ở cột "Cần đạt" (đã tính bonus).`;
      break;
  }
}

// Các môn mà GPA kỳ vọng đang áp dụng: học kỳ đang xem, hoặc tất cả (tích lũy)
function targetSubjects() {
  return data.targetScope === "all" ? allSubjects() : currentSubjects();
}

// Bảng GPA của từng năm và từng học kỳ (trang Tổng kết)
function renderHistory() {
  const row = (label, subjects, className) => {
    const { gpa, credits } = gpaOf(subjects);
    return `<tr class="${className}">
      <td>${label}</td>
      <td class="num">${subjects.length}</td>
      <td class="num">${fmt(credits)}</td>
      <td class="num">${gpa === null ? "--" : fmt(gpa)}</td>
    </tr>`;
  };
  const rows = data.years.map(year =>
    row(escapeHtml(year.name), yearSubjects(year), "year-row") +
    year.semesters.map(semester => row(`&nbsp;&nbsp;&nbsp;${escapeHtml(semester.name)}`, semester.subjects, "")).join("")
  ).join("");
  document.getElementById("history-table").innerHTML = data.years.length === 0
    ? `<p class="muted">Chưa có năm học nào.</p>`
    : `<table>
        <thead><tr><th>Năm / học kỳ</th><th class="num">Số môn</th><th class="num">Tín chỉ có điểm</th><th class="num">GPA</th></tr></thead>
        <tbody>${rows}${row("<strong>Tích lũy</strong>", allSubjects(), "year-row")}</tbody>
      </table>`;
}

function refreshOverall() {
  renderHistory();
  const place = currentPlace();
  const show = (id, result) => {
    document.getElementById(id).textContent = result.gpa === null ? "--" : `${fmt(result.gpa)} (${fmt(result.credits)} tín chỉ)`;
  };
  show("semester-gpa", gpaOf(currentSubjects()));
  show("year-gpa", place ? gpaOf(yearSubjects(place.year)) : { gpa: null });
  show("overall-gpa", gpaOf(allSubjects()));
  document.getElementById("semester-label").textContent = place ? `${place.year.name} · ${place.semester.name}` : "học kỳ";
  document.getElementById("year-label").textContent = place ? place.year.name : "năm";

  const result = overallRequired(targetSubjects());
  const message = document.getElementById("overall-target-message");
  const applyButton = document.getElementById("apply-target-btn");
  const target = data.overallTarget === null ? "" : fmt(data.overallTarget);
  applyButton.hidden = result.status !== "ok";

  switch (result.status) {
    case "no-target":
      message.className = "subject-message";
      message.textContent = "Nhập GPA kỳ vọng để biết các môn chưa chốt điểm cần trung bình bao nhiêu.";
      break;
    case "no-subjects":
      message.className = "subject-message";
      message.textContent = "Chưa có môn nào.";
      break;
    case "complete":
      message.className = result.gpa + 1e-9 >= data.overallTarget ? "subject-message good" : "subject-message bad";
      message.textContent = `Mọi môn đã chốt điểm. GPA: ${fmt(result.gpa)} (mục tiêu ${target}).`;
      break;
    case "reached":
      message.className = "subject-message good";
      message.textContent = `Bạn đã chắc chắn đạt GPA ${target} nhờ các môn đã chốt.`;
      break;
    case "impossible":
      message.className = "subject-message bad";
      message.textContent = `Không thể đạt ${target}: các môn còn lại (${fmt(result.openCredits)} tín chỉ) sẽ cần trung bình ${fmt(result.need)}, quá 10.`;
      break;
    case "ok":
      message.className = "subject-message warn";
      message.textContent = `Để GPA đạt ${target}, các môn chưa chốt điểm (${fmt(result.openCredits)} tín chỉ) cần trung bình ${fmt(result.need)}.` +
        (result.fixedCredits > 0 ? ` Đã tính ${fmt(result.fixedCredits)} tín chỉ của các môn đã chốt.` : "");
      break;
  }
}

// Vẽ lại toàn bộ danh sách môn
function renderAll() {
  renderYears();
  const place = currentPlace();
  document.getElementById("subject-list-title").textContent =
    place ? `Các môn · ${place.year.name} · ${place.semester.name}` : "Các môn";
  document.getElementById("semester-actions").hidden = !place;

  const subjects = currentSubjects();
  if (!place) {
    subjectList.innerHTML = `<p class="muted">Chưa chọn học kỳ. Thêm năm học ở phần trên nhé.</p>`;
  } else if (subjects.length === 0) {
    subjectList.innerHTML = `<p class="muted">Học kỳ này chưa có môn nào. Thêm môn ở phần trên nhé.</p>`;
  } else {
    subjectList.innerHTML = subjects.map(renderCard).join("");
    for (const subject of subjects) {
      refreshCard(subjectList.querySelector(`[data-subject-id="${subject.id}"]`), subject);
    }
  }
  refreshOverall();
}

// ===== 5. XỬ LÝ KHI NHẬP ĐIỂM =====

// Đọc ô nhập số. Trả về: null nếu để trống, số nếu hợp lệ, undefined nếu sai.
function readNumber(input, min, max) {
  if (input.value.trim() === "") return null;
  const value = Number(input.value);
  if (!Number.isFinite(value) || value < min || value > max) return undefined;
  return value;
}

subjectList.addEventListener("input", event => {
  const input = event.target;
  const field = input.dataset.field;
  if (!field) return;

  const card = input.closest(".subject-card");
  const subject = currentSubjects().find(s => s.id === card.dataset.subjectId);

  // Điểm, bonus và điểm kỳ vọng đều nằm trong khoảng 0–10
  const value = readNumber(input, 0, MAX_SCORE);

  // Giá trị sai: tô đỏ ô nhập và không lưu
  input.classList.toggle("invalid", value === undefined);
  if (value === undefined) return;

  if (field === "target") {
    subject.target = value;
  } else {
    const col = subject.columns.find(c => c.id === input.closest("tr").dataset.colId);
    col[field] = field === "bonus" ? (value ?? 0) : value;
  }

  saveData();
  refreshCard(card, subject);
  refreshOverall();
});

subjectList.addEventListener("click", event => {
  const action = event.target.dataset.action;
  if (!action) return;
  const card = event.target.closest(".subject-card");
  if (!card) return;
  const subject = currentSubjects().find(s => s.id === card.dataset.subjectId);

  if (action === "lock") {
    const col = subject.columns.find(c => c.id === event.target.closest("tr").dataset.colId);
    if (col.locked && !confirm(`Mở khoá điểm "${col.name}"? Điểm này sẽ thành điểm dự đoán và sửa được.`)) return;
    col.locked = !col.locked;
    saveData();
    renderAll(); // vẽ lại để bật/tắt ô nhập
  } else if (action === "edit") {
    startEdit(subject);
  } else if (action === "delete") {
    if (!confirm(`Xoá môn "${subject.name}"? Không thể hoàn tác.`)) return;
    const list = currentSubjects();
    list.splice(list.indexOf(subject), 1); // xoá phần tử khỏi mảng (giống vector::erase)
    if (editingId === subject.id) resetForm(); // đang sửa đúng môn này thì thoát chế độ sửa
    saveData();
    renderAll();
  }
});

// Ô GPA tổng kỳ vọng
const overallTargetInput = document.getElementById("overall-target");
overallTargetInput.value = data.overallTarget ?? "";
overallTargetInput.addEventListener("input", () => {
  const value = readNumber(overallTargetInput, 0, MAX_SCORE);
  overallTargetInput.classList.toggle("invalid", value === undefined);
  if (value === undefined) return;
  data.overallTarget = value;
  saveData();
  refreshOverall();
});

// Chọn phạm vi GPA kỳ vọng: học kỳ này / tích lũy
const targetScopeSelect = document.getElementById("target-scope");
targetScopeSelect.value = data.targetScope;
targetScopeSelect.addEventListener("change", () => {
  data.targetScope = targetScopeSelect.value;
  saveData();
  refreshOverall();
});

// Đặt điểm kỳ vọng của mọi môn chưa chốt bằng mức trung bình cần đạt
document.getElementById("apply-target-btn").addEventListener("click", () => {
  const result = overallRequired(targetSubjects());
  if (result.status !== "ok") return;
  for (const subject of targetSubjects()) {
    if (!isFinalized(subject)) subject.target = result.need;
  }
  saveData();
  renderAll();
});

// ===== 6. NĂM HỌC VÀ HỌC KỲ =====

const yearList = document.getElementById("year-list");
const MAX_SEMESTERS = 3;

// Vẽ danh sách năm học, mỗi năm có các nút học kỳ kèm GPA
function renderYears() {
  if (data.years.length === 0) {
    yearList.innerHTML = `<p class="muted">Chưa có năm học nào.</p>`;
    return;
  }
  yearList.innerHTML = data.years.map(year => {
    const yearGpa = gpaOf(yearSubjects(year)).gpa;
    const chips = year.semesters.map(semester => {
      const { gpa } = gpaOf(semester.subjects);
      const active = semester.id === data.selectedSemesterId ? "active" : "";
      return `
        <button type="button" class="chip ${active}" data-action="select-semester" data-semester-id="${semester.id}">
          ${escapeHtml(semester.name)}
          <small>${semester.subjects.length} môn · GPA ${gpa === null ? "--" : fmt(gpa)}</small>
        </button>`;
    }).join("");
    const canAdd = year.semesters.length < MAX_SEMESTERS;
    return `
      <div class="year" data-year-id="${year.id}">
        <div class="year-head">
          <strong>${escapeHtml(year.name)}</strong>
          <span class="muted">GPA năm: ${yearGpa === null ? "--" : fmt(yearGpa)}</span>
          <span class="year-buttons">
            ${canAdd ? `<button type="button" class="secondary small" data-action="add-semester">+ Học kỳ</button>` : ""}
            <button type="button" class="secondary small" data-action="rename-year">Đổi tên</button>
            <button type="button" class="danger" data-action="delete-year">Xoá năm</button>
          </span>
        </div>
        <div class="chips">${chips}</div>
      </div>`;
  }).join("");
}

// Chuyển sang học kỳ khác: thoát chế độ sửa, vẽ lại mọi thứ
function selectSemester(id) {
  data.selectedSemesterId = id;
  saveData();
  resetForm();
  renderAll();
}

// Hỏi tên mới bằng hộp thoại có sẵn của trình duyệt. Trả về null nếu huỷ.
function askName(message, current) {
  const name = prompt(message, current);
  return name === null || name.trim() === "" ? null : name.trim();
}

document.getElementById("add-year-btn").addEventListener("click", () => {
  const year = newYear(`Năm ${data.years.length + 1}`);
  data.years.push(year);
  selectSemester(year.semesters[0].id);
});

yearList.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset.action;
  const year = data.years.find(y => y.id === button.closest(".year").dataset.yearId);

  if (action === "select-semester") {
    selectSemester(button.dataset.semesterId);
  } else if (action === "add-semester") {
    const semester = { id: newId(), name: `Học kỳ ${year.semesters.length + 1}`, subjects: [] };
    year.semesters.push(semester);
    selectSemester(semester.id);
  } else if (action === "rename-year") {
    const name = askName("Tên năm học:", year.name);
    if (name === null) return;
    year.name = name;
    saveData();
    resetForm();
    renderAll();
  } else if (action === "delete-year") {
    const count = yearSubjects(year).length;
    if (!confirm(`Xoá "${year.name}" cùng ${count} môn bên trong? Không thể hoàn tác.`)) return;
    const wasSelected = year.semesters.some(s => s.id === data.selectedSemesterId);
    data.years = data.years.filter(y => y !== year);
    if (wasSelected) {
      const first = data.years[0]?.semesters[0];
      data.selectedSemesterId = first ? first.id : null;
    }
    saveData();
    resetForm();
    renderAll();
  }
});

// Đổi tên / xoá học kỳ đang xem
document.getElementById("rename-semester-btn").addEventListener("click", () => {
  const place = currentPlace();
  const name = askName("Tên học kỳ:", place.semester.name);
  if (name === null) return;
  place.semester.name = name;
  saveData();
  resetForm();
  renderAll();
});

document.getElementById("delete-semester-btn").addEventListener("click", () => {
  const { year, semester } = currentPlace();
  if (!confirm(`Xoá "${year.name} · ${semester.name}" cùng ${semester.subjects.length} môn bên trong? Không thể hoàn tác.`)) return;
  year.semesters = year.semesters.filter(s => s !== semester);
  const next = year.semesters[0] ?? data.years.flatMap(y => y.semesters)[0];
  data.selectedSemesterId = next ? next.id : null;
  saveData();
  resetForm();
  renderAll();
});

// ===== 7. KẾT NỐI VỚI ĐỒNG BỘ TÀI KHOẢN =====
// sync.js (phần đăng nhập Firebase) gọi các hàm này để đọc và thay dữ liệu.
window.gpaApp = {
  getData() {
    return data;
  },

  // Thay toàn bộ dữ liệu bằng bản từ tài khoản (hoặc bản trống khi đăng xuất)
  replaceData(newData) {
    const selected = data.selectedSemesterId;
    data = newData;
    // Giữ học kỳ đang xem nếu vẫn còn, không thì chọn học kỳ đầu tiên
    const ids = data.years.flatMap(y => y.semesters.map(s => s.id));
    data.selectedSemesterId = ids.includes(selected) ? selected : (ids[0] ?? null);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); // chỉ lưu máy này, không gửi lại lên mạng
    resetForm();
    renderAll();
  },

  // Dữ liệu trống ban đầu (dùng khi đăng xuất)
  emptyData() {
    const year = newYear("Năm 1");
    return { years: [year], selectedSemesterId: year.semesters[0].id, overallTarget: null, targetScope: "semester", updatedAt: 0 };
  },
};

// ===== 8. CHUYỂN TRANG =====
// Cả 3 "trang" nằm trong cùng file HTML; phần sau dấu # trên địa chỉ cho biết đang xem trang nào.
// Nhờ vậy dữ liệu và trạng thái đăng nhập không phải tải lại mỗi lần chuyển trang,
// mà nút Quay lại của trình duyệt vẫn dùng được.
const VIEWS = ["diem", "tong-ket", "tai-khoan"];

function showView() {
  const hash = location.hash.slice(1);
  const name = VIEWS.includes(hash) ? hash : "diem";
  for (const view of VIEWS) {
    document.getElementById(`view-${view}`).hidden = view !== name;
  }
  for (const link of document.querySelectorAll(".tabs a")) {
    link.classList.toggle("active", link.dataset.view === name);
  }
}
window.addEventListener("hashchange", showView);

// ===== KHỞI ĐỘNG =====
resetForm();
renderAll();
showView();
