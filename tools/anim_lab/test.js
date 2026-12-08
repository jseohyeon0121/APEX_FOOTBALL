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
const GLOVE = 0xf8fafc, REF = 0x111827;
// 축구화 색 (발등 · 뒤꿈치 · 밑창 · 스터드) — 임의로 정한 값
const BOOT_COLORS = { boot: 0x111111, heel: 0x374151, sole: 0xe5e7eb, stud: 0x94a3b8 };
// 옷감 느낌 (코드로 그린 주름 · 천결 높이 맵 → 화면에서 법선을 계산 = 노멀맵과 같은 효과 · UV 이음매 없음) — 임의로 정한 값
const FABRIC = {
  wrTile: 0.5, wrAmp: 0.012,          // 주름 무늬 한 칸 크기(m) · 주름 깊이(m)
  knitTile: 0.012, knitAmp: 0.00035,   // 천결(뜨개 무늬) 한 칸 · 깊이
  shade: 0.22,                          // 주름 골을 어둡게 하는 정도
  // 부위별 (cloth.js PART 순서: 상의 · 칼라 · 반바지 · 양말 · 양말 띠 · 축구화 · 뒤꿈치 · 밑창 · 스터드 · 소매 끝동)
  rough: [0.82, 0.88, 0.78, 0.9, 0.9, 0.42, 0.5, 0.75, 0.55, 0.88],
  knit:  [1, 0.6, 0.9, 1.3, 0.6, 0.12, 0.08, 0, 0, 0.6],
};
// 끝 마감 무늬 (골지 = 칼라 · 소매 끝동 · 양말 띠 / 박음질 = 상의 밑단 · 반바지 끝) — 임의로 정한 값
const FINISH = {
  ribPitch: 0.0045, ribAmp: 0.0005, ribShade: 0.14, // 골지: 줄 간격(m) · 깊이 · 골을 어둡게
  stitchHalf: 0.0006, stitchDash: 0.004, stitchOn: 0.62, // 박음질: 줄 반폭(m) · 한 땀 길이 · 실이 보이는 비율
  stitchDark: 0.42, stitchDepth: 0.0004,             // 박음질 줄을 어둡게 · 눌린 깊이
};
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
let APX = {}; PG.scene.traverse(o => { if (o.userData?.apex?.cloth) APX = o.userData.apex; }); const PART = APX.parts, CLOTH = APX.cloth, NP = Object.keys(PART).length;

// 모델 기본 정보: 기본 자세 키(정수리) · 머리 뼈 자리
const tpl = PG.scene; tpl.updateMatrixWorld(true);
let tplBody, tplKit; tpl.traverse(o => { if (o.isSkinnedMesh && o.name === 'body') tplBody = o; if (o.isSkinnedMesh && o.name === 'kit') tplKit = o; });
const rest = (() => {
  const p = tplBody.geometry.attributes.position; let top = 0;
  for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i)); // 이 모델은 묶은 자세 = 기본 자세
  const hp = new THREE.Vector3(); tpl.getObjectByName('Head').getWorldPosition(hp);
  return { top, headPos: hp.applyMatrix4(new THREE.Matrix4().copy(tplBody.matrixWorld).invert()) };
})();
const baseScale = LAB.height / rest.top;
// 칼라: 옷 메시 하나에 [라운드 전용 | 공통 | V넥 전용] 순서로 면이 있음 → 그리기 범위만 바꿈 (그리기 1번 그대로)
const KU = tplKit.userData.apex, kitGeo = { round: tplKit.geometry, v: new THREE.BufferGeometry() };
for (const k in kitGeo.round.attributes) kitGeo.v.setAttribute(k, kitGeo.round.attributes[k]);
kitGeo.v.setIndex(kitGeo.round.index); kitGeo.round.setDrawRange(0, KU.round + KU.both); kitGeo.v.setDrawRange(KU.round, KU.both + KU.v);
kitGeo.v.boundingSphere = kitGeo.round.boundingSphere; kitGeo.v.boundingBox = kitGeo.round.boundingBox;
const tris = {}; tpl.traverse(o => { if (o.isMesh) tris[o.name] = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
tris.kit = (KU.round + KU.both) / 3; tris.kitV = (KU.both + KU.v) / 3;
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

// ===== 맨몸 재질 (피부 · 손 — 키퍼는 장갑 색) =====
const skinCache = new Map();
function skinMaterial(skin, hands, hideHead) {
  const key = skin + '/' + hands + '/' + hideHead; if (skinCache.has(key)) return skinCache.get(key);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const U = { uSkin: { value: new THREE.Color(skin) }, uHand: { value: new THREE.Color(hands) }, uHide: { value: hideHead ? 1 : 0 }, uHeadPos: { value: rest.headPos } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    // SD 얼굴: 기본 얼굴(머리 뼈 정점 = 정점 색 G)을 머리 뼈 자리 한 점으로 모아 숨김 → 그 자리에 faces.js 얼굴
    sh.vertexShader = 'uniform vec3 uSkin;\nuniform vec3 uHand;\nuniform float uHide;\nuniform vec3 uHeadPos;\n' + sh.vertexShader
      .replace('#include <color_vertex>', 'vColor = color.r > 0.25 ? uHand : uSkin;')
      .replace('#include <begin_vertex>', 'vec3 transformed = (uHide > 0.5 && color.g > 0.5) ? uHeadPos : vec3(position);');
  };
  skinCache.set(key, m); return m;
}

// ===== 옷 재질 (부위 번호 → 색 · 주름/천결 · 등번호를 천 위에 칠함) — 옷 메시 1개 = 그리기 1번 =====
// 이어 붙여도 이음매 없는 높이 맵 → '노멀맵' 텍스처: R · G = 기울기(가로 · 세로), B = 높이(0~1). slope = 기울기 최대값(높이/한 칸)
function heightTex(N, fn) {
  const h = new Float32Array(N * N); let lo = 1e9, hi = -1e9;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = fn(x / N, y / N); h[y * N + x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < N * N; i++) h[i] = (h[i] - lo) / (hi - lo);
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)], gx = new Float32Array(N * N), gy = new Float32Array(N * N); let sl = 1e-6;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; gx[i] = (at(x + 1, y) - at(x - 1, y)) * N / 2; gy[i] = (at(x, y + 1) - at(x, y - 1)) * N / 2; sl = Math.max(sl, Math.abs(gx[i]), Math.abs(gy[i])); }
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) d.set([Math.round((gx[i] / sl * 0.5 + 0.5) * 255), Math.round((gy[i] / sl * 0.5 + 0.5) * 255), Math.round(h[i] * 255), 255], i * 4);
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.userData.slope = sl; return t;
}
const TAU = Math.PI * 2;
// 주름: 이어 붙는 값 노이즈를 가로로 길게 늘여 겹침(천이 처질 때 생기는 길쭉한 주름) + 일부는 골을 날카롭게
const wrTex = (() => { let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const noise = (gx, gy) => { const g = Array.from({ length: gx * gy }, rnd), f = t => t * t * (3 - 2 * t);
    return (u, v) => { const x = u * gx, y = v * gy, x0 = Math.floor(x), y0 = Math.floor(y), tx = f(x - x0), ty = f(y - y0), at = (a, b) => g[((b % gy) + gy) % gy * gx + ((a % gx) + gx) % gx];
      return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty; }; };
  const O = [[noise(3, 7), 1], [noise(5, 13), 0.55], [noise(9, 24), 0.25]], warp = noise(4, 4);
  return heightTex(256, (u, v) => { const w = (warp(u, v) - 0.5) * 0.12; let n = 0; for (const [fn, a] of O) n += a * fn(u + w, v + w * 0.5);
    n /= 1.8; return n * 0.6 + (1 - Math.abs(n * 2 - 1)) * 0.4; }); })();
// 천결: 뜨개 코(세로 줄 × 가로로 어긋난 코)
const knitTex = heightTex(64, (u, v) => { const c = Math.floor(u * 8), r = v * 12 + (c % 2) * 0.5;
  return Math.sin(Math.PI * ((u * 8) % 1)) * (0.55 + 0.45 * Math.sin(Math.PI * (r % 1))); });
const clothCache = new Map();
function clothMaterial(c) {
  const key = JSON.stringify(c); if (clothCache.has(key)) return clothCache.get(key);
  const cols = []; cols[PART.shirt] = c.shirt; cols[PART.collar] = c.collar; cols[PART.shorts] = c.shorts; cols[PART.socks] = c.socks; cols[PART.sockBand] = c.band; cols[PART.cuff] = c.cuff ?? c.collar;
  const stitch = Array(NP).fill(0); stitch[PART.shirt] = CLOTH.finish.hemStitch; stitch[PART.shorts] = CLOTH.finish.shortsStitch;
  cols[PART.boot] = BOOT_COLORS.boot; cols[PART.heel] = BOOT_COLORS.heel; cols[PART.sole] = BOOT_COLORS.sole; cols[PART.stud] = BOOT_COLORS.stud;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  const U = { uKit: { value: cols.map(h => new THREE.Color(h)) }, uRough: { value: FABRIC.rough }, uKnitK: { value: FABRIC.knit },
    uWrT: { value: wrTex }, uKnT: { value: knitTex }, uNum: { value: c.num ? numberTex(c.num, c.numColor) : null }, uHasNum: { value: c.num ? 1 : 0 },
    uFab: { value: new THREE.Vector4(1 / FABRIC.wrTile, 1 / FABRIC.knitTile, FABRIC.wrAmp, FABRIC.knitAmp) }, uShade: { value: FABRIC.shade },
    uSlope: { value: new THREE.Vector2(wrTex.userData.slope, knitTex.userData.slope) },
    uStitch: { value: stitch }, uFin: { value: new THREE.Vector4(FINISH.ribPitch, FINISH.ribAmp, FINISH.ribShade, CLOTH.finish.range) },
    uSt: { value: new THREE.Vector4(FINISH.stitchHalf, FINISH.stitchDash, FINISH.stitchOn, FINISH.stitchDark) }, uStD: { value: FINISH.stitchDepth } };
  m.userData.U = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    const vary = 'varying vec3 vRest;\nvarying vec3 vRestN;\nvarying float vPart;\nvarying float vWr;\nvarying vec2 vNumUv;\nvarying float vEdge;\n';
    sh.vertexShader = `uniform vec3 uKit[${NP}];\n` + vary + sh.vertexShader
      .replace('#include <color_vertex>', 'vColor = uKit[int(color.r * 10.0 + 0.5)]; vPart = color.r * 10.0; vWr = color.b; vEdge = color.g; vRest = position; vRestN = normal; vNumUv = uv;');
    sh.fragmentShader = `uniform float uRough[${NP}];\nuniform float uKnitK[${NP}];\nuniform float uStitch[${NP}];\nuniform vec4 uFin;\nuniform vec4 uSt;\nuniform float uStD;\n` + 'uniform sampler2D uWrT;\nuniform sampler2D uKnT;\nuniform sampler2D uNum;\nuniform float uHasNum;\nuniform vec4 uFab;\nuniform float uShade;\nuniform vec2 uSlope;\n' + vary + `
// 세 방향(앞뒤 · 옆 · 위아래)에서 투영해 섞음(UV 이음매 없음). 돌려줌: 화면 x · y로 한 칸 갈 때 높이 변화(텍스처 단위) · h = 높이
vec2 triD(sampler2D t, vec3 p, vec3 w, float slope, out float h) {
  vec4 a = texture2D(t, p.xy), b = texture2D(t, p.zy), c = texture2D(t, p.xz);
  h = a.b * w.z + b.b * w.x + c.b * w.y;
  vec2 ga = (a.rg * 2.0 - 1.0) * slope, gb = (b.rg * 2.0 - 1.0) * slope, gc = (c.rg * 2.0 - 1.0) * slope;
  vec3 px = dFdx(p), py = dFdy(p);
  return vec2(dot(ga, px.xy) * w.z + dot(gb, px.zy) * w.x + dot(gc, px.xz) * w.y, dot(ga, py.xy) * w.z + dot(gb, py.zy) * w.x + dot(gc, py.xz) * w.y);
}
vec3 clothBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
  vec3 vSigmaX = dFdx(surf_pos), vSigmaY = dFdy(surf_pos), R1 = cross(vSigmaY, surf_norm), R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection; vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  int cPart = int(vPart + 0.5);
  vec3 tw = pow(abs(normalize(vRestN)), vec3(4.0)); tw /= (tw.x + tw.y + tw.z);
  float hW, hK; vec2 dW = triD(uWrT, vRest * uFab.x, tw, uSlope.x, hW), dK = triD(uKnT, vRest * uFab.y, tw, uSlope.y, hK);
  vec2 clothD = dW * uFab.z * vWr + dK * uFab.w * uKnitK[cPart]; // 화면 한 칸당 높이 변화(m)
  diffuseColor.rgb *= 1.0 - uShade * vWr * clamp((0.5 - hW) * 2.0, 0.0, 1.0); // 주름 골을 어둡게
  // 끝 마감 (uv.x = 둘레 방향 길이): 골지 띠 부위 = 둘레 방향 줄무늬 · 박음질 = 끝(정점 색 G)에서 uStitch 떨어진 점선
  float eu = vNumUv.x; vec2 dU = vec2(dFdx(eu), dFdy(eu));
  if (cPart == ${PART.collar} || cPart == ${PART.cuff} || cPart == ${PART.sockBand}) {
    float ph = 6.2831853 * eu / uFin.x; clothD += uFin.y * cos(ph) * 6.2831853 / uFin.x * dU;
    diffuseColor.rgb *= 1.0 - uFin.z * (0.5 - 0.5 * sin(ph));
  } else if (uStitch[cPart] > 0.0 && vEdge > 0.001) {
    float ed = (1.0 - vEdge) * uFin.w, x = ed - uStitch[cPart], aa = fwidth(ed) + 1e-5;
    float line = 1.0 - smoothstep(uSt.x - aa, uSt.x + aa, abs(x));
    float dash = smoothstep(0.0, 0.08, fract(eu / uSt.y)) * (1.0 - smoothstep(uSt.z - 0.08, uSt.z, fract(eu / uSt.y)));
    diffuseColor.rgb *= 1.0 - uSt.w * line * (0.45 + 0.55 * dash);
    float gw = uSt.x * 2.0; clothD += uStD * 2.0 * x / (gw * gw) * exp(-x * x / (gw * gw)) * vec2(dFdx(ed), dFdy(ed)); // 눌린 골
  }
  if (uHasNum > 0.5 && cPart == 0 && vNumUv.x > 0.0 && vNumUv.x < 1.0 && vNumUv.y > 0.0 && vNumUv.y < 1.0) {
    vec4 nc = texture2D(uNum, vNumUv); diffuseColor.rgb = mix(diffuseColor.rgb, nc.rgb, nc.a); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = uRough[cPart];')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = clothBump(-vViewPosition, normal, clothD, faceDirection);');
  };
  clothCache.set(key, m); return m;
}
function kitFor(team, gk, skin) {
  if (team === 'ref') return { skin, hands: skin, shirt: REF, collar: REF, cuff: REF, shorts: REF, socks: REF, band: REF };
  const shirt = gk ? GK_KITS[0] : team, light = lum(shirt) > 0.6, shorts = light ? 0x1e293b : 0xf8fafc;
  return { skin, hands: gk ? GLOVE : skin, shirt, collar: shorts, cuff: shorts, shorts, socks: shirt, band: shorts }; // 칼라 · 소매 끝동 · 양말 띠 = 반바지 색
}
const numTex = new Map();
function numberTex(n, color) {
  const key = n + color; if (numTex.has(key)) return numTex.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = color; g.font = '800 88px Pretendard, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 72);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; numTex.set(key, t); return t;
}
const hairMats = new Map();
const hairMatOf = hex => { if (!hairMats.has(hex)) hairMats.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9 })); return hairMats.get(hex); };

// ===== 선수 1명 =====
function makePlayer(o) {
  const root = SkeletonUtils.clone(tpl), M = {};
  root.traverse(x => { if (x.isSkinnedMesh) { M[x.name] = x; x.castShadow = true; x.frustumCulled = false; } });
  const p = { root, M, mixer: new THREE.AnimationMixer(root), acts: {}, phase: Math.random(), idleT: Math.random() * 3, speed: 0, kick: null, opts: {} };
  for (const n in CLIP) { const a = p.mixer.clipAction(CLIP[n]); p.acts[n] = a; if (CM[n].loop) { a.timeScale = 0; a.play(); a.setEffectiveWeight(0); } else { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
  p.faceAnchor = new THREE.Object3D(); faceLocal.decompose(p.faceAnchor.position, p.faceAnchor.quaternion, p.faceAnchor.scale); root.getObjectByName('Head').add(p.faceAnchor);
  dress(p, o); scene.add(root); return p;
}
function dress(p, o) {
  p.opts = { ...p.opts, ...o }; const O = p.opts;
  const sd = O.sd ? SD_FACES[O.sd] : null, skin = sd?.skin ?? O.skin;
  const kit = { ...kitFor(O.team, O.gk, skin), ...(O.colors || {}) }; // colors = 상의 · 반바지 · 양말 색을 따로 고른 것
  p.M.body.material = skinMaterial(kit.skin, kit.hands, !!sd);
  p.M.kit.material = clothMaterial({ shirt: kit.shirt, collar: kit.collar, cuff: kit.cuff, shorts: kit.shorts, socks: kit.socks, band: kit.band,
    num: O.team === 'ref' ? 0 : O.num, numColor: lum(kit.shirt) > 0.6 ? '#111827' : '#ffffff' });
  p.M.kit.geometry = kitGeo[O.collar === 'v' ? 'v' : 'round'];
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
const ui = { team: TEAM_COLORS[0][1], gk: false, num: 10, skin: SKIN[1], hair: 'hair_buzzed', beard: false, sd: '', height: 181, weight: 75, collar: 'round', colors: null };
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
  el.onclick = e => { const i = e.target.closest('i'); if (!i) return; ui[key] = +i.dataset.h; if (key === 'team') ui.colors = null; mark(); dress(solo, ui); syncColors(); }; mark();
}
swatches($('teams'), TEAM_COLORS, 'team'); swatches($('skins'), SKIN.map((h, i) => ['피부 ' + (i + 1), h]), 'skin');
$('gk').onchange = e => { ui.gk = e.target.checked; ui.colors = null; dress(solo, ui); syncColors(); };
$('collar').onchange = e => { ui.collar = e.target.value; dress(solo, ui); };
// 상의 · 반바지 · 양말 색 따로 (칼라 · 양말 띠는 반바지 색을 따라감)
const hex = n => '#' + n.toString(16).padStart(6, '0');
function syncColors() { const k = { ...kitFor(ui.team, ui.gk, ui.skin), ...(ui.colors || {}) }; $('cShirt').value = hex(k.shirt); $('cShorts').value = hex(k.shorts); $('cSocks').value = hex(k.socks); }
const pickColors = () => { const sh = parseInt($('cShorts').value.slice(1), 16);
  ui.colors = { shirt: parseInt($('cShirt').value.slice(1), 16), shorts: sh, collar: sh, cuff: sh, band: sh, socks: parseInt($('cSocks').value.slice(1), 16) }; dress(solo, ui); };
$('cShirt').oninput = $('cShorts').oninput = $('cSocks').oninput = pickColors;
$('cAuto').onclick = () => { ui.colors = null; dress(solo, ui); syncColors(); };
syncColors();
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

// ===== 옷 뚫림 검사 =====
// 지금 자세에서 정점을 실제로 움직여(스키닝) 비교: ① 옷 속 맨몸(옷 끝 근처라 지우지 않은 곳)이 옷 밖으로 ② 반바지가 상의 밑단 밖으로 ③ 양말이 축구화 밖으로
// 비교 방법: 가장 가까운 옷 점에서 그 점의 바깥 방향(법선)으로 tol보다 더 나가 있으면 뚫림
const PIERCE = { tol: 0.002, cell: 0.03 };
const pInfo = (() => {
  const bg = tplBody.geometry, kg = tplKit.geometry, bc = bg.attributes.color, kc = kg.attributes.color, kp = kg.attributes.position;
  const vis = new Uint8Array(bg.attributes.position.count); for (const i of bg.index.array) vis[i] = 1;
  const dom = g => i => { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const x = g.attributes.skinWeight.getComponent(i, k); if (x > w) { w = x; b = g.attributes.skinIndex.getComponent(i, k); } } return tplBody.skeleton.bones[b].name; };
  const part = i => Math.round(kc.getX(i) * 10), edge = i => kc.getY(i) > 0.5, hemY = CLOTH.shirtCut - CLOTH.hem.len;
  const skin = [], shorts = [], socks = [];
  for (let i = 0; i < vis.length; i++) if (vis[i] && bc.getZ(i) > 0.5) skin.push(i); // 옷 속인데 지우지 않은 맨몸 정점
  for (let i = 0; i < kp.count; i++) { if (edge(i)) continue; const pt = part(i);
    if (pt === PART.shorts && kp.getY(i) > hemY + 0.015) shorts.push(i);          // 상의 밑단 속에 있어야 하는 반바지
    if (pt === PART.socks && kp.getY(i) < CLOTH.boot.collar - 0.015) socks.push(i); } // 축구화 속에 있어야 하는 양말
  return { skin, shorts, socks, part, edge, bDom: dom(bg), kDom: dom(kg) };
})();
function pierceCheck(p) {
  p.root.updateMatrixWorld(true);
  const body = p.M.body, kit = p.M.kit, v = new THREE.Vector3(); body.skeleton.update(); kit.skeleton.update();
  const kg = kit.geometry, idx = kg.index.array, r0 = kg.drawRange.start, r1 = r0 + kg.drawRange.count, kn = kg.attributes.position.count;
  const KP = new Array(kn), used = new Uint8Array(kn);
  for (let t = r0; t < r1; t++) used[idx[t]] = 1;
  for (let i = 0; i < kn; i++) if (used[i]) KP[i] = kit.getVertexPosition(i, new THREE.Vector3());
  // 옷 삼각형을 종류별로 격자에 (삼각형 중심 기준) — 가장 가까운 '면'까지 거리 · 면의 바깥 방향으로 부호
  const kc = kg.attributes.color, fold = i => kc.getY(i) > 0.999;
  const C = PIERCE.cell, key = (x, y, z) => x + ',' + y + ',' + z, tri = new THREE.Triangle(), cp = new THREE.Vector3(), fn = new THREE.Vector3();
  const grid = pred => { const m = new Map();
    for (let t = r0; t < r1; t += 3) { const a = idx[t], b = idx[t + 1], d = idx[t + 2]; if (!pred(a) || (fold(a) && fold(b) && fold(d))) continue; // 끝에서 말려 들어간 안쪽 겹은 기준 면에서 뺌(안쪽을 봄)
      const cx = (KP[a].x + KP[b].x + KP[d].x) / 3, cy = (KP[a].y + KP[b].y + KP[d].y) / 3, cz = (KP[a].z + KP[b].z + KP[d].z) / 3, k = key(Math.floor(cx / C), Math.floor(cy / C), Math.floor(cz / C));
      (m.get(k) || m.set(k, []).get(k)).push(t); }
    return q => { const X = Math.floor(q.x / C), Y = Math.floor(q.y / C), Z = Math.floor(q.z / C); let bd = 1e9, sd = 0, bt = -1;
      for (let x = X - 1; x <= X + 1; x++) for (let y = Y - 1; y <= Y + 1; y++) for (let z = Z - 1; z <= Z + 1; z++) for (const t of m.get(key(x, y, z)) || []) {
        tri.set(KP[idx[t]], KP[idx[t + 1]], KP[idx[t + 2]]); tri.closestPointToPoint(q, cp); const d = cp.distanceToSquared(q);
        if (d < bd) { bd = d; bt = t; tri.getNormal(fn); sd = q.clone().sub(cp).dot(fn); } }
      return bd < 1e8 ? { sd, t: bt, dist: Math.sqrt(bd) } : null; }; };
  const pt = i => pInfo.part(i);
  const G = { all: grid(i => pt(i) !== PART.sole && pt(i) !== PART.stud), shirt: grid(i => pt(i) === PART.shirt), boot: grid(i => pt(i) === PART.boot || pt(i) === PART.heel) }, hits = [];
  const test = (q, g, kind, bone) => { const r = g(q); if (r && r.sd > PIERCE.tol) hits.push({ kind, bone, d: r.sd, pos: q.clone(), onPart: pt(idx[r.t]), dist: r.dist, tri: r.t }); };
  for (const i of pInfo.skin) test(body.getVertexPosition(i, v), G.all, 'skin', pInfo.bDom(i));
  for (const i of pInfo.shorts) if (used[i]) test(KP[i], G.shirt, 'shorts', pInfo.kDom(i));
  for (const i of pInfo.socks) if (used[i]) test(KP[i], G.boot, 'socks', pInfo.kDom(i));
  return hits;
}
const PIERCE_NAME = { skin: '맨몸 → 옷 밖', shorts: '반바지 → 상의 밑단 밖', socks: '양말 → 축구화 밖' };
const PIERCE_COL = { skin: 0xef4444, shorts: 0xf97316, socks: 0xfacc15 };
let pierceDots = null, pierceInfo = '';
function showPierce() {
  hidePierce(); const hits = pierceCheck(solo);
  const g = new THREE.BufferGeometry(), P = [], C = [], col = new THREE.Color();
  for (const h of hits) { P.push(h.pos.x, h.pos.y, h.pos.z); col.setHex(PIERCE_COL[h.kind]); C.push(col.r, col.g, col.b); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  pierceDots = new THREE.Points(g, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true, depthTest: false }));
  pierceDots.renderOrder = 9; scene.add(pierceDots);
  const by = {}; for (const h of hits) { const k = PIERCE_NAME[h.kind]; by[k] = by[k] || { n: 0, max: 0 }; by[k].n++; by[k].max = Math.max(by[k].max, h.d); }
  pierceInfo = '<b>뚫림</b> ' + (hits.length ? Object.entries(by).map(([k, r]) => `${k} ${r.n}점(최대 ${(r.max * 100).toFixed(1)}cm)`).join(' · ') : '없음');
  return hits;
}
function hidePierce() { if (pierceDots) { scene.remove(pierceDots); pierceDots.geometry.dispose(); pierceDots = null; } pierceInfo = ''; }
$('pierce').onclick = () => { if (!crowd) showPierce(); };
$('pierceOff').onclick = hidePierce;
/** 모든 동작 × n 자세 검사 (확인용, 콘솔에서 __lab.pierceSweep()) */
function pierceSweep(n = 12) {
  const res = {}; let poses = 0, bad = 0;
  for (const clip of Object.keys(CM)) { const d = CM[clip].dur;
    for (let k = 0; k < n; k++) { viewClip(clip); solo.viewT = d * k / n; updatePlayer(solo, 0); poses++;
      const hits = pierceCheck(solo); if (hits.length) bad++;
      for (const h of hits) { const key = PIERCE_NAME[h.kind] + ' · ' + h.bone, r = res[key] || (res[key] = { n: 0, max: 0, at: '' }); r.n++; if (h.d > r.max) { r.max = +h.d.toFixed(4); r.at = clip + ' ' + (d * k / n).toFixed(2) + '초'; } } } }
  viewClip(''); return { poses, bad, res };
}

// ===== 반복 =====
const clock = new THREE.Clock(); let fpsT = 0, fpsN = 0, fps = 0;
window.__lab = { viewClip, stepMs: (n = 120) => { const t = performance.now(); for (let i = 0; i < n; i++) crowd ? stepCrowd(1 / 60) : stepSolo(1 / 60); return (performance.now() - t) / n; }, META, tris, rest, baseScale, KICK, get lastHit() { return lastHit; }, kick, setSpeed, setCam, makeCrowd, dropCrowd, get fps() { return fps; }, renderer, ui, cam: camera, controls, dress: o => dress(solo, Object.assign(ui, o)), pierceCheck: () => pierceCheck(solo), fabric: k => { for (const m of clothCache.values()) { m.userData.U.uFab.value.z = FABRIC.wrAmp * k; m.userData.U.uFab.value.w = FABRIC.knitAmp * k; m.userData.U.uShade.value = FABRIC.shade * k; } }, pierceSweep, showPierce, hidePierce, solo: () => solo, step: (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) crowd ? stepCrowd(dt) : stepSolo(dt); } };
function frame() {
  const real = Math.min(clock.getDelta(), 0.05), dt = real * slow;
  if (!window.__lab.paused) crowd ? stepCrowd(dt) : stepSolo(dt);
  controls.update(); renderer.render(scene, camera);
  fpsT += real; fpsN++; if (fpsT >= 1) { fps = fpsN / fpsT; fpsT = fpsN = 0; }
  const info = renderer.info.render, w = locoWeights(speed);
  hud.innerHTML = [
    `<b>FPS</b> ${fps.toFixed(0)} · 그리기 ${info.calls}번 · 삼각형 ${(info.triangles / 1000).toFixed(0)}천`,
    `선수 1명 삼각형: 맨몸 ${tris.body} + 옷 ${ui.collar === 'v' ? tris.kitV : tris.kit} + 눈 ${tris.eyes} + 눈썹 ${tris.brows} + 머리 ${tris[ui.hair] || 0}`,
    pierceInfo,
    crowd ? `23명 뛰는 중 (속도 0 · 1.4 · 4.2 · 7.43 · 10.85 m/s 섞음)` :
      `속도 ${speed.toFixed(2)} m/s · 섞기 ${LOCO.filter(n => w[n] > 0.01).map(n => n + ' ' + Math.round(w[n] * 100) + '%').join(' · ')}`,
    lastHit ? `<b>닿는 순간</b> ${lastHit.name} ${lastHit.t.toFixed(2)}초 · 발끝–공 표면 ${(lastHit.gap * 100).toFixed(1)}cm` : '차기 버튼을 누르면 닿는 순간을 잼',
  ].filter(Boolean).join('<br>');
  requestAnimationFrame(frame);
}
frame();
