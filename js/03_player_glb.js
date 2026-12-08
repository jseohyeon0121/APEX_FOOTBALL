// APEX FOOTBALL — 03_player_glb.js
// 새 선수 3D 모델 (② 무료 CC0 모델 파일 — assets/models/apex_player.glb · apex_anims.glb, 만드는 곳 tools/anim_lab)
// 모델 단계 M2: 기본 이동(서기 · 걷기 · 조깅 · 질주)만 동작 파일로 움직임. 차기 · 태클 · 다이빙 · 쓰러짐 · 환호 · 공 들기 · 악수 같은
// 나머지 자세는 예전 코드 모델의 동작(animatePlayer)을 새 뼈대로 옮겨서 보여 줌 (M3~M5에서 동작 파일로 바꿀 예정).
// 겉모습만 — 판정 · 이동 · 능력치와는 무관. MODEL_MODE = 'code'로 바꾸면 예전 코드 모델로 돌아감.
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀)
'use strict';

// ===================== 새 선수 모델 설정값 =====================
const MODEL_MODE = 'glb'; // 'glb' = 새 3D 모델(기본 · 사용자 결정) · 'code' = 예전 코드로 만든 모델
const MODEL3D = {
  height: 1.81,                 // 키 181cm(BODY.heightRef)일 때 모델 키(m) — 예전 모델과 같은 기준, 키 · 몸무게 배율(BODY)은 예전 그대로
  // 체형을 조금 가늘게 (사용자 결정 '조금 가늘게') — 그 뼈 둘레를 뼈 축 쪽으로 줄이는 배율 (맨몸 · 옷 모두, 판정과 무관) — 임의로 정한 값
  slim: { upperarm: 0.86, lowerarm: 0.9, thigh: 0.9, calf: 0.93, torso: 0.93, clavicle: 0.93 },
  rateMin: 0.6, rateMax: 1.6,   // 걷기 · 조깅 · 질주 동작 재생 빠르기 한도 (달리는 속도 ÷ 동작 자체 속도) — 시험 페이지와 같음
  idleSpeed: 0.25,              // 이보다 느리면(m/s) 서 있는 동작
  procIn: 22, procOut: 12,      // 옮겨 온 예전 동작(차기 · 태클 등)으로 넘어가는 / 돌아오는 빠르기 (1초에) — 임의로 정한 값
  palm: 0.6,                    // 손 뼈 → 가운데 손가락 뿌리 사이 어디를 '손바닥'으로 볼지 (공 드는 장면) — 임의로 정한 값
  hairStyles: ['hair_buzzed', 'hair_parted', 'hair_buzzed', 'hair_long'], // 일반 선수 머리 모양 (등번호로 고름) — 임의로 정한 값
  boot: { boot: 0x111111, heel: 0x374151, sole: 0xe5e7eb, stud: 0x94a3b8 }, // 축구화 검정 (사용자 결정) · 뒤꿈치 · 밑창 · 스터드 — 시험 페이지와 같음
  // 옷감 · 끝 마감 무늬 (시험 페이지 tools/anim_lab/test.js FABRIC · FINISH와 같은 값)
  fabric: { wrTile: 0.5, wrAmp: 0.012, knitTile: 0.012, knitAmp: 0.00035, shade: 0.22,
    rough: [0.82, 0.88, 0.78, 0.9, 0.9, 0.42, 0.5, 0.75, 0.55, 0.88], knit: [1, 0.6, 0.9, 1.3, 0.6, 0.12, 0.08, 0, 0, 0.6] },
  finish: { ribPitch: 0.0045, ribAmp: 0.0005, ribShade: 0.14, stitchHalf: 0.0006, stitchDash: 0.004, stitchOn: 0.62, stitchDark: 0.42, stitchDepth: 0.0004 },
};
let animDt = 1 / 60; // 이번 화면에서 흐른 게임 시간(초) — loop가 매 화면 정함 (동작 재생용)

// ===================== 옷감 · 피부 재질 (시험 페이지와 같은 셰이더) =====================
// 이어 붙여도 이음매 없는 높이 맵 → R · G = 기울기, B = 높이. slope = 기울기 최대값
function glbHeightTex(N, fn) {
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
function glbFabricTex() {
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const noise = (gx, gy) => { const g = Array.from({ length: gx * gy }, rnd), f = t => t * t * (3 - 2 * t);
    return (u, v) => { const x = u * gx, y = v * gy, x0 = Math.floor(x), y0 = Math.floor(y), tx = f(x - x0), ty = f(y - y0), at = (a, b) => g[((b % gy) + gy) % gy * gx + ((a % gx) + gx) % gx];
      return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty; }; };
  const O = [[noise(3, 7), 1], [noise(5, 13), 0.55], [noise(9, 24), 0.25]], warp = noise(4, 4);
  const wr = glbHeightTex(256, (u, v) => { const w = (warp(u, v) - 0.5) * 0.12; let n = 0; for (const [fn, a] of O) n += a * fn(u + w, v + w * 0.5);
    n /= 1.8; return n * 0.6 + (1 - Math.abs(n * 2 - 1)) * 0.4; });
  const knit = glbHeightTex(64, (u, v) => { const c = Math.floor(u * 8), r = v * 12 + (c % 2) * 0.5;
    return Math.sin(Math.PI * ((u * 8) % 1)) * (0.55 + 0.45 * Math.sin(Math.PI * (r % 1))); });
  return { wr, knit };
}
const glbNumTex = new Map();
/** 등번호 (옷 셰이더가 상의 등 UV에 칠함) */
function glbNumberTex(n, color) {
  const key = n + color; if (glbNumTex.has(key)) return glbNumTex.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = color; g.font = '800 88px Pretendard, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 72);
  const t = srgb(new THREE.CanvasTexture(c)); t.anisotropy = 4; glbNumTex.set(key, t); return t;
}
const glbClothCache = new Map();
/** 옷 재질: 부위 번호(정점 색 R) → 색 · 주름/천결 · 골지/박음질 · 등번호 — 옷 메시 1개 = 그리기 1번 */
function glbClothMaterial(c) {
  const key = JSON.stringify(c); if (glbClothCache.has(key)) return glbClothCache.get(key);
  const G = GLB, PART = G.PART, NP = G.NP, F = MODEL3D.fabric, FN = MODEL3D.finish, B = MODEL3D.boot;
  const cols = []; cols[PART.shirt] = c.shirt; cols[PART.collar] = c.collar; cols[PART.shorts] = c.shorts; cols[PART.socks] = c.socks; cols[PART.sockBand] = c.band; cols[PART.cuff] = c.cuff;
  cols[PART.boot] = B.boot; cols[PART.heel] = B.heel; cols[PART.sole] = B.sole; cols[PART.stud] = B.stud;
  const stitch = Array(NP).fill(0); stitch[PART.shirt] = G.CLOTH.finish.hemStitch; stitch[PART.shorts] = G.CLOTH.finish.shortsStitch;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  const U = { uKit: { value: cols.map(h => new THREE.Color(h)) }, uRough: { value: F.rough }, uKnitK: { value: F.knit },
    uWrT: { value: G.tex.wr }, uKnT: { value: G.tex.knit }, uNum: { value: c.num ? glbNumberTex(c.num, c.numColor) : null }, uHasNum: { value: c.num ? 1 : 0 },
    uFab: { value: new THREE.Vector4(1 / F.wrTile, 1 / F.knitTile, F.wrAmp, F.knitAmp) }, uShade: { value: F.shade },
    uSlope: { value: new THREE.Vector2(G.tex.wr.userData.slope, G.tex.knit.userData.slope) },
    uStitch: { value: stitch }, uFin: { value: new THREE.Vector4(FN.ribPitch, FN.ribAmp, FN.ribShade, G.CLOTH.finish.range) },
    uSt: { value: new THREE.Vector4(FN.stitchHalf, FN.stitchDash, FN.stitchOn, FN.stitchDark) }, uStD: { value: FN.stitchDepth } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    const vary = 'varying vec3 vRest;\nvarying vec3 vRestN;\nvarying float vPart;\nvarying float vWr;\nvarying vec2 vNumUv;\nvarying float vEdge;\n';
    sh.vertexShader = `uniform vec3 uKit[${NP}];\n` + vary + sh.vertexShader
      .replace('#include <color_vertex>', 'vColor = uKit[int(color.r * 10.0 + 0.5)]; vPart = color.r * 10.0; vWr = color.b; vEdge = color.g; vRest = position; vRestN = normal; vNumUv = uv;');
    sh.fragmentShader = `uniform float uRough[${NP}];\nuniform float uKnitK[${NP}];\nuniform float uStitch[${NP}];\nuniform vec4 uFin;\nuniform vec4 uSt;\nuniform float uStD;\n` + 'uniform sampler2D uWrT;\nuniform sampler2D uKnT;\nuniform sampler2D uNum;\nuniform float uHasNum;\nuniform vec4 uFab;\nuniform float uShade;\nuniform vec2 uSlope;\n' + vary + `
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
  vec2 clothD = dW * uFab.z * vWr + dK * uFab.w * uKnitK[cPart];
  diffuseColor.rgb *= 1.0 - uShade * vWr * clamp((0.5 - hW) * 2.0, 0.0, 1.0);
  float eu = vNumUv.x; vec2 dU = vec2(dFdx(eu), dFdy(eu));
  if (cPart == ${PART.collar} || cPart == ${PART.cuff} || cPart == ${PART.sockBand}) {
    float ph = 6.2831853 * eu / uFin.x; clothD += uFin.y * cos(ph) * 6.2831853 / uFin.x * dU;
    diffuseColor.rgb *= 1.0 - uFin.z * (0.5 - 0.5 * sin(ph));
  } else if (uStitch[cPart] > 0.0 && vEdge > 0.001) {
    float ed = (1.0 - vEdge) * uFin.w, x = ed - uStitch[cPart], aa = fwidth(ed) + 1e-5;
    float line = 1.0 - smoothstep(uSt.x - aa, uSt.x + aa, abs(x));
    float dash = smoothstep(0.0, 0.08, fract(eu / uSt.y)) * (1.0 - smoothstep(uSt.z - 0.08, uSt.z, fract(eu / uSt.y)));
    diffuseColor.rgb *= 1.0 - uSt.w * line * (0.45 + 0.55 * dash);
    float gw = uSt.x * 2.0; clothD += uStD * 2.0 * x / (gw * gw) * exp(-x * x / (gw * gw)) * vec2(dFdx(ed), dFdy(ed));
  }
  if (uHasNum > 0.5 && cPart == 0 && vNumUv.x > 0.0 && vNumUv.x < 1.0 && vNumUv.y > 0.0 && vNumUv.y < 1.0) {
    vec4 nc = texture2D(uNum, vNumUv); diffuseColor.rgb = mix(diffuseColor.rgb, nc.rgb, nc.a); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = uRough[cPart];')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = clothBump(-vViewPosition, normal, clothD, faceDirection);');
  };
  glbClothCache.set(key, m); return m;
}
const glbSkinCache = new Map();
/** 맨몸 재질 (피부 · 손 — 키퍼는 장갑 색). hideHead = SD 선수: 기본 머리를 숨기고 faces.js 얼굴을 씀 */
function glbSkinMaterial(skin, hands, hideHead) {
  const key = skin + '/' + hands + '/' + hideHead; if (glbSkinCache.has(key)) return glbSkinCache.get(key);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const U = { uSkin: { value: new THREE.Color(skin) }, uHand: { value: new THREE.Color(hands) }, uHide: { value: hideHead ? 1 : 0 }, uHeadPos: { value: GLB.headPos } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'uniform vec3 uSkin;\nuniform vec3 uHand;\nuniform float uHide;\nuniform vec3 uHeadPos;\n' + sh.vertexShader
      .replace('#include <color_vertex>', 'vColor = color.r > 0.25 ? uHand : uSkin;')
      .replace('#include <begin_vertex>', 'vec3 transformed = (uHide > 0.5 && color.g > 0.5) ? uHeadPos : vec3(position);');
  };
  glbSkinCache.set(key, m); return m;
}
const glbHairCache = new Map();
const glbHairMat = hex => { if (!glbHairCache.has(hex)) glbHairCache.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9 })); return glbHairCache.get(hex); };

// ===================== 모델 준비 (불러온 파일 → 공통 틀) =====================
const GLB_PROC = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
  'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']; // 예전 동작을 옮겨 받는 뼈 (부모 → 자식 순서)
// 새 뼈 → 예전 모델 뼈 (BONE_DEF) : 예전 뼈가 돈 만큼 같이 돎
const GLB_MAP = { pelvis: 'hips', spine_01: 'spine', spine_02: 'spine', spine_03: 'chest', neck_01: 'neck', Head: 'head',
  clavicle_l: 'chest', upperarm_l: 'armL', lowerarm_l: 'foreL', hand_l: 'foreL', clavicle_r: 'chest', upperarm_r: 'armR', lowerarm_r: 'foreR', hand_r: 'foreR',
  thigh_l: 'legL', calf_l: 'shinL', foot_l: 'shinL', ball_l: 'shinL', thigh_r: 'legR', calf_r: 'shinR', foot_r: 'shinR', ball_r: 'shinR' };
const OLD_PARENT = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', foreL: 'armL', armR: 'chest', foreR: 'armR', legL: 'hips', shinL: 'legL', legR: 'hips', shinR: 'legR' };

/** 체형 가늘게: 뼈마다 정한 배율로 정점을 그 뼈 축(가장 가까운 점) 쪽으로 당김 (스킨 비중만큼) */
function glbSlim(mesh, segs) {
  const geo = mesh.geometry, P = geo.attributes.position, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight;
  const bySkin = mesh.skeleton.bones.map(b => segs[b.name] || null);
  const v = new THREE.Vector3(), ab = new THREE.Vector3(), c = new THREE.Vector3(), acc = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); acc.set(0, 0, 0);
    for (let j = 0; j < 4; j++) {
      const w = SW.getComponent(i, j), s = w > 0 ? bySkin[SI.getComponent(i, j)] : null; if (!s) continue;
      ab.subVectors(s.b, s.a); const t = clamp(c.subVectors(v, s.a).dot(ab) / ab.lengthSq(), 0, 1);
      c.copy(s.a).addScaledVector(ab, t); acc.addScaledVector(c.subVectors(v, c), (s.k - 1) * w);
    }
    P.setXYZ(i, v.x + acc.x, v.y + acc.y, v.z + acc.z);
  }
  P.needsUpdate = true; geo.computeBoundingSphere(); geo.computeBoundingBox();
}
function initGlb({ player, anims }) {
  const tpl = player.scene; tpl.updateMatrixWorld(true);
  const M = {}; tpl.traverse(o => { if (o.isSkinnedMesh) M[o.name] = o; });
  let META = null; anims.scene.traverse(o => { if (o.userData?.apex?.clips) META = o.userData.apex; });
  let APX = null; tpl.traverse(o => { if (o.userData?.apex?.cloth) APX = o.userData.apex; });
  if (!M.body || !M.kit || !META || !APX) throw new Error('모델 파일 형식이 달라요');
  const wp = n => { const v = new THREE.Vector3(); tpl.getObjectByName(n).getWorldPosition(v); return v; };
  const wq = n => { const q = new THREE.Quaternion(); tpl.getObjectByName(n).getWorldQuaternion(q); return q; };
  // 체형 가늘게 (맨몸 · 옷 같은 배율 → 옷이 몸에 맞는 정도는 그대로)
  const S = MODEL3D.slim, segs = {};
  for (const sd of ['l', 'r']) {
    segs['upperarm_' + sd] = { a: wp('upperarm_' + sd), b: wp('lowerarm_' + sd), k: S.upperarm };
    segs['lowerarm_' + sd] = { a: wp('lowerarm_' + sd), b: wp('hand_' + sd), k: S.lowerarm };
    segs['thigh_' + sd] = { a: wp('thigh_' + sd), b: wp('calf_' + sd), k: S.thigh };
    segs['calf_' + sd] = { a: wp('calf_' + sd), b: wp('foot_' + sd), k: S.calf };
    segs['clavicle_' + sd] = { a: wp('spine_01'), b: wp('neck_01'), k: S.clavicle };
  }
  for (const n of ['spine_01', 'spine_02', 'spine_03']) segs[n] = { a: wp('spine_01'), b: wp('neck_01'), k: S.torso };
  glbSlim(M.body, segs); glbSlim(M.kit, segs);
  // 키 · 기본 머리 자리 (SD 선수: 기본 얼굴 정점을 이 점으로 모아 숨김)
  const bp = M.body.geometry.attributes.position; let top = 0;
  for (let i = 0; i < bp.count; i++) top = Math.max(top, bp.getY(i));
  const headPos = wp('Head').applyMatrix4(new THREE.Matrix4().copy(M.body.matrixWorld).invert());
  // 칼라: 라운드(기본 · 사용자 결정)만 그림 — 옷 메시 = [라운드 전용 | 공통 | V넥 전용]
  M.kit.geometry.setDrawRange(0, M.kit.userData.apex.round + M.kit.userData.apex.both);
  // SD 얼굴 자리: 머리 뼈 기준 똑바로 선 좌표 (faces.js 좌표계)
  const upright = n => { const bone = tpl.getObjectByName(n), p = wp(n); return new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)); };
  // 예전 동작을 옮길 때 기준 자세 = 예전 모델의 기본 자세(팔을 아래로 곧게 내림): 지금 기본 자세(T자)에서 팔만 아래로 돌림
  const Wref = {}, WrestRoot = wq('root'), PARENT = {};
  for (const n of GLB_PROC) { Wref[n] = wq(n); PARENT[n] = tpl.getObjectByName(n).parent.name; }
  for (const sd of ['l', 'r']) {
    const dir = wp('lowerarm_' + sd).sub(wp('upperarm_' + sd)).normalize(), sw = new THREE.Quaternion().setFromUnitVectors(dir, new THREE.Vector3(0, -1, 0));
    for (const n of ['upperarm_', 'lowerarm_', 'hand_']) Wref[n + sd].premultiply(sw);
  }
  // 손바닥 자리 (공 드는 장면): 손 뼈 → 가운데 손가락 뿌리 쪽
  const palm = {}; for (const sd of ['l', 'r']) palm[sd] = tpl.getObjectByName('hand_' + sd).worldToLocal(wp('middle_01_' + sd)).multiplyScalar(MODEL3D.palm);
  const CLIP = Object.fromEntries(anims.animations.map(c => [c.name, c]));
  return {
    tpl, M, CM: META.clips, CLIP, PART: APX.parts, CLOTH: APX.cloth, NP: Object.keys(APX.parts).length,
    scale: MODEL3D.height / top, headPos, faceLocal: upright('Head'), chestLocal: upright('spine_03'),
    Wref, WrestRoot, PARENT, palm, tex: glbFabricTex(),
    NAT: { walk: META.clips.walk.naturalSpeed, jog: META.clips.jog.naturalSpeed, sprint: META.clips.sprint.naturalSpeed },
  };
}

// ===================== 선수 1명 만들기 =====================
// SD 선수 머리카락 · 귀 (예전 코드 모델의 머리 덮개 · 귀와 같은 모양 · faces.js 좌표) — 새 모델의 머리카락은 faces.js 두개골에 안 맞아서
let glbSdCapGeo = null, glbSdEarGeo = null;
function glbSdCap() {
  if (!glbSdCapGeo) {
    glbSdCapGeo = new THREE.SphereGeometry(0.109, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.5); glbSdCapGeo.scale(0.96, 1.1, 1.05); glbSdCapGeo.rotateX(-0.42); glbSdCapGeo.translate(0, 0.145, -0.012);
    glbSdEarGeo = new THREE.SphereGeometry(0.022, 6, 5); glbSdEarGeo.scale(0.5, 1, 0.8);
  }
  return { cap: glbSdCapGeo, ear: glbSdEarGeo };
}
/**
 * 사람 모델 하나 (새 모델): { group(위치 · 방향) > rig(넘어짐 · 다이빙 회전, 키 · 체형 크기) > 모델 } + 예전 동작 계산용 가상 뼈대
 * o = { kit: {shirt, collar, cuff, shorts, socks, band}, skin, hands, hair, hairStyle, num, numColor, look(SD), body{height, weight} }
 */
function buildGlbHuman(o) {
  const G = GLB, group = new THREE.Group(), rig = new THREE.Group();
  const body = o.body, h = body?.height ?? BODY.heightRef, w = body?.weight ?? 76;
  const sh = clamp(h / BODY.heightRef, BODY.heightMin, BODY.heightMax);
  const girth = clamp(1 + (w / ((h / 100) ** 2) - BODY.bmiRef) * BODY.girthPerBmi, BODY.girthMin, BODY.girthMax);
  rig.scale.set(sh * girth, sh, sh * girth);
  group.add(rig);
  const root = SkeletonUtils.clone(G.tpl); root.scale.setScalar(G.scale); rig.add(root);
  const M = {}; root.traverse(x => { if (x.isSkinnedMesh) { M[x.name] = x; x.castShadow = true; x.frustumCulled = false; } });
  const look = o.look || null;
  M.body.material = glbSkinMaterial(o.skin, o.hands, !!look);
  M.kit.material = glbClothMaterial({ ...o.kit, num: o.num || 0, numColor: o.numColor || '#ffffff' });
  const hm = glbHairMat(o.hair);
  for (const n of ['hair_buzzed', 'hair_parted', 'hair_long']) if (M[n]) { M[n].visible = !look && o.hairStyle === n; M[n].material = hm; M[n].castShadow = false; }
  if (M.beard) M.beard.visible = false;
  if (M.brows) { M.brows.material = hm; M.brows.visible = !look; M.brows.castShadow = false; }
  if (M.eyes) { M.eyes.visible = !look; M.eyes.castShadow = false; }
  const bone = n => root.getObjectByName(n);
  const B = Object.fromEntries([...GLB_PROC, 'root'].map(n => [n, bone(n)]));
  // 얼굴 · 가슴 자리 (똑바로 선 좌표) · 손바닥
  const anchor = (n, m) => { const a = new THREE.Object3D(); m.decompose(a.position, a.quaternion, a.scale); bone(n).add(a); return a; };
  const headA = anchor('Head', G.faceLocal), chestA = anchor('spine_03', G.chestLocal);
  const handL = new THREE.Object3D(), handR = new THREE.Object3D(); handL.position.copy(G.palm.l); handR.position.copy(G.palm.r); B.hand_l.add(handL); B.hand_r.add(handR);
  // 동작: 기본 이동 4개 (차기 동작 파일은 M3에서)
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const n of ['idle', 'walk', 'jog', 'sprint']) { const a = mixer.clipAction(G.CLIP[n]); a.timeScale = 0; a.play(); a.setEffectiveWeight(0); acts[n] = a; }
  // 예전 동작 계산용 가상 뼈대 (animatePlayer가 이 뼈들을 돌림 → 새 뼈대로 옮김)
  const V = {}; for (const [name] of BONE_DEF) V[name] = new THREE.Object3D();
  V.armL.rotation.z = 0.12; V.armR.rotation.z = -0.12;
  const seed = ((o.num || 0) * 0.618034 + (o.look ? 0.31 : 0)) % 1; // 걸음 · 숨쉬기 시작 위치를 선수마다 다르게 (게임 난수는 안 씀 — 경기 결과에 영향 없게)
  const glb = { root, M, B, mixer, acts, phase: seed, idleT: seed * 3, procW: 0, headA, chestA, look,
    hipRest: B.pelvis.position.clone(), lq: {}, wq: {}, oq: {} };
  for (const n of GLB_PROC) { glb.lq[n] = new THREE.Quaternion(); glb.wq[n] = new THREE.Quaternion(); }
  for (const n in OLD_PARENT) glb.oq[n] = new THREE.Quaternion();
  return { group, rig, glb, bones: V, legL: V.legL, legR: V.legR, armL: V.armL, armR: V.armR, handL, handR };
}
function createPlayerMeshGlb(shirtHex, num, posLabel, isGk, body) {
  const kit = kitFor(shirtHex), look = body?.look || null;
  const shorts = luminance(shirtHex) > 0.6 ? 0x1e293b : 0xf8fafc; // 칼라 · 소매 끝동 · 양말 띠 = 반바지 색 (kitFor와 같은 규칙)
  const skin = look ? (look.skin ?? LOOK3D.skin) : SKIN[(num * 7) % SKIN.length];
  const hair = look ? look.hair : HAIR[(num * 3) % HAIR.length];
  const H = buildGlbHuman({ kit: { shirt: shirtHex, collar: shorts, cuff: shorts, shorts, socks: shirtHex, band: shorts }, skin, hands: isGk ? 0xf8fafc : skin,
    hair, hairStyle: MODEL3D.hairStyles[num % MODEL3D.hairStyles.length], num, numColor: kit.numberColor, look, body });
  if (look) { // SD 선수: faces.js 얼굴 · 머리 모양 · 안경 + 예전 모델과 같은 머리 덮개 · 귀
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 }), hairMat = solidMat(look.hair, look.style === 'buzz' ? 1 : 0.9);
    applyLook({ bones: { head: H.glb.headA } }, look, hairMat, skinMat);
    const S = glbSdCap(), cap = new THREE.Mesh(S.cap, hairMat); H.glb.headA.add(cap);
    for (const sd of [-1, 1]) { const e = new THREE.Mesh(S.ear, skinMat); e.position.set(sd * 0.094, 0.12, -0.005); H.glb.headA.add(e); }
    H.group.userData.lookSkin = skinMat;
  }
  return H;
}
function disposeGlbHuman(u) {
  u.glb?.mixer.stopAllAction(); u.glb?.mixer.uncacheRoot(u.glb.root);
  u.glb?.root.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); });
}

// ===================== 매 화면: 동작 =====================
const _gq = new THREE.Quaternion(), _gq2 = new THREE.Quaternion();
/** 이 선수가 지금 예전 동작(차기 · 태클 · 다이빙 등)을 해야 하나 */
function glbProcPose(p) {
  return p.kickAnim > 0 || !!p.tackle || p.dive > 0 || p.lying > 0 || p.cheer > 0 || p.crouch > 0 || p.stun > 0 || p.shake > 0 || !!p.whistle
    || !!carryOf(p) || (p.role === 'GK' && (p.gkPose === 'spread' || p.gkPose === 'up'));
}
/** animatePlayer 끝에서 부름: 기본 이동 동작 섞기 → 예전 동작 옮겨 섞기 */
function driveGlb(p, u) {
  const G = GLB, g = u.glb, dt = Math.max(0, p.animDt ?? animDt), NAT = G.NAT, CM = G.CM;
  const s = Math.hypot(p.vx || 0, p.vz || 0) * 60; // m/s (게임 시간 기준)
  // 속도 → 서기 · 걷기 · 조깅 비중, E 질주(p.sprK, 예전과 같은 부드러운 값)는 질주 동작으로
  const w = { idle: 0, walk: 0, jog: 0, sprint: 0 }, sk = p.sprK || 0;
  if (s < MODEL3D.idleSpeed) w.idle = 1;
  else if (s < NAT.walk) { const k = (s - MODEL3D.idleSpeed) / (NAT.walk - MODEL3D.idleSpeed); w.idle = 1 - k; w.walk = k; }
  else if (s < NAT.jog) { const k = (s - NAT.walk) / (NAT.jog - NAT.walk); w.walk = 1 - k; w.jog = k; }
  else w.jog = 1;
  if (sk > 0) { for (const n in w) w[n] *= 1 - sk; w.sprint = sk; }
  // 걸음 주기 맞추기: 걷기 · 조깅 · 질주를 같은 걸음 위상으로 (발이 미끄러지지 않게 속도 ÷ 동작 자체 속도로 재생)
  let cyc = 0;
  for (const n of ['walk', 'jog', 'sprint']) if (w[n] > 0) cyc += w[n] * clamp(s / NAT[n], MODEL3D.rateMin, MODEL3D.rateMax) / CM[n].dur;
  const wl = w.walk + w.jog + w.sprint; if (wl > 0) cyc /= wl;
  g.phase = (g.phase + cyc * dt) % 1; g.idleT += dt;
  for (const n in g.acts) { const a = g.acts[n]; a.time = n === 'idle' ? g.idleT % CM.idle.dur : g.phase * CM[n].dur; a.setEffectiveWeight(w[n]); }
  g.mixer.update(0);
  // 예전 동작 옮기기 (차기 · 태클 · 다이빙 · 쓰러짐 · 환호 · 공 들기 · 악수 · 휘슬 · 키퍼 자세)
  const want = glbProcPose(p) ? 1 : 0;
  g.procW += (want - g.procW) * Math.min(1, dt * (want ? MODEL3D.procIn : MODEL3D.procOut));
  if (g.procW < 0.002) { g.procW = 0; return; }
  const V = u.bones, O = g.oq;
  for (const n in OLD_PARENT) { const par = OLD_PARENT[n]; O[n].copy(V[n].quaternion); if (par) O[n].premultiply(O[par]); }
  for (const n of GLB_PROC) {
    const W = g.wq[n].copy(O[GLB_MAP[n]]).multiply(G.Wref[n]);
    const par = G.PARENT[n], Wp = n === 'pelvis' ? G.WrestRoot : g.wq[par];
    _gq.copy(Wp).invert().multiply(W);
    g.B[n].quaternion.slerp(_gq, g.procW);
  }
  g.B.pelvis.position.lerp(g.hipRest, g.procW);
}

// ===================== 시작: 모델 준비 =====================
const SkeletonUtils = APEX_BOOT.SkeletonUtils;
const GLB = (() => {
  if (MODEL_MODE !== 'glb' || !APEX_BOOT.MODEL || !SkeletonUtils) return null;
  try { return initGlb(APEX_BOOT.MODEL); } catch (e) { console.error('새 선수 모델을 준비하지 못해서 예전 모델로 그려요:', e); return null; }
})();
