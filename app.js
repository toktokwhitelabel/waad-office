// app.js — شركة الوعد (Firebase Auth + Firestore)
import * as DB from './data.js?v=20261210i';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clone = (o) => JSON.parse(JSON.stringify(o));

let S = { members: [], departments: [], projects: [], tasks: [], handoffs: [], leads: [], quotes: [], invoices: [], contracts: [], invites: [], layout: DB.DEFAULT_LAYOUTS };
let ME = null;
let snapshot = null;
let unsub = null;
let office = null;
let currentView = '3d';
let boardFilter = { type: 'all', id: null };
let layoutEdit = false;

const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayISO = () => new Date().toISOString().slice(0, 10);
const nowISO = () => new Date().toISOString();

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
  return isNaN(d) ? iso : `${d.getDate()} ${AR_MONTHS[d.getMonth()]}`;
}
function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return `${fmtDate(iso)} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
const daysBetween = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 86400000);
function dueInfo(t) {
  if (t.status === 'done' || !t.due) return null;
  const diff = daysBetween(t.due, todayISO());
  if (diff < 0) return { cls: 'due-late', label: `متأخر ${Math.abs(diff)} يوم` };
  if (diff === 0) return { cls: 'due-today', label: 'مستحق النهاردة' };
  if (diff === 1) return { cls: '', label: 'بكرة' };
  return { cls: '', label: `بعد ${diff} يوم` };
}
const memberById = (id) => S.members.find((m) => m.id === id);
const deptById = (id) => S.departments.find((d) => d.id === id);
const me = () => ME;
const isOwner = () => Boolean(ME && (ME.isOwner || ME.role === 'owner'));
function canSeeLeads() {
  if (!ME) return false;
  if (isOwner()) return true;
  const d = deptById(ME.departmentId);
  return Boolean(d && (d.id === 'd-sales' || (d.name || '').includes('مبيعات')));
}
function visibleTasks() {
  if (!ME) return [];
  if (isOwner()) return S.tasks;
  return S.tasks.filter((t) => t.ownerId === ME.id || t.departmentId === ME.departmentId);
}
const presenceColor = (id) => (DB.presenceOf(id) || {}).color || '#5b6b63';
const isAI = (m) => !!m && (m.memberType === 'ai' || m.kind === 'ai');
const humans = () => S.members.filter((m) => !isAI(m));
const ais = () => S.members.filter(isAI);

let persistTimer = null;
async function persist() {
  const prev = snapshot;
  const next = clone(S);
  snapshot = next;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(async () => {
    try {
      await DB.persistDiff(prev, next);
    } catch (e) {
      console.error('persist', e);
      toast('الحفظ في السحابة فشل: ' + (e.code || e.message || ''));
    }
  }, 150);
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  $('#toastWrap').appendChild(t);
  setTimeout(() => t.remove(), 3600);
}
function avatarChip(m, size = 34) {
  const initials = (m.name || '؟').trim().split(' ').slice(0, 2).map((w) => w[0]).join('');
  return `<span class="person-avatar" style="width:${size}px;height:${size}px;border-radius:${Math.round(size / 3.4)}px;background:${m.color || '#4a86d8'};font-size:${Math.round(size / 2.6)}px">${esc(initials)}</span>`;
}
function kindBadge(m) {
  const cls = m.kind === 'employee' ? 'emp' : m.kind === 'ai' ? 'ai' : 'demo';
  let label = DB.KIND_LABEL[m.kind] || m.kind || 'موظف';
  if (m.isOwner) label = 'المالك';
  if (m.kind === 'ai') label += m.connected ? ' · متصل' : ' · غير متصل';
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

// ---------------- المصادقة ----------------
function showAuth(message) {
  $('#appRoot').hidden = true;
  $('#authScreen').hidden = false;
  if (message) { $('#authMsg').textContent = message; $('#authMsg').hidden = false; }
  else $('#authMsg').hidden = true;
}
function showApp() {
  $('#authScreen').hidden = true;
  $('#appRoot').hidden = false;
}

function wireAuth() {
  let mode = 'login';
  const setMode = (m) => {
    mode = m;
    $('#authTitle').textContent = m === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب';
    $('#authNameWrap').hidden = m === 'login';
    $('#authSubmit').textContent = m === 'login' ? 'دخول' : 'أنشئ الحساب';
    $('#authSwitch').textContent = m === 'login' ? 'معنديش حساب — إنشاء حساب بدعوة' : 'عندي حساب — دخول';
    $('#authMsg').hidden = true;
  };
  $('#authSwitch').addEventListener('click', () => setMode(mode === 'login' ? 'signup' : 'login'));
  $('#authForgot').addEventListener('click', async () => {
    const email = $('#authEmail').value.trim();
    if (!email) return authMsg('اكتب الإيميل الأول');
    try { await DB.resetPassword(email); authMsg('بعتنالك لينك تغيير كلمة السر على الإيميل.'); }
    catch (e) { authMsg('مش قادر أبعت اللينك: ' + (e.code || e.message)); }
  });
  $('#authForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = $('#authEmail').value.trim();
    const pass = $('#authPass').value;
    const name = $('#authName').value.trim();
    try {
      $('#authSubmit').disabled = true;
      if (mode === 'login') await DB.login(email, pass);
      else {
        // بنعمل الحساب الأول، وبعدين بنتحقق من الدعوة (القواعد بتمنع أي وصول من غير دعوة)
        await DB.signUp(email, pass, name);
      }
    } catch (e) {
      const map = { 'auth/invalid-credential': 'الإيميل أو الباسورد غلط', 'auth/wrong-password': 'الباسورد غلط', 'auth/user-not-found': 'مفيش حساب بالإيميل ده', 'auth/email-already-in-use': 'الإيميل ده عليه حساب بالفعل — جرّب تسجيل الدخول', 'auth/weak-password': 'الباسورد لازم 6 حروف على الأقل', 'auth/invalid-email': 'الإيميل مش صحيح' };
      authMsg(map[e.code] || ('مشكلة في الدخول: ' + (e.code || e.message)));
    } finally {
      $('#authSubmit').disabled = false;
    }
  });
  setMode('login');
}
function authMsg(text) {
  const el = $('#authMsg');
  el.textContent = text;
  el.hidden = false;
}

async function bootAuth() {
  DB.onUser(async (user) => {
    if (!user) { ME = null; showAuth(); return; }
    try {
      let m = await DB.getMember(user.uid);
      if (!m) {
        const email = (user.email || '').toLowerCase();
        const inv = await DB.getInvite(email);
        if (email === DB.OWNER_EMAIL.toLowerCase()) {
          m = await DB.createMemberDoc(user, 'فارس محمد');
          await DB.seedOfficeIfEmpty();
        } else if (inv) {
          m = await DB.createMemberDoc(user, inv.name || '', { departmentId: inv.departmentId, title: inv.title });
          await DB.removeInvite(email);
        } else {
          await DB.logout();
          showAuth('الحساب ده مش متضاف لفريق الوعد. اطلب من فارس يضيف إيميلك من الإعدادات.');
          return;
        }
      }
      ME = m;
      if (unsub) unsub();
      const scoped = ME.isOwner ? null : { memberOnly: true, uid: ME.id };
      unsub = DB.subscribeOffice((st) => {
        S = Object.assign({}, S, st);
        if (!S.layout) S.layout = DB.DEFAULT_LAYOUTS;
        snapshot = clone(S);
        if (ME) {
          const fresh = S.members.find((x) => x.id === ME.id);
          if (fresh) ME = fresh;
        }
        showApp();
        renderAll();
      }, scoped);
    } catch (e) {
      console.error('boot', e);
      showAuth('حصلت مشكلة في تحميل بياناتك: ' + (e.code || e.message));
    }
  });
}

// ---------------- drawer ----------------
function closeDrawer() {
  $('#drawer').hidden = true;
  $('#scrim').hidden = true;
  $('#drawer').innerHTML = '';
  if (office) office.setSelected(null);
}
function openDrawer(title, subtitle, bodyHTML, opts = {}) {
  const d = $('#drawer');
  d.innerHTML = `<div class="drawer-head"><div><h2>${esc(title)}</h2><p>${esc(subtitle || '')}</p></div><button type="button" class="icon-btn" id="drawerClose" aria-label="إغلاق">✕</button></div><div class="drawer-body">${bodyHTML}</div>`;
  d.hidden = false;
  d.classList.toggle('doc-wide', !!opts.wide);
  $('#scrim').hidden = false;
  $('#drawerClose').addEventListener('click', closeDrawer);
  d.scrollTop = 0;
  if (opts.after) opts.after(d);
}

// ---------------- الهيدر والسايدبار ----------------
function renderHeader() {
  const label = ME ? `${ME.name}${isOwner() ? ' (المالك)' : ''}` : '';
  $('#whoami').textContent = label;
  $('#roleNote').textContent = isOwner() ? 'عندك كل الصلاحيات' : 'بتشوف شغلك وقسمك بس';
}
function renderLegend() {
  $('#legend').innerHTML = DB.PRESENCE.map((p) => `<span><i style="background:${p.color}"></i>${esc(p.label)}</span>`).join('');
}
function renderSidebar() {
  const tasks = visibleTasks();
  const deptRows = S.departments.map((d) => {
    const people = S.members.filter((x) => x.departmentId === d.id).length;
    const open = tasks.filter((t) => t.departmentId === d.id && t.status !== 'done').length;
    return `<button type="button" class="nav-item" data-dept="${d.id}"><span class="dot" style="background:${d.color}"></span><span>${esc(d.name)}</span><span class="count">${people} موظف · ${open} مهمة</span></button>`;
  }).join('');
  const memberRow = (p) => {
    const open = tasks.filter((t) => t.ownerId === p.id && t.status !== 'done').length;
    const tail = isAI(p) ? `<span class="count" title="${esc(p.title || '')}">${esc(p.title || 'مساعد ذكي')}</span>` : `<span class="count">${open} مهمة</span>`;
    return `<button type="button" class="nav-item" data-member="${p.id}"><span class="dot" style="background:${presenceColor(p.presence)}"></span><span>${esc(p.name)}${isAI(p) ? ' <i class="ai-badge">AI</i>' : ''}</span>${tail}</button>`;
  };
  const staffSorted = S.members.slice().sort((a, b) => (isAI(a) ? 1 : 0) - (isAI(b) ? 1 : 0));
  const staffRows = staffSorted.map(memberRow).join('');
  const projectRows = S.projects.map((p) => {
    const open = tasks.filter((t) => t.project === p.name && t.status !== 'done').length;
    return `<button type="button" class="nav-item" data-project="${p.id}"><span class="dot" style="background:${p.status === 'شغال' ? '#3fae86' : p.status === 'متوقف' ? '#e2604a' : '#c9a227'}"></span><span>${esc(p.name)}</span><span class="count">${open} مفتوحة</span></button>`;
  }).join('');

  $('#sidebar').innerHTML = `
    <div class="side-block"><h3>تنقّل سريع</h3><div class="nav-list">
      <button type="button" class="nav-item" data-open="today"><span class="dot" style="background:#c9a227"></span><span>لوحة النهاردة</span><span class="count">${overdueCount() + todayCount()} تحتاج نظر</span></button>
      <button type="button" class="nav-item" data-open="tasks"><span class="dot" style="background:#4a86d8"></span><span>لوحة المهام</span><span class="count">${tasks.filter((t) => t.status !== 'done').length} مفتوحة</span></button>
      <button type="button" class="nav-item" data-open="projects"><span class="dot" style="background:#8a7cf6"></span><span>المشاريع</span><span class="count">${S.projects.length}</span></button>
      ${canSeeLeads() ? `<button type="button" class="nav-item" data-open="leads"><span class="dot" style="background:#d9834a"></span><span>العملاء المحتملون</span><span class="count">${S.leads.length}</span></button>` : ''}
      ${canSeeLeads() ? `<button type="button" class="nav-item" data-open="docs"><span class="dot" style="background:#c9a227"></span><span>العروض والفواتير</span><span class="count">${(S.quotes || []).length + (S.invoices || []).length}</span></button>` : ''}
      <button type="button" class="nav-item" data-open="week"><span class="dot" style="background:#37d39b"></span><span>تقرير الأسبوع</span><span class="count">أرقام</span></button>
      <button type="button" class="nav-item" data-open="profile"><span class="dot" style="background:#c9a227"></span><span>بروفايل الشركة</span><span class="count">والإيميل</span></button>
      ${isOwner() ? `<button type="button" class="nav-item" data-open="settings"><span class="dot" style="background:#9db3a9"></span><span>الإعدادات</span><span class="count">المالك</span></button>` : ''}
    </div></div>
    <div class="side-block"><h3>الأقسام</h3><div class="nav-list">${deptRows || '<p class="empty">مفيش أقسام</p>'}</div></div>
    <div class="side-block"><h3>المشاريع</h3><div class="nav-list">${projectRows || '<p class="empty">مفيش مشاريع</p>'}</div></div>
    <div class="side-block"><h3>الموظفين (${S.members.length})</h3><div class="nav-list">${staffRows || '<p class="empty">مفيش موظفين لسه</p>'}</div></div>
    <div class="side-block"><p class="note">${esc(ME ? ME.name : '')} — ${esc(ME ? ME.title : '')} · ${isOwner() ? 'كل الصلاحيات' : 'شغلك وقسمك بس'}</p></div>`;

  $$('[data-dept]', $('#sidebar')).forEach((b) => b.addEventListener('click', () => { openDepartment(b.dataset.dept); if (currentView === '3d' && office) office.focusDepartment(b.dataset.dept); }));
  $$('[data-member]', $('#sidebar')).forEach((b) => b.addEventListener('click', () => { openPerson(b.dataset.member); if (currentView === '3d' && office) office.focusMember(b.dataset.member); }));
  $$('[data-project]', $('#sidebar')).forEach((b) => b.addEventListener('click', () => openProject(b.dataset.project)));
  $$('[data-open]', $('#sidebar')).forEach((b) => b.addEventListener('click', () => {
    const w = b.dataset.open;
    if (w === 'today') openToday();
    if (w === 'tasks') openBoard({ type: 'all' });
    if (w === 'projects') openProjects();
    if (w === 'leads') openLeads();
    if (w === 'docs') openDocs();
    if (w === 'profile') openProfile();
    if (w === 'week') openWeek();
    if (w === 'settings') openSettings();
  }));
}

function renderDemoBanner() {
  const hasDemo = S.tasks.some((t) => t.demo) || S.leads.some((l) => l.demo) || S.members.some((m) => m.demo);
  $('#demoBanner').hidden = !hasDemo;
  if (hasDemo) $('#demoBannerText').textContent = 'في بيانات تجريبية معلّمة (مهام/عملاء) للعرض بس — مش شغل حقيقي. تقدر تمسحها من هنا أو من الإعدادات.';
}

function renderStageMeta() {
  $('#stageTitle').textContent = currentView === '3d' ? 'المكتب' : 'لوحة 2D';
  $('#stageHint').textContent = currentView === '3d' ? 'اسحب للدوران · عجلة الماوس للتقريب · اضغط على أفاتار يفتح كارت الشخص' : 'اضغط على أي شخص أو قسم — نفس وظائف نسخة 3D';
}

function render2D() {
  const tasks = visibleTasks();
  const zones = S.departments.map((d) => {
    const people = S.members.filter((m) => m.departmentId === d.id);
    const open = tasks.filter((t) => t.departmentId === d.id && t.status !== 'done').length;
    const chips = people.map((p) => `<button type="button" class="person-chip" data-member="${p.id}"><span class="av" style="background:${p.color || '#4a86d8'}">${esc((p.name || '؟')[0])}</span><span>${esc((p.name || '').split(' ')[0])}</span><span class="pres" style="background:${presenceColor(p.presence)}"></span></button>`).join('') || '<span class="sub">مفيش أعضاء — دور شاغر</span>';
    return `<div class="zone" data-zone="${d.id}"><div class="zone-head"><span class="dot" style="background:${d.color}"></span><span>${esc(d.name)}</span><span class="count">${open} مهمة مفتوحة</span></div><div class="people-row">${chips}</div></div>`;
  }).join('');
  $('#plan').innerHTML = zones + `<div class="zone room" data-zone="meeting"><div class="zone-head"><span class="dot" style="background:#2f6f9e"></span><span>غرفة الاجتماعات</span><span class="count">للقرارات والمراجعة</span></div><div class="people-row"><button type="button" class="person-chip" data-open="tasks"><span class="av" style="background:#2f6f9e">📋</span><span>لوحة المهام</span></button></div></div>`;
  $$('[data-member]', $('#plan')).forEach((b) => b.addEventListener('click', () => openPerson(b.dataset.member)));
  $$('[data-zone]', $('#plan')).forEach((b) => b.addEventListener('click', (ev) => { if (!ev.target.closest('[data-member]')) openDepartment(b.dataset.zone); }));
  $$('[data-open]', $('#plan')).forEach((b) => b.addEventListener('click', () => openBoard({ type: 'all' })));
}

function renderAll() {
  if (!ME) return;
  renderHeader();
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
  if (isAI(m)) {
    const deptTasks = S.tasks.filter((t) => t.departmentId === m.departmentId && t.status !== 'done');
    openDrawer(m.name + ' — ' + (m.title || 'مساعد ذكي'), 'مساعد ذكي · ' + (dept ? dept.name : ''), `
      <div class="person-head">${avatarChip(m, 56)}<div style="display:flex;flex-direction:column;gap:6px"><strong style="font-size:1rem">${esc(m.name)} — ${esc(m.title || 'مساعد ذكي')}</strong><div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge" style="border-color:#37d39b;color:#9df0cd">مساعد ذكي (AI)</span><span class="badge"><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${presenceColor(m.presence)}"></i> ${esc(DB.presenceOf(m.presence).label)}</span></div><span class="sub">${esc(m.title || '')} · مساعد ذكي بيشتغل جوه المكتب</span></div></div>
      <div class="section"><h4>بيساعد إزاي</h4><p class="note">${esc(m.aiNote || 'مساعد ذكي جوه المكتب: بيسجل وينظم شغل القسم، وبيقرأ المهام والتسليمات اللي بتتسجل هنا. ملوش أي وصول لواتساب أو إيميل أو أي حاجة برة التطبيق، ومش بينفذ أي حاجة لوحده — التنفيذ الفعلي بيتم برة التطبيق وبيتسجل هنا.')}</p></div>
      <div class="section"><h4>الشغل اللي بيمسكه</h4><div class="kv">${(m.responsibilities || []).map((r) => `<div class="kv-row">• ${esc(r)}</div>`).join('') || '<p class="empty">مفيش مسؤوليات مسجلة</p>'}</div></div>
      <div class="section"><h4>مهام قسمه المفتوحة (${deptTasks.length})</h4><div class="task-list">${deptTasks.length ? deptTasks.slice(0, 8).map(taskCard).join('') : '<p class="empty">مفيش مهام مفتوحة في القسم</p>'}</div>${deptTasks.length > 8 ? `<p class="note">وباقي ${deptTasks.length - 8} مهمة في لوحة القسم.</p>` : ''}</div>
      <div class="section"><h4>آخر تحديث</h4><p class="note">${esc((m.lastUpdate && m.lastUpdate.text) || 'مفيش تحديث')}<br><span class="sub">${esc(fmtDateTime((m.lastUpdate || {}).at))}</span></p></div>
      <div class="form-actions"><button type="button" class="btn gold" id="btnAssignToAI">إسناد مهمة جديدة للقسم</button></div>
    `, {
      after(root) {
        $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task)));
        const a = $('#btnAssignToAI', root);
        if (a) a.addEventListener('click', () => openTaskEditor(null, { departmentId: m.departmentId, assistantId: m.id }));
      },
    });
    return;
  }
  const canSetPresence = isOwner() || m.id === ME.id;
  const handoffs = S.handoffs.filter((h) => h.fromId === id || h.toId === id).slice(-4).reverse();
  const presenceBtns = DB.PRESENCE.map((p) => `<button type="button" data-presence="${p.id}" class="${m.presence === p.id ? 'on' : ''}" ${canSetPresence ? '' : 'disabled'}>${esc(p.label)}</button>`).join('');
  const taskRows = open.length ? open.map((t) => {
    const st = DB.statusOf(t.status); const due = dueInfo(t);
    return `<div class="task"><h5>${esc(t.title)}</h5><div class="meta"><span class="chip">${esc(t.project || '—')}</span><span class="chip" style="color:${st.color}">${esc(st.label)}</span>${due ? `<span class="chip ${due.cls}">${esc(due.label)} · ${esc(fmtDate(t.due))}</span>` : ''}</div><div class="task-actions"><button type="button" class="btn tiny" data-task="${t.id}">فتح المهمة</button></div></div>`;
  }).join('') : '<p class="empty">مفيش مهام مفتوحة على الشخص ده</p>';
  const handoffRows = handoffs.length ? handoffs.map((h) => {
    const f = memberById(h.fromId); const to = memberById(h.toId);
    return `<div class="tl-item"><div>${esc(f ? f.name : '؟')} سلّم لـ ${esc(to ? to.name : '؟')}</div><div>${esc(h.delivered)}</div><div class="when">${esc(fmtDateTime(h.at))}</div></div>`;
  }).join('') : '<p class="empty">مفيش تسليمات مسجلة</p>';

  openDrawer(m.name, `${m.title} · ${dept ? dept.name : 'بدون قسم'}`, `
    <div class="person-head">${avatarChip(m, 56)}<div style="display:flex;flex-direction:column;gap:6px"><strong style="font-size:1rem">${esc(m.name)}</strong><div style="display:flex;gap:6px;flex-wrap:wrap">${kindBadge(m)}<span class="badge"><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${presenceColor(m.presence)}"></i> ${esc(DB.presenceOf(m.presence).label)}</span></div><span class="sub">${esc(m.email || '')}</span></div></div>
    <div class="section"><h4>المسؤوليات</h4><div class="kv">${(m.responsibilities || []).map((r) => `<div class="kv-row">• ${esc(r)}</div>`).join('') || '<p class="empty">مفيش مسؤوليات مسجلة</p>'}</div></div>
    <div class="section"><h4>حالة التواجد (يدوية)</h4><div class="pres-select">${presenceBtns}</div></div>
    <div class="section"><h4>المهام الحالية (${open.length})</h4><div class="task-list">${taskRows}</div>${done.length ? `<p class="note">خلص ${done.length} مهمة قبل كده.</p>` : ''}</div>
    <div class="section"><h4>آخر تحديث</h4><p class="note">${esc((m.lastUpdate && m.lastUpdate.text) || 'مفيش تحديث')}<br><span class="sub">${esc(fmtDateTime((m.lastUpdate || {}).at))}</span></p></div>
    <div class="section"><h4>سجل التسليمات</h4><div class="timeline">${handoffRows}</div></div>
    <div class="form-actions">${isOwner() ? `<button type="button" class="btn gold" id="btnAssignTo">إسناد مهمة جديدة</button><button type="button" class="btn" id="btnEditMember">تعديل بيانات العضو</button>` : '<p class="note">التعديل متاح للمالك بس.</p>'}</div>
  `, {
    after(root) {
      $$('[data-presence]', root).forEach((b) => b.addEventListener('click', () => {
        m.presence = b.dataset.presence;
        m.lastUpdate = { text: `حالة التواجد: ${DB.presenceOf(m.presence).label}`, at: nowISO() };
        persist(); renderAll(); openPerson(m.id);
      }));
      $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task)));
      const a = $('#btnAssignTo', root);
      if (a) a.addEventListener('click', () => openTaskEditor(null, { ownerId: m.id, departmentId: m.departmentId }));
      const e = $('#btnEditMember', root);
      if (e) e.addEventListener('click', () => openMemberForm(m.id));
    },
  });
}

// ---------------- قسم ----------------
function openDepartment(deptId) {
  if (deptId === 'meeting') {
    const review = visibleTasks().filter((t) => t.status === 'review');
    openDrawer('غرفة الاجتماعات', 'المهام اللي مستنية مراجعة أو قرار', `<div class="section"><h4>بانتظار المراجعة (${review.length})</h4><div class="task-list">${review.length ? review.map((t) => taskCard(t)).join('') : '<p class="empty">مفيش حاجة مستنية مراجعة</p>'}</div></div>`, {
      after(root) { $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task))); },
    });
    return;
  }
  const dept = deptById(deptId);
  if (!dept) return;
  const people = S.members.filter((m) => m.departmentId === deptId);
  const tasks = visibleTasks().filter((t) => t.departmentId === deptId);
  openDrawer(dept.name, `قسم · ${people.length} موظف · ${tasks.filter((t) => t.status !== 'done').length} مهمة مفتوحة`, `
    <div class="section"><h4>الفريق</h4><div class="people-row">${people.map((p) => `<button type="button" class="person-chip" data-member="${p.id}"><span class="av" style="background:${p.color || '#4a86d8'}">${esc((p.name || '؟')[0])}</span><span>${esc(p.name)}</span><span class="pres" style="background:${presenceColor(p.presence)}"></span></button>`).join('') || '<p class="empty">مفيش أعضاء في القسم — دور شاغر</p>'}</div></div>
    ${DB.STATUSES.map((st) => { const list = tasks.filter((t) => t.status === st.id); return list.length ? `<div class="section"><h4 style="color:${st.color}">${esc(st.label)} (${list.length})</h4><div class="task-list">${list.map((t) => taskCard(t)).join('')}</div></div>` : ''; }).join('')}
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

// ---------------- مهام ----------------
function taskCard(t) {
  const o = memberById(t.ownerId); const d = deptById(t.departmentId); const st = DB.statusOf(t.status); const due = dueInfo(t);
  return `<div class="task"><h5>${esc(t.title)}${t.demo ? ' <span class="badge demo">تجريبي</span>' : ''}</h5>
    <div class="meta"><span class="chip">${esc(t.project || 'بدون مشروع')}</span><span class="chip" style="color:${st.color}">${esc(st.label)}</span>${o ? `<span class="chip">${esc(o.name)}</span>` : '<span class="chip">من غير مسؤول</span>'}${d ? `<span class="chip">${esc(d.name)}</span>` : ''}${(() => { const a = memberById(t.assistantId); return a ? `<span class="chip" style="color:#9df0cd">مساعد: ${esc(a.name)}</span>` : ''; })()}${due ? `<span class="chip ${due.cls}">${esc(due.label)} · ${esc(fmtDate(t.due))}</span>` : ''}</div>
    <div class="meta"><span>المخرَج المطلوب: ${esc(t.output || '—')}</span></div>
    ${t.needsOwner && t.status !== 'done' ? '<span class="badge">مستني قرار المالك</span>' : ''}
    <div class="task-actions"><button type="button" class="btn tiny" data-task="${t.id}">تفاصيل</button>${t.status !== 'done' ? `<button type="button" class="btn tiny" data-handoff="${t.id}">تسليم / نقل</button>` : ''}</div></div>`;
}
function openBoard(filter) {
  if (filter) boardFilter = filter;
  const base = visibleTasks();
  let list = base;
  if (boardFilter.type === 'department' && boardFilter.id) list = base.filter((t) => t.departmentId === boardFilter.id);
  if (boardFilter.type === 'mine') list = base.filter((t) => t.ownerId === ME.id);
  const cols = DB.STATUSES.map((st) => {
    const items = list.filter((t) => t.status === st.id);
    return `<div class="column"><h4><span style="width:10px;height:10px;border-radius:50%;display:inline-block;background:${st.color}"></span>${esc(st.label)}<span class="count">${items.length}</span></h4>${items.map(taskCard).join('') || '<p class="empty">فاضي</p>'}</div>`;
  }).join('');
  openDrawer('لوحة المهام', `${list.length} مهمة · ${isOwner() ? 'كل الشغل' : 'شغلك وقسمك'}`, `
    <div class="form-actions"><button type="button" class="btn tiny ${boardFilter.type === 'all' ? 'gold' : ''}" data-filter="all">كل الشغل</button><button type="button" class="btn tiny ${boardFilter.type === 'mine' ? 'gold' : ''}" data-filter="mine">مهامي</button>${isOwner() ? '<button type="button" class="btn gold" id="newTask">مهمة جديدة</button>' : ''}</div>
    <div class="kanban">${cols}</div>`, {
    after(root) {
      $$('[data-filter]', root).forEach((b) => b.addEventListener('click', () => openBoard({ type: b.dataset.filter })));
      $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task)));
      $$('[data-handoff]', root).forEach((b) => b.addEventListener('click', () => openHandoff(b.dataset.handoff)));
      const n = $('#newTask', root);
      if (n) n.addEventListener('click', () => openTaskEditor(null));
    },
  });
}

function openHandoff(taskId) {
  const t = S.tasks.find((x) => x.id === taskId);
  if (!t) return;
  const from = memberById(t.ownerId);
  const options = S.members.filter((m) => m.id !== t.ownerId).map((m) => `<option value="${m.id}">${esc(m.name)}${isAI(m) && m.title ? ' — ' + esc(m.title) : ''} — ${esc((deptById(m.departmentId) || {}).name || '')}</option>`).join('');
  openDrawer('تسليم مهمة', t.title, `
    <p class="note">التسليم بيسجل: مين سلّم، إيه اللي اتسلّم، ومين صاحب الخطوة الجاية.</p>
    <div class="field"><label>مين سلّمها</label><input value="${esc(from ? from.name : ME.name)}" readonly></div>
    <div class="field"><label>تسليم لـ</label><select id="hTo">${options}</select></div>
    <div class="field"><label>إيه اللي اتسلّم</label><textarea id="hDelivered">${esc(t.output || '')}</textarea></div>
    <div class="field"><label>الحالة الجديدة</label><select id="hStatus">${DB.STATUSES.map((s) => `<option value="${s.id}" ${s.id === (t.status === 'new' ? 'progress' : t.status === 'progress' ? 'review' : t.status) ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></div>
    <div class="form-actions"><button type="button" class="btn gold" id="hSave">سجّل التسليم</button><button type="button" class="btn" id="hCancel">إلغاء</button></div>
  `, {
    after(root) {
      $('#hCancel', root).addEventListener('click', () => openTaskEditor(t.id));
      $('#hSave', root).addEventListener('click', () => {
        const toId = $('#hTo', root).value;
        const delivered = $('#hDelivered', root).value.trim();
        const status = $('#hStatus', root).value;
        const to = memberById(toId);
        if (!to) return toast('اختر مين هيستلم');
        t.ownerId = toId; t.departmentId = to.departmentId; t.status = status; t.updated = nowISO();
        S.handoffs.push({ id: DB.uid('h'), taskId: t.id, fromId: from ? from.id : ME.id, toId, departmentId: to.departmentId, delivered: delivered || 'تسليم بدون وصف', at: nowISO(), demo: !!t.demo });
        to.lastUpdate = { text: `استلم مهمة: ${t.title}`, at: nowISO() };
        persist(); renderAll(); toast('اتسجل التسليم'); openTaskEditor(t.id);
      });
    },
  });
}

function openTaskEditor(taskId, preset = {}) {
  const isNew = !taskId;
  const t = isNew ? { id: DB.uid('t'), title: '', project: (S.projects[0] || {}).name || '', departmentId: preset.departmentId || (S.departments[0] || {}).id, ownerId: preset.ownerId || ME.id, due: todayISO(), status: 'new', priority: 'متوسطة', output: '', needsOwner: false } : S.tasks.find((x) => x.id === taskId);
  if (!t) return;
  const canEdit = isOwner() || t.ownerId === ME.id;
  const memberOptions = S.members.map((m) => `<option value="${m.id}" ${m.id === t.ownerId ? 'selected' : ''}>${esc(m.name)}${isAI(m) && m.title ? ' — ' + esc(m.title) : ''}</option>`).join('') + (t.ownerId ? '' : '<option value="">من غير مسؤول</option>');
  const projectOptions = S.projects.map((p) => `<option ${p.name === t.project ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  openDrawer(isNew ? 'مهمة جديدة' : 'تفاصيل المهمة', isNew ? 'إسناد شغل لفريق الوعد' : (t.project || ''), `
    <div class="field"><label>عنوان المهمة</label><input id="fTitle" value="${esc(t.title)}" ${canEdit ? '' : 'readonly'}></div>
    <div class="form-row"><div class="field"><label>المشروع</label><select id="fProject" ${canEdit ? '' : 'disabled'}>${projectOptions}</select></div><div class="field"><label>تاريخ الاستحقاق</label><input id="fDue" type="date" value="${esc(t.due)}" ${canEdit ? '' : 'readonly'}></div></div>
    <div class="form-row"><div class="field"><label>مسؤول التسليم</label><select id="fOwner" ${canEdit ? '' : 'disabled'}>${memberOptions}</select></div><div class="field"><label>القسم</label><select id="fDept" ${canEdit ? '' : 'disabled'}>${S.departments.map((d) => `<option value="${d.id}" ${d.id === t.departmentId ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div></div>
    <div class="form-row"><div class="field"><label>الحالة</label><select id="fStatus">${DB.STATUSES.map((s) => `<option value="${s.id}" ${s.id === t.status ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></div><div class="field"><label>الأولوية</label><select id="fPriority" ${canEdit ? '' : 'disabled'}>${['عالية', 'متوسطة', 'منخفضة'].map((p) => `<option ${p === t.priority ? 'selected' : ''}>${p}</option>`).join('')}</select></div></div>
    <div class="field"><label>المخرَج المطلوب</label><textarea id="fOutput" ${canEdit ? '' : 'readonly'}>${esc(t.output)}</textarea></div>
    <label class="check"><input type="checkbox" id="fNeedsOwner" ${t.needsOwner ? 'checked' : ''} ${isOwner() ? '' : 'disabled'}> محتاج قرار المالك</label>
    <div class="form-actions">${isNew || canEdit ? `<button type="button" class="btn gold" id="fSave">${isNew ? 'أضف المهمة' : 'احفظ'}</button>` : ''}${!isNew ? '<button type="button" class="btn" id="fHandoff">تسليم / نقل</button>' : ''}${!isNew && isOwner() ? '<button type="button" class="btn danger" id="fDelete">امسح المهمة</button>' : ''}<button type="button" class="btn ghost" id="fClose">رجوع</button></div>
    ${!isNew ? `<div class="section"><h4>سجل التسليمات</h4><div class="timeline">${S.handoffs.filter((h) => h.taskId === t.id).reverse().map((h) => { const f = memberById(h.fromId); const to = memberById(h.toId); return `<div class="tl-item"><div>${esc(f ? f.name : '؟')} → ${esc(to ? to.name : '؟')}</div><div>${esc(h.delivered)}</div><div class="when">${esc(fmtDateTime(h.at))}</div></div>`; }).join('') || '<p class="empty">مفيش تسليمات</p>'}</div></div>` : ''}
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
          title, project: $('#fProject', root).value, due: $('#fDue', root).value, ownerId,
          departmentId: owner ? owner.departmentId : $('#fDept', root).value,
          status: $('#fStatus', root).value, priority: $('#fPriority', root).value,
          output: $('#fOutput', root).value.trim(), needsOwner: $('#fNeedsOwner', root).checked, updated: nowISO(),
        });
        if (isNew) S.tasks.push(t);
        persist(); renderAll(); toast(isNew ? 'اتضافت المهمة' : 'اتحفظت'); openBoard();
      });
      const hb = $('#fHandoff', root); if (hb) hb.addEventListener('click', () => openHandoff(t.id));
      const del = $('#fDelete', root);
      if (del) del.addEventListener('click', () => {
        if (!confirm('تمسح المهمة؟')) return;
        S.tasks = S.tasks.filter((x) => x.id !== t.id);
        S.handoffs = S.handoffs.filter((h) => h.taskId !== t.id);
        persist(); renderAll(); toast('اتمسحت'); openBoard();
      });
    },
  });
}

// ---------------- النهاردة ----------------
const overdueCount = () => visibleTasks().filter((t) => t.status !== 'done' && t.due && daysBetween(t.due, todayISO()) < 0).length;
const todayCount = () => visibleTasks().filter((t) => t.status !== 'done' && t.due === todayISO()).length;
function openToday() {
  const tasks = visibleTasks();
  const block = (title, list, emptyMsg) => `<div class="section"><h4>${esc(title)} (${list.length})</h4><div class="task-list">${list.length ? list.map(taskCard).join('') : `<p class="empty">${esc(emptyMsg)}</p>`}</div></div>`;
  openDrawer('النهاردة', `${fmtDate(todayISO())} · ${isOwner() ? 'كل الشغل' : 'شغلك المسموح'}`, `
    ${block('متأخر', tasks.filter((t) => t.status !== 'done' && t.due && daysBetween(t.due, todayISO()) < 0), 'مفيش حاجة متأخرة')}
    ${block('مستحق النهاردة', tasks.filter((t) => t.status !== 'done' && t.due === todayISO()), 'مفيش حاجة مستحقة النهاردة')}
    ${block('مستني قرار المالك', tasks.filter((t) => t.status !== 'done' && t.needsOwner), 'مفيش حاجة مستنية قرار')}
    ${block('بانتظار المراجعة', tasks.filter((t) => t.status === 'review'), 'مفيش حاجة في المراجعة')}
    ${block('مفتوح بدون تاريخ استحقاق', tasks.filter((t) => t.status !== 'done' && !t.due), 'مفيش شغل مفتوح بدون تاريخ')}
    ${canSeeLeads() ? `
      <div class="section"><h4>عملاء مستنيين رد (${S.leads.filter((l) => l.waitingReply && leadIsOpen(l)).length})</h4><div class="task-list">${S.leads.filter((l) => l.waitingReply && leadIsOpen(l)).map(leadCard).join('') || '<p class="empty">مفيش عميل مستني رد</p>'}</div></div>
      <div class="section"><h4>متابعة عملاء النهاردة أو فاتت (${S.leads.filter((l) => leadIsOpen(l) && l.nextDate && l.nextDate <= todayISO()).length})</h4><div class="task-list">${S.leads.filter((l) => leadIsOpen(l) && l.nextDate && l.nextDate <= todayISO()).map(leadCard).join('') || '<p class="empty">مفيش متابعة مستحقة</p>'}</div></div>
    ` : ''}
  `, { after(root) { $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task))); $$('[data-handoff]', root).forEach((b) => b.addEventListener('click', () => openHandoff(b.dataset.handoff))); $$('[data-lead]', root).forEach((b) => b.addEventListener('click', () => openLeadForm(b.dataset.lead))); } });
}

// ---------------- المشاريع ----------------
function openProjects() {
  const cards = S.projects.map((p) => {
    const tasks = visibleTasks().filter((t) => t.project === p.name);
    const open = tasks.filter((t) => t.status !== 'done');
    const late = open.filter((t) => t.due && daysBetween(t.due, todayISO()) < 0).length;
    const color = p.status === 'شغال' ? '#3fae86' : p.status === 'متوقف' ? '#e2604a' : '#c9a227';
    return `<div class="task"><h5>${esc(p.name)}</h5>
      <div class="meta"><span class="chip" style="color:${color}">${esc(p.status || '—')}</span><span class="chip">${open.length} مهمة مفتوحة</span>${late ? `<span class="chip due-late">${late} متأخرة</span>` : ''}</div>
      ${p.note ? `<div class="meta"><span>${esc(p.note)}</span></div>` : ''}
      <div class="task-actions"><button type="button" class="btn tiny" data-project="${p.id}">تفاصيل المشروع</button></div></div>`;
  }).join('');
  openDrawer('المشاريع', `${S.projects.length} مشروع — حالة كل مشروع ومهامه المفتوحة`, `
    ${isOwner() ? '<div class="form-actions"><button type="button" class="btn gold" id="addProject">مشروع جديد</button></div>' : ''}
    <div class="task-list">${cards || '<p class="empty">مفيش مشاريع</p>'}</div>`, {
    after(root) {
      $$('[data-project]', root).forEach((b) => b.addEventListener('click', () => openProject(b.dataset.project)));
      const a = $('#addProject', root); if (a) a.addEventListener('click', () => openProjectForm(null));
    },
  });
}
function openProject(projectId) {
  const p = S.projects.find((x) => x.id === projectId);
  if (!p) return;
  const tasks = visibleTasks().filter((t) => t.project === p.name);
  openDrawer(p.name, `حالة المشروع: ${p.status || '—'} · ${tasks.filter((t) => t.status !== 'done').length} مهمة مفتوحة`, `
    ${p.note ? `<p class="note">${esc(p.note)}</p>` : ''}
    ${DB.STATUSES.map((st) => { const list = tasks.filter((t) => t.status === st.id); return list.length ? `<div class="section"><h4 style="color:${st.color}">${esc(st.label)} (${list.length})</h4><div class="task-list">${list.map(taskCard).join('')}</div></div>` : ''; }).join('')}
    ${tasks.length ? '' : '<p class="empty">مفيش مهام على المشروع ده</p>'}
    <div class="form-actions">${isOwner() ? `<button type="button" class="btn" id="editProject">تعديل المشروع</button><button type="button" class="btn gold" id="newTaskProj">مهمة على المشروع</button>` : ''}</div>
  `, {
    after(root) {
      $$('[data-task]', root).forEach((b) => b.addEventListener('click', () => openTaskEditor(b.dataset.task)));
      $$('[data-handoff]', root).forEach((b) => b.addEventListener('click', () => openHandoff(b.dataset.handoff)));
      const e = $('#editProject', root); if (e) e.addEventListener('click', () => openProjectForm(p.id));
      const n = $('#newTaskProj', root); if (n) n.addEventListener('click', () => { openTaskEditor(null); setTimeout(() => { const sel = $('#fProject'); if (sel) sel.value = p.name; }, 50); });
    },
  });
}
function openProjectForm(id) {
  const isNew = !id;
  const p = isNew ? { id: DB.uid('p'), name: '', status: DB.PROJECT_STATUS[0], note: '' } : S.projects.find((x) => x.id === id);
  openDrawer(isNew ? 'مشروع جديد' : 'تعديل مشروع', p.name || '', `
    <div class="field"><label>اسم المشروع</label><input id="pName" value="${esc(p.name)}"></div>
    <div class="field"><label>الحالة</label><select id="pStatus">${DB.PROJECT_STATUS.map((s) => `<option ${s === p.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
    <div class="field"><label>ملاحظة</label><textarea id="pNote">${esc(p.note || '')}</textarea></div>
    <div class="form-actions"><button type="button" class="btn gold" id="pSave">احفظ</button><button type="button" class="btn ghost" id="pBack">رجوع</button></div>
  `, {
    after(root) {
      $('#pBack', root).addEventListener('click', () => openProjects());
      $('#pSave', root).addEventListener('click', () => {
        const name = $('#pName', root).value.trim();
        if (!name) return toast('اكتب اسم المشروع');
        Object.assign(p, { name, status: $('#pStatus', root).value, note: $('#pNote', root).value.trim() });
        if (isNew) S.projects.push(p);
        persist(); renderAll(); toast('اتحفظ'); openProject(p.id);
      });
    },
  });
}

// ---------------- عملاء ----------------
const leadMoney = (v) => (v || v === 0) && Number(v) > 0 ? Number(v).toLocaleString('ar-EG') + ' جنيه' : '—';
const leadIsOpen = (l) => l.stage !== 'اتفقنا' && l.stage !== 'خسرناه';
function leadCard(l) {
  const late = l.nextDate && daysBetween(l.nextDate, todayISO()) < 0;
  const isToday = l.nextDate && l.nextDate === todayISO();
  return `<div class="task"><h5>${esc(l.name)}${l.demo ? ' <span class="badge demo">تجريبي</span>' : ''}</h5>
    <div class="meta"><span class="chip">${esc(l.stage)}</span>${l.company ? `<span class="chip">${esc(l.company)}</span>` : ''}${l.source ? `<span class="chip">${esc(l.source)}</span>` : ''}${l.waitingReply && leadIsOpen(l) ? '<span class="chip" style="color:#e2b04a">مستني رد</span>' : ''}</div>
    <div class="meta">${l.contact ? `<span class="chip">${esc(l.contact)}</span>` : ''}${l.service ? `<span class="chip">${esc(l.service)}</span>` : ''}<span class="chip">القيمة: ${esc(leadMoney(l.value))}</span></div>
    <div class="meta"><span class="chip">آخر تواصل: ${esc(fmtDate(l.lastContact))}</span><span class="chip ${late ? 'due-late' : isToday ? 'due-today' : ''}">${esc(l.nextStep || 'مفيش خطوة محددة')}${l.nextDate ? ' · ' + esc(fmtDate(l.nextDate)) : ''}</span></div>
    ${l.notes ? `<div class="meta"><span>${esc(l.notes)}</span></div>` : ''}
    <div class="task-actions"><button type="button" class="btn tiny" data-lead="${l.id}">تعديل</button><button type="button" class="btn tiny gold" data-quote-lead="${l.id}">اعمل عرض سعر</button><button type="button" class="btn tiny" data-contract-lead="${l.id}">اعمل عقد</button>${quoteOfLead(l.id) ? `<span class="chip">عرض: ${esc(quoteOfLead(l.id).number)}</span>` : ''}</div></div>`;
}
function quoteOfLead(leadId) { return (S.quotes || []).find((q) => q.leadId === leadId); }
function invoiceOfQuote(quoteId) { return (S.invoices || []).find((i) => i.quoteId === quoteId); }
function nextDocNumber(list, prefix) {
  const year = new Date().getFullYear();
  const nums = (list || []).map((x) => Number(String(x.number || '').split('-').pop()) || 0);
  const n = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${year}-${String(n).padStart(3, '0')}`;
}
function openLeads() {
  if (!canSeeLeads()) return openDrawer('العملاء المحتملون', 'مش مسموح', '<p class="note">الصفحة دي للمالك وقسم المبيعات بس.</p>');
  const stages = DB.LEAD_STAGES;
  const openValue = S.leads.filter(leadIsOpen).reduce((a, l) => a + (Number(l.value) || 0), 0);
  const won = S.leads.filter((l) => l.stage === 'اتفقنا');
  const wonValue = won.reduce((a, l) => a + (Number(l.value) || 0), 0);
  const chips = stages.map((st) => `<span class="chip">${esc(st)}: ${S.leads.filter((l) => l.stage === st).length}</span>`).join('');
  const grouped = stages.map((st) => {
    const list = S.leads.filter((l) => l.stage === st);
    if (!list.length) return '';
    return `<div class="section"><h4>${esc(st)} (${list.length})</h4><div class="task-list">${list.map(leadCard).join('')}</div></div>`;
  }).join('');
  openDrawer('العملاء المحتملون', `${S.leads.length} عميل · قمع المبيعات`, `
    <div class="section"><h4>ملخص القمع</h4>
      <div class="kv">
        <div class="kv-row">${chips}</div>
        <div class="kv-row">القيمة المتوقعة الإجمالية (بدون اللي خسرناه): <strong>${esc(leadMoney(openValue))}</strong></div>
        <div class="kv-row">اتفقنا مع ${won.length} عميل بقيمة <strong>${esc(leadMoney(wonValue))}</strong></div>
      </div>
      <div class="form-actions"><button type="button" class="btn gold" id="newLead">عميل جديد</button></div>
    </div>
    ${grouped || '<p class="empty">مفيش عملاء مسجلين</p>'}
  `, {
    after(root) {
      $$('[data-lead]', root).forEach((b) => b.addEventListener('click', () => openLeadForm(b.dataset.lead)));
      $$('[data-quote-lead]', root).forEach((b) => b.addEventListener('click', () => openQuoteForm(null, b.dataset.quoteLead)));
    $$('[data-contract-lead]', root).forEach((b) => b.addEventListener('click', () => openContractForm(null, b.dataset.contractLead)));
      const n = $('#newLead', root); if (n) n.addEventListener('click', () => openLeadForm(null));
    },
  });
}
function openLeadForm(id) {
  const isNew = !id;
  const l = isNew
    ? { id: DB.uid('l'), name: '', company: '', contact: '', stage: DB.LEAD_STAGES[0], source: '', service: '', value: '', lastContact: todayISO(), nextStep: '', nextDate: todayISO(), waitingReply: false, notes: '' }
    : S.leads.find((x) => x.id === id);
  const stageOpts = DB.LEAD_STAGES.map((st) => `<option ${st === l.stage ? 'selected' : ''}>${esc(st)}</option>`).join('');
  const sourceOpts = DB.LEAD_SOURCES.map((sc) => `<option ${sc === l.source ? 'selected' : ''}>${esc(sc)}</option>`).join('');
  openDrawer(isNew ? 'عميل محتمل جديد' : 'تعديل عميل', l.name || '', `
    <div class="form-row"><div class="field"><label>الاسم</label><input id="lName" value="${esc(l.name)}"></div><div class="field"><label>الشركة / النشاط</label><input id="lCompany" value="${esc(l.company || '')}"></div></div>
    <div class="form-row"><div class="field"><label>رقم أو إيميل</label><input id="lContact" value="${esc(l.contact || '')}"></div><div class="field"><label>المصدر</label><select id="lSource">${sourceOpts}</select></div></div>
    <div class="form-row"><div class="field"><label>المرحلة</label><select id="lStage">${stageOpts}</select></div><div class="field"><label>القيمة المتوقعة (جنيه)</label><input id="lValue" type="number" inputmode="numeric" value="${esc(String(l.value || ''))}"></div></div>
    <div class="field"><label>الخدمة اللي مهتم بيها</label><input id="lService" value="${esc(l.service || '')}"></div>
    <div class="form-row"><div class="field"><label>آخر تواصل</label><input id="lLast" type="date" value="${esc(l.lastContact)}"></div><div class="field"><label>تاريخ الخطوة الجاية</label><input id="lNextDate" type="date" value="${esc(l.nextDate)}"></div></div>
    <div class="field"><label>الخطوة الجاية</label><input id="lNextStep" value="${esc(l.nextStep)}"></div>
    <div class="field"><label><input id="lWaiting" type="checkbox" ${l.waitingReply ? 'checked' : ''}> مستني رد منه</label></div>
    <div class="field"><label>ملاحظات</label><textarea id="lNotes">${esc(l.notes || '')}</textarea></div>
    <div class="form-actions"><button type="button" class="btn gold" id="lSave">احفظ</button>${!isNew ? '<button type="button" class="btn danger" id="lDelete">امسح</button>' : ''}<button type="button" class="btn ghost" id="lClose">رجوع</button></div>
  `, {
    after(root) {
      $('#lClose', root).addEventListener('click', openLeads);
      $('#lSave', root).addEventListener('click', () => {
        const name = $('#lName', root).value.trim();
        if (!name) return toast('اكتب اسم العميل');
        Object.assign(l, {
          name,
          company: $('#lCompany', root).value.trim(),
          contact: $('#lContact', root).value.trim(),
          stage: $('#lStage', root).value,
          source: $('#lSource', root).value,
          service: $('#lService', root).value.trim(),
          value: $('#lValue', root).value,
          lastContact: $('#lLast', root).value,
          nextDate: $('#lNextDate', root).value,
          nextStep: $('#lNextStep', root).value.trim(),
          waitingReply: $('#lWaiting', root).checked,
          notes: $('#lNotes', root).value.trim(),
        });
        if (isNew) S.leads.push(l);
        persist(); renderAll(); toast('اتحفظ'); openLeads();
      });
      const d = $('#lDelete', root); if (d) d.addEventListener('click', () => { if (!confirm('تمسح العميل؟')) return; S.leads = S.leads.filter((x) => x.id !== l.id); persist(); renderAll(); openLeads(); });
    },
  });
}

// ---------------- عروض الأسعار والفواتير ----------------
const WAAD = { name: 'شركة الوعد', sub: 'إدارة الشركة', wallet: '01287218082', address: 'الشرقية، مصر', email: 'info@waadtech.com', site: 'waadtech.com', ownerTitle: 'المؤسس', lockup: 'assets/waad-lockup-light.svg' };
const money = (v) => (Number(v) || 0).toLocaleString('ar-EG') + ' جنيه';
const docTotal = (d) => (d.items || []).reduce((a, it) => a + (Number(it.price) || 0) * (Number(it.qty) || 1), 0);
function invoiceState(inv) {
  if (inv.status === 'مدفوعة') return { key: 'paid', label: 'مدفوعة' };
  if (inv.status === 'متأخرة') return { key: 'late', label: 'متأخرة' };
  if (inv.dueDate && inv.dueDate < todayISO()) return { key: 'late', label: 'متأخرة' };
  return { key: 'due', label: 'مستحقة' };
}
function docPrintHTML(d, kind) {
  const isQuote = kind === 'quote';
  const today = fmtDate(todayISO());
  const rows = (d.items || []).map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.desc)}</td><td>${esc(it.qty || 1)}</td><td>${esc(money(it.price))}</td><td>${esc(money((Number(it.price) || 0) * (Number(it.qty) || 1)))}</td></tr>`).join('');
  return `<div class="doc-print">
    <div class="doc-head">
      <div class="doc-brandbox"><img class="doc-lockup" src="${esc(WAAD.lockup)}" alt="شركة الوعد — AL WAAD TECHNOLOGY">
        <div class="doc-brand-sub">${esc(WAAD.address)} · ${esc(WAAD.email)} · ${esc(WAAD.site)}</div></div>
      <div class="doc-num"><div class="doc-kind">${isQuote ? 'عرض سعر' : 'فاتورة'}</div><div class="doc-no">${esc(d.number)}</div><div class="doc-date">${today}</div></div>
    </div>
    <div class="doc-parties">
      <div><div class="doc-label">العميل</div><div>${esc(d.clientName || '—')}</div><div class="doc-muted">${esc(d.company || '')}</div></div>
      <div><div class="doc-label">الخدمة</div><div>${esc(d.service || '—')}</div></div>
      ${isQuote ? '' : `<div><div class="doc-label">تاريخ الاستحقاق</div><div>${esc(fmtDate(d.dueDate))}</div></div><div><div class="doc-label">الحالة</div><div>${esc(invoiceState(d).label)}</div></div>`}
    </div>
    <table class="doc-table"><thead><tr><th>#</th><th>البند</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>${rows || '<tr><td colspan="5">مفيش بنود</td></tr>'}</tbody></table>
    <div class="doc-total">الإجمالي: <strong>${esc(money(docTotal(d)))}</strong></div>
    <div class="doc-notes">
      ${isQuote ? `<div><span class="doc-label">مدة التنفيذ:</span> ${esc(d.deliveryDays || '—')}</div><div><span class="doc-label">شروط الدفع:</span> ${esc(d.terms || '—')}</div>` : ''}
      <div><span class="doc-label">التحويل على المحفظة:</span> <strong>${esc(WAAD.wallet)}</strong> (فودافون كاش / إنستاباي)</div>
      ${d.notes ? `<div><span class="doc-label">ملاحظات:</span> ${esc(d.notes)}</div>` : ''}
    </div>
    <div class="doc-signs">
      <div class="doc-sign"><div class="doc-label">موظف الحسابات</div><div class="sign-line"></div><div class="sign-name">نور — محاسب</div><div class="sign-date">التاريخ: ${today}</div></div>
      <div class="doc-sign"><div class="doc-label">مدير الشركة</div><div class="sign-line"></div><div class="sign-name">فارس محمد — ${esc(WAAD.ownerTitle)}</div><div class="sign-date">التاريخ: ${today}</div></div>
    </div>
    <div class="doc-foot">${esc(WAAD.name)} — ${esc(WAAD.sub)} · ${esc(WAAD.address)} · ${esc(WAAD.email)} · ${esc(WAAD.site)} · محفظة التحصيل: ${esc(WAAD.wallet)} · مستند رقم ${esc(d.number)}</div>
  </div>`;
}
function previewDoc(root) {
  const doc = root.querySelector('.doc-print');
  if (!doc) return;
  const w = document.createElement('div');
  w.className = 'print-preview';
  w.innerHTML = `<div class="pp-bar"><button type="button" class="btn gold" id="ppPrint">اطبع / PDF</button><button type="button" class="btn ghost" id="ppClose">رجوع</button></div><div class="pp-sheet">${doc.outerHTML}</div>`;
  document.body.appendChild(w);
  w.querySelector('#ppClose').addEventListener('click', () => w.remove());
  w.querySelector('#ppPrint').addEventListener('click', () => window.print());
}
function openDocs() {
  if (!canSeeLeads()) return openDrawer('العروض والفواتير', 'مش مسموح', '<p class="note">الصفحة دي للمالك وقسم المبيعات بس.</p>');
  const invs = S.invoices || [];
  const sum = (k) => invs.filter((i) => invoiceState(i).key === k).reduce((a, i) => a + docTotal(i), 0);
  const quoteRows = (S.quotes || []).map((q) => `<div class="task"><h5>${esc(q.number)} · ${esc(q.clientName)}${q.demo ? ' <span class="badge demo">تجريبي</span>' : ''}</h5>
    <div class="meta"><span class="chip">${esc(q.service || '—')}</span><span class="chip">${esc(money(docTotal(q)))}</span><span class="chip">${esc(fmtDate(q.date))}</span>${invoiceOfQuote(q.id) ? `<span class="chip">فاتورة: ${esc(invoiceOfQuote(q.id).number)}</span>` : ''}</div>
    <div class="task-actions"><button type="button" class="btn tiny" data-open-quote="${q.id}">فتح</button></div></div>`).join('');
  const invRows = invs.map((i) => `<div class="task"><h5>${esc(i.number)} · ${esc(i.clientName)}${i.demo ? ' <span class="badge demo">تجريبي</span>' : ''}</h5>
    <div class="meta"><span class="chip">${esc(money(docTotal(i)))}</span><span class="chip">استحقاق: ${esc(fmtDate(i.dueDate))}</span><span class="chip ${invoiceState(i).key === 'late' ? 'due-late' : invoiceState(i).key === 'due' ? 'due-today' : ''}">${esc(invoiceState(i).label)}</span></div>
    <div class="task-actions"><button type="button" class="btn tiny" data-open-invoice="${i.id}">فتح</button></div></div>`).join('');
  openDrawer('العروض والفواتير', `${(S.quotes || []).length} عرض · ${invs.length} فاتورة · ${(S.contracts || []).length} اتفاقية`, `
    <div class="section"><h4>الملخص المالي</h4><div class="kv">
      <div class="kv-row">مستحقة: <strong>${esc(money(sum('due')))}</strong></div>
      <div class="kv-row">مدفوعة: <strong>${esc(money(sum('paid')))}</strong></div>
      <div class="kv-row">متأخرة: <strong>${esc(money(sum('late')))}</strong></div>
    </div></div>
    <div class="section"><h4>عروض الأسعار (${(S.quotes || []).length})</h4><div class="task-list">${quoteRows || '<p class="empty">مفيش عروض لسه — اعمل عرض من كارت العميل</p>'}</div></div>
    <div class="section"><h4>الفواتير (${invs.length})</h4><div class="task-list">${invRows || '<p class="empty">مفيش فواتير لسه</p>'}</div></div>
    <div class="section"><h4>العقود والورق الرسمي (${(S.contracts || []).length})</h4>
      <div class="form-actions"><button type="button" class="btn tiny gold" data-new-doc="contract">اتفاقية خدمة جديدة</button><button type="button" class="btn tiny" data-new-doc="nda">NDA</button><button type="button" class="btn tiny" data-new-doc="handover">محضر استلام</button></div>
      <div class="task-list">${(S.contracts || []).map((c) => `<div class="task"><h5>${esc(c.number)} · ${esc(c.clientName)}${c.demo ? ' <span class="badge demo">تجريبي</span>' : ''}</h5><div class="meta"><span class="chip">${esc((DOC_KINDS[docKindOf(c)] || {}).label || 'اتفاقية')}</span><span class="chip">${esc(c.project || '—')}</span><span class="chip">${esc(fmtDate(c.date))}</span></div><div class="task-actions"><button type="button" class="btn tiny" data-open-contract="${c.id}">فتح</button></div></div>`).join('') || '<p class="empty">مفيش مستندات لسه</p>'}</div></div>
  `, { wide: true,
    after(root) {
      $$('[data-open-quote]', root).forEach((b) => b.addEventListener('click', () => openQuoteView(b.dataset.openQuote)));
      $$('[data-open-invoice]', root).forEach((b) => b.addEventListener('click', () => openInvoiceView(b.dataset.openInvoice)));
      $$('[data-open-contract]', root).forEach((b) => b.addEventListener('click', () => openContractView(b.dataset.openContract)));
      $$('[data-new-doc]', root).forEach((b) => b.addEventListener('click', () => openContractForm(null, null, b.dataset.newDoc)));
    },
  });
}
function openQuoteForm(id, leadId) {
  const isNew = !id;
  const lead = S.leads.find((l) => l.id === leadId) || {};
  const q = isNew
    ? { id: DB.uid('q'), number: nextDocNumber(S.quotes, 'Q'), leadId: leadId || '', clientName: lead.name || '', company: lead.company || '', service: lead.service || '', items: [{ desc: lead.service || '', qty: 1, price: lead.value || '' }], deliveryDays: '14 يوم', terms: '50% مقدم و50% عند التسليم', notes: '', date: todayISO(), wallet: WAAD.wallet, demo: !!lead.demo }
    : S.quotes.find((x) => x.id === id);
  const itemRow = (it, i) => `<div class="form-row"><div class="field"><label>البند ${i + 1}</label><input data-item-desc="${i}" value="${esc(it.desc)}"></div><div class="field"><label>الكمية</label><input data-item-qty="${i}" type="number" value="${esc(String(it.qty || 1))}"></div><div class="field"><label>السعر</label><input data-item-price="${i}" type="number" value="${esc(String(it.price || ''))}"></div></div>`;
  openDrawer(isNew ? 'عرض سعر جديد' : 'تعديل عرض سعر', q.number, `
    <div class="form-row"><div class="field"><label>اسم العميل</label><input id="qClient" value="${esc(q.clientName)}"></div><div class="field"><label>الشركة / النشاط</label><input id="qCompany" value="${esc(q.company || '')}"></div></div>
    <div class="field"><label>الخدمة</label><input id="qService" value="${esc(q.service || '')}"></div>
    ${q.items.map(itemRow).join('')}
    <div class="form-actions"><button type="button" class="btn tiny" id="qAddItem">أضف بند</button></div>
    <div class="form-row"><div class="field"><label>مدة التنفيذ</label><input id="qDelivery" value="${esc(q.deliveryDays || '')}"></div><div class="field"><label>شروط الدفع</label><input id="qTerms" value="${esc(q.terms || '')}"></div></div>
    <div class="field"><label>ملاحظات</label><textarea id="qNotes">${esc(q.notes || '')}</textarea></div>
    <p class="note">رقم المحفظة للتحويل بيظهر في العرض تلقائي: ${esc(WAAD.wallet)}</p>
    <div class="form-actions"><button type="button" class="btn gold" id="qSave">احفظ وافتح العرض</button><button type="button" class="btn ghost" id="qClose">رجوع</button></div>
  `, {
    after(root) {
      $('#qClose', root).addEventListener('click', openDocs);
      $('#qAddItem', root).addEventListener('click', () => {
        const items = $$('[data-item-desc]', root).map((inp, i) => ({ desc: inp.value, qty: ($(`[data-item-qty="${i}"]`, root) || {}).value || 1, price: ($(`[data-item-price="${i}"]`, root) || {}).value || '' }));
        items.push({ desc: '', qty: 1, price: '' });
        Object.assign(q, { items });
        if (!S.quotes.some((x) => x.id === q.id)) S.quotes.push(q);
        persist(); openQuoteForm(q.id);
      });
      $('#qSave', root).addEventListener('click', () => {
        const items = $$('[data-item-desc]', root).map((inp, i) => ({ desc: inp.value.trim(), qty: Number(($(`[data-item-qty="${i}"]`, root) || {}).value) || 1, price: Number(($(`[data-item-price="${i}"]`, root) || {}).value) || 0 })).filter((it) => it.desc || it.price);
        Object.assign(q, { clientName: $('#qClient', root).value.trim(), company: $('#qCompany', root).value.trim(), service: $('#qService', root).value.trim(), items: items.length ? items : [{ desc: '', qty: 1, price: 0 }], deliveryDays: $('#qDelivery', root).value.trim(), terms: $('#qTerms', root).value.trim(), notes: $('#qNotes', root).value.trim(), wallet: WAAD.wallet });
        if (!q.clientName) return toast('اكتب اسم العميل');
        if (!S.quotes.some((x) => x.id === q.id)) S.quotes.push(q);
        persist(); renderAll(); toast('اتحفظ العرض ' + q.number); openQuoteView(q.id);
      });
    },
  });
}
function openQuoteView(id) {
  const q = (S.quotes || []).find((x) => x.id === id);
  if (!q) return openDocs();
  const inv = invoiceOfQuote(q.id);
  openDrawer('عرض سعر ' + q.number, `${q.clientName} · ${money(docTotal(q))}`, `
    ${docPrintHTML(q, 'quote')}
    <div class="form-actions">
      <button type="button" class="btn gold" id="qPrint">طباعة / PDF</button>
      <button type="button" class="btn" id="qPreview">معاينة الطباعة</button>
      ${inv ? `<button type="button" class="btn" data-open-invoice="${inv.id}">افتح الفاتورة ${esc(inv.number)}</button>` : `<button type="button" class="btn" id="qToInvoice">العميل وافق — حوّله لفاتورة</button>`}
      <button type="button" class="btn tiny" id="qEdit">تعديل العرض</button>
      <button type="button" class="btn ghost" id="qBack">رجوع</button>
    </div>
  `, { wide: true,
    after(root) {
      $('#qPrint', root).addEventListener('click', () => window.print());
      $('#qPreview', root).addEventListener('click', () => previewDoc(root));
      $('#qBack', root).addEventListener('click', openDocs);
      $('#qEdit', root).addEventListener('click', () => openQuoteForm(q.id));
      const openInv = $('[data-open-invoice]', root);
      if (openInv) openInv.addEventListener('click', () => openInvoiceView(openInv.dataset.openInvoice));
      const t = $('#qToInvoice', root);
      if (t) t.addEventListener('click', () => {
        const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
        const invoice = { id: DB.uid('inv'), number: nextDocNumber(S.invoices, 'INV'), quoteId: q.id, leadId: q.leadId || '', clientName: q.clientName, company: q.company || '', service: q.service || '', items: clone(q.items || []), date: todayISO(), dueDate: due, status: 'مستحقة', notes: q.notes || '', wallet: WAAD.wallet, demo: !!q.demo };
        S.invoices.push(invoice);
        const lead = S.leads.find((l) => l.id === q.leadId);
        if (lead) lead.stage = 'اتفقنا';
        persist(); renderAll(); toast('اتعملت الفاتورة ' + invoice.number); openInvoiceView(invoice.id);
      });
    },
  });
}
function openInvoiceView(id) {
  const inv = (S.invoices || []).find((x) => x.id === id);
  if (!inv) return openDocs();
  openDrawer('فاتورة ' + inv.number, `${inv.clientName} · ${invoiceState(inv).label}`, `
    ${docPrintHTML(inv, 'invoice')}
    <div class="form-row"><div class="field"><label>الحالة</label><select id="iStatus">${['مستحقة', 'مدفوعة', 'متأخرة'].map((st) => `<option ${st === inv.status ? 'selected' : ''}>${esc(st)}</option>`).join('')}</select></div><div class="field"><label>تاريخ الاستحقاق</label><input id="iDue" type="date" value="${esc(inv.dueDate)}"></div></div>
    <div class="form-actions">
      <button type="button" class="btn gold" id="iPrint">طباعة / PDF</button>
      <button type="button" class="btn" id="iPreview">معاينة الطباعة</button>
      <button type="button" class="btn" id="iSave">احفظ الحالة</button>
      <button type="button" class="btn ghost" id="iBack">رجوع</button>
    </div>
  `, { wide: true,
    after(root) {
      $('#iPrint', root).addEventListener('click', () => window.print());
      $('#iPreview', root).addEventListener('click', () => previewDoc(root));
      $('#iBack', root).addEventListener('click', openDocs);
      $('#iSave', root).addEventListener('click', () => { inv.status = $('#iStatus', root).value; inv.dueDate = $('#iDue', root).value; persist(); renderAll(); toast('اتحفظ'); openInvoiceView(inv.id); });
    },
  });
}

// ---------------- بروفايل الشركة والإيميل الرسمي ----------------
const PROFILE_DEFAULT = {
  tagline: 'بنبني تطبيقات ومواقع بتخلّص شغل وبتوفّر وقت.',
  about: 'شركة الوعد شركة برمجة متخصصة في تطبيقات الموبايل والمواقع وأنظمة الإدارة. بنشتغل مع الشركات والمدارس والعيادات والمشاريع الصغيرة، وبنسلّم شغل مكتوب وموثّق مع دعم بعد التسليم.',
  services: ['تطبيقات موبايل (Flutter) لأندرويد و iOS', 'مواقع ولوحات تحكم', 'أنظمة إدارة للشركات والمدارس والعيادات', 'دعم وصيانة وتطوير أنظمة موجودة'],
  why: ['تسليم بمواعيد مكتوبة في العرض', 'الكود ملكك بالكامل', 'دعم ٣ شهور بعد التسليم', 'تقرير أسبوعي بالتقدم'],
  phone: WAAD.wallet,
  email: WAAD.email,
  wallet: WAAD.wallet,
  hours: 'من السبت للخميس، ١٠ص — ٦م',
};
function profileData() {
  const p = S.profile || {};
  const arr = (v, d) => (Array.isArray(v) && v.length ? v : d);
  return { tagline: p.tagline || PROFILE_DEFAULT.tagline, about: p.about || PROFILE_DEFAULT.about, services: arr(p.services, PROFILE_DEFAULT.services), why: arr(p.why, PROFILE_DEFAULT.why), phone: p.phone || PROFILE_DEFAULT.phone, email: p.email || '', wallet: p.wallet || WAAD.wallet, hours: p.hours || PROFILE_DEFAULT.hours };
}
function profilePrintHTML(p) {
  return `<div class="doc-print">
    <div class="doc-head"><div class="doc-brandbox"><img class="doc-lockup" src="${esc(WAAD.lockup)}" alt="شركة الوعد — AL WAAD TECHNOLOGY"><div class="doc-brand-sub">${esc(WAAD.address)} · ${esc(WAAD.email)} · ${esc(WAAD.site)}</div></div>
      <div class="doc-num"><div class="doc-kind">بروفايل الشركة</div><div class="doc-date">${esc(fmtDate(todayISO()))}</div></div></div>
    <div class="doc-tagline">${esc(p.tagline)}</div>
    <div class="doc-parties"><div><div class="doc-label">مين إحنا</div><div>${esc(p.about)}</div></div></div>
    <div class="doc-label">خدماتنا</div>
    <ul class="doc-list">${p.services.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <div class="doc-label">ليه الوعد</div>
    <ul class="doc-list">${p.why.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <div class="doc-notes">
      <div><span class="doc-label">مواعيد العمل:</span> ${esc(p.hours)}</div>
      <div><span class="doc-label">تليفون / محفظة:</span> <strong>${esc(p.phone)}</strong></div>
      ${p.email ? `<div><span class="doc-label">إيميل:</span> ${esc(p.email)}</div>` : ''}
      <div><span class="doc-label">التحويل:</span> محفظة ${esc(p.wallet)} (فودافون كاش / إنستاباي)</div>
    </div>
    <div class="doc-foot">${esc(WAAD.name)} — ${esc(WAAD.sub)} · للتواصل: ${esc(p.phone)}</div>
  </div>`;
}
function emailTemplates(p) {
  const sign = `\n\n—\n${WAAD.name} · ${WAAD.sub}\nتليفون/محفظة: ${p.phone}${p.email ? '\nإيميل: ' + p.email : ''}\nالتحويل: محفظة ${p.wallet} (فودافون كاش / إنستاباي)`;
  return [
    { id: 'quote', label: 'إرسال عرض سعر', subject: 'عرض سعر من شركة الوعد', body: `السلام عليكم [اسم العميل]،\n\nمعاك [اسمك] من شركة الوعد. أرفقتلك عرض سعر للخدمة اللي اتكلمنا عنها.\nالعرض فيه البنود والسعر ومدة التنفيذ وشروط الدفع، وصالح ١٤ يوم من تاريخه.\n\nلو في أي بند محتاج تعديل قولي ونعدّله فوراً.${sign}` },
    { id: 'follow', label: 'متابعة عميل', subject: 'متابعة بخصوص العرض', body: `السلام عليكم [اسم العميل]،\n\nبتابع معاك بخصوص العرض اللي بعتّهولك. لو محتاج توضيح في أي بند أو تحب نعدّل حاجة، أنا موجود في أي وقت.\n\nولو مش مناسب دلوقتي، قولي وأنا أرجع أكلمك في الوقت اللي يناسبك.${sign}` },
    { id: 'invoice', label: 'إرسال فاتورة', subject: 'فاتورة من شركة الوعد', body: `السلام عليكم [اسم العميل]،\n\nمرفق الفاتورة [رقم الفاتورة] بمبلغ [المبلغ] جنيه، وتاريخ الاستحقاق [التاريخ].\nالتحويل على محفظة ${p.wallet} (فودافون كاش / إنستاباي)، وبعد التحويل ابعتلي صورة التحويل وأنا أبعتلك إيصال الاستلام.${sign}` },
    { id: 'welcome', label: 'ترحيب بعميل جديد', subject: 'أهلاً بيك في شركة الوعد', body: `السلام عليكم [اسم العميل]،\n\nأهلاً بيك في شركة الوعد. اتفقنا على [اسم المشروع]، ودي خطوات الشغل:\n١) نأكد البنود والعرض الموقّع.\n٢) نبدأ التنفيذ وتبعتلك تحديث أسبوعي بالتقدم.\n٣) نسلم ونشرحلك كل حاجة، وبعدها ٣ شهور دعم.\n\nأي استفسار أنا موجود.${sign}` },
  ];
}
function openProfile() {
  const p = profileData();
  const tpl = emailTemplates(p).map((t) => `<div class="task"><h5>${esc(t.label)}</h5><div class="meta"><span class="chip">${esc(t.subject)}</span></div>
    <pre class="tpl-body">${esc(t.body)}</pre>
    <div class="task-actions"><button type="button" class="btn tiny" data-copy-tpl="${t.id}">انسخ الإيميل</button><a class="btn tiny" href="mailto:?subject=${encodeURIComponent(t.subject)}&body=${encodeURIComponent(t.body)}">افتح في بريدك</a></div></div>`).join('');
  openDrawer('بروفايل الشركة والإيميل', 'البروفايل اللي بيتبعت للعملاء + قوالب إيميل رسمية', `
    ${profilePrintHTML(p)}
    <div class="form-actions">${isOwner() ? `<button type="button" class="btn gold" id="pEdit">تعديل البروفايل</button>` : ''}<button type="button" class="btn" id="pPrint">طباعة / PDF</button></div>
    <div class="section"><h4>قوالب الإيميل الرسمية</h4><p class="note">التطبيق بجهّز الإيميل وبيحطه في بريدك، ومابيبعتش حاجة لوحده. بدّل [اسم العميل] و[المبلغ] قبل الإرسال.</p>
      <div class="task-list">${tpl}</div></div>
  `, { wide: true, after(root) {
    const pr = $('#pPrint', root); if (pr) pr.addEventListener('click', () => window.print());
    const ed = $('#pEdit', root); if (ed) ed.addEventListener('click', openProfileForm);
    $$('[data-copy-tpl]', root).forEach((b) => b.addEventListener('click', async () => {
      const t = emailTemplates(profileData()).find((x) => x.id === b.dataset.copyTpl);
      try { await navigator.clipboard.writeText(t.body); toast('اتنسخ الإيميل — الصقه في بريدك'); } catch (e) { toast('المتصفح منع النسخ، حدد النص وانسخه يدوي'); }
    }));
  } });
}
function openProfileForm() {
  const p = profileData();
  openDrawer('تعديل بروفايل الشركة', 'الحفظ بيظهر لكل الفريق وللعملاء في الطباعة', `
    <div class="field"><label>جملة تعريفية قصيرة</label><input id="pfTag" value="${esc(p.tagline)}"></div>
    <div class="field"><label>مين إحنا</label><textarea id="pfAbout" rows="4">${esc(p.about)}</textarea></div>
    <div class="field"><label>الخدمات (كل خدمة في سطر)</label><textarea id="pfServices" rows="5">${esc(p.services.join('\n'))}</textarea></div>
    <div class="field"><label>ليه الوعد (كل ميزة في سطر)</label><textarea id="pfWhy" rows="5">${esc(p.why.join('\n'))}</textarea></div>
    <div class="form-row"><div class="field"><label>تليفون</label><input id="pfPhone" value="${esc(p.phone)}"></div><div class="field"><label>إيميل رسمي (لو في)</label><input id="pfEmail" value="${esc(p.email)}"></div></div>
    <div class="form-row"><div class="field"><label>محفظة التحصيل</label><input id="pfWallet" value="${esc(p.wallet)}"></div><div class="field"><label>مواعيد العمل</label><input id="pfHours" value="${esc(p.hours)}"></div></div>
    <div class="form-actions"><button type="button" class="btn gold" id="pfSave">احفظ</button><button type="button" class="btn ghost" id="pfBack">رجوع</button></div>
  `, { after(root) {
    $('#pfBack', root).addEventListener('click', openProfile);
    $('#pfSave', root).addEventListener('click', async () => {
      const lines = (id) => $(id, root).value.split('\n').map((x) => x.trim()).filter(Boolean);
      const next = { tagline: $('#pfTag', root).value.trim(), about: $('#pfAbout', root).value.trim(), services: lines('#pfServices'), why: lines('#pfWhy'), phone: $('#pfPhone', root).value.trim(), email: $('#pfEmail', root).value.trim(), wallet: $('#pfWallet', root).value.trim(), hours: $('#pfHours', root).value.trim(), updatedAt: new Date().toISOString() };
      try { await DB.saveProfile(next); S.profile = next; toast('اتحفظ البروفايل'); openProfile(); }
      catch (e) { toast('الحفظ فشل: ' + (e.code || e.message || '')); }
    });
  } });
}

// ---------------- العقود والورق القانوني ----------------
const DOC_KINDS = {
  contract: { label: 'اتفاقية خدمة', prefix: 'C', sections: [
    { key: 'parties', title: '١) أطراف الاتفاقية', hint: 'الطرف الأول: شركة الوعد — المؤسس: فارس محمد — الشرقية، مصر — info@waadtech.com.\nالطرف الثاني: [اسم العميل] — [الشركة] — [العنوان] — [رقم الهوية / السجل التجاري].' },
    { key: 'scope', title: '٢) نطاق العمل', hint: 'اكتب البنود اللي هتتسلّم بالتفصيل، وأي حاجة خارج النطاق.' },
    { key: 'duration', title: '٣) المدة والجدول الزمني', hint: 'تاريخ البداية، تاريخ التسليم المتوقع، والمراحل.' },
    { key: 'price', title: '٤) المقابل المالي والدفعة المقدمة', hint: 'المبلغ الإجمالي: ______ جنيه.\nالدفعة المقدمة: ______ جنيه (نسبة ______%).\nالباقي عند التسليم. التحويل على محفظة 01287218082 (فودافون كاش / إنستاباي).' },
    { key: 'delivery', title: '٥) التسليم والاستلام', hint: 'شكل التسليم، مدة المراجعة، وإيه اللي يعتبر قبول.' },
    { key: 'support', title: '٦) الدعم والصيانة', hint: 'مدة الدعم بعد التسليم، وإيه اللي داخل فيه.' },
    { key: 'ip', title: '٧) الملكية الفكرية', hint: 'الكود والحقوق بتنتقل إمتى، والأصول اللي بتفضل مع الطرف الأول.' },
    { key: 'confidentiality', title: '٨) السرية', hint: 'إيه اللي يعتبر سري ومدة الالتزام.' },
    { key: 'termination', title: '٩) الإنهاء', hint: 'شروط الإنهاء، إشعار كام يوم، وتسوية المستحق.' },
    { key: 'general', title: '١٠) أحكام عامة', hint: 'التعديلات بالكتابة، القانون الواجب التطبيق، وتسوية الخلافات.' },
  ] },
  nda: { label: 'اتفاقية عدم إفصاح', prefix: 'NDA', sections: [
    { key: 'parties', title: '١) أطراف الاتفاقية', hint: 'الطرف الأول: شركة الوعد — فارس محمد — الشرقية، مصر — info@waadtech.com.\nالطرف الثاني: [الاسم] — [الشركة] — [العنوان].' },
    { key: 'definition', title: '٢) تعريف المعلومات السرية', hint: 'أي معلومات فنية أو تجارية أو مالية بيتبادلها الطرفين، مكتوبة أو شفهية أو إلكترونية.' },
    { key: 'obligations', title: '٣) التزامات الطرف المستلم', hint: 'استخدام المعلومات لأغراض المشروع بس، ومنع الإفصاح لأي طرف تالت بدون موافقة مكتوبة.' },
    { key: 'exceptions', title: '٤) الاستثناءات', hint: 'المعلومات العامة، أو اللي الطرف كان عارفها قبل كده، أو اللي القانون بيلزمه بالإفصاح عنها.' },
    { key: 'term', title: '٥) مدة الالتزام', hint: 'مدة الاتفاقية: ______ (سنة / سنتين) من تاريخ التوقيع.' },
    { key: 'return', title: '٦) إرجاع أو إتلاف المعلومات', hint: 'بناءً على طلب كتابي، الطرف المستلم بيرجّع أو بيمسح المعلومات.' },
    { key: 'general', title: '٧) أحكام عامة', hint: 'الاتفاقية بتحل محل أي اتفاقات سابقة، والتعديل بالكتابة.' },
  ] },
  handover: { label: 'محضر استلام', prefix: 'H', sections: [
    { key: 'project', title: '١) بيانات المشروع', hint: 'اسم المشروع، رقم الاتفاقية/العرض، تاريخ التسليم.' },
    { key: 'delivered', title: '٢) اللي اتسلّم', hint: 'قايمة المخرجات: ملفات، كود، حسابات، تدريب، مستندات.' },
    { key: 'open', title: '٣) اللي لسه مفتوح', hint: 'أي ملاحظات أو تعديلات مؤجلة متفق عليها.' },
    { key: 'support', title: '٤) الدعم بعد التسليم', hint: 'مدة الدعم: ______ — وإيه اللي داخل فيه.' },
    { key: 'acceptance', title: '٥) إقرار الاستلام', hint: 'الطرف الثاني بيقر إن اللي اتسلّم مطابق لنطاق العمل المتفق عليه.' },
  ] },
};
function docKindOf(c) { return DOC_KINDS[c && c.kind] ? c.kind : 'contract'; }
function sectionsOf(kind) { return DOC_KINDS[kind].sections; }
function openContractForm(id, leadId, kind) {
  const isNew = !id;
  const lead = S.leads.find((l) => l.id === leadId) || {};
  const base = isNew
    ? { id: DB.uid('c'), kind: kind || 'contract', number: nextDocNumber(S.contracts.filter((x) => (x.kind || 'contract') === (kind || 'contract')), DOC_KINDS[kind || 'contract'].prefix), leadId: leadId || '', clientName: lead.name || '', company: lead.company || '', project: lead.service || '', sections: {}, date: todayISO(), demo: !!lead.demo }
    : S.contracts.find((x) => x.id === id);
  if (!base) return openDocs();
  const k = docKindOf(base);
  const secs = base.sections || {};
  openDrawer((isNew ? 'جديد: ' : 'تعديل: ') + DOC_KINDS[k].label, base.number, `
    <div class="form-row"><div class="field"><label>اسم العميل</label><input id="cClient" value="${esc(base.clientName)}"></div><div class="field"><label>الشركة</label><input id="cCompany" value="${esc(base.company || '')}"></div></div>
    <div class="field"><label>المشروع / الخدمة</label><input id="cProject" value="${esc(base.project || '')}"></div>
    <p class="note">كل بند فاضي بيتطبع كسطر منقّط تملا فيه بإيدك. مفيش مبالغ أو شروط محطوطة من عندنا.</p>
    ${sectionsOf(k).map((s) => `<div class="field"><label>${esc(s.title)}</label><textarea id="c-${s.key}" rows="3" placeholder="${esc(s.hint)}">${esc(secs[s.key] || '')}</textarea></div>`).join('')}
    <div class="form-actions"><button type="button" class="btn gold" id="cSave">احفظ وافتح المستند</button><button type="button" class="btn ghost" id="cBack">رجوع</button></div>
  `, { wide: true, after(root) {
    $('#cBack', root).addEventListener('click', openDocs);
    $('#cSave', root).addEventListener('click', () => {
      const sections = {};
      sectionsOf(k).forEach((s) => { sections[s.key] = $('#c-' + s.key, root).value.trim(); });
      Object.assign(base, { clientName: $('#cClient', root).value.trim(), company: $('#cCompany', root).value.trim(), project: $('#cProject', root).value.trim(), sections, kind: k });
      if (!base.clientName) return toast('اكتب اسم العميل');
      if (!S.contracts.some((x) => x.id === base.id)) S.contracts.push(base);
      persist(); renderAll(); toast('اتحفظ: ' + base.number); openContractView(base.id);
    });
  } });
}
function contractPrintHTML(c) {
  const k = docKindOf(c);
  const secs = c.sections || {};
  const today = fmtDate(todayISO());
  const isHandover = k === 'handover';
  const body = sectionsOf(k).map((s) => `<div class="doc-clause"><div class="doc-clause-h">${esc(s.title)}</div>${secs[s.key] ? `<div class="doc-clause-b">${esc(secs[s.key]).replace(/\n/g, '<br>')}</div>` : '<div class="doc-blank"></div>'}</div>`).join('');
  return `<div class="doc-print">
    <div class="doc-head">
      <div class="doc-brandbox"><img class="doc-lockup" src="${esc(WAAD.lockup)}" alt="شركة الوعد — AL WAAD TECHNOLOGY">
        <div class="doc-brand-sub">${esc(WAAD.address)} · ${esc(WAAD.email)} · ${esc(WAAD.site)}</div></div>
      <div class="doc-num"><div class="doc-kind">${esc(DOC_KINDS[k].label)}</div><div class="doc-no">${esc(c.number)}</div><div class="doc-date">${today}</div></div>
    </div>
    <div class="doc-parties">
      <div><div class="doc-label">العميل</div><div>${esc(c.clientName || '—')}</div><div class="doc-muted">${esc(c.company || '')}</div></div>
      <div><div class="doc-label">المشروع</div><div>${esc(c.project || '—')}</div></div>
    </div>
    ${body}
    <div class="doc-signs">
      <div class="doc-sign"><div class="doc-label">${isHandover ? 'مُسلِّم' : 'الطرف الأول'}</div><div class="sign-line"></div><div class="sign-name">فارس محمد — ${esc(WAAD.ownerTitle)}</div><div class="sign-date">التاريخ: ${today}</div></div>
      <div class="doc-sign"><div class="doc-label">${isHandover ? 'مُستلِم' : 'الطرف الثاني'}</div><div class="sign-line"></div><div class="sign-name">${esc(c.clientName || 'الاسم: ____________')}</div><div class="sign-date">التاريخ: ____________</div></div>
    </div>
    <div class="doc-foot">${esc(WAAD.name)} — ${esc(WAAD.sub)} · ${esc(WAAD.address)} · ${esc(WAAD.email)} · ${esc(WAAD.site)} · محفظة التحصيل: ${esc(WAAD.wallet)} · مستند رقم ${esc(c.number)}</div>
  </div>`;
}
function openContractView(id) {
  const c = (S.contracts || []).find((x) => x.id === id);
  if (!c) return openDocs();
  const k = docKindOf(c);
  openDrawer(DOC_KINDS[k].label + ' ' + c.number, `${c.clientName} · ${c.project || ''}`, `
    ${contractPrintHTML(c)}
    <div class="form-actions">
      <button type="button" class="btn gold" id="cPrint">طباعة / PDF</button>
      <button type="button" class="btn" id="cPreview">معاينة الطباعة</button>
      <button type="button" class="btn tiny" id="cEdit">تعديل</button>
      <button type="button" class="btn ghost" id="cBack2">رجوع</button>
    </div>
  `, { wide: true, after(root) {
    $('#cPrint', root).addEventListener('click', () => window.print());
    $('#cPreview', root).addEventListener('click', () => previewDoc(root));
    $('#cEdit', root).addEventListener('click', () => openContractForm(c.id));
    $('#cBack2', root).addEventListener('click', openDocs);
  } });
}

// ---------------- تقرير الأسبوع ----------------
function openWeek() {
  const today = todayISO();
  const start = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const tasks = S.tasks || [];
  const open = tasks.filter((t) => t.status !== 'done');
  const overdue = open.filter((t) => t.due && t.due < today);
  const thisWeek = open.filter((t) => t.due && t.due >= start && t.due <= today);
  const nextWeek = open.filter((t) => t.due && t.due > today && t.due <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const done = tasks.filter((t) => t.status === 'done');
  const byOwner = S.members.map((m) => ({ m, n: open.filter((t) => t.ownerId === m.id).length, late: overdue.filter((t) => t.ownerId === m.id).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  const stages = ['جديد', 'كلمناه', 'عرض سعر', 'اتفقنا', 'مرفوض'];
  const leadsOpen = (S.leads || []).filter((l) => l.stage !== 'مرفوض' && l.stage !== 'اتفقنا');
  const invs = S.invoices || [];
  const sum = (k) => invs.filter((i) => invoiceState(i).key === k).reduce((a, i) => a + docTotal(i), 0);
  const quotes = (S.quotes || []);
  openDrawer('تقرير الأسبوع', `${fmtDate(start)} — ${fmtDate(today)}`, `
    <div class="doc-print">
      <div class="doc-head">
        <div class="doc-brandbox"><img class="doc-lockup" src="${esc(WAAD.lockup)}" alt="شركة الوعد — AL WAAD TECHNOLOGY">
          <div class="doc-brand-sub">${esc(WAAD.address)} · ${esc(WAAD.email)} · ${esc(WAAD.site)}</div></div>
        <div class="doc-num"><div class="doc-kind">تقرير أسبوعي</div><div class="doc-date">${fmtDate(start)} — ${fmtDate(today)}</div></div>
      </div>
      <div class="doc-label">المهام</div>
      <table class="doc-table"><tbody>
        <tr><td>مهام مفتوحة</td><td>${open.length}</td><td>مهام خلصت</td><td>${done.length}</td></tr>
        <tr><td>متأخرة عن الاستحقاق</td><td>${overdue.length}</td><td>مستحقة خلال الأسبوع الجاي</td><td>${nextWeek.length}</td></tr>
      </tbody></table>
      <div class="doc-label">توزيع المهام المفتوحة على المسؤولين</div>
      <table class="doc-table"><thead><tr><th>المسؤول</th><th>مهام مفتوحة</th><th>منها متأخرة</th></tr></thead><tbody>
        ${byOwner.map((x) => `<tr><td>${esc(x.m.name)}${x.m.title ? ' — ' + esc(x.m.title) : ''}</td><td>${x.n}</td><td>${x.late}</td></tr>`).join('') || '<tr><td colspan="3">مفيش مهام</td></tr>'}
      </tbody></table>
      <div class="doc-label">العملاء</div>
      <table class="doc-table"><tbody>
        ${stages.map((st) => `<tr><td>${esc(st)}</td><td>${(S.leads || []).filter((l) => l.stage === st).length}</td></tr>`).join('')}
        <tr><td>فرص مفتوحة (قيمة)</td><td>${esc(money(leadsOpen.reduce((a, l) => a + (Number(l.value) || 0), 0)))}</td></tr>
      </tbody></table>
      <div class="doc-label">الفلوس</div>
      <table class="doc-table"><tbody>
        <tr><td>عروض أسعار</td><td>${quotes.length} · ${esc(money(quotes.reduce((a, q) => a + docTotal(q), 0)))}</td></tr>
        <tr><td>فواتير مستحقة</td><td>${esc(money(sum('due')))}</td></tr>
        <tr><td>فواتير مدفوعة</td><td>${esc(money(sum('paid')))}</td></tr>
        <tr><td>فواتير متأخرة</td><td>${esc(money(sum('late')))}</td></tr>
        <tr><td>اتفاقيات</td><td>${(S.contracts || []).length}</td></tr>
      </tbody></table>
      ${overdue.length ? `<div class="doc-label">أقرب مهام متأخرة</div><ul class="doc-list">${overdue.slice(0, 8).map((t) => `<li>${esc(t.title)} — ${esc((memberById(t.ownerId) || {}).name || 'من غير مسؤول')} · ${esc(fmtDate(t.due))}</li>`).join('')}</ul>` : ''}
      <div class="doc-foot">${esc(WAAD.name)} — ${esc(WAAD.sub)} · ${esc(WAAD.email)} · ${esc(WAAD.site)} · التقرير محسوب من بيانات المكتب لحظة الطباعة</div>
    </div>
    <div class="form-actions"><button type="button" class="btn gold" id="wPrint">طباعة / PDF</button></div>
  `, { wide: true, after(root) { $('#wPrint', root).addEventListener('click', () => window.print()); } });
}

// ---------------- الإعدادات ----------------
function openSettings() {
  if (!isOwner()) return openDrawer('الإعدادات', 'للمالك بس', '<p class="note">إدارة الفريق والأقسام والمشاريع والصلاحيات متاحة للمالك.</p>');
  const staff = S.members.slice().sort((a, b) => (isAI(a) ? 1 : 0) - (isAI(b) ? 1 : 0)).map((m) => {
    const d = deptById(m.departmentId);
    const aiBadge = isAI(m) ? ' <i class="ai-badge">AI</i>' : '';
    const sub = isAI(m) ? `${esc(m.title || 'مساعد ذكي')} · ${esc(d ? d.name : 'بدون قسم')} · بيسجل وينظم شغل القسم` : `${esc(m.email || '')} · ${esc(d ? d.name : 'بدون قسم')}`;
    const actions = isAI(m)
      ? `<button type="button" class="btn tiny" data-ai-card="${m.id}">الكارت</button><button type="button" class="btn tiny danger" data-del-ai="${m.id}">مسح</button>`
      : (m.isOwner ? '' : `<button type="button" class="btn tiny" data-edit-member="${m.id}">تعديل</button><button type="button" class="btn tiny danger" data-del-member="${m.id}">مسح</button>`);
    return `<div class="list-row"><span style="width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:${m.color || '#4a86d8'};color:#08150f;font-weight:700">${esc((m.name || '؟')[0])}</span><div class="grow"><div>${esc(m.name)}${isAI(m) && m.title ? ' — ' + esc(m.title) : ''}${aiBadge} ${m.isOwner ? '· المالك' : ''}</div><div class="sub">${sub}</div></div><div class="row-actions">${actions}</div></div>`;
  }).join('');
  const invites = S.invites.map((i) => `<div class="list-row"><div class="grow"><div>${esc(i.email)}</div><div class="sub">دعوة · ${esc(i.name || 'بدون اسم')} · ${esc((deptById(i.departmentId) || {}).name || '')}</div></div><div class="row-actions"><button type="button" class="btn tiny" data-copy-invite="${esc(i.email)}">انسخ اللينك</button><button type="button" class="btn tiny danger" data-del-invite="${esc(i.email)}">مسح</button></div></div>`).join('');
  const depts = S.departments.map((d) => `<div class="list-row"><span class="dot" style="width:12px;height:12px;border-radius:50%;background:${d.color}"></span><div class="grow"><div>${esc(d.name)}</div><div class="sub">${S.members.filter((m) => m.departmentId === d.id).length} موظف</div></div><div class="row-actions"><button type="button" class="btn tiny" data-edit-dept="${d.id}">تعديل</button></div></div>`).join('');
  const projects = S.projects.map((p) => `<div class="list-row"><div class="grow"><div>${esc(p.name)}</div><div class="sub">${esc(p.status || '')} · ${S.tasks.filter((t) => t.project === p.name && t.status !== 'done').length} مهمة مفتوحة</div></div><div class="row-actions"><button type="button" class="btn tiny" data-edit-project="${p.id}">تعديل</button></div></div>`).join('');
  const integrations = [['Firebase Auth', 'مفعّل — تسجيل دخول حقيقي بإيميل وباسورد'], ['Firestore', 'مفعّل — البيانات والقواعد في السحابة'], ['واتساب', 'غير متصل — مفيش رسائل بتتبعت'], ['Google Calendar', 'غير متصل'], ['GitHub', 'غير متصل — مفيش نشر من التطبيق']]
    .map(([n, s]) => `<div class="integration"><span class="badge ${s.includes('مفعّل') ? 'emp' : 'off'}">${s.includes('مفعّل') ? 'مفعّل' : 'غير متصل'}</span><div class="grow"><div>${esc(n)}</div><div class="sub">${esc(s)}</div></div><button type="button" class="btn tiny" disabled>${s.includes('مفعّل') ? 'شغال' : 'ربط'}</button></div>`).join('');

  openDrawer('الإعدادات', 'الفريق · الدعوات · الأقسام · المشاريع · التوزيع · الصلاحيات', `
    <div class="section"><h4>الفريق (${S.members.length} موظف)</h4><div class="task-list">${staff || '<p class="empty">مفيش موظفين لسه</p>'}</div>
      <div class="form-actions"><button type="button" class="btn danger" id="removeAllAI">وقف وامسح كل المساعدين</button></div>
      <p class="note">المساعدين دول موظفين في الهيكل ببادج AI: مساعد ذكي بيشتغل جوه المكتب — بيسجل وينظم شغل قسمه، وملوش أي وصول لواتساب أو إيميل أو أي حاجة برة التطبيق، ومش بينفذ حاجة لوحده.</p>
    </div>
    <div class="section"><h4>دعوات مفتوحة (${S.invites.length})</h4>
      <div class="task-list">${invites || '<p class="empty">مفيش دعوات</p>'}</div>
      <div class="form-actions"><button type="button" class="btn gold" id="addInvite">ادعُ عضو بإيميل</button></div>
      <p class="note">اللي بتعمله: بتضيف الإيميل هنا → العضو يفتح نفس لينك التطبيق → «إنشاء حساب» بنفس الإيميل → يحدد باسورده بنفسه. مفيش باسورد بيتبعت في أي مكان.</p>
    </div>
    <div class="section"><h4>الأقسام (${S.departments.length})</h4><div class="task-list">${depts}</div><div class="form-actions"><button type="button" class="btn" id="addDept">أضف قسم</button></div></div>
    <div class="section"><h4>المشاريع (${S.projects.length})</h4><div class="task-list">${projects}</div><div class="form-actions"><button type="button" class="btn" id="addProject2">أضف مشروع</button></div></div>
    <div class="section"><h4>توزيع المكتب</h4><p class="note">تقدر تسحب أي قسم/غرفة/لوحة مهام في نسخة 3D وتغيّر مكانه، والتوزيع بيتحفظ في السحابة.</p>
      <div class="form-actions"><button type="button" class="btn ${layoutEdit ? 'gold' : ''}" id="toggleLayout">${layoutEdit ? 'خلصت تعديل التوزيع' : 'فعّل تعديل التوزيع'}</button><button type="button" class="btn" id="resetLayout">رجّع التوزيع الافتراضي</button></div>
    </div>
    <div class="section"><h4>الصلاحيات</h4><p class="note">المالك (${esc((S.members.find((m) => m.isOwner) || {}).email || DB.OWNER_EMAIL)}) بيشوف كل الشغل وبيعدّل الفريق والأقسام والمشاريع والعملاء. العضو بيشوف ويعدّل مهامه ومهام قسمه بس، ومش بيقدر يفتح الإعدادات ولا العملاء. القواعد متطبقة في Firestore نفسه (rules) مش في الواجهة بس — أي وصول من غير تسجيل دخول مرفوض.</p></div>
    <div class="section"><h4>التكاملات</h4><div class="task-list">${integrations}</div></div>
    <div class="section"><h4>البيانات التجريبية</h4>
      <p class="note">${S.tasks.some((t) => t.demo) || S.leads.some((l) => l.demo) ? 'في بيانات تجريبية محمّلة دلوقتي (معلّمة «تجريبي»).' : 'مفيش بيانات تجريبية.'}</p>
      <div class="form-actions"><button type="button" class="btn" id="seedDemo">حمّل بيانات تجريبية</button><button type="button" class="btn danger" id="clearDemo">امسح البيانات التجريبية</button><button type="button" class="btn" id="exportData">صدّر JSON</button></div>
    </div>
    <div class="section"><h4>الحساب</h4><p class="note">${esc((ME || {}).email || '')}</p><div class="form-actions"><button type="button" class="btn danger" id="logoutBtn">تسجيل خروج</button></div></div>
  `, {
    after(root) {
      $$('[data-edit-member]', root).forEach((b) => b.addEventListener('click', () => openMemberForm(b.dataset.editMember)));
      $$('[data-del-member]', root).forEach((b) => b.addEventListener('click', () => {
        const m = memberById(b.dataset.delMember);
        if (!confirm(`تمسح ${m.name} من الفريق؟ (حسابه في Firebase Auth بيفضل موجود ومش هيقدر يدخل غير لما تدعوه تاني)`)) return;
        S.members = S.members.filter((x) => x.id !== m.id);
        S.tasks.forEach((t) => { if (t.ownerId === m.id) t.ownerId = ''; });
        persist(); renderAll(); openSettings();
      }));
      $$('[data-copy-invite]', root).forEach((b) => b.addEventListener('click', async () => {
        const link = location.origin + location.pathname;
        try { await navigator.clipboard.writeText(link); toast('اتنسخ اللينك: ' + link); } catch (e) { toast(link); }
      }));
      $$('[data-del-invite]', root).forEach((b) => b.addEventListener('click', () => {
        S.invites = S.invites.filter((i) => i.email !== b.dataset.delInvite);
        persist(); renderAll(); openSettings();
      }));
      $$('[data-edit-dept]', root).forEach((b) => b.addEventListener('click', () => openDeptForm(b.dataset.editDept)));
      $$('[data-edit-project]', root).forEach((b) => b.addEventListener('click', () => openProjectForm(b.dataset.editProject)));
      $$('[data-ai-card]', root).forEach((b) => b.addEventListener('click', () => openPerson(b.dataset.aiCard)));
      $$('[data-del-ai]', root).forEach((b) => b.addEventListener('click', () => {
        const m = memberById(b.dataset.delAi);
        if (!confirm('تمسح ' + m.name + '؟')) return;
        S.members = S.members.filter((x) => x.id !== m.id);
        persist(); renderAll(); openSettings();
      }));
      const rai = $('#removeAllAI', root);
      if (rai) rai.addEventListener('click', () => {
        if (!confirm('توقف وتمسح كل المساعدين الأذكياء؟')) return;
        S.members = S.members.filter((m) => !isAI(m));
        persist(); renderAll(); toast('المساعدين اتمسحوا'); openSettings();
      });
      $('#addInvite', root).addEventListener('click', () => openInviteForm());
      $('#addDept', root).addEventListener('click', () => openDeptForm(null));
      $('#addProject2', root).addEventListener('click', () => openProjectForm(null));
      $('#toggleLayout', root).addEventListener('click', () => { setLayoutEdit(!layoutEdit); openSettings(); });
      $('#resetLayout', root).addEventListener('click', () => { S.layout = clone(DB.DEFAULT_LAYOUTS); persist(); renderAll(); toast('رجّع التوزيع الافتراضي'); openSettings(); });
      $('#seedDemo', root).addEventListener('click', async () => { await DB.seedDemoData(ME.id); toast('اتحمّلت بيانات تجريبية'); setTimeout(openSettings, 800); });
      $('#clearDemo', root).addEventListener('click', async () => { if (!confirm('تمسح البيانات التجريبية؟')) return; await DB.clearDemoData(S); toast('اتمسحت'); setTimeout(openSettings, 800); });
      $('#exportData', root).addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'waad-office-data.json'; a.click(); URL.revokeObjectURL(a.href);
      });
      $('#logoutBtn', root).addEventListener('click', () => DB.logout());
    },
  });
}

function openInviteForm() {
  openDrawer('دعوة عضو', 'إيميل + اسم + قسم', `
    <div class="field"><label>إيميل العضو</label><input id="iEmail" type="email" placeholder="name@example.com"></div>
    <div class="field"><label>الاسم</label><input id="iName" placeholder="اسم العضو"></div>
    <div class="form-row"><div class="field"><label>القسم</label><select id="iDept">${S.departments.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></div><div class="field"><label>المسمى</label><input id="iTitle" placeholder="مثال: مطوّر تنفيذ"></div></div>
    <div class="form-actions"><button type="button" class="btn gold" id="iSave">اعمل الدعوة</button><button type="button" class="btn ghost" id="iBack">رجوع</button></div>
    <p class="note">بعد الدعوة: ابعتله لينك التطبيق، وهو يعمل «إنشاء حساب» بنفس الإيميل ويحدد باسورده.</p>
  `, {
    after(root) {
      $('#iBack', root).addEventListener('click', openSettings);
      $('#iSave', root).addEventListener('click', async () => {
        const email = $('#iEmail', root).value.trim().toLowerCase();
        if (!email.includes('@')) return toast('اكتب إيميل صحيح');
        await DB.createInvite(email, { name: $('#iName', root).value.trim(), departmentId: $('#iDept', root).value, title: $('#iTitle', root).value.trim(), role: 'member' });
        toast('اتعملت الدعوة — ابعتله لينك التطبيق');
        openSettings();
      });
    },
  });
}

function openMemberForm(id) {
  const m = memberById(id);
  if (!m) return;
  openDrawer('تعديل عضو', m.name, `
    <div class="field"><label>الاسم</label><input id="mName" value="${esc(m.name)}"></div>
    <div class="field"><label>المسمى</label><input id="mTitle" value="${esc(m.title)}"></div>
    <div class="form-row"><div class="field"><label>القسم</label><select id="mDept">${S.departments.map((d) => `<option value="${d.id}" ${d.id === m.departmentId ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div><div class="field"><label>حالة التواجد</label><select id="mPresence">${DB.PRESENCE.map((p) => `<option value="${p.id}" ${p.id === m.presence ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></div></div>
    <div class="field"><label>لون الأفاتار</label><input id="mColor" type="color" value="${esc(m.color || '#4a86d8')}"></div>
    <div class="field"><label>المسؤوليات (سطر لكل مسؤولية)</label><textarea id="mResp">${esc((m.responsibilities || []).join('\n'))}</textarea></div>
    <div class="form-actions"><button type="button" class="btn gold" id="mSave">احفظ</button><button type="button" class="btn ghost" id="mBack">رجوع</button></div>
  `, {
    after(root) {
      $('#mBack', root).addEventListener('click', openSettings);
      $('#mSave', root).addEventListener('click', () => {
        const name = $('#mName', root).value.trim();
        if (!name) return toast('اكتب الاسم');
        Object.assign(m, { name, title: $('#mTitle', root).value.trim(), departmentId: $('#mDept', root).value, presence: $('#mPresence', root).value, color: $('#mColor', root).value, responsibilities: $('#mResp', root).value.split('\n').map((s) => s.trim()).filter(Boolean) });
        persist(); renderAll(); toast('اتحفظ'); openSettings();
      });
    },
  });
}

function openDeptForm(id) {
  const isNew = !id;
  const d = isNew ? { id: DB.uid('d'), name: '', color: '#3fae86', x: 0, z: -1 } : deptById(id);
  openDrawer(isNew ? 'قسم جديد' : 'تعديل قسم', d.name || '', `
    <div class="field"><label>اسم القسم</label><input id="dName" value="${esc(d.name)}"></div>
    <div class="field"><label>اللون</label><input id="dColor" type="color" value="${esc(d.color)}"></div>
    <div class="form-actions"><button type="button" class="btn gold" id="dSave">احفظ</button><button type="button" class="btn ghost" id="dBack">رجوع</button></div>
  `, {
    after(root) {
      $('#dBack', root).addEventListener('click', openSettings);
      $('#dSave', root).addEventListener('click', () => {
        const name = $('#dName', root).value.trim();
        if (!name) return toast('اكتب اسم القسم');
        d.name = name; d.color = $('#dColor', root).value;
        if (isNew) S.departments.push(d);
        persist(); renderAll(); toast('اتحفظ'); openSettings();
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
  try {
    const mod = await import('./office3d.js');
    office = mod.createOffice($('#view3d'), {
      onSelectMember: (id) => openPerson(id),
      onSelectZone: (id) => { if (id) openDepartment(id); },
      onOpenBoard: () => openBoard({ type: 'all' }),
      onLayoutChange: () => persist(),
    });
    office.update(S);
    office.setLayoutEdit(layoutEdit);
  } catch (err) {
    console.error('3D', err);
    $('#webglFallback').hidden = false;
    setView('2d');
  }
}

function wireTopbar() {
  $$('#viewToggle button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.view === '3d' && !office) return toast('نسخة 3D مش متاحة على الجهاز ده');
    setView(b.dataset.view);
  }));
  $('#btnToday').addEventListener('click', openToday);
  $('#btnClearDemo').addEventListener('click', async () => {
    if (!confirm('تمسح البيانات التجريبية؟')) return;
    await DB.clearDemoData(S); toast('اتمسحت');
  });
  $('#btnSwitch2d').addEventListener('click', () => setView('2d'));
  $('#btnLayoutDone').addEventListener('click', () => setLayoutEdit(false));
  $('#scrim').addEventListener('click', closeDrawer);
  $('#logoutTop').addEventListener('click', () => DB.logout());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
}

function boot() {
  wireAuth();
  wireTopbar();
  const narrow = window.matchMedia('(max-width: 820px)').matches;
  if (narrow) setView('2d');
  init3D().then(() => { if (narrow) setView('2d'); });
  bootAuth();
}

boot();
