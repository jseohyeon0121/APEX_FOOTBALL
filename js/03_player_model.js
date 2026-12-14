// APEX FOOTBALL — 03_player_model.js
// 선수 3D 모델 · 뼈대 · 동작 · SD 선수 3D 겉모습
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 선수 모델 =====
const SKIN = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const HAIR = [0x1f1300, 0x3b2a1a, 0x5a3825, 0x0f0f0f, 0xb7862b];
// ----- 사람형 선수 모델 (코드로 만든 관절 모델 · 겉모습만 — 판정과는 무관) -----
// 하나의 몸 모양(공유)을 뼈대 14개로 움직이는 스키닝 메시. 선수마다 뼈대만 따로 가져서 22명이 동시에 나와도 가벼움.
const BODY = {
  heightRef: 181, heightMin: 0.95, heightMax: 1.05, // 키 181cm = 기본 크기 · 보이는 크기는 0.95~1.05배까지만 (체형 차이 줄임 · 사용자 요청, 예전 0.9~1.1)
  bmiRef: 23, girthPerBmi: 0.015, girthMin: 0.93, girthMax: 1.08, // 체질량(BMI) 1당 몸 두께 1.5% · 0.93~1.08배 (체형 차이 줄임 · 사용자 요청, 예전 3% · 0.84~1.2)
};
// 뼈대: [이름, 부모 번호, 기본 자세에서의 위치(m)] — 캐릭터는 +z를 바라봄
const BONE_DEF = [
  ['root', -1, [0, 0, 0]], ['hips', 0, [0, 0.95, 0]], ['spine', 1, [0, 1.12, 0]], ['chest', 2, [0, 1.3, 0]],
  ['neck', 3, [0, 1.5, 0]], ['head', 4, [0, 1.62, 0]],
  ['armL', 3, [0.215, 1.44, 0]], ['foreL', 6, [0.215, 1.16, 0]], ['armR', 3, [-0.215, 1.44, 0]], ['foreR', 8, [-0.215, 1.16, 0]], // +z를 볼 때 몸 왼쪽 = +x
  ['legL', 1, [0.095, 0.95, 0]], ['shinL', 10, [0.095, 0.51, 0]], ['legR', 1, [-0.095, 0.95, 0]], ['shinR', 12, [-0.095, 0.51, 0]],
];
const BI = Object.fromEntries(BONE_DEF.map((d, i) => [d[0], i]));
const MI = { shirt: 0, shorts: 1, socks: 2, skin: 3, hair: 4, boot: 5, glove: 6, trim: 7 }; // 재질 순서
const bodyGeoCache = {};
/** 몸 모양 만들기 (기본 자세 · 월드 좌표). isGk면 손 대신 골키퍼 장갑 */
function buildBodyGeometry(isGk, noHead = false) {
  const key = (isGk ? 'gk' : 'field') + (noHead ? '-nh' : ''); // noHead: SD 선수 — 두개골 · 턱 · 코는 faces.js 머리 모델이 대신함
  if (bodyGeoCache[key]) return bodyGeoCache[key];
  const pieces = [];
  const lerpW = (y, y0, y1, a, b) => { const t = clamp((y - y0) / (y1 - y0), 0, 1); return [[a, 1 - t], [b, t]]; };
  // geo를 위치시킨 뒤 넣기. bones: 뼈 번호 또는 (x,y,z) => [[뼈, 비중], ...]
  const add = (geo, mat, bones) => { pieces.push({ geo: geo.index ? geo : geo, mat, bones }); };
  const lathe = (prof, seg, cx, cz, sx = 1, sz = 1) => {
    const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    g.scale(sx, 1, sz); g.translate(cx, 0, cz); return g;
  };
  const sphere = (r, cx, cy, cz, sx = 1, sy = 1, sz = 1, ws = 12, hs = 9) => {
    const g = new THREE.SphereGeometry(r, ws, hs); g.scale(sx, sy, sz); g.translate(cx, cy, cz); return g;
  };
  // 몸통(상의): 허리 → 가슴 → 어깨 → 목둘레. 아래는 골반, 가운데는 허리, 위는 가슴 뼈를 따라감
  add(lathe([[0, 0.97], [0.15, 0.99], [0.152, 1.08], [0.162, 1.2], [0.182, 1.32], [0.19, 1.41], [0.165, 1.47], [0.1, 1.51], [0.06, 1.52]], 14, 0, 0, 1.2, 0.68), MI.shirt,
    (x, y) => (y < 1.12 ? lerpW(y, 0.99, 1.12, BI.hips, BI.spine) : lerpW(y, 1.12, 1.3, BI.spine, BI.chest)));
  add((() => { const g = new THREE.TorusGeometry(0.068, 0.014, 4, 14); g.rotateX(Math.PI / 2); g.scale(1.15, 1, 0.9); g.translate(0, 1.515, 0.005); return g; })(), MI.trim, BI.chest); // 칼라
  // 반바지: 골반 + 양쪽 다리통 (다리통은 허벅지를 따라 움직임)
  add(lathe([[0, 0.845], [0.12, 0.85], [0.165, 0.9], [0.163, 0.98], [0.153, 1.03], [0, 1.04]], 12, 0, 0, 1.12, 0.78), MI.shorts, BI.hips);
  for (const [sd, leg, shin] of [[1, BI.legL, BI.shinL], [-1, BI.legR, BI.shinR]]) {
    const x = sd * 0.095;
    add(lathe([[0.112, 0.73], [0.115, 0.8], [0.112, 0.9], [0.1, 0.95]], 10, x, 0), MI.shorts, leg);
    add(lathe([[0.052, 0.49], [0.062, 0.56], [0.075, 0.64], [0.086, 0.74], [0.09, 0.8]], 8, x, 0.005), MI.skin, leg); // 허벅지
    add(sphere(0.056, x, 0.515, 0.012, 1, 1.15, 1, 8, 6), MI.skin, shin);                                            // 무릎
    add(lathe([[0, 0.07], [0.04, 0.075], [0.046, 0.13], [0.054, 0.24], [0.064, 0.35], [0.06, 0.43], [0.054, 0.475]], 8, x, -0.005), MI.socks, shin); // 정강이 · 양말
    add((() => { const g = new THREE.CapsuleGeometry(0.047, 0.17, 3, 8); g.rotateX(Math.PI / 2); g.scale(0.95, 0.72, 1); g.translate(x, 0.045, 0.045); return g; })(), MI.boot, shin); // 축구화
  }
  // 팔: 어깨(소매) → 위팔 → 팔꿈치 → 아래팔 → 손
  for (const [sd, arm, fore] of [[1, BI.armL, BI.foreL], [-1, BI.armR, BI.foreR]]) {
    const x = sd * 0.215;
    add(sphere(0.074, x, 1.44, 0, 1, 1, 1.05, 10, 7), MI.shirt, arm);
    add(lathe([[0.071, 1.3], [0.074, 1.37], [0.07, 1.44]], 10, x, 0), MI.shirt, arm);
    add((() => { const g = new THREE.TorusGeometry(0.07, 0.011, 4, 10); g.rotateX(Math.PI / 2); g.translate(x, 1.302, 0); return g; })(), MI.trim, arm); // 소매 끝
    add(lathe([[0.043, 1.17], [0.05, 1.24], [0.055, 1.31]], 8, x, 0), MI.skin, arm);
    add(sphere(0.044, x, 1.16, 0, 1, 1, 1, 8, 6), MI.skin, fore);
    add(lathe([[0.031, 0.92], [0.039, 1.0], [0.045, 1.09], [0.042, 1.16]], 8, x, 0), MI.skin, fore);
    if (isGk) add(sphere(0.062, x, 0.875, 0.005, 0.78, 1.2, 1.0, 10, 8), MI.glove, fore);
    else add(sphere(0.045, x, 0.88, 0.005, 0.62, 1.15, 0.92, 8, 7), MI.skin, fore);
  }
  // 목 · 머리 (두개골 · 턱 · 코 · 귀) · 머리카락
  add(lathe([[0.052, 1.47], [0.056, 1.56], [0.052, 1.64]], 10, 0, 0.004), MI.skin, (x, y) => lerpW(y, 1.5, 1.62, BI.neck, BI.head));
  if (!noHead) {
    add(sphere(0.103, 0, 1.745, 0.0, 0.92, 1.12, 1.0, 14, 10), MI.skin, BI.head);
    add(sphere(0.082, 0, 1.68, 0.028, 0.86, 0.8, 0.95, 12, 9), MI.skin, BI.head);
    add((() => { const g = new THREE.ConeGeometry(0.019, 0.045, 6); g.rotateX(Math.PI / 2 + 0.35); g.translate(0, 1.725, 0.108); return g; })(), MI.skin, BI.head);
  }
  for (const sd of [-1, 1]) add(sphere(0.022, sd * 0.094, 1.74, -0.005, 0.5, 1, 0.8, 6, 5), MI.skin, BI.head);
  add((() => { const g = new THREE.SphereGeometry(0.109, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.5); g.scale(0.96, 1.1, 1.05); g.rotateX(-0.42); g.translate(0, 1.765, -0.012); return g; })(), MI.hair, BI.head);

  // 합치기: 재질별로 모아 그룹을 나눔 (재질 수만큼만 그려짐)
  pieces.sort((p, q) => p.mat - q.mat);
  const pos = [], nor = [], si = [], sw = [], idx = [];
  const out = new THREE.BufferGeometry();
  let gStart = 0, curMat = -1;
  for (const pc of pieces) {
    const g = pc.geo.index ? pc.geo : pc.geo; // 모든 기본 도형은 index가 있음
    const base = pos.length / 3;
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      pos.push(x, y, z); nor.push(N.getX(i), N.getY(i), N.getZ(i));
      const w = typeof pc.bones === 'number' ? [[pc.bones, 1]] : pc.bones(x, y, z);
      si.push(w[0][0], w[1]?.[0] ?? 0, 0, 0); sw.push(w[0][1], w[1]?.[1] ?? 0, 0, 0);
    }
    if (pc.mat !== curMat) { if (curMat >= 0) out.addGroup(gStart, idx.length - gStart, curMat); curMat = pc.mat; gStart = idx.length; }
    const I = g.index;
    for (let i = 0; i < I.count; i++) idx.push(base + I.getX(i));
    g.dispose();
  }
  out.addGroup(gStart, idx.length - gStart, curMat);
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return (bodyGeoCache[key] = out);
}
/** 사람 모델 하나: { group(위치 · 방향) > rig(넘어짐 · 다이빙 회전, 키 · 체형 크기) > 스키닝 메시 + 뼈대 } */
function buildHuman(mats, isGk, body) {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  const h = body?.height ?? BODY.heightRef, w = body?.weight ?? 76;
  const sh = clamp(h / BODY.heightRef, BODY.heightMin, BODY.heightMax);
  const bmi = w / ((h / 100) ** 2);
  const girth = clamp(1 + (bmi - BODY.bmiRef) * BODY.girthPerBmi, BODY.girthMin, BODY.girthMax);
  rig.scale.set(sh * girth, sh, sh * girth);
  group.add(rig);
  const bones = BONE_DEF.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b; });
  BONE_DEF.forEach(([, par, at], i) => {
    const pp = par >= 0 ? BONE_DEF[par][2] : [0, 0, 0];
    bones[i].position.set(at[0] - pp[0], at[1] - pp[1], at[2] - pp[2]);
    if (par >= 0) bones[par].add(bones[i]);
  });
  const mesh = new THREE.SkinnedMesh(buildBodyGeometry(isGk, !!body?.look), mats);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true;
  mesh.frustumCulled = false; // 다이빙 · 쓰러짐 자세에서 잘못 잘리지 않게 (22명이라 부담 없음)
  rig.add(mesh);
  const B = Object.fromEntries(bones.map(b => [b.name, b]));
  B.armL.rotation.z = 0.12; B.armR.rotation.z = -0.12;
  return { group, rig, skin: mesh, bones: B, legL: B.legL, legR: B.legR, armL: B.armL, armR: B.armR };
}
const PGEO_NUMBER = new THREE.PlaneGeometry(0.24, 0.24);
const kitCache = new Map();
const matCache = new Map();
function solidMat(hex, rough = 0.6) {
  const k = `${hex}-${rough}`;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough }));
  return matCache.get(k);
}
function luminance(hex) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
function kitFor(shirtHex) {
  if (kitCache.has(shirtHex)) return kitCache.get(shirtHex);
  const light = luminance(shirtHex) > 0.6;
  const kit = {
    shirt: solidMat(shirtHex, 0.55),
    shorts: solidMat(light ? 0x1e293b : 0xf8fafc, 0.6),
    socks: solidMat(shirtHex, 0.6),
    numberColor: light ? '#111827' : '#ffffff',
  };
  kitCache.set(shirtHex, kit);
  return kit;
}
const bootMat = solidMat(0x111111, 0.4);
const gloveMat = solidMat(0xf8fafc, 0.5);

function makeLabelCanvas(num, pos, gauge = 0, showGauge = false, canvas = null, name = '') {
  // 머리 위 이름표: "ST 윤희건" (포지션 + 이름 · 이름이 없으면 등번호) + 게이지
  const c = canvas || document.createElement('canvas');
  c.width = 192;
  c.height = 80;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 192, 80);
  const nm = name || `${num}번`;
  let fs = 24;
  const fit = () => { g.font = `800 ${Math.round(fs * 0.72)}px Pretendard, "Segoe UI", sans-serif`; const pw = g.measureText(pos).width; g.font = `800 ${fs}px Pretendard, "Segoe UI", sans-serif`; return [pw, g.measureText(nm).width]; };
  let [pw, nw] = fit();
  while (pw + 7 + nw > 168 && fs > 13) { fs--; [pw, nw] = fit(); } // 긴 이름은 글자를 줄여 다 들어가게
  const w = pw + 7 + nw + 20, x0 = 96 - w / 2;
  g.fillStyle = 'rgba(15,23,42,0.62)';
  g.beginPath();
  if (g.roundRect) g.roundRect(x0, 30, w, 40, 10); else g.rect(x0, 30, w, 40);
  g.fill();
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.font = `800 ${Math.round(fs * 0.72)}px Pretendard, "Segoe UI", sans-serif`;
  g.fillStyle = '#fde68a';
  g.fillText(pos, x0 + 10, 51);
  g.font = `800 ${fs}px Pretendard, "Segoe UI", sans-serif`;
  g.fillStyle = '#fff';
  g.fillText(nm, x0 + 10 + pw + 7, 51);
  if (showGauge) {
    g.fillStyle = 'rgba(0,0,0,0.7)';
    g.fillRect(36, 6, 120, 14);
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.strokeRect(36, 6, 120, 14);
    const v = clamp(gauge, 0, 1);
    g.fillStyle = v > 0.92 ? '#ef4444' : v > 0.8 ? '#f59e0b' : '#22c55e';
    g.fillRect(36, 6, 120 * v, 14);
  }
  return c;
}

function makeNumberTexture(num, color) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.font = 'bold 44px Pretendard, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(num), 32, 36);
  return srgb(new THREE.CanvasTexture(c));
}

// ===================== SD 선수 3D 겉모습 설정값 (겉모습만 · 판정과 무관) =====================
// 얼굴(눈 · 눈썹 · 코 · 입 · 얼굴형)과 선수별 피부색 · 머리 · 안경 수치는 faces.js (사진 텍스처는 안 씀)
const LOOK3D = {
  skin: 0xe0aa8a,                               // faces.js에 피부색이 없을 때
  hood: 0x161616,                               // 후드 색
};
const lookGeo = {};             // 머리 · 안경 모양 (모든 선수가 같이 씀)
const faceGeo = new Map();      // 선수 이름 → 얼굴 모양 (같은 선수는 한 번만 만듦)
let faceMat = null;             // 눈 · 눈썹 · 입 재질 (정점 색 · 모든 SD 선수가 같이 씀)
function lookGeom(name) {
  if (lookGeo[name]) return lookGeo[name];
  const sph = (r, ps, pl, ts, tl, sx = 0.92, sy = 1.12, sz = 1.0) => { const g = new THREE.SphereGeometry(r, 14, 8, ps, pl, ts, tl); g.scale(sx, sy, sz); g.translate(0, 0.125, 0); return g; };
  const H2 = Math.PI / 2;
  const G = {
    bangs: () => sph(0.113, H2 - 0.95, 1.9, 0.36, 0.62, 0.95, 1.1, 1.06),
    medium: () => sph(0.116, H2 + 0.8, Math.PI * 2 - 1.6, 0.25, 1.55, 0.97, 1.1, 1.04),
    hood: () => sph(0.138, H2 + 0.92, Math.PI * 2 - 1.84, 0.0, 2.05, 1.0, 1.12, 1.08),
    hoodRim: () => { const g = new THREE.TorusGeometry(0.1, 0.018, 6, 18); g.scale(0.95, 1.2, 1); g.translate(0, 0.13, 0.085); return g; },
    lens: () => { const g = new THREE.TorusGeometry(0.026, 0.0035, 5, 16); return g; },
    bar: () => new THREE.BoxGeometry(0.022, 0.004, 0.004),
    temple: () => new THREE.BoxGeometry(0.004, 0.004, 0.1),
  };
  return (lookGeo[name] = G[name]());
}
/** SD 선수 겉모습 붙이기: 얼굴 모델 · 머리 모양 · 안경 (머리 뼈에 붙어서 같이 움직임) */
function applyLook(H, look, hairMat, skinMat) {
  const head = H.bones.head, add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = false; head.add(m); return m; };
  if (!faceGeo.has(look.name)) faceGeo.set(look.name, buildFaceGeometry(look));
  faceMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
  const F = faceGeo.get(look.name);
  add(F.skin, skinMat); add(F.parts, faceMat); // 얼굴형 · 코는 몸과 같은 피부 재질 · 눈 · 눈썹 · 입은 정점 색
  if (look.style === 'bangs') add(lookGeom('bangs'), hairMat);
  if (look.style === 'medium') { add(lookGeom('medium'), hairMat); add(lookGeom('bangs'), hairMat); }
  if (look.style === 'hood') { const hm = solidMat(LOOK3D.hood, 0.95); add(lookGeom('hood'), hm); add(lookGeom('hoodRim'), hm); }
  if (look.glasses != null) {
    const gm = solidMat(look.glasses, 0.35);
    for (const sd of [-1, 1]) { add(lookGeom('lens'), gm, sd * 0.037, 0.137, 0.111); add(lookGeom('temple'), gm, sd * 0.088, 0.137, 0.062); }
    add(lookGeom('bar'), gm, 0, 0.139, 0.113);
  }
}

function createPlayerMesh(shirtHex, num, posLabel, isGk = false, body = null) {
  const kit = kitFor(shirtHex);
  const look = body?.look || null;
  if (GLB) { // 새 3D 모델 (js/03_player_glb.js) — 등번호는 옷 셰이더가 칠함
    const H = createPlayerMeshGlb(shirtHex, num, posLabel, isGk, body);
    return finishPlayerMesh(H, H.group, num, posLabel, body, { numTex: null });
  }
  // SD 선수: faces.js에서 정한 피부색 · 머리색
  let skin = solidMat(SKIN[(num * 7) % SKIN.length], 0.7);
  if (look) {
    skin = new THREE.MeshStandardMaterial({ color: look.skin ?? LOOK3D.skin, roughness: 0.7 }); // faces.js 피부색 (얼굴 모델과 같은 색)
  }
  const hair = look ? solidMat(look.hair, look.style === 'buzz' ? 1 : 0.9) : solidMat(HAIR[(num * 3) % HAIR.length], 0.9);
  const H = buildHuman([kit.shirt, kit.shorts, kit.socks, skin, hair, bootMat, gloveMat, kit.shorts], isGk, body);
  if (look) applyLook(H, look, hair, skin);
  H.group.userData.lookSkin = look ? skin : null;
  const { group, rig, legL, legR, armL, armR } = H;
  // 등번호: 가슴 뼈에 붙어서 몸과 같이 움직임
  const numTex = makeNumberTexture(num, kit.numberColor);
  const back = new THREE.Mesh(PGEO_NUMBER, new THREE.MeshBasicMaterial({ map: numTex, transparent: true }));
  back.position.set(0, 0.06, -0.132);
  back.rotation.y = Math.PI;
  H.bones.chest.add(back);
  return finishPlayerMesh(H, group, num, posLabel, body, { numTex });
}
/** 이름표 · 발밑 고리 · userData (예전 · 새 모델 공통) */
function finishPlayerMesh(H, group, num, posLabel, body, extra) {
  const { rig, legL, legR, armL, armR } = H;
  const pname = body?.name || body?.tpl?.name || '';
  const canvas = makeLabelCanvas(num, posLabel, 0, false, null, pname);
  const tex = srgb(new THREE.CanvasTexture(canvas));
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(2.18, 0.9, 1);
  sprite.position.y = 2.55;
  sprite.renderOrder = 10;
  group.add(sprite);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.85, 28),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.visible = false;
  group.add(ring);

  Object.assign(group.userData, {
    ring, sprite, tex, canvas, numTex: extra.numTex, rig, legL, legR, armL, armR, bones: H.bones, skin: H.skin,
    num, label: posLabel, lastGauge: -1, pname, glb: H.glb || null, handL: H.handL || null, handR: H.handR || null,
  });
  scene.add(group);
  return group;
}

function disposePlayerMesh(mesh) {
  scene.remove(mesh);
  const u = mesh.userData;
  u.tex?.dispose();
  u.numTex?.dispose();
  u.sprite?.material?.dispose();
  u.ring?.geometry?.dispose();
  u.ring?.material?.dispose();
  u.skin?.skeleton?.dispose(); // 뼈대 데이터(공유 몸 모양은 지우지 않음)
  u.lookSkin?.dispose(); // SD 선수 피부 재질
  if (u.glb) disposeGlbHuman(u); // 새 모델: 동작 · 뼈대 데이터 (공유 모양 · 재질은 지우지 않음)
}

function updatePlayerGauge(p, gauge, show) {
  const u = p.mesh.userData;
  const key = show ? Math.round(gauge * 40) : -1;
  if (u.lastGauge === key) return; // 값이 바뀔 때만 캔버스 다시 그림
  u.lastGauge = key;
  makeLabelCanvas(p.num, p.label, gauge, show, u.canvas, u.pname);
  u.tex.needsUpdate = true;
}

// ----- 공을 손으로 드는 장면 (세트피스 키커 · 승부차기 키커 · 스로인 · 키퍼) -----
// 그릴 때마다 실제 두 손(뼈대) 위치를 계산해서 공을 정확히 두 손 사이에 둠
const CARRY_POSE = {          // arm: 팔을 앞으로 드는 각도 · elbow: 팔꿈치 · inward: 두 손을 모으는 각도 (라디안)
  front: { arm: -1.05, elbow: -0.55, inward: -0.08 }, // 허리 앞에 들고 걸어옴 (공이 커서 두 손을 살짝 벌림)
  over: { arm: -2.85, elbow: -0.55, inward: -0.09 },  // 스로인: 머리 위
  chest: { arm: -1.15, elbow: -0.85, inward: -0.07 }, // 키퍼: 가슴 앞에 안음
  place: { arm: -0.35, elbow: -0.2 },                // 쪼그려 내려놓을 때 (손이 바닥 쪽)
};
const SPI_T = { carry: 125, place: 140 }, PEN_T = { carry: 36, place: 58 }; // 들고 오기 · 내려놓기 끝 프레임
/** 지금 공을 손에 들고 있는 방식 (없으면 null) */
function carryOf(p) {
  if (!p || p.isReferee) return null;
  if (phase === 'sp_intro' && spIntro?.taker === p) return spIntro.t <= SPI_T.carry ? 'front' : spIntro.t <= SPI_T.place ? 'place' : null;
  if (phase === 'setpiece' && setpiece?.taker === p) {
    if (setpiece.cut) return setpiece.cut.t <= PEN_T.carry ? 'front' : setpiece.cut.t <= PEN_T.place ? 'place' : null;
    if (setpiece.type === 'throw') return 'over';
  }
  if (ball.holdByGk === p) return 'chest';
  return null;
}
/** 내려놓는 중 공이 아직 손에 있나 (쪼그려 가장 낮아질 때 놓음) */
function ballInHands(p) {
  const c = carryOf(p);
  if (!c) return false;
  if (c !== 'place') return true;
  const k = spIntro?.taker === p ? (spIntro.t - SPI_T.carry) / (SPI_T.place - SPI_T.carry) : (setpiece.cut.t - PEN_T.carry) / (PEN_T.place - PEN_T.carry);
  return k < 0.5;
}
const _hL = new THREE.Vector3(), _hR = new THREE.Vector3();
/** 두 손 가운데 (월드 좌표) → p.handMid 에 저장 */
function updateHandMid(p) {
  const u = p.mesh.userData, B = u.bones;
  if (!B) return null;
  p.mesh.updateMatrixWorld(true);
  if (u.handL) { u.handL.getWorldPosition(_hL); u.handR.getWorldPosition(_hR); } // 새 모델: 손바닥 자리
  else {
    B.foreL.localToWorld(_hL.set(0, -0.28, 0.005));
    B.foreR.localToWorld(_hR.set(0, -0.28, 0.005));
  }
  p.handMid = { x: (_hL.x + _hR.x) / 2, y: (_hL.y + _hR.y) / 2, z: (_hL.z + _hR.z) / 2 };
  return p.handMid;
}

// ----- 선수 동작 설정값 -----
const ANIM = {
  kneeWalk: 0.55,   // 걸을 때 무릎 굽힘 (다리 흔드는 폭에 곱함)
  kneeRun: 0.75,    // 전력 질주일 때 무릎을 더 굽히는 양
  elbowWalk: 0.25,  // 걸을 때 팔꿈치 굽힘(라디안)
  elbowRun: 1.05,   // 달릴 때 팔꿈치를 더 굽히는 양
  leanRun: 0.14,    // 달릴 때 몸을 앞으로 숙이는 정도
  twist: 0.18,      // 팔다리 반대로 몸통이 비틀리는 정도
  bob: 0.035,       // 한 걸음마다 몸이 오르내리는 높이(m)
  // E 전력 질주(p.sprinting) 전용 모션 — 방향키로만 뛸 때와 확실히 다르게 (사용자 승인 수치)
  spr: { lean: 0.35, stride: 1.25, arm: 1.25, elbow: 1.57, knee: 0.6, bob: 1.5, blend: 0.18, thighMax: 1.25, shin: 1.6 }, // 상체 약 20° · 보폭 1.25배 · 팔 다리의 1.25배 · 팔꿈치 90° · 앞무릎 +0.6rad · 오르내림 1.5배 · 바뀌는 빠르기 · 허벅지 최대 72° · 무릎 들 때 정강이 접힘
};
function animatePlayer(p) {
  const u = p.mesh.userData, B = u.bones;
  if (u.glb?.rigProc) { const r = u.glb.rigProc; u.rig.rotation.x = r.rx; u.rig.rotation.z = r.rz; u.rig.position.y = r.py; } // 새 모델: 지난 화면에 동작 파일 때문에 빼 둔 몸 통째 회전을 되돌린 뒤 계산
  const spd = Math.hypot(p.vx, p.vz);
  p.animPhase = (p.animPhase || 0) + spd * 1.9;
  const amp0 = clamp(spd * 4.4, 0, 0.95);
  const runK = clamp((amp0 - 0.35) / 0.45, 0, 1); // 0 = 걷기 · 1 = 빠르게 달림
  const SP = ANIM.spr;
  p.sprK = lerp(p.sprK || 0, p.sprinting && spd > WALK0 * 0.8 ? 1 : 0, SP.blend); // E 질주 모션 비중 (부드럽게 바뀜) — 기준은 예전 걷기 속도(WALK0) × 0.8 ≈ 5.5m/s (WALK를 올린 뒤 기준도 같이 올라가 7.8m/s가 되어 느린 · 지친 선수 · 키퍼는 E를 눌러도 질주 모션이 안 나왔음)
  const sk = p.sprK, amp = amp0 * (1 + (SP.stride - 1) * sk);
  const ph = p.animPhase, s = Math.sin(ph);
  const lift = q => -sk * SP.knee * amp0 * Math.max(0, -Math.sin(q)); // 질주: 앞으로 나오는 다리를 더 높이
  const liftL = lift(ph), liftR = lift(ph + Math.PI);
  u.legL.rotation.x = Math.max(-SP.thighMax, s * amp + liftL);   // 허벅지를 너무 수평 위로 차올리지 않게
  u.legR.rotation.x = Math.max(-SP.thighMax, -s * amp + liftR);
  u.armL.rotation.x = -s * amp * lerp(0.8, SP.arm, sk);
  u.armR.rotation.x = s * amp * lerp(0.8, SP.arm, sk);
  if (p.role !== 'GK') { u.armL.rotation.z = 0.12; u.armR.rotation.z = -0.12; }
  // 무릎: 다리가 뒤에서 앞으로 넘어오는 동안 가장 많이 굽힘 (q = 그 다리의 위상)
  const knee = q => amp * (0.15 + (ANIM.kneeWalk + ANIM.kneeRun * runK + SP.knee * sk) * Math.max(0, Math.sin(q - Math.PI / 4)));
  let kneeL = knee(ph) - liftL * SP.shin, kneeR = knee(ph + Math.PI) - liftR * SP.shin; // 무릎을 높이 들 땐 정강이를 접음
  let elbow = lerp(-(ANIM.elbowWalk + ANIM.elbowRun * runK), -SP.elbow, sk);
  let lean = lerp(0.03 + ANIM.leanRun * runK, SP.lean, sk);
  const tw = -s * amp * ANIM.twist;
  if (p.shake > 0) u.armR.rotation.x = -1.15; // 악수
  if (p.whistle) { u.armR.rotation.x = -2.6; u.armR.rotation.z = -0.25; } // 휘슬 불며 팔을 들어 지점 가리킴
  else if (p.isReferee) u.armR.rotation.z = -0.12;
  const carry = carryOf(p);
  let carryIn = 0;
  if (carry) { // 공을 두 손으로 듦: 앞 · 머리 위(스로인) · 가슴(키퍼) · 내려놓기
    const P = CARRY_POSE[carry === 'place' ? 'front' : carry];
    u.armL.rotation.x = u.armR.rotation.x = P.arm; elbow = P.elbow; carryIn = P.inward;
  }
  if (p.touchAnim > 0 && !(p.kickAnim > 0)) {
    // 드리블 터치: 주발을 짧게 앞으로 툭 (무릎은 살짝 굽힌 채)
    const t = 1 - p.touchAnim / DRIBBLE.touchAnimF, left = p.kickLeft ?? (p.preferredFoot === 'left');
    const sw = Math.sin(t * Math.PI);
    (left ? u.legL : u.legR).rotation.x = lerp((left ? u.legL : u.legR).rotation.x, -0.55 - amp * 0.3, sw);
    if (left) kneeL = lerp(kneeL, 0.35, sw); else kneeR = lerp(kneeR, 0.35, sw);
  }
  if (p.kickAnim > 0) {
    // 차기: 뒤로 끌어올림(무릎 접힘) → 앞으로 휘둘러 뻗음 · 반대 팔은 옆으로 벌려 균형
    const t = 1 - p.kickAnim / 14, left = p.kickLeft ?? (p.preferredFoot === 'left');
    const th = left ? u.legL : u.legR;
    let kk;
    if (t < 0.35) { const k = t / 0.35; th.rotation.x = 0.75 * k; kk = 1.5 * k; }
    else { const k = (t - 0.35) / 0.65; th.rotation.x = 0.75 - 2.15 * Math.sin(k * Math.PI / 2); kk = 0.08 + 1.42 * Math.max(0, 1 - k * 2.4); }
    if (left) { kneeL = kk; kneeR = 0.3; } else { kneeR = kk; kneeL = 0.3; }
    (left ? u.legR : u.legL).rotation.x = 0.1;
    const armO = left ? u.armR : u.armL;
    armO.rotation.x = -0.5; armO.rotation.z = left ? -0.85 : 0.85;
    lean -= 0.18 * Math.sin(t * Math.PI);
  }
  let turnDip = 0;
  if (p.dturn && !(p.kickAnim > 0)) {
    // 드리블 반대 방향 턴 (DTURN): 발바닥 끌기 = 주발을 공 위로 뻗었다가 몸 쪽 · 뒤로 끌어옴 · 접기 = 무릎을 굽혀 낮추며 주발로 공을 감싸 돌림(인사이드 = 몸 안쪽으로 · 아웃사이드 = 바깥으로) · 두 팔은 옆으로 벌려 균형
    const d = p.dturn, k = Math.min(1, d.t / d.F), sw = Math.sin(k * Math.PI), left = d.left;
    const leg = left ? u.legL : u.legR, other = left ? u.legR : u.legL, out = left ? 1 : -1; // 다리 z 회전: 왼다리 + / 오른다리 − = 바깥
    if (d.kind === 'drag') {
      leg.rotation.x = lerp(-0.6, 0.3, k * k * (3 - 2 * k)); other.rotation.x = 0.05;
      if (left) { kneeL = 0.25 + 0.45 * sw; kneeR = 0.35; } else { kneeR = 0.25 + 0.45 * sw; kneeL = 0.35; }
      leg.rotation.z = 0; lean = lean * (1 - sw) - 0.06 * sw; turnDip = 0.05 * sw;
    } else {
      leg.rotation.x = -0.5 * sw; other.rotation.x = 0.15 * sw;
      leg.rotation.z = (d.inside ? -0.45 : 0.4) * out * sw;
      if (left) { kneeL = 0.45 * sw + 0.2; kneeR = 0.55 * sw + 0.2; } else { kneeR = 0.45 * sw + 0.2; kneeL = 0.55 * sw + 0.2; }
      lean = lerp(lean, 0.12, sw); turnDip = 0.1 * sw;
    }
    u.armL.rotation.x *= 1 - sw; u.armR.rotation.x *= 1 - sw;
    u.armL.rotation.z = 0.12 + 0.55 * sw; u.armR.rotation.z = -0.12 - 0.55 * sw;
  } else if (p.role !== 'GK') { u.legL.rotation.z *= 0.6; u.legR.rotation.z *= 0.6; } // 턴 뒤 다리 옆 벌림을 되돌림
  // 키퍼 다이빙: 몸을 옆으로 날리며 두 팔을 머리 위(날아가는 쪽)로 쭉 뻗음 · 높은 공은 덜 눕고 더 높이
  let armsUp = false;
  if (p.role === 'GK') {
    if (p.gkPoseT > 0) p.gkPoseT--; else p.gkPose = null;
    const spread = p.gkPose === 'spread', up = p.gkPose === 'up';
    u.armL.rotation.z = lerp(u.armL.rotation.z, spread ? 1.35 : up ? 0.15 : 0.12, 0.35);
    u.armR.rotation.z = lerp(u.armR.rotation.z, spread ? -1.35 : up ? -0.15 : -0.12, 0.35);
    u.legL.rotation.z = lerp(u.legL.rotation.z, spread ? 0.45 : 0, 0.35);
    u.legR.rotation.z = lerp(u.legR.rotation.z, spread ? -0.45 : 0, 0.35);
    if (up) { u.armL.rotation.x = u.armR.rotation.x = -3.05; armsUp = true; }
    if (spread) { u.armL.rotation.x = u.armR.rotation.x = -0.3; elbow = -0.25; kneeL = Math.max(kneeL, 0.35); kneeR = Math.max(kneeR, 0.35); }
  }
  if (p.dive > 0) {
    const t = p.dive / 30;
    u.rig.rotation.z = lerp(u.rig.rotation.z, (p.diveDir ?? 1) * (p.diveHigh ? 1.15 : 1.45) * Math.min(1, t * 2), 0.3);
    u.armL.rotation.x = u.armR.rotation.x = -2.95;
    u.armL.rotation.z = u.armR.rotation.z = 0;
    armsUp = true; kneeL = 0.25; kneeR = 0.6;
  } else {
    u.rig.rotation.z *= 0.8;
  }
  // 걸음마다 살짝 오르내림 (발이 땅을 밀 때 높아짐)
  u.rig.position.y = (p.jumpY || 0) + (u.glb ? 0 : Math.abs(Math.cos(ph)) * ANIM.bob * amp * (1 + (SP.bob - 1) * sk)); // 새 모델은 달리기 동작 파일에 오르내림이 들어 있음
  u.rig.position.y -= turnDip; // 턴할 때 무릎을 굽혀 살짝 낮아짐
  if (p.cheer > 0) {
    const w = Math.sin(simTime / 140 + p.num) * 0.25;
    u.armL.rotation.x = -2.7 * Math.min(1, p.cheer) + w;
    u.armR.rotation.x = -2.7 * Math.min(1, p.cheer) - w;
    armsUp = true;
  }
  if (p.lying > 0) {
    u.rig.rotation.z = p.lying * 1.5;
    u.rig.position.y += p.lying * 0.6;
    kneeL = 0.5 * p.lying; kneeR = 0.15; lean = 0;
  }
  const slideLean = p.tackle?.kind === 'slide' ? -1.2 : p.stun > 0 ? -0.9 : 0;
  if (slideLean || Math.abs(u.rig.rotation.x) > 0.01) {
    u.rig.rotation.x = lerp(u.rig.rotation.x, slideLean, 0.35);
    u.rig.position.y -= Math.abs(u.rig.rotation.x) * 0.38;
  }
  if (p.tackle) {
    const left = p.preferredFoot === 'left', slide = p.tackle.kind === 'slide';
    (left ? u.legL : u.legR).rotation.x = slide ? -1.5 : -1.1;
    if (left) { kneeL = 0.05; kneeR = slide ? 1.3 : 0.45; } else { kneeR = 0.05; kneeL = slide ? 1.3 : 0.45; } // 받치는 다리는 접힘
    if (slide) lean = 0;
  }
  if (p.crouch > 0) {
    u.rig.position.y -= p.crouch * 0.42;
    u.rig.rotation.x = p.crouch * 0.55;
    u.legL.rotation.x = u.legR.rotation.x = -p.crouch * 1.1;
    u.armL.rotation.x = u.armR.rotation.x = carry ? lerp(CARRY_POSE.front.arm, CARRY_POSE.place.arm, p.crouch) : -p.crouch * 1.3;
    if (carry) elbow = lerp(CARRY_POSE.front.elbow, CARRY_POSE.place.elbow, p.crouch);
    kneeL = kneeR = p.crouch * 2.0; // 무릎을 접어 쪼그려 앉음
  } else if (u.rig.rotation.x) u.rig.rotation.x *= 0.7;
  if (!B) return;
  if (armsUp && !carry) elbow = -0.1; // 팔을 들 땐 쭉 뻗음
  if (carry) { u.armL.rotation.z = -carryIn; u.armR.rotation.z = carryIn; } // 두 손을 공 크기만큼 모음
  B.shinL.rotation.x = kneeL;
  B.shinR.rotation.x = kneeR;
  B.foreL.rotation.x = elbow;
  B.foreR.rotation.x = elbow;
  B.hips.rotation.y = -tw * 0.8;
  B.spine.rotation.set(lean, tw, 0);
  B.chest.rotation.set(lean * 0.4, tw * 0.6, 0);
  B.head.rotation.set(0.08 - lean * 1.1, -tw * 1.3, 0); // 몸이 기울고 비틀려도 시선은 앞으로 (평소엔 턱을 살짝 당김)
  if (u.glb) driveGlb(p, u); // 새 모델: 기본 이동은 동작 파일 · 나머지는 위에서 계산한 예전 동작을 새 뼈대로 옮김
}
