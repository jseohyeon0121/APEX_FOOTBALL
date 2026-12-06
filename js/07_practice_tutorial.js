// APEX FOOTBALL — 07_practice_tutorial.js
// 프리킥 연습 · 조작 튜토리얼
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 프리킥 연습 =====
/** 프리킥 모드: 먼저 찰 선수 고르기 */
const fkScore = f => Math.round(f.freekick * 0.6 + f.curve * 0.25 + f.shotPower * 0.15);
function openFkPick() {
  const el = $('fkpick');
  if (!el) { startFreeKickMode(); return; }
  const slots = getFormationSlots(userSetup.formation);
  const list = slots.map((f, i) => ({ i, s: slotStats(i) })).filter(x => !x.s.isGk)
    .sort((a, b) => fkScore(b.s.fo) - fkScore(a.s.fo) || a.i - b.i);
  const best = list[0]?.i;
  el.innerHTML = `<div class="fkp-box"><div class="fkp-h"><span>프리킥 키커 선택</span><button type="button" id="fkp-x">✕</button></div>
    <div class="fkp-sub">프리킥을 찰 선수를 고르세요. 연습 중에도 <kbd>Tab</kbd>으로 바꿀 수 있어요.</div>
    <div class="fkp-grid">${list.map(({ i, s }) => `<button type="button" class="fkp-it ${i === userSetup.fkKicker ? 'last' : ''}" data-i="${i}">
      ${fcCard(i, s)}
      <div class="fkp-st"><div><span>프리킥</span><b>${s.fo.freekick}</b></div><div><span>커브</span><b>${s.fo.curve}</b></div><div><span>슛 파워</span><b>${s.fo.shotPower}</b></div></div>
      <div class="fkp-r">키커 능력 <b>${fkScore(s.fo)}</b>${i === best ? '<em>추천</em>' : ''}</div></button>`).join('')}</div></div>`;
  el.classList.add('show');
  $('fkp-x')?.addEventListener('click', () => el.classList.remove('show'));
  el.querySelectorAll('.fkp-it').forEach(b => b.addEventListener('click', () => {
    el.classList.remove('show');
    userSetup.fkKicker = Number(b.dataset.i);
    saveSetup();
    startFreeKickMode(userSetup.fkKicker);
  }));
}
function startFreeKickMode(kicker = null) {
  fkState.kicker = Number.isInteger(kicker) ? kicker : null;
  if (!userSetup.colorId) userSetup.colorId = 'blue';
  userSetup.oppColorId = pickOppColor(userSetup.colorId);
  if (menuRoot) menuRoot.classList.remove('show');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  resetMatch();
  fkMode = true;
  fkState.tries = 0;
  fkState.goals = 0;
  nextFreeKick();
}

/** 골문 앞 18~32m, 정면~측면 아무 곳에 새 프리킥 */
function nextFreeKick() {
  for (const p of allPlayers()) { p.sentOff = false; p.stamina = 100; p.yellowCards = 0; }
  placeForKickoff(true);
  const goalX = FIELD_W / 2;
  const d = 18 + Math.random() * 14;
  const a = (Math.random() - 0.5) * 1.3;
  const x = goalX - Math.cos(a) * d;
  const z = clamp(Math.sin(a) * d, -FIELD_H / 2 + 6, FIELD_H / 2 - 6);
  const pickT = fkState.kicker != null ? teamA[fkState.kicker] : null;
  if (pickT) { pickT.sentOff = false; pickT.mesh.visible = true; }
  beginSetpiece('freekick', true, x, z, pickT ? { fk: true, taker: pickT } : { fk: true });
  // 키커 · 수비벽 · 상대 키퍼만 남기고 나머지는 경기장 밖으로
  const keep = new Set([setpiece.taker, ...(setpiece.wall || []).map(w => w.p)]);
  const gk = teamB.find(p => p.role === 'GK');
  if (gk) { keep.add(gk); gk.x = FIELD_W / 2 - 0.6; gk.z = clamp(z * 0.12, -1.5, 1.5); }
  for (const p of allPlayers()) {
    if (keep.has(p)) continue;
    p.sentOff = true;
    p.mesh.visible = false;
    p.x = p.isBlue ? -FIELD_W / 2 - 20 : FIELD_W / 2 + 20;
  }
  fkState.watch = 0;
  fkState.wait = 0;
  fkState.resolved = false;
  clockPaused = true;
  setpieceHint.style.display = 'block';
  setpieceHint.textContent = `프리킥 연습 ${fkState.goals}/${fkState.tries} · Esc 일시정지`;
  updateHud();
}

/** 이번 프리킥 결과 처리 후 잠깐 쉬었다 다음 프리킥 */
function fkResult(scored, why = '') {
  if (fkState.resolved) return;
  fkState.resolved = true;
  fkState.tries++;
  if (scored) fkState.goals++;
  if (!scored) {
    showMsg(why || '실패!', 1100);
    phase = 'fk_wait';
    fkState.wait = 75;
  }
  updateHud();
}

function watchFreeKick() {
  if (!fkMode || ctMode || phase !== 'play' || fkState.resolved) return;
  fkState.watch++;
  const slow = Math.hypot(ball.vx, ball.vz) < 0.03 && ball.y <= BALL_R + 0.02;
  if (ball.holdByGk) fkResult(false, '키퍼 선방!');
  else if (ball.owner && !ball.owner.isBlue) fkResult(false, '막혔다!');
  else if (fkState.watch > 200 || (fkState.watch > 40 && slow)) fkResult(false, '실패!');
}

// ===================== 조작 튜토리얼 (새 계정 · 가이드에서 다시) =====================
// 빈 경기장에서 이동 → 드리블 → 패스 → 슈팅 → 크로스. 단계마다 키 안내(누르는 키는 불이 들어옴) + 미션 → 성공하면 다음 미션. 보상 없음(사용자 결정)
// 프리킥 연습 모드(fkMode)를 같이 켜서 시계 · 파울 · 오프사이드 · 체력 소모를 끔
const CT = {
  reach: 1.6,        // 표시된 곳 · 콘 사이 지점에 이만큼 가까이 가면 도착(m)
  resetF: 70,        // 슛 · 패스가 끝나고 다음 시도까지 기다리는 시간(프레임)
  gkWeak: 0.55,      // 슈팅 단계 상대 키퍼 능력치 배율 (반응 느림)
  gkSave: 0.4,       // 슈팅 단계 키퍼가 손에 닿은 공을 막는 확률 배율 (몸 정면 막기 규칙도 안 씀)
  doneF: 45,         // 미션 성공 표시 뒤 다음 미션까지(프레임)
  stopF: 100,        // 패스 · 크로스한 공이 멈춘 뒤 이만큼 아무도 못 받으면 다시(프레임)
  stopThrough: 300,  // 스루 패스는 동료가 멀리까지 달려가야 해서 더 기다림(프레임 = 5초)
  receiveF: 600,     // 패스를 받는 동료가 공을 쫓는 최대 시간(프레임 = 10초 · 경기는 200)
};
const GX = FIELD_W / 2;
const CT_STEPS = [
  { id: 'move', title: '이동', keys: [[['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], '이동'], [['KeyE'], '스프린트 (누른 채로)']],
    missions: ['표시된 곳(노란 원)으로 이동하세요', '다음 원으로 이동하세요', '<b>E</b>를 누른 채 달려서 마지막 원까지 가세요'] },
  { id: 'drib', title: '드리블', keys: [[['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], '공 몰기'], [['KeyE'], '스프린트'], [['ShiftLeft'], '치고 달리기']],
    missions: ['공을 몰고 콘 사이를 지그재그로 지나가세요 (노란 원 순서대로)', '<b>Shift</b>로 공을 길게 치고 달려가 다시 잡으세요'] },
  { id: 'pass', title: '패스', keys: [[['KeyS'], '짧은 패스'], [['KeyW'], '스루 패스'], [['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], '받을 동료 쪽']],
    missions: ['<b>S</b>로 동료에게 짧은 패스를 하세요', '<b>W</b>로 달려가는 동료 앞 공간에 스루 패스를 하세요'] },
  { id: 'shoot', title: '슈팅', keys: [[['KeyD'], '슛 (누른 시간 = 높이 · 세기)'], [['ArrowUp', 'ArrowDown'], '구석'], [['KeyZ'], '+D 감아차기'], [['KeyF'], '+D 파워슛']],
    missions: ['<b>D</b>로 골을 넣으세요 (짧게 누르면 낮게, 길게 누르면 높게)', '<b>↑</b> 또는 <b>↓</b>를 누른 채 <b>D</b>로 구석에 골을 넣으세요', '<b>Z</b>를 누른 채 <b>D</b> — 감아차기로 골을 넣으세요', '<b>F</b>를 누른 채 <b>D</b>로 게이지를 돌리고, 초록에서 <b>D</b>를 한 번 더 — 파워슛으로 골을 넣으세요'] },
  { id: 'cross', title: '크로스', keys: [[['KeyA'], '크로스 (누른 시간 = 거리)'], [['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], '이동']],
    missions: ['측면에서 <b>A</b>로 박스 안 동료에게 크로스를 올리세요'] },
];
let ctMode = false;
const ct = { step: 0, mis: 0, t: 0, wait: 0, done: 0, wp: 0, mates: [], me: null, last: null, knocked: false, meshes: [] };
const ctKeyPhys = code => { // 키 설정을 바꿨으면 실제 누를 키 이름으로
  const a = KEY_ACTIONS.find(x => x[2] === code);
  const km = Object.assign({}, KEY_DEFAULT, settings.keymap || {});
  return keyName(a ? km[a[0]] : code);
};
function ctMarker(x, z, color = 0xfacc15, r = 1.1) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 6, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  m.rotation.x = Math.PI / 2; m.position.set(x, 0.06, z); scene.add(m); ct.meshes.push(m); return m;
}
function ctCone(x, z) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.75, 12), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6 }));
  m.position.set(x, 0.375, z); scene.add(m); ct.meshes.push(m); return m;
}
function ctClearMeshes() { for (const m of ct.meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } ct.meshes = []; }
/** 새 계정: 구단 창단 직후 조작 튜토리얼을 할지 물어봄 */
function ctAsk() {
  let el = $('ctut-ask');
  if (!el) {
    el = document.createElement('div'); el.id = 'ctut-ask';
    el.innerHTML = `<div class="cta-box"><div class="cta-ic">🎮</div><div class="cta-h">조작 튜토리얼</div>
      <div class="cta-t">빈 경기장에서 <b>이동 → 드리블 → 패스 → 슈팅 → 크로스</b>를 직접 해 보며 조작법을 익혀요. (약 5분)<br><small>가이드에서 언제든 다시 할 수 있어요.</small></div>
      <div class="cta-b"><button type="button" class="btn ghost" id="ctut-skip">건너뛰기</button><button type="button" class="btn" id="ctut-go">시작</button></div></div>`;
    $('game-wrap').appendChild(el);
    $('ctut-skip').addEventListener('click', () => { el.classList.remove('show'); userSetup.ctut = 'skip'; saveSetup(); tutQueue('home'); });
    $('ctut-go').addEventListener('click', () => { el.classList.remove('show'); startCtrlTutorial(); });
  }
  el.classList.add('show');
}
function startCtrlTutorial() {
  $('guide')?.classList.remove('show');
  if (!userSetup.colorId) userSetup.colorId = 'blue';
  userSetup.oppColorId = pickOppColor(userSetup.colorId);
  if (menuRoot) menuRoot.classList.remove('show');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  resetMatch();
  fkMode = true; ctMode = true;
  Object.assign(ct, { step: 0, mis: 0, t: 0, wait: 0, done: 0, wp: 0, last: null, knocked: false });
  let hud = $('ctut');
  if (!hud) { hud = document.createElement('div'); hud.id = 'ctut'; $('game-wrap').appendChild(hud); }
  hud.classList.add('show');
  setpieceHint.style.display = 'none';
  ctSetup();
}
function endCtrlTutorial(toLobby = true) {
  if (!ctMode) return;
  ctMode = false; fkMode = false;
  ctClearMeshes();
  $('ctut')?.classList.remove('show');
  for (const p of allPlayers()) { p.ctSpot = null; p.ctWeak = false; }
  if (toLobby) showTitleMenu();
}
/** 단계 · 미션마다 선수 · 공 · 표시물 배치 */
function ctSetup() {
  ctClearMeshes();
  const S = CT_STEPS[ct.step], id = S.id;
  setpiece = null; spIntro = null; pendingGoalKick = null; pendingReceiver = null; queuedKick = null; pshot = null; charge.action = null;
  kickCooldown = 0; fkCam = null; thirdPersonCam = false; phase = 'play'; clockPaused = true;
  const me = teamA.find(p => p.role === 'ST') || teamA[9];
  const mates = teamA.filter(p => p !== me && p.role !== 'GK').slice(0, 2);
  const gk = teamB.find(p => p.role === 'GK');
  const keepAt = id === 'move' && ct.mis > 0 && ct.me === me ? [me.x, me.z, me.faceX, me.faceZ] : null; // 이동 미션은 이어서 (제자리에서 다음 원으로)
  ct.me = me; ct.mates = []; ct.wp = 0; ct.stopF = 0; ct.knocked = false; ct.last = null; ct.wait = 0;
  for (const p of allPlayers()) { p.sentOff = true; p.mesh.visible = false; p.x = p.isBlue ? -GX - 20 : GX + 20; p.z = 0; p.vx = p.vz = 0; p.ctSpot = null; p.ctWeak = false; p.drib = null; p.stun = 0; p.tackle = null; }
  const put = (p, x, z, fx = 1, fz = 0) => { p.sentOff = false; p.mesh.visible = true; p.x = x; p.z = z; p.vx = p.vz = 0; p.faceX = fx; p.faceZ = fz; p.stamina = 100; };
  const giveBall = (p) => { ball.owner = p; ball.holdByGk = null; ball.x = p.x + (p.faceX || 1) * 0.5; ball.z = p.z + (p.faceZ || 0) * 0.5; ball.y = BALL_R; ball.vx = ball.vz = ball.vy = 0; ball.trap = null; ball.pass = null; ball.lastShot = false; ball.knockBy = null; ball.lockT = 0; };
  const noBall = () => { ball.owner = null; ball.holdByGk = null; ball.x = -GX + 4; ball.z = FIELD_H / 2 - 3; /* 이동 단계: 공은 구석에 둠 */ ball.y = BALL_R; ball.vx = ball.vz = ball.vy = 0; ball.pass = null; };
  if (id === 'move') {
    if (keepAt) put(me, ...keepAt); else put(me, -12, 0);
    noBall();
    const pts = [[-2, -10], [8, 9], [26, 0]];
    ct.pts = pts; ctMarker(...pts[ct.mis], ct.mis === 2 ? 0x38bdf8 : 0xfacc15, 1.3);
  } else if (id === 'drib') {
    if (ct.mis === 0) {
      put(me, -22, 0); giveBall(me);
      const cx = [-14, -8, -2, 4, 10];
      cx.forEach(x => ctCone(x, 0));
      ct.pts = cx.map((x, i) => [x, i % 2 ? 2.6 : -2.6]).concat([[16, 0]]);
      ct.wpMesh = ctMarker(...ct.pts[0], 0xfacc15, 0.9);
    } else { put(me, -10, 0); giveBall(me); ctMarker(12, 0, 0x38bdf8, 1.6); }
  } else if (id === 'pass') {
    put(me, 0, 0); giveBall(me);
    const m1 = mates[0], m2 = mates[1];
    if (ct.mis === 0) { put(m1, 12, -7, -1, 0); m1.ctSpot = { x: 12, z: -7 }; ct.mates = [m1]; ctMarker(12, -7, 0x38bdf8, 1.2); }
    else { put(m2, 6, 9, 1, 0); m2.ctSpot = { x: 6, z: 9 }; ct.mates = [m2]; ctMarker(20, 9, 0x38bdf8, 1.6); }
  } else if (id === 'shoot') {
    const z = [0, 3, -4, 2][ct.mis] || 0;
    put(me, GX - 18, z); giveBall(me);
    if (gk) { put(gk, GX - 0.6, 0, -1, 0); gk.ctWeak = true; }
  } else if (id === 'cross') {
    put(me, GX - 16, -FIELD_H / 2 + 5, 1, 0.3); giveBall(me);
    const m1 = mates[0];
    put(m1, GX - 9, 1.5, 1, 0); m1.ctSpot = { x: GX - 9, z: 1.5 }; ct.mates = [m1];
    ctMarker(GX - 9, 1.5, 0x38bdf8, 1.5);
  }
  setActive(me);
  activeIdx = teamA.indexOf(me);
  ctRender();
}
/** 화면 안내: 단계 · 미션 · 진행 + 키 (누르고 있는 키는 불이 들어옴) */
function ctRender() {
  const hud = $('ctut'); if (!hud) return;
  const S = CT_STEPS[ct.step];
  const total = CT_STEPS.reduce((a, s) => a + s.missions.length, 0), doneN = CT_STEPS.slice(0, ct.step).reduce((a, s) => a + s.missions.length, 0) + ct.mis;
  hud.innerHTML = `<div class="ct-top"><div class="ct-steps">${CT_STEPS.map((s, i) => `<span class="${i < ct.step ? 'ok' : i === ct.step ? 'on' : ''}">${i + 1}. ${s.title}</span>`).join('')}</div>
    <div class="ct-mis">${ct.done > 0 ? '<span class="ct-ok">✔ 성공!</span>' : `<span class="ct-n">미션 ${ct.mis + 1}/${S.missions.length}</span> ${S.missions[ct.mis]}`}</div>
    <div class="ct-bar"><i style="width:${Math.round(doneN / total * 100)}%"></i></div>
    <button type="button" class="ct-skip" id="ct-skip">튜토리얼 끝내기</button></div>
    <div class="ct-keys">${S.keys.map(([codes, label]) => `<div class="ct-k"><div class="ct-caps">${codes.map(c => `<kbd data-k="${c}">${ctKeyPhys(c)}</kbd>`).join('')}</div><span>${label}</span></div>`).join('')}</div>`;
  $('ct-skip').onclick = () => endCtrlTutorial(true);
}
function ctKeysLight() {
  const hud = $('ctut'); if (!hud) return;
  hud.querySelectorAll('kbd[data-k]').forEach(k => k.classList.toggle('on', !!keys[k.dataset.k]));
}
/** 미션 성공 → 잠깐 표시 → 다음 미션 / 단계 / 끝 */
function ctPass() {
  if (ct.done > 0) return;
  ct.done = CT.doneF; sndCheer(0.35); ctRender();
}
function ctNext() {
  const S = CT_STEPS[ct.step];
  if (++ct.mis >= S.missions.length) { ct.mis = 0; ct.step++; }
  if (ct.step >= CT_STEPS.length) { ctFinish(); return; }
  ctSetup();
}
function ctFinish() {
  userSetup.ctut = 'done'; saveSetup();
  ctClearMeshes();
  const hud = $('ctut');
  if (hud) hud.innerHTML = `<div class="ct-fin"><div class="cta-ic">🏆</div><div class="cta-h">튜토리얼 완료!</div><div class="cta-t">이동 · 드리블 · 패스 · 슈팅 · 크로스를 모두 해냈어요.<br>이제 리그 경기에서 실력을 보여 주세요!</div><div class="cta-b"><button type="button" class="btn" id="ct-end">로비로</button></div></div>`;
  phase = 'fk_wait'; ct.finished = true;
  $('ct-end').onclick = () => { ct.finished = false; endCtrlTutorial(true); };
}
/** 게임 쪽에서 알려 주는 일: act(찬 동작) · goal · out · knock */
function ctEvent(type, v) {
  if (!ctMode) return;
  if (type === 'act') ct.last = v;
  else if (type === 'knock') ct.knocked = true;
  else if (type === 'goal') {
    const S = CT_STEPS[ct.step];
    if (S.id === 'shoot' && v) {
      const a = ct.last?.action, ok = [a === 'shoot' || a === 'finesse' || a === 'power', a === 'shoot' && ct.last.side, a === 'finesse', a === 'power'][ct.mis];
      if (ok) ctPass(); else showMsg(['', '↑ 또는 ↓를 누른 채 D로 차 보세요', 'Z를 누른 채 D로 감아차기!', 'F를 누른 채 D → 초록에서 D!'][ct.mis] || '다시!', 1600);
    }
    ct.wait = CT.resetF;
  } else if (type === 'out') { if (!ct.done) showMsg('다시 해 봐요!', 1000); ct.wait = 50; phase = 'fk_wait'; }
}
/** 매 프레임 (update 안에서) */
function ctUpdate() {
  if (!ctMode) return;
  ctKeysLight();
  if (ct.finished) return;
  if (ct.done > 0) { if (--ct.done === 0) ctNext(); return; }
  if (ct.wait > 0) { if (--ct.wait === 0) ctSetup(); return; }
  const S = CT_STEPS[ct.step], me = ct.me, id = S.id;
  for (const m of ct.meshes) if (m.geometry.type === 'TorusGeometry') m.material.opacity = 0.65 + Math.sin(simTime / 180) * 0.3;
  if (getActive() !== me && ball.owner === me) setActive(me); // 패스가 가는 동안은 받는 동료로 조작이 넘어감 (실제 경기와 같음)
  const near = (x, z, r = CT.reach) => Math.hypot(me.x - x, me.z - z) <= r;
  if (id === 'move') {
    const [x, z] = ct.pts[ct.mis];
    if (near(x, z, CT.reach + 0.3)) { if (ct.mis < 2 || (keys.KeyE && me.sprinting)) ctPass(); else showMsg('E를 누른 채 달려서 들어오세요!', 900); }
  } else if (id === 'drib') {
    if (ct.mis === 0) {
      const has = ball.owner === me;
      const [x, z] = ct.pts[ct.wp];
      if (has && near(x, z)) {
        if (++ct.wp >= ct.pts.length) ctPass();
        else ct.wpMesh.position.set(ct.pts[ct.wp][0], 0.06, ct.pts[ct.wp][1]);
      }
      if (!ball.owner && Math.hypot(ball.x - me.x, ball.z - me.z) > 6) { showMsg('공을 놓쳤어요 — 다시!', 1000); ct.wait = 30; }
    } else if (ct.knocked && ball.owner === me) ctPass();
  } else if (id === 'pass' || id === 'cross') {
    const mate = ct.mates[0];
    const got = mate && (ball.owner === mate || (id === 'cross' && lastToucher === mate && !ball.owner));
    const want = id === 'cross' ? ['lob'] : ct.mis === 0 ? ['ground'] : ['through', 'lobThrough'];
    if (got) {
      if (want.includes(ct.last?.action) && (id !== 'cross' || inPenaltyBox(ball.x, ball.z, false))) ctPass();
      else { showMsg(id === 'cross' ? 'A로 박스 안에 크로스!' : ct.mis === 0 ? 'S로 짧은 패스!' : 'W로 스루 패스!', 1300); ct.wait = CT.resetF; }
    } else if (ct.last && !ball.owner && Math.hypot(ball.vx, ball.vz) < 0.02 && ball.y < 0.3 && !ct.wait) { if (++ct.stopF > (id === 'pass' && ct.mis === 1 ? CT.stopThrough : CT.stopF)) { ct.stopF = 0; ct.wait = 30; } } // 공이 멈추고 한참 동안 아무도 못 받으면 → 다시
    else if (ball.owner && ball.owner !== me && !ball.owner.isBlue) ct.wait = 40;
  } else if (id === 'shoot') {
    if (ball.holdByGk || (ball.owner && !ball.owner.isBlue)) { if (!ct.wait) { showMsg('키퍼 선방! 다시', 1000); ct.wait = CT.resetF; } }
    else if (ball.lastShot && !ball.owner && Math.hypot(ball.vx, ball.vz) < 0.02 && !ct.wait) ct.wait = 40;
  }
}
/** 튜토리얼 동료: 패스 받을 때 말고는 표시된 자리에 서 있음 */
function ctHold(p) {
  if (!ctMode || !p.ctSpot) return false;
  if (ball.owner === p || pendingReceiver === p || ball.pass?.to === p || p.preRun) return false;
  const dx = p.ctSpot.x - p.x, dz = p.ctSpot.z - p.z, d = Math.hypot(dx, dz);
  if (d > 0.3) { p.vx = dx / d * Math.min(WALK0, d * 0.1); p.vz = dz / d * Math.min(WALK0, d * 0.1); } else { p.vx *= 0.7; p.vz *= 0.7; }
  [p.faceX, p.faceZ] = norm2(ball.x - p.x, ball.z - p.z);
  return true;
}

function exitToLobby() {
  fkMode = false;
  inPens = false;
  showTitleMenu();
}

function placeForKickoff(kickoffBlue = true) {
  fkCam = null;
  recCount = 0;
  saveReplayPending = 0;
  replay = null;
  for (const p of allPlayers()) {
    p.vx = p.vz = 0;
    p.jumpY = 0;
    p.dive = 0;
    p.kickAnim = 0;
    p.holdTicks = 0;
    p.currentAction = 'HOLD_POSITION';
    p.actionLock = 0;
    p.faceX = p.isBlue ? 1 : -1;
    p.faceZ = 0;
    if (p.sentOff) {
      p.mesh.visible = false;
      p.x = p.isBlue ? -FIELD_W / 2 - 20 : FIELD_W / 2 + 20;
      p.z = 0;
      continue;
    }
    p.mesh.visible = true;
    // 자기 진영 + 수비팀은 센터서클 밖
    let x = p.isBlue ? Math.min(p.homeX, -0.6) : Math.max(p.homeX, 0.6);
    let z = p.homeZ;
    const defending = p.isBlue !== kickoffBlue;
    if (defending && Math.hypot(x, z) < CIRCLE_R + 0.5) {
      const [nx, nz] = norm2(x || (p.isBlue ? -1 : 1), z);
      x = nx * (CIRCLE_R + 0.5);
      z = nz * (CIRCLE_R + 0.5);
    }
    p.x = x; p.z = z;
    p.targetPosition = { x, z };
  }
  resetBall(0, 0);
  pendingReceiver = null;
  charge = { action: null, power: 0 };
  kickCooldown = 0;
  setpiece = null;
  setpieceHint.style.display = 'none';
  if (setpieceUi) setpieceUi.classList.remove('show');
  kickAimRing.visible = false;
  kickCone.visible = false;
  kickGuide.visible = false;
  clearCelebrations();
  replayBadge.classList.remove('show');
  replayMode = null;
  thirdPersonCam = false;

  const team = kickoffBlue ? teamA : teamB;
  const kicker = team.find(p => !p.sentOff && p.role === 'ST') || team.find(p => !p.sentOff && p.role !== 'GK');
  if (kicker) {
    const s = kickoffBlue ? 1 : -1;
    kicker.x = -s * 0.75;
    kicker.z = 0;
    kicker.faceX = s;
    ball.owner = kicker;
    lastToucher = kicker;
    if (kickoffBlue) setActive(kicker);
  }
  if (!kickoffBlue || !kicker) {
    const st = teamA.findIndex(p => !p.sentOff && p.role === 'ST');
    if (st >= 0) activeIdx = st;
  }
}

function setMatchHudVisible(vis) {
  const scoreboard = $('scoreboard');
  const stam = $('stamina-panel');
  const controls = $('controls');
  if (scoreboard) scoreboard.style.display = vis ? '' : 'none';
  if (stam) stam.style.display = vis ? '' : 'none';
  if (controls) controls.style.display = vis ? '' : 'none';
  const mm = $('minimap-wrap');
  if (mm) mm.style.display = vis ? '' : 'none';
}

function applyScoreboardColors() {
  const home = colorById(userSetup.colorId || 'blue');
  const away = colorById(userSetup.oppColorId || 'red');
  const homeLogo = $('home-logo');
  const awayLogo = $('away-logo');
  const homeName = $('home-name');
  const awayName = $('away-name');
  if (homeLogo) {
    homeLogo.style.background = home.css;
    homeLogo.style.color = luminance(home.hex) > 0.6 ? '#111' : '#fff';
    homeLogo.textContent = home.name.slice(0, 2);
  }
  if (awayLogo) {
    awayLogo.style.background = away.css;
    awayLogo.style.color = luminance(away.hex) > 0.6 ? '#111' : '#fff';
    awayLogo.textContent = 'CPU';
  }
  if (homeName) homeName.textContent = teamName(true);
  if (awayName) awayName.textContent = teamName(false);
}

function startKickoff() {
  overlay.classList.remove('show');
  beginKickoff(true);
}

/** 센터에서 킥오프 대기. 키커가 패스를 하는 순간 경기(시계)가 다시 시작됨 */
function beginKickoff(kickoffBlue) {
  placeForKickoff(kickoffBlue);
  const team = kickoffBlue ? teamA : teamB;
  const taker = ball.owner || team.find(p => !p.sentOff && p.role !== 'GK');
  phase = 'setpiece';
  clockPaused = true;
  setpiece = { type: 'kickoff', teamBlue: kickoffBlue, x: 0, z: 0, taker, wall: null };
  ball.owner = taker;
  if (kickoffBlue) setActive(taker);
  else taker.aiTimer = 55 + Math.floor(Math.random() * 25);
  setpieceHint.style.display = 'block';
  setpieceHint.textContent = kickoffBlue
    ? `${teamName(true)} 킥오프 — S / A / W 로 패스하면 시작`
    : `${teamName(false)} 킥오프`;
}

function rebuildTeamsFromSetup() {
  activeFormation = userSetup.formation || '4-3-3';
  const homeHex = colorById(userSetup.colorId || 'blue').hex;
  const awayHex = colorById(userSetup.oppColorId || pickOppColor(userSetup.colorId)).hex;
  const gkPool = GK_KITS.filter(c => c !== homeHex && c !== awayHex);
  clearTeamsMeshes();
  teamA = makeTeam(true, 'left', {
    color: homeHex,
    gkColor: gkPool[0],
    formation: activeFormation,
    homeStats: Array.from({ length: 11 }, (_, i) => slotStats(i).o),
    pids: ensurePids(),
    bodies: Array.from({ length: 11 }, (_, i) => { const t = cardTpl(xiR(i)); return { height: t.height, weight: t.weight, foot: t.foot, weakFoot: t.weakFoot, tpl: t, look: lookOf(t) }; }),
    roles: Array.from({ length: 11 }, (_, i) => tacRoleOf(i)),
    uids: Array.from({ length: 11 }, (_, i) => userSetup.roster?.[xiR(i)]?.uid ?? null),
  });
  teamB = makeTeam(false, 'right', {
    color: awayHex,
    gkColor: gkPool[1],
    formation: userSetup.cpuFormation || activeFormation,
    boosts: Array.from({ length: 11 }, () => emptyBoosts()),
    statBase: oppBase(),
    // APC가 아니면 상대 = 그 팀 컬러 구단의 선수들 (지금 리그의 강화 · 훈련 적용)
    ...(apcOpp?.kind === 'apc' && !apcOpp.enh ? {} : (() => { const X = clubXI(userSetup.oppColorId || pickOppColor(userSetup.colorId), userSetup.cpuFormation || activeFormation, apcOpp?.kind === 'apc' ? { enh: apcOpp.enh, tr: apcOpp.tr } : currentLeague()); return { homeStats: X.stats, pids: X.pids, bodies: X.bodies }; })()),
  });
  // 심판 유니폼이 팀과 겹치면 형광색으로
  const dark = c => luminance(c) < 0.2;
  referee.shirt.color.setHex(0xfacc15); // 심판은 항상 노란 상의
  ensureStadium(matchStadiumId());
  const ownerMine = !(apcOpp?.kind === 'league' && apcOpp.away); // 원정 경기 = 상대 구장: 홈 서포터즈석 · 깃발 · 걸개는 상대 색
  paintStadium(ownerMine ? homeHex : awayHex, ownerMine ? awayHex : homeHex, ownerMine);
  applyScoreboardColors();
}

function resetMatch() {
  pendingGoalKick = null;
  fkMode = false;
  pkOnly = false;
  score = [0, 0];
  matchGoals = []; lastPossessor = prevPossessor = null;
  matchMinute = 0;
  half = 1;
  inPens = false;
  penState = null;
  Object.assign(stats, {
    passes: [0, 0], possession: [0, 0], shots: [0, 0], shotsOnTarget: [0, 0], goals: [0, 0],
    fouls: [0, 0], yellows: [0, 0], reds: [0, 0],
  });
  rebuildTeamsFromSetup();
  referee.mesh.visible = true;
  thirdPersonCam = false;
  overlay.classList.remove('show');
  statsBox.style.display = 'none';
  setMatchHudVisible(true);
  beginKickoff(true); // 스페이스 대기 없이 바로 킥오프 자리 — 패스하면 시작
  updateHud();
}

let penBoardKey = '';
/** 중계 화면처럼: 팀별 득점 수 + 1~5번 키커 결과 (초록 성공, 빨강 실패) */
function renderPenBoard() {
  const el = $('pen-board');
  if (!el) return;
  const show = penState && (inPens || phase === 'ended' || (phase === 'replay' && replay?.kind === 'pen')) && !inMenus();
  if (!show) { if (el.style.display !== 'none') { el.style.display = 'none'; penBoardKey = ''; } return; }
  const bh = penState.blueHist || [], rh = penState.redHist || [];
  const key = bh.join() + '|' + rh.join() + '|' + penState.kickerBlue + phase;
  if (key === penBoardKey) return;
  penBoardKey = key;
  // 5칸만 보여주고, 6번째 키커부터는 2~6, 3~7 ... 으로 밀려감
  const nextIdx = inPens ? (penState.kickerBlue ? bh.length : rh.length) + 1 : 0;
  const last = Math.max(5, bh.length, rh.length, nextIdx);
  const first = last - 4;
  const row = (blue, hist, goals) => {
    const c = colorById(blue ? userSetup.colorId || 'blue' : userSetup.oppColorId || 'red').css;
    let dots = '';
    for (let i = first - 1; i < last; i++) {
      const r = hist[i];
      const cls = r === true ? 'ok' : r === false ? 'no' : (hist.length === i && penState.kickerBlue === blue && inPens ? 'next' : '');
      dots += `<span class="pk ${cls}">${r === true ? '✓' : r === false ? '✕' : i + 1}</span>`;
    }
    return `<div class="pb-row"><span class="pb-dot" style="background:${c}"></span><span class="pb-name">${escapeHtml(teamName(blue))}</span><span class="pb-score">${goals}</span>${dots}</div>`;
  };
  el.innerHTML = `<div class="pb-title">승부차기${penState.sudden ? ' · 서든데스' : ''}</div>` +
    row(true, bh, penState.blueGoals) + row(false, rh, penState.redGoals);
  el.style.display = 'block';
}

let hudCache = '';
function updateHud() {
  renderPenBoard();
  let sc = ctMode ? `${ct.step + 1} / ${CT_STEPS.length}` : fkMode ? `${fkState.goals} / ${fkState.tries}` : `${score[0]} - ${score[1]}`;
  if (penState) sc += ` (PK ${penState.blueGoals}-${penState.redGoals})`;
  const totalSec = Math.max(0, Math.floor(matchMinute * 60 + 1e-4));
  const m = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  let hl;
  if (ctMode) hl = 'TUTORIAL';
  else if (fkMode) hl = 'FREE KICK';
  else if (phase === 'replay') hl = 'REPLAY';
  else if (phase === 'pen_celebrate') hl = 'PENS';
  else if (phase === 'halftime') hl = 'HALF TIME';
  else if (phase === 'et_offer') hl = 'FULL TIME';
  else if (phase === 'kickoff') hl = 'KICK OFF';
  else if (phase === 'ended') hl = penState ? 'PENS' : 'FULL TIME';
  else if (inPens) hl = 'PENS';
  else if (half === 3) hl = 'ET 1ST';
  else if (half === 4) hl = 'ET 2ND';
  else hl = half === 1 ? '1ST HALF' : '2ND HALF';

  const p = getActive();
  const st = p ? Math.round(p.stamina) : 0;
  const key = `${sc}|${m}:${sec}|${hl}|${p?.num}|${p?.yellowCards}|${st}|${p ? staminaPenalty(p) : 0}`;
  if (key === hudCache) return; // 바뀐 게 없으면 DOM 건드리지 않음
  hudCache = key;
  scoreText.textContent = sc;
  matchTimeEl.textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  halfLabel.textContent = hl;
  if (!p) return;
  stamPos.textContent = p.label;
  const cardMark = p.yellowCards >= 1 ? ' 🟨' : '';
  stamName.textContent = `${p.num}번 ${p.label}${cardMark}`;
  stamFill.style.width = `${st}%`;
  stamFill.style.background = st > 50
    ? 'linear-gradient(90deg,#22c55e,#a3e635)'
    : st > 25
      ? 'linear-gradient(90deg,#eab308,#f59e0b)'
      : 'linear-gradient(90deg,#ef4444,#f97316)';
  const pen = staminaPenalty(p);
  stamPct.textContent = pen ? `체력 ${st}% · 전체 스탯 -${pen}` : `체력 ${st}%`;
}
