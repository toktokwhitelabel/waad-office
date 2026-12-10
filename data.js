// data.js — الموديل والحفظ المحلي (localStorage) لبيانات المكتب
export const KEY = 'waad-office-v1';

export const STATUSES = [
  { id: 'new', label: 'جديدة', color: '#8a94a6' },
  { id: 'progress', label: 'جارية', color: '#3fae86' },
  { id: 'review', label: 'بانتظار المراجعة', color: '#c9a227' },
  { id: 'done', label: 'مكتملة', color: '#4a86d8' },
];

export const PRESENCE = [
  { id: 'available', label: 'متاح', color: '#3fae86' },
  { id: 'busy', label: 'مشغول', color: '#e2974a' },
  { id: 'away', label: 'بعيد', color: '#8a94a6' },
  { id: 'offline', label: 'غير متصل', color: '#5b6b63' },
];

export const LEAD_STAGES = ['جديد', 'تواصل أولي', 'عرض سعر', 'تفاوض', 'اتقفل - مكسب', 'اتقفل - خسارة'];

export const KIND_LABEL = {
  employee: 'موظف حقيقي',
  demo: 'أفاتار تجريبي',
  ai: 'مساعد ذكاء اصطناعي',
};

export function statusOf(id) {
  return STATUSES.find((s) => s.id === id) || STATUSES[0];
}
export function presenceOf(id) {
  return PRESENCE.find((p) => p.id === id) || PRESENCE[3];
}

const todayISO = () => new Date().toISOString().slice(0, 10);
function shift(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
function nowISO() {
  return new Date().toISOString();
}

export function seed() {
  const departments = [
    { id: 'd-admin', name: 'الإدارة', color: '#c9a227', x: -7.6, z: 1.8 },
    { id: 'd-ops', name: 'العمليات', color: '#3fae86', x: -2.4, z: 1.8 },
    { id: 'd-delivery', name: 'الإنتاج/التسليم', color: '#4a86d8', x: 2.8, z: 1.8 },
    { id: 'd-sales', name: 'التسويق والمبيعات', color: '#d9834a', x: 8, z: 1.8 },
    { id: 'd-support', name: 'خدمة العملاء', color: '#8a7cf6', x: -5, z: -5.2 },
  ];

  const members = [
    {
      id: 'm-owner', name: 'فارس محمد', title: 'المالك · مطوّر Flutter', departmentId: 'd-admin',
      kind: 'employee', isOwner: true, presence: 'available', color: '#c9a227',
      responsibilities: ['قرارات المنتج والتسعير', 'مراجعة التسليم قبل التسليم للعميل', 'متابعة فريق الوعد'],
      lastUpdate: { text: 'مراجعة خطة تسليم طلابي هذا الأسبوع', at: nowISO() },
      demo: false,
    },
    {
      id: 'm-ops', name: 'منى صالح', title: 'مسؤولة العمليات', departmentId: 'd-ops',
      kind: 'demo', isOwner: false, presence: 'busy', color: '#3fae86',
      responsibilities: ['تنسيق التسليم بين الأقسام', 'متابعة مواعيد المشاريع', 'تسجيل التسليمات'],
      lastUpdate: { text: 'جهزت جدول تسليم متجر وعد تك', at: nowISO() },
      demo: true,
    },
    {
      id: 'm-del', name: 'أحمد فتحي', title: 'مطوّر تنفيذ', departmentId: 'd-delivery',
      kind: 'demo', isOwner: false, presence: 'available', color: '#4a86d8',
      responsibilities: ['تنفيذ تعديلات طلابي', 'اختبار النسخ على أندرويد', 'تسليم المخرَج للمراجعة'],
      lastUpdate: { text: 'شغال على شاشة التقارير', at: nowISO() },
      demo: true,
    },
    {
      id: 'm-sales', name: 'كريم مصطفى', title: 'مسؤول تسويق ومبيعات', departmentId: 'd-sales',
      kind: 'demo', isOwner: false, presence: 'away', color: '#d9834a',
      responsibilities: ['حملات متجر وعد تك', 'متابعة العملاء المحتملين', 'عروض أسعار'],
      lastUpdate: { text: 'آخر تواصل مع عميل محل ملابس', at: nowISO() },
      demo: true,
    },
    {
      id: 'm-support', name: 'نور حسن', title: 'خدمة العملاء', departmentId: 'd-support',
      kind: 'demo', isOwner: false, presence: 'available', color: '#8a7cf6',
      responsibilities: ['الرد على استفسارات العملاء', 'تسجيل الشكاوى', 'تحويل الطلبات لفريق التنفيذ'],
      lastUpdate: { text: 'ردت على 3 استفسارات من صفحة الوعد', at: nowISO() },
      demo: true,
    },
    {
      id: 'm-admin2', name: 'هبة رمضان', title: 'متابعة إدارية', departmentId: 'd-admin',
      kind: 'demo', isOwner: false, presence: 'offline', color: '#b9a35e',
      responsibilities: ['متابعة العقود والفواتير', 'تنظيم ملفات العملاء', 'تنبيه المالك بالمواعيد'],
      lastUpdate: { text: 'راجعت عقد العميل الجديد', at: nowISO() },
      demo: true,
    },
    {
      id: 'm-ai', name: 'مساعد الوعد', title: 'مساعد ذكاء اصطناعي', departmentId: 'd-admin',
      kind: 'ai', isOwner: false, presence: 'offline', color: '#7a8cff', connected: false,
      responsibilities: ['مساعد مقترح — مش متصل في النسخة دي'],
      lastUpdate: { text: 'مش متصل', at: nowISO() },
      demo: true,
    },
  ];

  const tasks = [
    {
      id: 't-1', title: 'مراجعة شاشة التقارير في طلابي', project: 'طلابي', departmentId: 'd-delivery',
      ownerId: 'm-del', due: todayISO(), status: 'progress', priority: 'عالية',
      output: 'نسخة جاهزة للتجربة على الموبايل', needsOwner: false, created: shift(-3), updated: nowISO(),
    },
    {
      id: 't-2', title: 'تسليم تحديث صفحة الدفع في متجر وعد تك', project: 'متجر وعد تك', departmentId: 'd-delivery',
      ownerId: 'm-del', due: shift(-2), status: 'progress', priority: 'عالية',
      output: 'صفحة دفع مختبرة على أندرويد', needsOwner: false, created: shift(-6), updated: nowISO(),
    },
    {
      id: 't-3', title: 'تجهيز حملة عرض سليبر بابلز', project: 'متجر وعد تك', departmentId: 'd-sales',
      ownerId: 'm-sales', due: shift(2), status: 'new', priority: 'متوسطة',
      output: '3 إعلانات + نص الرسالة', needsOwner: false, created: shift(-1), updated: nowISO(),
    },
    {
      id: 't-4', title: 'مراجعة عقد العميل الجديد', project: 'شركة الوعد', departmentId: 'd-admin',
      ownerId: 'm-admin2', due: todayISO(), status: 'review', priority: 'متوسطة',
      output: 'نسخة موقعة أو ملاحظات', needsOwner: true, created: shift(-4), updated: nowISO(),
    },
    {
      id: 't-5', title: 'الرد على استفسارات أولياء الأمور', project: 'طلابي', departmentId: 'd-support',
      ownerId: 'm-support', due: todayISO(), status: 'progress', priority: 'متوسطة',
      output: 'قائمة ردود + متابعة الأسبوع', needsOwner: false, created: shift(-1), updated: nowISO(),
    },
    {
      id: 't-6', title: 'خطة تسعير طلابي للمدارس', project: 'طلابي', departmentId: 'd-sales',
      ownerId: 'm-sales', due: shift(5), status: 'new', priority: 'متوسطة',
      output: 'عرض سعر جاهز للإرسال', needsOwner: false, created: shift(-2), updated: nowISO(),
    },
    {
      id: 't-7', title: 'توثيق واجهة API للموقع', project: 'شركة الوعد', departmentId: 'd-ops',
      ownerId: 'm-ops', due: shift(3), status: 'new', priority: 'منخفضة',
      output: 'ملف توثيق مشارَك', needsOwner: false, created: shift(-1), updated: nowISO(),
    },
    {
      id: 't-8', title: 'اختبار نسخة 11.5 على أندرويد', project: 'طلابي', departmentId: 'd-delivery',
      ownerId: 'm-del', due: shift(-1), status: 'review', priority: 'عالية',
      output: 'تقرير أخطاء أو موافقة', needsOwner: true, created: shift(-5), updated: nowISO(),
    },
    {
      id: 't-9', title: 'تسجيل فيديو شرح التحديث', project: 'طلابي', departmentId: 'd-sales',
      ownerId: 'm-sales', due: shift(-3), status: 'done', priority: 'منخفضة',
      output: 'فيديو جاهز للنشر', needsOwner: false, created: shift(-8), updated: nowISO(),
    },
  ];

  const handoffs = [
    {
      id: 'h-1', taskId: 't-8', fromId: 'm-del', toId: 'm-owner', departmentId: 'd-admin',
      delivered: 'نسخة 11.5 + تقرير الاختبار على أندرويد', at: nowISO(),
    },
  ];

  const leads = [
    {
      id: 'l-1', name: 'أكاديمية النور للدروس', stage: 'عرض سعر', source: 'واتساب',
      lastContact: shift(-2), nextStep: 'متابعة عرض السعر', nextDate: shift(1),
      notes: 'مهتم بطلابي لـ 4 مدرسين', phone: '',
    },
    {
      id: 'l-2', name: 'محل ملابس - ديرب نجم', stage: 'تواصل أولي', source: 'فيسبوك',
      lastContact: shift(-1), nextStep: 'إرسال تفاصيل متجر وعد تك', nextDate: todayISO(),
      notes: 'عايز متجر إلكتروني', phone: '',
    },
    {
      id: 'l-3', name: 'مركز تعليمي - الزقازيق', stage: 'جديد', source: 'توصية',
      lastContact: shift(-4), nextStep: 'أول اتصال', nextDate: shift(2),
      notes: '', phone: '',
    },
    {
      id: 'l-4', name: 'عيادة أسنان - الشرقية', stage: 'تفاوض', source: 'مستقل',
      lastContact: todayISO(), nextStep: 'قرار المالك على السعر', nextDate: shift(1),
      notes: 'طلب تطبيق حجز مواعيد', phone: '',
    },
  ];

  const integrations = [
    { id: 'firestore', name: 'Firebase / Firestore', note: 'الحفظ حاليًا محلي في المتصفح (localStorage). الربط بمشروع فايربيز محتاج إعداد ومفاتيح.', connected: false },
    { id: 'whatsapp', name: 'واتساب الأعمال', note: 'مش متصل — التطبيق مش بيبعت أي رسالة لحد.', connected: false },
    { id: 'gcal', name: 'Google Calendar', note: 'مش متصل — المواعيد هنا جوه التطبيق بس.', connected: false },
    { id: 'github', name: 'GitHub', note: 'مش متصل — مفيش نشر أو تغيير كود من هنا.', connected: false },
  ];

  return {
    meta: { version: 1, company: 'شركة الوعد', createdAt: nowISO(), demo: true },
    currentUserId: 'm-owner',
    layout: { meetingRoom: { x: 3.6, z: -5.2 }, board: { x: 9.6, z: -6.4 }, reception: { x: 0, z: 6.6 } },
    departments, members, tasks, handoffs, leads, integrations,
  };
}

let state = null;

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.meta && Array.isArray(parsed.members)) {
        state = migrate(parsed);
        return state;
      }
    }
  } catch (e) {
    console.warn('تعذر قراءة البيانات المحفوظة', e);
  }
  state = seed();
  save();
  return state;
}

function migrate(s) {
  s.meta = s.meta || { version: 1, company: 'شركة الوعد', demo: true };
  s.layout = s.layout || seed().layout;
  s.handoffs = s.handoffs || [];
  s.leads = s.leads || [];
  s.integrations = s.integrations || seed().integrations;
  s.departments = s.departments || [];
  s.members = s.members || [];
  s.tasks = s.tasks || [];
  return s;
}

export function get() {
  return state || load();
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    console.warn('تعذر الحفظ', e);
    return false;
  }
}

export function replaceAll(next) {
  state = migrate(next);
  save();
  return state;
}

export function resetDemo() {
  state = seed();
  save();
  return state;
}

export function clearDemo() {
  const s = get();
  const owner = s.members.find((m) => m.isOwner);
  s.members = owner ? [owner] : [];
  s.tasks = [];
  s.handoffs = [];
  s.leads = [];
  s.meta.demo = false;
  save();
  return s;
}

export function uid(prefix) {
  return prefix + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
}

export function isDemoState(s) {
  const anyDemo = s.members.some((m) => m.demo) || s.tasks.some((t) => !t.real);
  return Boolean(s.meta.demo) && (anyDemo || s.members.length > 1);
}
