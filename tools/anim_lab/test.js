// 선수 모델 시험 페이지 (1단계 M1) — 게임과 분리. 결과 파일 assets/models/apex_player.glb · apex_anims.glb를 그대로 씀.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SD_FACES, buildFaceGeometry } from '../../faces.js';

// ===== 설정값 (이 페이지만 — 게임과 무관) =====
const LAB = {
  dir: new URLSearchParams(location.search).get('dir') || '../../assets/models/',
  height: 1.81,               // 키 181cm일 때 모델 키(m) — 게임 BODY.heightRef와 같은 기준
  ballR: 0.11,                // 공 반지름 (게임과 같음)
  shotSpeed: 22, shotUp: 3.5, // 시험용 공이 날아가는 속도(m/s) — 겉모습 확인용 (임의로 정한 값)
  fadeIn: 0.08, fadeOut: 0.15, // 차기 동작으로 넘어가고 돌아오는 시간(초)
  rateMin: 0.6, rateMax: 1.6, // 달리기 동작 재생 빠르기 한도 (속도 ÷ 동작 자체 속도)
};
// 게임 값 그대로 (js/04_ball_state.js TEAM_COLORS · GK_KITS · js/03_player_model.js SKIN · BODY)
const TEAM_COLORS = [['블루', 0x2563eb], ['레드', 0xdc2626], ['화이트', 0xe8eef7], ['블랙', 0x1e293b], ['그린', 0x16a34a], ['오렌지', 0xea580c], ['옐로', 0xca8a04], ['시안', 0x0891b2]];
const GK_KITS = [0x84cc16, 0xf472b6, 0x8b5cf6, 0xfde047, 0x14b8a6, 0x9ca3af];
const SKIN = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const BODY = { heightRef: 181, heightMin: 0.95, heightMax: 1.05, bmiRef: 23, girthPerBmi: 0.015, girthMin: 0.93, girthMax: 1.08 };
const BOOT = 0x111111, GLOVE = 0xf8fafc, REF = 0x111827;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lum = hex => (0.299 * ((hex >> 16) & 255) + 0.587 * ((hex >> 8) & 255) + 0.114 * (hex & 255)) / 255;

// ===== 화면 =====
const view = document.getElementById('view'), hud = document.getElementById('hud'), flashEl = document.getElementById('flash');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
view.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x87b4e0); scene.fog = new THREE.Fog(0x87b4e0, 60, 160);
const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 400);
const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(0, 0.9, 0); controls.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3a5a2a, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(6, 12, 5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 }); scene.add(sun); scene.add(sun.target);
function resize() { const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// 바닥: 줄무늬 잔디 + 1m 선 (달리기 속도대로 뒤로 지나감 — 발이 미끄러지는지 보는 용도)
const gc = document.createElement('canvas'); gc.width = 64; gc.height = 256; { const g = gc.getContext('2d');
  g.fillStyle = '#3f8f3a'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#367f33'; g.fillRect(0, 128, 64, 128);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 0, 64, 3); g.fillRect(0, 128, 64, 3); }
const gtex = new THREE.CanvasTexture(gc); gtex.colorSpace = THREE.SRGBColorSpace; gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(30, 60); gtex.anisotropy = 8;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: gtex, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
// 120m에 60번 반복 = 2m 한 칸(1m마다 선) → 바닥을 z만큼 옮기려면 offset = z / 2

// ===== 불러오기 =====
const loader = new GLTFLoader();
const [PG, AG] = await Promise.all([loader.loadAsync(LAB.dir + 'apex_player.glb'), loader.loadAsync(LAB.dir + 'apex_anims.glb')]).catch(e => {
  document.getElementById('load').textContent = '모델 파일을 못 불러왔어요: ' + LAB.dir + ' (' + e.message + ')'; throw e; });
document.getElementById('load').remove();
let META = null; AG.scene.traverse(o => { if (o.userData?.apex) META = o.userData.apex; });
const CLIP = Object.fromEntries(AG.animations.map(c => [c.name, c]));
const CM = META.clips;
const REGION = PG.scene.userData.apex?.regions || { skin: 0, shirt: 1, shorts: 2, socks: 3, boots: 4, hands: 5 };

// 모델 기본 정보: 기본 자세 키(정수리) · 등 뒤 표면
const tpl = PG.scene; tpl.updateMatrixWorld(true);
let tplBody; tpl.traverse(o => { if (o.isSkinnedMesh && o.name === 'body') tplBody = o; });
const rest = (() => {
  const g = tplBody.geometry, p = g.attributes.position, c = g.attributes.color, v = new THREE.Vector3();
  let top = 0, back = 0; tplBody.skeleton.update();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); tplBody.applyBoneTransform(i, v); v.applyMatrix4(tplBody.matrixWorld);
    top = Math.max(top, v.y);
    if (Math.round(c.getX(i) * 10) === REGION.shirt && Math.abs(v.x) < 0.06 && v.y > 1.26 && v.y < 1.42) back = Math.min(back, v.z);
  }
  const hp = new THREE.Vector3(); tpl.getObjectByName('Head').getWorldPosition(hp);
  return { top, back, headPos: hp.applyMatrix4(new THREE.Matrix4().copy(tplBody.matrixWorld).invert()) };
})();
const baseScale = LAB.height / rest.top;
const tris = {}; tpl.traverse(o => { if (o.isMesh) tris[o.name] = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });

// 등번호 자리: 가슴 뼈(spine_03) 기준 로컬 변환 (기본 자세에서 등 뒤 표면에 붙게)
const numLocal = (() => {
  const bone = tpl.getObjectByName('spine_03');
  const w = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.335, rest.back - 0.006), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), new THREE.Vector3(1, 1, 1));
  return new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(w);
})();
// SD 얼굴 자리: 머리 뼈 기준, 기본 자세에서 똑바로 선 좌표(+y 위 · +z 앞) — faces.js 좌표계(머리 뼈 원점)
const faceLocal = (() => {
  const bone = tpl.getObjectByName('Head'), p = new THREE.Vector3(); bone.getWorldPosition(p);
  return new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
})();

// 차는 순간 발끝 위치 · 방향 (기본 크기 기준, 미리 계산)
const KICK = {};
{
  const probe = SkeletonUtils.clone(tpl), mx = new THREE.AnimationMixer(probe);
  const toe = (s) => { const a = new THREE.Vector3(), b = new THREE.Vector3(); probe.getObjectByName('ball_' + s).getWorldPosition(a); probe.getObjectByName('ball_leaf_' + s).getWorldPosition(b); return a.add(b).multiplyScalar(0.5); };
  for (const n of ['shot', 'shot_L', 'run_shot', 'run_shot_L']) {
    const m = CM[n]; if (!m) continue; const act = mx.clipAction(CLIP[n]); act.play();
    const pose = t => { act.time = t; mx.update(0); probe.updateMatrixWorld(true); return toe(m.kick); };
    const p1 = pose(m.contactT), p0 = pose(Math.max(0, m.contactT - 1 / 30));
    const dir = p1.clone().sub(p0).setY(0).normalize();
    act.time = m.contactT; mx.update(0); probe.updateMatrixWorld(true);
    const tip = new THREE.Vector3(); probe.getObjectByName('ball_leaf_' + m.kick).getWorldPosition(tip);
    KICK[n] = { tip, dir }; act.stop();
  }
}

// ===== 유니폼 재질 (부위 번호 → 색, 정점 셰이더에서 고름 · 선수 1명 = 그리기 1번) =====
const kitCache = new Map();
function kitMaterial(k) {
  const key = JSON.stringify(k); if (kitCache.has(key)) return kitCache.get(key);
  const cols = []; cols[REGION.skin] = k.skin; cols[REGION.shirt] = k.shirt; cols[REGION.shorts] = k.shorts; cols[REGION.socks] = k.socks; cols[REGION.boots] = k.boots; cols[REGION.hands] = k.hands;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  m.userData.uKit = { value: cols.map(h => new THREE.Color(h)) }; m.userData.uHide = { value: k.hideHead ? 1 : 0 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uKit = m.userData.uKit; sh.uniforms.uHide = m.userData.uHide; sh.uniforms.uHeadPos = { value: rest.headPos };
    // SD 얼굴: 기본 얼굴(머리 뼈 정점)을 머리 뼈 자리 한 점으로 모아 숨김 → 그 자리에 faces.js 얼굴
    sh.vertexShader = 'uniform vec3 uKit[6];\nuniform float uHide;\nuniform vec3 uHeadPos;\n' + sh.vertexShader
      .replace('#include <color_vertex>', 'vColor = uKit[int(color.r * 10.0 + 0.5)];')
      .replace('#include <begin_vertex>', 'vec3 transformed = (uHide > 0.5 && color.g > 0.5) ? uHeadPos : vec3(position);');
  };
  kitCache.set(key, m); return m;
}
function kitFor(team, gk, skin) {
  if (team === 'ref') return { skin, shirt: REF, shorts: REF, socks: REF, boots: BOOT, hands: skin };
  const shirt = gk ? GK_KITS[0] : team, light = lum(shirt) > 0.6;
  return { skin, shirt, shorts: light ? 0x1e293b : 0xf8fafc, socks: shirt, boots: BOOT, hands: gk ? GLOVE : skin };
}
const numTex = new Map();
function numberTex(n, color) {
  const key = n + color; if (numTex.has(key)) return numTex.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = color; g.font = '800 44px Pretendard, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 32, 36);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; numTex.set(key, t); return t;
}
const numGeo = new THREE.PlaneGeometry(0.24, 0.24), hairMats = new Map();
const hairMatOf = hex => { if (!hairMats.has(hex)) hairMats.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9 })); return hairMats.get(hex); };

// ===== 선수 1명 =====
function makePlayer(o) {
  const root = SkeletonUtils.clone(tpl), M = {};
  root.traverse(x => { if (x.isSkinnedMesh) { M[x.name] = x; x.castShadow = true; x.frustumCulled = false; } });
  const p = { root, M, mixer: new THREE.AnimationMixer(root), acts: {}, phase: Math.random(), idleT: Math.random() * 3, speed: 0, kick: null, opts: {} };
  for (const n in CLIP) { const a = p.mixer.clipAction(CLIP[n]); p.acts[n] = a; if (CM[n].loop) { a.timeScale = 0; a.play(); a.setEffectiveWeight(0); } else { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
  const num = new THREE.Mesh(numGeo, new THREE.MeshBasicMaterial({ transparent: true }));
  numLocal.decompose(num.position, num.quaternion, num.scale); root.getObjectByName('spine_03').add(num); p.num = num;
  p.faceAnchor = new THREE.Object3D(); faceLocal.decompose(p.faceAnchor.position, p.faceAnchor.quaternion, p.faceAnchor.scale); root.getObjectByName('Head').add(p.faceAnchor);
  dress(p, o); scene.add(root); return p;
}
function dress(p, o) {
  p.opts = { ...p.opts, ...o }; const O = p.opts;
  const sd = O.sd ? SD_FACES[O.sd] : null, skin = sd?.skin ?? O.skin;
  const kit = kitFor(O.team, O.gk, skin);
  p.M.body.material = kitMaterial({ ...kit, hideHead: !!sd });
  p.num.material.map = numberTex(O.num, lum(kit.shirt) > 0.6 ? '#111827' : '#ffffff'); p.num.material.needsUpdate = true; p.num.visible = O.team !== 'ref';
  const hm = hairMatOf(sd?.hair ?? O.hairColor ?? 0x2a1c14);
  for (const h of ['hair_buzzed', 'hair_parted', 'hair_long']) if (p.M[h]) { p.M[h].visible = O.hair === h; p.M[h].material = hm; }
  if (p.M.beard) { p.M.beard.visible = !sd && !!O.beard; p.M.beard.material = hm; }
  p.M.brows.material = hm; p.M.eyes.visible = p.M.brows.visible = !sd;
  p.faceAnchor.clear();
  if (sd) { const F = faceCache(O.sd); p.faceAnchor.add(new THREE.Mesh(F.skin, new THREE.MeshStandardMaterial({ color: sd.skin, roughness: 0.7 })), new THREE.Mesh(F.parts, faceMat)); }
  const h = O.height ?? BODY.heightRef, w = O.weight ?? 76;
  const sh = clamp(h / BODY.heightRef, BODY.heightMin, BODY.heightMax), girth = clamp(1 + (w / ((h / 100) ** 2) - BODY.bmiRef) * BODY.girthPerBmi, BODY.girthMin, BODY.girthMax);
  p.scale = sh * baseScale; p.root.scale.set(p.scale * girth, p.scale, p.scale * girth);
}
const faces = new Map(), faceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
const faceCache = n => { if (!faces.has(n)) faces.set(n, buildFaceGeometry({ name: n, ...SD_FACES[n] })); return faces.get(n); };

// 달리기 섞기: 속도 → 서기 · 걷기 · 조깅 · 질주 비중 (각 동작 자체 속도 기준)
const LOCO = ['idle', 'walk', 'jog', 'sprint'];
const NAT = { idle: 0, walk: CM.walk.naturalSpeed, jog: CM.jog.naturalSpeed, sprint: CM.sprint.naturalSpeed };
function locoWeights(s) {
  const w = { idle: 0, walk: 0, jog: 0, sprint: 0 };
  for (let i = 0; i < 3; i++) { const a = LOCO[i], b = LOCO[i + 1];
    if (s <= NAT[b]) { const u = clamp((s - NAT[a]) / (NAT[b] - NAT[a]), 0, 1); w[a] = 1 - u; w[b] = u; return w; } }
  w.sprint = 1; return w;
}
function updatePlayer(p, dt) {
  if (p.view) { const a = p.acts[p.view]; p.viewT += dt; a.time = p.viewT % CM[p.view].dur; p.mixer.update(0); return; }
  const s = p.kick ? p.kick.loco : p.speed, w = locoWeights(s);
  let k = 0;
  if (p.kick) { const K = p.kick, a = p.acts[K.name], d = CM[K.name].dur; K.t += dt; a.time = Math.min(K.t, d);
    k = Math.min(1, K.t / LAB.fadeIn); if (K.t > d - LAB.fadeOut) k = Math.max(0, (d - K.t) / LAB.fadeOut);
    a.setEffectiveWeight(k); if (K.t >= d) { a.stop(); p.kick = null; k = 0; } }
  // 주기 맞추기: 걷기 · 조깅 · 질주를 같은 걸음 위상으로
  let cyc = 0; for (const n of ['walk', 'jog', 'sprint']) cyc += w[n] * clamp(s / NAT[n], LAB.rateMin, LAB.rateMax) / CM[n].dur;
  p.phase = (p.phase + cyc * dt) % 1; p.idleT += dt;
  for (const n of LOCO) { const a = p.acts[n]; a.time = n === 'idle' ? p.idleT % CM.idle.dur : p.phase * CM[n].dur; a.setEffectiveWeight(w[n] * (1 - k)); }
  p.mixer.update(0);
}

// ===== 시험 장면 (1명) =====
const ui = { team: TEAM_COLORS[0][1], gk: false, num: 10, skin: SKIN[1], hair: 'hair_buzzed', beard: false, sd: '', height: 181, weight: 75 };
let solo = makePlayer(ui), crowd = null, speed = 0, slow = 1, groundZ = 0;
const ball = new THREE.Mesh(new THREE.SphereGeometry(LAB.ballR, 24, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
ball.castShadow = true; ball.visible = false; scene.add(ball);
const ballDot = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.17, 24), new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide }));
ballDot.rotation.x = -Math.PI / 2; ballDot.position.y = 0.01; ballDot.visible = false; scene.add(ballDot);
let shot = null, lastHit = null;

function kick(name) {
  if (crowd || !CM[name]) return; if (solo.view) viewClip('');
  const m = CM[name], K = KICK[name], sc = solo.scale;
  if (solo.kick) solo.acts[solo.kick.name].stop(); // 앞 차기 동작이 남아 있으면 끔
  solo.acts[name].reset().play(); solo.acts[name].timeScale = 0; // 시간은 직접 맞춤(느리게 · 단계 실행)
  solo.kick = { name, t: 0, loco: 0 };
  // 공: 땅 위, 닿는 순간 발끝(ball_leaf)에서 공 표면까지 0이 되는 자리 (차는 방향 앞)
  const tip = K.tip.clone().multiplyScalar(sc), R = LAB.ballR, h = Math.sqrt(Math.max(0, R * R - (R - tip.y) ** 2));
  const f = tip.clone().add(K.dir.clone().multiplyScalar(h));
  const trC = travelAt(m, m.contactT);
  shot = { name, at: new THREE.Vector3(f.x, LAB.ballR, f.z), trC, v: null, t: 0 };
  ball.visible = true; ballDot.visible = true;
}
function travelAt(m, t) { // 동작의 이동 경로(m, 크기 반영) — 제자리 동작이라 바닥과 공을 대신 뒤로 옮김
  if (!m.travel) return [0, 0];
  const i = clamp(t * META.fps, 0, m.travel.length - 1), a = Math.floor(i), b = Math.min(a + 1, m.travel.length - 1), u = i - a;
  return [(m.travel[a][0] * (1 - u) + m.travel[b][0] * u) * solo.scale, (m.travel[a][1] * (1 - u) + m.travel[b][1] * u) * solo.scale];
}
function toeWorld(p, s) { const a = new THREE.Vector3(), b = new THREE.Vector3(); p.root.getObjectByName('ball_' + s).getWorldPosition(a); p.root.getObjectByName('ball_leaf_' + s).getWorldPosition(b); return [a, b]; }
function segDist(p, a, b) { const ab = b.clone().sub(a), t = clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(a.clone().add(ab.multiplyScalar(t))); }

function stepSolo(dt) {
  let gv = speed; // 바닥이 지나가는 속도
  if (solo.kick) {
    const K = solo.kick, m = CM[K.name];
    if (m.travel) { const [, z1] = travelAt(m, K.t + dt), [, z0] = travelAt(m, K.t); gv = (z1 - z0) / Math.max(dt, 1e-6); } else gv = 0;
  }
  updatePlayer(solo, dt);
  groundZ += gv * dt; gtex.offset.y = groundZ / 2;
  if (shot) {
    const m = CM[shot.name], t = solo.kick ? solo.kick.t : 99;
    if (!shot.v) {
      const [x, z] = travelAt(m, Math.min(t, m.contactT));
      ball.position.set(shot.at.x - (x - shot.trC[0]), LAB.ballR, shot.at.z - (z - shot.trC[1]));
      if (t >= m.contactT) { // 닿는 순간
        // 잼: 정확히 닿는 시각의 자세로 잠깐 맞춰서 발끝–공 표면 거리 (프레임 사이 오차 없이)
        const act = solo.acts[shot.name], keep = act.time; act.time = m.contactT; solo.mixer.update(0); solo.root.updateMatrixWorld(true);
        const [a, b] = toeWorld(solo, m.kick);
        lastHit = { name: shot.name, gap: segDist(shot.at, a, b) - LAB.ballR, t: m.contactT };
        act.time = keep; solo.mixer.update(0);
        const d = KICK[shot.name].dir; shot.v = new THREE.Vector3(d.x * LAB.shotSpeed, LAB.shotUp, d.z * LAB.shotSpeed);
        flashEl.style.opacity = 1; setTimeout(() => flashEl.style.opacity = 0, 600);
      }
    } else {
      shot.t += dt; shot.v.y -= 9.8 * dt; ball.position.addScaledVector(shot.v, dt);
      if (ball.position.y < LAB.ballR) { ball.position.y = LAB.ballR; shot.v.y *= -0.5; shot.v.multiplyScalar(0.8); }
      if (shot.t > 1.6) { shot = null; ball.visible = false; }
    }
    ballDot.position.x = ball.position.x; ballDot.position.z = ball.position.z; ballDot.visible = !!shot && !shot?.v;
  }
}

// ===== 23명 =====
function makeCrowd() {
  solo.root.visible = false; ball.visible = ballDot.visible = false; shot = null; crowd = [];
  for (let i = 0; i < 23; i++) {
    const team = i === 22 ? 'ref' : i < 11 ? TEAM_COLORS[0][1] : TEAM_COLORS[1][1];
    const p = makePlayer({ team, gk: i === 0 || i === 11, num: (i % 11) + 1, skin: SKIN[i % SKIN.length], hair: ['hair_buzzed', 'hair_parted', 'hair_long'][i % 3], beard: i % 4 === 0, height: 172 + (i * 7) % 22, weight: 68 + (i * 5) % 18 });
    p.c = { x: (Math.random() - 0.5) * 60, z: (Math.random() - 0.5) * 36 }; p.r = 4 + Math.random() * 8; p.a = Math.random() * 6.28;
    p.speed = [0, 1.4, 4.2, 7.43, 10.85][i % 5]; crowd.push(p);
  }
  camera.position.set(0, 32, 52); controls.target.set(0, 0, 0); gtex.offset.y = 0;
}
function stepCrowd(dt) {
  for (const p of crowd) {
    if (p.speed > 0) p.a += p.speed / p.r * dt;
    p.root.position.set(p.c.x + Math.cos(p.a) * p.r, 0, p.c.z + Math.sin(p.a) * p.r);
    p.root.rotation.y = p.speed > 0 ? -p.a : 0; // 원을 따라 앞으로 (+z 정면 기준)
    updatePlayer(p, dt);
  }
}
function dropCrowd() {
  if (!crowd) return; for (const p of crowd) { scene.remove(p.root); p.mixer.stopAllAction(); } crowd = null;
  solo.root.visible = true; setCam('side');
}

// ===== 조작 =====
const $ = id => document.getElementById(id);
const spdEl = $('spd'), slowEl = $('slow');
const setSpeed = v => { speed = +v; spdEl.value = v; $('spdV').textContent = speed.toFixed(2) + ' m/s'; solo.speed = speed; };
spdEl.oninput = () => setSpeed(spdEl.value); setSpeed(0);
slowEl.oninput = () => { slow = +slowEl.value; $('slowV').textContent = '×' + slow.toFixed(2); }; slowEl.oninput();
document.querySelectorAll('[data-spd]').forEach(b => b.onclick = () => setSpeed(b.dataset.spd));
document.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => kick(b.dataset.kick));
function swatches(el, list, key) {
  el.innerHTML = list.map(([n, h]) => `<i title="${n}" data-h="${h}" style="background:#${h.toString(16).padStart(6, '0')}"></i>`).join('');
  const mark = () => el.querySelectorAll('i').forEach(i => i.classList.toggle('on', +i.dataset.h === ui[key]));
  el.onclick = e => { const i = e.target.closest('i'); if (!i) return; ui[key] = +i.dataset.h; mark(); dress(solo, ui); }; mark();
}
swatches($('teams'), TEAM_COLORS, 'team'); swatches($('skins'), SKIN.map((h, i) => ['피부 ' + (i + 1), h]), 'skin');
$('gk').onchange = e => { ui.gk = e.target.checked; dress(solo, ui); };
$('num').oninput = e => { ui.num = clamp(+e.target.value || 1, 1, 99); dress(solo, ui); };
$('hair').onchange = e => { ui.hair = e.target.value; dress(solo, ui); };
$('beard').onchange = e => { ui.beard = e.target.checked; dress(solo, ui); };
$('sd').innerHTML += Object.keys(SD_FACES).map(n => `<option>${n}</option>`).join('');
$('sd').onchange = e => { ui.sd = e.target.value; dress(solo, ui); };
const htIn = () => { ui.height = +$('ht').value; ui.weight = +$('wt').value; $('htV').textContent = ui.height + 'cm'; $('wtV').textContent = ui.weight + 'kg'; dress(solo, ui); };
$('ht').oninput = $('wt').oninput = htIn; htIn();
function setCam(k) {
  const P = { side: [4.2, 1.5, 1.2], front: [0.4, 1.5, 4.5], back: [0.4, 1.8, -4.5], foot: [-2.2, 0.7, 1.9] }[k];
  camera.position.set(...P); controls.target.set(0, k === 'foot' ? 0.3 : 0.9, k === 'foot' ? 0.4 : 0);
}
document.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => { dropCrowd(); setCam(b.dataset.cam); });
$('clipSel').innerHTML += Object.keys(CM).map(n => `<option value="${n}">${n} — ${CM[n].from}</option>`).join('');
function viewClip(n) {
  if (solo.view) solo.acts[solo.view].stop();
  if (solo.kick) { solo.acts[solo.kick.name].stop(); solo.kick = null; }
  for (const l of LOCO) solo.acts[l].setEffectiveWeight(n ? 0 : 1);
  solo.view = n || null; solo.viewT = 0;
  if (n) { const a = solo.acts[n]; a.reset().play(); a.timeScale = 0; a.setEffectiveWeight(1); }
}
$('clipSel').onchange = e => viewClip(e.target.value);
$('crowd').onclick = () => { if (!crowd) makeCrowd(); };
$('solo').onclick = dropCrowd;
setCam('side'); resize();

// ===== 반복 =====
const clock = new THREE.Clock(); let fpsT = 0, fpsN = 0, fps = 0;
window.__lab = { viewClip, stepMs: (n = 120) => { const t = performance.now(); for (let i = 0; i < n; i++) crowd ? stepCrowd(1 / 60) : stepSolo(1 / 60); return (performance.now() - t) / n; }, META, tris, rest, baseScale, KICK, get lastHit() { return lastHit; }, kick, setSpeed, setCam, makeCrowd, dropCrowd, get fps() { return fps; }, renderer, ui, dress: o => dress(solo, Object.assign(ui, o)), step: (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) crowd ? stepCrowd(dt) : stepSolo(dt); } };
function frame() {
  const real = Math.min(clock.getDelta(), 0.05), dt = real * slow;
  if (!window.__lab.paused) crowd ? stepCrowd(dt) : stepSolo(dt);
  controls.update(); renderer.render(scene, camera);
  fpsT += real; fpsN++; if (fpsT >= 1) { fps = fpsN / fpsT; fpsT = fpsN = 0; }
  const info = renderer.info.render, w = locoWeights(speed);
  hud.innerHTML = [
    `<b>FPS</b> ${fps.toFixed(0)} · 그리기 ${info.calls}번 · 삼각형 ${(info.triangles / 1000).toFixed(0)}천`,
    `선수 1명 삼각형: 몸 ${tris.body} + 눈 ${tris.eyes} + 눈썹 ${tris.brows} + 머리 ${tris[ui.hair] || 0}`,
    crowd ? `23명 뛰는 중 (속도 0 · 1.4 · 4.2 · 7.43 · 10.85 m/s 섞음)` :
      `속도 ${speed.toFixed(2)} m/s · 섞기 ${LOCO.filter(n => w[n] > 0.01).map(n => n + ' ' + Math.round(w[n] * 100) + '%').join(' · ')}`,
    lastHit ? `<b>닿는 순간</b> ${lastHit.name} ${lastHit.t.toFixed(2)}초 · 발끝–공 표면 ${(lastHit.gap * 100).toFixed(1)}cm` : '차기 버튼을 누르면 닿는 순간을 잼',
  ].join('<br>');
  requestAnimationFrame(frame);
}
frame();
