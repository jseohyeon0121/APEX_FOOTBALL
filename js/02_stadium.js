// APEX FOOTBALL — 02_stadium.js
// 경기장 · 잔디 질감 · 홈구장 8곳
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 경기장 =====
let crowdMesh = null;
const crowdParts = []; // 관중 인스턴스 묶음들 [{ mesh, base }]
// 긴 쪽 관중석 두 묶음: 카메라가 그쪽 관중석 쪽으로 가면 시야를 가리지 않게 투명하게 사라짐
const standGroups = { far: new THREE.Group(), near: new THREE.Group() };
for (const g of Object.values(standGroups)) { g.userData.op = 1; scene.add(g); }
let crowdBase = null;     // Float32Array [x, y, z, phase] * n
let crowdSection = null;  // 0 일반 · 1 홈 서포터즈 · 2 원정 서포터즈
const stadiumAnim = { ribbons: [], flags: [], boards: [], tifo: null, lastBoard: '', boardT: 0 };
let crowdExcite = 0;      // 0~1, 골 직후 1
const crowdDummy = new THREE.Object3D();

function makePitchTexture() {
  const PX = 18;
  const W = FIELD_W + 10;
  const H = FIELD_H + 10;
  const c = document.createElement('canvas');
  c.width = Math.round(W * PX);
  c.height = Math.round(H * PX);
  const g = c.getContext('2d');
  const X = x => (x + W / 2) * PX;
  const Z = z => (z + H / 2) * PX;

  // 실제 경기장 잔디: 깎은 방향이 다른 줄무늬(밝은 줄 · 어두운 줄) + 넓은 얼룩 + 잔디 잎 결 + 골문 앞 · 센터 마모
  g.fillStyle = '#3a8f3a';
  g.fillRect(0, 0, c.width, c.height);
  const bands = 18;
  const bw = FIELD_W / bands;
  for (let i = -3; i < bands + 3; i++) {
    const x0 = X(-FIELD_W / 2 + i * bw), w = bw * PX;
    const gr = g.createLinearGradient(x0, 0, x0 + w, 0);
    if (i % 2) { gr.addColorStop(0, '#2f7d33'); gr.addColorStop(0.5, '#2c7831'); gr.addColorStop(1, '#2f7d33'); }
    else { gr.addColorStop(0, '#3c943c'); gr.addColorStop(0.5, '#409a3f'); gr.addColorStop(1, '#3c943c'); }
    g.fillStyle = gr;
    g.fillRect(x0, 0, w, c.height);
  }
  // 넓은 얼룩 (햇빛 · 물기 · 잔디 밀도 차이)
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * c.width, y = Math.random() * c.height, r = (4 + Math.random() * 14) * PX;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = Math.random() < 0.55;
    rg.addColorStop(0, dark ? 'rgba(20,60,20,0.07)' : 'rgba(150,200,110,0.05)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 잔디 잎: 짧은 선을 아주 많이 (색 · 방향 조금씩 다르게)
  const blades = ['rgba(90,160,70,0.16)', 'rgba(40,100,40,0.18)', 'rgba(120,180,90,0.10)', 'rgba(25,80,30,0.16)', 'rgba(70,140,55,0.14)'];
  g.lineWidth = 1;
  for (let b = 0; b < blades.length; b++) {
    g.strokeStyle = blades[b];
    g.beginPath();
    for (let i = 0; i < 26000; i++) {
      const x = Math.random() * c.width, y = Math.random() * c.height, l = 1.5 + Math.random() * 3.5, a = -1.2 + Math.random() * 0.8;
      g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
    g.stroke();
  }
  // 마모: 골문 앞 · 페널티 지점 · 센터 서클 (조금 누렇고 밝게)
  const wear = (x, z, rx, rz, a) => {
    g.save(); g.translate(X(x), Z(z)); g.scale(rx / rz, 1);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, rz * PX);
    rg.addColorStop(0, `rgba(150,140,80,${a})`); rg.addColorStop(0.6, `rgba(140,140,80,${a * 0.45})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(-rz * PX, -rz * PX, rz * PX * 2, rz * PX * 2); g.restore();
  };
  for (const sd of [-1, 1]) { wear(sd * (FIELD_W / 2 - 2.5), 0, 3.2, 4.2, 0.22); wear(sd * (FIELD_W / 2 - PEN_SPOT), 0, 1.2, 1.2, 0.12); }
  wear(0, 0, 4, 4, 0.08);

  g.strokeStyle = 'rgba(250,250,245,0.9)';
  g.fillStyle = 'rgba(250,250,245,0.9)';
  g.lineWidth = 0.12 * PX;
  g.shadowColor = 'rgba(255,255,255,0.35)'; g.shadowBlur = 2; // 페인트 선 가장자리가 살짝 번진 느낌
  const rect = (x0, z0, x1, z1) => g.strokeRect(X(x0), Z(z0), (x1 - x0) * PX, (z1 - z0) * PX);
  const arc = (x, z, r, a0, a1) => { g.beginPath(); g.arc(X(x), Z(z), r * PX, a0, a1); g.stroke(); };
  const dot = (x, z, r) => { g.beginPath(); g.arc(X(x), Z(z), r * PX, 0, Math.PI * 2); g.fill(); };

  const hw = FIELD_W / 2;
  const hh = FIELD_H / 2;
  rect(-hw, -hh, hw, hh);
  g.beginPath(); g.moveTo(X(0), Z(-hh)); g.lineTo(X(0), Z(hh)); g.stroke();
  arc(0, 0, CIRCLE_R, 0, Math.PI * 2);
  dot(0, 0, 0.22);

  const arcA = Math.acos((PEN_W - PEN_SPOT) / CIRCLE_R);
  for (const s of [-1, 1]) {
    const gl = s * hw;
    rect(Math.min(gl, gl - s * PEN_W), -PEN_H / 2, Math.max(gl, gl - s * PEN_W), PEN_H / 2);
    rect(Math.min(gl, gl - s * SIX_W), -SIX_H / 2, Math.max(gl, gl - s * SIX_W), SIX_H / 2);
    const spotX = gl - s * PEN_SPOT;
    dot(spotX, 0, 0.2);
    if (s < 0) arc(spotX, 0, CIRCLE_R, -arcA, arcA);
    else arc(spotX, 0, CIRCLE_R, Math.PI - arcA, Math.PI + arcA);
  }
  arc(-hw, -hh, 1, 0, Math.PI / 2);
  arc(hw, -hh, 1, Math.PI / 2, Math.PI);
  arc(hw, hh, 1, Math.PI, Math.PI * 1.5);
  arc(-hw, hh, 1, Math.PI * 1.5, Math.PI * 2);

  g.shadowBlur = 0;
  const tex = srgb(new THREE.CanvasTexture(c));
  tex.anisotropy = MAX_ANISO;
  return { tex, W, H };
}
/** 잔디 결 요철 (작게 반복) — 가까이서 볼 때 잔디가 평평한 색칠처럼 보이지 않게 */
function makeGrassBump() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  g.lineWidth = 1;
  for (let i = 0; i < 9000; i++) {
    const v = 90 + Math.floor(Math.random() * 120);
    g.strokeStyle = `rgb(${v},${v},${v})`;
    const x = Math.random() * 256, y = Math.random() * 256, l = 2 + Math.random() * 5, a = -1.3 + Math.random() * 0.9;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = MAX_ANISO;
  return t;
}

// ===== 잔디 질감 설정값 (숫자는 여기서 바꾸면 됨) =====
const GRASS = {
  detailNear: 0.30,     // 가까이서 보이는 잔디결 진하기 (카메라 가까울수록 이만큼 더해짐)
  detailBase: 0.16,     // 멀리서도 남는 잔디결 진하기
  patch: 0.16,          // 몇 m 단위 넓은 얼룩 진하기
  tint: 0.35,           // 얼룩에 따라 노란빛 · 푸른빛으로 바뀌는 정도 (잔디 색 미세 차이)
  nearFrom: 18,         // 이 거리(m)까지는 잔디결을 진하게
  nearTo: 70,           // 이 거리(m)부터는 기본 진하기만
  tile: 3.2,            // 잔디결 그림 한 장이 덮는 크기(m)
  patchTile: 11.3,      // 넓은 얼룩 그림 한 장이 덮는 크기(m)
  sheen: 0.08,          // 깎은 방향에 따라 보는 각도로 밝고 어두워지는 정도 (실제 중계 화면의 줄무늬처럼)
};
/** 잔디결 디테일 그림 (회색 128 = 변화 없음) — 경기장에 잘게 반복해서 덮음 */
function makeGrassDetail() {
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
  // 흙 · 뿌리 쪽 어두운 점 → 잔디 잎(밝고 어두운 짧은 선, 대부분 한쪽으로 살짝 누움)
  for (let i = 0; i < 2600; i++) {
    const v = 70 + Math.floor(Math.random() * 40);
    g.fillStyle = `rgba(${v},${v},${v},0.5)`;
    g.fillRect(Math.random() * N, Math.random() * N, 2, 2);
  }
  // 잔디 뭉치: 몇 cm 크기의 밝고 어두운 덩어리 (보통 카메라 거리에서도 보이는 결)
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * N, y = Math.random() * N, r = 6 + Math.random() * 16, v = Math.random() < 0.5 ? 40 : 220;
    for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
      const rg = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      rg.addColorStop(0, `rgba(${v},${v},${v},0.22)`); rg.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = rg; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  g.lineCap = 'round';
  for (let i = 0; i < 30000; i++) {
    const v = 60 + Math.floor(Math.random() * 150);
    g.strokeStyle = `rgba(${v},${v},${v},${0.35 + Math.random() * 0.4})`;
    g.lineWidth = 0.8 + Math.random() * 1.1;
    const x = Math.random() * N, y = Math.random() * N, l = 3 + Math.random() * 7, a = -Math.PI / 2 + (Math.random() - 0.5) * 1.3;
    for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) { // 가장자리에서 끊기지 않게
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = MAX_ANISO;
  return t;
}
/** 경기장 잔디 재질에 잔디결 · 얼룩 · 보는 각도에 따른 줄무늬를 덧입힘 (추가 그리기 없이 바닥 한 장 안에서 계산) */
function addGrassDetail(mat) {
  const detail = makeGrassDetail();
  if (!detail) return;
  const bw = FIELD_W / 18; // makePitchTexture 줄무늬 폭과 같음
  mat.onBeforeCompile = sh => {
    sh.uniforms.grassDetail = { value: detail };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGWorld;\nuniform sampler2D grassDetail;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec2 gp = vGWorld.xz;
    float nearK = 1.0 - smoothstep(${GRASS.nearFrom.toFixed(1)}, ${GRASS.nearTo.toFixed(1)}, length(vViewPosition));
    float d1 = texture2D(grassDetail, gp / ${GRASS.tile.toFixed(3)}).r;
    float d2 = texture2D(grassDetail, gp / ${GRASS.patchTile.toFixed(3)} + vec2(0.37, 0.11)).r;
    float det = (d1 - 0.5) * (${GRASS.detailBase.toFixed(3)} + ${GRASS.detailNear.toFixed(3)} * nearK) + (d2 - 0.5) * ${GRASS.patch.toFixed(3)};
    // 깎은 줄: 줄마다 잔디가 반대쪽(±z)으로 누워 있어서, 보는 방향에 따라 밝은 줄 · 어두운 줄로 보임
    float band = floor((gp.x + ${(FIELD_W / 2).toFixed(3)}) / ${bw.toFixed(4)});
    float dir = mod(band, 2.0) < 0.5 ? 1.0 : -1.0;
    vec3 V = normalize(cameraPosition - vGWorld);
    float sheen = dir * V.z * ${GRASS.sheen.toFixed(3)};
    diffuseColor.rgb *= max(0.0, 1.0 + det + sheen);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, 1.0, 0.82), clamp((d2 - 0.5) * ${GRASS.tint.toFixed(3)} * 4.0, -1.0, 1.0)); // 노란빛 ↔ 푸른빛
  }`);
  };
}

const nets = [];
let netPrevBall = null;
/** 그물 출렁임: 공이 닿은 곳은 공 모양대로 밀려나고, 떨어지면 스프링처럼 찰랑이며 돌아옴 (실제 경기·리플레이 공통) */
function updateNets() {
  if (!nets.length) return;
  const bx = ball.x, by = ball.y, bz = ball.z;
  const pv = netPrevBall || { x: bx, y: by, z: bz };
  const bspd = Math.min(1.2, Math.hypot(bx - pv.x, by - pv.y, bz - pv.z));
  netPrevBall = { x: bx, y: by, z: bz };
  const nearGoal = Math.abs(bx) > FIELD_W / 2 - 1.5 && Math.abs(bz) < GOAL_W / 2 + 1.5 && by < GOAL_H + 1.5;
  for (const net of nets) {
    let touch = false, lx = 0, ly = 0, push = 0;
    if (nearGoal) {
      [lx, ly, push] = net.toLocal(bx, by, bz);
      const sideOk = !net.needInsideSide || net.needInsideSide * (bx - net.needInsideSide * FIELD_W / 2) > 0.05;
      // push: 공 중심이 그물면 안쪽에서 얼마나 떨어졌는지 (BALL_R보다 작으면 닿음)
      touch = sideOk && push < BALL_R + 0.02 && push > -0.7 && Math.abs(lx) < net.W / 2 + 0.2 && Math.abs(ly) < net.H / 2 + 0.2;
    }
    if (!touch && net.active <= 0) continue;
    net.active = touch ? 240 : net.active - 1;
    const { nu, nv, off, vel, pos } = net;
    const row = nu + 1;
    // 스프링 + 이웃 결합(물결) + 감쇠
    for (let j = 1; j < nv; j++) for (let i = 1; i < nu; i++) {
      const k = j * row + i;
      const nb = (off[k - 1] + off[k + 1] + off[k - row] + off[k + row]) * 0.25;
      vel[k] += (nb - off[k]) * 0.34 - off[k] * 0.03;
      vel[k] *= 0.94;
    }
    for (let k = 0; k < off.length; k++) { off[k] += vel[k]; if (off[k] > 1.05) { off[k] = 1.05; vel[k] *= -0.3; } else if (off[k] < -0.4) { off[k] = -0.4; vel[k] *= -0.3; } }
    if (touch) {
      const depth = BALL_R - push; // 그물을 밖으로 밀어낸 정도
      const R = 0.8 + Math.min(0.6, Math.max(0, depth) * 0.9);
      for (let j = 1; j < nv; j++) for (let i = 1; i < nu; i++) {
        const k = j * row + i;
        const vx = (i / nu - 0.5) * net.W, vy = (0.5 - j / nv) * net.H;
        const d = Math.hypot(vx - lx, vy - ly);
        if (d > R) continue;
        const f = Math.cos((d / R) * Math.PI / 2);
        const want = Math.max(0, depth) * 1.35 * f * f;
        if (off[k] < want) { vel[k] = Math.min(0.14, Math.max(vel[k], (want - off[k]) * 0.45) + bspd * 0.03 * f); off[k] = want; }
      }
    }
    const a = pos.array;
    for (let k = 0; k < off.length; k++) a[k * 3 + 2] = net.outSign * off[k];
    pos.needsUpdate = true;
    if (net.active <= 0) { off.fill(0); vel.fill(0); for (let k = 0; k < off.length; k++) a[k * 3 + 2] = 0; pos.needsUpdate = true; }
  }
}

/** 골 그물: 실제 경기장처럼 마름모(다이아몬드) 그물코 · 매듭 · 살짝 회색빛 흰 줄 */
function makeNetTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (!g) return c;
  g.lineCap = 'round';
  const line = (w, col) => {
    g.strokeStyle = col; g.lineWidth = w;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64);
    // 가장자리에서 이어지도록 반대편 조각도
    g.moveTo(-32, 32); g.lineTo(32, 96); g.moveTo(32, -32); g.lineTo(96, 32); g.moveTo(96, 32); g.lineTo(32, 96); g.moveTo(32, -32); g.lineTo(-32, 32);
    g.stroke();
  };
  line(4.5, 'rgba(0,0,0,0.18)');          // 줄 그림자
  line(2.6, 'rgba(236,238,240,0.92)');    // 그물 줄
  g.fillStyle = 'rgba(250,250,250,0.95)'; // 매듭
  for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64], [32, 32]]) { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); }
  return c;
}

function makeAdTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 64;
  const g = c.getContext('2d');
  const slots = [
    ['#0f172a', '#facc15', 'FAIR PLAY'],
    ['#1d4ed8', '#ffffff', '3D FOOTBALL'],
    ['#b91c1c', '#ffffff', 'KICK OFF'],
    ['#065f46', '#d9f99d', 'GOAL!'],
  ];
  slots.forEach(([bg, fg, text], i) => {
    g.fillStyle = bg;
    g.fillRect(i * 256, 0, 256, 64);
    g.fillStyle = fg;
    g.font = 'bold 34px Pretendard, "Segoe UI", "Malgun Gothic", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, i * 256 + 128, 34);
  });
  return c;
}

const benches = []; // 벤치(더그아웃) — 스로인 · 카메라가 뒤로 가면 투명하게
const BENCH_FADE = { op: 0.15, camRange: 12, throwRange: 20 }; // 투명할 때 불투명도 · 카메라가 벤치 옆 몇 m 안이면 · 스로인 지점이 벤치에서 몇 m 안이면
function makeStadium() {
  // 바깥 지면
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 260),
    new THREE.MeshStandardMaterial({ color: 0x3f4a3c, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  const { tex, W, H } = makePitchTexture();
  const bump = makeGrassBump();
  if (bump && bump.repeat) bump.repeat.set(W / 1.6, H / 1.6);
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshStandardMaterial(bump ? { map: tex, roughness: 0.92, bumpMap: bump, bumpScale: 0.35 } : { map: tex, roughness: 0.95 })
  );
  addGrassDetail(pitch.material);
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);

  // 골대
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.35 });
  const netCanvas = makeNetTexture();
  function netMat(rx, ry) {
    const t = new THREE.CanvasTexture(netCanvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = MAX_ANISO;
    return new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, depthWrite: false });
  }
  const CELL = 0.24; // 마름모 그물코 하나 (텍스처 한 칸에 마름모 2개)
  function addNet(mesh, nu, nv, W, H, outSign, toLocal, needInsideSide = 0) {
    const pos = mesh.userData.netGeo?.attributes?.position;
    if (!pos || !(pos.array instanceof Float32Array)) return; // (테스트 환경)
    const n = (nu + 1) * (nv + 1);
    nets.push({ mesh, pos, nu, nv, W, H, outSign, toLocal, needInsideSide,
      off: new Float32Array(n), vel: new Float32Array(n), active: 0 });
  }
  function makeGoal(side) {
    const g = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(POST_R, POST_R, GOAL_H, 12);
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(0, GOAL_H / 2, z);
      post.castShadow = true;
      g.add(post);
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, GOAL_H, 6), postMat);
      back.position.set(side * GOAL_D, GOAL_H / 2, z);
      g.add(back);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(POST_R, POST_R, GOAL_W + POST_R * 2, 12), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0, GOAL_H, 0);
    bar.castShadow = true;
    g.add(bar);
    // 실제 골대처럼: 뒤쪽 위 가로대 · 바닥 프레임(양옆 · 뒤) · 그물 지지대 (회색 철제)
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.5, roughness: 0.4 });
    const rod = (len, r = 0.025) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), frameMat);
    const topBack = rod(GOAL_W);
    topBack.rotation.x = Math.PI / 2;
    topBack.position.set(side * GOAL_D, GOAL_H, 0);
    const groundBack = rod(GOAL_W, 0.03);
    groundBack.rotation.x = Math.PI / 2;
    groundBack.position.set(side * GOAL_D, 0.03, 0);
    g.add(topBack, groundBack);
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) {
      const gs = rod(GOAL_D, 0.03);
      gs.rotation.z = Math.PI / 2;
      gs.position.set(side * GOAL_D / 2, 0.03, z);
      const ts = rod(GOAL_D, 0.022);
      ts.rotation.z = Math.PI / 2;
      ts.position.set(side * GOAL_D / 2, GOAL_H - 0.02, z);
      g.add(gs, ts);
    }
    // 골대 밑동 (잔디에 박힌 부분)
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(POST_R * 1.15, POST_R * 1.15, 0.04, 12), postMat);
      foot.position.set(0, 0.02, z);
      g.add(foot);
    }

    // 그물은 잘게 나눈 면으로 만들어 공이 닿으면 늘어나고 출렁이게 함 (updateNets)
    const gx = side * (FIELD_W / 2);
    const backNetGeo = new THREE.PlaneGeometry(GOAL_W, GOAL_H, 28, 12);
    const backNet = new THREE.Mesh(backNetGeo, netMat(GOAL_W / CELL, GOAL_H / CELL));
    backNet.rotation.y = Math.PI / 2;
    backNet.position.set(side * GOAL_D, GOAL_H / 2, 0);
    backNet.userData.netGeo = backNetGeo;
    addNet(backNet, 28, 12, GOAL_W, GOAL_H, side,
      (bx, by, bz) => [-bz, by - GOAL_H / 2, side * (side * GOAL_D - (bx - gx))]);
    const topNetGeo = new THREE.PlaneGeometry(GOAL_D, GOAL_W, 10, 28);
    const topNet = new THREE.Mesh(topNetGeo, netMat(GOAL_D / CELL, GOAL_W / CELL));
    topNet.rotation.x = -Math.PI / 2;
    topNet.position.set(side * GOAL_D / 2, GOAL_H, 0);
    topNet.userData.netGeo = topNetGeo;
    addNet(topNet, 10, 28, GOAL_D, GOAL_W, 1,
      (bx, by, bz) => [(bx - gx) - side * GOAL_D / 2, -bz, GOAL_H - by]);
    g.add(backNet, topNet);
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) {
      const sideNetGeo = new THREE.PlaneGeometry(GOAL_D, GOAL_H, 10, 12);
    const sideNet = new THREE.Mesh(sideNetGeo, netMat(GOAL_D / CELL, GOAL_H / CELL));
      sideNet.position.set(side * GOAL_D / 2, GOAL_H / 2, z);
      const sz = Math.sign(z);
        sideNet.userData.netGeo = sideNetGeo;
      addNet(sideNet, 10, 12, GOAL_D, GOAL_H, sz,
        (bx, by, bz) => [(bx - gx) - side * GOAL_D / 2, by - GOAL_H / 2, sz * (z - bz)], side);
      g.add(sideNet);
    }
    g.position.x = side * (FIELD_W / 2);
    scene.add(g);
  }
  makeGoal(-1);
  makeGoal(1);

  // 코너 플래그
  const flagPoleGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6);
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 1.5, 0, 0, 1.15, 0, 0.45, 1.33, 0]), 3));
  flagGeo.computeVertexNormals();
  const flagMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(flagPoleGeo, postMat);
    pole.position.set(sx * FIELD_W / 2, 0.75, sz * FIELD_H / 2);
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(sx * FIELD_W / 2, 0, sz * FIELD_H / 2);
    scene.add(pole, flag);
  }

  // 광고판
  const adCanvas = makeAdTexture();
  function adBoard(x, z, len, rotY) {
    const t = srgb(new THREE.CanvasTexture(adCanvas));
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(len / 32, 1);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.9, 0.15),
      [
        new THREE.MeshStandardMaterial({ color: 0x111827 }),
        new THREE.MeshStandardMaterial({ color: 0x111827 }),
        new THREE.MeshStandardMaterial({ color: 0x111827 }),
        new THREE.MeshStandardMaterial({ color: 0x111827 }),
        new THREE.MeshBasicMaterial({ map: t }),
        new THREE.MeshStandardMaterial({ color: 0x111827 }),
      ]
    );
    m.position.set(x, 0.45, z);
    m.rotation.y = rotY;
    scene.add(m);
  }
  // 먼 쪽 광고판은 가운데(선수 입장 터널)를 비워 둠
  adBoard(-(FIELD_W / 2 + 9) / 2, -FIELD_H / 2 - 4, FIELD_W / 2 + 3, 0);
  adBoard((FIELD_W / 2 + 9) / 2, -FIELD_H / 2 - 4, FIELD_W / 2 + 3, 0);
  adBoard(0, FIELD_H / 2 + 4, FIELD_W + 12, Math.PI);
  adBoard(-FIELD_W / 2 - 4.5, 0, FIELD_H + 4, Math.PI / 2);
  adBoard(FIELD_W / 2 + 4.5, 0, FIELD_H + 4, -Math.PI / 2);

  const HW = FIELD_W / 2 + 7, HH = FIELD_H / 2 + 7; // 1층 앞줄 위치 (관중석은 buildStands — 구장마다 다시 지음)

  // 선수 입장 터널: 본부석 가운데, 반원 지붕 + 안쪽은 어둡게
  {
    const T0 = -HH, T1 = -FIELD_H / 2 - 1.6, TW = 2.4, TH = 3.1;
    const len = T1 - T0;
    const tunMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(TW, TW, len, 20, 1, true, Math.PI / 2, Math.PI), tunMat);
    roof.rotation.x = Math.PI / 2;
    roof.position.set(0, TH - TW * 0.35, (T0 + T1) / 2);
    roof.scale.set(1, 1, 0.75);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.25, TH - TW * 0.35, len), wallMat);
      w.position.set(sx * TW, (TH - TW * 0.35) / 2, (T0 + T1) / 2);
      scene.add(w);
      // 입구 양옆 LED 띠
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.08, TH - 0.4, 0.08), new THREE.MeshBasicMaterial({ color: 0x4cc9ff }));
      led.position.set(sx * (TW - 0.05), (TH - 0.4) / 2, T1 + 0.05);
      scene.add(led);
    }
    // 터널 안쪽(어두운 통로)
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(TW * 2, TH + 0.4), new THREE.MeshBasicMaterial({ color: 0x020409 }));
    mouth.position.set(0, (TH + 0.4) / 2, T0 + 0.35);
    // 입구 위 간판
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext && c.getContext('2d');
    if (g) {
      g.fillStyle = '#0b1120'; g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#4cc9ff'; g.fillRect(0, 88, 512, 8);
      g.fillStyle = '#fff'; g.font = '900 52px Pretendard, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('APEX FOOTBALL', 256, 46);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(TW * 2.2, 0.9), new THREE.MeshBasicMaterial({ map: srgb(new THREE.CanvasTexture(c)) }));
    sign.position.set(0, TH + 0.25, T1 + 0.02);
    scene.add(roof, mouth, sign);
  }

  // 벤치(더그아웃): 먼 쪽 하프라인 양옆
  for (const sx of [-1, 1]) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.BoxGeometry(9, 2.2, 2.2), new THREE.MeshStandardMaterial({ color: 0x1f2937, transparent: true, opacity: 0.55 }));
    shell.position.y = 1.1;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.5, 0.8), new THREE.MeshStandardMaterial({ color: sx < 0 ? 0x1d4ed8 : 0xb91c1c }));
    seat.position.set(0, 0.5, -0.5);
    g.add(shell, seat);
    g.position.set(sx * 9, 0, -FIELD_H / 2 - 2.6);
    shell.userData.baseOp = 0.55; seat.userData.baseOp = 1;
    g.userData.op = 1;
    benches.push(g);
    scene.add(g);
  }

}
makeStadium();

// ===================== 홈구장 8곳 (구단 = 팀 컬러마다 하나 · 겉모습만, 경기장 크기 · 판정은 모두 같음 — 사용자 요청) =====================
// up: 2층이 있는 면 'all' 네 면 · 'sides' 긴 쪽 두 면 · 'main' 본부석(먼 쪽)만 · 'ends' 골대 뒤 두 면 · 'none' 없음
// roof: 지붕이 있는 면 'full' · 'sides' · 'main' · 'none' (관중석이 있는 면에만) · corners: 'curved' 코너도 관중석 · 'open' 코너 비움(조명탑)
// lights: 'roof' 지붕 조명 · 'towers' 코너 조명탑 4개 · time: 'day' 낮 · 'dusk' 해질녘 · 'night' 밤 (하늘 · 빛 색만)
// low/upRows: 1층 · 2층 줄 수, lowRise/upRise: 한 줄 오를 때 높이(m), roofCol: 지붕 색, conc: 콘크리트 색
const STADIUMS = {
  blue:   { name: '블루 아레나',     low: 13, lowRise: 0.6,  up: 'all',   upRows: 13, upRise: 0.8,  corners: 'curved', roof: 'full',  lights: 'roof',   time: 'day',   roofCol: 0xe2e8f0, conc: 0x4b5563 },
  red:    { name: '레드 파크',       low: 16, lowRise: 0.62, up: 'sides', upRows: 10, upRise: 0.85, corners: 'open',   roof: 'sides', lights: 'towers', time: 'night', roofCol: 0x7f1d1d, conc: 0x3f3f46 },
  white:  { name: '화이트 스타디움', low: 12, lowRise: 0.6,  up: 'all',   upRows: 17, upRise: 0.85, corners: 'curved', roof: 'full',  lights: 'roof',   time: 'day',   roofCol: 0xf8fafc, conc: 0x6b7280 },
  black:  { name: '블랙 포트리스',   low: 20, lowRise: 0.72, up: 'none',  upRows: 0,  upRise: 0.8,  corners: 'curved', roof: 'full',  lights: 'roof',   time: 'night', roofCol: 0x111827, conc: 0x27272a },
  green:  { name: '그린 필드',       low: 9,  lowRise: 0.5,  up: 'none',  upRows: 0,  upRise: 0.8,  corners: 'open',   roof: 'none',  lights: 'towers', time: 'day',   roofCol: 0xd1d5db, conc: 0x57534e },
  orange: { name: '오렌지 볼',       low: 14, lowRise: 0.6,  up: 'main',  upRows: 14, upRise: 0.85, corners: 'open',   roof: 'main',  lights: 'towers', time: 'dusk',  roofCol: 0x9a3412, conc: 0x52525b },
  yellow: { name: '옐로 돔',         low: 13, lowRise: 0.6,  up: 'all',   upRows: 11, upRise: 0.8,  corners: 'curved', roof: 'full',  lights: 'roof',   time: 'dusk',  roofCol: 0xfde68a, conc: 0x4b5563, roofUp: 9 },
  cyan:   { name: '시안 베이',       low: 12, lowRise: 0.6,  up: 'ends',  upRows: 14, upRise: 0.85, corners: 'curved', roof: 'sides', lights: 'towers', time: 'night', roofCol: 0x155e75, conc: 0x475569 },
};
const STADIUM_SKY = { // 하늘 · 안개 · 빛 (겉모습만)
  day:   { bg: 0x7fb2dc, hemi: [0xffffff, 0x3a5a2a, 0.9],  sun: [0xfff2d6, 1.15] },
  dusk:  { bg: 0xc98b6b, hemi: [0xffe0c2, 0x3a4a2a, 0.8],  sun: [0xffc58f, 1.05] },
  night: { bg: 0x0b1426, hemi: [0xc7d7ff, 0x24341f, 0.8],  sun: [0xf1f5ff, 1.1] },
};
const stadiumRoot = new THREE.Group(); scene.add(stadiumRoot);
let stadiumId = null;
const stadiumOf = id => STADIUMS[id] || STADIUMS.blue;
/** 지금 경기의 구장: 리그 원정 경기면 상대(홈팀) 구장, 그 밖(리그 홈 · 에펙컵 · 승부차기 · 프리킥 연습 · 로비)은 내 구장 */
function matchStadiumId() {
  if (apcOpp?.kind === 'league' && apcOpp.away) return apcOpp.colorId;
  return userSetup?.colorId || 'blue';
}
/** 구장이 바뀌었으면 관중석 · 지붕 · 조명을 다시 지음 */
function ensureStadium(id) {
  if (!STADIUMS[id]) id = 'blue';
  if (id === stadiumId) return;
  stadiumId = id;
  disposeStands();
  buildStands(STADIUMS[id], id);
}
function disposeStands() {
  const kill = o => {
    o.traverse(c => {
      if (c.geometry) c.geometry.dispose();
      const ms = c.material ? (Array.isArray(c.material) ? c.material : [c.material]) : [];
      for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
    });
    while (o.children.length) o.remove(o.children[0]);
  };
  kill(stadiumRoot); kill(standGroups.far); kill(standGroups.near);
  for (const g of Object.values(standGroups)) { g.userData.op = 1; g.userData.done = false; g.visible = true; }
  crowdParts.length = 0; crowdMesh = null; crowdBase = null; crowdSection = null;
  stadiumAnim.ribbons.length = 0; stadiumAnim.flags.length = 0; stadiumAnim.boards.length = 0; stadiumAnim.tifo = null; stadiumAnim.lastBoard = '';
}
/** 팀 색에서 좌석 색 두 가지 (어둡게 섞음) */
function seatShades(hex, k0, k1) {
  const c = new THREE.Color(hex), d = new THREE.Color(0x0b1120);
  return [c.clone().lerp(d, k0).getHex(), c.clone().lerp(d, k1).getHex()];
}
function buildStands(cfg, id) {
  const S = STADIUM_SKY[cfg.time] || STADIUM_SKY.day;
  scene.background = new THREE.Color(S.bg);
  scene.fog.color.setHex(S.bg);
  hemiLight.color.setHex(S.hemi[0]); hemiLight.groundColor.setHex(S.hemi[1]); hemiLight.intensity = S.hemi[2];
  sun.color.setHex(S.sun[0]); sun.intensity = S.sun[1];
  const club = colorById(id);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.35 });

  const crowdPts = [];
  const crowdCols = [];
  const crowdSec = [];  // 0 일반, 1 홈 서포터즈, 2 원정 서포터즈
  const shirtPalette = [0xef4444, 0x3b82f6, 0xf59e0b, 0x22c55e, 0xa855f7, 0xf8fafc, 0x06b6d4, 0x1f2937, 0xf472b6, 0xe5e7eb];
  let SG = 'common';
  const boxesBy = { common: [], far: [], near: [] };
  const box = (x, y, z, sx, sy, sz, ry, color, rx = 0) => boxesBy[SG].push([x, y, z, sx, sy, sz, ry, rx, color]);
  const fansBy = { common: { pts: [], cols: [] }, far: { pts: [], cols: [] }, near: { pts: [], cols: [] } };
  const DEPTH = 0.95;
  // 좌석 = 홈 구단 색 (흰색 · 검정 구단은 밝은 회색 · 짙은 회색)
  const [SEAT_A, SEAT_B] = id === 'white' ? [0xcbd5e1, 0xe2e8f0] : id === 'black' ? [0x1f2937, 0x2b3544] : seatShades(club.hex, 0.35, 0.45);
  const [SEAT_UA, SEAT_UB] = id === 'white' ? [0x94a3b8, 0xa3b1c4] : id === 'black' ? [0x18202c, 0x222b38] : seatShades(club.hex, 0.55, 0.62);
  const CONC = cfg.conc, CONC_D = new THREE.Color(cfg.conc).lerp(new THREE.Color(0), 0.3).getHex(), ROOF = cfg.roofCol, STEEL = 0x94a3b8;
  const lineInfo = [];

  const toWorld = (cx, cz, ry, lx, lz) => [cx + lx * Math.cos(ry) + lz * Math.sin(ry), cz - lx * Math.sin(ry) + lz * Math.cos(ry)];
  function addFan(wx, y, wz, sec) {
    const col = shirtPalette[Math.floor(Math.random() * shirtPalette.length)];
    if (SG !== 'common') { fansBy[SG].pts.push(wx, y, wz, Math.random() * Math.PI * 2); fansBy[SG].cols.push(col); return; }
    crowdPts.push(wx, y, wz, Math.random() * Math.PI * 2);
    crowdCols.push(col);
    crowdSec.push(sec);
  }
  function tier(cx, cz, len, ry, o) {
    const { rows, rise, y0 = 0, dist0 = 0, seat = [SEAT_A, SEAT_B], fill = 0.88, secFn = () => 0, ground = y0 === 0 } = o;
    for (let r = 0; r < rows; r++) {
      const top = y0 + 0.6 + rise * r;
      const h = ground ? top : rise + 0.9;
      const [wx, wz] = toWorld(cx, cz, ry, 0, dist0 + r * DEPTH + DEPTH / 2);
      box(wx, top - h / 2, wz, len, h, DEPTH, ry, r % 2 ? seat[0] : seat[1]);
      for (let lx = -len / 2 + 0.45; lx < len / 2 - 0.4; lx += 0.72) {
        const sec = secFn(lx, r);
        if (Math.random() > (sec ? 0.98 : fill)) continue;
        const [fx, fz] = toWorld(cx, cz, ry, lx, dist0 + r * DEPTH + DEPTH * 0.45 + (Math.random() - 0.5) * 0.1);
        addFan(fx, top + 0.38, fz, sec);
      }
    }
    const topY = y0 + 0.6 + rise * rows;
    const backD = dist0 + rows * DEPTH;
    const wallH = topY + 2.4 - (ground ? 0 : y0 - 1.5);
    const [bx, bz] = toWorld(cx, cz, ry, 0, backD + 0.3);
    box(bx, topY + 2.4 - wallH / 2, bz, len, wallH, 0.6, ry, CONC_D);
    if (!ground) {
      const slabLen = Math.hypot(rows * DEPTH, rise * rows);
      const [sx, sz] = toWorld(cx, cz, ry, 0, dist0 + rows * DEPTH / 2);
      box(sx, y0 + rise * rows / 2 - 0.2, sz, len, 0.5, slabLen, ry, CONC, -Math.atan2(rise * rows, rows * DEPTH));
      lineInfo.push({ cx, cz, ry, len, dist0, y: y0 - 0.1, g: SG });
    }
    return { topY, backD };
  }
  function cornerTier(cx, cz, th0, th1, o) {
    const { rows, rise, y0 = 0, dist0 = 0, seat = [SEAT_A, SEAT_B], fill = 0.88, sec = 0, ground = y0 === 0 } = o;
    for (let r = 0; r < rows; r++) {
      const top = y0 + 0.6 + rise * r;
      const h = ground ? top : rise + 0.9;
      const R = dist0 + r * DEPTH + DEPTH / 2;
      const seg = Math.max(3, Math.ceil(((th1 - th0) * R) / 1.6));
      for (let i = 0; i < seg; i++) {
        const th = th0 + (th1 - th0) * (i + 0.5) / seg;
        const segLen = ((th1 - th0) * R) / seg + 0.12;
        box(cx + Math.sin(th) * R, top - h / 2, cz + Math.cos(th) * R, segLen, h, DEPTH, th, r % 2 ? seat[0] : seat[1]);
      }
      const n = Math.floor(((th1 - th0) * R) / 0.72);
      for (let i = 0; i < n; i++) {
        if (Math.random() > (sec ? 0.98 : fill)) continue;
        const th = th0 + (th1 - th0) * (i + 0.5) / n;
        const rr = R - DEPTH * 0.05;
        addFan(cx + Math.sin(th) * rr, top + 0.38, cz + Math.cos(th) * rr, sec);
      }
    }
    const topY = y0 + 0.6 + rise * rows, backR = dist0 + rows * DEPTH + 0.3;
    const seg = Math.ceil(((th1 - th0) * backR) / 2);
    for (let i = 0; i < seg; i++) {
      const th = th0 + (th1 - th0) * (i + 0.5) / seg;
      const wallH = topY + 2.4 - (ground ? 0 : y0 - 1.5);
      box(cx + Math.sin(th) * backR, topY + 2.4 - wallH / 2, cz + Math.cos(th) * backR, ((th1 - th0) * backR) / seg + 0.2, wallH, 0.6, th, CONC_D);
    }
    return { topY };
  }
  const roofLights = [];
  const lamps = cfg.lights === 'roof';
  function roofStraight(cx, cz, len, ry, y, d0, d1) {
    const [rx, rz] = toWorld(cx, cz, ry, 0, (d0 + d1) / 2);
    box(rx, y, rz, len, 0.35, d1 - d0, ry, ROOF, 0.06);
    const [fx, fz] = toWorld(cx, cz, ry, 0, d0);
    box(fx, y - 0.6, fz, len, 1.1, 0.5, ry, STEEL);
    if (lamps) for (let lx = -len / 2 + 3; lx < len / 2 - 2; lx += 5.5) {
      const [lx2, lz2] = toWorld(cx, cz, ry, lx, d0 + 0.2);
      roofLights.push([lx2, y - 1.3, lz2, ry, SG]);
    }
    for (let lx = -len / 2 + 2; lx <= len / 2 - 2; lx += 16) {
      const [px, pz] = toWorld(cx, cz, ry, lx, d1 - 0.3);
      box(px, y / 2, pz, 0.8, y, 0.8, ry, STEEL);
    }
  }
  function roofCorner(cx, cz, th0, th1, y, d0, d1) {
    const seg = 7;
    for (let i = 0; i < seg; i++) {
      const th = th0 + (th1 - th0) * (i + 0.5) / seg;
      const Rm = (d0 + d1) / 2;
      box(cx + Math.sin(th) * Rm, y, cz + Math.cos(th) * Rm, ((th1 - th0) * d1) / seg + 0.4, 0.35, d1 - d0, th, ROOF, 0.06);
      box(cx + Math.sin(th) * d0, y - 0.6, cz + Math.cos(th) * d0, ((th1 - th0) * d0) / seg + 0.3, 1.1, 0.5, th, STEEL);
      if (lamps && i % 2 === 0) roofLights.push([cx + Math.sin(th) * (d0 + 0.2), y - 1.3, cz + Math.cos(th) * (d0 + 0.2), th, SG]);
    }
  }

  const HW = FIELD_W / 2 + 7, HH = FIELD_H / 2 + 7; // 1층 앞줄 위치 (모든 구장 같음)
  const PI = Math.PI;
  const LOW = { rows: cfg.low, rise: cfg.lowRise };
  const lowTop = 0.6 + LOW.rise * LOW.rows, lowBack = LOW.rows * DEPTH;
  // 2층: 1층 위에 4.2m 띄우고 1층 뒤쪽 3.2m를 덮음 (예전 구장과 같은 비율)
  const UP = { rows: cfg.upRows, rise: cfg.upRise, y0: lowTop + 4.2, dist0: Math.max(4, lowBack - 3.2), seat: [SEAT_UA, SEAT_UB], fill: 0.8 };
  const upTop = UP.y0 + 0.6 + UP.rise * UP.rows, upBack = UP.dist0 + UP.rows * DEPTH;
  const SIDES = [
    { key: 'endL', cx: -HW, cz: 0, len: FIELD_H + 14, ry: -PI / 2, g: 'common', end: true, sec: () => 1 },          // 홈 서포터즈 (왼쪽 골대 뒤)
    { key: 'endR', cx: HW, cz: 0, len: FIELD_H + 14, ry: PI / 2, g: 'common', end: true, sec: lx => (lx > 6 ? 2 : 0) }, // 원정 서포터즈 (오른쪽 먼 쪽 절반)
    { key: 'far', cx: 0, cz: -HH, len: FIELD_W + 14, ry: PI, g: 'far', end: false, sec: () => 0 },
    { key: 'near', cx: 0, cz: HH, len: FIELD_W + 14, ry: 0, g: 'near', end: false, sec: () => 0 },
  ];
  const hasUp = sd => cfg.upRows > 0 && (cfg.up === 'all' || (cfg.up === 'sides' && !sd.end) || (cfg.up === 'main' && sd.key === 'far') || (cfg.up === 'ends' && sd.end));
  const hasRoof = sd => cfg.roof === 'full' || (cfg.roof === 'sides' && !sd.end) || (cfg.roof === 'main' && sd.key === 'far');
  const roofYOf = sd => (hasUp(sd) ? upTop : lowTop) + 4.5 + (cfg.roofUp || 0);
  const roofDOf = sd => (hasUp(sd) ? upBack : lowBack) + 1.5;
  let maxTop = 0;
  for (const sd of SIDES) {
    SG = sd.g;
    tier(sd.cx, sd.cz, sd.len, sd.ry, { ...LOW, secFn: sd.sec });
    if (hasUp(sd)) {
      tier(sd.cx, sd.cz, sd.len, sd.ry, UP);
      const [wx, wz] = toWorld(sd.cx, sd.cz, sd.ry, 0, lowBack + 0.6); // 1층 · 2층 사이 콘코스 벽
      box(wx, (lowTop + UP.y0) / 2, wz, sd.len, UP.y0 - lowTop + 2.5, 0.8, sd.ry, CONC);
    }
    const ry = roofYOf(sd);
    if (hasRoof(sd)) roofStraight(sd.cx, sd.cz, sd.len, sd.ry, ry, 3, roofDOf(sd));
    maxTop = Math.max(maxTop, hasRoof(sd) ? ry : (hasUp(sd) ? upTop : lowTop) + 2.4);
  }
  // 코너
  if (cfg.corners === 'curved') {
    for (const sd of SIDES.filter(x => !x.end)) {
      SG = sd.g;
      const zs = Math.sign(sd.cz);
      const cA = zs < 0 ? [[HW, PI / 2, PI], [-HW, PI, PI * 1.5]] : [[HW, 0, PI / 2], [-HW, PI * 1.5, PI * 2]];
      for (const [cx, t0, t1] of cA) {
        cornerTier(cx, sd.cz, t0, t1, cx < 0 && zs < 0 ? { ...LOW, sec: 1 } : LOW);
        if (hasUp(sd)) cornerTier(cx, sd.cz, t0, t1, UP);
        if (hasRoof(sd)) roofCorner(cx, sd.cz, t0, t1, roofYOf(sd), 3, roofDOf(sd));
      }
    }
  }
  SG = 'common';
  // 조명탑: 코너 4곳 (lights 'towers' 이거나 코너가 비었을 때) — 카메라 쪽 2개는 그쪽 관중석과 같이 투명해짐
  const towers = [];
  if (cfg.lights === 'towers' || cfg.corners === 'open') {
    const TH = Math.max(34, maxTop + 12);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      SG = sz < 0 ? 'far' : 'near';
      const tx = sx * (HW + 9), tz = sz * (HH + 9);
      box(tx, TH / 2, tz, 1.4, TH, 1.4, 0, STEEL);
      const ang = Math.atan2(-tx, -tz); // 경기장 가운데를 봄
      box(tx - Math.sin(ang) * 0.8, TH + 1.6, tz - Math.cos(ang) * 0.8, 7.5, 4.2, 0.6, ang, 0x334155, -0.35);
      towers.push([tx, TH + 1.6, tz, ang, SG]);
    }
    SG = 'common';
  }

  const holder = g => (g === 'common' ? stadiumRoot : standGroups[g]);
  for (const g of ['common', 'far', 'near']) {
    const boxes = boxesBy[g];
    if (!boxes.length) continue;
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), boxes.length);
    const d = new THREE.Object3D();
    d.rotation.order = 'YXZ';
    const c = new THREE.Color();
    boxes.forEach(([x, y, z, sx, sy, sz, ry, rx, color], i) => {
      d.position.set(x, y, z);
      d.rotation.set(rx, ry, 0);
      d.scale.set(sx, sy, sz);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      m.setColorAt(i, c.setHex(color));
    });
    m.receiveShadow = true;
    holder(g).add(m);
  }
  // 지붕 조명 · 조명탑 램프 (빛나는 판)
  for (const g of ['common', 'far', 'near']) {
    const L = roofLights.filter(r => r[4] === g);
    if (L.length) {
      const lm = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.9, 0.5), new THREE.MeshBasicMaterial({ color: 0xfffbe6 }), L.length);
      const d = new THREE.Object3D();
      L.forEach(([x, y, z, ry], i) => { d.position.set(x, y, z); d.rotation.set(-0.5, ry, 0, 'YXZ'); d.updateMatrix(); lm.setMatrixAt(i, d.matrix); });
      holder(g).add(lm);
    }
    const T = towers.filter(t => t[4] === g);
    for (const [x, y, z, ang] of T) {
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 3.6), new THREE.MeshBasicMaterial({ color: 0xfffbe6, side: THREE.DoubleSide }));
      lamp.position.set(x - Math.sin(ang) * 1.15, y, z - Math.cos(ang) * 1.15);
      lamp.rotation.set(-0.35, ang, 0, 'YXZ');
      holder(g).add(lamp);
    }
  }
  for (const g of ['far', 'near']) {
    const F = fansBy[g], n = F.cols.length;
    if (!n) continue;
    const fm = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.32, 1, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      crowdDummy.position.set(F.pts[i * 4], F.pts[i * 4 + 1], F.pts[i * 4 + 2]);
      crowdDummy.updateMatrix();
      fm.setMatrixAt(i, crowdDummy.matrix);
      fm.setColorAt(i, col.setHex(F.cols[i]));
    }
    standGroups[g].add(fm);
    crowdParts.push({ mesh: fm, base: new Float32Array(F.pts) });
  }
  const ribbonCanvas = makeAdTexture();
  for (const L of lineInfo) {
    const t = srgb(new THREE.CanvasTexture(ribbonCanvas));
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(L.len / 24, 1);
    stadiumAnim.ribbons.push(t);
    const rb = new THREE.Mesh(new THREE.PlaneGeometry(L.len, 1.3), new THREE.MeshBasicMaterial({ map: t }));
    const [rx, rz] = toWorld(L.cx, L.cz, L.ry, 0, L.dist0 - 0.05);
    rb.position.set(rx, L.y, rz);
    rb.rotation.y = L.ry + Math.PI;
    holder(L.g || 'common').add(rb);
  }

  const n = crowdCols.length;
  crowdBase = new Float32Array(crowdPts);
  crowdSection = Uint8Array.from(crowdSec);
  crowdMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.32, 1, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    crowdDummy.position.set(crowdBase[i * 4], crowdBase[i * 4 + 1], crowdBase[i * 4 + 2]);
    crowdDummy.updateMatrix();
    crowdMesh.setMatrixAt(i, crowdDummy.matrix);
    crowdMesh.setColorAt(i, col.setHex(crowdCols[i]));
  }
  crowdMesh.instanceMatrix.needsUpdate = true;
  stadiumRoot.add(crowdMesh);
  crowdParts.unshift({ mesh: crowdMesh, base: crowdBase });

  // 서포터즈 깃발 (홈: 왼쪽 골대 뒤 · 원정: 오른쪽 먼 쪽)
  const flagGeoS = new THREE.PlaneGeometry(1.6, 1.0);
  const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 2.4, 5);
  const addFlag = (x, y, z, home) => {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 });
    const pole = new THREE.Mesh(poleGeo, postMat);
    pole.position.set(x, y + 1.2, z);
    const f = new THREE.Mesh(flagGeoS, mat);
    f.position.set(x, y + 1.9, z + 0.8);
    stadiumRoot.add(pole, f);
    stadiumAnim.flags.push({ mesh: f, mat, home, ph: Math.random() * 6, x, z });
  };
  const maxR = Math.min(8, LOW.rows - 2);
  for (let i = 0; i < 16; i++) {
    const z = -FIELD_H / 2 - 4 + i * ((FIELD_H + 8) / 15);
    const r = 2 + (i % 3) * Math.floor(maxR / 2 - 1);
    addFlag(-HW - r * DEPTH - 0.4, 0.6 + LOW.rise * r + 0.5, z, true);
  }
  for (let i = 0; i < 6; i++) {
    const z = -FIELD_H / 2 - 4 + i * 5.5;
    const r = 2 + (i % 3) * Math.floor(maxR / 2 - 1);
    addFlag(HW + r * DEPTH + 0.4, 0.6 + LOW.rise * r + 0.5, z, false);
  }
  // 홈 서포터즈 대형 걸개(티포): 2층이 있으면 2층 펜스 아래, 없으면 1층 뒷벽
  {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 160;
    const t = srgb(new THREE.CanvasTexture(c));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 5.5), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
    if (hasUp(SIDES[0])) m.position.set(-HW - UP.dist0 + 0.2, UP.y0 - 3.2, 0);
    else m.position.set(-HW - lowBack + 0.05, lowTop - 0.35, 0);
    m.rotation.y = Math.PI / 2;
    stadiumRoot.add(m);
    stadiumAnim.tifo = { c, t };
  }
  // 전광판 2개: 먼 쪽 양 코너 위 (지붕이 없으면 긴 다리로 섬)
  const far = SIDES[2], boardY = (hasRoof(far) ? roofYOf(far) : maxTop) + 6.5;
  for (const sx of [-1, 1]) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 400;
    const t = srgb(new THREE.CanvasTexture(c));
    const grp = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(23, 10, 1.2), new THREE.MeshStandardMaterial({ color: 0x0b1120, roughness: 0.5 }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(21.6, 8.6), new THREE.MeshBasicMaterial({ map: t }));
    scr.position.z = 0.62;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(14, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: 0x64748b }));
    legs.position.y = -5.4;
    grp.add(frame, scr, legs);
    const legH = hasRoof(far) ? 4 : boardY - 5;
    for (const lx of [-6, 6]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, legH, 0.6), new THREE.MeshStandardMaterial({ color: 0x64748b }));
      leg.position.set(lx, -5 - legH / 2, 0);
      grp.add(leg);
    }
    grp.position.set(sx * (HW + 11), boardY, -(HH + 11));
    grp.lookAt(0, 6, 0);
    stadiumRoot.add(grp);
    stadiumAnim.boards.push({ c, t });
  }
  // 구장 이름 간판: 본부석(먼 쪽) 뒤 위
  {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
    const g = c.getContext && c.getContext('2d');
    if (g) {
      g.fillStyle = '#0b1120'; g.fillRect(0, 0, 1024, 128);
      g.fillStyle = club.css; g.fillRect(0, 112, 1024, 16); g.fillRect(0, 0, 1024, 8);
      g.fillStyle = '#fff'; g.font = '900 78px Pretendard, "Segoe UI", "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(cfg.name, 512, 62);
    }
    const signY = (hasRoof(far) ? roofYOf(far) + 4.4 : (hasUp(far) ? upTop : lowTop) + 4.4);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(36, 4.5), new THREE.MeshBasicMaterial({ map: srgb(new THREE.CanvasTexture(c)), side: THREE.DoubleSide }));
    sign.position.set(0, signY, -HH - (hasUp(far) ? upBack : lowBack) * 0.55);
    standGroups.far.add(sign);
  }
}


/** 경기 시작 때: 서포터즈석·깃발·걸개를 두 팀 색으로 */
function paintStadium(homeHex, awayHex, ownerMine = true) {
  if (crowdMesh && crowdSection) {
    const c = new THREE.Color();
    for (let i = 0; i < crowdSection.length; i++) {
      const sec = crowdSection[i];
      if (!sec) continue;
      const r = Math.random();
      const hex = r < 0.72 ? (sec === 1 ? homeHex : awayHex) : r < 0.9 ? 0xf8fafc : 0x111827;
      crowdMesh.setColorAt(i, c.setHex(hex));
    }
    if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  }
  for (const f of stadiumAnim.flags) f.mat.color.setHex(f.home ? homeHex : awayHex);
  const T = stadiumAnim.tifo;
  if (T && T.c.getContext) {
    const g = T.c.getContext('2d');
    if (g) {
      const css = '#' + homeHex.toString(16).padStart(6, '0');
      for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? css : '#0b1120'; g.fillRect(i * 64, 0, 64, 160); }
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 30, 1024, 100);
      g.fillStyle = '#fff';
      g.font = '900 72px Pretendard, "Segoe UI", "Malgun Gothic", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`${teamName(ownerMine).replace(/ \(.*\)$/, '')} ULTRAS`, 512, 82);
      T.t.needsUpdate = true;
    }
  }
  stadiumAnim.lastBoard = '';
}

/** 매 프레임: LED 리본 흐름 · 깃발 펄럭임 · 전광판 갱신 */
function updateStadium(now) {
  for (const t of stadiumAnim.ribbons) t.offset.x = (now / 9000) % 1;
  const cheer = 1 + crowdExcite * 1.5;
  for (const f of stadiumAnim.flags) {
    f.mesh.rotation.y = Math.sin(now / 260 * cheer + f.ph) * 0.45;
    f.mesh.rotation.z = Math.sin(now / 410 + f.ph) * 0.08;
  }
  if (!stadiumAnim.boards.length || now - stadiumAnim.boardT < 250) return;
  stadiumAnim.boardT = now;
  const menus = inMenus();
  const home = menus ? 'APEX' : teamName(true), away = menus ? 'FOOTBALL' : teamName(false).replace(/ \(.*\)$/, '');
  const mm = Math.floor(matchMinute);
  const line1 = menus ? 'WELCOME' : ctMode ? 'TUTORIAL' : fkMode ? `FREE KICK ${fkState.goals}/${fkState.tries}`
    : inPens && penState ? `PK ${penState.blueGoals} : ${penState.redGoals}` : `${mm}'`;
  const key = `${home}|${away}|${score[0]}|${score[1]}|${line1}|${phase === 'goal_pause' || phase === 'replay' ? 'G' : ''}`;
  if (key === stadiumAnim.lastBoard) return;
  stadiumAnim.lastBoard = key;
  const goalFlash = !menus && (phase === 'goal_pause' || (phase === 'replay' && replay?.kind === 'goal'));
  const hc = colorById(userSetup.colorId || 'blue').css, ac = colorById(userSetup.oppColorId || 'red').css;
  for (const b of stadiumAnim.boards) {
    const g = b.c.getContext && b.c.getContext('2d');
    if (!g) continue;
    const W = 1024, H = 400;
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0b1730'); bg.addColorStop(1, '#030712');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = '#facc15'; g.fillRect(0, 0, W, 54);
    g.fillStyle = '#0b1120'; g.font = '900 34px Pretendard, "Segoe UI", "Malgun Gothic", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(menus ? `APEX FOOTBALL · ${stadiumOf(stadiumId).name}` : `${compName()} · ${stadiumOf(stadiumId).name}`, W / 2, 28);
    if (goalFlash) {
      g.fillStyle = '#facc15'; g.font = '900 170px Pretendard, "Segoe UI", sans-serif';
      g.fillText('GOAL!', W / 2, 200);
      g.fillStyle = '#fff'; g.font = '800 52px Pretendard, "Segoe UI", "Malgun Gothic", sans-serif';
      g.fillText(`${score[0]} - ${score[1]}`, W / 2, 330);
    } else {
      const nameFit = (t) => (t.length > 11 ? t.slice(0, 10) + '…' : t);
      g.fillStyle = hc; g.fillRect(40, 92, 16, 150);
      g.fillStyle = ac; g.fillRect(W - 56, 92, 16, 150);
      g.fillStyle = '#fff'; g.font = '800 46px Pretendard, "Segoe UI", "Malgun Gothic", sans-serif';
      g.textAlign = 'left'; g.fillText(nameFit(home), 74, 130);
      g.textAlign = 'right'; g.fillText(nameFit(away), W - 74, 130);
      g.textAlign = 'center';
      if (!menus) { g.font = '900 120px Pretendard, "Segoe UI", sans-serif'; g.fillText(`${score[0]}  :  ${score[1]}`, W / 2, 230); }
      g.fillStyle = '#22d3ee'; g.font = '800 58px Pretendard, "Segoe UI", "Malgun Gothic", sans-serif';
      g.fillText(line1, W / 2, 335);
    }
    b.t.needsUpdate = true;
  }
}

function setCrowdStanding(standing) {
  crowdExcite = standing ? 1 : 0;
  if (!standing) updateCrowd(0, true);
}

function updateCrowd(t, force = false) {
  if (!crowdMesh || (!force && crowdExcite <= 0)) return;
  for (const C of crowdParts) {
    if (!C.mesh.visible || (C.mesh.parent && !C.mesh.parent.visible)) continue;
    const base = C.base, n = base.length / 4;
    for (let i = 0; i < n; i++) {
      const ph = base[i * 4 + 3];
      const jump = crowdExcite > 0 ? 0.25 + Math.abs(Math.sin(t * 0.012 + ph)) * 0.5 * crowdExcite : 0;
      crowdDummy.position.set(base[i * 4], base[i * 4 + 1] + jump, base[i * 4 + 2]);
      crowdDummy.updateMatrix();
      C.mesh.setMatrixAt(i, crowdDummy.matrix);
    }
    C.mesh.instanceMatrix.needsUpdate = true;
  }
}

function clearCelebrations() {
  setCrowdStanding(false);
}
