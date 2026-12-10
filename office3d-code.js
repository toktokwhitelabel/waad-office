// office3d.js — مشهد المكتب ثلاثي الأبعاد (Three.js)
// شركة الوعد: أرضية وحوائط بالهوية، استقبال بلوجو وسجادة، غرفة اجتماعات حقيقية،
// شاشة أرقام الشركة، شاشة مهام النهاردة، وأفاتارز بتمشي وتشتغل على مهامها الحقيقية.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const ZONE_W = 4.6;
const ZONE_D = 3.4;
const FLOOR_W = 32;
const FLOOR_D = 26;

const GOLD = 0xc9a227;
const GREEN_DARK = 0x0b2b22;
const GREEN_FLOOR = 0x11402f;

const FONT = '"Segoe UI", system-ui, "Noto Naskh Arabic", Tahoma, sans-serif';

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
    bg = 'rgba(8,26,20,0.9)',
    color = '#f4ecda',
    fontSize = 44,
    border = 'rgba(201,162,39,0.9)',
    worldHeight = 0.42,
  } = opts;

  const pad = 22;
  const dpr = 2;
  const probe = document.createElement('canvas').getContext('2d');
  const font = `700 ${fontSize}px ${FONT}`;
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
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  sprite.renderOrder = 12;
  const scale = worldHeight / h;
  sprite.scale.set(w * scale, h * scale, 1);
  sprite.userData.text = text;
  return sprite;
}

function setLabelText(sprite, text, opts = {}) {
  if (!sprite || sprite.userData.text === text) return sprite;
  const fresh = makeLabel(text, opts);
  if (sprite.material.map) sprite.material.map.dispose();
  sprite.material.map = fresh.material.map;
  sprite.material.needsUpdate = true;
  sprite.scale.copy(fresh.scale);
  fresh.material.dispose();
  sprite.userData.text = text;
  return sprite;
}

// لوحة مرسومة على كانفس (شاشات وأرقام)
function makeScreenMesh(w, h, draw) {
  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * 128 * dpr);
  canvas.height = Math.round(h * 128 * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
  mesh.userData.paint = (data) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    draw(ctx, canvas.width / dpr, canvas.height / dpr, data || {});
    tex.needsUpdate = true;
  };
  mesh.userData.paint({});
  return mesh;
}

const PRESENCE_COLORS = { online: '#37d39b', available: '#3fae86', busy: '#e2974a', away: '#8a94a6', offline: '#5b6b63' };

function makeAvatar(member, color) {
  const group = new THREE.Group();
  group.userData.memberId = member.id;

  const hash = Array.from(String(member.id || member.name || 'x')).reduce((a, c) => a + c.charCodeAt(0), 0);
  const shades = ['#1d6450', '#20594b', '#1a5a52', '#25614a', '#1e5f58'];
  const shade = shades[hash % shades.length];
  const pose = hash % 3;
  const skin = new THREE.MeshStandardMaterial({ color: 0xf0cfae, roughness: 0.72, metalness: 0.02 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(shade), roughness: 0.55, metalness: 0.1, envMapIntensity: 0.7 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: 0x14302a, roughness: 0.9 });

  [-1, 1].forEach((side) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.24, 4, 10), trouserMat);
    leg.position.set(side * 0.1, 0.26, 0);
    leg.castShadow = true;
    leg.userData.memberId = member.id;
    group.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.24), new THREE.MeshStandardMaterial({ color: 0x0d211c, roughness: 0.7 }));
    shoe.position.set(side * 0.1, 0.035, 0.03);
    group.add(shoe);
  });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.44, 8, 16), bodyMat);
  body.position.y = 0.78;
  body.castShadow = true;
  body.userData.memberId = member.id;
  body.userData.isBody = true;
  group.add(body);

  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 12), bodyMat);
  shoulder.scale.set(1.08, 0.6, 0.92);
  shoulder.position.y = 1.02;
  shoulder.castShadow = true;
  shoulder.userData.memberId = member.id;
  shoulder.userData.isBody = true;
  group.add(shoulder);

  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.3, 4, 10), bodyMat);
    if (pose === 0) {
      arm.position.set(side * 0.28, 0.86, 0.12);
      arm.rotation.set(-1.0, 0, side * 0.12);
    } else if (pose === 1 && side === 1) {
      arm.position.set(0.3, 0.95, 0.08);
      arm.rotation.set(-1.35, 0, 0.12);
    } else {
      arm.position.set(side * 0.29, 0.78, 0.02);
      arm.rotation.set(0, 0, side * 0.12);
    }
    arm.castShadow = true;
    arm.userData.memberId = member.id;
    arm.userData.isBody = true;
    group.add(arm);
  });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.225, 22, 16), skin);
  head.position.y = 1.34;
  head.castShadow = true;
  head.userData.memberId = member.id;
  group.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.232, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.85 })
  );
  hair.position.y = 1.355;
  hair.rotation.x = -0.16;
  hair.userData.memberId = member.id;
  group.add(hair);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 8, 20), new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.35, metalness: 0.8 }));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.14;
  group.add(collar);

  // ظل ناعم تحت الأفاتار
  function softShadowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 1.05),
    new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, opacity: 0.9, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.013;
  group.add(shadow);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.52, 30),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(PRESENCE_COLORS[member.presence] || '#5b6b63'), transparent: true, opacity: 0.95, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  group.add(ring);
  group.userData.ring = ring;

  const hit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 1.8, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hit.position.y = 0.9;
  hit.userData.memberId = member.id;
  group.add(hit);

  const firstName = (member.name || '').split(' ')[0];
  const label = makeLabel(firstName, { fontSize: 34, worldHeight: 0.26, bg: 'rgba(6,22,17,0.82)', border: 'rgba(201,162,39,0.75)' });
  label.position.y = 1.95;
  group.add(label);
  group.userData.nameLabel = label;

  const status = makeLabel('متاح', {
    fontSize: 30,
    worldHeight: 0.26,
    bg: 'rgba(12,40,31,0.92)',
    color: '#9df0cd',
    border: 'rgba(201,162,39,0.55)',
  });
  status.position.y = 1.66;
  group.add(status);
  group.userData.statusLabel = status;

  return group;
}

export function createOffice(container, opts = {}) {
  const { onSelectMember = () => {}, onSelectZone = () => {}, onOpenBoard = () => {}, onLayoutChange = () => {} } = opts;

  const canvas = container.querySelector('canvas') || container;

  const isPhone = Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isPhone, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isPhone ? 1.6 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b2b21, 46, 120);

  // بيئة انعكاسات (سقف مضيء + أرضية داكنة) — بتخلي الزجاج والمعدن يبان فيهم عمق حقيقي
  function makeEnvTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#f6faf5');
    g.addColorStop(0.16, '#cfe3d6');
    g.addColorStop(0.4, '#2c5a49');
    g.addColorStop(0.62, '#123a2c');
    g.addColorStop(1, '#061a14');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 5; i++) {
      const lg = x.createLinearGradient(0, 8 + i * 13, 0, 44 + i * 13);
      lg.addColorStop(0, 'rgba(255,247,225,0.9)');
      lg.addColorStop(1, 'rgba(255,247,225,0)');
      x.fillStyle = lg; x.fillRect(0, 8 + i * 13, 1024, 36);
    }
    const gg = x.createRadialGradient(512, 296, 20, 512, 296, 520);
    gg.addColorStop(0, 'rgba(201,162,39,0.30)');
    gg.addColorStop(1, 'rgba(201,162,39,0)');
    x.fillStyle = gg; x.fillRect(0, 0, 1024, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const envTex = makeEnvTexture();
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(envTex);
  scene.environment = envRT.texture;
  envTex.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 220);
  const target = new THREE.Vector3(0, 0.5, 0.4);
  const orbit = { theta: 0.08, phi: isPhone ? 0.68 : 0.645, radius: isPhone ? 26 : 21.6 };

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

  // ---------- إضاءة: مفتاح دافي + هالة خضرا + ريم بارد ----------
  scene.add(new THREE.HemisphereLight(0xf2f8ff, 0x0d2f24, 0.95));
  scene.add(new THREE.AmbientLight(0x9fe6c8, 0.1));
  const dir = new THREE.DirectionalLight(0xfff8ea, 2.35);
  dir.position.set(13, 21, 15);
  dir.castShadow = true;
  dir.shadow.mapSize.set(isPhone ? 1024 : 2048, isPhone ? 1024 : 2048);
  dir.shadow.camera.left = -22;
  dir.shadow.camera.right = 22;
  dir.shadow.camera.top = 20;
  dir.shadow.camera.bottom = -20;
  dir.shadow.camera.near = 1;
  dir.shadow.camera.far = 70;
  dir.shadow.bias = -0.0006;
  dir.shadow.normalBias = 0.03;
  scene.add(dir);
  const rim = new THREE.DirectionalLight(0xbcdcff, 0.7);
  rim.position.set(-16, 11, -16);
  scene.add(rim);
  const warmFront = new THREE.PointLight(0xffd9a0, 55, 32, 2);
  warmFront.position.set(0, 5, 7.5);
  scene.add(warmFront);
  const warmBack = new THREE.PointLight(0xffd39a, 42, 30, 2);
  warmBack.position.set(0, 5, -8);
  scene.add(warmBack);
  const sideGlow = new THREE.PointLight(0xbfe9d2, 26, 26, 2);
  sideGlow.position.set(-12, 4.2, 0);
  scene.add(sideGlow);
  const sideGlow2 = new THREE.PointLight(0xffe2ae, 26, 26, 2);
  sideGlow2.position.set(12, 4.2, 0);
  scene.add(sideGlow2);

  // ---------- الأرضية والحوائط بالهوية ----------
  function makeFloorMaps() {
    const size = 512;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const x = c.getContext('2d');
    x.fillStyle = '#164434'; x.fillRect(0, 0, size, size);
    for (let i = 0; i < 2400; i++) {
      const a = Math.random();
      x.fillStyle = a > 0.5 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.05)';
      x.beginPath(); x.arc(Math.random() * size, Math.random() * size, Math.random() * 2.4 + 0.4, 0, 7); x.fill();
    }
    x.strokeStyle = 'rgba(0,0,0,0.42)'; x.lineWidth = 4;
    [0, size / 2].forEach((p) => {
      x.beginPath(); x.moveTo(p, 0); x.lineTo(p, size); x.stroke();
      x.beginPath(); x.moveTo(0, p); x.lineTo(size, p); x.stroke();
    });
    x.strokeStyle = 'rgba(201,162,39,0.14)'; x.lineWidth = 1.4;
    [size / 2, size - 3].forEach((p) => {
      x.beginPath(); x.moveTo(p, 0); x.lineTo(p, size); x.stroke();
      x.beginPath(); x.moveTo(0, p); x.lineTo(size, p); x.stroke();
    });
    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(8, 6.5);
    if ('colorSpace' in map) map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const rc = document.createElement('canvas'); rc.width = rc.height = 256;
    const rx = rc.getContext('2d');
    rx.fillStyle = '#8d8d8d'; rx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 300; i++) {
      const v = 90 + Math.random() * 120;
      rx.fillStyle = `rgba(${v},${v},${v},0.5)`;
      rx.beginPath(); rx.arc(Math.random() * 256, Math.random() * 256, Math.random() * 26 + 6, 0, 7); rx.fill();
    }
    const rough = new THREE.CanvasTexture(rc);
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
    rough.repeat.set(8, 6.5);
    return { map, rough };
  }
  const floorMaps = makeFloorMaps();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(FLOOR_W, FLOOR_D),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorMaps.map,
      roughnessMap: floorMaps.rough,
      roughness: 0.72,
      metalness: 0.22,
      envMapIntensity: 0.85,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(FLOOR_W, 16, GOLD, 0x1c5b45);
  grid.material.opacity = 0.05;
  grid.material.transparent = true;
  grid.position.y = 0.004;
  scene.add(grid);

  const wallMat = new THREE.MeshStandardMaterial({ color: GREEN_DARK, roughness: 0.85 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(FLOOR_W, 3.2, 0.25), wallMat);
  backWall.position.set(0, 1.6, -FLOOR_D / 2);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.2, FLOOR_D), wallMat);
  sideWall.position.set(-FLOOR_W / 2, 1.6, 0);
  sideWall.receiveShadow = true;
  scene.add(sideWall);

  const sideWall2 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.2, FLOOR_D), wallMat);
  sideWall2.position.set(FLOOR_W / 2, 1.6, 0);
  sideWall2.receiveShadow = true;
  scene.add(sideWall2);

  const trimMat = new THREE.MeshBasicMaterial({ color: GOLD });
  const trimBack = new THREE.Mesh(new THREE.BoxGeometry(FLOOR_W, 0.09, 0.3), trimMat);
  trimBack.position.set(0, 3.2, -FLOOR_D / 2);
  scene.add(trimBack);
  [-FLOOR_W / 2, FLOOR_W / 2].forEach((x) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, FLOOR_D), trimMat);
    t.position.set(x, 3.2, 0);
    scene.add(t);
  });

  const groups = {
    zones: new THREE.Group(),
    avatars: new THREE.Group(),
    props: new THREE.Group(),
    ambience: new THREE.Group(),
  };
  scene.add(groups.ambience, groups.zones, groups.avatars, groups.props);

  const pickables = [];
  let zoneMeshes = {};
  let layoutEdit = false;
  let selectedMemberId = null;
  let state = null;

  let numbersScreen = null;
  let meetingScreen = null;
  let meetingRoomGroup = null;
  let boardGroup = null;
  let receptionGroup = null;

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

  const todayISO = () => new Date().toISOString().slice(0, 10);

  function openTasksOf(memberId) {
    if (!state) return [];
    return (state.tasks || []).filter((t) => t.ownerId === memberId && t.status !== 'done');
  }

  function currentTaskOf(memberId) {
    const list = openTasksOf(memberId);
    if (!list.length) return null;
    const today = todayISO();
    const late = list.filter((t) => t.due && t.due < today);
    const todayList = list.filter((t) => t.due === today);
    return late[0] || todayList[0] || list[0];
  }

  function statusOf(member, av) {
    if (av && av.userData.mode === 'meeting') return { key: 'meeting', label: 'في اجتماع' };
    if (av && av.userData.mode === 'walking') {
      return av.userData.going === 'meeting' ? { key: 'walking', label: 'رايح الاجتماع' } : { key: 'walking', label: 'راجع مكتبه' };
    }
    if (currentTaskOf(member.id)) return { key: 'working', label: 'شغال' };
    if (member.presence === 'busy') return { key: 'busy', label: 'مشغول' };
    if (member.presence === 'away' || member.presence === 'offline') return { key: 'away', label: 'بعيد' };
    return { key: 'idle', label: 'متاح' };
  }

  const STATUS_STYLE = {
    meeting: { bg: 'rgba(24,74,120,0.95)', color: '#cfe6ff', border: 'rgba(120,190,255,0.8)' },
    walking: { bg: 'rgba(18,58,44,0.95)', color: '#9df0cd', border: 'rgba(201,162,39,0.7)' },
    working: { bg: 'rgba(16,64,46,0.95)', color: '#9df0cd', border: 'rgba(63,174,134,0.9)' },
    busy: { bg: 'rgba(84,52,16,0.95)', color: '#ffd9a3', border: 'rgba(226,151,74,0.9)' },
    away: { bg: 'rgba(30,44,40,0.95)', color: '#c3d0cb', border: 'rgba(138,148,166,0.8)' },
    idle: { bg: 'rgba(12,40,31,0.92)', color: '#9df0cd', border: 'rgba(201,162,39,0.55)' },
  };

  function homeSpotFor(member, indexInDept) {
    const spots = [
      [-1.3, 0.45], [1.3, 0.45],
      [-1.3, 1.25], [1.3, 1.25],
      [0, 1.7],
    ];
    const dept = state.departments.find((d) => d.id === member.departmentId) || { x: 0, z: 0 };
    const s = spots[indexInDept % spots.length];
    return { x: dept.x + s[0], z: dept.z + s[1] };
  }

  function meetingSpot(i) {
    const room = layoutOf().meetingRoom;
    const spots = [
      [-1.35, 0.55], [0, 0.75], [1.35, 0.55],
      [-1.35, -0.65], [0, -0.85], [1.35, -0.65],
      [1.9, 0], [-1.9, 0],
    ];
    const s = spots[i % spots.length];
    return { x: room.x + s[0], z: room.z + s[1] };
  }

  function layoutOf() {
    const l = (state && state.layout) || {};
    return {
      meetingRoom: l.meetingRoom || { x: 2, z: -10.8 },
      board: l.board || { x: 11.5, z: -11.6 },
      reception: l.reception || { x: 0, z: 8.8 },
    };
  }

  // ---------- بناء المشهد ----------
  // ديكور المكتب: نوافذ مدينة، كوافات إضاءة، صالة، مكتبة، نباتات، لمبات معلّقة
  function buildAmbience() {
    const amb = groups.ambience;
    const dark = new THREE.MeshStandardMaterial({ color: 0x0e2f24, roughness: 0.85, metalness: 0.05 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.5, metalness: 0.05 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xb9c2bd, roughness: 0.25, metalness: 0.9, envMapIntensity: 1.3 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.28, metalness: 0.92, envMapIntensity: 1.4 });
    const fabric = new THREE.MeshStandardMaterial({ color: 0x1d5a45, roughness: 0.96 });
    const glow = new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xffe9bd, emissiveIntensity: 1.5, roughness: 0.6 });
    const plantMat = new THREE.MeshStandardMaterial({ color: 0x2f7d55, roughness: 0.9 });
    const potMat = new THREE.MeshStandardMaterial({ color: 0x8a6a3f, roughness: 0.85 });

    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = true;
      amb.add(m);
      return m;
    };
    const plant = (x, z, sc = 1) => {
      add(new THREE.CylinderGeometry(0.3 * sc, 0.22 * sc, 0.42 * sc, 14), potMat, x, 0.21 * sc, z, 0, 0, 0, true);
      add(new THREE.SphereGeometry(0.42 * sc, 16, 12), plantMat, x, 0.72 * sc, z, 0, 0, 0, true);
      add(new THREE.SphereGeometry(0.3 * sc, 14, 10), plantMat, x + 0.16 * sc, 1.02 * sc, z + 0.1 * sc);
      add(new THREE.SphereGeometry(0.26 * sc, 14, 10), plantMat, x - 0.2 * sc, 0.95 * sc, z - 0.12 * sc);
    };

    // --- نوافذ بانورامية على الحائط الخلفي: مدينة بالليل ---
    const cw = 1024, ch = 320;
    const cityC = document.createElement('canvas'); cityC.width = cw; cityC.height = ch;
    const cx = cityC.getContext('2d');
    const sky = cx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#cfe4f4');
    sky.addColorStop(0.45, '#a9c9df');
    sky.addColorStop(0.75, '#8fb4cb');
    sky.addColorStop(1, '#7ea6bd');
    cx.fillStyle = sky; cx.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 46; i++) {
      const bw = 14 + Math.random() * 44;
      const bh = 40 + Math.random() * 190;
      const bx = Math.random() * (cw - bw);
      cx.fillStyle = 'rgba(38,62,78,0.88)';
      cx.fillRect(bx, ch - bh, bw, bh);
      for (let wy = ch - bh + 8; wy < ch - 8; wy += 12) {
        for (let wx = bx + 5; wx < bx + bw - 5; wx += 9) {
          if (Math.random() > 0.55) {
            cx.fillStyle = Math.random() > 0.6 ? 'rgba(255,255,255,0.9)' : 'rgba(214,236,250,0.75)';
            cx.fillRect(wx, wy, 3.4, 4.6);
          }
        }
      }
    }
    const cityTex = new THREE.CanvasTexture(cityC);
    if ('colorSpace' in cityTex) cityTex.colorSpace = THREE.SRGBColorSpace;
    const cityMat = new THREE.MeshStandardMaterial({ color: 0x0a2028, emissive: 0xffffff, emissiveMap: cityTex, emissiveIntensity: 1.9, roughness: 0.35, metalness: 0.2 });
    const winH = 1.75, winW = 27;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), cityMat);
    win.position.set(0, 2.05, -FLOOR_D / 2 + 0.16);
    amb.add(win);
    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(winW, winH),
      new THREE.MeshPhysicalMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0, transmission: 0.8, thickness: 0.3 })
    );
    glassPane.position.set(0, 2.05, -FLOOR_D / 2 + 0.2);
    amb.add(glassPane);
    for (let i = -3; i <= 3; i++) {
      add(new THREE.BoxGeometry(0.08, winH + 0.1, 0.12), metal, i * (winW / 7), 2.05, -FLOOR_D / 2 + 0.26);
    }
    add(new THREE.BoxGeometry(winW + 0.2, 0.1, 0.16), goldMat, 0, 2.95, -FLOOR_D / 2 + 0.26);
    add(new THREE.BoxGeometry(winW + 0.2, 0.1, 0.16), goldMat, 0, 1.15, -FLOOR_D / 2 + 0.26);

    // --- كوافات إضاءة على طول الحوائط ---
    add(new THREE.BoxGeometry(FLOOR_W - 1, 0.09, 0.16), glow, 0, 3.1, -FLOOR_D / 2 + 0.35);
    add(new THREE.BoxGeometry(0.16, 0.09, FLOOR_D - 1), glow, -FLOOR_W / 2 + 0.35, 3.1, 0);
    add(new THREE.BoxGeometry(0.16, 0.09, FLOOR_D - 1), glow, FLOOR_W / 2 - 0.35, 3.1, 0);

    // --- لوحات على الحوائط الجانبية ---
    const artMat = new THREE.MeshStandardMaterial({ color: 0x123c2d, emissive: 0x1d6a4f, emissiveIntensity: 0.35, roughness: 0.5 });
    [-4.5, 1.5, 6.5].forEach((z) => {
      add(new THREE.BoxGeometry(0.1, 1.0, 1.5), artMat, -FLOOR_W / 2 + 0.2, 2.0, z);
      add(new THREE.BoxGeometry(0.12, 1.08, 1.58), goldMat, -FLOOR_W / 2 + 0.16, 2.0, z);
      add(new THREE.BoxGeometry(0.1, 1.0, 1.5), artMat, FLOOR_W / 2 - 0.2, 2.0, z);
      add(new THREE.BoxGeometry(0.12, 1.08, 1.58), goldMat, FLOOR_W / 2 - 0.16, 2.0, z);
    });

    // --- صالة استراحة: كنبة + طربيزة + أباجورة ---
    const lx = -12.6, lz = 6.2;
    add(new THREE.PlaneGeometry(5.0, 3.4), new THREE.MeshStandardMaterial({ color: 0x0a2a20, roughness: 1 }), lx, 0.016, lz, -Math.PI / 2, 0, 0);
    add(new THREE.BoxGeometry(3.2, 0.42, 1.05), fabric, lx, 0.34, lz - 0.6, 0, 0, 0, true);
    add(new THREE.BoxGeometry(3.2, 0.72, 0.22), fabric, lx, 0.78, lz - 1.06, 0, 0, 0, true);
    add(new THREE.BoxGeometry(0.24, 0.6, 1.05), fabric, lx - 1.6, 0.52, lz - 0.6);
    add(new THREE.BoxGeometry(0.24, 0.6, 1.05), fabric, lx + 1.6, 0.52, lz - 0.6);
    add(new THREE.BoxGeometry(1.5, 0.09, 0.85), wood, lx, 0.42, lz + 0.7, 0, 0, 0, true);
    [-0.62, 0.62].forEach((dx) => add(new THREE.BoxGeometry(0.08, 0.42, 0.08), metal, lx + dx, 0.21, lz + 0.7));
    add(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 8), metal, lx + 2.35, 0.85, lz + 0.9);
    add(new THREE.CylinderGeometry(0.3, 0.24, 0.34, 16), glow, lx + 2.35, 1.78, lz + 0.9);
    add(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 16), metal, lx + 2.35, 0.02, lz + 0.9);

    // --- مكتبة على الحيطة اليمين ---
    const bx = FLOOR_W / 2 - 0.9, bz = -5.2;
    add(new THREE.BoxGeometry(0.6, 2.2, 2.6), dark, bx, 1.1, bz, 0, 0, 0, true);
    const bookColors = [0x8f6b2f, 0x2f6f9e, 0x9e4b3a, 0x3f7a5c, 0xb08a4a, 0x6a5aa0];
    [0.45, 0.95, 1.45, 1.95].forEach((by, si) => {
      add(new THREE.BoxGeometry(0.52, 0.04, 2.44), wood, bx, by, bz);
      for (let k = 0; k < 9; k++) {
        const bh = 0.26 + Math.random() * 0.12;
        const bmat = new THREE.MeshStandardMaterial({ color: bookColors[(k + si) % bookColors.length], roughness: 0.8 });
        add(new THREE.BoxGeometry(0.34, bh, 0.13), bmat, bx, by + bh / 2 + 0.03, bz - 1.05 + k * 0.24);
      }
    });

    // --- مبرّد مياه ---
    add(new THREE.BoxGeometry(0.5, 1.0, 0.5), new THREE.MeshStandardMaterial({ color: 0xdfe7e3, roughness: 0.5, metalness: 0.2 }), -FLOOR_W / 2 + 1.2, 0.5, 2.4, 0, 0, 0, true);
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 16), new THREE.MeshStandardMaterial({ color: 0x9ed8f0, transparent: true, opacity: 0.75, roughness: 0.2, metalness: 0.1 }), -FLOOR_W / 2 + 1.2, 1.25, 2.4);

    // --- نباتات في الأركان ---
    plant(-FLOOR_W / 2 + 1.4, -FLOOR_D / 2 + 1.6, 1.15);
    plant(FLOOR_W / 2 - 1.5, -FLOOR_D / 2 + 1.6, 1.15);
    plant(FLOOR_W / 2 - 1.4, FLOOR_D / 2 - 1.6, 1.0);
    plant(-FLOOR_W / 2 + 1.5, FLOOR_D / 2 - 1.5, 1.0);

    // --- مدخل واستقبال: سجادة وممر ذهبي وكراسي انتظار ---
    const L0 = layoutOf();
    add(new THREE.PlaneGeometry(3.2, 1.5), new THREE.MeshStandardMaterial({ color: 0x0c2b22, roughness: 1 }), 0, 0.018, L0.reception.z + 2.6);
    add(new THREE.PlaneGeometry(0.9, 6.0), new THREE.MeshStandardMaterial({ color: 0x123c2d, roughness: 0.9 }), 0, 0.017, L0.reception.z + 5.4);
    [-1.05, 1.05].forEach((dx) => {
      add(new THREE.BoxGeometry(0.62, 0.09, 0.62), fabric, dx, 0.44, L0.reception.z + 3.1, 0, 0, 0, true);
      add(new THREE.BoxGeometry(0.62, 0.42, 0.1), fabric, dx, 0.66, L0.reception.z + 3.4);
      add(new THREE.BoxGeometry(0.07, 0.42, 0.07), metal, dx - 0.24, 0.21, L0.reception.z + 3.1);
      add(new THREE.BoxGeometry(0.07, 0.42, 0.07), metal, dx + 0.24, 0.21, L0.reception.z + 3.1);
    });

    // --- لمبة معلّقة فوق كل قسم ---
    if (state && state.departments) {
      state.departments.forEach((dept) => {
        const lz2 = dept.z + ZONE_D / 2 - 0.5;
        add(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 6), metal, dept.x, 2.75, lz2);
        add(new THREE.ConeGeometry(0.3, 0.26, 18, 1, true), goldMat, dept.x, 2.24, lz2);
        add(new THREE.SphereGeometry(0.12, 12, 10), glow, dept.x, 2.16, lz2);
      });
    }
  }

  function buildZones() {
    state.departments.forEach((dept) => {
      const g = new THREE.Group();
      g.position.set(dept.x, 0, dept.z);

      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(ZONE_W, ZONE_D),
        new THREE.MeshStandardMaterial({ color: 0x123c2e, transparent: true, opacity: 0.5, roughness: 1 })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.012;
      pad.receiveShadow = true;
      pad.userData = { kind: 'zone', id: dept.id };
      g.add(pad);
      pickables.push({ object: pad, kind: 'zone', id: dept.id });

      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.PlaneGeometry(ZONE_W, ZONE_D)),
        new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.35 })
      );
      border.rotation.x = -Math.PI / 2;
      border.position.y = 0.02;
      g.add(border);

      const sign = makeLabel(dept.name, { fontSize: 40, worldHeight: 0.44, border: 'rgba(201,162,39,0.85)', bg: 'rgba(6,22,17,0.92)' });
      sign.position.set(0, 2.02, -ZONE_D / 2 + 0.2);
      g.add(sign);

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 1.75, 8),
        new THREE.MeshStandardMaterial({ color: 0x1b5a44, roughness: 0.7 })
      );
      post.position.set(0, 0.87, -ZONE_D / 2 + 0.2);
      g.add(post);

      const deskMat = new THREE.MeshStandardMaterial({ color: 0x1a4c3a, roughness: 0.65 });
      const screenMat = new THREE.MeshStandardMaterial({ color: 0x0d2b23, roughness: 0.4, metalness: 0.3 });
      [-1.35, 1.35].forEach((dx) => {
        const desk = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.1, 0.72), deskMat);
        desk.position.set(dx, 0.44, -1.05);
        desk.castShadow = true;
        desk.receiveShadow = true;
        g.add(desk);
        const legGeo = new THREE.BoxGeometry(0.07, 0.44, 0.07);
        [-0.48, 0.48].forEach((lx) => {
          const leg = new THREE.Mesh(legGeo, deskMat);
          leg.position.set(dx + lx, 0.22, -1.05);
          g.add(leg);
        });
        const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.03), screenMat);
        monitor.position.set(dx, 0.68, -1.22);
        monitor.rotation.x = -0.12;
        g.add(monitor);
        const monitorGlow = new THREE.Mesh(
          new THREE.PlaneGeometry(0.44, 0.26),
          new THREE.MeshStandardMaterial({ color: 0x0e3b2c, emissive: 0x2f9d78, emissiveIntensity: 0.85, roughness: 0.4 })
        );
        monitorGlow.position.set(dx, 0.68, -1.2);
        monitorGlow.rotation.x = -0.12;
        g.add(monitorGlow);
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.44), new THREE.MeshStandardMaterial({ color: 0x14483a, roughness: 0.9 }));
        chair.position.set(dx, 0.42, -0.62);
        chair.castShadow = true;
        g.add(chair);
        const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.07), new THREE.MeshStandardMaterial({ color: 0x14483a, roughness: 0.9 }));
        chairBack.position.set(dx, 0.6, -0.4);
        chairBack.castShadow = true;
        g.add(chairBack);
      });

      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.06),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(dept.color), transparent: true, opacity: 0.9 })
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, 0.026, -ZONE_D / 2 + 0.42);
      g.add(stripe);

      groups.zones.add(g);
      zoneMeshes[dept.id] = g;
    });
  }

  function buildMeetingRoom() {
    const L = layoutOf();
    const room = new THREE.Group();
    room.position.set(L.meetingRoom.x, 0, L.meetingRoom.z);
    meetingRoomGroup = room;

    const roomPad = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 5),
      new THREE.MeshStandardMaterial({ color: 0x2f6f9e, transparent: true, opacity: 0.2 })
    );
    roomPad.rotation.x = -Math.PI / 2;
    roomPad.position.y = 0.014;
    roomPad.receiveShadow = true;
    roomPad.userData = { kind: 'room', id: 'meeting' };
    room.add(roomPad);
    pickables.push({ object: roomPad, kind: 'room', id: 'meeting' });

    const roomBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(6.4, 5)),
      new THREE.LineBasicMaterial({ color: 0x7fc2ea, transparent: true, opacity: 0.7 })
    );
    roomBorder.rotation.x = -Math.PI / 2;
    roomBorder.position.y = 0.02;
    room.add(roomBorder);

    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.25, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: 0x1f5c48, roughness: 0.5, metalness: 0.15 })
    );
    table.position.y = 0.52;
    table.castShadow = true;
    table.receiveShadow = true;
    room.add(table);

    const tableTop = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.035, 10, 40),
      new THREE.MeshBasicMaterial({ color: GOLD })
    );
    tableTop.rotation.x = -Math.PI / 2;
    tableTop.position.y = 0.6;
    room.add(tableTop);

    const tableLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.24, 0.52, 14),
      new THREE.MeshStandardMaterial({ color: 0x14483a })
    );
    tableLeg.position.y = 0.26;
    room.add(tableLeg);

    const chairMat = new THREE.MeshStandardMaterial({ color: 0x26694f, roughness: 0.8 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cx = Math.cos(a) * 1.95;
      const cz = Math.sin(a) * 1.8;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.42), chairMat);
      seat.position.set(cx, 0.34, cz);
      seat.castShadow = true;
      room.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.07), chairMat);
      back.position.set(cx + Math.cos(a) * 0.19, 0.55, cz + Math.sin(a) * 0.19);
      back.rotation.y = -a + Math.PI / 2;
      room.add(back);
    }

    meetingScreen = makeScreenMesh(4.4, 2.4, (ctx, w, h, data) => {
      ctx.fillStyle = '#08211a';
      roundRect(ctx, 0, 0, w, h, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(201,162,39,0.85)';
      ctx.lineWidth = 4;
      roundRect(ctx, 3, 3, w - 6, h - 6, 16);
      ctx.stroke();

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c9a227';
      ctx.font = '700 26px ' + FONT;
      ctx.fillText(data.title || 'مهام النهاردة', w - 26, 44);
      ctx.fillStyle = '#8fbfae';
      ctx.font = '600 18px ' + FONT;
      ctx.fillText(data.sub || '', w - 26, 74);

      let y = 118;
      (data.lines || []).forEach((line) => {
        if (y > h - 30) return;
        ctx.fillStyle = '#e9f4ee';
        ctx.font = '600 20px ' + FONT;
        ctx.fillText(line.text, w - 34, y);
        ctx.fillStyle = line.late ? '#ff9f8a' : '#9df0cd';
        ctx.font = '700 16px ' + FONT;
        ctx.fillText(line.tag || '', w - 34, y + 22);
        y += 52;
      });
      if (!(data.lines || []).length) {
        ctx.fillStyle = '#8fbfae';
        ctx.font = '600 20px ' + FONT;
        ctx.fillText('مفيش حاجة مستحقة النهاردة', w - 34, 140);
      }
    });
    meetingScreen.position.set(0, 1.62, -1.7);
    room.add(meetingScreen);

    const screenFrame = new THREE.Mesh(
      new THREE.BoxGeometry(4.55, 2.55, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x0a2c22, roughness: 0.5 })
    );
    screenFrame.position.set(0, 1.62, -1.74);
    room.add(screenFrame);

    const roomLabel = makeLabel('غرفة الاجتماعات', { fontSize: 40, worldHeight: 0.5, border: '#7fc2ea', bg: 'rgba(8,28,24,0.94)' });
    roomLabel.position.set(0, 3.12, -1.6);
    room.add(roomLabel);

    groups.props.add(room);
  }

  function buildNumbersScreen() {
    const board = new THREE.Group();
    const L = layoutOf();
    board.position.set(L.board.x, 0, L.board.z);
    boardGroup = board;

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 3.0, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x0b2b22, roughness: 0.55 })
    );
    panel.position.y = 1.8;
    panel.castShadow = true;
    panel.userData = { kind: 'board', id: 'board' };
    board.add(panel);
    pickables.push({ object: panel, kind: 'board', id: 'board' });

    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(6.2, 3.0, 0.16)),
      new THREE.LineBasicMaterial({ color: GOLD })
    );
    frame.position.y = 1.8;
    board.add(frame);

    numbersScreen = makeScreenMesh(5.9, 2.75, (ctx, w, h, data) => {
      ctx.fillStyle = '#061d16';
      roundRect(ctx, 0, 0, w, h, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(201,162,39,0.7)';
      ctx.lineWidth = 3;
      roundRect(ctx, 3, 3, w - 6, h - 6, 14);
      ctx.stroke();

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c9a227';
      ctx.font = '700 24px ' + FONT;
      ctx.fillText('أرقام شركة الوعد', w - 24, 40);

      const cards = data.cards || [];
      const cw = (w - 48 - 2 * 14) / 3;
      cards.forEach((c, i) => {
        const x = w - 24 - cw - i * (cw + 14);
        const y = 62;
        ctx.fillStyle = 'rgba(18,58,44,0.9)';
        roundRect(ctx, x, y, cw, 108, 14);
        ctx.fill();
        ctx.strokeStyle = c.tone || 'rgba(201,162,39,0.6)';
        ctx.lineWidth = 2;
        roundRect(ctx, x, y, cw, 108, 14);
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = c.color || '#f4ecda';
        ctx.font = '800 44px ' + FONT;
        ctx.fillText(String(c.value), x + cw / 2, y + 58);
        ctx.fillStyle = '#a9c9bb';
        ctx.font = '600 17px ' + FONT;
        ctx.fillText(c.label, x + cw / 2, y + 88);
      });

      ctx.textAlign = 'right';
      ctx.fillStyle = '#8fbfae';
      ctx.font = '600 18px ' + FONT;
      ctx.fillText(data.foot || '', w - 24, h - 22);
    });
    numbersScreen.position.set(0, 1.8, 0.1);
    board.add(numbersScreen);

    const boardLabel = makeLabel('أرقام الشركة', { fontSize: 34, worldHeight: 0.34 });
    boardLabel.position.set(0, 3.55, 0);
    board.add(boardLabel);

    const legsMat = new THREE.MeshStandardMaterial({ color: 0x14483a });
    [-2.7, 2.7].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.14), legsMat);
      leg.position.set(lx, 0.31, 0);
      board.add(leg);
    });
    groups.props.add(board);
  }

  function buildReception() {
    const rec = new THREE.Group();
    const L = layoutOf();
    rec.position.set(L.reception.x, 0, L.reception.z);
    receptionGroup = rec;

    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x0a2a20, roughness: 1 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.014, 0.6);
    rug.receiveShadow = true;
    rec.add(rug);

    const rugEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(5.2, 3.2)),
      new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.85 })
    );
    rugEdge.rotation.x = -Math.PI / 2;
    rugEdge.position.set(0, 0.02, 0.6);
    rec.add(rugEdge);

    const rugEdge2 = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(4.7, 2.7)),
      new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.45 })
    );
    rugEdge2.rotation.x = -Math.PI / 2;
    rugEdge2.position.set(0, 0.021, 0.6);
    rec.add(rugEdge2);

    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.95, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x17523f, roughness: 0.65 })
    );
    counter.position.set(0, 0.48, -0.9);
    counter.castShadow = true;
    counter.receiveShadow = true;
    counter.userData = { kind: 'reception', id: 'reception' };
    rec.add(counter);
    pickables.push({ object: counter, kind: 'reception', id: 'reception' });

    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.07, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x1c5341, roughness: 0.45, metalness: 0.35 })
    );
    counterTop.position.set(0, 0.98, -0.9);
    rec.add(counterTop);
    const counterEdge = new THREE.Mesh(
      new THREE.BoxGeometry(3.3, 0.03, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.3, metalness: 0.9 })
    );
    counterEdge.position.set(0, 1.0, -0.53);
    rec.add(counterEdge);

    const logo = makeScreenMesh(3.0, 1.5, (ctx, w, h) => {
      const m = Math.min(w, h) * 0.52;
      const cx = w / 2;
      const cy = h * 0.42;
      ctx.fillStyle = '#c9a227';
      roundRect(ctx, cx - m / 2, cy - m / 2, m, m, m * 0.22);
      ctx.fill();
      ctx.fillStyle = '#08211a';
      ctx.font = '800 ' + Math.round(m * 0.72) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = 'rtl';
      ctx.fillText('و', cx, cy + m * 0.04);

      ctx.fillStyle = '#f4ecda';
      ctx.font = '800 34px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('شركة الوعد', cx, h * 0.82);
      ctx.fillStyle = '#9fbfb2';
      ctx.font = '600 16px ' + FONT;
      ctx.fillText('AL WAAD TECHNOLOGY', cx, h * 0.93);
    });
    logo.position.set(0, 2.35, -2.2);
    rec.add(logo);

    const logoBack = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.65, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0a2c22, roughness: 0.6 })
    );
    logoBack.position.set(0, 2.35, -2.25);
    rec.add(logoBack);

    const recLabel = makeLabel('الاستقبال', { fontSize: 34, worldHeight: 0.34 });
    recLabel.position.set(0, 1.45, 0.1);
    rec.add(recLabel);

    const plantMat = new THREE.MeshStandardMaterial({ color: 0x2f7d55, roughness: 0.9 });
    [-2.1, 2.1].forEach((px) => {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.38, 12), new THREE.MeshStandardMaterial({ color: 0x7a5a34 }));
      pot.position.set(px, 0.19, 0.35);
      pot.castShadow = true;
      rec.add(pot);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), plantMat);
      bush.position.set(px, 0.62, 0.35);
      bush.castShadow = true;
      rec.add(bush);
    });

    groups.props.add(rec);
  }

  // أرقام مختصرة تفضل مقروءة على شاشة المكتب
  function shortMoney(v) {
    const n = Number(v) || 0;
    if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1) + ' مليون';
    if (n >= 1000) return Math.round(n / 1000) + ' ألف';
    return n ? String(n) : '—';
  }

  function updateScreens() {
    if (!state) return;
    const tasks = state.tasks || [];
    const today = todayISO();
    const open = tasks.filter((t) => t.status !== 'done');
    const late = open.filter((t) => t.due && t.due < today);
    const dueToday = open.filter((t) => t.due === today);
    const review = open.filter((t) => t.status === 'review');
    const ownerTasks = open.filter((t) => t.needsOwner);
    const m = state.metrics || null;
    const feed = state.feed || null;

    if (numbersScreen) {
      const income = m && m.income && m.income.total > 0 ? shortMoney(m.income.total) : '—';
      const clients = m && m.clients && m.clients.count > 0 ? m.clients.count : '—';
      const subs = m && m.subs && m.subs.count != null ? m.subs.count : '—';
      numbersScreen.userData.paint({
        cards: [
          { label: 'دخل الشهر', value: income, color: '#cfe6ff', tone: 'rgba(120,190,255,0.7)' },
          { label: 'عملاء', value: clients, color: '#9df0cd', tone: 'rgba(63,174,134,0.8)' },
          { label: 'اشتراكات نشطة', value: subs, color: '#e2c766', tone: 'rgba(201,162,39,0.8)' },
        ],
        foot: (feed ? 'شغل حقيقي: ' + feed.workstreams + ' مسار · ' + feed.open + ' بند مفتوح · ' + feed.blocked + ' متوقف' : 'النهاردة ' + dueToday.length + ' مهمة')
          + ' · متأخرات ' + late.length + ' · مراجعة ' + review.length,
      });
    }

    if (meetingScreen) {
      const lines = late.concat(dueToday).slice(0, 6).map((t) => ({
        text: (t.title || '').length > 30 ? (t.title || '').slice(0, 30) + '…' : (t.title || ''),
        tag: (t.due && t.due < today ? 'متأخر · ' : 'النهاردة · ') + (t.project || ''),
        late: !!(t.due && t.due < today),
      }));
      meetingScreen.userData.paint({
        title: 'مهام النهاردة في الشركة',
        sub: dueToday.length + ' مستحقة النهاردة · ' + late.length + ' متأخرة',
        lines,
      });
    }
  }

  // ---------- الأفاتارز + الحركة ----------
  const walkers = new Map();

  function ensureAvatar(member, deptColor, indexInDept) {
    let av = walkers.get(member.id);
    if (!av) {
      av = makeAvatar(member, deptColor);
      av.userData.mode = 'desk';
      av.userData.going = 'desk';
      av.userData.speed = 1.5 + Math.random() * 0.5;
      av.userData.dwellUntil = 0;
      av.userData.pos = { x: 0, z: 0 };
      groups.avatars.add(av);
      walkers.set(member.id, av);
      av.traverse((n) => {
        if (n.isMesh) pickables.push({ object: n, kind: 'member', id: member.id });
      });
    }
    const home = homeSpotFor(member, indexInDept);
    av.userData.home = home;
    av.userData.member = member;

    av.traverse((n) => {
      if (n.isMesh && n.userData && n.userData.isBody) n.material.color.set(0x1d6450);
    });

    if (av.userData.mode === 'desk') {
      av.position.set(home.x, 0, home.z);
      av.userData.pos = { x: home.x, z: home.z };
    }
    av.scale.setScalar(selectedMemberId === member.id ? 1.14 : 1);
    return av;
  }

  function rebuild() {
    if (!state) return;
    clearGroup(groups.zones);
    clearGroup(groups.props);
    pickables.length = 0;
    zoneMeshes = {};

    buildZones();
    buildMeetingRoom();
    buildNumbersScreen();
    buildReception();
    while (groups.ambience.children.length) {
      const c = groups.ambience.children.pop();
      c.traverse?.((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) {
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          mats.forEach((m) => {
            if (m.map) m.map.dispose();
            if (m.emissiveMap) m.emissiveMap.dispose();
            m.dispose();
          });
        }
      });
    }
    buildAmbience();

    const seen = new Set();
    state.departments.forEach((dept) => {
      state.members
        .filter((m) => m.departmentId === dept.id)
        .forEach((m, i) => {
          ensureAvatar(m, dept.color, i);
          seen.add(m.id);
        });
    });
    state.members
      .filter((m) => !state.departments.some((d) => d.id === m.departmentId))
      .forEach((m, i) => {
        ensureAvatar(m, '#4a86d8', i);
        seen.add(m.id);
      });
    [...walkers.keys()].forEach((id) => {
      if (!seen.has(id)) {
        const av = walkers.get(id);
        groups.avatars.remove(av);
        walkers.delete(id);
      }
    });

    updateScreens();
    updateStatusLabels();
  }

  function updateStatusLabels() {
    walkers.forEach((av) => {
      const member = av.userData.member;
      if (!member) return;
      const st = statusOf(member, av);
      const style = STATUS_STYLE[st.key] || STATUS_STYLE.idle;
      setLabelText(av.userData.statusLabel, st.label, {
        fontSize: 30,
        worldHeight: 0.26,
        bg: style.bg,
        color: style.color,
        border: style.border,
      });
      const ring = av.userData.ring;
      if (ring) {
        const c = st.key === 'meeting' ? '#7fc2ea' : st.key === 'working' ? '#3fae86' : PRESENCE_COLORS[member.presence] || '#5b6b63';
        ring.material.color.set(c);
      }
    });
  }

  let nextWalkAt = 0;
  function scheduleWalks(now) {
    if (!state || now < nextWalkAt) return;
    nextWalkAt = now + 9000 + Math.random() * 6000;
    const inMeeting = [...walkers.values()].filter((av) => av.userData.mode === 'meeting').length;
    if (inMeeting >= 2) return;
    const candidates = [...walkers.values()].filter((av) => av.userData.mode === 'desk' && currentTaskOf(av.userData.member.id));
    if (!candidates.length) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    pick.userData.target = meetingSpot(inMeeting);
    pick.userData.mode = 'walking';
    pick.userData.going = 'meeting';
    pick.userData.dwellUntil = 0;
    updateStatusLabels();
  }

  function stepWalkers(dt, now) {
    walkers.forEach((av) => {
      const mode = av.userData.mode;
      if (mode === 'desk') return;
      const targetPos = av.userData.target;
      if (!targetPos) return;
      const p = av.userData.pos;
      const dx = targetPos.x - p.x;
      const dz = targetPos.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.06) {
        const speed = av.userData.speed || 1.6;
        const stepLen = Math.min(dist, speed * dt);
        p.x += (dx / dist) * stepLen;
        p.z += (dz / dist) * stepLen;
        av.position.set(p.x, Math.abs(Math.sin(now / 120)) * 0.035, p.z);
        av.rotation.y = Math.atan2(dx, dz);
        return;
      }
      av.position.set(targetPos.x, 0, targetPos.z);
      p.x = targetPos.x;
      p.z = targetPos.z;
      if (mode === 'walking') {
        av.userData.mode = av.userData.going === 'meeting' ? 'meeting' : 'desk';
        av.rotation.y = 0;
        if (av.userData.mode === 'meeting') av.userData.dwellUntil = now + 12000 + Math.random() * 8000;
        updateStatusLabels();
        return;
      }
      if (mode === 'meeting' && now > (av.userData.dwellUntil || 0)) {
        const home = av.userData.home;
        av.userData.target = { x: home.x, z: home.z };
        av.userData.mode = 'walking';
        av.userData.going = 'desk';
        updateStatusLabels();
      }
    });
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
      state.members
        .filter((m) => m.departmentId === id)
        .forEach((m, i) => {
          const av = walkers.get(m.id);
          if (!av) return;
          const home = homeSpotFor(m, i);
          av.userData.home = home;
          if (av.userData.mode === 'desk') {
            av.position.set(home.x, 0, home.z);
            av.userData.pos = { x: home.x, z: home.z };
          }
        });
      onLayoutChange('department', id, x, z);
    } else if (id === 'meeting') {
      state.layout.meetingRoom = { x, z };
      if (meetingRoomGroup) meetingRoomGroup.position.set(x, 0, z);
      onLayoutChange('meeting', id, x, z);
    } else if (id === 'board') {
      state.layout.board = { x, z };
      if (boardGroup) boardGroup.position.set(x, 0, z);
      onLayoutChange('board', id, x, z);
    } else if (id === 'reception') {
      state.layout.reception = { x, z };
      if (receptionGroup) receptionGroup.position.set(x, 0, z);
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
      const a = ev.touches[0];
      const b = ev.touches[1];
      pinchDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    }
  }
  function onTouchMove(ev) {
    if (ev.touches.length === 2 && pinchDist) {
      const a = ev.touches[0];
      const b = ev.touches[1];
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
  let lastFrame = performance.now();
  function frame() {
    if (!running) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    scheduleWalks(now);
    stepWalkers(dt, now);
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

  window.__office3d = { scene, walkers, renderer, camera, get state() { return state; } };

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
      walkers.forEach((av, id) => av.scale.setScalar(id === memberId ? 1.14 : 1));
    },
    focusDepartment(deptId) {
      const dept = state && state.departments.find((d) => d.id === deptId);
      if (dept) {
        target.set(dept.x, 0, dept.z);
        orbit.radius = 17;
        applyCamera();
      }
    },
    focusMember(memberId) {
      const m = state && state.members.find((x) => x.id === memberId);
      if (!m) return;
      const dept = state.departments.find((d) => d.id === m.departmentId);
      if (dept) {
        target.set(dept.x, 0, dept.z);
        orbit.radius = 15;
        applyCamera();
      }
    },
    resetView() {
      target.set(0, 0.5, 0.4);
      orbit.theta = 0.08;
      orbit.phi = isPhone ? 0.68 : 0.645;
      orbit.radius = isPhone ? 26 : 21.6;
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
