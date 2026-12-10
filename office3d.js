// office3d.js — مشهد المكتب ثلاثي الأبعاد (Three.js)
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const ZONE_W = 4.6;
const ZONE_D = 3.4;
const FLOOR_W = 27;
const FLOOR_D = 19;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeLabel(text, opts = {}) {
  const {
    bg = 'rgba(8,26,20,0.88)',
    color = '#f4ecda',
    fontSize = 44,
    border = 'rgba(201,162,39,0.85)',
    worldHeight = 0.42,
  } = opts;

  const pad = 22;
  const dpr = 2;
  const probe = document.createElement('canvas').getContext('2d');
  const font = `700 ${fontSize}px "Segoe UI", system-ui, "Noto Naskh Arabic", Tahoma, sans-serif`;
  probe.font = font;
  probe.direction = 'rtl';
  const textW = Math.ceil(probe.measureText(text).width);
  const w = textW + pad * 2;
  const h = fontSize + pad;

  const canvas = document.createElement('canvas');
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.font = font;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  roundRect(ctx, 1.5, 1.5, w - 3, h - 3, 14);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  const scale = worldHeight / h;
  sprite.scale.set(w * scale, h * scale, 1);
  return sprite;
}

function makeAvatar(member, presenceColor) {
  const group = new THREE.Group();
  group.userData.memberId = member.id;

  const bodyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(member.color), roughness: 0.65, metalness: 0.05 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.55, 6, 12), bodyMat);
  body.position.y = 0.62;
  body.userData.memberId = member.id;
  group.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0xf0cfae, roughness: 0.8 })
  );
  head.position.y = 1.26;
  head.userData.memberId = member.id;
  group.add(head);

  // ظل بسيط تحت الشخص
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  group.add(shadow);

  // حلقة حالة التواجد
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.5, 26),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(presenceColor), transparent: true, opacity: 0.95, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  group.add(ring);

  // منطقة ضغط أوسع حول الشخص (شفافة) عشان الضغط على الأفاتار يبقى سهل على الموبايل والماوس
  const hit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 1.8, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hit.position.y = 0.9;
  hit.userData.memberId = member.id;
  group.add(hit);

  const firstName = member.name.split(' ')[0];
  const label = makeLabel(firstName, { fontSize: 40, worldHeight: 0.44, bg: 'rgba(8,26,20,0.82)' });
  label.position.y = 1.95;
  group.add(label);

  return group;
}

export function createOffice(container, opts = {}) {
  const { onSelectMember = () => {}, onSelectZone = () => {}, onOpenBoard = () => {}, onLayoutChange = () => {} } = opts;

  const canvas = container.querySelector('canvas') || container;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x071a14, 34, 62);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
  const target = new THREE.Vector3(0, 0, 0.5);
  const orbit = { theta: 0, phi: 0.74, radius: 29 };

  function applyCamera() {
    const r = orbit.radius;
    camera.position.set(
      target.x + r * Math.sin(orbit.theta) * Math.cos(orbit.phi),
      target.y + r * Math.sin(orbit.phi),
      target.z + r * Math.cos(orbit.theta) * Math.cos(orbit.phi)
    );
    camera.lookAt(target);
  }
  applyCamera();

  // إضاءة
  scene.add(new THREE.HemisphereLight(0xdfeee6, 0x08160f, 1.05));
  const dir = new THREE.DirectionalLight(0xfff2d0, 1.15);
  dir.position.set(9, 18, 12);
  scene.add(dir);
  const fill = new THREE.DirectionalLight(0x88c9b0, 0.45);
  fill.position.set(-12, 8, -10);
  scene.add(fill);

  // أرضية
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(FLOOR_W, FLOOR_D),
    new THREE.MeshStandardMaterial({ color: 0x10362a, roughness: 0.95, metalness: 0.02 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const grid = new THREE.GridHelper(FLOOR_W, 27, 0x1d5a46, 0x17493a);
  grid.position.y = 0.006;
  scene.add(grid);

  // حوائط خفيفة
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0c2c23, roughness: 0.9 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(FLOOR_W, 2.2, 0.25), wallMat);
  backWall.position.set(0, 1.1, -FLOOR_D / 2);
  scene.add(backWall);

  const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.2, FLOOR_D), wallMat);
  sideWall.position.set(-FLOOR_W / 2, 1.1, 0);
  scene.add(sideWall);

  const trimMat = new THREE.MeshBasicMaterial({ color: 0xc9a227 });
  const trim = new THREE.Mesh(new THREE.BoxGeometry(FLOOR_W, 0.07, 0.28), trimMat);
  trim.position.set(0, 2.2, -FLOOR_D / 2);
  scene.add(trim);

  const groups = {
    zones: new THREE.Group(),
    avatars: new THREE.Group(),
    props: new THREE.Group(),
  };
  scene.add(groups.zones, groups.avatars, groups.props);

  const pickables = []; // {object, kind, id}
  let zoneMeshes = {};
  let layoutEdit = false;
  let selectedMemberId = null;
  let state = null;

  function clearGroup(g) {
    while (g.children.length) {
      const c = g.children.pop();
      c.traverse?.((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) {
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          mats.forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
    }
  }

  function rebuild() {
    if (!state) return;
    clearGroup(groups.zones);
    clearGroup(groups.avatars);
    clearGroup(groups.props);
    pickables.length = 0;
    zoneMeshes = {};

    // مناطق الأقسام
    state.departments.forEach((dept) => {
      const g = new THREE.Group();
      g.position.set(dept.x, 0, dept.z);

      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(ZONE_W, ZONE_D),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(dept.color), transparent: true, opacity: 0.2, roughness: 1 })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.01;
      pad.userData = { kind: 'zone', id: dept.id };
      g.add(pad);
      pickables.push({ object: pad, kind: 'zone', id: dept.id });

      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.PlaneGeometry(ZONE_W, ZONE_D)),
        new THREE.LineBasicMaterial({ color: new THREE.Color(dept.color), transparent: true, opacity: 0.75 })
      );
      border.rotation.x = -Math.PI / 2;
      border.position.y = 0.02;
      g.add(border);

      // مكتبين لكل قسم
      const deskMat = new THREE.MeshStandardMaterial({ color: 0x1a4c3a, roughness: 0.7 });
      [-1.35, 1.35].forEach((dx) => {
        const desk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.62), deskMat);
        desk.position.set(dx, 0.44, -1.05);
        g.add(desk);
        const legGeo = new THREE.BoxGeometry(0.07, 0.44, 0.07);
        [-0.48, 0.48].forEach((lx) => {
          const leg = new THREE.Mesh(legGeo, deskMat);
          leg.position.set(dx + lx, 0.22, -1.05);
          g.add(leg);
        });
      });

      const label = makeLabel(dept.name, { fontSize: 44, worldHeight: 0.6, border: dept.color });
      label.position.set(0, 0.5, ZONE_D / 2 - 0.25);
      g.add(label);

      groups.zones.add(g);
      zoneMeshes[dept.id] = g;

      // أفاتارز القسم
      const people = state.members.filter((m) => m.departmentId === dept.id);
      const spots = [
        [-1.3, 0.45], [1.3, 0.45],
        [-1.3, 1.25], [1.3, 1.25],
        [0, 1.7],
      ];
      people.forEach((m, i) => {
        const spot = spots[i % spots.length];
        const presence = { online: '#37d39b', available: '#3fae86', busy: '#e2974a', away: '#8a94a6', offline: '#5b6b63' }[m.presence] || '#5b6b63';
        const av = makeAvatar(m, presence);
        av.position.set(dept.x + spot[0], 0, dept.z + spot[1]);
        if (selectedMemberId === m.id) av.scale.setScalar(1.14);
        groups.avatars.add(av);
        av.traverse((n) => {
          if (n.isMesh) pickables.push({ object: n, kind: 'member', id: m.id });
        });
      });
    });

    // غرفة الاجتماعات
    const room = new THREE.Group();
    room.position.set(state.layout.meetingRoom.x, 0, state.layout.meetingRoom.z);
    const roomPad = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 4),
      new THREE.MeshStandardMaterial({ color: 0x2f6f9e, transparent: true, opacity: 0.22 })
    );
    roomPad.rotation.x = -Math.PI / 2;
    roomPad.position.y = 0.012;
    roomPad.userData = { kind: 'room', id: 'meeting' };
    room.add(roomPad);
    pickables.push({ object: roomPad, kind: 'room', id: 'meeting' });

    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.12, 26),
      new THREE.MeshStandardMaterial({ color: 0x1f5c48, roughness: 0.6 })
    );
    table.position.y = 0.5;
    room.add(table);
    const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.5, 12), new THREE.MeshStandardMaterial({ color: 0x14483a }));
    tableLeg.position.y = 0.25;
    room.add(tableLeg);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const chair = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.08, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x26694f, roughness: 0.8 })
      );
      chair.position.set(Math.cos(a) * 1.75, 0.3, Math.sin(a) * 1.55);
      room.add(chair);
    }
    const roomLabel = makeLabel('غرفة الاجتماعات', { fontSize: 38, worldHeight: 0.38, border: '#2f6f9e' });
    roomLabel.position.set(0, 0.5, 2.05);
    room.add(roomLabel);
    groups.props.add(room);

    // لوحة المهام
    const board = new THREE.Group();
    board.position.set(state.layout.board.x, 0, state.layout.board.z);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.9, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x0d3b2e, roughness: 0.6 })
    );
    panel.position.y = 1.45;
    panel.userData = { kind: 'board', id: 'board' };
    board.add(panel);
    pickables.push({ object: panel, kind: 'board', id: 'board' });

    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(3.4, 1.9, 0.12)),
      new THREE.LineBasicMaterial({ color: 0xc9a227 })
    );
    frame.position.y = 1.45;
    board.add(frame);

    const boardLabel = makeLabel('لوحة المهام', { fontSize: 44, worldHeight: 0.44 });
    boardLabel.position.set(0, 1.55, 0.09);
    board.add(boardLabel);

    const legsMat = new THREE.MeshStandardMaterial({ color: 0x14483a });
    [-1.3, 1.3].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1), legsMat);
      leg.position.set(lx, 0.25, 0);
      board.add(leg);
    });
    groups.props.add(board);

    // استقبال
    const rec = new THREE.Group();
    rec.position.set(state.layout.reception.x, 0, state.layout.reception.z);
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.9, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x17523f, roughness: 0.7 })
    );
    counter.position.y = 0.45;
    counter.userData = { kind: 'reception', id: 'reception' };
    rec.add(counter);
    pickables.push({ object: counter, kind: 'reception', id: 'reception' });
    const recLabel = makeLabel('الاستقبال', { fontSize: 38, worldHeight: 0.38 });
    recLabel.position.set(0, 1.25, 0);
    rec.add(recLabel);
    const plantMat = new THREE.MeshStandardMaterial({ color: 0x2f7d55 });
    [-1.9, 1.9].forEach((px) => {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 12), new THREE.MeshStandardMaterial({ color: 0x7a5a34 }));
      pot.position.set(px, 0.17, 0);
      rec.add(pot);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), plantMat);
      bush.position.set(px, 0.55, 0);
      rec.add(bush);
    });
    groups.props.add(rec);
  }

  // ---------- تفاعل ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.02);
  const hitPoint = new THREE.Vector3();

  let dragging = false;
  let dragMoved = 0;
  let dragZoneId = null;
  let lastX = 0;
  let lastY = 0;
  let pinchDist = 0;

  function setPointer(ev) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function pick() {
    raycaster.setFromCamera(pointer, camera);
    const objs = pickables.map((p) => p.object);
    const hits = raycaster.intersectObjects(objs, false);
    if (!hits.length) return null;
    const found = pickables.find((p) => p.object === hits[0].object);
    return found || null;
  }

  function onPointerDown(ev) {
    if (ev.button === 2) return;
    dragging = true;
    dragMoved = 0;
    lastX = ev.clientX;
    lastY = ev.clientY;
    setPointer(ev);
    if (layoutEdit) {
      const hit = pick();
      if (hit && (hit.kind === 'zone' || hit.kind === 'room' || hit.kind === 'board' || hit.kind === 'reception')) {
        dragZoneId = hit.id;
        renderer.domElement.setPointerCapture?.(ev.pointerId);
      }
    }
  }

  function onPointerMove(ev) {
    if (!dragging) return;
    const dx = ev.clientX - lastX;
    const dy = ev.clientY - lastY;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    lastX = ev.clientX;
    lastY = ev.clientY;

    if (dragZoneId) {
      setPointer(ev);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        const x = Math.max(-12, Math.min(12, Math.round(hitPoint.x * 5) / 5));
        const z = Math.max(-8, Math.min(8, Math.round(hitPoint.z * 5) / 5));
        moveItem(dragZoneId, x, z);
      }
      return;
    }

    orbit.theta -= dx * 0.006;
    orbit.phi = Math.max(0.32, Math.min(1.32, orbit.phi + dy * 0.004));
    applyCamera();
  }

  function onPointerUp(ev) {
    if (!dragging) return;
    const wasZone = dragZoneId;
    dragging = false;
    dragZoneId = null;
    if (dragMoved < 7 && !wasZone) {
      setPointer(ev);
      const hit = pick();
      if (!hit) {
        onSelectZone(null);
        return;
      }
      if (hit.kind === 'member') onSelectMember(hit.id);
      else if (hit.kind === 'board') onOpenBoard();
      else if (hit.kind === 'zone') onSelectZone(hit.id);
      else if (hit.kind === 'room') onSelectZone('meeting');
    }
  }

  function moveItem(id, x, z) {
    if (!state) return;
    if (state.departments.some((d) => d.id === id)) {
      const dept = state.departments.find((d) => d.id === id);
      dept.x = x;
      dept.z = z;
      const g = zoneMeshes[id];
      if (g) g.position.set(x, 0, z);
      const members = state.members.filter((m) => m.departmentId === id);
      let i = 0;
      groups.avatars.children.forEach((av) => {
        const mid = av.userData.memberId;
        if (members.some((m) => m.id === mid)) {
          const spots = [[-1.3, 0.45], [1.3, 0.45], [-1.3, 1.25], [1.3, 1.25], [0, 1.7]];
          const s = spots[i % spots.length];
          av.position.set(x + s[0], 0, z + s[1]);
          i++;
        }
      });
      onLayoutChange('department', id, x, z);
    } else if (id === 'meeting') {
      state.layout.meetingRoom = { x, z };
      const g = groups.props.children.find((c) => c.position && c.children.some((n) => n.userData?.kind === 'room'));
      if (g) g.position.set(x, 0, z);
      onLayoutChange('meeting', id, x, z);
    } else if (id === 'board') {
      state.layout.board = { x, z };
      const g = groups.props.children.find((c) => c.children.some((n) => n.userData?.kind === 'board'));
      if (g) g.position.set(x, 0, z);
      onLayoutChange('board', id, x, z);
    } else if (id === 'reception') {
      state.layout.reception = { x, z };
      const g = groups.props.children.find((c) => c.children.some((n) => n.userData?.kind === 'reception'));
      if (g) g.position.set(x, 0, z);
      onLayoutChange('reception', id, x, z);
    }
  }

  function onWheel(ev) {
    ev.preventDefault();
    orbit.radius = Math.max(11, Math.min(44, orbit.radius + ev.deltaY * 0.02));
    applyCamera();
  }

  function onTouchStart(ev) {
    if (ev.touches.length === 2) {
      const [a, b] = ev.touches;
      pinchDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    }
  }
  function onTouchMove(ev) {
    if (ev.touches.length === 2 && pinchDist) {
      const [a, b] = ev.touches;
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      orbit.radius = Math.max(11, Math.min(44, orbit.radius * (pinchDist / d)));
      pinchDist = d;
      applyCamera();
      ev.preventDefault();
    }
  }

  const el = renderer.domElement;
  el.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('touchstart', onTouchStart, { passive: true });
  el.addEventListener('touchmove', onTouchMove, { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- حلقة الرسم ----------
  let running = true;
  function frame() {
    if (!running) return;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  frame();

  function resize() {
    const rect = container.getBoundingClientRect();
    const w = Math.max(320, rect.width);
    const h = Math.max(320, rect.height || 520);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  return {
    update(nextState) {
      state = nextState;
      rebuild();
    },
    setLayoutEdit(on) {
      layoutEdit = !!on;
      el.style.cursor = layoutEdit ? 'grab' : 'default';
    },
    setSelected(memberId) {
      selectedMemberId = memberId;
      rebuild();
    },
    focusDepartment(deptId) {
      const dept = state?.departments.find((d) => d.id === deptId);
      if (dept) {
        target.set(dept.x, 0, dept.z);
        orbit.radius = 17;
        applyCamera();
      }
    },
    focusMember(memberId) {
      const m = state?.members.find((x) => x.id === memberId);
      if (!m) return;
      const dept = state.departments.find((d) => d.id === m.departmentId);
      if (dept) {
        target.set(dept.x, 0, dept.z);
        orbit.radius = 15;
        applyCamera();
      }
    },
    resetView() {
      target.set(0, 0, 0.5);
      orbit.theta = 0;
      orbit.phi = 0.74;
      orbit.radius = 29;
      applyCamera();
    },
    dispose() {
      running = false;
      ro.disconnect();
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      renderer.dispose();
    },
  };
}
