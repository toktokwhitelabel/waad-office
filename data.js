// data.js — فايربيز: تسجيل الدخول + Firestore (مجموعات office_*)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, deleteDoc, collection, getDocs, onSnapshot,
  writeBatch, query, where, documentId,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig, OWNER_EMAIL } from './firebase-config.js';

export { OWNER_EMAIL };

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export const COLLECTIONS = {
  members: 'office_members',
  departments: 'office_departments',
  projects: 'office_projects',
  tasks: 'office_tasks',
  handoffs: 'office_handoffs',
  leads: 'office_leads',
  quotes: 'office_quotes',
  contracts: 'office_contracts',
  invoices: 'office_invoices',
  requests: 'office_requests',
  invites: 'office_invites',
};
const META_DOC = ['office_meta', 'config'];

export const STATUSES = [
  { id: 'new', label: 'جديدة', color: '#C9D2DC' },
  { id: 'progress', label: 'جارية', color: '#00AEEF' },
  { id: 'review', label: 'بانتظار المراجعة', color: '#00AEEF' },
  { id: 'done', label: 'مكتملة', color: '#4A86D8' },
];
export const PRESENCE = [
  { id: 'online', label: 'متصل', color: '#00AEEF' },
  { id: 'available', label: 'متاح', color: '#00AEEF' },
  { id: 'busy', label: 'مشغول', color: '#E2A15C' },
  { id: 'away', label: 'بعيد', color: '#C9D2DC' },
  { id: 'offline', label: 'غير متصل', color: '#8C99A8' },
];
export const LEAD_STAGES = ['جديد', 'اتكلمنا', 'عرض اتبعت', 'تفاوض', 'اتفقنا', 'خسرناه'];
export const LEAD_SOURCES = ['فيسبوك', 'واتساب', 'مستقل', 'ترشيح', 'تاني'];
export const KIND_LABEL = { employee: 'موظف', demo: 'أفاتار تجريبي', ai: 'مساعد ذكي (AI)' };
export const PROJECT_STATUS = ['قيد التطوير', 'شغال', 'بانتظار العميل', 'متوقف'];

export const statusOf = (id) => STATUSES.find((s) => s.id === id) || STATUSES[0];
export const presenceOf = (id) => PRESENCE.find((p) => p.id === id) || PRESENCE[3];

// ---------- الأقسام والمشاريع الحقيقية ----------
export const REAL_DEPARTMENTS = [
  { id: 'd-admin', name: 'الإدارة', color: '#00AEEF', x: -9.6, z: 3.6 },
  { id: 'd-dev', name: 'تطوير التطبيقات', color: '#4A86D8', x: -3.2, z: 3.6 },
  { id: 'd-store', name: 'المتجر', color: '#E2A15C', x: 3.2, z: 3.6 },
  { id: 'd-content', name: 'المحتوى/القنوات', color: '#8A7CF6', x: 9.6, z: 3.6 },
  { id: 'd-sales', name: 'المبيعات', color: '#00AEEF', x: -9.6, z: -1.6 },
  { id: 'd-support', name: 'خدمة العملاء', color: '#E2604A', x: -3.2, z: -1.6 },
  { id: 'd-marketing', name: 'التسويق والإعلانات', color: '#6FD6F7', x: 3.2, z: -1.6 },
  { id: 'd-finance', name: 'المالية والحسابات', color: '#00AEEF', x: 9.6, z: -1.6 },
  { id: 'd-qa', name: 'الجودة والاختبار', color: '#8C99A8', x: -9.6, z: -6.8 },
  { id: 'd-tech', name: 'الدعم الفني', color: '#4A9FD8', x: -3.2, z: -6.8 },
  { id: 'd-design', name: 'التصميم', color: '#8C99A8', x: 3.2, z: -6.8 },
  { id: 'd-hr', name: 'الموارد البشرية', color: '#8C99A8', x: 9.6, z: -6.8 },
];

export const REAL_PROJECTS = [
  { id: 'p-talabi', name: 'طلابي', status: 'شغال', note: 'تطبيق إدارة المدرسين — الأولوية الحالية' },
  { id: 'p-maraya', name: 'مرايا', status: 'قيد التطوير', note: 'تطبيق الصالونات' },
  { id: 'p-mishwari', name: 'مشواري', status: 'قيد التطوير', note: 'تطبيق التوك توك (توك توك بلدنا)' },
  { id: 'p-clinics', name: 'تطبيق العيادات', status: 'قيد التطوير', note: 'حجز مواعيد للعيادات' },
  { id: 'p-store', name: 'متجر وعد تك', status: 'شغال', note: 'متجر إلكتروني — waadtech.com' },
  { id: 'p-bekam', name: 'قناة بكام فعلا', status: 'شغال', note: 'محتوى يوتيوب/فيسبوك' },
  { id: 'p-masr', name: 'قناة مصر ضد العالم', status: 'شغال', note: 'محتوى يوتيوب/فيسبوك' },
  { id: 'p-hassala', name: 'حصالة الحكايات', status: 'شغال', note: 'قصص أطفال' },
  { id: 'p-salla', name: 'حساب سلة', status: 'قيد التطوير', note: 'حساب/تكامل سلة' },
];

const DEFAULT_LAYOUT = {
  meetingRoom: { x: 2, z: -10.8 },
  board: { x: 11.5, z: -11.6 },
  reception: { x: 0, z: 8.8 },
};

// ---------- المصادقة ----------
export function onUser(cb) {
  return onAuthStateChanged(auth, cb);
}
export const login = (email, pass) => signInWithEmailAndPassword(auth, email.trim(), pass);
export const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim());
export const logout = () => signOut(auth);

export async function signUp(email, pass, name) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
  return cred.user;
}

export async function getMember(uid) {
  const snap = await getDoc(doc(db, COLLECTIONS.members, uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function getInvite(email) {
  const snap = await getDoc(doc(db, COLLECTIONS.invites, email.trim().toLowerCase()));
  return snap.exists() ? { email: snap.id, ...snap.data() } : null;
}

// إنشاء/تحديث وثيقة العضو بعد التسجيل
export async function createMemberDoc(user, name, extra = {}) {
  const email = (user.email || '').toLowerCase();
  const isOwner = email === OWNER_EMAIL.toLowerCase();
  const member = {
    email,
    name: name || (isOwner ? 'فارس محمد' : email.split('@')[0]),
    title: isOwner ? 'المالك · مطوّر Flutter' : (extra.title || 'عضو فريق'),
    role: isOwner ? 'owner' : 'member',
    isOwner,
    kind: 'employee',
    departmentId: isOwner ? 'd-admin' : (extra.departmentId || 'd-admin'),
    presence: 'available',
    color: extra.color || (isOwner ? '#00AEEF' : '#4A86D8'),
    responsibilities: extra.responsibilities || [],
    lastUpdate: { text: 'أول دخول', at: new Date().toISOString() },
    demo: false,
  };
  await setDoc(doc(db, COLLECTIONS.members, user.uid), member);
  return { id: user.uid, ...member };
}

// ---------- تحميل البيانات ----------
export function subscribeOffice(cb, opts) {
  const state = { members: [], departments: [], projects: [], tasks: [], handoffs: [], leads: [], quotes: [], invoices: [], contracts: [], invites: [], profile: null, meta: {}, layout: DEFAULT_LAYOUT };
  const unsubs = [];
  const emit = () => cb(JSON.parse(JSON.stringify(state)));
  const scoped = opts && opts.memberOnly;
  Object.entries(COLLECTIONS).forEach(([key, col]) => {
    let target = collection(db, col);
    // العضو بيقرأ مهامه بس (وقواعد Firestore بتفرض نفس القيد)
    if (scoped && (key === 'tasks' || key === 'handoffs')) target = query(collection(db, col), where('ownerId', '==', opts.uid));
    // الموظف بيقرأ طلباته هو بس — بنفس القيد اللي في القواعد
    if (scoped && key === 'requests' && opts.email) target = query(collection(db, col), where('memberEmail', '==', String(opts.email).toLowerCase()));
    const un = onSnapshot(target, (snap) => {
      state[key] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      emit();
    }, (err) => console.warn('snapshot error', key, err.code));
    unsubs.push(un);
  });
  const unMeta = onSnapshot(doc(db, ...META_DOC), (snap) => {
    if (snap.exists() && snap.data().layout) state.layout = snap.data().layout;
    if (snap.exists() && snap.data().profile) state.profile = snap.data().profile;
    if (snap.exists()) state.meta = snap.data();
    emit();
  }, () => {});
  unsubs.push(unMeta);
  return () => unsubs.forEach((u) => u());
}

// ---------- كتابة الفروق ----------
const COLL_KEYS = ['members', 'departments', 'projects', 'tasks', 'handoffs', 'leads', 'quotes', 'invoices', 'contracts', 'requests', 'invites'];
const strip = (obj) => { const o = { ...obj }; delete o.id; return o; };

export async function persistDiff(prev, next) {
  const ops = [];
  COLL_KEYS.forEach((key) => {
    const col = COLLECTIONS[key];
    const before = new Map((prev?.[key] || []).map((x) => [x.id, x]));
    const after = new Map((next?.[key] || []).map((x) => [x.id, x]));
    after.forEach((val, id) => {
      const old = before.get(id);
      if (!old || JSON.stringify(old) !== JSON.stringify(val)) {
        ops.push({ type: 'set', col, id, data: strip(val) });
      }
    });
    before.forEach((_, id) => { if (!after.has(id)) ops.push({ type: 'del', col, id }); });
  });
  if (JSON.stringify(prev?.layout) !== JSON.stringify(next?.layout) && next?.layout) {
    ops.push({ type: 'meta', data: { layout: next.layout } });
  }
  if (!ops.length) return 0;
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    ops.slice(i, i + 400).forEach((op) => {
      if (op.type === 'set') batch.set(doc(db, op.col, op.id), op.data);
      else if (op.type === 'del') batch.delete(doc(db, op.col, op.id));
      else batch.set(doc(db, ...META_DOC), op.data, { merge: true });
    });
    await batch.commit();
  }
  return ops.length;
}

export async function saveDoc(colKey, entity) {
  await setDoc(doc(db, COLLECTIONS[colKey], entity.id), strip(entity));
}
export async function removeDoc(colKey, id) {
  await deleteDoc(doc(db, COLLECTIONS[colKey], id));
}
// إعدادات مشتركة (خطة اليوم، أرقام الشركة، آخر تقرير) — كلها في وثيقة واحدة
export async function saveMeta(partial) {
  await setDoc(doc(db, ...META_DOC), partial, { merge: true });
}

export async function saveProfile(profile) {
  await setDoc(doc(db, ...META_DOC), { profile }, { merge: true });
}
export async function saveLayout(layout) {
  await setDoc(doc(db, ...META_DOC), { layout }, { merge: true });
}

export async function createInvite(email, data) {
  const id = email.trim().toLowerCase();
  await setDoc(doc(db, COLLECTIONS.invites, id), { email: id, ...data, createdAt: new Date().toISOString() });
}
export async function removeInvite(email) {
  await deleteDoc(doc(db, COLLECTIONS.invites, email.trim().toLowerCase()));
}

// ---------- التهيئة الأولى (المالك) ----------
export async function seedOfficeIfEmpty() {
  const depSnap = await getDocs(collection(db, COLLECTIONS.departments));
  if (!depSnap.empty) return false;
  const batch = writeBatch(db);
  REAL_DEPARTMENTS.forEach((d) => batch.set(doc(db, COLLECTIONS.departments, d.id), strip(d)));
  REAL_PROJECTS.forEach((p) => batch.set(doc(db, COLLECTIONS.projects, p.id), strip(p)));
  batch.set(doc(db, ...META_DOC), { layout: DEFAULT_LAYOUT, ownerEmail: (auth.currentUser && auth.currentUser.email || OWNER_EMAIL).toLowerCase(), seededAt: new Date().toISOString() }, { merge: true });
  await batch.commit();
  return true;
}

// ---------- بيانات تجريبية قابلة للمسح ----------
export function demoPayload() {
  const today = new Date().toISOString().slice(0, 10);
  const shift = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const tasks = [
    { id: 'demo-t1', title: 'مراجعة شاشة التقارير في طلابي', project: 'طلابي', departmentId: 'd-dev', ownerId: '', due: today, status: 'progress', priority: 'عالية', output: 'نسخة جاهزة للتجربة', needsOwner: false, demo: true },
    { id: 'demo-t2', title: 'تجهيز حملة عرض المتجر', project: 'متجر وعد تك', departmentId: 'd-store', ownerId: '', due: shift(2), status: 'new', priority: 'متوسطة', output: '3 إعلانات + نص الرسالة', needsOwner: false, demo: true },
    { id: 'demo-t3', title: 'تسليم تحديث صفحة الدفع', project: 'متجر وعد تك', departmentId: 'd-dev', ownerId: '', due: shift(-2), status: 'progress', priority: 'عالية', output: 'صفحة دفع مختبرة', needsOwner: false, demo: true },
    { id: 'demo-t4', title: 'مراجعة عقد عميل جديد', project: 'الإدارة', departmentId: 'd-admin', ownerId: '', due: today, status: 'review', priority: 'متوسطة', output: 'نسخة موقعة أو ملاحظات', needsOwner: true, demo: true },
    { id: 'demo-t5', title: 'خطة تسعير طلابي للمدارس', project: 'طلابي', departmentId: 'd-sales', ownerId: '', due: shift(5), status: 'new', priority: 'متوسطة', output: 'عرض سعر جاهز', needsOwner: false, demo: true },
  ];
  const leads = [
    { id: 'demo-l1', name: 'عميل تجريبي — أكاديمية', stage: 'عرض سعر', source: 'واتساب', lastContact: shift(-2), nextStep: 'متابعة', nextDate: shift(1), notes: 'بيانات تجريبية', demo: true },
    { id: 'demo-l2', name: 'عميل تجريبي — متجر', stage: 'تواصل أولي', source: 'فيسبوك', lastContact: shift(-1), nextStep: 'إرسال تفاصيل', nextDate: today, notes: 'بيانات تجريبية', demo: true },
  ];
  return { tasks, leads };
}

export async function seedDemoData(ownerId) {
  const { tasks, leads } = demoPayload();
  const batch = writeBatch(db);
  tasks.forEach((t) => batch.set(doc(db, COLLECTIONS.tasks, t.id), { ...strip(t), ownerId, created: new Date().toISOString() }));
  leads.forEach((l) => batch.set(doc(db, COLLECTIONS.leads, l.id), strip(l)));
  await batch.commit();
}

export async function clearDemoData(state) {
  const batch = writeBatch(db);
  ['tasks', 'leads', 'handoffs'].forEach((key) => {
    (state?.[key] || []).filter((x) => x.demo).forEach((x) => batch.delete(doc(db, COLLECTIONS[key], x.id)));
  });
  await batch.commit();
}

export const uid = (prefix) => prefix + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
export const DEFAULT_LAYOUTS = DEFAULT_LAYOUT;
