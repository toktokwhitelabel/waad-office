// workfeed.js — الشغل الحقيقي
// بيقرأ data/workfeed.json ويحوّله لمهام مقروءة جوه المكتب.
// الملف بيتعدل وبيترفع على الريبو، فمفيش أرقام بتتكتب بالإيد جوه التطبيق.
// ملاحظة: مفيش أي فلوس في الملف ده — أرقام الشركة بتتسجل في Firestore من جوه التطبيق.

const STATE_TO_STATUS = { new: 'new', progress: 'progress', review: 'review', blocked: 'new', done: 'done' };

const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();

function normalize(raw) {
  const workstreams = (Array.isArray(raw && raw.workstreams) ? raw.workstreams : []).map((ws, i) => {
    const id = norm(ws.id) || 'ws-' + i;
    return {
      id,
      name: norm(ws.name) || id,
      dept: norm(ws.dept),
      area: norm(ws.area) || norm(ws.name),
      status: norm(ws.status) || 'progress',
      assignee: norm(ws.assignee),
      asOf: norm(ws.asOf),
      source: norm(ws.source),
      items: (Array.isArray(ws.items) ? ws.items : []).map((it, j) => ({
        id: id + '-i' + j,
        title: norm(it.title),
        state: norm(it.state) || 'new',
        due: norm(it.due),
        asOf: norm(it.asOf) || norm(ws.asOf),
        source: norm(it.source) || norm(ws.source),
        needsOwner: !!it.needsOwner,
      })),
    };
  });
  return {
    schema: raw && raw.schema,
    states: (raw && raw.states) || null,
    updatedAt: norm(raw && raw.updatedAt),
    updatedBy: norm(raw && raw.updatedBy),
    workstreams,
  };
}

export async function loadWorkfeed(url) {
  const target = url || './data/workfeed.json';
  const res = await fetch(target + (target.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
  if (!res.ok) throw new Error('workfeed HTTP ' + res.status);
  return normalize(await res.json());
}

// بيحوّل بنود الشغل الحقيقي لمهام (id بيبدأ بـ lf- عشان تفضل للقراءة بس)
export function toTasks(feed, state) {
  if (!feed) return [];
  const depts = (state && state.departments) || [];
  const members = (state && state.members) || [];
  const deptByName = new Map(depts.map((d) => [norm(d.name), d]));
  const memberByKey = new Map();
  members.forEach((m) => {
    [m.id, m.email, m.name].forEach((k) => {
      const key = norm(k).toLowerCase();
      if (key) memberByKey.set(key, m);
    });
  });
  const out = [];
  feed.workstreams.forEach((ws) => {
    const dept = deptByName.get(ws.dept) || null;
    const assignee = ws.assignee ? memberByKey.get(ws.assignee.toLowerCase()) : null;
    ws.items.forEach((it) => {
      out.push({
        id: 'lf-' + it.id,
        live: true,
        title: it.title,
        project: ws.name,
        workstream: ws.name,
        workstreamId: ws.id,
        departmentId: assignee ? assignee.departmentId : (dept ? dept.id : ''),
        ownerId: assignee ? assignee.id : '',
        status: STATE_TO_STATUS[it.state] || 'new',
        liveState: it.state,
        blocked: it.state === 'blocked',
        due: it.due,
        priority: it.needsOwner ? 'عالية' : 'متوسطة',
        needsOwner: !!it.needsOwner,
        output: it.source,
        source: it.source,
        asOf: it.asOf,
        demo: false,
      });
    });
  });
  return out;
}

// ملخص سريع للشغل الحقيقي: كام شغال وكام متوقف
export function summary(feed, state) {
  const tasks = toTasks(feed, state);
  const open = tasks.filter((t) => t.status !== 'done');
  return {
    total: tasks.length,
    open: open.length,
    blocked: open.filter((t) => t.blocked).length,
    done: tasks.filter((t) => t.status === 'done').length,
    workstreams: (feed ? feed.workstreams.length : 0),
    updatedAt: (feed && feed.updatedAt) || '',
  };
}
