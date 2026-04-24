// ===== State =====
const STATE_KEY = 'kensetsu_app_v1';
let state = {
  projects: [],
  workers: [],
  dailyReports: [],
  safetyLogs: [],
};

function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) state = { ...state, ...JSON.parse(raw) };
  } catch (e) { /* ignore */ }
}
function saveState() {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

// ===== Utilities =====
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function today() { return new Date().toISOString().slice(0, 10); }
function fmt(dt) { return dt ? dt.replace(/-/g, '/') : '-'; }
function diffDays(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}
function escHtml(s) {
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2500);
}

// ===== Navigation =====
function navigate(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('#sidebar nav a').forEach(a => a.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelector(`[data-section="${id}"]`).classList.add('active');
  renderSection(id);
  // close mobile sidebar
  document.getElementById('sidebar').classList.remove('open');
}

function renderSection(id) {
  if      (id === 'dashboard')    renderDashboard();
  else if (id === 'projects')     renderProjects();
  else if (id === 'workers')      renderWorkers();
  else if (id === 'daily-report') renderDailyReports();
  else if (id === 'safety')       renderSafety();
}

// ===== Dashboard =====
function renderDashboard() {
  const active = state.projects.filter(p => p.status === 'active').length;
  const done   = state.projects.filter(p => p.status === 'done').length;
  const today_str = today();
  const todayReports = state.dailyReports.filter(r => r.date === today_str).length;
  const safetyOk = state.safetyLogs.filter(l => l.date === today_str && l.result === 'ok').length;

  document.getElementById('kpi-active').textContent   = active;
  document.getElementById('kpi-done').textContent     = done;
  document.getElementById('kpi-reports').textContent  = todayReports;
  document.getElementById('kpi-safety').textContent   = safetyOk;

  // Recent projects
  const tbody = document.getElementById('dash-projects');
  const recent = [...state.projects].sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  tbody.innerHTML = recent.length ? recent.map(p => `
    <tr>
      <td>${escHtml(p.name)}</td>
      <td>${escHtml(p.client)}</td>
      <td>${fmt(p.endDate)}</td>
      <td>${statusBadge(p.status)}</td>
      <td>
        <div class="progress-wrap" style="width:100px">
          <div class="progress-bar" style="width:${p.progress||0}%"></div>
        </div>
        <small>${p.progress||0}%</small>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="5" style="text-align:center;color:#999;padding:20px">データなし</td></tr>';
}

// ===== Projects =====
function statusBadge(s) {
  const map = { active:'進行中', done:'完了', pending:'未着手', paused:'中断' };
  const cls = { active:'badge-blue', done:'badge-green', pending:'badge-gray', paused:'badge-orange' };
  return `<span class="badge ${cls[s]||'badge-gray'}">${map[s]||s}</span>`;
}

function renderProjects() {
  const tbody = document.getElementById('projects-tbody');
  tbody.innerHTML = state.projects.length ? state.projects.map(p => `
    <tr>
      <td>${escHtml(p.name)}</td>
      <td>${escHtml(p.client)}</td>
      <td>${escHtml(p.location)}</td>
      <td>${fmt(p.startDate)} 〜 ${fmt(p.endDate)}</td>
      <td>${statusBadge(p.status)}</td>
      <td>
        <div class="progress-wrap" style="min-width:80px">
          <div class="progress-bar" style="width:${p.progress||0}%"></div>
        </div>
        <small>${p.progress||0}%</small>
      </td>
      <td style="white-space:nowrap">
        <button class="btn btn-outline btn-sm" onclick="openEditProject('${p.id}')">編集</button>
        <button class="btn btn-danger btn-sm" onclick="deleteProject('${p.id}')">削除</button>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="7" style="text-align:center;color:#999;padding:20px">プロジェクトがありません</td></tr>';
}

function openAddProject() {
  clearModal('project-modal');
  document.getElementById('project-modal-title').textContent = '新規プロジェクト登録';
  document.getElementById('project-form').dataset.id = '';
  openModal('project-modal');
}

function openEditProject(id) {
  const p = state.projects.find(x => x.id === id);
  if (!p) return;
  document.getElementById('project-modal-title').textContent = 'プロジェクト編集';
  document.getElementById('project-form').dataset.id = id;
  setVal('p-name', p.name);
  setVal('p-client', p.client);
  setVal('p-location', p.location);
  setVal('p-start', p.startDate);
  setVal('p-end', p.endDate);
  setVal('p-status', p.status);
  setVal('p-progress', p.progress || 0);
  setVal('p-budget', p.budget || '');
  setVal('p-note', p.note || '');
  openModal('project-modal');
}

function saveProject() {
  const form = document.getElementById('project-form');
  const id = form.dataset.id;
  const obj = {
    id: id || genId(),
    name: getVal('p-name'),
    client: getVal('p-client'),
    location: getVal('p-location'),
    startDate: getVal('p-start'),
    endDate: getVal('p-end'),
    status: getVal('p-status'),
    progress: parseInt(getVal('p-progress')) || 0,
    budget: getVal('p-budget'),
    note: getVal('p-note'),
    createdAt: id ? (state.projects.find(x=>x.id===id)?.createdAt||today()) : today(),
  };
  if (!obj.name) { alert('プロジェクト名を入力してください'); return; }
  if (id) {
    const idx = state.projects.findIndex(x => x.id === id);
    state.projects[idx] = obj;
    toast('プロジェクトを更新しました');
  } else {
    state.projects.push(obj);
    toast('プロジェクトを登録しました');
  }
  saveState(); closeModal('project-modal'); renderProjects();
}

function deleteProject(id) {
  if (!confirm('このプロジェクトを削除しますか？')) return;
  state.projects = state.projects.filter(p => p.id !== id);
  saveState(); toast('削除しました'); renderProjects();
}

// ===== Workers =====
function renderWorkers() {
  const tbody = document.getElementById('workers-tbody');
  tbody.innerHTML = state.workers.length ? state.workers.map(w => `
    <tr>
      <td>${escHtml(w.name)}</td>
      <td>${escHtml(w.role)}</td>
      <td>${escHtml(w.skill)}</td>
      <td>${escHtml(w.phone)}</td>
      <td>${workerStatusBadge(w.status)}</td>
      <td style="white-space:nowrap">
        <button class="btn btn-outline btn-sm" onclick="openEditWorker('${w.id}')">編集</button>
        <button class="btn btn-danger btn-sm" onclick="deleteWorker('${w.id}')">削除</button>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="6" style="text-align:center;color:#999;padding:20px">作業員が登録されていません</td></tr>';
}

function workerStatusBadge(s) {
  const map = { active:'稼働中', off:'休暇中', retired:'退職' };
  const cls = { active:'badge-green', off:'badge-orange', retired:'badge-gray' };
  return `<span class="badge ${cls[s]||'badge-gray'}">${map[s]||s}</span>`;
}

function openAddWorker() {
  clearModal('worker-modal');
  document.getElementById('worker-modal-title').textContent = '新規作業員登録';
  document.getElementById('worker-form').dataset.id = '';
  openModal('worker-modal');
}

function openEditWorker(id) {
  const w = state.workers.find(x => x.id === id);
  if (!w) return;
  document.getElementById('worker-modal-title').textContent = '作業員編集';
  document.getElementById('worker-form').dataset.id = id;
  setVal('w-name', w.name); setVal('w-role', w.role);
  setVal('w-skill', w.skill); setVal('w-phone', w.phone);
  setVal('w-status', w.status); setVal('w-note', w.note||'');
  openModal('worker-modal');
}

function saveWorker() {
  const form = document.getElementById('worker-form');
  const id = form.dataset.id;
  const obj = {
    id: id || genId(),
    name: getVal('w-name'), role: getVal('w-role'),
    skill: getVal('w-skill'), phone: getVal('w-phone'),
    status: getVal('w-status'), note: getVal('w-note'),
    createdAt: id ? (state.workers.find(x=>x.id===id)?.createdAt||today()) : today(),
  };
  if (!obj.name) { alert('氏名を入力してください'); return; }
  if (id) {
    state.workers[state.workers.findIndex(x=>x.id===id)] = obj;
    toast('作業員情報を更新しました');
  } else {
    state.workers.push(obj);
    toast('作業員を登録しました');
  }
  saveState(); closeModal('worker-modal'); renderWorkers();
}

function deleteWorker(id) {
  if (!confirm('この作業員を削除しますか？')) return;
  state.workers = state.workers.filter(w => w.id !== id);
  saveState(); toast('削除しました'); renderWorkers();
}

// ===== Daily Reports =====
function renderDailyReports() {
  const tbody = document.getElementById('report-tbody');
  const sorted = [...state.dailyReports].sort((a,b)=>b.date.localeCompare(a.date));
  tbody.innerHTML = sorted.length ? sorted.map(r => `
    <tr>
      <td>${fmt(r.date)}</td>
      <td>${escHtml(r.projectName)}</td>
      <td>${escHtml(r.author)}</td>
      <td>${escHtml(r.weather)}</td>
      <td>${escHtml(r.workers)}名</td>
      <td>
        <button class="btn btn-outline btn-sm" onclick="viewReport('${r.id}')">詳細</button>
        <button class="btn btn-danger btn-sm" onclick="deleteReport('${r.id}')">削除</button>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="6" style="text-align:center;color:#999;padding:20px">日報がありません</td></tr>';

  // Populate project select
  const sel = document.getElementById('r-project');
  sel.innerHTML = '<option value="">プロジェクト選択</option>' +
    state.projects.map(p => `<option value="${escHtml(p.name)}">${escHtml(p.name)}</option>`).join('');
}

function openAddReport() {
  clearModal('report-modal');
  document.getElementById('report-modal-title').textContent = '日報作成';
  document.getElementById('report-form').dataset.id = '';
  setVal('r-date', today());
  renderDailyReports(); // refresh project list
  openModal('report-modal');
}

function saveReport() {
  const form = document.getElementById('report-form');
  const id = form.dataset.id;
  const obj = {
    id: id || genId(),
    date: getVal('r-date'),
    projectName: getVal('r-project'),
    author: getVal('r-author'),
    weather: getVal('r-weather'),
    workers: getVal('r-workers'),
    work: getVal('r-work'),
    issues: getVal('r-issues'),
    tomorrow: getVal('r-tomorrow'),
    createdAt: today(),
  };
  if (!obj.date || !obj.projectName) { alert('日付とプロジェクトは必須です'); return; }
  if (id) {
    state.dailyReports[state.dailyReports.findIndex(x=>x.id===id)] = obj;
    toast('日報を更新しました');
  } else {
    state.dailyReports.push(obj);
    toast('日報を保存しました');
  }
  saveState(); closeModal('report-modal'); renderDailyReports();
}

function viewReport(id) {
  const r = state.dailyReports.find(x=>x.id===id);
  if (!r) return;
  document.getElementById('view-content').innerHTML = `
    <table style="width:100%;border-collapse:collapse;font-size:.9rem">
      ${row('日付', fmt(r.date))} ${row('プロジェクト', r.projectName)}
      ${row('作成者', r.author)} ${row('天気', r.weather)}
      ${row('作業員数', r.workers + '名')}
      ${row('本日の作業内容', r.work, true)}
      ${row('問題・課題', r.issues, true)}
      ${row('明日の予定', r.tomorrow, true)}
    </table>
  `;
  openModal('view-modal');
}

function row(label, val, multi) {
  return `<tr>
    <th style="width:30%;padding:8px;background:#f4f6f9;border:1px solid #dce1ea;text-align:left;vertical-align:top">${escHtml(label)}</th>
    <td style="padding:8px;border:1px solid #dce1ea;vertical-align:top;${multi?'white-space:pre-wrap':''}">${escHtml(val||'-')}</td>
  </tr>`;
}

function deleteReport(id) {
  if (!confirm('この日報を削除しますか？')) return;
  state.dailyReports = state.dailyReports.filter(r => r.id !== id);
  saveState(); toast('削除しました'); renderDailyReports();
}

// ===== Safety =====
const SAFETY_ITEMS = [
  '作業開始前の健康状態確認', '保護具（ヘルメット・安全帯・安全靴）の着用確認',
  '作業区域の安全確認・立入禁止区域の設置', '足場・仮設設備の点検',
  '工具・機械の点検と異常なし確認', '作業手順の周知徹底',
  '緊急時の連絡体制の確認', '危険箇所へのラベル・標識の設置確認',
  '火気使用箇所の消火器設置確認', '整理整頓・清掃の実施',
];

function renderSafety() {
  const tbody = document.getElementById('safety-tbody');
  const sorted = [...state.safetyLogs].sort((a,b)=>b.date.localeCompare(a.date));
  tbody.innerHTML = sorted.length ? sorted.map(l => `
    <tr>
      <td>${fmt(l.date)}</td>
      <td>${escHtml(l.projectName)}</td>
      <td>${escHtml(l.inspector)}</td>
      <td><span class="badge ${l.result==='ok'?'badge-green':'badge-red'}">${l.result==='ok'?'異常なし':'要対応'}</span></td>
      <td>${l.issues ? escHtml(l.issues) : '-'}</td>
      <td><button class="btn btn-danger btn-sm" onclick="deleteSafety('${l.id}')">削除</button></td>
    </tr>
  `).join('') : '<tr><td colspan="6" style="text-align:center;color:#999;padding:20px">点検記録がありません</td></tr>';

  // Populate project select
  const sel = document.getElementById('s-project');
  sel.innerHTML = '<option value="">プロジェクト選択</option>' +
    state.projects.map(p=>`<option value="${escHtml(p.name)}">${escHtml(p.name)}</option>`).join('');
}

function openSafetyCheck() {
  clearModal('safety-modal');
  document.getElementById('safety-modal-title').textContent = '安全点検チェックリスト';
  document.getElementById('safety-form').dataset.id = '';
  setVal('s-date', today());

  // Build checklist
  const cl = document.getElementById('safety-checklist');
  cl.innerHTML = SAFETY_ITEMS.map((item, i) => `
    <div class="checklist-item" id="cli-${i}">
      <input type="checkbox" id="sc-${i}" onchange="toggleCli(${i})">
      <label for="sc-${i}">${escHtml(item)}</label>
    </div>
  `).join('');

  renderSafety(); // refresh project list
  openModal('safety-modal');
}

function toggleCli(i) {
  const el = document.getElementById(`cli-${i}`);
  const cb = document.getElementById(`sc-${i}`);
  el.classList.toggle('done', cb.checked);
}

function saveSafety() {
  const form = document.getElementById('safety-form');
  const checks = SAFETY_ITEMS.map((_, i) => document.getElementById(`sc-${i}`)?.checked || false);
  const allOk = checks.every(Boolean);
  const obj = {
    id: genId(),
    date: getVal('s-date'),
    projectName: getVal('s-project'),
    inspector: getVal('s-inspector'),
    result: allOk ? 'ok' : 'ng',
    checkedCount: checks.filter(Boolean).length,
    totalCount: SAFETY_ITEMS.length,
    issues: getVal('s-issues'),
    createdAt: today(),
  };
  if (!obj.date || !obj.projectName || !obj.inspector) {
    alert('日付・プロジェクト・点検者は必須です'); return;
  }
  state.safetyLogs.push(obj);
  saveState(); closeModal('safety-modal'); toast('点検記録を保存しました'); renderSafety();
}

function deleteSafety(id) {
  if (!confirm('この記録を削除しますか？')) return;
  state.safetyLogs = state.safetyLogs.filter(l => l.id !== id);
  saveState(); toast('削除しました'); renderSafety();
}

// ===== Modal helpers =====
function openModal(id)  { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
function clearModal(id) {
  document.getElementById(id).querySelectorAll('input,select,textarea').forEach(el => {
    if (el.type === 'checkbox') el.checked = false;
    else el.value = '';
  });
}
function getVal(id) { return (document.getElementById(id)?.value || '').trim(); }
function setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v; }

// Close modal on overlay click
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open');
  }
});

// ===== Mobile sidebar =====
document.getElementById('menu-toggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});

// ===== Init =====
function init() {
  loadState();
  // Update today date in header
  const d = new Date();
  document.getElementById('header-today').textContent =
    `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日（${['日','月','火','水','木','金','土'][d.getDay()]}）`;
  navigate('dashboard');
}

// Sidebar nav
document.querySelectorAll('#sidebar nav a').forEach(a => {
  a.addEventListener('click', e => {
    e.preventDefault();
    navigate(a.dataset.section);
  });
});

init();
