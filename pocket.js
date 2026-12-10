// pocket.js — «شركة في جيبك»: شاشة واحدة ب٣ قرارات مستنياك، وكل قرار بزرار واحد.
// بتقرا من حالة المكتب الحقيقية (window.OFFICE) وبتبعت الطلب للموظف في office_requests.
(function () {
  const T = {
    ar: (n) => (n || 0).toLocaleString('ar-EG'),
    day: () => new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }),
    today: () => new Date().toISOString().slice(0, 10),
    hour: () => new Date().getHours(),
  };
  const greet = () => (T.hour() < 12 ? 'صباح الخير' : T.hour() < 18 ? 'مساء الخير' : 'مساء الخير');

  const money = (n) => (Number(n) || 0).toLocaleString('ar-EG') + ' ج';

  function open() {
    return window.OFFICE && window.OFFICE.state ? window.OFFICE : null;
  }

  function buildDecisions() {
    const O = open();
    if (!O) return [];
    const S = O.state;
    const today = T.today();
    const out = [];
    const members = (S.members || []).filter((m) => !m.isOwner && m.kind !== 'ai');

    const owner = (id) => (S.members || []).find((m) => m.id === id) || null;
    const lateInvoices = (S.invoices || []).filter((i) => !i.demo && i.status !== 'مدفوعة' && i.dueDate && i.dueDate < today);
    if (lateInvoices.length) {
      const sum = lateInvoices.reduce((a, i) => a + (Number(i.total) || 0), 0);
      out.push({
        id: 'inv',
        tone: 'money',
        title: `${T.ar(lateInvoices.length)} فاتورة متأخرة عن التحصيل`,
        why: sum ? `${money(sum)} مستحقة — محتاجة متابعة مع العميل` : 'مستحقة — محتاجة متابعة مع العميل',
        ask: 'تابع الفواتير المتأخرة النهاردة وابعتلي موقف كل عميل قبل آخر اليوم.',
        to: members.find((m) => /سارة|محاسب|إدار/.test((m.name || '') + (m.title || ''))) || null,
      });
    }
    const blocked = (S.tasks || []).filter((t) => !t.demo && t.blocked && t.status !== 'done');
    if (blocked.length) {
      const t = blocked[0];
      out.push({
        id: 'blk-' + t.id,
        tone: 'blocked',
        title: `${T.ar(blocked.length)} مهمة متوقفة`,
        why: `أقدمها: ${t.title}`,
        ask: `المهمة «${t.title}» واقفة — شوف اللي بيمنعها ورجّعها تتحرك النهاردة، وقولي إيه اللي كان واقفها.`,
        to: owner(t.ownerId),
      });
    }
    const overdue = (S.tasks || []).filter((t) => !t.demo && t.due && t.due < today && t.status !== 'done');
    if (overdue.length) {
      const t = overdue[0];
      out.push({
        id: 'due-' + t.id,
        tone: 'late',
        title: `${T.ar(overdue.length)} مهمة متأخرة`,
        why: `أقدمها: ${t.title}`,
        ask: `المهمة «${t.title}» فاتت ميعادها — خلّصها أو قوللي إيه الجديد فيها قبل بكرة.`,
        to: owner(t.ownerId),
      });
    }
    const quotes = (S.quotes || []).filter((q) => !q.demo && q.status === 'مُرسل');
    if (quotes.length) {
      const q = quotes[0];
      out.push({
        id: 'quo-' + q.id,
        tone: 'money',
        title: `${T.ar(quotes.length)} عرض سعر مستني رد`,
        why: `أقدمها: ${q.clientName || 'عميل'}`,
        ask: `كلّم العميل بخصوص عرض السعر بتاعه، وابعتلي رد نهائي النهاردة.`,
        to: members.find((m) => /مبيعات|تطوير/.test((m.departmentId || '') + (m.title || ''))) || null,
      });
    }
    return out.slice(0, 3);
  }

  const sent = new Map(); // decisionId -> requestId

  function requestFor(decisionId) {
    const O = open();
    if (!O) return null;
    const id = sent.get(decisionId);
    if (!id) return null;
    return (O.state.requests || []).find((r) => r.id === id) || null;
  }

  function css() {
    return `
    #pocket{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;gap:0;
      background:radial-gradient(120% 60% at 50% 0%,#16241f 0%,#0b1310 60%,#080f0c 100%);
      color:#e9f0ea;font-family:inherit;overflow:auto;padding:22px 18px calc(22px + env(safe-area-inset-bottom));
      animation:pocketIn .32s ease both}
    @keyframes pocketIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
    #pocket .pk-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:18px}
    #pocket .pk-hi{font-size:13px;color:#8fa79b;letter-spacing:.2px}
    #pocket .pk-name{font-size:22px;font-weight:700;margin-top:2px}
    #pocket .pk-date{font-size:12px;color:#7d9288;margin-top:6px}
    #pocket .pk-close{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);color:#c9d6cf;
      border-radius:12px;padding:8px 12px;font-size:12px;cursor:pointer}
    #pocket .pk-count{display:flex;align-items:baseline;gap:8px;margin:0 0 14px}
    #pocket .pk-count b{font-size:30px;color:#e7c65a;font-variant-numeric:tabular-nums}
    #pocket .pk-count span{font-size:13px;color:#8fa79b}
    #pocket .pk-card{background:linear-gradient(180deg,#13221c 0%,#101b16 100%);border:1px solid rgba(255,255,255,.06);
      border-radius:18px;padding:16px;margin-bottom:12px;box-shadow:0 10px 30px rgba(0,0,0,.35)}
    #pocket .pk-card[data-tone=money]{border-inline-start:3px solid #c9a227}
    #pocket .pk-card[data-tone=blocked]{border-inline-start:3px solid #e2974a}
    #pocket .pk-card[data-tone=late]{border-inline-start:3px solid #d96b6b}
    #pocket .pk-title{font-size:16px;font-weight:700;line-height:1.5}
    #pocket .pk-why{font-size:13px;color:#9db0a6;line-height:1.7;margin-top:6px}
    #pocket .pk-who{font-size:12px;color:#7d9288;margin-top:10px}
    #pocket .pk-actions{display:flex;gap:8px;margin-top:14px}
    #pocket .pk-yes{flex:1;background:#c9a227;color:#151006;border:0;border-radius:12px;padding:12px 14px;
      font-size:15px;font-weight:700;cursor:pointer;transition:transform .12s ease,filter .12s ease}
    #pocket .pk-yes:hover{filter:brightness(1.06)}
    #pocket .pk-yes:active{transform:scale(.985)}
    #pocket .pk-no{background:transparent;color:#8fa79b;border:1px solid rgba(255,255,255,.1);border-radius:12px;
      padding:12px 14px;font-size:13px;cursor:pointer}
    #pocket .pk-state{margin-top:12px;font-size:13px;display:flex;align-items:center;gap:8px;color:#9db0a6}
    #pocket .pk-dot{width:8px;height:8px;border-radius:50%;background:#c9a227;animation:pkPulse 1.4s infinite}
    @keyframes pkPulse{0%,100%{opacity:.35}50%{opacity:1}}
    #pocket .pk-reply{margin-top:12px;background:rgba(201,162,39,.08);border:1px solid rgba(201,162,39,.22);
      border-radius:14px;padding:12px;font-size:13.5px;line-height:1.8;color:#eadfbe}
    #pocket .pk-reply b{display:block;font-size:11px;color:#c9a227;margin-bottom:6px;letter-spacing:.3px}
    #pocket .pk-empty{text-align:center;padding:40px 10px;color:#8fa79b}
    #pocket .pk-empty b{display:block;color:#e9f0ea;font-size:16px;margin-bottom:8px}
    #pocket .pk-foot{margin-top:auto;padding-top:18px;font-size:11.5px;color:#5f7269;text-align:center}
    `;
  }

  function render() {
    const O = open();
    const host = document.getElementById('pocket');
    if (!O || !host) return;
    const S = O.state;
    const me = (S.members || []).find((m) => m.isOwner) || { name: 'فارس' };
    const decisions = buildDecisions();
    const pending = decisions.filter((d) => { const r = requestFor(d.id); return r && r.status !== 'اترد'; }).length;

    const cards = decisions.map((d) => {
      const r = requestFor(d.id);
      const who = d.to ? `هيتبعت لـ ${d.to.name}` : 'مفيش موظف محدد — هيتسجل عندك';
      const state = !r
        ? `<div class="pk-actions"><button class="pk-yes" data-ok="${d.id}">موافق</button><button class="pk-no" data-skip="${d.id}">مش دلوقتي</button></div>`
        : r.reply
          ? `<div class="pk-state">اترد · ${new Date(r.repliedAt || r.updatedAt || Date.now()).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</div>
             <div class="pk-reply"><b>الرد</b>${escapeHtml(r.reply)}</div>`
          : `<div class="pk-state"><span class="pk-dot"></span>اتسجل وبعتناه — مستني الرد</div>`;
      return `<div class="pk-card" data-tone="${d.tone}">
        <div class="pk-title">${escapeHtml(d.title)}</div>
        <div class="pk-why">${escapeHtml(d.why)}</div>
        <div class="pk-who">${escapeHtml(who)}</div>
        ${state}
      </div>`;
    }).join('');

    host.innerHTML = `
      <style>${css()}</style>
      <div class="pk-top">
        <div>
          <div class="pk-hi">${greet()} يا ${escapeHtml((me.name || '').split(' ')[0])}</div>
          <div class="pk-name">شركة في جيبك</div>
          <div class="pk-date">${T.day()}</div>
        </div>
        <button class="pk-close" data-close="1">المكتب</button>
      </div>
      ${decisions.length ? `<div class="pk-count"><b>${T.ar(decisions.length)}</b><span>قرارات مستنياك${pending ? ` · ${T.ar(pending)} اتبعتت ومستنية رد` : ''}</span></div>` : ''}
      ${decisions.length ? cards : `<div class="pk-empty"><b>مفيش قرارات مستنياك دلوقتي</b>كل اللي محتاج قرار اتحرك. لو حابب تشوف التفاصيل، افتح المكتب.</div>`}
      <div class="pk-foot">الموافقة بتبعت الطلب للموظف المسؤول، والرد بيرجع هنا في نفس الشاشة.</div>
    `;
    wire(host, decisions);
  }

  function wire(host, decisions) {
    host.querySelectorAll('[data-ok]').forEach((b) => b.addEventListener('click', () => approve(b.dataset.ok, decisions)));
    host.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', () => { b.closest('.pk-card').style.display = 'none'; }));
    const close = host.querySelector('[data-close]');
    if (close) close.addEventListener('click', () => hide());
  }

  function approve(decisionId, decisions) {
    const O = open();
    const d = decisions.find((x) => x.id === decisionId);
    if (!O || !d) return;
    const now = new Date().toISOString();
    const id = 'req' + Math.random().toString(36).slice(2, 10);
    O.state.requests.push({
      id,
      memberId: d.to ? d.to.id : '',
      memberName: d.to ? d.to.name : '',
      departmentId: d.to ? d.to.departmentId || '' : '',
      text: d.ask,
      status: 'مستلم',
      connected: !!(d.to && d.to.id),
      createdBy: 'شاشة الجيب',
      createdAt: now,
      updatedAt: now,
      agentId: null,
      reply: null,
      repliedAt: null,
      thread: [{ role: 'user', text: d.ask, at: now }],
    });
    sent.set(decisionId, id);
    O.persist();
    O.toast && O.toast('اتبعت — هيرجعلك الرد هنا');
    render();
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function show() {
    let host = document.getElementById('pocket');
    if (!host) {
      host = document.createElement('div');
      host.id = 'pocket';
      document.body.appendChild(host);
    }
    host.hidden = false;
    render();
    tick();
  }

  function hide() {
    const host = document.getElementById('pocket');
    if (host) host.hidden = true;
  }

  let lastStamp = '';
  function tick() {
    const host = document.getElementById('pocket');
    if (!host || host.hidden) return;
    const O = open();
    if (!O) return;
    const stamp = JSON.stringify((O.state.requests || []).map((r) => [r.id, r.status, r.reply ? 1 : 0]));
    if (stamp !== lastStamp) { lastStamp = stamp; render(); }
    setTimeout(tick, 1200);
  }

  // الاستخدام: #/pocket يفتح الشاشة، أو زرار في الهيدر
  function route() {
    if (location.hash === '#/pocket') return show();
    const narrow = window.matchMedia('(max-width: 820px)').matches;
    if (narrow && (!location.hash || location.hash === '#/')) show();
  }
  window.addEventListener('hashchange', route);
  const boot = setInterval(() => {
    if (!open()) return;
    clearInterval(boot);
    route();
    const btn = document.querySelector('[data-pocket]');
    if (btn) btn.addEventListener('click', show);
  }, 400);
})();
