// ============================================
//  EduTrack - Smart Attendance System
//  Main Script: Supabase + GPS + Attendance Logic
// ============================================

// ── Supabase Config ──
const SUPABASE_URL = "https://lzkvtkbolmbygklxpyrg.supabase.co";
const SUPABASE_KEY = "sb_publishable_jDKE-J4_hUHmq8zGWCHXRw_J56RO96T";

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_KEY);

// ── College GPS Coordinates ──
// 18°43'29"N  →  18 + 43/60 + 29/3600
// 78°8'50"E   →  78 + 8/60  + 50/3600
const COLLEGE_LAT = 17.067466  // ≈ 18.7247°
const COLLEGE_LNG = 80.213121  // ≈ 78.1472°
const MAX_DISTANCE_METERS = 200; 

// ── Admin Config ──
const ADMIN_PASSWORD = "26k@vjya";

// ── Subjects per Branch ──


// ── Selected period state ──
let selectedPeriod = "";

// ── DOM Ready ──
document.addEventListener("DOMContentLoaded", () => {
  setupBranchListener();
  setupPeriodButtons();
});

// ── Setup Branch → Subject Listener ──
function setupBranchListener() {
  const branchSelect = document.getElementById("branchSelect");
  if (!branchSelect) return;

  branchSelect.addEventListener("change", () => {
    populateSubjects(branchSelect.value);
  });
}

// ── Populate Subject Dropdown ──
function populateSubjects(branch) {
  const subjectSelect = document.getElementById("subjectSelect");
  subjectSelect.innerHTML = '<option value="">Select Subject</option>';

  if (branch && SUBJECTS[branch]) {
    SUBJECTS[branch].forEach(sub => {
      const opt = document.createElement("option");
      opt.value = sub;
      opt.textContent = sub;
      subjectSelect.appendChild(opt);
    });
  }
}

// ── Period Button Selection ──
function setupPeriodButtons() {
  const btns = document.querySelectorAll(".period-btn");
  btns.forEach(btn => {
    btn.addEventListener("click", () => {
      btns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      selectedPeriod = btn.getAttribute("data-period");
      document.getElementById("periodInput").value = selectedPeriod;
    });
  });
}

// ── Mark Attendance Handler ──
async function handleMarkAttendance() {
  const year    = document.getElementById("yearSelect").value;
  const branch  = document.getElementById("branchSelect").value;
  const subject = document.getElementById("subjectInput").value;
  const period  = selectedPeriod;

  // Validate fields
  if (!year || !branch || !subject || !period) {
    showStatus("error", "⚠️ Incomplete Form",
      "Please select Year, Branch, Subject, and a Period before proceeding.");
    return;
  }

  // Show loading
  showLoading("Detecting your location...", "Please allow GPS access when prompted");

  try {
    // Step 1: Get GPS location
    const coords = await getLocation();
    updateLoading("Verifying campus location...");

    // Step 2: Calculate distance from college
    const dist = haversineDistance(coords.lat, coords.lng, COLLEGE_LAT, COLLEGE_LNG);
    console.log(`Distance from college: ${dist.toFixed(1)}m`);

    if (dist > MAX_DISTANCE_METERS) {
      hideLoading();
      showStatus("error", "🚫 Outside Campus",
        `You are <strong>${dist.toFixed(0)} meters</strong> away from college.<br/>
         Attendance can only be marked within 200m of campus.`);
      return;
    }

    updateLoading("Checking attendance records...");

    // Step 3: Check duplicate attendance
    const isDuplicate = await checkDuplicate(year, branch, subject, period);
    if (isDuplicate) {
      hideLoading();
      showStatus("warn", "📋 Already Recorded",
        `Attendance for <strong>${subject}</strong> — ${period}<br/>
         has already been marked for ${year} ${branch}.`);
      return;
    }

    // Step 4: 50-Minute Rule
    const canMark = await check50MinRule(year, branch);
    if (!canMark.allowed) {
      hideLoading();
      showStatus("warn", "⏳ Too Soon",
        `You must wait <strong>${canMark.minutesLeft} more minutes</strong> before marking the next attendance.<br/>
         Last attendance was recorded at ${canMark.lastTime}.`);
      return;
    }

    updateLoading("Saving attendance...");

    // Step 5: Insert into Supabase
    const { error } = await db.from("attendance").insert([{
      year:      year,
      branch:    branch,
      subject:   subject,
      period:    period,
      latitude:  coords.lat.toFixed(6),
      longitude: coords.lng.toFixed(6),
      timestamp: new Date().toISOString()
    }]);

    hideLoading();

    if (error) {
      console.error("Supabase error:", error);
      showStatus("error", "❌ Database Error",
        "Could not save attendance. Please try again.<br/><small>" + error.message + "</small>");
      return;
    }

    // Success!
    showStatus("success", "✅ Attendance Marked!",
      `<strong>${subject}</strong> — ${period}<br/>
       ${year} • ${branch}<br/>
       <span style="font-family:var(--mono);font-size:11px;color:#94a3b8;">
       📍 ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)} • ${dist.toFixed(0)}m from campus
       </span>`);

  } catch (err) {
    hideLoading();
    console.error(err);
    if (err.code === 1) {
      showStatus("error", "📍 Location Denied",
        "Please allow location access in your browser settings and try again.");
    } else if (err.code === 2) {
      showStatus("error", "📡 GPS Unavailable",
        "Unable to determine your location. Please check your GPS and try again.");
    } else {
      showStatus("error", "❌ Error", err.message || "An unexpected error occurred.");
    }
  }
}

// ── Geolocation Wrapper ──
function getLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported by this browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      err => reject(err),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

// ── Haversine Distance (meters) ──
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Earth radius in meters
  const toRad = x => x * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Check Duplicate Attendance ──
async function checkDuplicate(year, branch, subject, period) {
  const today = new Date();
  const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
  const endOfDay   = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString();

  const { data, error } = await db
    .from("attendance")
    .select("id")
    .eq("year", year)
    .eq("branch", branch)
    .eq("subject", subject)
    .eq("period", period)
    .gte("timestamp", startOfDay)
    .lt("timestamp", endOfDay)
    .limit(1);

  if (error) { console.error(error); return false; }
  return data && data.length > 0;
}

// ── 50-Minute Rule Check ──
async function check50MinRule(year, branch) {
  const { data, error } = await db
    .from("attendance")
    .select("timestamp")
    .eq("year", year)
    .eq("branch", branch)
    .order("timestamp", { ascending: false })
    .limit(1);

  if (error || !data || data.length === 0) {
    return { allowed: true };
  }

  const last = new Date(data[0].timestamp);
  const now  = new Date();
  const diffMs = now - last;
  const diffMin = diffMs / 60000;

  if (diffMin < 50) {
    const minutesLeft = Math.ceil(50 - diffMin);
    const lastTime = last.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return { allowed: false, minutesLeft, lastTime };
  }

  return { allowed: true };
}

// ── UI Helpers ──

function showLoading(text, sub) {
  document.getElementById("loaderText").textContent = text || "Processing...";
  const subEl = document.querySelector(".loader-sub");
  if (subEl) subEl.textContent = sub || "Please wait";
  document.getElementById("loadingOverlay").style.display = "flex";
  document.getElementById("markBtn").disabled = true;
}

function updateLoading(text) {
  document.getElementById("loaderText").textContent = text;
}

function hideLoading() {
  document.getElementById("loadingOverlay").style.display = "none";
  document.getElementById("markBtn").disabled = false;
}

function showStatus(type, title, msg) {
  const card = document.getElementById("statusCard");
  const content = document.getElementById("statusContent");
  const icons = { success: "✅", error: "❌", warn: "⚠️" };

  card.style.display = "block";
  content.innerHTML = `
    <div class="status-${type}">
      <div class="status-icon-big">${icons[type]}</div>
      <div class="status-title">${title}</div>
      <div class="status-msg">${msg}</div>
    </div>
  `;

  // Scroll to status
  card.scrollIntoView({ behavior: "smooth", block: "center" });

  // Auto-hide success after 6s
  if (type === "success") {
    setTimeout(() => {
      card.style.display = "none";
    }, 8000);
  }
}

// ── Admin Panel ──

function openAdminPanel() {
  document.getElementById("adminModal").style.display = "flex";
  setTimeout(() => document.getElementById("adminPassInput").focus(), 100);
}

function closeAdminModal() {
  document.getElementById("adminModal").style.display = "none";
  document.getElementById("adminPassInput").value = "";
  document.getElementById("adminError").style.display = "none";
}

function verifyAdmin() {
  const pass = document.getElementById("adminPassInput").value;
  if (pass === ADMIN_PASSWORD) {
    window.location.href = "admin.html";
  } else {
    const errEl = document.getElementById("adminError");
    errEl.style.display = "block";
    document.getElementById("adminPassInput").value = "";
    document.getElementById("adminPassInput").focus();
    // Shake animation
    errEl.style.animation = "none";
    errEl.offsetHeight;
    errEl.style.animation = "";
  }
}

function togglePass() {
  const inp = document.getElementById("adminPassInput");
  inp.type = inp.type === "password" ? "text" : "password";
}
