// quote.js — مولّد عروض الأسعار والفواتير بهوية شركة الوعد
// مستقل عن app.js: بياخد البيانات وبيرجّع المستند + PDF.

export const IDENTITY = {
  name: 'شركة الوعد للتكنولوجيا',
  short: 'شركة الوعد',
  tagline: 'تطبيقات ومواقع وأنظمة إدارة',
  address: 'الشرقية، مصر',
  email: 'info@waadtech.com',
  site: 'waadtech.com',
  phone: '01287218082',
  wallet: '01287218082',
  lockupDark: 'assets/waad-lockup-dark.svg',
};

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export function fmtDate(iso) {
  const d = new Date(String(iso || '').slice(0, 10) + 'T00:00:00');
  if (isNaN(d)) return '—';
  return `${d.getDate()} ${AR_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
export function todayISO() { return new Date().toISOString().slice(0, 10); }
export function addDays(iso, n) {
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
export const num = (v) => Math.round((Number(v) || 0) * 100) / 100;
export function fmtNum(v) {
  const n = num(v);
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
export const egp = (v) => `${fmtNum(v)} جنيه`;

/* ---------- تفقيط: المبلغ بالحروف ---------- */
const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TENS = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDS = ['', 'مئة', 'مئتان', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة'];

function under1000(n) {
  const parts = [];
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h) parts.push(HUNDS[h]);
  if (r) {
    if (r < 10) parts.push(ONES[r]);
    else if (r < 20) parts.push(TEENS[r - 10]);
    else {
      const t = Math.floor(r / 10);
      const u = r % 10;
      parts.push(u ? `${ONES[u]} و${TENS[t]}` : TENS[t]);
    }
  }
  return parts.join(' و');
}
function group(n, one, two, few, many) {
  if (!n) return '';
  if (n === 1) return one;
  if (n === 2) return two;
  if (n <= 10) return `${under1000(n)} ${few}`;
  return `${under1000(n)} ${many}`;
}
export function tafqeet(v) {
  const total = Math.round((Number(v) || 0) * 100);
  const pounds = Math.floor(total / 100);
  const piasters = total % 100;
  if (!total) return 'صفر جنيه مصري';
  const parts = [];
  const millions = Math.floor(pounds / 1e6);
  const thousands = Math.floor((pounds % 1e6) / 1000);
  const rest = pounds % 1000;
  if (millions) parts.push(group(millions, 'مليون', 'مليونان', 'ملايين', 'مليون'));
  if (thousands) parts.push(group(thousands, 'ألف', 'ألفان', 'آلاف', 'ألف'));
  if (rest) parts.push(under1000(rest));
  let out = parts.join(' و');
  out += ' جنيه مصري';
  if (piasters) out += ` و${under1000(piasters)} قرش`;
  return `فقط ${out} لا غير`;
}

/* ---------- أرقام المستندات ---------- */
export function nextNumber(list, prefix) {
  const year = new Date().getFullYear();
  const nums = (list || [])
    .map((x) => String(x.number || ''))
    .filter((s) => s.indexOf(prefix + '-') === 0)
    .map((s) => Number(s.split('-').pop()) || 0);
  const n = (nums.length ? Math.max.apply(null, nums) : 0) + 1;
  return `${prefix}-${year}-${String(n).padStart(3, '0')}`;
}

/* ---------- حساب الإجماليات ---------- */
export function totals(doc) {
  const items = (doc.items || []).filter((it) => String(it.desc || '').trim() || num(it.price));
  const subtotal = items.reduce((a, it) => a + num(it.qty || 1) * num(it.price), 0);
  const disc = doc.discount || {};
  const raw = num(disc.value);
  let discount = 0;
  if (raw > 0) discount = disc.type === 'percent' ? Math.min(subtotal, (subtotal * Math.min(raw, 100)) / 100) : Math.min(subtotal, raw);
  discount = num(discount);
  return { items, subtotal, discount, total: num(subtotal - discount), count: items.length };
}

/* ---------- المستند ---------- */
export function docHTML(doc) {
  const isQuote = doc.kind !== 'invoice';
  const t = totals(doc);
  const rows = t.items.map((it, i) => `<tr>
      <td class="idx">${i + 1}</td>
      <td>${esc(it.desc || '')}</td>
      <td class="num">${esc(fmtNum(it.qty || 1))}</td>
      <td class="num">${esc(fmtNum(it.price))}</td>
      <td class="amount">${esc(fmtNum(num(it.qty || 1) * num(it.price)))}</td>
    </tr>`).join('') || '<tr><td colspan="5">مفيش بنود مسجلة</td></tr>';

  const discRow = t.discount > 0 ? `<div class="wd-trow disc"><span>الخصم${doc.discount && doc.discount.type === 'percent' ? ` (${esc(fmtNum(doc.discount.value))}%)` : ''}</span><b><bdi dir="ltr">-${esc(fmtNum(t.discount))}</bdi> جنيه</b></div>` : '';
  const term = (label, value) => (String(value || '').trim() ? `<div class="wd-term"><span>${esc(label)}</span><div>${esc(value)}</div></div>` : '');

  const terms = isQuote
    ? [
      term('مدة التنفيذ', doc.deliveryDays || ''),
      term('شروط الدفع', doc.terms || ''),
      term('صلاحية العرض', doc.validity || ''),
      term('ملاحظات', doc.notes || ''),
    ].join('')
    : [
      term('تاريخ الاستحقاق', fmtDate(doc.dueDate)),
      term('طريقة الدفع', doc.payMethod || ''),
      term('ملاحظات', doc.notes || ''),
    ].join('');

  const client = [
    `<strong>${esc(doc.clientName || '—')}</strong>`,
    doc.company ? `<em>${esc(doc.company)}</em>` : '',
    doc.clientPhone ? `<em dir="ltr" style="text-align:right">${esc(doc.clientPhone)}</em>` : '',
  ].join('');

  return `<div class="wd-doc" dir="rtl">
  <header class="wd-doc-head">
    <img class="wd-doc-logo" src="${esc(IDENTITY.lockupDark)}" alt="شركة الوعد">
    <div class="wd-doc-headright">
      <div class="wd-doc-kind">${isQuote ? 'عرض سعر' : 'فاتورة'}</div>
      <div class="wd-doc-no">${esc(doc.number || '')}</div>
      <div class="wd-doc-date">${esc(fmtDate(doc.date || todayISO()))}</div>
    </div>
  </header>
  <div class="wd-doc-body">
    <div class="wd-parties">
      <div class="wd-party"><span>${isQuote ? 'مقدم إلى' : 'فاتورة إلى'}</span>${client}</div>
      <div class="wd-party"><span>مقدم من</span><strong>${esc(IDENTITY.name)}</strong><em>${esc(IDENTITY.tagline)}</em><em>${esc(IDENTITY.address)}</em><em dir="ltr" style="text-align:right">${esc(IDENTITY.email)} · ${esc(IDENTITY.site)}</em></div>
    </div>
    ${doc.subject ? `<div class="wd-term" style="margin-block-end:14px"><span>الموضوع</span><div>${esc(doc.subject)}</div></div>` : ''}
    <table class="wd-items">
      <thead><tr><th style="width:28px">#</th><th>البند</th><th style="width:64px">الكمية</th><th style="width:110px">سعر الوحدة</th><th style="width:120px;text-align:left">الإجمالي</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="wd-totals">
      <div class="wd-trow"><span>الإجمالي قبل الخصم</span><b><bdi dir="ltr">${esc(fmtNum(t.subtotal))}</bdi> جنيه</b></div>
      ${discRow}
      <div class="wd-total"><span>الإجمالي المستحق</span><b><bdi dir="ltr">${esc(fmtNum(t.total))}</bdi> جنيه</b></div>
    </div>
    <div class="wd-words">${esc(tafqeet(t.total))}</div>
    ${terms ? `<div class="wd-terms">${terms}</div>` : ''}
    <div class="wd-signs">
      <div class="wd-sign"><span>عن شركة الوعد</span><i></i><b>${esc(doc.signedBy || 'فارس محمد — المؤسس')}</b></div>
      <div class="wd-sign"><span>${isQuote ? 'موافقة العميل' : 'استلم / العميل'}</span><i></i><b>${esc(doc.clientName || '')}</b></div>
    </div>
  </div>
  <footer class="wd-doc-foot">
    <div><b>${esc(IDENTITY.short)}</b> · ${esc(IDENTITY.tagline)} · ${esc(IDENTITY.address)}</div>
    <div dir="ltr">${esc(IDENTITY.email)} · ${esc(IDENTITY.site)} · ${esc(IDENTITY.phone)}</div>
  </footer>
</div>`;
}

/* ---------- المسودة ---------- */
export function blankDraft(kind) {
  const k = kind === 'invoice' ? 'invoice' : 'quote';
  return {
    id: 'd' + Date.now().toString(36),
    kind: k,
    number: '',
    date: todayISO(),
    clientName: '',
    company: '',
    clientPhone: '',
    subject: '',
    items: [{ desc: '', qty: 1, price: '' }],
    discount: { type: 'amount', value: '' },
    deliveryDays: k === 'quote' ? '١٤ يوم' : '',
    terms: k === 'quote' ? '٥٠٪ مقدم و٥٠٪ عند التسليم' : '',
    validity: k === 'quote' ? '١٤ يوم من تاريخ العرض' : '',
    notes: '',
    dueDate: addDays(todayISO(), 14),
    payMethod: `تحويل على محفظة ${IDENTITY.wallet} (فودافون كاش / إنستاباي)`,
    status: 'مستحقة',
    signedBy: 'فارس محمد — المؤسس',
    createdAt: new Date().toISOString(),
  };
}

function sumsMarkup(d) {
  const t = totals(d);
  return `<div class="wd-sum"><span>الإجمالي قبل الخصم</span><b>${esc(fmtNum(t.subtotal))} جنيه</b></div>
    ${t.discount ? `<div class="wd-sum"><span>الخصم</span><b><bdi dir="ltr">-${esc(fmtNum(t.discount))}</bdi> جنيه</b></div>` : ''}
    <div class="wd-sum grand"><span>الإجمالي</span><b>${esc(fmtNum(t.total))} جنيه</b></div>
    <div class="wd-words">${esc(tafqeet(t.total))}</div>`;
}

function studioMarkup(d, numberPreview) {
  const t = totals(d);
  const isQuote = d.kind !== 'invoice';
  const items = (d.items || []).map((it, i) => `<div class="wd-item" data-row="${i}">
      <input data-f="desc" data-i="${i}" value="${esc(it.desc)}" placeholder="البند — مثال: تطبيق حجز مواعيد للعيادة">
      <input data-f="qty" data-i="${i}" type="number" min="1" step="1" inputmode="numeric" value="${esc(it.qty)}" placeholder="1">
      <input data-f="price" data-i="${i}" type="number" min="0" step="1" inputmode="numeric" value="${esc(it.price)}" placeholder="0">
      <button type="button" class="wd-del" data-del="${i}" title="امسح البند">✕</button>
    </div>`).join('');

  return `<div class="wd-bar">
      <div><h2 id="wdTitle">${isQuote ? 'اعمل عرض سعر' : 'اعمل فاتورة'}</h2><div class="wd-bar-sub">${esc(numberPreview || 'رقم المستند بيتحدد لما تحفظ')}</div></div>
      <div class="wd-seg" role="group" aria-label="نوع المستند">
        <button type="button" data-kind="quote" aria-pressed="${isQuote}">عرض سعر</button>
        <button type="button" data-kind="invoice" aria-pressed="${!isQuote}">فاتورة</button>
      </div>
      <div class="wd-bar-spacer"></div>
      <button type="button" class="wd-btn ghost" id="wdPreviewToggle">المستند</button>
      <button type="button" class="wd-btn ghost" id="wdCancel">إلغاء</button>
      <button type="button" class="wd-btn primary" id="wdSave">احفظ واطلع PDF</button>
    </div>
    <div class="wd-body">
      <div class="wd-form-pane">
        <div class="wd-card">
          <h3>العميل</h3>
          <div class="wd-grid2">
            <div class="wd-field"><label>اسم العميل *</label><input data-f="clientName" value="${esc(d.clientName)}" placeholder="مثال: د. أحمد سامي"></div>
            <div class="wd-field"><label>الشركة / النشاط</label><input data-f="company" value="${esc(d.company)}" placeholder="مثال: عيادة النور — الزقازيق"></div>
          </div>
          <div class="wd-grid2">
            <div class="wd-field"><label>تليفون العميل</label><input data-f="clientPhone" value="${esc(d.clientPhone)}" inputmode="tel" placeholder="اختياري"></div>
            <div class="wd-field"><label>الموضوع</label><input data-f="subject" value="${esc(d.subject)}" placeholder="مثال: تطبيق حجز مواعيد"></div>
          </div>
        </div>
        <div class="wd-card">
          <h3>البنود</h3>
          <div class="wd-items-head"><span>الوصف</span><span>الكمية</span><span>سعر الوحدة</span><span></span></div>
          <div id="wdItems">${items}</div>
          <button type="button" class="wd-add" id="wdAddItem">+ أضف بند</button>
        </div>
        <div class="wd-card">
          <h3>الخصم والإجمالي</h3>
          <div class="wd-grid2">
            <div class="wd-field"><label>الخصم</label><input data-f="discount.value" type="number" min="0" step="1" inputmode="numeric" value="${esc(d.discount && d.discount.value)}" placeholder="0"></div>
            <div class="wd-field"><label>نوع الخصم</label><select data-f="discount.type">
              <option value="amount" ${(!d.discount || d.discount.type === 'amount') ? 'selected' : ''}>مبلغ بالجنيه</option>
              <option value="percent" ${d.discount && d.discount.type === 'percent' ? 'selected' : ''}>نسبة %</option>
            </select></div>
          </div>
          <div id="wdSums">${sumsMarkup(d)}</div>
        </div>
        <div class="wd-card">
          <h3>${isQuote ? 'الشروط' : 'الاستحقاق والدفع'}</h3>
          ${isQuote ? `<div class="wd-grid2">
            <div class="wd-field"><label>مدة التنفيذ</label><input data-f="deliveryDays" value="${esc(d.deliveryDays)}"></div>
            <div class="wd-field"><label>شروط الدفع</label><input data-f="terms" value="${esc(d.terms)}"></div>
          </div>
          <div class="wd-field"><label>صلاحية العرض</label><input data-f="validity" value="${esc(d.validity)}"></div>`
    : `<div class="wd-grid2">
            <div class="wd-field"><label>تاريخ الاستحقاق</label><input data-f="dueDate" type="date" value="${esc(d.dueDate)}"></div>
            <div class="wd-field"><label>الحالة</label><select data-f="status">
              ${['مستحقة', 'مدفوعة', 'متأخرة'].map((s) => `<option ${s === d.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select></div>
          </div>
          <div class="wd-field"><label>طريقة الدفع</label><input data-f="payMethod" value="${esc(d.payMethod)}"></div>`}
          <div class="wd-field"><label>ملاحظات</label><textarea data-f="notes" placeholder="أي حاجة عايزها تظهر في آخر المستند">${esc(d.notes)}</textarea></div>
        </div>
        <div class="wd-err" id="wdErr" hidden></div>
      </div>
      <div class="wd-preview-pane" id="wdPreviewPane">
        <div class="wd-paper-wrap"><div class="wd-paper-scale" id="wdScale">${docHTML(Object.assign({}, d, { number: numberPreview || '—' }))}</div></div>
      </div>
    </div>`;
}

/* ---------- تحميل المكتبات + توليد PDF ---------- */
const CDN = {
  h2c: 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
  jspdf: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
};
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => reject(new Error('تعذر تحميل ' + src));
    document.head.appendChild(s);
  });
}
let libsPromise = null;
function ensureLibs() {
  if (window.html2canvas && window.jspdf) return Promise.resolve(true);
  if (!libsPromise) libsPromise = loadScript(CDN.h2c).then(() => loadScript(CDN.jspdf)).catch((e) => { libsPromise = null; throw e; });
  return libsPromise;
}
export function pdfFileName(doc) {
  const kind = doc.kind === 'invoice' ? 'invoice' : 'quote';
  return `waad-${kind}-${String(doc.number || 'draft').replace(/[^\w-]/g, '')}.pdf`;
}
export async function buildPdf(doc) {
  await ensureLibs();
  const host = document.createElement('div');
  host.className = 'wd-capture';
  host.innerHTML = docHTML(doc);
  document.body.appendChild(host);
  try {
    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* ignore */ } }
    const el = host.querySelector('.wd-doc');
    const canvas = await window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: el.scrollWidth, width: el.scrollWidth, height: el.scrollHeight });
    const jsPDFCtor = window.jspdf.jsPDF;
    const pdf = new jsPDFCtor({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    const pageW = 210;
    const pageH = 297;
    const pxPerMm = canvas.width / pageW;
    const pageHpx = Math.floor(pageH * pxPerMm);
    let y = 0;
    let first = true;
    while (y < canvas.height) {
      const h = Math.min(pageHpx, canvas.height - y);
      if (!first && h < 24) break; // ما نضيفش صفحة فاضية في الآخر بسبب شريحة بكام بكسل
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = h;
      slice.getContext('2d').drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      if (!first) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, pageW, h / pxPerMm);
      first = false;
      y += h;
    }
    pdf.setProperties({ title: `${doc.kind === 'invoice' ? 'فاتورة' : 'عرض سعر'} ${doc.number || ''} — ${IDENTITY.short}`, author: IDENTITY.name, subject: doc.clientName || '' });
    return { blob: pdf.output('blob'), filename: pdfFileName(doc) };
  } finally {
    host.remove();
  }
}
function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}
export async function sharePdf(doc) {
  const { blob, filename } = await buildPdf(doc);
  const file = new File([blob], filename, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: filename });
    return 'shared';
  }
  saveBlob(blob, filename);
  return 'downloaded';
}

/* ---------- شاشة المولّد ---------- */
function fitPapers(scope) {
  const wrap = scope.querySelector('.wd-paper-wrap');
  if (!wrap) return;
  const scaleEl = wrap.querySelector('.wd-paper-scale');
  const doc = scaleEl && scaleEl.querySelector('.wd-doc');
  if (!doc) return;
  const pane = scope.querySelector('.wd-preview-pane') || scope.querySelector('.wd-saved-scroll') || wrap.parentElement;
  const avail = Math.max(220, (pane ? pane.clientWidth : wrap.clientWidth) - 34);
  const s = Math.min(1, avail / 794);
  scaleEl.style.transform = '';
  scaleEl.style.zoom = String(Math.max(0.25, s));
  wrap.style.height = 'auto';
}

export function openStudio(opts) {
  const o = opts || {};
  const quotes = o.quotes || [];
  const invoices = o.invoices || [];
  const toast = o.toast || (() => {});
  let cur = o.draft ? JSON.parse(JSON.stringify(o.draft)) : blankDraft('quote');
  if (!cur.items || !cur.items.length) cur.items = [{ desc: '', qty: 1, price: '' }];

  const numberFor = (d) => d.number || nextNumber(d.kind === 'invoice' ? invoices : quotes, d.kind === 'invoice' ? 'INV' : 'Q');

  const overlay = document.createElement('div');
  overlay.className = 'wd-studio';
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';

  const close = () => { overlay.remove(); document.body.style.overflow = ''; if (o.onClose) o.onClose(); };

  function refresh() {
    const scale = overlay.querySelector('#wdScale');
    if (scale) scale.innerHTML = docHTML(Object.assign({}, cur, { number: numberFor(cur) }));
    const sums = overlay.querySelector('#wdSums');
    if (sums) sums.innerHTML = sumsMarkup(cur);
    fitPapers(overlay);
  }

  function renderItems() {
    const host = overlay.querySelector('#wdItems');
    if (!host) return;
    host.innerHTML = cur.items.map((it, i) => `<div class="wd-item" data-row="${i}">
      <input data-f="desc" data-i="${i}" value="${esc(it.desc)}" placeholder="البند — مثال: تطبيق حجز مواعيد للعيادة">
      <input data-f="qty" data-i="${i}" type="number" min="1" step="1" inputmode="numeric" value="${esc(it.qty)}" placeholder="1">
      <input data-f="price" data-i="${i}" type="number" min="0" step="1" inputmode="numeric" value="${esc(it.price)}" placeholder="0">
      <button type="button" class="wd-del" data-del="${i}" title="امسح البند">✕</button>
    </div>`).join('');
  }

  function render() {
    overlay.innerHTML = studioMarkup(cur, numberFor(cur));
    wire();
    fitPapers(overlay);
  }

  function setItem(i, f, val) {
    if (!cur.items[i]) return;
    cur.items[i] = Object.assign({}, cur.items[i], { [f]: val });
  }

  function wire() {
    overlay.querySelectorAll('[data-f]').forEach((inp) => {
      // صفوف البنود مستمعينها مفوّضين على #wdItems تحت، عشان ما يضيعوش لما renderItems تعيد رسمهم
      if (inp.dataset.i != null) return;
      const f = inp.dataset.f;
      inp.addEventListener('input', () => {
        const val = inp.value;
        if (f === 'discount.value') cur.discount = Object.assign({}, cur.discount, { value: val });
        else if (f === 'discount.type') cur.discount = Object.assign({}, cur.discount, { type: val });
        else cur[f] = val;
        refresh();
      });
      if (inp.tagName === 'SELECT') inp.addEventListener('change', () => inp.dispatchEvent(new Event('input')));
    });

    // البنود: تفويض على الحاوية نفسها (هي ما بتتبدلش، اللي بيتبدل محتواها)
    const itemsHost = overlay.querySelector('#wdItems');
    if (itemsHost) {
      itemsHost.addEventListener('input', (ev) => {
        const inp = ev.target && ev.target.closest ? ev.target.closest('[data-f]') : null;
        if (!inp || inp.dataset.i == null) return;
        setItem(Number(inp.dataset.i), inp.dataset.f, inp.value);
        refresh();
      });
      itemsHost.addEventListener('click', (ev) => {
        const b = ev.target && ev.target.closest ? ev.target.closest('[data-del]') : null;
        if (!b) return;
        ev.preventDefault();
        const i = Number(b.dataset.del);
        if (cur.items.length === 1) { cur.items = [{ desc: '', qty: 1, price: '' }]; }
        else cur.items.splice(i, 1);
        renderItems();
        refresh();
      });
    }

    const add = overlay.querySelector('#wdAddItem');
    if (add) add.addEventListener('click', () => {
      cur.items.push({ desc: '', qty: 1, price: '' });
      renderItems();
      refresh();
      const rows = overlay.querySelectorAll('#wdItems .wd-item input[data-f="desc"]');
      if (rows.length) rows[rows.length - 1].focus();
    });

    overlay.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.kind === cur.kind) return;
      const next = blankDraft(b.dataset.kind);
      cur = Object.assign(next, {
        id: cur.id, number: '', clientName: cur.clientName, company: cur.company, clientPhone: cur.clientPhone,
        subject: cur.subject, items: cur.items, discount: cur.discount, notes: cur.notes, date: cur.date,
      });
      render();
    }));

    const cancel = overlay.querySelector('#wdCancel');
    if (cancel) cancel.addEventListener('click', () => {
      const t = totals(cur);
      if (t.count && !confirm('تقفل من غير ما تحفظ المستند؟')) return;
      close();
    });

    const tog = overlay.querySelector('#wdPreviewToggle');
    if (tog) tog.addEventListener('click', () => { overlay.classList.toggle('show-preview'); fitPapers(overlay); });

    const save = overlay.querySelector('#wdSave');
    if (save) save.addEventListener('click', () => saveDoc());
  }

  async function saveDoc() {
    const err = overlay.querySelector('#wdErr');
    const fail = (msg) => { if (err) { err.hidden = false; err.textContent = msg; } toast(msg); };
    if (!String(cur.clientName || '').trim()) return fail('اكتب اسم العميل الأول');
    const t = totals(cur);
    if (!t.count) return fail('ضيف بند واحد على الأقل بوصف وسعر');
    const bad = (cur.items || []).find((it) => String(it.desc || '').trim() && !num(it.price));
    if (bad) return fail('البند «' + String(bad.desc).slice(0, 30) + '» من غير سعر');
    if (t.total <= 0) return fail('الإجمالي صفر — راجع الأسعار أو الخصم');

    const doc = Object.assign({}, cur, {
      number: numberFor(cur),
      items: t.items.map((it) => ({ desc: String(it.desc || '').trim(), qty: num(it.qty || 1), price: num(it.price) })),
      discount: { type: (cur.discount && cur.discount.type) || 'amount', value: num(cur.discount && cur.discount.value) },
      total: t.total,
      subtotal: t.subtotal,
      updatedAt: new Date().toISOString(),
    });
    const btn = overlay.querySelector('#wdSave');
    if (btn) { btn.disabled = true; btn.textContent = 'بيحفظ…'; }
    let savedDoc = doc;
    try {
      savedDoc = (await (o.onSave ? o.onSave(doc) : doc)) || doc;
      cur = savedDoc;
      showSaved(savedDoc);
      toast(`اتحفظ ${savedDoc.number} في المكتب`);
    } catch (e) {
      if (btn) { btn.disabled = false; btn.textContent = 'احفظ واطلع PDF'; }
      fail('الحفظ فشل: ' + (e && (e.message || e.code) ? (e.message || e.code) : e));
      return;
    }
    // بعد الحفظ: نزّل الـPDF على طول
    try {
      const { blob, filename } = await buildPdf(savedDoc);
      saveBlob(blob, filename);
    } catch (e) {
      toast('المستند اتحفظ، بس تحميل الـPDF محتاج نت — دوس «تحميل PDF» تاني');
    }
  }

  function showSaved(doc) {
    overlay.remove();
    const view = document.createElement('div');
    view.className = 'wd-saved';
    const isQuote = doc.kind !== 'invoice';
    view.innerHTML = `<div class="wd-saved-bar">
        <span class="ok">✔ ${esc(doc.number)} اتحفظ في المكتب</span>
        <div class="wd-bar-spacer"></div>
        <button type="button" class="wd-btn primary" id="wdPdf">تحميل PDF</button>
        <button type="button" class="wd-btn" id="wdShare">مشاركة</button>
        ${isQuote && o.onConvert ? '<button type="button" class="wd-btn" id="wdToInvoice">حوّله لفاتورة</button>' : ''}
        <button type="button" class="wd-btn ghost" id="wdEdit">تعديل</button>
        <button type="button" class="wd-btn ghost" id="wdNew">مستند جديد</button>
        <button type="button" class="wd-btn ghost" id="wdClose">رجوع للمكتب</button>
      </div>
      <div class="wd-saved-scroll"><div class="wd-paper-wrap"><div class="wd-paper-scale">${docHTML(doc)}</div></div></div>`;
    document.body.appendChild(view);
    document.body.style.overflow = 'hidden';
    fitPapers(view);
    setTimeout(() => fitPapers(view), 350);
    const onResize = () => fitPapers(view);
    window.addEventListener('resize', onResize);

    const done = () => { window.removeEventListener('resize', onResize); view.remove(); document.body.style.overflow = ''; if (o.onClose) o.onClose(); };
    const busy = async (btn, fn) => {
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'لحظة…';
      try { await fn(); } catch (e) { toast('حصلت مشكلة: ' + (e && e.message ? e.message : e)); }
      finally { btn.disabled = false; btn.textContent = label; }
    };
    view.querySelector('#wdPdf').addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const { blob, filename } = await buildPdf(doc);
      saveBlob(blob, filename);
      toast('الـPDF نزل — تقدر تبعته للعميل');
    }));
    view.querySelector('#wdShare').addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const r = await sharePdf(doc);
      if (r === 'downloaded') toast('المشاركة مش متاحة هنا — الـPDF نزل على الجهاز');
    }));
    const ti = view.querySelector('#wdToInvoice');
    if (ti) ti.addEventListener('click', () => {
      const inv = o.onConvert(doc);
      if (inv) { view.remove(); document.body.style.overflow = ''; showSaved(inv); toast(`اتعملت الفاتورة ${inv.number}`); }
    });
    view.querySelector('#wdEdit').addEventListener('click', () => { view.remove(); document.body.style.overflow = ''; openStudio(Object.assign({}, o, { draft: doc })); });
    view.querySelector('#wdNew').addEventListener('click', () => { view.remove(); document.body.style.overflow = ''; openStudio(Object.assign({}, o, { draft: null })); });
    view.querySelector('#wdClose').addEventListener('click', done);
  }

  render();
  return { close };
}

export async function downloadPdf(doc) {
  const { blob, filename } = await buildPdf(doc);
  saveBlob(blob, filename);
  return filename;
}

export function printDoc(doc) {
  const host = document.createElement('div');
  host.className = 'wd-printroot';
  host.innerHTML = docHTML(doc);
  document.body.appendChild(host);
  document.body.classList.add('wd-printing');
  const cleanup = () => {
    document.body.classList.remove('wd-printing');
    host.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    try { window.print(); } catch (e) { /* ignore */ }
    setTimeout(cleanup, 1500);
  }, 120);
}
