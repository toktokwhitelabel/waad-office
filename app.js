// app.js — واجهة المكتب الافتراضي لشركة الوعد
import * as DB from './data.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

let S = DB.load();
let currentView = '3d';
let office = null;
let boardFilter = { type: 'all', id: null };
let layoutEdit = false;

const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d)) return iso;
  return `${d.getDate()} ${AR_MONTHS[d.getMonth()]}`;
}
function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return `${fmtDate(d.toISOString().slice(0, 10))} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function daysBetween(a, b) {
  const d1 = new Date(a + 'T00:00:00');
  const d2 = new Date(b + 'T00:00:00');
  return Math.round((d1 - d2) / 86400000);
}
function dueInfo(task) {
  if (task.status === 'done' || !task.due) return null;
  const diff = daysBetween(task.due, todayISO());
  if (diff < 0) return { cls: 'due-late', label: `متأخر ${Math.abs(diff)} يوم` };
  if (diff === 0) return { cls: 'due-today', label: 'مستحق النهاردة' };
  if (diff === 1) return { cls: '', label: 'بكرة' };
  return { cls: '', label: `بعد ${diff} يوم` };
}
function memberById(id) {
  return S.members.find((m) => m.id === id);
}
function deptById(id) {
  return S.departments.find((d) => d.id === id);
}
function me() {
  return memberById(S.currentUserId) || S.members.find((m) => m.isOwner) || S.members[0];
}
function isOwner() {
  return Boolean(me() && me().isOwner);
}
function canSeeLeads() {
  const m = me();
  if (!m) return false;
  if (m.isOwner) return true;
  const dept = deptById(m.departmentId);
  return Boolean(dept && dept.name.includes('مبيعات'));
}
function visibleTasks() {
  const m = me();
  if (!m) return [];
  if (m.isOwner) return S.tasks;
  return S.tasks.filter((t) => t.ownerId === m.id || t.departmentId === m.departmentId);
}
function persist() {
  DB.save();
}
function toast(msg) {
  const wrap = $('#toastWrap');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  wrap.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}
function presenceColor(id) {
  return (DB.presenceOf(id) || {}).color || '#5b6b63';
}
function avatarChip(m, size = 34) {
  const initials = (m.name || '؟').trim().split(' ').slice(0, 2).map((w) => w[0]).join('');
  return `<span class="person-avatar" style="width:${size}px;height:${size}px;border-radius:${Math.round(size / 3.4)}px;background:${m.color};font-size:${Math.round(size / 2.6)}px">${esc(initials)}</span>`;
}
function kindBadge(m) {
  const cls = m.kind === 'employee' ? 'emp' : m.kind === 'ai' ? 'ai' : 'demo';
  let label = DB.KIND_LABEL[m.kind] || m.kind;
  if (m.kind === 'ai') label += m.connected ? ' · متصل' : ' · غير متصل';
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

// ---------------- drawer ----------------
function closeDrawer() {
  $('#drawer').hidden = true;
  $('#scrim').hidden = true;
  $('#drawer').innerHTML = '';
  if (office) office.setSelected(null);
}
function openDrawer(title, subtitle, bodyHTML, opts = {}) {
  const drawer = $('#drawer');
  drawer.innerHTML = `
    <div class="drawer-head">
      <div>
        <h2>${esc(title)}</h2>
        <p>${esc(subtitle || '')}</p>
      </div>
      <button type="button" class="icon-btn" id="drawerClose" aria-label="إغلاق">✕</button>
    </div>
    <div class="drawer-body">${bodyHTML}</div>`;
  drawer.hidden = false;
  $('#scrim').hidden = false;
  $('#drawerClose').addEventListener('click', closeDrawer);
  drawer.scrollTop = 0;
  if (opts.after) opts.after(drawer);
}

// ---------------- header / sidebar ----------------
function renderUserSelect() {
  const sel = $('#userSelect');
  const accounts = S.members.filter((m) => m.kind === 'employee' || m.isOwner);
  const demos = S.members.filter((m) => m.kind === 'demo');
  const opts = [];
  accounts.forEach((m) => opts.push(`<option value="${m.id}" ${m.id === S.currentUserId ? 'selected' : ''}>${esc(m.name)}${m.isOwner ? ' (المالك)' : ''}</option>`));
  if (demos.length) {
    opts.push('<optgroup label="معاينة كأفاتار تجريبي">');
    demos.forEach((m) => opts.push(`<option value="${m.id}" ${m.id === S.currentUserId ? 'selected' : ''}>${esc(m.name)} — ${esc(m.title)}</option>`));
    opts.push('</optgroup>');
  }
  sel.innerHTML = opts.join('');
}

function renderSidebar() {
  const sb = $('#sidebar');
  const m = me();
  const tasks = visibleTasks();
  const deptRows = S.departments.map((d) => {
    const people = S.members.filter((x) => x.departmentId === d.id).length;
    const open = tasks.filter((t) => t.departmentId === d.id && t.status !== 'done').length;
    return `<button type="button" class="nav-item" data-dept="${d.id}">
      <span class="dot" style="background:${d.color}"></span>
      <span>${esc(d.name)}</span>
      <span class="count">${people} شخص · ${open} مهمة</span>
    </button>`;
  }).join('');

  const peopleRows = S.members.map((p) => {
    const open = tasks.filter((t) => t.ownerId === p.id && t.status !== 'done').length;
    return `<button type="button" class="nav-item" data-member="${p.id}">
      <span class="dot" style="background:${presenceColor(p.presence)}"></span>
      <span>${esc(p.name)}</span>
      <span class="count">${p.kind === 'ai' ? 'مساعد' : open + ' مهمة'}</span>
    </button>`;
  }).join('');

  sb.innerHTML = `
    <div class="side-block">
      <h3>تنقّل سريع</h3>
      <div class="nav-list">
        <button type="button" class="nav-item" data-open="today"><span class="dot" style="background:#c9a227"></span><span>لوحة النهاردة</span><span class="count">${overdueCount() + todayCount()} تحتاج نظر</span></button>
        <button type="button" class="nav-item" data-open="tasks"><span class="dot" style="background:#4a86d8"></span><span>لوحة المهام</span><span class="count">${tasks.filter((t) => t.status !== 'done').length} مفتوحة</span></button>
        ${canSeeLeads() ? `<button type="button" class="nav-item" data-open="leads"><span class="dot" style="background:#d9834a"></span><span>العملاء المحتملون</span><span class="count">${S.leads.length}</span></button>` : ''}
        ${isOwner() ? `<button type="button" class="nav-item" data-open="settings"><span class="dot" style="background:#9db3a9"></span><span>الإعدادات</span><span class="count">المالك</span></button>` : ''}
      </div>
    </div>
    <div class="side-block">
      <h3>الأقسام</h3>
      <div class="nav-list">${deptRows || '<p class="empty">مفيش أقسام</p>'}</div>
    </div>
    <div class="side-block">
      <h3>الفريق (${S.members.length})</h3>
      <div class="nav-list">${peopleRows || '<p class="empty">مفيش أعضاء</p>'}</div>
    </div>
    <div class="side-block">
      <p class="note">${esc(m ? m.name : '')} داخل كـ ${esc(m ? m.title : '')} · ${isOwner() ? 'عندك كل الصلاحيات' : 'بتشوف شغلك وقسمك بس'}</p>
    </div>`;

  $$('[data-dept]', sb).forEach((b) => b.addEventListener('click', () => {
    openDepartment(b.dataset.dept);
    if (currentView === '3d' && office) office.focusDepartment(b.dataset.dept);
  }));
  $$('[data-member]', sb).forEach((b) => b.addEventListener('click', () => {
    openPerson(b.dataset.member);
    if (currentView === '3d' && office) office.focusMember(b.dataset.member);
  }));
  $$('[data-open]', sb).forEach((b) => b.addEventListener('click', () => {
    const what = b.dataset.open;
    if (what === 'today') openToday();
    if (what === 'tasks') openBoard({ type: 'all' });
    if (what === 'leads') openLeads();
    if (what === 'settings') openSettings();
  }));
}

function renderLegend() {
  $('#legend').innerHTML = DB.PRESENCE.map((p) => `<span><i style="background:${p.color}"></i>${esc(p.label)}</span>`).join('');
}

function renderDemoBanner() {
  const banner = $('#demoBanner');
  const hasDemo = S.members.some((m) => m.demo) || S.meta.demo;
  if (!hasDemo) {
    banner.hidden = true;
    return;
  }
  banner.hidden = false;
  $('#demoBannerText').textContent = 'بيانات تجريبية للعرض — الفريق والمهام والعملاء المحتملين دول مش أشخاص حقيقيين. تقدر تمسحهم وتضيف فريقك الحقيقي من الإعدادات.';
}

function renderStageMeta() {
  $('#stageTitle').textContent = currentView === '3d' ? 'المكتب' : 'لوحة 2D';
  $('#stageHint').textContent = currentView === '3d'
    ? 'اسحب للدوران · عجلة الماوس للتقريب · اضغط على أفاتار يفتح كارت الشخص'
    : 'اضغط على أي شخص أو قسم — نفس وظائف نسخة 3D';
}

function render2D() {
  const plan = $('#plan');
  const tasks = visibleTasks();
  const zones = S.departments.map((d) => {
    const people = S.members.filter((m) => m.departmentId === d.id);
    const open = tasks.filter((t) => t.departmentId === d.id && t.status !== 'done').length;
    const chips = people.map((p) => `
      <button type="button" class="person-chip" data-member="${p.id}">
        <span class="av" style="background:${p.color}">${esc((p.name || '؟')[0])}</span>
        <span>${esc(p.name.split(' ')[0])}</span>
        <span class="pres" style="background:${presenceColor(p.presence)}"></span>
      </button>`).join('') || '<span class="sub">مفيش أعضاء</span>';
    return `<div class="zone" data-zone="${d.id}">
      <div class="zone-head"><span class="dot" style="background:${d.color}"></span><span>${esc(d.name)}</span><span class="count">${open} مهمة مفتوحة</span></div>
      <div class="people-row">${chips}</div>
    </div>`;
  }).join('');

  plan.innerHTML = zones + `
    <div class="zone room" data-zone="meeting">
      <div class="zone-head"><span class="dot" style="background:#2f6f9e"></span><span>غرفة الاجتماعات</span><span class="count">للقرارات والمراجعة</span></div>
      <div class="people-row"><button type="button" class="person-chip" data-open="tasks"><span class="av" style="background:#2f6f9e">📋</span><span>افتح لوحة المهام</span></button></div>
    </div>`;

  $$('[data-member]', plan).forEach((b) => b.addEventListener('click', () => openPerson(b.dataset.member)));
  $$('[data-zone]', plan).forEach((b) => b.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-member]')) return;
    openDepartment(b.dataset.zone);
  }));
  $$('[data-open]', plan).forEach((b) => b.addEventListener('click', () => openBoard({ type: 'all' })));
}

function renderAll() {
  renderUserSelect();
  renderSidebar();
  renderLegend();
  renderDemoBanner();
  renderStageMeta();
  if (currentView === '2d') render2D();
  if (office) office.update(S);
}

function setView(view) {
  currentView = view;
  $$('#viewToggle button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $('#view3d').classList.toggle('hidden', view !== '3d');
  $('#view2d').classList.toggle('hidden', view !== '2d');
  renderStageMeta();
  if (view === '2d') render2D();
  if (view === '3d' && office) office.update(S);
}

// ---------------- كارت الشخص ----------------
function openPerson(id) {
  const m = memberById(id);
  if (!m) return;
  if (office) office.setSelected(id);
  const dept = deptById(m.departmentId);
  const open = S.tasks.filter((t) => t.ownerId === id && t.status !== 'done');
  const done = S.tasks.filter((t) => t.ownerId === id && t.status === 'done');
  const canEditPerson = isOwner();
  const canSetPresence = isOwner() || m.id === me().id;
  const handoffs = S.handoffs.filter((h) => h.fromId === id || h.toId === id).slice(-4).reverse();

  const presenceBtns = DB.PRESENCE.map((p) => `
    <button type="button" data-presence="${p.id}" class="${m.presence === p.id ? 'on' : ''}" ${canSetPresence ? '' : 'disabled'}>${esc(p.label)}</button>`).join('');

  const taskRows = open.length ? open.map((t) => {
    const st = DB.statusOf(t.status);
    const due = dueInfo(t);
    return `<div class="task">
      <h5>${esc(t.title)}</h5>
      <div class="meta">
        <span class="chip">${esc(t.project)}</span>
        <span class="chip" style="color:${st.color}">${esc(st.label)}</span>
        ${due ? `<span class="chip ${due.cls}">${esc(due.label)} · ${esc(fmtDate(t.due))}</span>` : ''}
      </div>
      <div class="task-actions"><button type="button" class="btn tiny" data-task="${t.id}">فتح المهمة</button></div>
    </div>`;
  }).join('') : '<p class="empty">مفيش مهام مفتوحة على الشخص ده</p>';

  const handoffRows = handoffs.length ? handoffs.map((h) => {
    const from = memberById(h.fromId);
    const to = memberById(h.toId);
    return `<div class="tl-item"><div>${esc(from ? from.name : '؟')} سلّم لـ ${esc(to ? to.name : '؟')}</div>
      <div>${esc(h.delivered)}</div><div class="when">${esc(fmtDateTime(h.at))}</div></div>`;
  }).join('') : '<p class="empty">مفيش تسليمات مسجلة</p>';

  openDrawer(m.name, `${m.title} · ${dept ? dept.name : 'بدون قسم'}`, `
    <div class="person-head">
      ${avatarChip(m, 56)}
      <div style="display:flex;flex-direction:column;gap:6px">
        <strong style="font-size:1rem">${esc(m.name)}</strong>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${kindBadge(m)}
          <span class="badge"><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${presenceColor(m.presence)}"></i> ${esc(DB.presenceOf(m.presence).label)}</span>
        </div>
      </div>
    </div>

    <div class="section">
      <h4>المسؤوليات</h4>
      <div class="kv">${(m.responsibilities || []).map((r) => `<div class="kv-row">• ${esc(r)}</div>`).join('') || '<p class="empty">مفيش مسؤوليات مسجلة</p>'}</div>
    </div>

    <div class="section">
      <h4>حالة التواجد (يدوية)</h4>
      <div class="pres-select">${presenceBtns}</div>
      <p class="note">الحالة دي بتحطها بنفسك — مفيش تتبع تلقائي.</p>
    </div>

    <div class="section">
      <h4>المهام الحالية (${open.length})</h4>
      <div class="task-list">${taskRows}</div>
      ${done.length ? `<p class="note">خلص ${done.length} مهمة قبل كده.</p>` : ''}
    </div>

    <div class="section">
      <h4>آخر تحديث</h4>
      <p class="note">${esc((m.lastUpdate && m.lastUpdate.text) || 'مفيش تحديث مسجل')}<br><span class="sub">${esc(fmtDateTime((m.lastUpdate || {}).at))}</span></p>
    </div>

    <div class="section">
      <h4>سجل التسليمات</h4>
      <div class="timeline">${handoffRows}</div>
    </div>

    <div class="form-actions">
      ${canEditPerson ? `<button type="button" class="btn gold" id="btnAssignTo">إسناد مهمة جديدة</button>
      <button type="button" class="btn" id="btnEditMember">تعديل بيانات العضو</button>` : '<p class="note">التعديل متاح للمالك بس.</p>'}
    </div>
  `, {
    after(root) {
      $$('[data-presence]', root).forEach((b) => b.addEventListener('click', () => {
        m.presence = b.dataset.presence;
        m.lastUpdate = { text: `غيّر حالة التواجد لـ ${DB.presenceOf(m.presence).label}`, at: new Date().toISOString() };
        persist();
        renderAll();
        openPerson(m.id);
      }));
      $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task)));
      const a = $('#btnAssignTo', root);
      if (a) a.addEventListener('click', () => openTaskEditor(null, { ownerId: m.id, departmentId: m.departmentId }));
      const e = $('#btnEditMember', root);
      if (e) e.addEventListener('click', () => openMemberForm(m.id));
    },
  });
}

// ---------------- لوحة القسم ----------------
function openDepartment(deptId) {
  if (deptId === 'meeting') {
    const review = visibleTasks().filter((t) => t.status === 'review');
    openDrawer('غرفة الاجتماعات', 'المهام اللي مستنية مراجعة أو قرار', `
      <div class="section">
        <h4>بانتظار المراجعة (${review.length})</h4>
        <div class="task-list">${review.length ? review.map((t) => {
          const o = memberById(t.ownerId);
          return `<div class="task"><h5>${esc(t.title)}</h5>
            <div class="meta"><span class="chip">${esc(t.project)}</span><span class="chip">${esc(o ? o.name : '؟')}</span><span class="chip ${dueInfo(t) ? dueInfo(t).cls : ''}">${esc(dueInfo(t) ? dueInfo(t).label : '')}</span></div>
            <div class="task-actions"><button type="button" class="btn tiny" data-task="${t.id}">فتح المهمة</button></div></div>`;
        }).join('') : '<p class="empty">مفيش حاجة مستنية مراجعة</p>'}</div>
      </div>
      <div class="form-actions"><button type="button" class="btn gold" id="openBoardFromRoom">افتح لوحة المهام</button></div>
    `, {
      after(root) {
        $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task)));
        $('#openBoardFromRoom', root).addEventListener('click', () => openBoard({ type: 'all' }));
      },
    });
    return;
  }

  const dept = deptById(deptId);
  if (!dept) return;
  const people = S.members.filter((m) => m.departmentId === deptId);
  const tasks = visibleTasks().filter((t) => t.departmentId === deptId);
  const byStatus = DB.STATUSES.map((st) => ({ st, list: tasks.filter((t) => t.status === st.id) }));

  openDrawer(dept.name, `قسم · ${people.length} شخص · ${tasks.filter((t) => t.status !== 'done').length} مهمة مفتوحة`, `
    <div class="section">
      <h4>الفريق</h4>
      <div class="people-row">${people.map((p) => `<button type="button" class="person-chip" data-member="${p.id}"><span class="av" style="background:${p.color}">${esc(p.name[0])}</span><span>${esc(p.name)}</span><span class="pres" style="background:${presenceColor(p.presence)}"></span></button>`).join('') || '<p class="empty">مفيش أعضاء في القسم</p>'}</div>
    </div>
    ${byStatus.map(({ st, list }) => list.length ? `<div class="section">
      <h4 style="color:${st.color}">${esc(st.label)} (${list.length})</h4>
      <div class="task-list">${list.map((t) => {
        const o = memberById(t.ownerId);
        const due = dueInfo(t);
        return `<div class="task"><h5>${esc(t.title)}</h5>
          <div class="meta"><span class="chip">${esc(t.project)}</span><span class="chip">${esc(o ? o.name : '؟')}</span>${due ? `<span class="chip ${due.cls}">${esc(due.label)}</span>` : ''}</div>
          <div class="task-actions"><button type="button" class="btn tiny" data-task="${t.id}">فتح</button>${t.status !== 'done' ? `<button type="button" class="btn tiny" data-handoff="${t.id}">تسليم</button>` : ''}</div></div>`;
      }).join('')}</div>
    </div>` : '').join('')}
    ${tasks.length ? '' : '<p class="empty">مفيش مهام على القسم ده</p>'}
    <div class="form-actions"><button type="button" class="btn gold" id="openBoardDept">لوحة مهام القسم</button></div>
  `, {
    after(root) {
      $$('[data-member]', root).forEach((b) => b.addEventListener('click', () => openPerson(b.dataset.member)));
      $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task)));
      $$('[data-handoff]', root).forEach((b) => b.addEventListener('click', () => openHandoff(b.dataset.handoff)));
      $('#openBoardDept', root).addEventListener('click', () => openBoard({ type: 'department', id: deptId }));
    },
  });
}

// ---------------- لوحة المهام ----------------
function taskCard(t, opts = {}) {
  const o = memberById(t.ownerId);
  const d = deptById(t.departmentId);
  const st = DB.statusOf(t.status);
  const due = dueInfo(t);
  return `<div class="task" data-taskcard="${t.id}">
    <h5>${esc(t.title)}</h5>
    <div class="meta">
      <span class="chip">${esc(t.project || 'بدون مشروع')}</span>
      <span class="chip" style="color:${st.color}">${esc(st.label)}</span>
      ${o ? `<span class="chip">${esc(o.name)}</span>` : ''}
      ${d ? `<span class="chip">${esc(d.name)}</span>` : ''}
      ${due ? `<span class="chip ${due.cls}">${esc(due.label)} · ${esc(fmtDate(t.due))}</span>` : (t.due ? `<span class="chip">${esc(fmtDate(t.due))}</span>` : '')}
    </div>
    <div class="meta"><span>المخرَج المطلوب: ${esc(t.output || '—')}</span></div>
    ${t.needsOwner && t.status !== 'done' ? '<span class="badge">مستني قرار المالك</span>' : ''}
    <div class="task-actions">
      <button type="button" class="btn tiny" data-task="${t.id}">تفاصيل</button>
      ${t.status !== 'done' ? `<button type="button" class="btn tiny" data-handoff="${t.id}">تسليم / نقل</button>` : ''}
    </div>
  </div>`;
}

function openBoard(filter) {
  if (filter) boardFilter = filter;
  const base = visibleTasks();
  let list = base;
  if (boardFilter.type === 'department' && boardFilter.id) list = base.filter((t) => t.departmentId === boardFilter.id);
  if (boardFilter.type === 'mine') list = base.filter((t) => t.ownerId === me().id);

  const filterBtns = `
    <button type="button" class="btn tiny ${boardFilter.type === 'all' ? 'gold' : ''}" data-filter="all">كل الشغل</button>
    <button type="button" class="btn tiny ${boardFilter.type === 'mine' ? 'gold' : ''}" data-filter="mine">مهامي</button>
    ${boardFilter.id && boardFilter.type === 'department' ? `<button type="button" class="btn tiny gold">${esc((deptById(boardFilter.id) || {}).name || '')}</button>` : ''}`;

  const columns = DB.STATUSES.map((st) => {
    const items = list.filter((t) => t.status === st.id);
    return `<div class="column">
      <h4><span class="dot" style="width:10px;height:10px;border-radius:50%;display:inline-block;background:${st.color}"></span>${esc(st.label)}<span class="count">${items.length}</span></h4>
      ${items.map((t) => taskCard(t)).join('') || '<p class="empty">فاضي</p>'}
    </div>`;
  }).join('');

  openDrawer('لوحة المهام', `${list.length} مهمة · ${isOwner() ? 'كل الصلاحيات' : 'بتشوف مهامك ومهام قسمك'}`, `
    <div class="form-actions">${filterBtns}${isOwner() ? '<button type="button" class="btn gold" id="newTask">مهمة جديدة</button>' : ''}</div>
    <div class="kanban">${columns}</div>
  `, {
    after(root) {
      $$('[data-filter]', root).forEach((b) => b.addEventListener('click', () => openBoard({ type: b.dataset.filter })));
      $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task)));
      $$('[data-handoff]', root).forEach((b) => b.addEventListener('click', () => openHandoff(b.dataset.handoff)));
      const n = $('#newTask', root);
      if (n) n.addEventListener('click', () => openTaskEditor(null));
    },
  });
}

// ---------------- تسليم / نقل مهمة ----------------
function openHandoff(taskId) {
  const t = S.tasks.find((x) => x.id === taskId);
  if (!t) return;
  const from = memberById(t.ownerId);
  const options = S.members.filter((m) => m.id !== t.ownerId).map((m) => {
    const d = deptById(m.departmentId);
    return `<option value="${m.id}">${esc(m.name)} — ${esc(d ? d.name : '')}</option>`;
  }).join('');

  openDrawer('تسليم مهمة', t.title, `
    <p class="note">التسليم بيسجل: مين سلّم، إيه اللي اتسلّم، ومين صاحب الخطوة الجاية.</p>
    <div class="field"><label>مين سلّمها</label><input value="${esc(from ? from.name : me().name)}" readonly></div>
    <div class="field"><label>تسليم لـ</label><select id="hTo">${options}</select></div>
    <div class="field"><label>إيه اللي اتسلّم</label><textarea id="hDelivered" placeholder="مثال: نسخة مختبرة + ملاحظات المراجعة">${esc(t.output || '')}</textarea></div>
    <div class="field"><label>الحالة الجديدة</label><select id="hStatus">${DB.STATUSES.map((s) => `<option value="${s.id}" ${s.id === (t.status === 'new' ? 'progress' : t.status === 'progress' ? 'review' : t.status) ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></div>
    <div class="form-actions"><button type="button" class="btn gold" id="hSave">سجّل التسليم</button><button type="button" class="btn" id="hCancel">إلغاء</button></div>
  `, {
    after(root) {
      $('#hCancel', root).addEventListener('click', () => openTaskEditor(t.id));
      $('#hSave', root).addEventListener('click', () => {
        const toId = $('#hTo', root).value;
        const delivered = $('#hDelivered', root).value.trim();
        const status = $('#hStatus', root).value;
        if (!toId) return toast('اختر مين هيستلم');
        const to = memberById(toId);
        t.ownerId = toId;
        t.departmentId = to.departmentId;
        t.status = status;
        t.updated = new Date().toISOString();
        S.handoffs.push({
          id: DB.uid('h'), taskId: t.id, fromId: from ? from.id : me().id, toId,
          departmentId: to.departmentId, delivered: delivered || 'تسليم بدون وصف', at: new Date().toISOString(),
        });
        to.lastUpdate = { text: `استلم مهمة: ${t.title}`, at: new Date().toISOString() };
        persist();
        renderAll();
        toast('اتسجل التسليم');
        openTaskEditor(t.id);
      });
    },
  });
}

// ---------------- تفاصيل / تعديل مهمة ----------------
function openTaskEditor(taskId, preset = {}) {
  const isNew = !taskId;
  const t = isNew
    ? { id: DB.uid('t'), title: '', project: '', departmentId: preset.departmentId || (S.departments[0] || {}).id, ownerId: preset.ownerId || me().id, due: todayISO(), status: 'new', priority: 'متوسطة', output: '', needsOwner: false }
    : S.tasks.find((x) => x.id === taskId);
  if (!t) return;

  const canEdit = isOwner();
  const memberOptions = S.members.filter((m) => m.kind !== 'ai' || m.connected).map((m) => `<option value="${m.id}" ${m.id === t.ownerId ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
  const deptOptions = S.departments.map((d) => `<option value="${d.id}" ${d.id === t.departmentId ? 'selected' : ''}>${esc(d.name)}</option>`).join('');
  const statusOptions = DB.STATUSES.map((s) => `<option value="${s.id}" ${s.id === t.status ? 'selected' : ''}>${esc(s.label)}</option>`).join('');

  openDrawer(isNew ? 'مهمة جديدة' : 'تفاصيل المهمة', isNew ? 'إسناد شغل لفريق الوعد' : (t.project || ''), `
    <div class="field"><label>عنوان المهمة</label><input id="fTitle" value="${esc(t.title)}" ${canEdit ? '' : 'readonly'}></div>
    <div class="form-row">
      <div class="field"><label>المشروع</label><input id="fProject" value="${esc(t.project)}" ${canEdit ? '' : 'readonly'}></div>
      <div class="field"><label>تاريخ الاستحقاق</label><input id="fDue" type="date" value="${esc(t.due)}" ${canEdit ? '' : 'readonly'}></div>
    </div>
    <div class="form-row">
      <div class="field"><label>مسؤول التسليم</label><select id="fOwner" ${canEdit ? '' : 'disabled'}>${memberOptions}</select></div>
      <div class="field"><label>القسم</label><select id="fDept" ${canEdit ? '' : 'disabled'}>${deptOptions}</select></div>
    </div>
    <div class="form-row">
      <div class="field"><label>الحالة</label><select id="fStatus" ${canEdit ? '' : ''}>${statusOptions}</select></div>
      <div class="field"><label>الأولوية</label><select id="fPriority" ${canEdit ? '' : 'disabled'}>${['عالية', 'متوسطة', 'منخفضة'].map((p) => `<option ${p === t.priority ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
    </div>
    <div class="field"><label>المخرَج المطلوب</label><textarea id="fOutput" ${canEdit ? '' : 'readonly'}>${esc(t.output)}</textarea></div>
    <label class="check"><input type="checkbox" id="fNeedsOwner" ${t.needsOwner ? 'checked' : ''} ${canEdit ? '' : 'disabled'}> محتاج قرار المالك</label>
    <div class="form-actions">
      ${isNew || canEdit ? `<button type="button" class="btn gold" id="fSave">${isNew ? 'أضف المهمة' : 'احفظ'}</button>` : ''}
      ${!isNew ? '<button type="button" class="btn" id="fHandoff">تسليم / نقل</button>' : ''}
      ${!isNew && canEdit ? '<button type="button" class="btn danger" id="fDelete">امسح المهمة</button>' : ''}
      <button type="button" class="btn ghost" id="fClose">رجوع</button>
    </div>
    ${!isNew ? `<div class="section"><h4>سجل التسليمات</h4><div class="timeline">${
      S.handoffs.filter((h) => h.taskId === t.id).slice().reverse().map((h) => {
        const f = memberById(h.fromId); const to = memberById(h.toId);
        return `<div class="tl-item"><div>${esc(f ? f.name : '؟')} → ${esc(to ? to.name : '؟')}</div><div>${esc(h.delivered)}</div><div class="when">${esc(fmtDateTime(h.at))}</div></div>`;
      }).join('') || '<p class="empty">مفيش تسليمات</p>'
    }</div></div>` : ''}
  `, {
    after(root) {
      $('#fClose', root).addEventListener('click', () => openBoard());
      const save = $('#fSave', root);
      if (save) save.addEventListener('click', () => {
        const title = $('#fTitle', root).value.trim();
        if (!title) return toast('اكتب عنوان المهمة');
        const ownerId = $('#fOwner', root).value;
        const owner = memberById(ownerId);
        Object.assign(t, {
          title,
          project: $('#fProject', root).value.trim(),
          due: $('#fDue', root).value,
          ownerId,
          departmentId: owner ? owner.departmentId : $('#fDept', root).value,
          status: $('#fStatus', root).value,
          priority: $('#fPriority', root).value,
          output: $('#fOutput', root).value.trim(),
          needsOwner: $('#fNeedsOwner', root).checked,
          updated: new Date().toISOString(),
        });
        if (isNew) {
          S.tasks.push(t);
          if (owner) owner.lastUpdate = { text: `اتسندت له مهمة: ${title}`, at: new Date().toISOString() };
        }
        persist();
        renderAll();
        toast(isNew ? 'اتضافت المهمة' : 'اتحفظت التعديلات');
        openBoard();
      });
      const hb = $('#fHandoff', root);
      if (hb) hb.addEventListener('click', () => openHandoff(t.id));
      const del = $('#fDelete', root);
      if (del) del.addEventListener('click', () => {
        if (!confirm('متأكد إنك عايز تمسح المهمة؟')) return;
        S.tasks = S.tasks.filter((x) => x.id !== t.id);
        S.handoffs = S.handoffs.filter((h) => h.taskId !== t.id);
        persist();
        renderAll();
        toast('اتمسحت المهمة');
        openBoard();
      });
    },
  });
}

// ---------------- لوحة النهاردة ----------------
function overdueCount() {
  return visibleTasks().filter((t) => t.status !== 'done' && t.due && daysBetween(t.due, todayISO()) < 0).length;
}
function todayCount() {
  return visibleTasks().filter((t) => t.status !== 'done' && t.due === todayISO()).length;
}
function openToday() {
  const tasks = visibleTasks();
  const overdue = tasks.filter((t) => t.status !== 'done' && t.due && daysBetween(t.due, todayISO()) < 0);
  const today = tasks.filter((t) => t.status !== 'done' && t.due === todayISO());
  const ownerDecisions = tasks.filter((t) => t.status !== 'done' && t.needsOwner);
  const review = tasks.filter((t) => t.status === 'review');

  const block = (title, list, emptyMsg) => `<div class="section">
    <h4>${esc(title)} (${list.length})</h4>
    <div class="task-list">${list.length ? list.map((t) => taskCard(t)).join('') : `<p class="empty">${esc(emptyMsg)}</p>`}</div>
  </div>`;

  openDrawer('النهاردة', `${fmtDate(todayISO())} · ${isOwner() ? 'كل الشغل' : 'شغلك المسموح'}`, `
    ${block('متأخر', overdue, 'مفيش حاجة متأخرة')}
    ${block('مستحق النهاردة', today, 'مفيش حاجة مستحقة النهاردة')}
    ${block('مستني قرار المالك', ownerDecisions, 'مفيش حاجة مستنية قرارك')}
    ${block('بانتظار المراجعة', review, 'مفيش حاجة في المراجعة')}
  `, {
    after(root) {
      $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task)));
      $$('[data-handoff]', root).forEach((b) => b.addEventListener('click', () => openHandoff(b.dataset.handoff)));
    },
  });
}

// ---------------- العملاء المحتملون ----------------
function openLeads() {
  if (!canSeeLeads()) {
    openDrawer('العملاء المحتملون', 'مش مسموح', '<p class="note">الصفحة دي متاحة للمالك وقسم المبيعات بس.</p>');
    return;
  }
  const rows = S.leads.map((l) => {
    const nextDue = l.nextDate ? daysBetween(l.nextDate, todayISO()) : null;
    const late = nextDue !== null && nextDue < 0;
    return `<div class="task">
      <h5>${esc(l.name)}</h5>
      <div class="meta">
        <span class="chip">${esc(l.stage)}</span>
        <span class="chip">آخر تواصل: ${esc(fmtDate(l.lastContact))}</span>
        <span class="chip ${late ? 'due-late' : ''}">الخطوة الجاية: ${esc(l.nextStep || '—')} ${l.nextDate ? '· ' + esc(fmtDate(l.nextDate)) : ''}</span>
      </div>
      ${l.notes ? `<div class="meta"><span>${esc(l.notes)}</span></div>` : ''}
      <div class="task-actions"><button type="button" class="btn tiny" data-lead="${l.id}">تعديل</button></div>
    </div>`;
  }).join('');

  openDrawer('العملاء المحتملون', `${S.leads.length} عميل · المرحلة وآخر تواصل والخطوة الجاية`, `
    <div class="form-actions">${isOwner() ? '<button type="button" class="btn gold" id="newLead">عميل جديد</button>' : ''}</div>
    <div class="task-list">${rows || '<p class="empty">مفيش عملاء مسجلين</p>'}</div>
  `, {
    after(root) {
      $$('[data-lead]', root).forEach((b) => b.addEventListener('click', () => openLeadForm(b.dataset.lead)));
      const n = $('#newLead', root);
      if (n) n.addEventListener('click', () => openLeadForm(null));
    },
  });
}

function openLeadForm(id) {
  const isNew = !id;
  const l = isNew
    ? { id: DB.uid('l'), name: '', stage: DB.LEAD_STAGES[0], source: '', lastContact: todayISO(), nextStep: '', nextDate: todayISO(), notes: '', phone: '' }
    : S.leads.find((x) => x.id === id);
  if (!l) return;
  openDrawer(isNew ? 'عميل محتمل جديد' : 'تعديل عميل', l.name || '', `
    <div class="field"><label>الاسم</label><input id="lName" value="${esc(l.name)}"></div>
    <div class="form-row">
      <div class="field"><label>المرحلة</label><select id="lStage">${DB.LEAD_STAGES.map((s) => `<option ${s === l.stage ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
      <div class="field"><label>المصدر</label><input id="lSource" value="${esc(l.source)}"></div>
    </div>
    <div class="form-row">
      <div class="field"><label>آخر تواصل</label><input id="lLast" type="date" value="${esc(l.lastContact)}"></div>
      <div class="field"><label>تاريخ الخطوة الجاية</label><input id="lNextDate" type="date" value="${esc(l.nextDate)}"></div>
    </div>
    <div class="field"><label>الخطوة الجاية</label><input id="lNextStep" value="${esc(l.nextStep)}"></div>
    <div class="field"><label>ملاحظات</label><textarea id="lNotes">${esc(l.notes)}</textarea></div>
    <div class="form-actions">
      <button type="button" class="btn gold" id="lSave">احفظ</button>
      ${!isNew ? '<button type="button" class="btn danger" id="lDelete">امسح</button>' : ''}
      <button type="button" class="btn ghost" id="lClose">رجوع</button>
    </div>
  `, {
    after(root) {
      $('#lClose', root).addEventListener('click', openLeads);
      $('#lSave', root).addEventListener('click', () => {
        const name = $('#lName', root).value.trim();
        if (!name) return toast('اكتب اسم العميل');
        Object.assign(l, {
          name, stage: $('#lStage', root).value, source: $('#lSource', root).value.trim(),
          lastContact: $('#lLast', root).value, nextDate: $('#lNextDate', root).value,
          nextStep: $('#lNextStep', root).value.trim(), notes: $('#lNotes', root).value.trim(),
        });
        if (isNew) S.leads.push(l);
        persist();
        renderAll();
        toast(isNew ? 'اتضاف العميل' : 'اتحفظ');
        openLeads();
      });
      const d = $('#lDelete', root);
      if (d) d.addEventListener('click', () => {
        if (!confirm('تمسح العميل؟')) return;
        S.leads = S.leads.filter((x) => x.id !== l.id);
        persist(); renderAll(); openLeads();
      });
    },
  });
}

// ---------------- الإعدادات ----------------
function openSettings() {
  if (!isOwner()) {
    openDrawer('الإعدادات', 'للمالك بس', '<p class="note">إدارة الأشخاص والأقسام والصلاحيات متاحة للمالك.</p>');
    return;
  }
  const people = S.members.map((m) => {
    const d = deptById(m.departmentId);
    return `<div class="list-row">
      <span class="av" style="width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:${m.color};color:#08150f;font-weight:700">${esc(m.name[0] || '؟')}</span>
      <div class="grow"><div>${esc(m.name)} ${m.isOwner ? '· المالك' : ''}</div><div class="sub">${esc(m.title)} · ${esc(d ? d.name : 'بدون قسم')} · ${esc(DB.KIND_LABEL[m.kind] || m.kind)}</div></div>
      <div class="row-actions"><button type="button" class="btn tiny" data-edit-member="${m.id}">تعديل</button>${m.isOwner ? '' : `<button type="button" class="btn tiny danger" data-del-member="${m.id}">مسح</button>`}</div>
    </div>`;
  }).join('');

  const depts = S.departments.map((d) => {
    const n = S.members.filter((m) => m.departmentId === d.id).length;
    return `<div class="list-row">
      <span class="dot" style="width:12px;height:12px;border-radius:50%;background:${d.color}"></span>
      <div class="grow"><div>${esc(d.name)}</div><div class="sub">${n} شخص</div></div>
      <div class="row-actions"><button type="button" class="btn tiny" data-edit-dept="${d.id}">تعديل</button><button type="button" class="btn tiny danger" data-del-dept="${d.id}">مسح</button></div>
    </div>`;
  }).join('');

  const integrations = S.integrations.map((i) => `<div class="integration">
    <span class="badge off">غير متصل</span>
    <div class="grow"><div>${esc(i.name)}</div><div class="sub">${esc(i.note)}</div></div>
    <button type="button" class="btn tiny" disabled>ربط</button>
  </div>`).join('');

  openDrawer('الإعدادات', 'الأشخاص · الأقسام · التوزيع · الصلاحيات · التكاملات', `
    <div class="section">
      <h4>الأشخاص (${S.members.length})</h4>
      <div class="task-list">${people}</div>
      <div class="form-actions"><button type="button" class="btn gold" id="addMember">أضف عضو</button></div>
    </div>

    <div class="section">
      <h4>الأقسام (${S.departments.length})</h4>
      <div class="task-list">${depts}</div>
      <div class="form-actions"><button type="button" class="btn" id="addDept">أضف قسم</button></div>
    </div>

    <div class="section">
      <h4>توزيع المكتب</h4>
      <p class="note">تقدر تسحب أي قسم أو غرفة الاجتماعات أو لوحة المهام في نسخة 3D وتغيّر مكانها، والتوزيع بيتحفظ.</p>
      <div class="form-actions">
        <button type="button" class="btn ${layoutEdit ? 'gold' : ''}" id="toggleLayout">${layoutEdit ? 'خلصت تعديل التوزيع' : 'فعّل تعديل التوزيع'}</button>
        <button type="button" class="btn" id="resetLayout">رجّع التوزيع الافتراضي</button>
      </div>
    </div>

    <div class="section">
      <h4>الصلاحيات</h4>
      <p class="note">
        المالك (${esc((S.members.find((m) => m.isOwner) || {}).name || '—')}) بيشوف كل الشغل وبيعدّل الإعدادات والأشخاص والأقسام والعملاء.
        أعضاء الفريق بيشوفوا مهامهم ومهام قسمهم بس، ومش بيقدروا يفتحوا الإعدادات أو العملاء.
        <br><b>تنبيه مهم:</b> النسخة دي من غير تسجيل دخول حقيقي — تبديل المستخدم فوق للمعاينة بس. أي حد يفتح اللينك يقدر يبدّل. الصلاحيات الحقيقية محتاجة ربط Firebase Auth.
      </p>
    </div>

    <div class="section">
      <h4>التكاملات</h4>
      <div class="task-list">${integrations}</div>
      <p class="note">كل التكاملات معطّلة في النسخة الأولى: مفيش رسائل بتتبعت، مفيش نشر، ومفيش تغيير بيانات خارج التطبيق من غير موافقة صريحة.</p>
    </div>

    <div class="section">
      <h4>البيانات</h4>
      <p class="note">البيانات محفوظة في المتصفح (localStorage) وبيفضل بعد الريلود على نفس الجهاز والمتصفح. ${S.meta.demo ? 'فيها بيانات تجريبية دلوقتي.' : 'مفيش بيانات تجريبية.'}</p>
      <div class="form-actions">
        <button type="button" class="btn" id="exportData">صدّر JSON</button>
        <button type="button" class="btn" id="importData">استورد JSON</button>
        <button type="button" class="btn" id="resetDemo">رجّع البيانات التجريبية</button>
        <button type="button" class="btn danger" id="clearDemo">امسح البيانات التجريبية</button>
      </div>
      <input type="file" id="importFile" accept="application/json" class="hidden">
    </div>
  `, {
    after(root) {
      $$('[data-edit-member]', root).forEach((b) => b.addEventListener('click', () => openMemberForm(b.dataset.editMember)));
      $$('[data-del-member]', root).forEach((b) => b.addEventListener('click', () => {
        const m = memberById(b.dataset.delMember);
        if (!confirm(`تمسح ${m.name}؟ مهامه هتفضل من غير مسؤول.`)) return;
        S.members = S.members.filter((x) => x.id !== m.id);
        S.tasks.forEach((t) => { if (t.ownerId === m.id) t.ownerId = null; });
        if (S.currentUserId === m.id) S.currentUserId = (S.members.find((x) => x.isOwner) || S.members[0] || {}).id;
        persist(); renderAll(); openSettings();
      }));
      $$('[data-edit-dept]', root).forEach((b) => b.addEventListener('click', () => openDeptForm(b.dataset.editDept)));
      $$('[data-del-dept]', root).forEach((b) => b.addEventListener('click', () => {
        const d = deptById(b.dataset.delDept);
        if (S.members.some((m) => m.departmentId === d.id)) return toast('فيه أعضاء في القسم — انقلهم الأول');
        if (!confirm(`تمسح قسم ${d.name}؟`)) return;
        S.departments = S.departments.filter((x) => x.id !== d.id);
        persist(); renderAll(); openSettings();
      }));
      $('#addMember', root).addEventListener('click', () => openMemberForm(null));
      $('#addDept', root).addEventListener('click', () => openDeptForm(null));
      $('#toggleLayout', root).addEventListener('click', () => {
        setLayoutEdit(!layoutEdit);
        openSettings();
      });
      $('#resetLayout', root).addEventListener('click', () => {
        const base = DB.seed();
        S.layout = base.layout;
        S.departments.forEach((d, i) => {
          const b = base.departments[i];
          if (b) { d.x = b.x; d.z = b.z; }
        });
        persist(); renderAll();
        toast('رجّع التوزيع الافتراضي');
        openSettings();
      });
      $('#exportData', root).addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'waad-office-data.json';
        a.click();
        URL.revokeObjectURL(a.href);
      });
      $('#importData', root).addEventListener('click', () => $('#importFile', root).click());
      $('#importFile', root).addEventListener('change', async (ev) => {
        const file = ev.target.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          S = DB.replaceAll(JSON.parse(text));
          renderAll();
          toast('اتستوردت البيانات');
          openSettings();
        } catch (e) {
          toast('الملف مش صالح');
        }
      });
      $('#resetDemo', root).addEventListener('click', () => {
        if (!confirm('ترجّع البيانات التجريبية وتمسح اللي عدّلته؟')) return;
        S = DB.resetDemo();
        renderAll(); toast('رجعت البيانات التجريبية'); openSettings();
      });
      $('#clearDemo', root).addEventListener('click', () => {
        if (!confirm('تمسح كل البيانات التجريبية (أشخاص ومهام وعملاء) وتسيب المالك بس؟')) return;
        S = DB.clearDemo();
        renderAll(); toast('اتمسحت البيانات التجريبية'); openSettings();
      });
    },
  });
}

function openMemberForm(id) {
  const isNew = !id;
  const m = isNew
    ? { id: DB.uid('m'), name: '', title: '', departmentId: (S.departments[0] || {}).id, kind: 'employee', presence: 'available', color: '#3fae86', responsibilities: [], lastUpdate: { text: 'اتضاف للفريق', at: new Date().toISOString() }, demo: false }
    : memberById(id);
  if (!m) return;
  openDrawer(isNew ? 'عضو جديد' : 'تعديل عضو', m.name || '', `
    <div class="field"><label>الاسم</label><input id="mName" value="${esc(m.name)}"></div>
    <div class="field"><label>المسمى</label><input id="mTitle" value="${esc(m.title)}" placeholder="مثال: مطوّر تنفيذ"></div>
    <div class="form-row">
      <div class="field"><label>القسم</label><select id="mDept">${S.departments.map((d) => `<option value="${d.id}" ${d.id === m.departmentId ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>
      <div class="field"><label>النوع</label><select id="mKind">
        <option value="employee" ${m.kind === 'employee' ? 'selected' : ''}>موظف حقيقي</option>
        <option value="demo" ${m.kind === 'demo' ? 'selected' : ''}>أفاتار تجريبي</option>
        <option value="ai" ${m.kind === 'ai' ? 'selected' : ''}>مساعد ذكاء اصطناعي</option>
      </select></div>
    </div>
    <div class="form-row">
      <div class="field"><label>حالة التواجد</label><select id="mPresence">${DB.PRESENCE.map((p) => `<option value="${p.id}" ${p.id === m.presence ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></div>
      <div class="field"><label>لون الأفاتار</label><input id="mColor" type="color" value="${esc(m.color)}"></div>
    </div>
    <div class="field"><label>المسؤوليات (سطر لكل مسؤولية)</label><textarea id="mResp">${esc((m.responsibilities || []).join('\n'))}</textarea></div>
    <div class="form-actions"><button type="button" class="btn gold" id="mSave">احفظ</button><button type="button" class="btn ghost" id="mBack">رجوع</button></div>
  `, {
    after(root) {
      $('#mBack', root).addEventListener('click', openSettings);
      $('#mSave', root).addEventListener('click', () => {
        const name = $('#mName', root).value.trim();
        if (!name) return toast('اكتب الاسم');
        Object.assign(m, {
          name,
          title: $('#mTitle', root).value.trim(),
          departmentId: $('#mDept', root).value,
          kind: $('#mKind', root).value,
          presence: $('#mPresence', root).value,
          color: $('#mColor', root).value,
          responsibilities: $('#mResp', root).value.split('\n').map((s) => s.trim()).filter(Boolean),
          demo: $('#mKind', root).value === 'demo',
        });
        if (isNew) {
          m.lastUpdate = { text: 'اتضاف للفريق', at: new Date().toISOString() };
          S.members.push(m);
          if (S.members.length === 1) S.currentUserId = m.id;
        }
        persist(); renderAll(); toast(isNew ? 'اتضاف العضو' : 'اتحفظ');
        openSettings();
      });
    },
  });
}

function openDeptForm(id) {
  const isNew = !id;
  const d = isNew ? { id: DB.uid('d'), name: '', color: '#3fae86', x: 0, z: -1 } : deptById(id);
  if (!d) return;
  openDrawer(isNew ? 'قسم جديد' : 'تعديل قسم', d.name || '', `
    <div class="field"><label>اسم القسم</label><input id="dName" value="${esc(d.name)}"></div>
    <div class="field"><label>لون القسم</label><input id="dColor" type="color" value="${esc(d.color)}"></div>
    <div class="form-actions"><button type="button" class="btn gold" id="dSave">احفظ</button><button type="button" class="btn ghost" id="dBack">رجوع</button></div>
  `, {
    after(root) {
      $('#dBack', root).addEventListener('click', openSettings);
      $('#dSave', root).addEventListener('click', () => {
        const name = $('#dName', root).value.trim();
        if (!name) return toast('اكتب اسم القسم');
        d.name = name;
        d.color = $('#dColor', root).value;
        if (isNew) S.departments.push(d);
        persist(); renderAll(); toast(isNew ? 'اتضاف القسم' : 'اتحفظ');
        openSettings();
      });
    },
  });
}

// ---------------- تشغيل ----------------
function setLayoutEdit(on) {
  layoutEdit = !!on;
  $('#layoutHint').hidden = !layoutEdit;
  if (office) office.setLayoutEdit(layoutEdit);
  if (layoutEdit && currentView === '2d') setView('3d');
}

async function init3D() {
  const container = $('#view3d');
  try {
    const mod = await import('./office3d.js');
    office = mod.createOffice(container, {
      onSelectMember: (id) => openPerson(id),
      onSelectZone: (id) => { if (id) openDepartment(id); },
      onOpenBoard: () => openBoard({ type: 'all' }),
      onLayoutChange: () => persist(),
    });
    office.update(S);
    office.setLayoutEdit(layoutEdit);
    container.classList.remove('failed');
  } catch (err) {
    console.error('تعذر تشغيل نسخة 3D', err);
    $('#webglFallback').hidden = false;
    $('#webglFallbackText').textContent = 'نسخة 3D مش اشتغلت على الجهاز ده (WebGL غير متاح أو الملفات مش محمّلة). بنعرض لوحة 2D بنفس الوظائف.';
    setView('2d');
  }
}

function wireTopbar() {
  $$('#viewToggle button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.view === '3d' && !office) {
      toast('نسخة 3D مش متاحة على الجهاز ده');
      return;
    }
    setView(b.dataset.view);
  }));
  $('#userSelect').addEventListener('change', (ev) => {
    S.currentUserId = ev.target.value;
    persist();
    renderAll();
    toast(`اتغيّر المستخدم لـ ${memberById(S.currentUserId).name}`);
  });
  $('#btnToday').addEventListener('click', openToday);
  $('#btnClearDemo').addEventListener('click', () => {
    if (!confirm('تمسح كل البيانات التجريبية وتسيب المالك بس؟')) return;
    S = DB.clearDemo();
    renderAll();
    toast('اتمسحت البيانات التجريبية');
  });
  $('#btnSwitch2d').addEventListener('click', () => setView('2d'));
  $('#btnLayoutDone').addEventListener('click', () => setLayoutEdit(false));
  $('#scrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
}

function boot() {
  wireTopbar();
  renderAll();
  const narrow = window.matchMedia('(max-width: 820px)').matches;
  if (narrow) setView('2d');
  init3D().then(() => { if (narrow) setView('2d'); });

  // واجهة اختبار/تشخيص بسيطة (تفيد في الاختبار الآلي)
  window.WAAD_OFFICE = {
    state: () => S,
    addMember: (data) => { openMemberForm(null); return 'form'; },
    addTask: (data) => {
      const t = Object.assign({
        id: DB.uid('t'), title: 'مهمة اختبار', project: 'اختبار', departmentId: S.departments[0].id,
        ownerId: S.members[0].id, due: todayISO(), status: 'new', priority: 'متوسطة', output: 'مخرَج', needsOwner: false,
      }, data || {});
      S.tasks.push(t); persist(); renderAll(); return t.id;
    },
    setStatus: (taskId, status) => {
      const t = S.tasks.find((x) => x.id === taskId);
      if (!t) return false;
      t.status = status; t.updated = new Date().toISOString(); persist(); renderAll(); return true;
    },
    reset: () => { S = DB.resetDemo(); renderAll(); return true; },
  };
}

boot();
