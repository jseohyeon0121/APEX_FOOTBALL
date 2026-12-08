// APEX FOOTBALL — 04_ball_state.js
// 축구공 텍스처 · 공 · 심판 · 경기 상태 · 팀/스탯 커스텀 · 리그 표지
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 축구공 텍스처: 깎은 정이십면체(오각형 12 · 육각형 20) + 이음새 =====
function makeSoccerBallTextures() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const b = document.createElement('canvas'); b.width = W; b.height = H;
  const g = c.getContext && c.getContext('2d'), gb = b.getContext && b.getContext('2d');
  if (!g || typeof ImageData === 'undefined' || !g.createImageData) return null;
  const P = (1 + Math.sqrt(5)) / 2, iP = 1 / P;
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  const pent = [], hex = [];
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    pent.push(norm([0, s1, s2 * P]), norm([s1, s2 * P, 0]), norm([s2 * P, 0, s1]));
    hex.push(norm([0, s1 * P, s2 * iP]), norm([s1 * iP, 0, s2 * P]), norm([s2 * P, s1 * iP, 0]));
    for (const s3 of [-1, 1]) hex.push(norm([s1, s2, s3]));
  }
  const centers = pent.map(v => [v[0] / 2.32744, v[1] / 2.32744, v[2] / 2.32744, 1]).concat(hex.map(v => [v[0] / 2.26728, v[1] / 2.26728, v[2] / 2.26728, 0]));
  const img = g.createImageData(W, H), bimg = gb.createImageData(W, H);
  const d = img.data, bd = bimg.data;
  for (let y = 0; y < H; y++) {
    const th = (y + 0.5) / H * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let x = 0; x < W; x++) {
      const ph = (x + 0.5) / W * Math.PI * 2;
      const dx = -Math.cos(ph) * st, dy = ct, dz = Math.sin(ph) * st;
      let m1 = -2, m2 = -2, isP = 0;
      for (const cc of centers) {
        const dd = dx * cc[0] + dy * cc[1] + dz * cc[2];
        if (dd > m1) { m2 = m1; m1 = dd; isP = cc[3]; } else if (dd > m2) m2 = dd;
      }
      const edge = m1 - m2; // 0 = 이음새
      const seam = Math.min(1, edge / 0.0075);
      const shade = 0.88 + 0.12 * Math.min(1, edge / 0.05); // 패널이 살짝 볼록
      let r, gg, bl;
      if (isP) { r = 22; gg = 26; bl = 38; } else { r = 246; gg = 247; bl = 250; }
      const sCol = isP ? 40 : 150;
      r = (r * shade) * seam + sCol * (1 - seam); gg = (gg * shade) * seam + sCol * (1 - seam); bl = (bl * shade) * seam + (sCol + 8) * (1 - seam);
      const i = (y * W + x) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = bl; d[i + 3] = 255;
      const bv = 255 * (0.35 + 0.65 * seam);
      bd[i] = bd[i + 1] = bd[i + 2] = bv; bd[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0); gb.putImageData(bimg, 0, 0);
  const map = srgb(new THREE.CanvasTexture(c));
  map.anisotropy = 4;
  return { map, bump: new THREE.CanvasTexture(b) };
}

// ===== 공 =====
function makeBallTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#111827';
  const spots = [[32, 30], [96, 30], [160, 30], [224, 30], [0, 78], [64, 78], [128, 78], [192, 78], [256, 78], [48, 118], [176, 118], [112, 6]];
  for (const [x, y] of spots) {
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(x + Math.cos(a) * 15, y + Math.sin(a) * 13);
    }
    g.closePath();
    g.fill();
  }
  return srgb(new THREE.CanvasTexture(c));
}
const _ballTex = makeSoccerBallTextures();
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_R, 40, 28),
  _ballTex
    ? new THREE.MeshStandardMaterial({ map: _ballTex.map, bumpMap: _ballTex.bump, bumpScale: 0.004, roughness: 0.32, metalness: 0.02 })
    : new THREE.MeshStandardMaterial({ map: makeBallTexture(), roughness: 0.4 })
);
ballMesh.castShadow = true;
scene.add(ballMesh);

// 공 바로 아래 그림자 (뜬 공 높이 판단용)
const ballShadow = new THREE.Mesh(
  new THREE.CircleGeometry(BALL_R * 1.1, 20),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })
);
ballShadow.rotation.x = -Math.PI / 2;
ballShadow.position.y = 0.03;
scene.add(ballShadow);
// ----- 슛 꼬리선 (겉모습만): 비스듬한 카메라에서도 공이 곧게 가는 게 보이게 · 공중 선(흰색) + 바닥 그림자 선(어두운색) -----
const SHOT_TRAIL = { n: 18, air: 0.42, ground: 0.5, shadow: 0.62 }; // 점 개수(그릴 때마다 1점) · 공중 선 · 바닥 선 진하기 · 슛 중 그림자 진하기
const shotTrail = (() => {
  const mk = (color, op) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SHOT_TRAIL.n * 3), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); l.frustumCulled = false; l.visible = false; scene.add(l); return l; };
  return { air: mk(0xffffff, SHOT_TRAIL.air), ground: mk(0x0b1a0b, SHOT_TRAIL.ground), pts: [] };
})();
function updateShotTrail(x, y, z) {
  const T = shotTrail, on = ball.lastShot && !ball.owner && !ball.holdByGk && (phase === 'play' || phase === 'goal_pause');
  if (!on) { if (T.pts.length) { T.pts.length = 0; T.air.visible = T.ground.visible = false; } return; }
  const last = T.pts[T.pts.length - 1];
  if (!last || Math.hypot(last[0] - x, last[2] - z) > 0.05) { T.pts.push([x, y, z]); if (T.pts.length > SHOT_TRAIL.n) T.pts.shift(); }
  if (T.pts.length < 2) return;
  for (const [line, gy] of [[T.air, null], [T.ground, 0.04]]) {
    const a = line.geometry.attributes.position.array;
    T.pts.forEach((q, i) => { a[i * 3] = q[0]; a[i * 3 + 1] = gy ?? q[1]; a[i * 3 + 2] = q[2]; });
    line.geometry.setDrawRange(0, T.pts.length); line.geometry.attributes.position.needsUpdate = true; line.visible = true;
  }
}
const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();

const dirArrow = new THREE.Group();
const dirHead = new THREE.Mesh(
  new THREE.ConeGeometry(0.16, 0.46, 3),
  new THREE.MeshBasicMaterial({ color: 0xffe566 })
);
dirHead.rotation.x = Math.PI / 2;
dirHead.position.set(0, 0.08, 1.2);
dirArrow.add(dirHead);
dirArrow.visible = false;
scene.add(dirArrow);

// 세트피스 궤적 미리보기 (마그누스 효과까지 반영된 실제 경로)
const TRAJ_N = 160;
const trajGeo = new THREE.BufferGeometry();
trajGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAJ_N * 3), 3));
const kickGuide = new THREE.Line(trajGeo, new THREE.LineDashedMaterial({ color: 0x7dd3fc, dashSize: 0.5, gapSize: 0.3 }));
kickGuide.frustumCulled = false;
kickGuide.visible = false;
scene.add(kickGuide);

// 띄운 공(로빙 · 크로스 · 코너 등) 낙하지점 표시
const landMarker = new THREE.Group();
{
  const mk = (r0, r1, op) => new THREE.Mesh(new THREE.RingGeometry(r0, r1, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
  const outer = mk(0.62, 0.8, 0.9), inner = mk(0, 0.16, 0.95);
  outer.rotation.x = inner.rotation.x = -Math.PI / 2;
  landMarker.add(outer, inner);
  landMarker.userData.outer = outer;
}
landMarker.visible = false;
scene.add(landMarker);
function updateLandMarker() {
  const v = ball.loftMark && !ball.owner && !ball.holdByGk && !ball.lastShot && (phase === 'play' || phase === 'goal_pause') ? predictLanding() : null;
  if (!v) { landMarker.visible = false; if (ball.loftMark && (ball.owner || ball.holdByGk || ball.y <= BALL_R + 0.3)) ball.loftMark = false; return; }
  landMarker.visible = true;
  landMarker.position.set(clamp(v.x, -FIELD_W / 2 - 3, FIELD_W / 2 + 3), 0.06, v.z);
  const k = 1 + Math.sin(simFrame * 0.25) * 0.12; // 살짝 맥박처럼
  landMarker.userData.outer.scale.set(k, k, 1);
}

const penAim = new THREE.Group();
{
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.34, 28), mat);
  const h = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.06), mat);
  const v = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.5), mat);
  penAim.add(ring, h, v);
  penAim.renderOrder = 20;
}
penAim.visible = false;
scene.add(penAim);

const kickAimRing = new THREE.Mesh(
  new THREE.RingGeometry(0.45, 0.65, 28),
  new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
);
kickAimRing.rotation.x = -Math.PI / 2;
kickAimRing.visible = false;
scene.add(kickAimRing);

const kickCone = new THREE.Mesh(
  new THREE.BufferGeometry(),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
);
kickCone.visible = false;
scene.add(kickCone);

function setKickCone(fromX, fromZ, dirX, dirZ, len, spread = 0.16) {
  const [dx, dz] = norm2(dirX, dirZ);
  const px = -dz;
  const pz = dx;
  const tipW = Math.max(0.8, len * spread);
  const verts = new Float32Array([
    fromX, 0.05, fromZ,
    fromX + dx * len + px * tipW, 0.05, fromZ + dz * len + pz * tipW,
    fromX + dx * len - px * tipW, 0.05, fromZ + dz * len - pz * tipW,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setIndex([0, 1, 2]);
  kickCone.geometry.dispose();
  kickCone.geometry = geo;
}

function syncSetpieceUi() {
  const aimed = phase === 'setpiece' && setpiece &&
    (setpiece.type === 'corner' || setpiece.type === 'freekick') && setpiece.teamBlue;
  if (!setpieceUi) return;
  if (!aimed) {
    setpieceUi.classList.remove('show');
    const dl = $('goal-dist');
    if (dl) dl.style.display = 'none';
    return;
  }
  setpieceUi.classList.add('show');
  const kk = SET_KICKS[setKickIdx];
  if (setpieceKickType) setpieceKickType.textContent = `${kk.name} — ${kk.desc}`;
  const info = $('setpiece-info');
  const tk = setpiece.taker;
  if (info && tk) {
    const goalDist = Math.hypot(FIELD_W / 2 - ball.x, ball.z).toFixed(1);
    const st = k => Math.round(statMul(tk, k) * 100);
    const key = `${kk.id}|${tk.num}|${goalDist}|${Math.round(setLoft * 10)}|${charge.action}`;
    if (info.dataset.k !== key) {
      info.dataset.k = key;
      const loftTxt = setLoft > 0.15 ? `높게 +${Math.round(setLoft * 100)}` : setLoft < -0.15 ? `낮게 ${Math.round(setLoft * 100)}` : '보통';
      info.innerHTML = `
        <div class="sp-row"><span>키커</span><b>${tk.num}번 ${tk.label} · 프리킥 능력 ${fkRating(tk)}</b></div>
        <div class="sp-row"><span>능력치</span><b>프리킥 ${st('freekick')} · 커브 ${st('curve')} · 슛파워 ${st('shotPower')}</b></div>
        <div class="sp-row"><span>골문까지</span><b>${goalDist}m</b></div>
        <div class="sp-row"><span>높이</span><b>${loftTxt}</b></div>
        <div class="sp-keys"><kbd>C</kbd> 킥 종류 · <kbd>↑</kbd><kbd>↓</kbd> 높이 · <kbd>←</kbd><kbd>→</kbd> 조준 · <kbd>Tab</kbd> 키커 변경<br><kbd>D</kbd> 슛 · <kbd>A</kbd> 띄워 차기 · <kbd>S</kbd> 짧은 패스</div>`;
    }
  }
  // 골대 위 거리 표시 (화면 좌표로 변환)
  const dl = $('goal-dist');
  if (dl && camera && camera.position) {
    const v = new THREE.Vector3(FIELD_W / 2, GOAL_H + 1.6, 0);
    if (v.project) {
      v.project(camera);
      if (typeof v.x === 'number' && v.z < 1) {
        dl.style.display = 'grid';
        dl.style.left = `${(v.x * 0.5 + 0.5) * viewW()}px`;
        dl.style.top = `${(-v.y * 0.5 + 0.5) * viewH()}px`;
        dl.textContent = `${Math.hypot(FIELD_W / 2 - ball.x, ball.z).toFixed(1)}m`;
      }
    }
  }
  if (setpiecePowerFill) {
    setpiecePowerFill.style.width = `${Math.round((charge.action ? charge.power : 0) * 100)}%`;
  }
}

// ===== 심판 =====
function createReferee() {
  // 심판: 노란 상의 · 검정 칼라/소매 · 검정 반바지 · 검정 양말/축구화 (선수와 같은 사람 모델)
  const shirt = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const black = solidMat(0x111111, 0.6);
  const skin = solidMat(0xe0ac69, 0.7);
  const hairMat = solidMat(0x2b1a10, 0.9);
  if (GLB) { // 새 3D 모델: 노란 상의 · 검정 칼라/소매 끝동 · 반바지 · 양말 (등번호 없음)
    const H = buildGlbHuman({ kit: { shirt: 0xfacc15, collar: 0x111111, cuff: 0x111111, shorts: 0x111111, socks: 0x111111, band: 0x111111 },
      skin: 0xe0ac69, hands: 0xe0ac69, hair: 0x2b1a10, hairStyle: 'hair_buzzed', num: 0 });
    const whistle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.05), solidMat(0xcbd5e1, 0.3));
    whistle.position.set(0.05, 0.1, 0.17); // 가슴 앞 (새 모델 가슴 뼈 기준 · 임의로 정한 자리)
    H.glb.chestA.add(whistle);
    const { group, rig, legL, legR, armL, armR } = H;
    Object.assign(group.userData, { rig, legL, legR, armL, armR, bones: H.bones, glb: H.glb, handL: H.handL, handR: H.handR });
    scene.add(group);
    return { x: 0, z: 8, vx: 0, vz: 0, mesh: group, shirt, foulTimer: 0, num: 0, isReferee: true };
  }
  const H = buildHuman([shirt, black, black, skin, hairMat, bootMat, gloveMat, black], false, null);
  // 목에 건 호루라기
  const whistle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.05), solidMat(0xcbd5e1, 0.3));
  whistle.position.set(0.05, 0.1, 0.13);
  H.bones.chest.add(whistle);
  const { group, rig, legL, legR, armL, armR } = H;
  Object.assign(group.userData, { rig, legL, legR, armL, armR, bones: H.bones });
  scene.add(group);
  return { x: 0, z: 8, vx: 0, vz: 0, mesh: group, shirt, foulTimer: 0, num: 0, isReferee: true };
}
const referee = createReferee();

// ===== 상태 =====
const keys = {};
let paused = false;
/** Esc 일시정지 */
function canPause() { return !inMenus() && phase !== 'ended' && phase !== 'intro' && phase !== 'pen_order'; }
function setPaused(on) {
  paused = on;
  if (on) pshot = null;
  const el = $('pause');
  if (!el) return;
  el.classList.toggle('show', on);
  if (on) {
    $('pause-main').style.display = 'block';
    $('pause-confirm').style.display = 'none';
    const mm = Math.floor(matchMinute);
    $('pause-sub').textContent = ctMode ? '조작 튜토리얼' : fkMode ? `프리킥 연습 · ${fkState.goals}/${fkState.tries}`
      : inPens && penState ? `승부차기 ${penState.blueGoals} : ${penState.redGoals}`
      : `${teamName(true)} ${score[0]} : ${score[1]} · ${mm}'`;
    $('btn-abort').textContent = ctMode ? '튜토리얼 끝내기' : fkMode ? '연습 끝내기' : '경기 중단하기';
  } else {
    for (const k in keys) keys[k] = false; // 누르고 있던 키 초기화
    charge = { action: null, power: 0 };
  }
}
function abortMatch() {
  setPaused(false);
  celeb = null; replay = null; penRun = null; fkRun = null; fkCam = null; setpiece = null; spIntro = null;
  clearCelebrations();
  setCrowdStanding(false);
  replayBadge.classList.remove('show');
  replayBadge.textContent = 'REPLAY';
  setpieceHint.style.display = 'none';
  if (setpieceUi) setpieceUi.classList.remove('show');
  $('cine')?.classList.remove('show');
  $('pen-order')?.classList.remove('show');
  penOrderUi = null;
  setMatchHudVisible(true);
  if (apcOpp) { inPens = false; const lg = apcOpp.kind === 'league'; $('lineup')?.classList.remove('show'); $('prematch-hint')?.classList.remove('show'); if (lg) openLeagueSelect(); else openApc(); return; }
  exitToLobby();
}
let charge = { action: null, power: 0 };
let kickCooldown = 0;
let switchLock = 0;
let pendingReceiver = null;
let score = [0, 0];
let matchMinute = 0;
let aiDebug = false;
let thirdPersonCam = false;
let fkCam = null; // 프리킥 찬 뒤 고정 카메라
let fkRun = null;  // 프리킥 도움닫기
let runRec = -1, runKickRec = -2; // 도움닫기 시작 녹화 위치 / 그 킥의 녹화 위치
let setAimX = 1;
let setAimZ = 0;
let setAimYaw = 0;
const aimHold = { yaw: 0, loft: 0 };
// 세트피스 킥 종류 (C로 변경) · 높이 (↑↓)
const SET_KICKS = [
  { id: 'inside', name: '인사이드 커브 킥', desc: '안쪽으로 휘어 들어감' },
  { id: 'outside', name: '아웃사이드 킥', desc: '바깥쪽으로 휘어 나감' },
  { id: 'knuckle', name: '무회전 킥', desc: '회전 없이 흔들리며 빠르게' },
  { id: 'drop', name: '드롭 킥', desc: '높게 떠서 뚝 떨어짐' },
];
let setKickIdx = 0;
let setLoft = 0; // -1 ~ 1
let penAimZ = 0;  // 페널티킥 조준 (골문 좌우 위치)
let simTime = 0;

// ===== 팀/스탯 커스텀 =====
const STAT_BASE = 90; // (STAT_REF는 파일 맨 위 이동 속도 블록)

/** roles: 'all' | 'outfield' | 'gk' */
const STAT_DEFS = [
  { key: 'speed', label: '속도', group: '공통', roles: 'all' },
  { key: 'accel', label: '가속도', group: '공통', roles: 'all' },
  { key: 'staminaRegen', label: '체력 회복', group: '공통', roles: 'all' },
  { key: 'pass', label: '패스', group: '필드', roles: 'outfield' },
  { key: 'shortPass', label: '짧은 패스', group: '필드', roles: 'outfield' },
  { key: 'longPass', label: '긴 패스', group: '필드', roles: 'outfield' },
  { key: 'crossing', label: '크로스', group: '필드', roles: 'outfield' },
  { key: 'vision', label: '시야', group: '필드', roles: 'outfield' },
  { key: 'shotPower', label: '슛 파워', group: '필드', roles: 'outfield' },
  { key: 'finishing', label: '골 결정력', group: '필드', roles: 'outfield' },
  { key: 'penalty', label: '페널티 킥', group: '필드', roles: 'outfield' },
  { key: 'freekick', label: '프리킥', group: '필드', roles: 'outfield' },
  { key: 'curve', label: '커브', group: '필드', roles: 'outfield' },
  { key: 'dribbling', label: '드리블', group: '필드', roles: 'outfield' },
  { key: 'defense', label: '수비', group: '필드', roles: 'outfield' },
  { key: 'positioning', label: '위치선정', group: '필드', roles: 'outfield' },
  { key: 'heading', label: '헤딩', group: '필드', roles: 'outfield' },
  { key: 'volleys', label: '발리슛', group: '필드', roles: 'outfield' },
  { key: 'reaction', label: '반응속도', group: '키퍼', roles: 'gk' },
  { key: 'gkPositioning', label: '위치선정', group: '키퍼', roles: 'gk' },
  { key: 'diving', label: '다이빙', group: '키퍼', roles: 'gk' },
  { key: 'handling', label: '핸들링', group: '키퍼', roles: 'gk' },
  { key: 'gkKicking', label: '골킥', group: '키퍼', roles: 'gk' },
];

const TEAM_COLORS = [
  { id: 'blue', name: '블루', hex: 0x2563eb, css: '#2563eb' },
  { id: 'red', name: '레드', hex: 0xdc2626, css: '#dc2626' },
  { id: 'white', name: '화이트', hex: 0xe8eef7, css: '#e8eef7' },
  { id: 'black', name: '블랙', hex: 0x1e293b, css: '#1e293b' },
  { id: 'green', name: '그린', hex: 0x16a34a, css: '#16a34a' },
  { id: 'orange', name: '오렌지', hex: 0xea580c, css: '#ea580c' },
  { id: 'yellow', name: '옐로', hex: 0xca8a04, css: '#ca8a04' },
  { id: 'cyan', name: '시안', hex: 0x0891b2, css: '#0891b2' },
];
// 키퍼 유니폼은 양 팀 필드 선수와 겹치지 않는 색에서 고름 (규칙)
const GK_KITS = [0x84cc16, 0xf472b6, 0x8b5cf6, 0xfde047, 0x14b8a6, 0x9ca3af];

// 리그: 상대 AI 기본 능력치와 판단력(iq, 1 = 가장 똑똑함)
// 리그: 상대 구단 선수들의 강화 단계(enh) · 훈련 레벨(tr) · AI 판단력(iq) — 올라갈수록 팀 평균 오버롤이 높아짐
// 아마추어(1강 · 훈련 0) ~ APL(10강 · 훈련 10) 사이에서 팀 평균 오버롤이 고르게 오르도록 고른 조합 (약 65 → 94, 단계마다 약 +2.6)
const LEAGUES = [
  { id: 'amateur', tier: 'amateur', name: '아마추어', enh: 1, tr: 0 },
  { id: 'semi3', tier: 'semi', n: 3, name: '세미프로 3부', enh: 2, tr: 8 },
  { id: 'semi2', tier: 'semi', n: 2, name: '세미프로 2부', enh: 4, tr: 1 },
  { id: 'semi1', tier: 'semi', n: 1, name: '세미프로 1부', enh: 5, tr: 0 },
  { id: 'pro3', tier: 'pro', n: 3, name: '프로 3부', enh: 6, tr: 0 },
  { id: 'pro2', tier: 'pro', n: 2, name: '프로 2부', enh: 6, tr: 10 },
  { id: 'pro1', tier: 'pro', n: 1, name: '프로 1부', enh: 7, tr: 9 },
  { id: 'master3', tier: 'master', n: 3, name: '마스터 3부', enh: 8, tr: 2 },
  { id: 'master2', tier: 'master', n: 2, name: '마스터 2부', enh: 9, tr: 0 },
  { id: 'master1', tier: 'master', n: 1, name: '마스터 1부', enh: 9, tr: 8 },
  { id: 'challenger', tier: 'challenger', name: '챌린저', enh: 10, tr: 0 },
  { id: 'apl', tier: 'apl', name: 'Apex Premier League', short: 'APL', enh: 10, tr: 10 },
];
// AI 판단력(iq): 아마추어 0.15 → APL 1 (고르게)
LEAGUES.forEach((lg, i) => { lg.iq = Math.round((0.15 + 0.85 * i / (LEAGUES.length - 1)) * 100) / 100; });
// 리그 보상 배율: 아마추어 1배 → APL 4배
const LEAGUE_MULT = LEAGUES.map((_, i) => Math.round(Math.pow(4, i / (LEAGUES.length - 1)) * 100) / 100);

// ===== 리그 표지 (SVG) — 아마추어: 동 원형 A · 세미프로: 은 삼각형 · 프로: 금 사각형 · 마스터: 에메랄드 오각형 · 챌린저: 다이아 육각형 · APL: 검정+금 왕관 =====
const LG_TIER = {
  amateur: { c: ['#ffd7b0', '#c9773a', '#6e3510'], shape: 'circle' },
  semi: { c: ['#ffffff', '#a8b4c4', '#3f4b5c'], shape: 'tri' },
  pro: { c: ['#fff3b0', '#f5a623', '#8a4b00'], shape: 'sq' },
  master: { c: ['#c9ffe9', '#19c48a', '#04553b'], shape: 'pent' },
  challenger: { c: ['#f0fdff', '#6fe3f5', '#1c6f8a'], shape: 'hex' },
  apl: { c: ['#fde68a', '#d4a017', '#1a1406'], shape: 'hex' },
};
const LG_SHAPES = {
  circle: null,
  tri: [[6, 14], [94, 14], [50, 94]],
  sq: [[16, 12], [90, 18], [84, 92], [10, 86]],
  pent: [[50.0, 8.0], [93.7, 39.8], [77.0, 91.2], [23.0, 91.2], [6.3, 39.8]],
  hex: [[50.0, 3.0], [90.7, 26.5], [90.7, 73.5], [50.0, 97.0], [9.3, 73.5], [9.3, 26.5]],
};
function lgShape(shape, sc = 1, attrs = '') {
  if (shape === 'circle') return `<circle cx="50" cy="50" r="${45 * sc}" ${attrs}/>`;
  const pts = LG_SHAPES[shape], cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return `<polygon points="${pts.map(([x, y]) => `${(cx + (x - cx) * sc).toFixed(1)},${(cy + (y - cy) * sc).toFixed(1)}`).join(' ')}" ${attrs}/>`;
}
const lgEmblemCache = {};
let lgEmbSeq = 0;
function leagueEmblem(lg) {
  // SVG 그라데이션 id가 화면에 겹치면(숨겨진 표지가 먼저 있으면) 색이 안 나오므로 그릴 때마다 고유 id
  if (lgEmblemCache[lg.id]) return lgEmblemCache[lg.id].replaceAll('__ID__', 'lge' + (++lgEmbSeq));
  const T = LG_TIER[lg.tier] || LG_TIER.amateur, [c1, c2, c3] = T.c, id = '__ID__';
  const apl = lg.tier === 'apl';
  const label = lg.tier === 'amateur' ? 'A' : lg.tier === 'challenger' ? 'C' : String(lg.n || '');
  const ty = T.shape === 'tri' ? 54 : 52;
  const inner = apl
    ? `<path d="M27 62 L23 34 L38 47 L50 26 L62 47 L77 34 L73 62 Z" fill="url(#${id}-g)" stroke="#5c4300" stroke-width="2" stroke-linejoin="round"/><rect x="27" y="65" width="46" height="8" rx="2" fill="url(#${id}-g)" stroke="#5c4300" stroke-width="2"/><circle cx="50" cy="26" r="3.6" fill="#fff7d6"/><circle cx="23" cy="34" r="3" fill="#fff7d6"/><circle cx="77" cy="34" r="3" fill="#fff7d6"/><text x="50" y="88" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="900" font-size="13" fill="url(#${id}-g)" letter-spacing="2">APL</text>`
    : `<text x="52.5" y="${ty + 3.5}" text-anchor="middle" dominant-baseline="middle" font-family="Pretendard, sans-serif" font-weight="900" font-size="46" fill="${c3}" opacity="0.85">${label}</text><text x="50" y="${ty}" text-anchor="middle" dominant-baseline="middle" font-family="Pretendard, sans-serif" font-weight="900" font-size="46" fill="url(#${id}-t)" stroke="${c3}" stroke-width="1.2">${label}</text>`;
  const svg = `<svg class="lg-emb ${lg.tier}" viewBox="0 0 100 100"><defs>
      <linearGradient id="${id}-o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${apl ? '#52525b' : c1}"/><stop offset="0.45" stop-color="${apl ? '#18181b' : c2}"/><stop offset="1" stop-color="${apl ? '#000' : c3}"/></linearGradient>
      <linearGradient id="${id}-i" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${apl ? '#3f3f46' : c2}"/><stop offset="1" stop-color="${apl ? '#09090b' : c3}"/></linearGradient>
      <linearGradient id="${id}-t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${c1}"/></linearGradient>
      <linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7d6"/><stop offset="0.5" stop-color="#f5c542"/><stop offset="1" stop-color="#a86f00"/></linearGradient>
      <pattern id="${id}-p" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="3" height="7" fill="${apl ? '#d4a017' : '#ffffff'}" opacity="${apl ? 0.18 : 0.16}"/></pattern>
      <clipPath id="${id}-c">${lgShape(T.shape, 0.8)}</clipPath></defs>
    ${lgShape(T.shape, 1.04, `fill="${apl ? '#d4a017' : c3}" transform="translate(2.5 3.5)" opacity="0.55"`)}
    ${lgShape(T.shape, 1, `fill="url(#${id}-o)" stroke="${apl ? '#f5c542' : c1}" stroke-width="${apl ? 3.2 : 2}" stroke-linejoin="round"`)}
    ${lgShape(T.shape, 0.8, `fill="url(#${id}-i)" stroke="${apl ? '#a86f00' : c1}" stroke-opacity="0.7" stroke-width="1.5" stroke-linejoin="round"`)}
    <g clip-path="url(#${id}-c)"><rect width="100" height="100" fill="url(#${id}-p)"/><path d="M0 0H100V38Q50 48 0 30Z" fill="#fff" opacity="0.12"/></g>
    ${inner}</svg>`;
  lgEmblemCache[lg.id] = svg;
  return svg.replaceAll('__ID__', 'lge' + (++lgEmbSeq));
}
// 리그 상대 팀 평균 오버롤 (구단마다 조금씩 다름 → 8구단 평균)
for (const lg of LEAGUES) Object.defineProperty(lg, 'base', { get() { return lg._b ?? (lg._b = Math.round(TEAM_COLORS.reduce((a, c) => a + clubXI(c.id, '4-3-3', lg).ovr, 0) / TEAM_COLORS.length)); } });
function leagueById(id) { return LEAGUES.find(l => l.id === id) || LEAGUES[0]; }
function currentLeague() { return leagueById(userSetup.leagueId); }
let apcOpp = null; // APC 경기 중일 때 상대 팀 {name, colorId, base, iq}
function oppBase() { return apcOpp ? apcOpp.base : currentLeague().base; }
/** 구단 선수로 상대 선발 11명 구성: 포메이션 자리마다 그 자리 오버롤이 가장 높은 선수 · 리그 강화 · 훈련 반영 */
function clubXI(colorId, formation, lg) {
  const slots = getFormationSlots(formation || '4-3-3');
  const pool = clubPlayers(colorId);
  const boosted = pool.map(t => {
    const fo = { ...t.fo };
    const keys = posKeys(t.pos);
    for (let i = 0; i < (lg?.tr || 0) * 2; i++) fo[keys[i % keys.length]] += 1; // 훈련: 레벨당 주요 능력치 +2
    const e = ENH_BONUS[clamp(lg?.enh || 1, 1, ENH_MAX)];
    for (const k of FO_KEYS) fo[k] = Math.min(STAT_MAX, fo[k] + e);           // 강화: 전체 능력치 (한계치 200)
    return { t, fo };
  });
  const used = new Set();
  const ovrAt = (x, pos) => { const ks = posKeys(pos); return ks.reduce((a, k) => a + x.fo[k], 0) / ks.length; };
  const pick = slots.map(f => {
    let best = null, bs = -1;
    for (const x of boosted) { if (used.has(x)) continue; const v = ovrAt(x, f.position) - (x.t.pos === f.position ? 0 : 3); if (v > bs) { bs = v; best = x; } }
    used.add(best);
    return { x: best, ovr: Math.round(ovrAt(best, f.position)), ovrF: ovrAt(best, f.position), f };
  });
  return {
    stats: pick.map(p => gameStats(p.x.fo, p.f.role === 'GK')),
    pids: pick.map(p => p.x.t.num),
    bodies: pick.map(p => ({ height: p.x.t.height, weight: p.x.t.weight, foot: p.x.t.foot, weakFoot: p.x.t.weakFoot, name: p.x.t.name })),
    names: pick.map(p => p.x.t.name),
    ovr: Math.round(pick.reduce((a, p) => a + p.ovrF, 0) / pick.length),
  };
}
function oppIQ() { return apcOpp ? apcOpp.iq : currentLeague().iq; }
function compName() {
  if (apcOpp?.kind === 'league') return `${currentLeague().name} · ${(userSetup.season?.round ?? 0) + 1}라운드`;
  return apcOpp ? `APC 에펙컵 · ${['8강', '4강', '결승'][userSetup.apc?.round] || ''}` : currentLeague().name;
}
const isApc = () => apcOpp && apcOpp.kind !== 'league';
/** AI 판단력: 우리 팀 AI 동료는 항상 1, 상대 팀은 리그에 따라 */
function aiIQ(p) { return p?.isBlue ? 1 : oppIQ(); }
/** 낮은 리그일수록 커지는 실수 배율 (APL = 0) */
function dumb(p) { return 1 - aiIQ(p); }

function emptyBoosts() {
  const o = {};
  for (const d of STAT_DEFS) o[d.key] = 0;
  return o;
}

const userSetup = {
  colorId: null,
  oppColorId: null,
  formation: '4-3-3',
  cpuFormation: '4-3-3',
  leagueId: 'semi1',
  leaguePicked: false, // 리그를 한 번 고르면 true — 「리그 초기화」나 결산 후 「새 시즌 시작」 전까지 리그 선택 화면으로 못 감
  clubName: '',
  selectedIdx: 0,
  boosts: Array.from({ length: 11 }, () => emptyBoosts()),
};
