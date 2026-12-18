// =====================================================================
// GPA Tracker
// Cấu trúc file:
//   1. Dữ liệu và lưu trữ (localStorage)
//   2. Các hàm tính toán (không đụng tới giao diện)
//   3. Form thêm môn
//   4. Hiển thị danh sách môn và tổng kết
//   5. Xử lý khi người dùng nhập điểm
// =====================================================================

// ===== 1. DỮ LIỆU VÀ LƯU TRỮ =====

const STORAGE_KEY = "gpa-tracker-data";
const MAX_SCORE = 10; // thang điểm 10

// Cấu trúc một môn (giống struct trong C++):
// {
//   id: "abc123",
//   name: "Giải tích 1",
//   credits: 3,
//   target: 8,          // điểm kỳ vọng, null nếu chưa đặt
//   columns: [
//     { id: "x1", name: "Giữa kỳ", weight: 30, score: 7.5, bonus: 0.5 },
//     { id: "x2", name: "Cuối kỳ", weight: 50, score: null, bonus: 0 }  // null = chưa có điểm
//   ]
// }
let subjects = loadSubjects();

function loadSubjects() {
  const text = localStorage.getItem(STORAGE_KEY);
  if (!text) return [];
  try {
    return JSON.parse(text); // chuỗi JSON -> mảng object
  } catch {
    return []; // dữ liệu hỏng thì bắt đầu lại từ đầu
  }
}

function saveSubjects() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(subjects)); // mảng -> chuỗi JSON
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

// GPA tổng = trung bình các môn, có trọng số là số tín chỉ.
// Chỉ tính những môn đã có ít nhất một cột điểm.
function overallGpa() {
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

// ---------------------------------------------------------------------
// TÍNH ĐIỂM CẦN ĐẠT Ở CÁC CỘT CÒN LẠI
//
// Ý tưởng: mỗi cột còn lại phải "góp" một phần BẰNG NHAU vào số điểm còn thiếu.
//   Còn thiếu R điểm, còn n cột  ->  mỗi cột góp R / n
//   Cột có tỉ lệ w cần đạt  x = (R / n) / w
// Vì w nằm ở mẫu số nên: tỉ lệ thấp -> cần điểm cao, tỉ lệ cao -> cần điểm thấp.
//
// Nếu một cột cần hơn 10 điểm: cho cột đó 10 điểm, trừ phần nó góp được
// khỏi R, rồi chia lại phần còn thiếu cho các cột còn lại.
// Nếu tất cả đều 10 mà vẫn thiếu -> không thể đạt.
//
// Bonus đã biết trước của cột chưa có điểm cũng được tính: điểm cần nhập
// = điểm thực tế cần - bonus.
//
// Kết quả trả về: { status, needed, maxPossible }
//   status: "no-target" | "complete" | "reached" | "impossible" | "ok"
//   needed: { [idCột]: điểm cần nhập }
// ---------------------------------------------------------------------
function requiredScores(subject) {
  const stats = subjectStats(subject);
  const remaining = subject.columns.filter(col => !hasScore(col));

  if (subject.target === null) return { status: "no-target", needed: {} };
  if (remaining.length === 0) return { status: "complete", needed: {} };

  let missing = subject.target - stats.earned; // R: số điểm còn thiếu
  const needed = {};

  // Đã đủ điểm rồi: các cột còn lại chỉ cần 0
  if (missing <= 1e-9) {
    for (const col of remaining) needed[col.id] = 0;
    return { status: "reached", needed };
  }

  // Lặp: tìm các cột cần quá 10 điểm, "chốt" chúng ở 10, rồi chia lại
  let open = remaining.slice(); // các cột chưa bị chốt
  let effective = {};           // điểm thực tế (đã gồm bonus) cần ở mỗi cột
  while (open.length > 0) {
    const share = missing / open.length; // phần mỗi cột phải góp
    const tooHigh = open.filter(col => share / (col.weight / 100) > MAX_SCORE);

    if (tooHigh.length === 0) {
      for (const col of open) effective[col.id] = share / (col.weight / 100);
      open = [];
      missing = 0;
    } else {
      for (const col of tooHigh) {
        effective[col.id] = MAX_SCORE;
        missing -= (col.weight / 100) * MAX_SCORE;
      }
      open = open.filter(col => !tooHigh.includes(col));
    }
  }

  if (missing > 1e-9) {
    // Mọi cột còn lại đều 10 mà vẫn không đủ
    const maxPossible = subject.target - missing;
    return { status: "impossible", needed: {}, maxPossible };
  }

  // Đổi từ điểm thực tế sang điểm cần nhập (trừ bonus), làm tròn LÊN 2 chữ số
  for (const col of remaining) {
    const raw = Math.max(0, effective[col.id] - col.bonus);
    needed[col.id] = Math.ceil(raw * 100 - 1e-9) / 100;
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

// ===== 3. FORM THÊM MÔN =====

const columnList = document.getElementById("column-list");
const weightSumText = document.getElementById("weight-sum");
const formError = document.getElementById("form-error");
const nameInput = document.getElementById("subject-name");
const creditsInput = document.getElementById("subject-credits");

// Thêm một dòng "tên cột + tỉ lệ %" vào form
function addColumnRow(name = "", weight = "") {
  const row = document.createElement("div");
  row.className = "column-row";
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

// Đặt lại form về trạng thái ban đầu
function resetForm() {
  nameInput.value = "";
  creditsInput.value = 3;
  columnList.innerHTML = "";
  addColumnRow("Chuyên cần", 10);
  addColumnRow("Giữa kỳ", 30);
  addColumnRow("Cuối kỳ", 60);
  formError.textContent = "";
}

// Đọc form, kiểm tra hợp lệ. Trả về môn mới, hoặc chuỗi lỗi.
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
    columns.push({ id: newId(), name: colName, weight, score: null, bonus: 0 });
  }
  if (columns.length === 0) return "Môn cần ít nhất một cột điểm.";
  if (Math.abs(readWeightSum() - 100) >= 0.01) return "Tổng tỉ lệ các cột phải bằng 100%.";

  return { id: newId(), name, credits, target: null, columns };
}

document.getElementById("add-column-btn").addEventListener("click", () => addColumnRow());

document.getElementById("save-subject-btn").addEventListener("click", () => {
  const result = readSubjectForm();
  if (typeof result === "string") {
    formError.textContent = result; // có lỗi
    return;
  }
  subjects.push(result);
  saveSubjects();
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
  const rows = subject.columns.map(col => `
    <tr data-col-id="${col.id}">
      <td>${escapeHtml(col.name)}</td>
      <td>${fmt(col.weight)}%</td>
      <td><input type="number" data-field="score" min="0" max="${MAX_SCORE}" step="any"
                 placeholder="–" value="${col.score ?? ""}"></td>
      <td><input type="number" data-field="bonus" min="0" step="any"
                 placeholder="0" value="${col.bonus || ""}"></td>
      <td class="cell-effective"></td>
      <td class="cell-need"></td>
    </tr>`).join("");

  return `
    <article class="subject-card" data-subject-id="${subject.id}">
      <header>
        <h3>${escapeHtml(subject.name)}</h3>
        <span class="credits">${fmt(subject.credits)} tín chỉ</span>
        <button type="button" class="danger" data-action="delete">Xoá môn</button>
      </header>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Cột</th><th>Tỉ lệ</th><th>Điểm</th><th>Bonus</th><th>Điểm tính</th><th>Cần đạt</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="subject-footer">
        <label>Điểm kỳ vọng:
          <input type="number" data-field="target" min="0" max="${MAX_SCORE}" step="any"
                 placeholder="VD: 8" value="${subject.target ?? ""}">
        </label>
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
    row.querySelector(".cell-need").textContent =
      !hasScore(col) && col.id in result.needed ? fmt(result.needed[col.id]) : "";
  }

  const current = card.querySelector(".subject-current");
  if (stats.current === null) {
    current.textContent = "Chưa có điểm nào.";
  } else if (stats.complete) {
    current.innerHTML = `Điểm tổng kết: <strong>${fmt(stats.current)}</strong>`;
  } else {
    current.innerHTML = `Điểm hiện tại: <strong>${fmt(stats.current)}</strong>
      (trung bình trên ${fmt(stats.enteredWeight)}% đã có điểm)`;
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
      message.textContent = `Để đạt ${target}, cần nhập ít nhất số điểm ở cột "Cần đạt" (đã trừ bonus nếu có).`;
      break;
  }
}

function refreshOverall() {
  const { gpa, credits } = overallGpa();
  document.getElementById("overall-gpa").textContent = gpa === null ? "--" : fmt(gpa);
  document.getElementById("overall-note").textContent = gpa === null
    ? "Chưa có môn nào có điểm."
    : `Tính theo tín chỉ, trên ${fmt(credits)} tín chỉ của các môn đã có điểm (môn chưa xong dùng điểm hiện tại).`;
}

// Vẽ lại toàn bộ danh sách môn
function renderAll() {
  if (subjects.length === 0) {
    subjectList.innerHTML = `<p class="muted">Chưa có môn nào. Thêm môn ở phần trên nhé.</p>`;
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
  const subject = subjects.find(s => s.id === card.dataset.subjectId);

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

  saveSubjects();
  refreshCard(card, subject);
  refreshOverall();
});

subjectList.addEventListener("click", event => {
  if (event.target.dataset.action !== "delete") return;
  const card = event.target.closest(".subject-card");
  const subject = subjects.find(s => s.id === card.dataset.subjectId);
  if (!confirm(`Xoá môn "${subject.name}"? Không thể hoàn tác.`)) return;
  subjects = subjects.filter(s => s !== subject);
  saveSubjects();
  renderAll();
});

// ===== KHỞI ĐỘNG =====
resetForm();
renderAll();
