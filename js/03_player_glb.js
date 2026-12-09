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

// ===================== 동작 파일 쓰는 곳 (M3 · 겉모습만 — 공이 나가는 순간 · 판정 · 이동은 그대로) =====================
// 게임이 공을 차거나 · 잡거나 · 던지는 그 순간에, 동작 파일의 '발 · 손 · 머리가 공에 닿는 순간'이 오게 맞춰 틀어 줌.
const GLB_ACT = {
  kickRun: 3.0,        // m/s — 이보다 빠르게 달리며 차면 달리며 차기(run_shot), 아니면 서서 슛(shot) · 패스(pass) — 임의로 정한 값
  kickLead: 0.05,      // 공이 이미 나간 뒤 시작하는 차기 · 헤딩 · 던지기: 닿는 순간보다 이만큼(초) 앞에서 시작 (휘두름이 살짝 보이게) — 임의로 정한 값
  runLead: 7 / 60,     // 프리킥 · 페널티 도움닫기: 게임이 닿기 7프레임 전에 동작을 시작함 → 닿는 순간 = 공이 나가는 순간 (게임 값 그대로)
  exitSpeed: 1.5,      // m/s — 닿는 순간 + exitAfter 뒤에 이보다 빨리 움직이면 동작을 끝까지 안 하고 섞어 빠짐 — 임의로 정한 값
  exitAfter: 0.25,     // 초 — 임의로 정한 값
  fadeIn: 30, fadeOut: 8, // 동작으로 들어가는 / 빠지는 빠르기 (1초에) — 임의로 정한 값
  throwDist: 18,       // m — 키퍼가 손으로 내주는 땅볼이 이보다 멀면 던지기(gk_throw), 가까우면 굴려 주기(gk_pass) — 임의로 정한 값
  scoopY: 0.45,        // m — 키퍼가 이보다 낮은 공을 잡으면 줍기(gk_scoop) — 임의로 정한 값
  highY: 1.9,          // m — 이보다 높은 공을 잡으면 뛰어 잡기(gk_catch) — 임의로 정한 값
  side: [0.4, 4.5],    // m/s — 키퍼가 옆으로 움직이는 속도가 이 사이면 옆걸음(gk_side) — 임의로 정한 값
  sideK: 0.7,          // 옆으로 움직이는 비율(옆 속도 ÷ 속도)이 이보다 크면 옆걸음 — 임의로 정한 값
  slowJog: true,       // 걷기와 조깅 사이(약 2.35m/s)에 Mixamo 느린 조깅(mx_jog)을 섞음
  mxJogPhase: 0.21,    // 느린 조깅의 걸음 위상을 조깅에 맞춤 (왼발이 가장 앞에 오는 때 — 동작 파일을 재서 정함)
  // 동작 안의 중요한 순간(초) — 동작 파일을 재서 정함 (발 닿는 순간은 파일 안 contactT)
  T: {
    header: 0.5,                         // 머리가 공에 닿음
    throw_in: 1.6, gk_throw: 1.63, gk_pass: 1.13, // 손에서 공이 떠남
    dive: [0.35, 1.35, 3.2],             // 몸이 뜸 · 땅에 닿음 · 끝(일어남)
    catchUp: [0.5, 0.85, 1.35, 1.75],    // 뛰어 잡기: 뜀 · 가장 높이 · 땅에 닿음 · 끝
    scoop: [0.68, 0.8, 1.55],            // 줍기: 손이 내려감 · 손이 땅(공) · 끝(가슴에 안음)
    block: [0.5, 1.15, 3.4],             // 몸으로 막기: 쓰러지기 시작 · 땅 · 끝(일어남)
    tackle: [0.3, 1.1, 1.7],             // 슬라이딩: 몸이 내려감 · 미끄러짐 끝 · 끝(일어남)
    place: [0.6, 3.4],                   // 공 내려놓기: 이 구간을 게임의 내려놓기 진행(0~1)에 맞춤 (공이 땅에 닿는 1.95초 = 진행 0.48)
    miss: 1.1,                           // 실점: 뛰어오른 뒤 내려와 고개 숙이는 부분부터
  },
};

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
  // 골반을 붙여 둘 자리 = 서기 동작의 골반 (이 뼈대는 골반 좌표 x = 옆 · y = 앞뒤 · z = 높이)
  const hipV = CLIP.idle?.tracks.find(t => /pelvis\.position$/.test(t.name))?.values, PIN = { x: hipV ? hipV[0] : 0, y: hipV ? hipV[1] : 0 };
  return {
    tpl, M, CM: META.clips, CLIP, PART: APX.parts, CLOTH: APX.cloth, NP: Object.keys(APX.parts).length,
    scale: MODEL3D.height / top, headPos, faceLocal: upright('Head'), chestLocal: upright('spine_03'),
    Wref, WrestRoot, PARENT, palm, PIN, tex: glbFabricTex(),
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
  // 동작: 반복 동작(서기 · 걷기 · 느린 조깅 · 조깅 · 질주 · 경기 중 대기 자세 · 키퍼 옆걸음)은 늘 켜 두고 비중만 바꿈 · 한 번 하는 동작(차기 등)은 그때 켬
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const n of GLB_LOOPS) if (G.CLIP[n]) { const a = mixer.clipAction(G.CLIP[n]); a.timeScale = 0; a.play(); a.setEffectiveWeight(0); acts[n] = a; }
  // 예전 동작 계산용 가상 뼈대 (animatePlayer가 이 뼈들을 돌림 → 새 뼈대로 옮김)
  const V = {}; for (const [name] of BONE_DEF) V[name] = new THREE.Object3D();
  V.armL.rotation.z = 0.12; V.armR.rotation.z = -0.12;
  const seed = ((o.num || 0) * 0.618034 + (o.look ? 0.31 : 0)) % 1; // 걸음 · 숨쉬기 시작 위치를 선수마다 다르게 (게임 난수는 안 씀 — 경기 결과에 영향 없게)
  const glb = { root, M, B, mixer, acts, phase: seed, idleT: seed * 3, sideT: 0, procW: 0, headA, chestA, look, one: null, cueSeen: null, lastDive: 0, lastPose: null, rigProc: null,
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
const GLB_LOOPS = ['idle', 'walk', 'mx_jog', 'jog', 'sprint', 'off_idle', 'gk_idle', 'gk_side', 'gk_side_R'];
const _gq = new THREE.Quaternion(), _gq2 = new THREE.Quaternion();
/** 이 선수가 지금 예전 동작(차기 · 태클 · 다이빙 등)을 해야 하나 (동작 파일이 없는 자세 · 동작 파일이 끝난 뒤) */
function glbProcPose(p) {
  return p.kickAnim > 0 || !!p.tackle || p.dive > 0 || p.lying > 0 || p.cheer > 0 || p.crouch > 0 || p.stun > 0 || p.shake > 0 || !!p.whistle
    || !!carryOf(p) || (p.role === 'GK' && (p.gkPose === 'spread' || p.gkPose === 'up'));
}
/**
 * 한 번 하는 동작 예약 (게임 코드가 부름 — 겉모습만, 선수에 표시만 남김 · 새 모델이 아니면 아무것도 안 함)
 * keys = [[게임 경과 초, 동작 시각], …] : 그 사이는 선으로 이어서 재생, 마지막 뒤로는 보통 빠르기
 * o = { end(동작 끝 시각), exit(이 시각 뒤엔 움직이면 빠짐), keepY(게임의 점프 높이를 그대로 둠), pin(골반 앞뒤 · 옆 이동을 지움), fast(빨리 들어감) }
 */
function glbCue(p, name, keys, o = {}) {
  if (!GLB || !GLB.CM[name]) return;
  p.glbCue = { name, keys, end: o.end ?? GLB.CM[name].dur, exit: o.exit ?? 0, keepY: !!o.keepY, pin: !!o.pin, kick: !!o.kick, f: simFrame };
}
/** 공을 차는 · 던지는 순간 (kickFrom 등): 어떤 동작인지 고르고 닿는 순간을 지금에 맞춤 */
function glbKickCue(p, o = {}) {
  if (!GLB) return;
  if (!o.lead && p.glbCue?.kick && simFrame - p.glbCue.f <= 12) return; // 도움닫기(프리킥 · 페널티)에서 이미 시작함
  const A = GLB_ACT, CM = GLB.CM, left = o.lead ? p.preferredFoot === 'left' : (p.kickLeft ?? p.preferredFoot === 'left');
  const s = Math.hypot(p.vx || 0, p.vz || 0) * 60;
  let name, at;
  if (o.thrown) { name = 'throw_in'; at = A.T.throw_in; }
  else if (o.hand) { // 키퍼가 손에 든 공: 띄우면 드롭킥 · 땅볼은 가까우면 굴려 주기 · 멀면 던지기
    if (o.lofted) name = left ? 'gk_dropkick_L' : 'gk_dropkick';
    else if ((o.dist || 0) > A.throwDist) { name = 'gk_throw'; at = A.T.gk_throw; }
    else { name = 'gk_pass'; at = A.T.gk_pass; }
  } else if (s > A.kickRun) name = left ? 'run_shot_L' : 'run_shot';
  else name = o.isShot ? (left ? 'shot_L' : 'shot') : (left ? 'pass_L' : 'pass');
  at = at ?? CM[name].contactT ?? 0;
  const lead = o.lead ?? A.kickLead;
  glbCue(p, name, [[0, Math.max(0, at - lead)]], { exit: at + A.exitAfter, kick: true });
}
/** 키퍼가 공을 잡는 순간 (gkCatch): 낮은 공 = 줍기 · 높은 공 = 뛰어 잡기 (다이빙 · 점프 동작 중이면 그대로) */
function glbCatchCue(p, y) {
  if (!GLB) return;
  const u = p.mesh?.userData?.glb, cur = u?.one?.name || '';
  if (/^gk_(dive|catch|block)/.test(cur)) return;
  const T = GLB_ACT.T;
  if (y < GLB_ACT.scoopY) glbCue(p, 'gk_scoop', [[0, T.scoop[0]], [0.1, T.scoop[1]]], { end: T.scoop[2], exit: T.scoop[2] });
  else if (y > GLB_ACT.highY) glbCue(p, 'gk_catch', [[0, T.catchUp[1]]], { end: T.catchUp[3], exit: T.catchUp[2] });
}
/** 한 번 하는 동작 시작 */
function glbStartOne(g, cue) {
  const G = GLB;
  if (g.one && g.one.name !== cue.name) g.one.act.stop();
  const act = g.mixer.clipAction(G.CLIP[cue.name]);
  if (!act.isRunning()) { act.reset(); act.timeScale = 0; act.play(); }
  g.one = { ...cue, act, e: 0, w: g.one ? g.one.w : 0, off: false };
}
/** 한 번 하는 동작: 지금 동작 시각 (keys를 선으로 잇고, 뒤로는 보통 빠르기) */
function glbOneTime(one) {
  const K = one.keys, e = one.e;
  for (let i = 1; i < K.length; i++) if (e <= K[i][0]) { const [g0, c0] = K[i - 1], [g1, c1] = K[i]; return c0 + (c1 - c0) * (e - g0) / Math.max(1e-6, g1 - g0); }
  const [gl, cl] = K[K.length - 1]; return cl + (e - gl);
}
/** animatePlayer 끝에서 부름: 반복 동작 섞기 → 한 번 하는 동작 → 예전 동작 옮겨 섞기 */
function driveGlb(p, u) {
  const G = GLB, g = u.glb, dt = Math.max(0, p.animDt ?? animDt), NAT = G.NAT, CM = G.CM, A = GLB_ACT, T = A.T;
  const s = Math.hypot(p.vx || 0, p.vz || 0) * 60; // m/s (게임 시간 기준)
  const inMatch = phase === 'play' || phase === 'setpiece', gk = p.role === 'GK';
  // ---- 게임 상태로 시작하는 한 번 하는 동작 (다이빙 · 키퍼 점프 · 몸으로 막기 · 공 내려놓기)
  if ((p.dive || 0) > g.lastDive + 0.5) { // 다이빙 시작: 게임 다이빙 시간(p.dive 프레임) 동안 뜸 → 땅, 그 뒤 일어남
    const n = (p.diveDir ?? 1) > 0 ? 'gk_dive' : 'gk_dive_L';
    glbCue(p, n, [[0, T.dive[0]], [p.dive / 60, T.dive[1]]], { end: T.dive[2], exit: T.dive[1], keepY: true, pin: true });
  }
  g.lastDive = p.dive || 0;
  if (gk && p.gkPose !== g.lastPose) {
    if (p.gkPose === 'up') glbCue(p, 'gk_catch', [[0, T.catchUp[0]], [11 / 60, T.catchUp[1]]], { end: T.catchUp[3], exit: T.catchUp[2] }); // 게임 점프는 11프레임에 가장 높음
    else if (p.gkPose === 'spread' && typeof ball !== 'undefined') { // 공이 있는 쪽으로 쓰러지며 막음
      const lx = p.faceZ || 0, lz = -(p.faceX || 0), side = (ball.x - p.x) * lx + (ball.z - p.z) * lz;
      glbCue(p, side >= 0 ? 'gk_block' : 'gk_block_R', [[0, T.block[0]], [0.25, T.block[1]]], { end: T.block[2], exit: T.block[1], pin: true });
    }
    g.lastPose = p.gkPose;
  }
  const cue = p.glbCue;
  if (cue && cue !== g.cueSeen) { g.cueSeen = cue; glbStartOne(g, cue); }
  const placing = p.crouch > 0 && p.placeK != null;
  if (placing && g.one?.name !== 'gk_place') glbStartOne(g, { name: 'gk_place', keys: [[0, T.place[0]]], end: T.place[1], exit: 99, keepY: false, pin: true });
  // ---- 반복 동작: 속도 → 서기 · 걷기 · 느린 조깅 · 조깅 비중, E 질주(p.sprK)는 질주 동작
  const w = { idle: 0, walk: 0, mx_jog: 0, jog: 0, sprint: 0, off_idle: 0, gk_idle: 0, gk_side: 0, gk_side_R: 0 }, sk = p.sprK || 0;
  const MJ = A.slowJog && g.acts.mx_jog ? CM.mx_jog.travelSpeed : 0;
  if (s < MODEL3D.idleSpeed) w.idle = 1;
  else if (s < NAT.walk) { const k = (s - MODEL3D.idleSpeed) / (NAT.walk - MODEL3D.idleSpeed); w.idle = 1 - k; w.walk = k; }
  else if (MJ && s < MJ) { const k = (s - NAT.walk) / (MJ - NAT.walk); w.walk = 1 - k; w.mx_jog = k; }
  else if (s < NAT.jog) { const a = MJ ? 'mx_jog' : 'walk', s0 = MJ || NAT.walk, k = (s - s0) / (NAT.jog - s0); w[a] = 1 - k; w.jog = k; }
  else w.jog = 1;
  if (sk > 0) { for (const n in w) w[n] *= 1 - sk; w.sprint = sk; }
  // 경기 중 서 있을 땐 대기 자세 (키퍼 = 키퍼 준비 자세 · 필드 선수 = 공격 대기 자세)
  if (inMatch && w.idle > 0) { const n = gk ? 'gk_idle' : 'off_idle'; if (g.acts[n]) { w[n] = w.idle; w.idle = 0; } }
  // 키퍼가 옆으로 움직임 → 옆걸음
  if (inMatch && gk && s > A.side[0] && s < A.side[1] && g.acts.gk_side) {
    const lat = ((p.vx || 0) * (p.faceZ || 0) - (p.vz || 0) * (p.faceX || 0)) * 60; // + = 몸 왼쪽
    if (Math.abs(lat) > A.sideK * s) { const k = clamp((s - A.side[0]) / 0.4, 0, 1); for (const n in w) w[n] *= 1 - k; w[lat > 0 ? 'gk_side' : 'gk_side_R'] = k; }
  }
  // 걸음 주기 맞추기: 걷기 · 느린 조깅 · 조깅 · 질주를 같은 걸음 위상으로 (발이 미끄러지지 않게 속도 ÷ 동작 자체 속도로 재생)
  const natOf = n => (n === 'mx_jog' ? MJ : NAT[n]);
  let cyc = 0;
  for (const n of ['walk', 'mx_jog', 'jog', 'sprint']) if (w[n] > 0) cyc += w[n] * clamp(s / natOf(n), MODEL3D.rateMin, MODEL3D.rateMax) / CM[n].dur;
  const wl = w.walk + w.mx_jog + w.jog + w.sprint; if (wl > 0) cyc /= wl;
  g.phase = (g.phase + cyc * dt) % 1; g.idleT += dt;
  if (w.gk_side || w.gk_side_R) g.sideT += dt * clamp(s / CM.gk_side.travelSpeed, MODEL3D.rateMin, MODEL3D.rateMax);
  // ---- 한 번 하는 동작 진행 · 비중
  const one = g.one;
  let W1 = 0;
  if (one) {
    one.e += dt;
    let t = one.name === 'gk_place' ? lerp(T.place[0], T.place[1], clamp(p.placeK ?? 1, 0, 1)) : glbOneTime(one);
    const over = t >= one.end - 1e-3 || (one.name === 'gk_place' && !placing);
    if (over || (t > one.exit && s > A.exitSpeed) || p.lying > 0 || p.cheer > 0 || p.shake > 0) one.off = true;
    one.w += ((one.off ? 0 : 1) - one.w) * Math.min(1, dt * (one.off ? A.fadeOut : A.fadeIn));
    one.act.time = Math.min(t, CM[one.name].dur - 1e-3); one.act.setEffectiveWeight(one.w);
    if (one.off && one.w < 0.01) { one.act.stop(); g.one = null; } else W1 = one.w;
  }
  for (const n in g.acts) {
    const a = g.acts[n], wn = w[n] * (1 - W1);
    a.time = n === 'idle' || n === 'off_idle' || n === 'gk_idle' ? g.idleT % CM[n].dur
      : n === 'gk_side' || n === 'gk_side_R' ? g.sideT % CM[n].dur
        : n === 'mx_jog' ? ((g.phase + A.mxJogPhase) % 1) * CM[n].dur : g.phase * CM[n].dur;
    a.setEffectiveWeight(wn);
  }
  g.mixer.update(0);
  // 골반 앞뒤(y) · 옆(x) 이동 지우기 (게임이 선수 자리를 움직이므로 — 느린 조깅 · 옆걸음 · 다이빙 · 쓰러지기)
  const pinK = (w.mx_jog + w.gk_side + w.gk_side_R) * (1 - W1) + (g.one?.pin ? W1 : 0);
  if (pinK > 0.001) { const P = g.B.pelvis.position; P.x = lerp(P.x, G.PIN.x, pinK); P.y = lerp(P.y, G.PIN.y, pinK); } // 높이(z)는 동작 그대로
  // 동작 파일이 몸 전체를 움직이는 동안엔 예전 방식의 몸 통째 회전 · 높이(다이빙 기울기 · 슬라이딩 · 쪼그림)를 빼 둠 (다음 화면 계산 전에 되돌림)
  if (W1 > 0) {
    const R = u.rig; g.rigProc = { rx: R.rotation.x, rz: R.rotation.z, py: R.position.y };
    const k = 1 - W1; R.rotation.x *= k; R.rotation.z *= k;
    if (!g.one?.keepY) R.position.y *= k;
  } else g.rigProc = null;
  // 예전 동작 옮기기 (동작 파일이 없는 자세: 서서 태클 · 쓰러짐 · 환호 · 공 들기 · 악수 · 휘슬 · 비틀거림 · 드리블 터치 없음)
  const want = glbProcPose(p) ? 1 : 0;
  g.procW += (want - g.procW) * Math.min(1, dt * (want ? MODEL3D.procIn : MODEL3D.procOut));
  const pw = g.procW * (1 - W1);
  if (pw < 0.002) { if (g.procW < 0.002) g.procW = 0; return; }
  const V = u.bones, O = g.oq;
  for (const n in OLD_PARENT) { const par = OLD_PARENT[n]; O[n].copy(V[n].quaternion); if (par) O[n].premultiply(O[par]); }
  for (const n of GLB_PROC) {
    const W = g.wq[n].copy(O[GLB_MAP[n]]).multiply(G.Wref[n]);
    const par = G.PARENT[n], Wp = n === 'pelvis' ? G.WrestRoot : g.wq[par];
    _gq.copy(Wp).invert().multiply(W);
    g.B[n].quaternion.slerp(_gq, pw);
  }
  g.B.pelvis.position.lerp(g.hipRest, pw);
}

// ===================== 시작: 모델 준비 =====================
const SkeletonUtils = APEX_BOOT.SkeletonUtils;
const GLB = (() => {
  if (MODEL_MODE !== 'glb' || !APEX_BOOT.MODEL || !SkeletonUtils) return null;
  try { return initGlb(APEX_BOOT.MODEL); } catch (e) { console.error('새 선수 모델을 준비하지 못해서 예전 모델로 그려요:', e); return null; }
})();
