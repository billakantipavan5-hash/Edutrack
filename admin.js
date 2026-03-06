// ============================================
//  EduTrack - Admin Dashboard Script
// ============================================

let allRecords = [];
let filteredRecords = [];

// ── Init on Page Load ──
document.addEventListener("DOMContentLoaded", () => {
  checkAdminAuth();
  loadAttendance();
});

// ── Auth Guard: Prevent direct URL access ──
function checkAdminAuth() {
  // Allow access since password was verified on index.html
  // For extra security, you can use sessionStorage:
  // if (!sessionStorage.getItem("adminAuth")) window.location.href = "index.html";
}

// ── Load All Attendance Records ──
async function loadAttendance() {
  const tbody = document.getElementById("tableBody");
  tbody.innerHTML = `
    <tr>
      <td colspan="8" class="table-loading">
        <div class="spinner small"></div>
        Loading records...
      </td>
    </tr>
  `;

  try {
    const { data, error } = await db
      .from("attendance")
      .select("*")
      .order("timestamp", { ascending: false });

    if (error) throw error;

    allRecords = data || [];
    filteredRecords = [...allRecords];

    updateStats(allRecords);
    applyFilters();

  } catch (err) {
    console.error("Load error:", err);
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="table-empty">
          <span>⚠️</span>
          Failed to load records: ${err.message}
        </td>
      </tr>
    `;
  }
}

// ── Update Stats Cards ──
function updateStats(records) {
  // Total
  document.getElementById("totalCount").textContent = records.length;

  // Today's count
  const today = new Date().toDateString();
  const todayRecs = records.filter(r =>
    new Date(r.timestamp).toDateString() === today
  );
  document.getElementById("todayCount").textContent = todayRecs.length;

  // Unique branches
  const branches = new Set(records.map(r => r.branch));
  document.getElementById("branchCount").textContent = branches.size;

  // Unique subjects
  const subjects = new Set(records.map(r => r.subject));
  document.getElementById("subjectCount").textContent = subjects.size;
}

// ── Apply Filters ──
function applyFilters() {
  const date    = document.getElementById("filterDate").value;
  const year    = document.getElementById("filterYear").value;
  const branch  = document.getElementById("filterBranch").value;
  const subject = document.getElementById("filterSubject").value.toLowerCase().trim();
  const period  = document.getElementById("filterPeriod").value;

  filteredRecords = allRecords.filter(r => {
    if (date) {
      const recDate = new Date(r.timestamp).toISOString().split("T")[0];
      if (recDate !== date) return false;
    }
    if (year   && r.year   !== year)   return false;
    if (branch && r.branch !== branch) return false;
    if (subject && !r.subject.toLowerCase().includes(subject)) return false;
    if (period && r.period !== period) return false;
    return true;
  });

  document.getElementById("filteredCount").textContent = filteredRecords.length + " records";
  renderTable(filteredRecords);
}

// ── Clear Filters ──
function clearFilters() {
  document.getElementById("filterDate").value    = "";
  document.getElementById("filterYear").value    = "";
  document.getElementById("filterBranch").value  = "";
  document.getElementById("filterSubject").value = "";
  document.getElementById("filterPeriod").value  = "";
  filteredRecords = [...allRecords];
  document.getElementById("filteredCount").textContent = filteredRecords.length + " records";
  renderTable(filteredRecords);
}

// ── Render Table ──
function renderTable(records) {
  const tbody = document.getElementById("tableBody");

  if (!records || records.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="table-empty">
          <span>🔍</span>
          No attendance records found
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = records.map((r, i) => {
    const dt = new Date(r.timestamp);
    const dateStr = dt.toLocaleDateString("en-IN", {
      day: "2-digit", month: "short", year: "numeric"
    });
    const timeStr = dt.toLocaleTimeString("en-IN", {
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    });

    return `
      <tr>
        <td style="color:rgba(255,255,255,0.25);font-family:var(--mono);font-size:11px;">${i + 1}</td>
        <td><span class="year-badge">${escapeHtml(r.year)}</span></td>
        <td><span class="branch-badge">${escapeHtml(r.branch)}</span></td>
        <td>${escapeHtml(r.subject)}</td>
        <td><span class="period-badge">${escapeHtml(r.period)}</span></td>
        <td><span class="coord-text">${r.latitude}</span></td>
        <td><span class="coord-text">${r.longitude}</span></td>
        <td>
          <div class="time-text">${dateStr}</div>
          <div class="time-text" style="color:rgba(255,255,255,0.3);">${timeStr}</div>
        </td>
      </tr>
    `;
  }).join("");
}

// ── Export CSV ──
function exportCSV() {
  if (filteredRecords.length === 0) {
    alert("No records to export.");
    return;
  }

  const headers = ["#", "Year", "Branch", "Subject", "Period", "Latitude", "Longitude", "Date", "Time"];
  const rows = filteredRecords.map((r, i) => {
    const dt = new Date(r.timestamp);
    return [
      i + 1,
      r.year,
      r.branch,
      r.subject,
      r.period,
      r.latitude,
      r.longitude,
      dt.toLocaleDateString("en-IN"),
      dt.toLocaleTimeString("en-IN")
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(",");
  });

  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  downloadFile(blob, `EduTrack_Attendance_${getDateTag()}.csv`);
}

// ── Export Excel ──
function exportExcel() {
  if (filteredRecords.length === 0) {
    alert("No records to export.");
    return;
  }

  const wsData = [
    ["#", "Year", "Branch", "Subject", "Period", "Latitude", "Longitude", "Date", "Time"],
    ...filteredRecords.map((r, i) => {
      const dt = new Date(r.timestamp);
      return [
        i + 1,
        r.year,
        r.branch,
        r.subject,
        r.period,
        r.latitude,
        r.longitude,
        dt.toLocaleDateString("en-IN"),
        dt.toLocaleTimeString("en-IN")
      ];
    })
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Column widths
  ws["!cols"] = [
    { wch: 5 }, { wch: 10 }, { wch: 12 }, { wch: 35 },
    { wch: 10 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 12 }
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Attendance");
  XLSX.writeFile(wb, `EduTrack_Attendance_${getDateTag()}.xlsx`);
}

// ── Helpers ──

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function getDateTag() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
