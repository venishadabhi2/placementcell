const state = {
  user: null,
  loginMode: "student",
  drives: [],
  myApplications: [],
  adminDriveId: null,
  adminSummary: { applied: [], notApplied: [], applications: [] },
};

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function showToast(msg, isError = false) {
  let toast = document.getElementById("appToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "appToast";
    toast.style.cssText = [
      "position:fixed",
      "right:20px",
      "bottom:20px",
      "z-index:9999",
      "padding:12px 16px",
      "border-radius:12px",
      "font-size:0.92rem",
      "font-weight:500",
      "box-shadow:0 12px 28px rgba(15,23,42,0.18)",
      "transition:opacity 0.25s ease,transform 0.25s ease",
      "max-width:340px",
    ].join(";");
    document.body.appendChild(toast);
  }

  toast.textContent = msg;
  toast.style.background = isError ? "#fee2e2" : "#eff6ff";
  toast.style.color = isError ? "#991b1b" : "#1e3a8a";
  toast.style.border = isError ? "1px solid #fca5a5" : "1px solid #bfdbfe";
  toast.style.opacity = "1";
  toast.style.transform = "translateY(0)";

  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(8px)";
  }, 3200);
}

// ---- Auth UI Helpers ----
function switchLoginMode(mode) {
  state.loginMode = mode;
  const isAdmin = mode === "admin";

  document.getElementById("tabStudentLogin")?.classList.toggle("active", !isAdmin);
  document.getElementById("tabAdminLogin")?.classList.toggle("active", isAdmin);

  const badge = document.getElementById("authRoleBadge");
  const title = document.getElementById("authTitle");
  const subtitle = document.getElementById("authSubtitle");
  const submitBtn = document.getElementById("loginSubmitBtn");
  const registerPrompt = document.getElementById("registerPrompt");

  if (badge) {
    badge.textContent = isAdmin ? "Admin / T&P Portal" : "Student Portal";
    badge.classList.toggle("admin-mode", isAdmin);
  }
  if (title) title.textContent = isAdmin ? "Admin Sign In" : "Welcome back";
  if (subtitle) {
    subtitle.textContent = isAdmin
      ? "Post placement drives, review applicants, and schedule interviews."
      : "Sign in to view drives, apply, and track interview updates.";
  }
  if (submitBtn) {
    submitBtn.textContent = isAdmin ? "Continue as Admin" : "Continue as Student";
    submitBtn.classList.toggle("btn-admin", isAdmin);
  }
  if (registerPrompt) {
    registerPrompt.classList.toggle("hidden", isAdmin);
  }
}

function openRegister() {
  document.getElementById("loginForm")?.classList.add("hidden");
  document.getElementById("registerForm")?.classList.remove("hidden");
  document.getElementById("loginModeTabs")?.classList.add("hidden");
  document.getElementById("authTitle").textContent = "Create Account";
  document.getElementById("authSubtitle").textContent = "Register to join campus placement drives.";
  toggleStudentFields();
}

function backToLogin(mode = "student") {
  document.getElementById("registerForm")?.classList.add("hidden");
  document.getElementById("loginForm")?.classList.remove("hidden");
  document.getElementById("loginModeTabs")?.classList.remove("hidden");
  switchLoginMode(mode);
}

function toggleStudentFields() {
  const role = document.getElementById("regRole")?.value || "student";
  const extra = document.getElementById("studentExtra");
  const cgpaInput = document.getElementById("regCgpa");
  const isStudent = role === "student";

  extra?.classList.toggle("hidden", !isStudent);
  if (cgpaInput) cgpaInput.required = isStudent;
}

// ---- Navbar & View Switching ----
function renderNavbar() {
  const nav = document.getElementById("navUser");
  if (!nav) return;

  if (!state.user) {
    nav.innerHTML = "";
    return;
  }

  const meta =
    state.user.role === "student"
      ? ` · ${escapeHtml(state.user.branch || "CSE")} · CGPA ${state.user.cgpa ?? "-"}`
      : " · T&P Admin";

  nav.innerHTML = `
    <span class="user-chip">${escapeHtml(state.user.name)}${meta}</span>
    <button type="button" class="btn btn-sm" onclick="logout()">Logout</button>
  `;
}

function renderViews() {
  renderNavbar();

  const authView = document.getElementById("authView");
  const studentView = document.getElementById("studentView");
  const adminView = document.getElementById("adminView");

  if (!state.user) {
    authView?.classList.remove("hidden");
    studentView?.classList.add("hidden");
    adminView?.classList.add("hidden");
    backToLogin(state.loginMode);
    return;
  }

  authView?.classList.add("hidden");

  if (state.user.role === "admin") {
    studentView?.classList.add("hidden");
    adminView?.classList.remove("hidden");
    renderAdmin();
  } else {
    adminView?.classList.add("hidden");
    studentView?.classList.remove("hidden");
    renderStudent();
  }
}

// ---- Data Loading ----
async function refreshSession() {
  const data = await api("/api/me");
  state.user = data.user || null;

  if (!state.user) {
    state.drives = [];
    state.myApplications = [];
    state.adminSummary = { applied: [], notApplied: [], applications: [] };
    renderViews();
    return;
  }

  await loadDashboardData();
  renderViews();
}

async function loadDashboardData() {
  const drivesRes = await api("/api/drives");
  state.drives = drivesRes.drives || [];

  if (state.user.role === "student") {
    const appsRes = await api("/api/my-applications");
    state.myApplications = appsRes.applications || [];
  } else if (state.user.role === "admin") {
    const select = document.getElementById("adminDriveSelect");
    const chosenId =
      Number(select?.value) ||
      state.adminDriveId ||
      (state.drives[0] ? state.drives[0].id : null);

    state.adminDriveId = chosenId;
    if (chosenId) {
      const summaryRes = await api(`/api/admin/drives/${chosenId}/summary`);
      state.adminSummary = summaryRes;
    } else {
      state.adminSummary = { applied: [], notApplied: [], applications: [] };
    }
  }
}

// ---- Auth Actions ----
async function logout() {
  try {
    await api("/api/logout", { method: "POST" });
    state.user = null;
    state.adminDriveId = null;
    renderViews();
    showToast("Logged out.");
  } catch (err) {
    showToast(err.message, true);
  }
}

// ---- Student Rendering & Actions ----
function renderStudent() {
  renderStudentUpdates();
  renderStudentDrives();
}

function renderStudentUpdates() {
  const container = document.getElementById("studentUpdates");
  if (!container) return;

  if (!state.myApplications.length) {
    container.innerHTML = `<p class="muted">You haven't applied to any drives yet.</p>`;
    return;
  }

  const driveMap = new Map(state.drives.map((d) => [d.id, d]));

  container.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Company</th>
            <th>Role</th>
            <th>Status</th>
            <th>Test / Interview Schedule</th>
          </tr>
        </thead>
        <tbody>
          ${state.myApplications
            .map((app) => {
              const drive = driveMap.get(app.driveId) || {};
              return `
                <tr>
                  <td>${escapeHtml(drive.company || `Drive #${app.driveId}`)}</td>
                  <td>${escapeHtml(drive.role || "-")}</td>
                  <td><span class="badge status-${escapeHtml(app.status.toLowerCase())}">${escapeHtml(app.status)}</span></td>
                  <td>${escapeHtml(app.schedule || "Not scheduled yet")}</td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderStudentDrives() {
  const container = document.getElementById("studentDrives");
  if (!container) return;

  if (!state.drives.length) {
    container.innerHTML = `<div class="card"><p class="muted">No active drives right now.</p></div>`;
    return;
  }

  const appliedMap = new Map(state.myApplications.map((a) => [a.driveId, a]));
  const studentCgpa = Number(state.user?.cgpa ?? 0);

  container.innerHTML = state.drives
    .map((drive) => {
      const existing = appliedMap.get(drive.id);
      const eligible = studentCgpa >= Number(drive.minCgpa ?? 0);

      let actionHtml = "";
      if (existing) {
        actionHtml = `<button type="button" class="btn btn-sm" disabled>Applied (${escapeHtml(existing.status)})</button>`;
      } else if (!eligible) {
        actionHtml = `<button type="button" class="btn btn-sm" disabled>Min CGPA ${drive.minCgpa}</button>`;
      } else {
        actionHtml = `<button type="button" class="btn btn-sm" onclick="applyToDrive(${drive.id})">Apply Now</button>`;
      }

      return `
        <div class="card drive-card">
          <h3>${escapeHtml(drive.company)}</h3>
          <p class="muted">${escapeHtml(drive.role)}</p>
          <p><strong>CTC:</strong> ${escapeHtml(drive.ctc)}</p>
          <p><strong>Min CGPA:</strong> ${drive.minCgpa}</p>
          <div style="margin-top:0.8rem;">${actionHtml}</div>
        </div>
      `;
    })
    .join("");
}

async function applyToDrive(driveId) {
  try {
    await api(`/api/drives/${driveId}/apply`, { method: "POST" });
    await loadDashboardData();
    renderStudent();
    showToast("Application submitted!");
  } catch (err) {
    showToast(err.message, true);
  }
}

// ---- Admin Rendering & Actions ----
async function renderAdmin() {
  const select = document.getElementById("adminDriveSelect");
  if (select) {
    const prevValue = Number(select.value) || state.adminDriveId;
    select.innerHTML = state.drives.length
      ? state.drives
          .map(
            (d) =>
              `<option value="${d.id}">${escapeHtml(d.company)} — ${escapeHtml(d.role)}</option>`
          )
          .join("")
      : `<option value="">No drives available</option>`;

    if (prevValue && state.drives.some((d) => d.id === prevValue)) {
      select.value = String(prevValue);
    }

    const selectedId = Number(select.value) || null;
    if (selectedId !== state.adminDriveId) {
      state.adminDriveId = selectedId;
      if (selectedId) {
        state.adminSummary = await api(`/api/admin/drives/${selectedId}/summary`);
      } else {
        state.adminSummary = { applied: [], notApplied: [], applications: [] };
      }
    }
  }

  renderAdminSummary();
  renderAdminApplications();
}

function renderAdminSummary() {
  const box = document.getElementById("adminSummary");
  if (!box) return;

  const { applied = [], notApplied = [] } = state.adminSummary || {};

  const renderList = (items, emptyText) =>
    items.length
      ? `<ul>${items
          .map(
            (s) =>
              `<li>${escapeHtml(s.name)} (${escapeHtml(s.branch || "-")}, CGPA ${s.cgpa ?? "-"})</li>`
          )
          .join("")}</ul>`
      : `<p class="muted">${emptyText}</p>`;

  box.innerHTML = `
    <div class="subcard">
      <h3>Applied (${applied.length})</h3>
      ${renderList(applied, "No students applied yet.")}
    </div>
    <div class="subcard">
      <h3>Not Applied (${notApplied.length})</h3>
      ${renderList(notApplied, "All registered students have applied.")}
    </div>
  `;
}

function renderAdminApplications() {
  const wrap = document.getElementById("adminApplications");
  if (!wrap) return;

  const apps = state.adminSummary?.applications || [];
  if (!apps.length) {
    wrap.innerHTML = `<p class="muted">No applications for this drive yet.</p>`;
    return;
  }

  wrap.innerHTML = `
    <table class="table">
      <thead>
        <tr>
          <th>Student</th>
          <th>Branch / CGPA</th>
          <th>Status</th>
          <th>Test / Interview Schedule</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${apps
          .map((app) => {
            const student = app.student || {};
            return `
              <tr>
                <td>${escapeHtml(student.name || "")}<br><span class="muted">${escapeHtml(student.email || "")}</span></td>
                <td>${escapeHtml(student.branch || "-")} · ${student.cgpa ?? "-"}</td>
                <td>
                  <select id="status-${app.id}">
                    <option value="Applied" ${app.status === "Applied" ? "selected" : ""}>Applied</option>
                    <option value="Selected" ${app.status === "Selected" ? "selected" : ""}>Selected</option>
                    <option value="Rejected" ${app.status === "Rejected" ? "selected" : ""}>Rejected</option>
                  </select>
                </td>
                <td>
                  <input type="text" id="schedule-${app.id}" value="${escapeHtml(app.schedule || "")}" placeholder="e.g. OA 28 Dec, 10 AM" />
                </td>
                <td>
                  <button type="button" class="btn btn-sm" onclick="saveApplication(${app.id})">Save</button>
                </td>
              </tr>
            `;
          })
          .join("")}
      </tbody>
    </table>
  `;
}

async function saveApplication(appId) {
  const status = document.getElementById(`status-${appId}`)?.value;
  const schedule = document.getElementById(`schedule-${appId}`)?.value ?? "";

  try {
    await api(`/api/applications/${appId}`, {
      method: "PATCH",
      body: JSON.stringify({ status, schedule }),
    });
    await loadDashboardData();
    renderAdminSummary();
    renderAdminApplications();
    showToast("Application updated.");
  } catch (err) {
    showToast(err.message, true);
  }
}

// ---- Form Listeners ----
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    try {
      await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ email, password, role: state.loginMode }),
      });
      document.getElementById("loginPassword").value = "";
      await refreshSession();
      showToast("Signed in successfully.");
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("registerForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById("regName").value.trim(),
      email: document.getElementById("regEmail").value.trim(),
      password: document.getElementById("regPassword").value,
      role: document.getElementById("regRole").value,
      branch: document.getElementById("regBranch").value.trim(),
      cgpa: Number(document.getElementById("regCgpa").value),
    };

    try {
      await api("/api/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      e.target.reset();
      await refreshSession();
      showToast("Account created!");
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("driveForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      company: document.getElementById("driveCompany").value.trim(),
      role: document.getElementById("driveRole").value.trim(),
      ctc: document.getElementById("driveCtc").value.trim(),
      minCgpa: Number(document.getElementById("driveCgpa").value),
    };

    try {
      const created = await api("/api/drives", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      e.target.reset();
      document.getElementById("driveCgpa").value = "7.0";
      state.adminDriveId = created.drive?.id || null;
      await loadDashboardData();
      renderAdmin();
      showToast("Drive posted!");
    } catch (err) {
      showToast(err.message, true);
    }
  });

  // Button / Tab active click effect
  document.addEventListener("pointerdown", (e) => {
    const btn = e.target.closest(".btn, .tab");
    if (!btn) return;
    btn.classList.remove("is-clicking");
    void btn.offsetWidth;
    btn.classList.add("is-clicking");
    setTimeout(() => btn.classList.remove("is-clicking"), 280);
  });

  refreshSession().catch((err) => {
    showToast(err.message, true);
    renderViews();
  });
});