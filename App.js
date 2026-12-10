const DENOMINATIONS = [
  { label: "500 ريال", value: 500 },
  { label: "200 ريال", value: 200 },
  { label: "100 ريال", value: 100 },
  { label: "50 ريال", value: 50 },
  { label: "20 ريال", value: 20 },
  { label: "10 ريال", value: 10 },
  { label: "5 ريال", value: 5 },
  { label: "2 ريال", value: 2 },
  { label: "1 ريال", value: 1 },
  { label: "50 هللة", value: 0.5 },
  { label: "25 هللة", value: 0.25 },
  { label: "10 هللة", value: 0.1 }
];

const STORAGE_KEY = "pharmacy_shift_treasury_state_v2";

const defaultState = {
  pharmacist: "",
  receiver: "",
  branch: "صيدليات معاذ - جيزان",
  shiftPeriod: "صباحية",
  openingFloat: 500,
  cashSales: 0,
  madaTotal: 0,
  sadadTotal: 0,
  creditDeliveryTotal: 0,
  bupaTotal: 0,
  tawuniyaTotal: 0,
  returnsTotal: 0,
  cardReturnsTotal: 0,
  billAmount: 0,
  paidAmount: 0,
  counts: {},
  pettyCash: [],
  snapshots: [],
  closings: [],
  wantList: [],
  nearExpiry: [],
  branchNotes: [],
  schedule: []
};

function cloneDefaults() {
  return JSON.parse(JSON.stringify(defaultState));
}

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaults();
    return { ...cloneDefaults(), ...JSON.parse(raw) };
  } catch (e) {
    return cloneDefaults();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function fmt(num) {
  const n = Number(num) || 0;
  return `${n.toFixed(2)} ر.س`;
}

function getPettyTotal() {
  return (state.pettyCash || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
}

function getCountedCashTotal() {
  return DENOMINATIONS.reduce((sum, d) => {
    const qty = Number(state.counts[d.value]) || 0;
    return sum + qty * d.value;
  }, 0);
}

function getExpectedCashTotal() {
  const opening = Number(state.openingFloat) || 0;
  const cashSales = Number(state.cashSales) || 0;
  const returnsAmt = Number(state.returnsTotal) || 0;
  const pettyAmt = getPettyTotal();
  return opening + cashSales - returnsAmt - pettyAmt;
}

function diagnoseVariance(variance) {
  const rounded = Math.round(variance * 100) / 100;
  if (Math.abs(rounded) < 0.01) {
    return { status: "مطابق", cls: "ok", text: "الخزينة مطابقة تماماً دون عجز أو زيادة." };
  }
  if (rounded < 0) {
    return {
      status: `عجز (${fmt(Math.abs(rounded))})`,
      cls: "err",
      text: `يوجد عجز نقدي قدره ${fmt(Math.abs(rounded))}. راجع المرتجعات النقدية، المصروفات النثرية من الدرج، أو أخطاء الباقي للعملاء.`
    };
  }
  return {
    status: `زيادة (${fmt(rounded)})`,
    cls: "warn",
    text: `توجد زيادة نقدية قدرها ${fmt(rounded)}. راجع الفواتير النقدية غير المسجلة أو فروق الباقي.`
  };
}

function renderDenominations() {
  const tbody = document.getElementById("denom-tbody");
  tbody.innerHTML = "";
  DENOMINATIONS.forEach((d) => {
    const qty = Number(state.counts[d.value]) || 0;
    const lineTotal = qty * d.value;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${d.label}</td>
      <td><input type="number" min="0" step="1" data-denom="${d.value}" value="${qty}" style="max-width:110px;margin:auto;" /></td>
      <td>${fmt(lineTotal)}</td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll("input[data-denom]").forEach((input) => {
    input.addEventListener("input", (e) => {
      const key = e.target.getAttribute("data-denom");
      state.counts[key] = Math.max(0, parseInt(e.target.value || "0", 10));
      saveState();
      updateAll();
    });
  });
}

function renderPettyCash() {
  const tbody = document.getElementById("petty-tbody");
  tbody.innerHTML = "";
  (state.pettyCash || []).forEach((item, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(item.title)}</td>
      <td>${fmt(item.amount)}</td>
      <td><button class="btn btn-danger" data-del-petty="${idx}">حذف</button></td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-del-petty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-del-petty"));
      state.pettyCash.splice(idx, 1);
      saveState();
      updateAll();
    });
  });
}

function renderSnapshots() {
  const tbody = document.getElementById("snapshots-tbody");
  tbody.innerHTML = "";
  (state.snapshots || []).forEach((snap, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(snap.time)}</td>
      <td>${escapeHtml(snap.shift)}</td>
      <td>${fmt(snap.counted)}</td>
      <td><button class="btn btn-danger" data-del-snap="${idx}">حذف</button></td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-del-snap]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-del-snap"));
      state.snapshots.splice(idx, 1);
      saveState();
      renderSnapshots();
    });
  });
}

function renderClosings() {
  const tbody = document.getElementById("closings-tbody");
  tbody.innerHTML = "";
  (state.closings || []).forEach((c) => {
    const handover = `${c.pharmacist || "-"} ← ${c.receiver || "-"}`;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(c.date)}</td>
      <td>${escapeHtml(c.shift)}</td>
      <td>${escapeHtml(handover)}</td>
      <td>${fmt(c.counted)}</td>
      <td>${fmt(c.expected)}</td>
      <td>${fmt(c.variance)}</td>
      <td>${escapeHtml(c.diagnosis)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderWantList() {
  const tbody = document.getElementById("want-tbody");
  tbody.innerHTML = "";
  (state.wantList || []).forEach((w, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(w.item)}</td>
      <td>${escapeHtml(w.qty)}</td>
      <td>${escapeHtml(w.priority)}</td>
      <td><button class="btn btn-danger" data-del-want="${idx}">حذف</button></td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-del-want]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-del-want"));
      state.wantList.splice(idx, 1);
      saveState();
      renderWantList();
    });
  });
}

function renderNearExpiry() {
  const tbody = document.getElementById("exp-tbody");
  tbody.innerHTML = "";
  (state.nearExpiry || []).forEach((item, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(item.item)}</td>
      <td>${escapeHtml(item.expiry)}</td>
      <td>${escapeHtml(item.qty)}</td>
      <td><button class="btn btn-danger" data-del-exp="${idx}">حذف</button></td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-del-exp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-del-exp"));
      state.nearExpiry.splice(idx, 1);
      saveState();
      renderNearExpiry();
    });
  });
}

function renderBranchNotes() {
  const tbody = document.getElementById("notes-tbody");
  tbody.innerHTML = "";
  (state.branchNotes || []).forEach((n, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(n.time)}</td>
      <td>${escapeHtml(n.category)}</td>
      <td>${escapeHtml(n.text)}</td>
      <td><button class="btn btn-danger" data-del-note="${idx}">حذف</button></td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-del-note]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-del-note"));
      state.branchNotes.splice(idx, 1);
      saveState();
      renderBranchNotes();
    });
  });
}

function renderSchedule() {
  const tbody = document.getElementById("schedule-tbody");
  tbody.innerHTML = "";
  (state.schedule || []).forEach((s, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(s.date)}</td>
      <td>${escapeHtml(s.shift)}</td>
      <td>${escapeHtml(s.note)}</td>
      <td><button class="btn btn-danger" data-del-sched="${idx}">حذف</button></td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll("[data-del-sched]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-del-sched"));
      state.schedule.splice(idx, 1);
      saveState();
      renderSchedule();
    });
  });
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function updateAll() {
  const counted = getCountedCashTotal();
  const expected = getExpectedCashTotal();
  const variance = counted - expected;

  document.getElementById("opening-float-badge").textContent =
    `عهدة افتتاح الخزينة: ${fmt(state.openingFloat)}`;
  document.getElementById("branch-badge").textContent =
    `الفرع: ${state.branch || "صيدليات معاذ - جيزان"}`;
  document.getElementById("counted-cash-total").textContent = fmt(counted);
  document.getElementById("expected-cash-total").textContent = fmt(expected);

  const change = (Number(state.paidAmount) || 0) - (Number(state.billAmount) || 0);
  const changeEl = document.getElementById("change-due");
  changeEl.textContent = fmt(change);
  changeEl.className = `val ${change < 0 ? "err" : "ok"}`;

  const totalSales =
    (Number(state.cashSales) || 0) +
    (Number(state.madaTotal) || 0) +
    (Number(state.sadadTotal) || 0) +
    (Number(state.creditDeliveryTotal) || 0) +
    (Number(state.bupaTotal) || 0) +
    (Number(state.tawuniyaTotal) || 0);

  const deductions =
    (Number(state.returnsTotal) || 0) +
    (Number(state.cardReturnsTotal) || 0) +
    getPettyTotal();

  document.getElementById("total-sales-kpi").textContent = fmt(totalSales);
  document.getElementById("deductions-kpi").textContent = fmt(deductions);

  const diag = diagnoseVariance(variance);
  const varEl = document.getElementById("variance-kpi");
  varEl.textContent = fmt(variance);
  varEl.className = `val ${diag.cls}`;

  const diagTextEl = document.getElementById("variance-diagnosis");
  diagTextEl.textContent = diag.text;
  diagTextEl.className = diag.cls;

  renderDenominations();
  renderPettyCash();
  renderSnapshots();
  renderClosings();
  renderWantList();
  renderNearExpiry();
  renderBranchNotes();
  renderSchedule();
}

function bindInputs() {
  const map = [
    ["pharmacist-name", "pharmacist", "string"],
    ["receiver-name", "receiver", "string"],
    ["branch-name", "branch", "string"],
    ["shift-period", "shiftPeriod", "string"],
    ["opening-float", "openingFloat", "number"],
    ["cash-sales", "cashSales", "number"],
    ["mada-total", "madaTotal", "number"],
    ["sadad-total", "sadadTotal", "number"],
    ["credit-delivery-total", "creditDeliveryTotal", "number"],
    ["bupa-total", "bupaTotal", "number"],
    ["tawuniya-total", "tawuniyaTotal", "number"],
    ["returns-total", "returnsTotal", "number"],
    ["card-returns-total", "cardReturnsTotal", "number"],
    ["bill-amount", "billAmount", "number"],
    ["paid-amount", "paidAmount", "number"]
  ];

  map.forEach(([id, key, type]) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.value = state[key];
    el.addEventListener("input", (e) => {
      state[key] = type === "number" ? Number(e.target.value) || 0 : e.target.value;
      saveState();
      updateAll();
    });
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.getAttribute("data-tab")}`).classList.add("active");
    });
  });

  document.getElementById("clear-denom-btn").addEventListener("click", () => {
    state.counts = {};
    saveState();
    updateAll();
  });

  document.getElementById("save-snapshot-btn").addEventListener("click", () => {
    state.snapshots.unshift({
      time: new Date().toLocaleString("ar-SA"),
      shift: state.shiftPeriod,
      counted: getCountedCashTotal()
    });
    saveState();
    renderSnapshots();
  });

  document.getElementById("add-petty-btn").addEventListener("click", () => {
    const titleEl = document.getElementById("petty-title");
    const amtEl = document.getElementById("petty-amount");
    const title = titleEl.value.trim();
    const amount = Number(amtEl.value) || 0;
    if (!title || amount <= 0) return;
    state.pettyCash.push({ title, amount });
    titleEl.value = "";
    amtEl.value = "0";
    saveState();
    updateAll();
  });

  document.getElementById("save-closing-btn").addEventListener("click", () => {
    const counted = getCountedCashTotal();
    const expected = getExpectedCashTotal();
    const variance = counted - expected;
    const diag = diagnoseVariance(variance);
    state.closings.unshift({
      date: new Date().toLocaleDateString("ar-SA"),
      shift: state.shiftPeriod,
      pharmacist: state.pharmacist || "-",
      receiver: state.receiver || "-",
      counted,
      expected,
      variance,
      diagnosis: diag.status
    });
    saveState();
    renderClosings();
  });

  document.getElementById("print-pdf-btn").addEventListener("click", () => {
    window.print();
  });

  document.getElementById("add-want-btn").addEventListener("click", () => {
    const itemEl = document.getElementById("want-item");
    const qtyEl = document.getElementById("want-qty");
    const prioEl = document.getElementById("want-priority");
    const item = itemEl.value.trim();
    const qty = Math.max(1, parseInt(qtyEl.value || "1", 10));
    if (!item) return;
    state.wantList.unshift({ item, qty, priority: prioEl.value });
    itemEl.value = "";
    qtyEl.value = "1";
    saveState();
    renderWantList();
  });

  document.getElementById("copy-want-btn").addEventListener("click", () => {
    if (!state.wantList || !state.wantList.length) return;
    const lines = state.wantList.map((w) => `- ${w.item} (الكمية: ${w.qty} - ${w.priority})`);
    const text = `نواقص فرع (${state.branch || "جيزان"}):\n${lines.join("\n")}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  });

  document.getElementById("add-exp-btn").addEventListener("click", () => {
    const itemEl = document.getElementById("exp-item");
    const dateEl = document.getElementById("exp-date");
    const qtyEl = document.getElementById("exp-qty");
    const item = itemEl.value.trim();
    const expiry = dateEl.value.trim();
    const qty = Math.max(1, parseInt(qtyEl.value || "1", 10));
    if (!item || !expiry) return;
    state.nearExpiry.unshift({ item, expiry, qty });
    itemEl.value = "";
    dateEl.value = "";
    qtyEl.value = "1";
    saveState();
    renderNearExpiry();
  });

  document.getElementById("add-note-btn").addEventListener("click", () => {
    const catEl = document.getElementById("note-category");
    const textEl = document.getElementById("note-text");
    const text = textEl.value.trim();
    if (!text) return;
    state.branchNotes.unshift({
      time: new Date().toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" }),
      category: catEl.value,
      text
    });
    textEl.value = "";
    saveState();
    renderBranchNotes();
  });

  document.getElementById("add-sched-btn").addEventListener("click", () => {
    const dateVal = document.getElementById("sched-date").value;
    const shiftVal = document.getElementById("sched-shift").value;
    const noteVal = document.getElementById("sched-note").value.trim();
    if (!dateVal) return;
    state.schedule.push({ date: dateVal, shift: shiftVal, note: noteVal || "-" });
    document.getElementById("sched-note").value = "";
    saveState();
    renderSchedule();
  });

  document.getElementById("export-json-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pharmacy-treasury-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("import-json-input").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        state = { ...cloneDefaults(), ...parsed };
        saveState();
        bindInputs();
        updateAll();
      } catch (err) {
        alert("تعذر قراءة ملف JSON.");
      }
    };
    reader.readAsText(file);
  });

  document.getElementById("export-xlsx-btn").addEventListener("click", () => {
    const counted = getCountedCashTotal();
    const expected = getExpectedCashTotal();
    const variance = counted - expected;
    const rows = [
      ["البند", "القيمة"],
      ["الفرع", state.branch || "صيدليات معاذ - جيزان"],
      ["الصيدلي المُسلِّم", state.pharmacist || "-"],
      ["الصيدلي المستلم", state.receiver || "-"],
      ["الوردية", state.shiftPeriod],
      ["عهدة الافتتاح (ر.س)", Number(state.openingFloat) || 0],
      ["مبيعات نقدية (ر.س)", Number(state.cashSales) || 0],
      ["مدى (ر.س)", Number(state.madaTotal) || 0],
      ["سداد (ر.س)", Number(state.sadadTotal) || 0],
      ["آجل / توصيل (ر.س)", Number(state.creditDeliveryTotal) || 0],
      ["بوبا (ر.س)", Number(state.bupaTotal) || 0],
      ["التعاونية (ر.س)", Number(state.tawuniyaTotal) || 0],
      ["المرتجعات النقدية (ر.س)", Number(state.returnsTotal) || 0],
      ["مرتجعات مدى / إلكتروني (ر.س)", Number(state.cardReturnsTotal) || 0],
      ["المصروفات النثرية (ر.س)", getPettyTotal()],
      ["النقدية المعدودة (ر.س)", counted],
      ["النقدية المتوقعة (ر.س)", expected],
      ["الفرق (ر.س)", variance],
      ["عدد أصناف النواقص المسجلة", (state.wantList || []).length],
      ["عدد أصناف الصلاحية القريبة", (state.nearExpiry || []).length]
    ];
    const tableHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:x="urn:schemas-microsoft-com:office:excel"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="UTF-8" /></head>
      <body><table>${rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</table></body>
      </html>`;
    const blob = new Blob([tableHtml], { type: "application/vnd.ms-excel" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pharmacy-closing-jazan-${new Date().toISOString().slice(0, 10)}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

function registerServiceWorker() {
  const statusEl = document.getElementById("sw-status");
  if (!("serviceWorker" in navigator)) {
    statusEl.textContent = "حالة الكاش: Service Worker غير مدعوم";
    return;
  }
  navigator.serviceWorker
    .register("./sw.js", { scope: "./" })
    .then(() => {
      statusEl.textContent = "حالة الكاش: جاهز للعمل أوفلاين";
    })
    .catch(() => {
      statusEl.textContent = "حالة الكاش: وضع المعاينة المباشرة";
    });
}

function init() {
  bindInputs();
  updateAll();
  registerServiceWorker();
}

document.addEventListener("DOMContentLoaded", init);
