// APEX FOOTBALL — 15_match_flow.js
// 세트피스 연출 · 동전 던지기 · 경기 진행 · 승부차기
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 세트피스 연출: 휘슬 → 공 세팅 =====
let spIntro = null;
function playWhistle(long = false) { sndWhistle(long ? 'long' : 'short'); }
function startSpIntro(type, label) {
  const taker = setpiece.taker;
  if (!taker) return;
  const spot = { x: ball.x, z: ball.z };
  const stand = { x: taker.x, z: taker.z, fx: taker.faceX, fz: taker.faceZ };
  // 키커는 조금 떨어진 곳에서 공을 들고 걸어옴
  const [ox, oz] = norm2(taker.x - spot.x || -1, taker.z - spot.z || 0.01);
  const from = { x: spot.x + ox * 7 + oz * 2, z: clamp(spot.z + oz * 7 - ox * 2, -FIELD_H / 2 - 1, FIELD_H / 2 + 1) };
  taker.x = from.x; taker.z = from.z;
  // 심판은 공 근처에서 휘슬을 불며 지점을 가리킴
  const [rx, rz] = norm2(-spot.x * 0.3 + 1, -spot.z || 1);
  referee.x = clamp(spot.x + rx * 4.5, -FIELD_W / 2 + 1, FIELD_W / 2 - 1);
  referee.z = clamp(spot.z + rz * 4.5, -FIELD_H / 2 + 1, FIELD_H / 2 - 1);
  referee.vx = referee.vz = 0;
  referee.mesh.rotation.y = Math.atan2(spot.x - referee.x, spot.z - referee.z);
  referee.whistle = 1;
  spIntro = { t: 0, type, label, taker, spot, stand, from, hint: setpieceHint.textContent };
  phase = 'sp_intro';
  setpieceHint.style.display = 'none';
  ball.owner = null;
  playWhistle(type === 'penalty');
  const gx = setpiece.teamBlue ? FIELD_W / 2 : -FIELD_W / 2;
  if (type === 'penalty') comm.penalty();
  else if (type === 'corner') comm.corner(setpiece.teamBlue);
  else comm.freekick(setpiece.teamBlue, Math.hypot(spot.x - gx, spot.z) < 32);
  const sp = $('sp-banner');
  if (sp) { sp.textContent = label; sp.classList.remove('show'); void sp.offsetWidth; sp.classList.add('show'); }
}
function updateSpIntro() {
  const S = spIntro;
  if (!S) return;
  S.t++;
  const p = S.taker;
  const T1 = 55, T2 = 125, T3 = 140, T4 = 175;
  if (S.t <= T1) { // 휘슬 · 심판이 지점을 가리킴
    p.vx = p.vz = 0;
    holdBallInHands(p);
  } else if (S.t <= T2) { // 공을 들고 지점까지 걸어옴
    const tx = S.spot.x + (p.x - S.spot.x) * 0, tz = S.spot.z;
    const [dx, dz] = norm2(S.spot.x - p.x, S.spot.z - p.z);
    const d = Math.hypot(S.spot.x - p.x, S.spot.z - p.z);
    const st = Math.min(Math.max(0, d - 0.55), WALK0 * 0.9);
    p.vx = dx * st; p.vz = dz * st; p.x += p.vx; p.z += p.vz;
    [p.faceX, p.faceZ] = turnToward(p.faceX || dx, p.faceZ || dz, dx, dz, 0.2);
    holdBallInHands(p);
    referee.whistle = S.t < T1 + 20 ? 1 : 0;
  } else if (S.t <= T3) { // 공을 내려놓음
    p.vx = p.vz = 0;
    const k = (S.t - T2) / (T3 - T2);
    p.crouch = Math.sin(k * Math.PI); p.placeK = k; // placeK = 새 모델 공 내려놓기 동작 진행 (겉모습만)
    placeBallDown(p, k, S.spot);
  } else { // 자리로 물러남
    p.crouch = 0; p.placeK = null;
    ball.x = S.spot.x; ball.z = S.spot.z; ball.y = BALL_R;
    const k = Math.min(1, (S.t - T3) / (T4 - T3));
    const nx = lerp(p.x, S.stand.x, 0.12), nz = lerp(p.z, S.stand.z, 0.12);
    p.vx = nx - p.x; p.vz = nz - p.z; p.x = nx; p.z = nz;
    if (k >= 1) endSpIntro();
  }
  ball.vx = ball.vz = ball.vy = 0;
}
function holdBallInHands(p) {
  const h = p.handMid; // 직전 화면에서 잰 두 손 위치
  if (h && Math.hypot(h.x - p.x, h.z - p.z) < 1.2) { ball.x = h.x; ball.z = h.z; ball.y = h.y; return; }
  ball.x = p.x + (p.faceX || 0) * 0.42;
  ball.z = p.z + (p.faceZ || 0) * 0.42;
  ball.y = 1.05;
}
/** 내려놓기: 손이 가장 낮아질 때까지는 손에 들고, 그 뒤 지점으로 살짝 떨어뜨림 */
function placeBallDown(p, k, spot) {
  if (k < 0.5) { holdBallInHands(p); return; }
  ball.x = lerp(ball.x, spot.x, 0.35); ball.z = lerp(ball.z, spot.z, 0.35);
  ball.y = Math.max(BALL_R, ball.y - 0.06 - (k - 0.5) * 0.2);
}
function endSpIntro() {
  const S = spIntro;
  if (!S) return;
  spIntro = null;
  const p = S.taker;
  p.x = S.stand.x; p.z = S.stand.z; p.faceX = S.stand.fx; p.faceZ = S.stand.fz; p.vx = p.vz = 0; p.crouch = 0; p.placeK = null;
  ball.x = S.spot.x; ball.z = S.spot.z; ball.y = BALL_R; ball.vx = ball.vz = ball.vy = 0;
  ball.owner = p;
  referee.whistle = 0;
  phase = 'setpiece';
  setpieceHint.style.display = S.hint ? 'block' : 'none';
  $('sp-banner')?.classList.remove('show');
  if (!p.isBlue) p.aiTimer = 40 + Math.floor(Math.random() * 25);
  if (S.type === 'freekick' && p.isBlue) { // 조준 초기화
    pointSetAimAtGoal(true, ball);
  }
}

function onGoal(blueScored) {
  thirdPersonCam = false;
  const scorerTeamBlue = lastToucher ? lastToucher.isBlue : blueScored;
  // 스로인이 그대로 들어가면 득점 불가
  if (ball.fromThrow && !inPens) {
    showMsg('스로인은 직접 득점이 안 됩니다', 1500);
    ball.fromThrow = false;
    const intoBlueGoal = !blueScored;
    // 상대 골문 → 골킥, 자기 골문 → 상대 코너킥
    if (scorerTeamBlue !== intoBlueGoal) beginSetpiece('goalkick', intoBlueGoal, 0, 0);
    else beginSetpiece('corner', !intoBlueGoal, (intoBlueGoal ? -1 : 1) * (FIELD_W / 2 - 0.6), ball.z < 0 ? -FIELD_H / 2 + 0.6 : FIELD_H / 2 - 0.6);
    return;
  }
  // 간접 프리킥이 아무도 안 거치고 들어가면 무효 → 골킥
  if (ball.indirect && !inPens) {
    showMsg('간접 프리킥 — 득점 무효', 1500);
    beginSetpiece('goalkick', !blueScored, 0, 0);
    return;
  }

  const ownGoal = lastToucher && lastToucher.isBlue !== blueScored;
  lastGoalBlue = blueScored;
  { const gk = (blueScored ? teamB : teamA).find(q => q.role === 'GK' && !q.sentOff); // 새 모델: 실점한 키퍼가 고개 숙이는 동작 (겉모습만 · 다이빙 중이면 안 함)
    if (gk && !(gk.dive > 0) && !(gk.lying > 0)) glbCue(gk, 'gk_miss', [[0, GLB_ACT.T.miss]], { exit: GLB_ACT.T.miss + 0.8 }); }
  if (ctMode) { ctEvent('goal', blueScored); showMsg('⚽ GOAL!', 1300); sndNet(1); phase = 'fk_wait'; return; } // 조작 튜토리얼: 세리머니 · 리플레이 없이 바로 다음
  if (fkMode) fkResult(blueScored);
  const ti = blueScored ? 0 : 1;

  if (!(inPens && penState)) {
    score[ti]++;
    stats.goals[ti]++;
    if (!ownGoal && ball.shotTeamBlue === blueScored) stats.shotsOnTarget[ti]++;
  }
  updateHud();
  phase = 'goal_pause';
  clockPaused = true;
  ball.owner = null;
  ball.holdByGk = null;
  setCrowdStanding(true);
  sndCheer(blueScored ? 1.2 : 0.6); sndWhistle('short');
  if (inPens) comm.pkGoal(); else comm.goal(blueScored, ownGoal ? null : lastToucher?.num, !!ownGoal);
  if (blueScored && !inPens) sndHorn(0.6);
  const scorer = lastToucher && !ownGoal ? ` ${lastToucher.num}번` : '';
  if (!inPens && !fkMode) {
    const sc = !ownGoal ? lastToucher : null;
    const as = sc && prevPossessor && prevPossessor.isBlue === sc.isBlue && prevPossessor !== sc ? prevPossessor : null;
    matchGoals.push({ blue: blueScored, own: !!ownGoal, num: sc?.num, label: sc?.label, anum: as?.num, alabel: as?.label });
  }
  showMsg(ownGoal ? '자책골!' : `⚽ ${teamName(blueScored)} GOAL!${scorer}`, 2500);

  // 골 직후는 생중계 카메라로 세리머니, 그다음 리플레이 2번
  replayMode = inPens ? null : 'live';
  replayGoalSide = blueScored ? 1 : -1;
  if (inPens) replayBadge.classList.add('show');
  goalRecLeft = 75;
  goalPauseTimer = inPens ? 65 : 78;
  if (inPens && penState && penWouldEnd(blueScored === penState.kickerBlue)) goalPauseTimer = 1; // 끝내기 골: 바로 세리머니

  if (inPens && penState) penState.pendingResult = blueScored === penState.kickerBlue;
}

function ballOutOfBounds() {
  return Math.abs(ball.x) > FIELD_W / 2 + 0.1 || Math.abs(ball.z) > FIELD_H / 2 + 0.1;
}

// 골킥: 공이 골라인 밖으로 나가고 잠깐 뒤에 진행 (나간 공이 날아가는 걸 보여 줌)
const GOALKICK_DELAY = 1.0; // 초 (화면 기준 1초)
function checkOutOfPlay() {
  if (phase !== 'play' || ball.holdByGk) return;
  if (pendingGoalKick) {
    ball.lockT = Math.max(ball.lockT || 0, 2); // 나간 공은 아무도 못 잡음
    if (simFrame < pendingGoalKick.at) return; // (한 프레임에 여러 번 불려도 시간은 프레임 번호로 셈)
    const g = pendingGoalKick; pendingGoalKick = null;
    beginSetpiece('goalkick', g.defendingBlue, 0, g.z);
    return;
  }
  // 공을 몰고 라인 밖으로 나가도 아웃
  if (ball.owner) {
    if (!ballOutOfBounds()) return;
    touchBall(ball.owner);
    ball.owner = null;
  }

  const inGoalZ = Math.abs(ball.z) < GOAL_W / 2;
  if (ball.lastShot && !ball.oohDone && Math.abs(ball.x) > FIELD_W / 2 + 0.1 && !(inGoalZ && ball.y < GOAL_H)) { ball.oohDone = true; sndOoh(Math.abs(ball.z) < GOAL_W ? 1 : 0.6); if (inPens) comm.pkMiss(); else comm.miss(); }
  // 공 '전체'가 골라인을 넘어야 득점
  if (inGoalZ && ball.y < GOAL_H) {
    if (ball.x > FIELD_W / 2 + BALL_R) { onGoal(true); return; }
    if (ball.x < -FIELD_W / 2 - BALL_R) { onGoal(false); return; }
  }
  if (ball.inGoal) return; // 그물 안에서 굴러다니는 중

  const lastBlue = !!lastToucher?.isBlue;
  for (const side of [1, -1]) {
    if (side * ball.x <= FIELD_W / 2 + BALL_R) continue;
    if (inPens) return penMiss();
    const defendingBlue = side < 0; // 이 골라인을 지키는 팀
    const cz = ball.z < 0 ? -FIELD_H / 2 + 0.6 : FIELD_H / 2 - 0.6;
    if (lastBlue !== defendingBlue) { pendingGoalKick = { at: simFrame + Math.round(GOALKICK_DELAY * 60 * TIME_SCALE), defendingBlue, z: ball.z }; ball.lockT = Math.max(ball.lockT || 0, 2); return; } // 1초 뒤 골킥
    else beginSetpiece('corner', !defendingBlue, side * (FIELD_W / 2 - 0.6), cz);
    return;
  }

  if (Math.abs(ball.z) > FIELD_H / 2 + BALL_R) {
    if (inPens) return penMiss();
    const x = clamp(ball.x, -FIELD_W / 2 + 1, FIELD_W / 2 - 1);
    beginSetpiece('throw', !lastBlue, x, Math.sign(ball.z || 1) * (FIELD_H / 2 + 0.2));
  }
}

/** 키퍼 몸(서 있을 때 · 다이빙 중 모두)에 공이 닿으면 막음 */
function gkSweepSave(px, py, pz) {
  if (!ball.lastShot || ball.owner || ball.holdByGk) return false;
  const gk = fieldPlayers(ball.shotTeamBlue ? teamB : teamA).find(p => p.role === 'GK');
  if (!gk) return false;
  const userCtl = gk === userGkInPens();
  const diving = gk.dive > 0;
  // 세로 높이별 손·발이 닿는 반경
  let rLow, rHigh, reachH;
  if (diving) {
    if (userCtl ? !gk.userSave : !gk.saveRoll) return false;
    rLow = userCtl ? 1.55 : 1.35; rHigh = userCtl ? 1.3 : 1.15; reachH = gk.diveHigh ? 2.8 : 2.2;
  } else {
    if (userCtl && gk.autoSaved) return false;
    rLow = 1.3; rHigh = 1.05; reachH = 2.35;
  }
  // 선분(px,pz)→(ball.x,ball.z)에서 키퍼에 가장 가까운 점
  const ax = ball.x - px, az = ball.z - pz;
  const len2 = ax * ax + az * az || 1e-6;
  const t = clamp(((gk.x - px) * ax + (gk.z - pz) * az) / len2, 0, 1);
  const cx = px + ax * t, cz = pz + az * t, cy = lerp(py, ball.y, t);
  const d = Math.hypot(gk.x - cx, gk.z - cz);
  const lift = gk.jumpY || 0;
  if (cy > reachH + lift) return false;
  if (d > (cy < 0.7 ? rLow : rHigh)) return false;
  if (userCtl) { if (diving) gk.userSave = false; else gk.autoSaved = true; }
  else gk.saveRoll = false;
  ball.x = cx; ball.z = cz; ball.y = Math.max(BALL_R, cy);
  executeSave(gk);
  return true;
}

// ===== 슛 블록 설정값 (판정 개선 J1 · A11 — 몸에 닿으면 막힘) =====
// 공이 지나간 길과 수비수 몸 중심 사이 거리가 이보다 가까우면 블록 (m)
const SHOT_BLOCK = {
  legY: 0.9,   // 공 높이가 이보다 낮으면 다리 판정
  body: 0.45,  // 다리 쪽 기본 폭
  legK: 0.3,   //  + 반응 속도 × legK (다리를 뻗음 · 평균 선수 약 0.7m)
  torso: 0.55, // 몸통 쪽 폭 (0.9~1.8m)
  hK: 1.0,     //  + 키 보정(bodyReachAdd, ±0.12m) × hK
};
function updateBallFree() {
  if (ball.owner || ball.holdByGk) return;
  if (phase !== 'play' && phase !== 'goal_pause' && phase !== 'fk_wait' && phase !== 'pen_celebrate') return;

  const px = ball.x, py = ball.y, pz = ball.z, pvx = ball.vx, pvz = ball.vz;
  const hitFrame = stepBallPhysics(ball);
  // 승부차기: 이번 프레임 동안 공이 지나간 '선분' 전체로 키퍼 몸에 닿았는지 검사
  // (공이 빨라서 한 프레임 사이에 키퍼를 통과해 버리는 문제 방지)
  if (inPens && phase === 'play' && gkSweepSave(px, py, pz)) return;
  if (ball.inGoal && !ball.netSnd && Math.abs(ball.x) > FIELD_W / 2 + GOAL_D - 0.5) { ball.netSnd = true; sndNet(Math.min(1, Math.hypot(ball.vx, ball.vz) * 2)); }
  if (hitFrame) {
    sndPost();
    if (phase === 'play') { sndOoh(1); comm.post(); }
    ball.blockedShot = true;
    ball.lastShot = false;
  }

  // 필드 선수에 의한 슛 블록
  if (ball.lastShot && phase === 'play') {
    for (const p of allPlayers()) {
      if (p.sentOff || p.role === 'GK') continue;
      if (p.isBlue === ball.shotTeamBlue) continue;
      if (ball.y >= 1.8 || p.blockTry === ball.kph) continue;
      // 공이 이번 프레임에 지나간 길 위 '앞쪽'에 있는 수비수만 막을 수 있음
      // (달리는 슈터 옆 · 뒤에 붙어 있는 수비수가 차자마자 막아 버리던 문제 수정)
      const ahead = (p.x - px) * ball.vx + (p.z - pz) * ball.vz > 0;
      const dd = segPointDist(p.x, p.z, px, pz, ball.x, ball.z);
      if (!ahead || dd > PLAYER_R + 0.35) continue;
      // 판정 개선 J1 · A11: 예전 40~90% 주사위 → 공 길이 몸(다리 · 몸통)에 닿으면 무조건 막힘
      // 닿는 거리 = 공 높이가 낮으면 몸 + 다리 뻗기(반응 속도) · 높으면 몸통(키가 크면 조금 더 넓음)
      const B = SHOT_BLOCK, reachB = ball.y < B.legY ? B.body + statMul(p, 'reactions') * B.legK : B.torso + bodyReachAdd(p) * B.hK;
      if (dd <= reachB) {
        p.blockTry = ball.kph; // 한 슛에 선수당 한 번만
        ball.vx *= -0.25 + (Math.random() - 0.5) * 0.2;
        ball.vz += (Math.random() - 0.5) * 0.35;
        ball.wx = ball.wy = ball.wz = 0;
        ball.blockedShot = true;
        ball.lastShot = false;
        touchBall(p);
        break;
      }
    }
  }

  // 공이 갑자기 꺾이거나 튕김(블록 · 선방 · 골대 · 태클) → AI는 반응 속도만큼 늦게 움직임 (steerOutfield)
  if (!ball.owner && !ball.holdByGk && Math.hypot(ball.vx - pvx * BS_AIR, ball.vz - pvz * BS_AIR) > 0.2) ball.joltF = simFrame;
  if (phase === 'play') checkOutOfPlay();
}

// ===================== 동전 던지기 (킥오프 · 승부차기 선공 랜덤 — 사용자 결정) =====================
const COIN_TOSS = { flipMs: 1500, showMs: 1000, spins: 5 }; // 동전이 도는 시간 · 결과를 보여 주는 시간(ms, 실제 시간) · 회전 수
let firstKickBlue = true, coinState = null;
/** 동전을 던져 우리 팀(blue) 선공 여부를 정하고 연출 뒤 done(blue) — Space · Enter로 건너뛰기 */
function coinToss(kind, done, pre = null) {
  const blue = Math.random() < 0.5;
  if (pre) pre(blue); // 던지는 동안 보일 자리 (킥오프: 선수들을 먼저 킥오프 자리에)
  const el = $('coin-toss');
  if (!el || globalThis.__skipPreMatch) { done(blue); return; }
  const prevPhase = phase;
  phase = 'coin'; clockPaused = true;
  setpieceHint.style.display = 'none';
  const hc = colorById(userSetup.colorId || 'blue').css, ac = colorById(userSetup.oppColorId || 'red').css;
  const nm = b => escapeHtml(teamName(b).replace(/ \(.*\)$/, ''));
  const what = kind === 'pens' ? '선공' : '킥오프';
  el.innerHTML = `<div class="cn-box"><div class="cn-title">${kind === 'pens' ? '승부차기 선공' : '킥오프'} · 동전 던지기</div>
    <div class="cn-coin" style="--end:${COIN_TOSS.spins * 360 + (blue ? 0 : 180)}deg;--ms:${COIN_TOSS.flipMs}ms">
      <div class="cn-face a" style="background:${hc}"><span>${nm(true).slice(0, 1)}</span></div>
      <div class="cn-face b" style="background:${ac}"><span>${nm(false).slice(0, 1)}</span></div></div>
    <div class="cn-teams"><span><i style="background:${hc}"></i>${nm(true)}</span><span><i style="background:${ac}"></i>${nm(false)}</span></div>
    <div class="cn-res"><b style="color:${blue ? hc : ac}">${nm(blue)}</b> ${what}</div>
    <div class="cn-skip">Space 건너뛰기</div></div>`;
  el.classList.remove('done'); el.classList.add('show');
  sndKick(0.3);
  const st = coinState = { done: false, t1: 0, t2: 0 };
  const finish = () => {
    if (st.done || coinState !== st) return;
    st.done = true; coinState = null;
    clearTimeout(st.t1); clearTimeout(st.t2);
    el.classList.remove('show', 'done');
    if (phase !== 'coin') return; // 그사이 메뉴로 나감
    phase = prevPhase === 'coin' ? 'play' : prevPhase;
    done(blue);
  };
  st.finish = finish;
  st.t1 = setTimeout(() => { if (coinState === st) { el.classList.add('done'); sndWhistle('short'); } }, COIN_TOSS.flipMs);
  st.t2 = setTimeout(finish, COIN_TOSS.flipMs + COIN_TOSS.showMs);
}
window.addEventListener('keydown', e => {
  const c = keyCodeOf(e.code); // 키 설정을 바꿨으면 바뀐 키로
  if (!coinState || (c !== 'Space' && c !== 'Enter')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  coinState.finish();
}, true);

// ===== 경기 진행 =====
function recoverStamina(amount) {
  for (const p of allPlayers()) p.stamina = Math.min(100, p.stamina + amount);
}

function startSecondHalf() {
  pendingGoalKick = null;
  half = 2;
  matchMinute = 45;
  recoverStamina(35);
  overlay.classList.remove('show');
  beginKickoff(!firstKickBlue); // 후반: 전반에 킥오프하지 않은 팀
  showMsg('후반전 시작!');
  comm.second();
  updateHud();
}

function startExtraTime() {
  half = 3;
  matchMinute = 90;
  recoverStamina(25);
  overlay.classList.remove('show');
  showMsg('연장전 전반!');
  beginKickoff(firstKickBlue); // 연장 전반: 경기 시작 때 정한 순서 그대로 (전반 킥오프 팀 — 사용자 결정)
  updateHud();
}

function startEtSecond() {
  half = 4;
  matchMinute = 105;
  recoverStamina(15);
  overlay.classList.remove('show');
  beginKickoff(!firstKickBlue); // 연장 후반: 반대 팀
  showMsg('연장전 후반!');
  updateHud();
}

function buildStatsHtml(winner) {
  const pkLine = penState && penState.blueTaken + penState.redTaken > 0
    ? `<div class="pk-under"><span>(${penState.blueGoals})</span><span>(${penState.redGoals})</span></div>` : '';
  if (pkOnly && penState) {
    // 승부차기 모드: 스코어 · (승부차기 점수) · 키커별 결과만
    const col = (log, blue) => log.map((k, i) =>
      `<div class="kick-row"><span>${i + 1}번 키커</span><span>${k.num}번 ${k.label}</span><b class="${k.ok ? 'ok' : 'no'}">${k.ok ? 'O' : 'X'}</b></div>`).join('') || '<div class="kick-row"><span>-</span></div>';
    return `
      <div class="end-teams"><span>${escapeHtml(teamName(true))}</span><span>${escapeHtml(teamName(false))}</span></div>
      <h3>${score[0]} - ${score[1]}</h3>
      ${pkLine}
      <div class="kick-cols"><div>${col(penState.blueLog, true)}</div><div>${col(penState.redLog, false)}</div></div>`;
  }
  const possTotal = stats.possession[0] + stats.possession[1] || 1;
  const possB = Math.round(stats.possession[0] / possTotal * 100);
  const possR = 100 - possB;
  return `
    <h3>${score[0]} - ${score[1]}</h3>
    ${pkLine}
    <div class="row"><span>승팀</span><span>${winner}</span></div>
    <div class="row"><span>팀</span><span>${teamName(true)} / ${teamName(false)}</span></div>
    <div class="row"><span>패스</span><span>${stats.passes[0]} / ${stats.passes[1]}</span></div>
    <div class="row"><span>점유율</span><span>${possB}% / ${possR}%</span></div>
    <div class="row"><span>슈팅</span><span>${stats.shots[0]} / ${stats.shots[1]}</span></div>
    <div class="row"><span>유효슈팅</span><span>${stats.shotsOnTarget[0]} / ${stats.shotsOnTarget[1]}</span></div>
    <div class="row"><span>득점</span><span>${stats.goals[0]} / ${stats.goals[1]}</span></div>
    <div class="row"><span>파울</span><span>${stats.fouls[0]} / ${stats.fouls[1]}</span></div>
    <div class="row"><span>옐로카드</span><span>${stats.yellows[0]} / ${stats.yellows[1]}</span></div>
    <div class="row"><span>레드카드</span><span>${stats.reds[0]} / ${stats.reds[1]}</span></div>
  `;
}

/** A코인 보상: 결과 · 경기 내용 · 리그(대회) 수준에 따라 */
let matchReward = null;
function calcReward(winner) {
  if (pkOnly || fkMode) return null;
  const won = winner === teamName(true), lost = !won && winner !== '무승부';
  const lgIdx = Math.max(0, LEAGUES.findIndex(l => l.id === userSetup.leagueId));
  const mult = isApc() ? 1.6 : LEAGUE_MULT[lgIdx] || 1;
  const items = [];
  items.push([won ? '승리' : lost ? '패배' : '무승부', won ? 1500 : lost ? 300 : 700]);
  const g = Math.min(6, score[0]);
  if (g) items.push([`득점 ${g}골`, g * 120]);
  const diff = score[0] - score[1];
  if (diff > 0) items.push([`득실차 +${diff}`, Math.min(5, diff) * 100]);
  if (score[1] === 0) items.push(['무실점', 200]);
  const sot = Math.min(15, stats.shotsOnTarget[0]);
  if (sot) items.push([`유효슈팅 ${sot}`, sot * 15]);
  const pt = stats.possession[0] + stats.possession[1] || 1;
  const poss = Math.round(stats.possession[0] / pt * 100);
  if (poss > 50) items.push([`점유율 ${poss}%`, (poss - 50) * 6]);
  let total = items.reduce((a, [, v]) => a + v, 0) * mult;
  const extra = [];
  total = Math.round(total / 10) * 10;
  return { total, items, extra, mult };
}
function giveReward(winner) {
  matchReward = calcReward(winner);
  if (!matchReward) return;
  userSetup.coins = (userSetup.coins || 0) + matchReward.total;
  const won = winner === teamName(true), lost = !won && winner !== '무승부';
  matchReward.exp = (won ? 120 : lost ? 40 : 70) + Math.min(60, score[0] * 10);
  matchReward.lvUp = addClubExp(matchReward.exp);
  saveSetup();
}
function rewardHtml() {
  const r = matchReward;
  if (!r) return '';
  const fmt = n => Math.round(n).toLocaleString();
  return `<div class="reward"><div class="rw-h"><span class="coin">A</span> 획득 A코인 <b>+${fmt(r.total)}</b></div>
    <div class="rw-items">${r.items.map(([k, v]) => `<span>${k} ${fmt(v)}</span>`).join('')}${r.mult !== 1 ? `<span>× ${isApc() ? '대회' : '리그'} 보정 ${r.mult}</span>` : ''}${r.extra.map(([k, v]) => `<span class="bonus">${k} +${fmt(v)}</span>`).join('')}</div>
    <div class="rw-sum">보유 ${fmt(userSetup.coins || 0)} A코인 · 구단 EXP +${r.exp || 0}${r.lvUp ? ` · <b class="lvup">레벨 업! Lv.${ensureClub().lv}</b>` : ''}</div>${r.lvUp ? `<div class="rw-lv">🎁 레벨 업 보상: ${rewardText(lastLevelReward)} — '내 아이템'에서 확인</div>` : ''}</div>`;
}

function endMatch(forceWinner = null) {
  if (!pkOnly && !fkMode) sndWhistle('end');
  phase = 'ended';
  clockPaused = true;
  inPens = false;
  setpiece = null;
  setpieceHint.style.display = 'none';
  if (half <= 2) matchMinute = 90;
  else matchMinute = 120;
  const winner = forceWinner || (score[0] > score[1] ? teamName(true) : score[1] > score[0] ? teamName(false) : '무승부');
  overlayTitle.textContent = '경기 종료';
  overlaySub.textContent = winner === '무승부' ? '무승부' : `승: ${winner}${penState ? ' (승부차기)' : ''}`;
  spaceHint.textContent = 'SPACE — 메뉴로';
  spaceHint.style.display = 'block';
  statsBox.style.display = 'block';
  giveReward(winner);
  let seasonHtml = '';
  if (apcOpp?.kind === 'league') seasonHtml = seasonRecordUserResult();
  else if (apcOpp) apcRecordUserResult(winner === teamName(true));
  spaceHint.textContent = apcOpp?.kind === 'league' ? 'SPACE — 리그 순위표로' : apcOpp ? 'SPACE — 대회로' : 'SPACE — 메뉴로';
  statsBox.innerHTML = buildStatsHtml(winner) + rewardHtml() + seasonHtml;
  if (!pkOnly) setTimeout(() => comm.end(winner), 1300);
  overlay.classList.add('show');
  updateHud();
}

// ===== 승부차기 =====
/** 페널티 실력 (페널티 킥 65% + 골 결정력 35%, 체력 반영) */
function penRating(p) { return statMul(p, 'penalty') * 0.6 + statMul(p, 'finishing') * 0.25 + statMul(p, 'composure') * 0.15; }
function penOrder(team) {
  // 페널티 실력 순, 키퍼는 마지막
  const rank = { ST: 0, WG: 1, MF: 2, FB: 3, CB: 4, GK: 5 }; // 실력이 같으면 공격수부터
  return fieldPlayers(team).sort((a, b) => (a.role === 'GK') - (b.role === 'GK') || penRating(b) - penRating(a) || (rank[a.role] ?? 3) - (rank[b.role] ?? 3));
}
/** 내 팀 기본 순서: 저장된 순서 → 나머지는 실력 순 */
function myPenOrder() {
  const avail = fieldPlayers(teamA);
  const saved = (userSetup.pkOrder || []).map(n => avail.find(p => p.num === n)).filter(Boolean);
  const rest = penOrder(teamA).filter(p => !saved.includes(p));
  return [...saved, ...rest];
}

// ----- 승부차기 키커 순서 설정 화면 -----
let penOrderUi = null;
function openPenOrder() {
  phase = 'pen_order';
  penOrderUi = { order: myPenOrder(), cur: 0, sel: -1 };
  setMatchHudVisible(false);
  setpieceHint.style.display = 'none';
  $('pen-order')?.classList.add('show');
  renderPenOrder();
  if (globalThis.__autoPenOrder) confirmPenOrder(); // (자동 테스트)
}
function penOrderClick(i) {
  const u = penOrderUi;
  if (!u) return;
  u.cur = i;
  if (u.sel < 0) u.sel = i;
  else {
    if (u.sel !== i) [u.order[u.sel], u.order[i]] = [u.order[i], u.order[u.sel]];
    u.sel = -1;
  }
  renderPenOrder();
}
function renderPenOrder() {
  const el = $('pen-order');
  const u = penOrderUi;
  if (!el || !u) return;
  const css = colorById(userSetup.colorId || 'blue').css;
  const v = (p, k) => Math.round((p.customStats?.[k] ?? STAT_BASE) - staminaPenalty(p));
  const bars = (p) => {
    const n = Math.max(1, Math.ceil((p.stamina ?? 100) / 20));
    let h = '';
    for (let i = 0; i < 5; i++) h += `<i class="${i < n ? 'on' : ''} ${n <= 2 ? 'low' : ''}"></i>`;
    return `<span class="po-bars">${h}</span>`;
  };
  const top = u.order[u.cur] || u.order[0];
  const rows = u.order.map((p, i) => `
    <div class="po-row ${i === u.cur ? 'cur' : ''} ${i === u.sel ? 'sel' : ''} ${i < 5 ? 'first5' : ''}" data-i="${i}">
      <span class="po-n">${i + 1}</span>
      <span class="po-name">${faceImg('sm', p.tpl)}<b class="po-pos">${escapeHtml(p.label)}</b>${p.num}번 ${p.role === 'GK' ? '골키퍼' : escapeHtml(p.position || p.label)}</span>
      <span>${v(p, 'penalty')}</span><span>${v(p, 'finishing')}</span><span>${v(p, 'shotPower')}</span><span>${bars(p)}</span>
    </div>`).join('');
  el.innerHTML = `
    <div class="po-box">
      <div class="po-head">
        <svg class="po-crest" viewBox="0 0 64 72">${crestSvg(css, (teamName(true)[0] || 'A').toUpperCase())}</svg>
        <span class="po-club">${escapeHtml(teamName(true))}</span>
      </div>
      <div class="po-sub">승부차기 키커 선택</div>
      <div class="po-top">
        <div class="po-face">${faceImg('', top.tpl)}</div>
        <div class="po-topname"><b class="po-pos">${escapeHtml(top.label)}</b> ${top.num}번 선수</div>
        <div class="po-stat"><small>페널티 킥</small><b>${v(top, 'penalty')}</b></div>
        <div class="po-stat"><small>골 결정력</small><b>${v(top, 'finishing')}</b></div>
        <div class="po-stat"><small>슛 파워</small><b>${v(top, 'shotPower')}</b></div>
        <div class="po-ring"><small>수행능력</small>${bars(top)}</div>
      </div>
      <div class="po-th"><span>순서</span><span>선수명</span><span>페널티 킥</span><span>골 결정력</span><span>슛 파워</span><span>수행능력</span></div>
      <div class="po-list">${rows}</div>
      <div class="po-foot">
        <span class="po-help">${u.sel >= 0 ? `<b>${u.sel + 1}번</b>과 바꿀 선수를 고르세요` : '선수를 두 번 골라 순서를 바꿔요'} · <kbd>↑</kbd><kbd>↓</kbd> 이동 · <kbd>Space</kbd> 선택 · <kbd>Enter</kbd> 준비 완료</span>
        <button type="button" class="po-ready" id="btn-pen-ready">준비 완료</button>
      </div>
    </div>`;
  el.querySelectorAll('.po-row').forEach(r => r.addEventListener('click', () => penOrderClick(Number(r.dataset.i))));
  $('btn-pen-ready')?.addEventListener('click', confirmPenOrder);
}
function penOrderKey(code) {
  const u = penOrderUi;
  if (!u) return;
  if (code === 'ArrowUp') { u.cur = (u.cur + u.order.length - 1) % u.order.length; renderPenOrder(); }
  else if (code === 'ArrowDown') { u.cur = (u.cur + 1) % u.order.length; renderPenOrder(); }
  else if (code === 'Space' || code === 'KeyD') penOrderClick(u.cur);
  else if (code === 'Enter') confirmPenOrder();
}
function confirmPenOrder() {
  if (phase !== 'pen_order' || !penOrderUi) return;
  userSetup.pkOrder = penOrderUi.order.map(p => p.num);
  saveSetup();
  penState.blueOrder = penOrderUi.order.slice();
  penOrderUi = null;
  $('pen-order')?.classList.remove('show');
  setMatchHudVisible(true);
  // 동전 던지기로 먼저 차는 팀 — 던지는 동안 첫 키커 · 키퍼를 자리에 세워 둠
  coinToss('pens', () => { showMsg('승부차기!', 2000); setpieceHint.style.display = 'block'; },
    blue => { penState.kickerBlue = blue; setupPenKick(); });
}

function startPenaltyShootout() {
  inPens = true;
  clockPaused = true;
  overlay.classList.remove('show');
  penState = {
    blueTaken: 0, redTaken: 0, blueGoals: 0, redGoals: 0,
    sudden: false, waiting: false, kickerBlue: true, shotTimer: 0,
    blueOrder: penOrder(teamA), redOrder: penOrder(teamB),
    blueHist: [], redHist: [], blueLog: [], redLog: [], curTaker: null,
  };
  openPenOrder(); // 키커 순서를 정한 뒤 시작
}

/** 이번 킥 결과(성공/실패)에 따라 승부차기가 끝날 수 있는지 */
function penWouldEnd(scored) {
  let b = penState.blueTaken, r = penState.redTaken, bg = penState.blueGoals, rg = penState.redGoals;
  if (penState.kickerBlue) { b++; if (scored) bg++; } else { r++; if (scored) rg++; }
  if (!penState.sudden) {
    if (bg > rg + (5 - r) || rg > bg + (5 - b)) return true;
    if (b >= 5 && r >= 5) return bg !== rg;
    return false;
  }
  return b === r && bg !== rg;
}

// ----- 결정적인 킥: 키커가 공을 들고 와서 직접 세팅하는 장면 -----
let penPostRec = 0;
function startPenCut() {
  const p = setpiece.taker;
  const gs = setpiece.teamBlue ? 1 : -1;
  const sx = setpiece.x, sz = setpiece.z;
  setpiece.cut = {
    t: 0, T: 86,
    from: { x: sx - gs * 7, z: sz + gs * 2.5 * penSide(p) },
    spot: { x: sx, z: sz },
    place: { x: sx - gs * 0.55, z: sz },
    back: { x: p.x, z: p.z }, // 원래 도움닫기 자리
  };
  p.x = setpiece.cut.from.x; p.z = setpiece.cut.from.z;
  showMsg('결정적인 순간!', 1800);
  setpieceHint.textContent = `◆ 결정적인 킥 — ${teamName(setpiece.teamBlue)} ${p.num}번이 공을 세팅합니다 · Space 건너뛰기`;
}
function endPenCut() {
  const c = setpiece?.cut;
  if (!c) return;
  const p = setpiece.taker;
  p.x = c.back.x; p.z = c.back.z; p.vx = p.vz = 0; p.crouch = 0; p.placeK = null;
  [p.faceX, p.faceZ] = norm2(c.spot.x - p.x, c.spot.z - p.z);
  ball.x = c.spot.x; ball.z = c.spot.z; ball.y = BALL_R;
  setpiece.cut = null;
  const n = (setpiece.teamBlue ? penState.blueTaken : penState.redTaken);
  setpieceHint.textContent = setpiece.teamBlue ? '방향키 + D 슛' : '방향키 + D 다이빙';
  if (!setpiece.teamBlue) p.aiTimer = 45;
}
function updatePenCut() {
  const c = setpiece?.cut;
  if (!c || phase !== 'setpiece') return;
  const p = setpiece.taker;
  c.t++;
  const walk = (a, b, k) => {
    const nx = lerp(a.x, b.x, k), nz = lerp(a.z, b.z, k);
    p.vx = nx - p.x; p.vz = nz - p.z;
    p.x = nx; p.z = nz;
  };
  if (c.t <= 36) {                                   // 공을 들고 걸어옴
    walk(c.from, c.place, c.t / 36);
    [p.faceX, p.faceZ] = norm2(c.place.x - c.from.x, c.place.z - c.from.z);
    holdBallInHands(p);
  } else if (c.t <= 58) {                            // 쭈그려 앉아 공을 내려놓음
    p.vx = p.vz = 0;
    const k = (c.t - 36) / 22;
    p.crouch = Math.sin(Math.PI * k); p.placeK = k;
    [p.faceX, p.faceZ] = norm2(c.spot.x - p.x, c.spot.z - p.z);
    placeBallDown(p, k, c.spot);
  } else if (c.t <= c.T) {                           // 뒷걸음으로 도움닫기 자리로
    p.crouch = 0; p.placeK = null;
    walk(c.place, c.back, (c.t - 58) / (c.T - 58));
    [p.faceX, p.faceZ] = norm2(c.spot.x - p.x, c.spot.z - p.z);
    ball.x = c.spot.x; ball.z = c.spot.z; ball.y = BALL_R;
  } else endPenCut();
  ball.vx = ball.vy = ball.vz = 0;
}

function setupPenKick() {
  clearCelebrations();
  replayBadge.classList.remove('show');
  replayMode = null;
  for (const p of allPlayers()) { p.dive = 0; p.diveZ = null; p.saveRoll = false; }
  const blueTurn = penState.kickerBlue;
  const order = blueTurn ? penState.blueOrder : penState.redOrder;
  const n = blueTurn ? penState.blueTaken : penState.redTaken;
  const taker = order[n % order.length];
  const penX = blueTurn ? FIELD_W / 2 - PEN_SPOT : -FIELD_W / 2 + PEN_SPOT;
  penState.waiting = false;
  penState.pendingResult = undefined;
  penState.decisive = penWouldEnd(true) || penWouldEnd(false);
  penState.curTaker = taker;
  penCam = { x: penX, z: 0, gs: blueTurn ? 1 : -1 };
  beginSetpiece('penalty', blueTurn, penX, 0, { taker });
  setpieceHint.textContent = blueTurn ? '방향키 + D 슛' : '방향키 + D 다이빙';
  setpieceHint.style.display = 'block';
  penPostRec = 0;
  if (penState.decisive) { recCount = 0; recHead = 0; } // 이번 킥만 녹화 (이전 킥 장면이 섞이지 않게)
  const myGk = teamA.find(p => p.role === 'GK' && !p.sentOff);
  if (myGk) { myGk.diveUsed = false; myGk.userSave = false; myGk.autoSaved = false; myGk.dive = 0; myGk.jumpY = 0; myGk.z = 0; }
  if (!blueTurn && myGk) {
    activeIdx = teamA.indexOf(myGk);
    setpieceHint.textContent = '방향키 + D 다이빙';
  }
  if (penState.decisive) startPenCut();
  updateHud();
}

function penMiss() {
  if (!penState || penState.pendingResult !== undefined) return;
  penState.pendingResult = false;
  phase = 'goal_pause';
  goalPauseTimer = penWouldEnd(false) ? 1 : 55;
  showMsg('실축!', 1000);
}

/** 승부차기 슛이 멈추거나 막혔는데 판정이 없으면 실축 처리 (예전엔 여기서 게임이 멈췄음) */
function watchPenShot() {
  if (!inPens || !penState || !penState.waiting || phase !== 'play') return;
  penState.shotTimer++;
  const slow = Math.hypot(ball.vx, ball.vz) < 0.05 && ball.y <= BALL_R + 0.02;
  if (penState.shotTimer > 150 || (penState.shotTimer > 20 && slow) || ball.blockedShot) penMiss();
}

function resolvePenKick(scored) {
  if (!penState) return;
  if (penState.kickerBlue) {
    penState.blueTaken++;
    if (scored) penState.blueGoals++;
    penState.blueHist.push(!!scored);
    penState.blueLog.push({ num: penState.curTaker?.num, label: penState.curTaker?.label, ok: !!scored });
  } else {
    penState.redTaken++;
    if (scored) penState.redGoals++;
    penState.redHist.push(!!scored);
    penState.redLog.push({ num: penState.curTaker?.num, label: penState.curTaker?.label, ok: !!scored });
  }
  penState.lastKick = { blue: penState.kickerBlue, scored: !!scored, taker: penState.curTaker };
  penState.kickerBlue = !penState.kickerBlue;
  penState.waiting = false;
  penState.pendingResult = undefined;

  const b = penState.blueTaken, r = penState.redTaken;
  const bg = penState.blueGoals, rg = penState.redGoals;
  const winner = () => startPenCelebration(bg > rg);

  if (!penState.sudden) {
    if (bg > rg + (5 - r) || rg > bg + (5 - b)) return winner();
    if (b >= 5 && r >= 5) {
      if (bg !== rg) return winner();
      penState.sudden = true;
    }
  } else if (b === r && bg !== rg) {
    return winner();
  }
  setupPenKick();
}

// 이긴 팀 선수들이 센터서클에서 키퍼에게 달려가 안아주고 헹가래
let celeb = null;
function startPenCelebration(blueWon) {
  const team = blueWon ? teamA : teamB;
  const last = penState?.lastKick;
  const heroKicker = !!(last && last.scored && last.blue === blueWon && last.taker);
  const gk = heroKicker ? last.taker : (team.find(p => p.role === 'GK' && !p.sentOff) || team[0]);
  const mates = team.filter(p => p !== gk && !p.sentOff);
  let meet;
  if (heroKicker) {
    // 결승골 넣은 키커: 코너 쪽으로 달려가며 환호
    const gs = blueWon ? 1 : -1;
    meet = { x: gs * (FIELD_W / 2 - 9), z: (gk.z >= 0 ? 1 : -1) * 16 };
  } else {
    const gs = gk.isBlue ? -1 : 1; // 키퍼가 지키는 골문 쪽
    meet = { x: gs * (FIELD_W / 2 - 14), z: 0 };
  }
  penWinnerName = teamName(blueWon);
  celeb = { t: 0, blueWon, gk, mates, meet, from: { x: gk.x, z: gk.z }, heroKicker };
  // 동료들은 센터서클에서 출발해 약 2.5초 만에 도착하도록 속도를 맞춤
  for (const p of mates) p.celebSpd = Math.max(SPRINT0 * 0.62, Math.hypot(meet.x - p.x, meet.z - p.z) / 205);
  inPens = false;
  phase = 'pen_celebrate';
  setpiece = null;
  penAim.visible = false;
  setpieceHint.style.display = 'none';
  setpieceHint.textContent = heroKicker
    ? `🏆 ${teamName(blueWon)} ${gk.num}번 결승골! · Space 건너뛰기`
    : `🏆 ${teamName(blueWon)} 승부차기 승리! 키퍼 선방 · Space 건너뛰기`;
  showMsg(`${teamName(blueWon)} 승리!`, 2600);
  setCrowdStanding(true);
  crowdExcite = 1;
  setMatchHudVisible(false);
  $('cine')?.classList.add('show');
  ball.owner = null; ball.holdByGk = null;
  for (const p of allPlayers()) { p.dive = 0; p.jumpY = 0; p.cheer = 0; p.lying = 0; }
}
function updatePenCelebration() {
  const c = celeb;
  if (!c) return;
  c.t++;
  const gk = c.gk;
  // 키퍼: 골문에서 앞으로 달려 나옴
  const runK = clamp(c.t / 160, 0, 1);
  if (c.t <= 160) {
    const nx = lerp(c.from.x, c.meet.x, runK), nz = lerp(c.from.z, c.meet.z, runK);
    gk.vx = nx - gk.x; gk.vz = nz - gk.z; gk.x = nx; gk.z = nz;
    if (Math.hypot(gk.vx, gk.vz) > 0.01) [gk.faceX, gk.faceZ] = norm2(gk.vx, gk.vz);
  } else { gk.vx = gk.vz = 0; }
  gk.cheer = 1;
  // 동료들: 키퍼에게 달려가 둘러쌈
  c.mates.forEach((p, i) => {
    const a = (i / c.mates.length) * Math.PI * 2;
    const r = c.t < 255 ? 0.95 : 1.15;
    const tx = gk.x + Math.cos(a) * r, tz = gk.z + Math.sin(a) * r;
    const d = Math.hypot(tx - p.x, tz - p.z);
    const spd = Math.min(d, p.celebSpd || SPRINT0 * 1.5);
    const [dx, dz] = norm2(tx - p.x, tz - p.z);
    p.vx = dx * spd; p.vz = dz * spd;
    p.x += p.vx; p.z += p.vz;
    if (d > 0.3) { p.faceX = dx; p.faceZ = dz; } else [p.faceX, p.faceZ] = norm2(gk.x - p.x, gk.z - p.z);
    p.cheer = d < 3 ? 1 : 0.5;
  });
  // 헹가래: 3번 공중으로
  if (c.t > 258 && c.t <= 258 + 2 * 60) {
    const k = ((c.t - 258) % 60) / 60;
    gk.jumpY = Math.sin(Math.PI * k) * (c.heroKicker ? 0.7 : 2.4);
    gk.lying = c.heroKicker ? 0 : 1;
    for (const p of c.mates) if (dist2(p, gk) < 2) p.cheer = 1 + Math.sin(Math.PI * k);
  } else if (c.t > 258 + 2 * 60) { gk.jumpY = Math.max(0, gk.jumpY - 0.07); gk.lying = Math.max(0, gk.lying - 0.05); }
  // 진 팀: 제자리에 멈춰 고개 숙임
  for (const p of (c.blueWon ? teamB : teamA)) { p.vx = p.vz = 0; p.cheer = 0; }
  updateBallFree();
  if (c.t >= 385) finishPenCelebration();
}
function finishPenCelebration() {
  if (!celeb) return;
  for (const p of allPlayers()) { p.cheer = 0; p.lying = 0; p.jumpY = 0; }
  celeb = null;
  clearCelebrations();
  $('cine')?.classList.remove('show');
  setMatchHudVisible(true);
  setpieceHint.style.display = 'none';
  startPenReplay(); // 세리머니 다음에 결정적 장면 리플레이
}

function triggerHalftime() {
  pendingGoalKick = null;
  phase = 'halftime';
  sndWhistle('half');
  setTimeout(() => comm.half(), 900);
  clockPaused = true;
  if (half === 1) matchMinute = 45;
  else if (half === 3) matchMinute = 105;
  overlayTitle.textContent = half === 3 ? '연장 전반 종료' : '전반 종료';
  overlaySub.textContent = half === 3 ? '연장 후반을 준비하세요' : '후반전을 준비하세요';
  spaceHint.textContent = 'SPACE 를 누르세요';
  spaceHint.style.display = 'block';
  statsBox.style.display = 'block';
  statsBox.innerHTML = buildStatsHtml('—');
  overlay.classList.add('show');
  updateHud();
}

function updateTimer() {
  if (clockPaused || phase !== 'play') return;
  matchMinute += FIXED_DT * MATCH_CLOCK.rate * (half <= 2 ? MATCH_CLOCK.regK : 1); // 시뮬레이션 1초 = 경기 40초 × regK (정규 시간만)
  if (half === 1 && matchMinute >= 45) {
    matchMinute = 45;
    triggerHalftime();
  } else if (half === 2 && matchMinute >= 90) {
    matchMinute = 90;
    if (score[0] === score[1] && isApc()) startPenaltyShootout(); // 토너먼트: 무승부면 바로 승부차기
    else endMatch();               // 리그: 연장 없이 종료 (무승부 가능)
  } else if (half === 3 && matchMinute >= 105) {
    matchMinute = 105;
    triggerHalftime();
  } else if (half === 4 && matchMinute >= 120) {
    matchMinute = 120;
    if (score[0] === score[1]) startPenaltyShootout();
    else endMatch();
  }
}
