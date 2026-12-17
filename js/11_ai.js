// APEX FOOTBALL — 11_ai.js
// AI · 루즈볼/수비 AI · 전술 · 전담 역할 · AI 판단 헬퍼
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== AI =====
/** 키퍼 위치: 골라인 중앙과 공(가진 선수)을 잇는 직선 위.
 *  공이 가까울수록 그 선을 따라 조금 앞으로 나와 각도를 좁힘 */
function roleTargetGk(p) {
  const attackSign = p.isBlue ? 1 : -1;
  const ownGoalX = -attackSign * (FIELD_W / 2);
  const carrier = ball.owner || ball.holdByGk;
  const boxMinX = p.isBlue ? -FIELD_W / 2 : FIELD_W / 2 - PEN_W;
  const boxMaxX = p.isBlue ? -FIELD_W / 2 + PEN_W : FIELD_W / 2;
  const threatX = carrier && carrier !== p ? carrier.x : ball.x;
  const threatZ = carrier && carrier !== p ? carrier.z : ball.z;
  const [ldx, ldz] = norm2(threatX - ownGoalX, threatZ);
  const dist = Math.hypot(threatX - ownGoalX, threatZ);
  const gkPos = gkm(p, 'gkPositioning');
  // 멀면 골라인 1~2m 앞, 가까워지면 최대 6m까지 선을 따라 전진 (상대와는 1.5m 이상 거리)
  let adv = dist > 40 ? 1.5 : dist > 20 ? 1.5 + (40 - dist) * 0.1 : 3.5 + (20 - dist) * 0.15;
  adv *= 0.85 + gkPos * 0.2;
  if (p.tacRole === 'sweeper') adv += dist > 25 ? 4 : 1.5;   // 스위퍼 키퍼: 더 앞에서 뒷공간 커버
  // 1대1: 공 가진 상대가 18m 안이고 사이에 우리 수비가 없으면, 위치선정이 좋을수록 더 나와서 각도를 좁힘
  let oneOnOne = false;
  if (carrier && carrier !== p && carrier.isBlue !== p.isBlue && dist < STAT_FX.gk1v1.d) {
    oneOnOne = !fieldPlayers(p.isBlue ? teamA : teamB).some(d => d.role !== 'GK' && Math.hypot(d.x - ownGoalX, d.z) < dist - 0.5 && segPointDist(d.x, d.z, carrier.x, carrier.z, ownGoalX, 0) < 2.5);
    if (oneOnOne) adv += Math.max(0, gkPos - 0.3) * STAT_FX.gk1v1.k;
  }
  adv = clamp(Math.min(adv, dist - 1.5), 0.5, p.tacRole === 'sweeper' ? 10 : oneOnOne ? STAT_FX.gk1v1.max : 6.5);
  let tx = ownGoalX + ldx * adv;
  let tz = ldz * adv;
  tx = clamp(tx, boxMinX + 0.3, boxMaxX - 0.3);
  const shotComing = !ball.owner && ball.lastShot;
  const close = dist < 20;
  const baseSpd = WALK * 0.5 * (shotComing ? 0.6 : close ? 0.9 : 0.55) * statMul(p, 'speed') * (0.9 + gkPos * 0.15);
  // 띄운 패스가 우리 박스 안에 떨어지면, 먼저 닿을 수 있을 때 낙하지점으로 나가서 잡음
  const land = !ball.lastShot ? predictLanding() : null;
  if (land && inPenaltyBox(land.x, land.z, p.isBlue)) {
    const gkT = Math.max(0, Math.hypot(land.x - p.x, land.z - p.z) - 1) / (SPRINT * 0.8 * statMul(p, 'speed'));
    if (gkT < land.t + 6) return { tx: land.x, tz: land.z, speed: SPRINT * 0.85, boxMinX, boxMaxX };
  }
  return { tx, tz, speed: baseSpd, boxMinX, boxMaxX };
}

/** 키 · 몸무게 체감 (아주 미세하게): 무거울수록 최고 속도 · 가속이 아주 조금 느리지만 몸싸움이 조금 강함 · 키가 클수록 공중볼에 조금 유리 */
const bodySpeedMul = p => clamp(1 - Math.max(0, (p.weight || 76) - 76) * STAT_FX.body.wSpd - ((p.height || 181) - 181) * 0.0004, 0.95, 1.02); // 무거우면 약간 느림
const bodyStrengthMul = p => clamp(1 + ((p.weight || 76) - 76) * STAT_FX.body.wStr, 0.92, 1.08);  // 체중: 몸싸움 유리
const bodyReachAdd = p => clamp(((p.height || 181) - 181) * STAT_FX.body.hReach, -0.12, 0.12); // 키: 공중볼에 닿는 높이
function maxRunSpeed(p) {
  return (p.role === 'GK' ? SPRINT * 0.88 * GK_SLOW.k : SPRINT) * statMul(p, 'speed') * sprintMult(p) * bodySpeedMul(p); // 키퍼 × GK_SLOW
}

function moveToward(p, tx, tz, speed) {
  speed = Math.min(speed, maxRunSpeed(p));
  const [dx, dz] = norm2(tx - p.x, tz - p.z);
  const d = Math.hypot(tx - p.x, tz - p.z);
  if (d < 0.4) { p.vx *= 0.7; p.vz *= 0.7; return; }
  steerVel(p, dx * speed, dz * speed);
  p.faceX = dx; p.faceZ = dz;
}
/** AI 속도 맞추기: 빨라질 땐 가속력만큼 · 꺾을 땐 민첩성 · 밸런스만큼 (느려질 땐 빠르게) */
function steerVel(p, tvx, tvz) {
  const cur = Math.hypot(p.vx, p.vz), tgt = Math.hypot(tvx, tvz);
  const cos = cur > 0.01 && tgt > 0.01 ? (p.vx * tvx + p.vz * tvz) / (cur * tgt) : 1;
  const A = STAT_FX.accel, T = STAT_FX.aiTurn;
  const w = clamp((1 - cos) / 1.2, 0, 1);
  const a = (tgt > cur ? A.lo + sm(p, 'accel') * A.k : 0.35) * (1 - w) + clamp(T.lo + sm(p, 'agility') * T.agi + sm(p, 'balance') * T.bal, 0.08, 0.6) * w;
  p.vx += (tvx - p.vx) * a; p.vz += (tvz - p.vz) * a;
}

function inPenaltyBox(x, z, blueBox) {
  if (blueBox) return x <= -FIELD_W / 2 + PEN_W && Math.abs(z) <= PEN_H / 2;
  return x >= FIELD_W / 2 - PEN_W && Math.abs(z) <= PEN_H / 2;
}

let lastPossessor = null, prevPossessor = null;
let matchGoals = [];
function touchBall(p) {
  lastToucher = p;
  ball.loftMark = false;
  let cause = nextTouchCause;
  if (ball.pass && p !== ball.pass.from) {
    const r = p.isBlue === ball.pass.team ? (p === ball.pass.to ? 'success' : 'success_other') : 'intercept';
    if (r === 'intercept') cause = 'intercept';
    resolvePass(r, p);
  }
  if (lastPossTeam !== null && p.isBlue !== lastPossTeam) {
    const why = { intercept: '패스 가로채기', tackle: '태클', loose: '루즈볼' }[cause || 'loose'] || cause;
    emitEvent('turnover', { by: p, cause: cause || 'loose', msg: `소유권 변경 (${why}) → ${pname2(p)}` });
  }
  lastPossTeam = p.isBlue;
  nextTouchCause = null;
  if (p !== lastPossessor) { prevPossessor = lastPossessor; lastPossessor = p; }
  if (ball.indirect && p !== ball.indirectKicker) ball.indirect = false;
}

function registerSave(gk) {
  if (!ball.lastShot) return;
  sndOoh(1.1);
  if (inPens) comm.pkMiss(); else comm.save();
  const shooter = ball.shotTeamBlue === true ? 0 : ball.shotTeamBlue === false ? 1 : (gk.isBlue ? 1 : 0);
  stats.shotsOnTarget[shooter]++;
}

function aiGk(p) {
  if (p.sentOff) return;
  const t = roleTargetGk(p);

  if (ball.holdByGk === p && !p.isBlue) {
    const edge = FIELD_W / 2 - PEN_W + 3;
    moveToward(p, edge, clamp(p.z * 0.7, -GOAL_W, GOAL_W), WALK * 0.35 * GK_SLOW.k);
    p.x = clamp(p.x, t.boxMinX + 0.5, t.boxMaxX - 0.5);
    p.z = clamp(p.z, -PEN_H / 2 + 1, PEN_H / 2 - 1);
    p.faceX = -1;
    return;
  }

  // 경기 중 슛 대응 (승부차기 · 페널티 제외): 보고 판단 → 제자리 선방 / 타이밍 맞춰 다이빙 / 빗나가는 슛은 지켜봄
  if (!inPens && !p.penDive && gkShotLogic(p)) return;
  if (p.gs) p.gs = null;

  moveToward(p, t.tx, t.tz, t.speed);
  p.x = clamp(p.x, t.boxMinX + 0.5, t.boxMaxX - 0.5);
  p.z = clamp(p.z, -PEN_H / 2 + 1, PEN_H / 2 - 1);

  // 페널티: 정해 둔 쪽으로 반응 시간 뒤에 다이빙
  if (p.penDive) {
    if (p.penDive.delay-- > 0) return;
    const pd = p.penDive;
    p.penDive = null;
    p.dive = GK_PEN_DIVE_F();
    p.diveZ = pd.z;
    p.diveDir = Math.sign((pd.z - p.z) * (p.isBlue ? 1 : -1)) || 0;
    p.diveHigh = pd.high;
    p.saveRoll = true; // 공이 손 닿는 곳으로 오면 막음
  }
  // 다이빙 중: 예측 지점으로 몸을 날리고, 성공 판정이면 공이 손에 닿을 때 처리
  if (p.dive > 0 && p.diveZ != null) {
    p.z = lerp(p.z, clamp(p.diveZ, -GOAL_W / 2 - 0.5, GOAL_W / 2 + 0.5), (inPens ? 0.16 : 0.11) * GK_SLOW.k); // × GK_SLOW
    const prog = 1 - p.dive / GK_PEN_DIVE_F();
    p.jumpY = Math.max(0, Math.sin(Math.PI * clamp(prog * 1.4, 0, 1)) * (p.diveHigh ? 0.75 : 0.35));
    const reachH = p.diveHigh ? 2.7 : 2.1;
    if (p.saveRoll && !ball.owner && !ball.holdByGk && dist2(p, ball) < (inPens ? (ball.y < 0.7 ? 1.35 : 1.15) : 1.35) && ball.y < reachH) {
      p.saveRoll = false;
      executeSave(p);
    }
    return;
  }

  if (inPens && !ball.owner && !ball.holdByGk && ball.lastShot && ball.shotTeamBlue !== p.isBlue) {
    const reaction = gkm(p, 'reaction');
    const diving = gkm(p, 'diving');
    const ownGoalX = p.isBlue ? -FIELD_W / 2 : FIELD_W / 2;
    const toLine = ball.vx !== 0 ? (ownGoalX - ball.x) / ball.vx : -1;
    if (toLine <= 0 || toLine > 40) return;
    const d = dist2(p, ball);
    if (d > 9) return;
    const crossZ = ball.z + ball.vz * toLine;
    const crossY = ball.y + ball.vy * toLine - 0.5 * GRAVITY * toLine * toLine;
    if (Math.abs(crossZ) > GOAL_W / 2 + 0.4 || crossY > GOAL_H + 0.3) return; // 빗나가는 슛은 지켜봄
    const reactFrames = 2 + (1.1 - reaction) * 10;
    const gap = Math.abs(crossZ - p.z);
    const reach = 1.2 + diving * 2.5 + Math.max(0, toLine - reactFrames) * WALK * 0.3;
    const spd = Math.hypot(ball.vx, ball.vz);
    let chance = gap > reach ? 0 : clamp(1 - gap / (reach + 0.4), 0.05, 0.95) * (0.55 + reaction * 0.4);
    chance *= clamp(1.35 - spd * 0.35, 0.55, 1.05);
    if (crossY > 1.9) chance *= 0.75;          // 위쪽 구석은 막기 어렵다
    if (toLine < reactFrames) chance *= 0.4;   // 너무 가까운 슛
    if (ball.curl) chance *= 1 - ball.curl * 0.5; // 크게 휘어 들어오는 공은 예측이 어려움
    if (ball.powerShot) chance *= 0.75;          // 파워 슛은 빨라서 막기 어려움
    p.dive = 30;
    p.diveZ = crossZ;
    p.diveDir = Math.sign((crossZ - p.z) * (p.isBlue ? 1 : -1)) || 1;
    p.saveRoll = Math.random() < chance;
  }
}

/** 공이 키퍼가 서 있는 x 평면(또는 골라인)에 올 때의 z · y · 남은 프레임 — 실제 물리로 미리 계산 */
function predictShotAt(planeX, goalX) {
  const b = { ...ball };
  const dir = Math.sign(goalX) || 1;
  let atPlane = null;
  for (let i = 1; i < 150; i++) {
    stepBallPhysics(b);
    if (!atPlane && dir * b.x >= dir * planeX) atPlane = { z: b.z, y: b.y, t: i };
    if (dir * b.x >= dir * goalX) return { plane: atPlane || { z: b.z, y: b.y, t: i }, line: { z: b.z, y: b.y, t: i } };
    if (Math.hypot(b.vx, b.vz) < 0.05) break;
  }
  return atPlane ? { plane: atPlane, line: null } : null;
}
/**
 * 키퍼 슛 대응 (실제 키퍼처럼)
 *  1) 반응 시간 동안은 그대로 (반응 속도 능력치)
 *  2) 공 궤적을 보고 판단: 빗나가면 지켜봄 · 몸 가까이 오면 제자리에서 손으로 · 멀면 타이밍 맞춰 다이빙
 *  3) 손이 실제로 공에 닿아야 선방 — 끝으로 겨우 닿을수록 · 빠를수록 놓치기 쉬움
 */
// 키퍼 선방 설정값 (사용자 요청 '키퍼 능력치에 따른 성능 조금 줄여줘 · 캐칭은 많이 하향 · 대부분 쳐내기')
// statK: 슛 막을 때 쓰는 키퍼 능력치(다이빙 · 핸들링 · 반응 · 위치선정) 효과 배율 (예전 1)
// 잡을 확률 = clamp(catchBase + 핸들링 × catchHand − 공 속도 × catchSpd, catchMin, catchMax) — 못 잡으면 쳐냄 (예전 0.3 + ×0.45 − ×0.12 · 0.2~0.85)
// 골키퍼 움직임 30% 느리게 (사용자 요청 '골키퍼 움직임(행동) 30% 느리게' · 사용자 결정: 모든 키퍼 움직임 · AI · 사람 모두)
//  k = 속도 배율 → 이동(자리 잡기 · 앞으로 나오기 · 공 쫓기 · 사람 조작) · 옆걸음 · 다이빙 속도 · 페널티 다이빙은 × k,
//  반응 시간 · 점프 · 다이빙 동작 시간은 ÷ k (같은 비율로 길어짐)
const GK_SLOW = { k: 0.7 };
const GK_PEN_DIVE_F = () => Math.round(40 / GK_SLOW.k); // 페널티 다이빙 동작 프레임 (예전 40)
const GK_SAVE = { statK: 0.8, catchBase: 0.09, catchHand: 0.3, catchSpd: 0.12, catchMin: 0.05, catchMax: 0.4 };
const gkSaveStat = (p, k) => gkm(p, k) * GK_SAVE.statK;
function gkShotLogic(p) {
  const shot = !ball.owner && !ball.holdByGk && ball.lastShot && ball.shotTeamBlue !== p.isBlue;
  if (!shot) return false;
  const G = TUNE.gk;
  const goalX = p.isBlue ? -FIELD_W / 2 : FIELD_W / 2;
  const toward = Math.sign(goalX) * ball.vx > 0.05;
  if (!toward) return false;
  let S = p.gs;
  if (!S || S.id !== ball.kph) {
    const reaction = gkSaveStat(p, 'reaction'), gkPos = gkSaveStat(p, 'gkPositioning');
    const sd0 = Math.hypot((ball.shotX0 ?? ball.x) - goalX, ball.shotZ0 ?? ball.z);
    // 반응 속도 · 위치선정(미리 자세): 가까이서 슛하려는 상대 앞에선 이미 자세를 잡고 있어 판단이 빠름
    const readF = (G.react + (1.1 - reaction) * G.reactStat) * (1 + G.posRead * (0.75 - gkPos)) * clamp(G.closeRead + sd0 / G.closeReadD * (1 - G.closeRead), G.closeRead, 1) / GK_SLOW.k; // 반응 시간 ÷ GK_SLOW
    const errK = clamp(1.5 - reaction * 0.5, 0.7, 1.1) * clamp(1 + G.posErr * (0.75 - gkPos), 0.7, 1.3);
    S = p.gs = { id: ball.kph, read: Math.max(1, Math.round(readF)), mode: 'read', done: false, diveT: 0, err: gauss() * G.readErr * errK }; // 궤적을 읽는 오차(사람이니까)
  }
  p.vx *= 0.6; p.vz *= 0.6;
  const reading = S.read > 0; // 아직 반응 전: 움직이지는 못하지만 몸에 맞으면 막힘 (예전엔 몸을 그대로 통과했음)
  if (reading) S.read--;
  const pr = predictShotAt(p.x, goalX);
  if (!pr) return true;
  const { plane, line } = pr;
  const onTarget = line && Math.abs(line.z) < GOAL_W / 2 + 0.3 && line.y < GOAL_H + 0.25;
  const diving = gkSaveStat(p, 'diving');
  const gap = plane.z + S.err * clamp(plane.t / 25, 0.3, 1) - p.z, ag = Math.abs(gap); // 멀리서 온 공일수록 판단 오차가 남음 (가까울수록 눈으로 보고 보정)
  const standR = G.standReach;
  const diveSpd = G.diveSpd * (0.7 + diving * 0.42) * GK_SLOW.k; // 프레임당 옆으로 날아가는 거리 (× GK_SLOW)
  const stepSpd = G.stepSpd * GK_SLOW.k, gkT = t => t / GK_SLOW.k; // 옆걸음 · 동작 시간 (GK_SLOW)
  // 슛 거리: 가까운 슛은 잘 들어가고, 먼 슛은 볼 시간이 많아 잘 막음
  const shotD = Math.hypot((ball.shotX0 ?? ball.x) - goalX, ball.shotZ0 ?? ball.z);
  const farK = clamp((shotD - G.farFrom) / G.farSpan, 0, 1), nearK = clamp((G.nearTo - shotD) / G.nearTo, 0, 1);
  const diveMax = G.diveMax * (0.75 + diving * 0.36) * (1 + farK * G.farReach); // 다이빙으로 커버하는 최대 거리
  const spreadZ = G.spreadZ + (gkSaveStat(p, 'reaction') - 0.7) * G.spreadStat; // 팔다리를 벌려 막는 범위
  if (!reading && S.mode !== 'dive' && S.mode !== 'spread' && S.mode !== 'jump') {
    if (!onTarget && !S.locked) {
      // 빗나가는 슛: 몸만 살짝 따라가며 지켜봄
      p.z += clamp(clamp(plane.z, -GOAL_W / 2, GOAL_W / 2) - p.z, -0.04 * GK_SLOW.k, 0.04 * GK_SLOW.k);
      return true;
    }
    S.locked = true;
    if (ag <= G.jumpZ && plane.y >= 1.95 && plane.y < 3.1) {
      // 몸 근처 높은 공: 제자리에서 두 팔을 뻗고 점프 (타이밍 맞춰 뜀)
      p.z += clamp(gap, -stepSpd, stepSpd);
      if (plane.t <= 9) { S.mode = 'jump'; S.jt = 0; }
      else S.mode = 'set';
    } else if (ag <= standR && plane.y < 1.95) {
      // 몸 가까이: 다이빙 없이 옆걸음으로 맞춰 손으로
      S.mode = 'set';
      p.z += clamp(gap, -stepSpd, stepSpd);
    } else if (plane.t <= G.closeT && ag <= spreadZ - 0.1 && plane.y < 2.0 && shotD < G.spreadMaxD) { // 벌린 팔다리가 실제로 닿는 범위 안일 때만 (예전엔 닿지 않는 공도 벌리기를 골라 실점)
      // 아주 가까운 거리에서 빠르게 온 슛: 몸을 날리지 않고 팔다리를 벌려 막음 (반사 블록)
      S.mode = 'spread'; S.dir = Math.sign(gap) || 1; S.jt = 0;
    } else if (ag <= standR + diveMax + 0.4) {
      // 다이빙: 날아가는 데 걸리는 시간에 맞춰 출발 (너무 일찍 뜨지 않음)
      const need = Math.max(4, (ag - 0.4) / diveSpd);
      if (plane.t < G.lungeT && ag <= standR + diveMax * G.lungeK) {
        // 가까이서 빠르게: 짧게 몸을 던져 손을 뻗음 (닿는 범위가 짧음)
        S.mode = 'dive'; S.dir = Math.sign(gap) || 1; S.high = plane.y > 1.35; S.left = Math.min(ag - 0.35, diveMax * G.lungeK);
        p.dive = Math.round(gkT(30)); p.diveDir = Math.sign(S.dir * (p.isBlue ? 1 : -1)) || 1; p.diveHigh = S.high;
      } else if (plane.t < G.lungeT) {
        // 몸을 날릴 틈도 없음 — 움찔하고 끝
        S.mode = 'beaten';
      } else if (plane.t <= need + 4) {
        S.mode = 'dive'; S.dir = Math.sign(gap) || 1; S.high = plane.y > 1.35; S.left = Math.min(ag - 0.35, diveMax);
        p.dive = Math.round(gkT(30)); p.diveDir = Math.sign(S.dir * (p.isBlue ? 1 : -1)) || 1; p.diveHigh = S.high;
      } else p.z += clamp(gap, -stepSpd, stepSpd); // 그 전엔 옆걸음으로 조금씩
    } else {
      // 닿을 수 없는 구석: 한두 걸음만
      S.mode = 'beaten';
      p.z += clamp(gap, -stepSpd, stepSpd);
    }
  }
  if (S.mode === 'dive') {
    S.diveT++;
    const mv = Math.min(diveSpd, Math.max(0, S.left));
    p.z += S.dir * mv; S.left -= mv;
    // 높은 쪽은 몸을 띄워 손을 위로 뻗음
    p.jumpY = Math.max(p.jumpY || 0, Math.sin(Math.PI * clamp(S.diveT / gkT(26), 0, 1)) * (S.high ? 1.0 : 0.3) * gkJumpK(p));
  }
  if (S.mode === 'jump') { S.jt++; p.jumpY = Math.max(p.jumpY || 0, Math.sin(Math.PI * clamp(S.jt / gkT(22), 0, 1)) * G.jumpH * gkJumpK(p)); }
  if (S.mode === 'spread') { S.jt++; p.z += S.dir * Math.min(0.05 * GK_SLOW.k, Math.abs(gap)); }
  p.gkPose = S.mode === 'jump' ? 'up' : S.mode === 'spread' ? 'spread' : null;
  p.gkPoseT = 20;
  p.z = clamp(p.z, -GOAL_W / 2 - 1.6, GOAL_W / 2 + 1.6);
  // 손이 닿았나: 이번 프레임 공이 지나갈 선분이 키퍼 앞뒤 0.7m 안을 지날 때 손 위치와 비교
  if (!S.done && !ball.owner) {
    const bs = BALL_SPEED; // 이번 프레임에 공이 실제로 가는 거리
    const nx = ball.x + ball.vx * bs, nz = ball.z + ball.vz * bs;
    const near = Math.min(Math.abs(ball.x - p.x), Math.abs(nx - p.x)) < 0.7 || Math.sign(ball.x - p.x) !== Math.sign(nx - p.x);
    if (near) {
      const k = Math.abs(ball.vx) > 1e-4 ? clamp((p.x - ball.x) / (ball.vx * bs), 0, 1) : 0;
      const bz = ball.z + ball.vz * bs * k, by = ball.y + ball.vy * bs * k;
      const dz = bz - p.z;
      let reachZ, reachLo, reachHi;
      if (S.mode === 'dive') {
        const side = Math.sign(dz) === S.dir ? G.diveArm + (S.high ? 0.1 : 0) + bodyReachAdd(p) * 0.6 + (diving - 0.45) * STAT_FX.gkDive.arm : 0.45; // GK 다이빙: 더 멀리 뻗음 // 날아간 쪽으로 팔이 뻗어 있음 (키가 크면 조금 더)
        reachZ = side; reachLo = S.high ? 0.5 : 0; reachHi = (S.high ? 2.6 + (p.jumpY || 0) * 0.35 : 1.6) + bodyReachAdd(p);
      } else if (S.mode === 'jump') { reachZ = 0.85; reachLo = 0.9; reachHi = 2.45 + (p.jumpY || 0) + bodyReachAdd(p); }  // 위로 뻗은 손 (키)
      else if (S.mode === 'spread') { reachZ = spreadZ; reachLo = 0; reachHi = 1.9; }                  // 팔다리를 벌린 블록
      else if (reading) { reachZ = 0.6; reachLo = 0; reachHi = 1.95; }                                // 반응 전: 몸에 맞은 공만
      else { reachZ = 0.95 + bodyReachAdd(p) * 0.4; reachLo = 0; reachHi = 2.35 + bodyReachAdd(p); }
      if (Math.abs(dz) <= reachZ && by >= reachLo && by <= reachHi) {
        S.done = true; S.touch = true; // 손 · 몸에 닿음 (막을지는 아래 확률)
        const edge = Math.abs(dz) / reachZ;                            // 1에 가까울수록 손끝
        const spd = Math.hypot(ball.vx, ball.vz);
        let ch = clamp(G.saveBase - edge * G.edgeLoss, 0.3, 0.97);
        ch *= clamp(1.3 - spd * G.speedLoss, 0.55, 1);
        if (ball.powerShot) ch *= 0.88;
        if (S.mode === 'dive') ch *= clamp(1 + (diving - 0.45) * STAT_FX.gkDive.save, 0.75, 1.25); // GK 다이빙: 날아서 손에 닿은 공을 막는 확률
        if (ball.curl) ch *= 1 - ball.curl * 0.15;
        ch *= 0.82 + gkSaveStat(p, 'handling') * 0.27; // 핸들링: 손에 닿은 공을 막는 확률 (보통 키퍼 = 예전과 같음)
        ch = clamp(ch * (1 + farK * G.farSave - nearK * G.nearLoss), 0.05, 0.97);
        if (Math.abs(dz) <= G.bodyZ && by >= G.bodyLo && by <= G.bodyHi && !p.ctWeak) ch = Math.max(ch, G.bodySave);
        if (p.ctWeak) ch *= CT.gkSave; // 조작 튜토리얼 키퍼: 손에 닿아도 잘 못 막음 (연습용) // 몸 정면으로 온 공: 몸 · 가슴으로 막음 (빠른 슛도 쳐냄)
        if (Math.random() < ch) { ball.x = p.x; ball.z = bz; ball.y = Math.max(BALL_R, by); executeSave(p); }
        else { ball.vx *= 0.92; ball.vz += (Math.random() - 0.5) * 0.06; } // 손끝을 스치고 들어감
      } else if (Math.sign(ball.x - p.x) !== Math.sign(nx - p.x)) S.done = true; // 지나감
    }
  }
  return true;
}

function executeSave(p) {
  const handling = gkSaveStat(p, 'handling');
  const spd = Math.hypot(ball.vx, ball.vz);
  registerSave(p);
  triggerSaveReplay();
  touchBall(p);
  ball.fromThrow = false;
  ball.wx = ball.wy = ball.wz = 0;
  if (Math.random() < clamp(GK_SAVE.catchBase + handling * GK_SAVE.catchHand - spd * GK_SAVE.catchSpd, GK_SAVE.catchMin, GK_SAVE.catchMax)) { // 잡기 (대부분은 아래 쳐내기)
    ball.holdByGk = p;
    ball.owner = p;
    ball.vx = ball.vz = ball.vy = 0;
    ball.y = 1.0;
    ball.lastShot = false;
    p.holdTicks = 0;
    if (p.isBlue) setActive(p);
  } else {
    // 펀칭: 옆으로 쳐냄
    ball.vx = -ball.vx * 0.3;
    ball.vz = Math.sign(ball.z - p.z || 1) * (0.35 + Math.random() * 0.25);
    ball.vy = 0.28;
    ball.lastShot = false;
    ball.blockedShot = true;
  }
  if (inPens && penState) {
    penState.pendingResult = false;
    phase = 'goal_pause';
    goalPauseTimer = penWouldEnd(false) ? 1 : 55; // 끝내기 선방: 바로 세리머니
  }
}

function matchSituation(p) {
  const carrier = ball.owner || ball.holdByGk;
  if (!carrier) return 'loose';
  return carrier.isBlue === p.isBlue ? 'attack' : 'defend';
}

function offsideLineX(isBlue) {
  const opp = isBlue ? teamB : teamA;
  const sorted = fieldPlayers(opp).sort((a, b) => isBlue ? b.x - a.x : a.x - b.x);
  const second = sorted[1] || sorted[0];
  if (!second) return isBlue ? 10 : -10;
  return second.x;
}

function nearestOpp(p) {
  const opp = p.isBlue ? teamB : teamA;
  let best = null, bestD = Infinity;
  for (const o of opp) {
    if (o.sentOff) continue;
    const d = dist2(p, o);
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}

function markTarget(p) {
  const opp = fieldPlayers(p.isBlue ? teamB : teamA).filter(o => o.role !== 'GK');
  const leftZ = p.isBlue ? -1 : 1; // 그 팀 기준 왼쪽의 z 부호
  let best = null, bestS = -Infinity;
  for (const o of opp) {
    const lane = Math.abs((o.homeZ || o.z) - p.homeZ);
    let s = 20 - lane * 0.8 - Math.abs(o.z - p.z) * 0.15;
    if (p.position === 'LB' || p.position === 'LW') s += Math.sign(o.z) === leftZ ? 6 : -4;
    if (p.position === 'RB' || p.position === 'RW') s += Math.sign(o.z) === -leftZ ? 6 : -4;
    if ((p.position === 'CB' || p.position === 'CDM') && o.role === 'ST') s += 8;
    if (s > bestS) { bestS = s; best = o; }
  }
  return best || opp[0] || null;
}

// ===================== 루즈볼 · 수비 AI 설정값 (숫자는 여기서 바꾸면 됨) =====================
const DEF_AI = {
  loose2Dist: 12,   // 두 팀 선수가 이 거리(m) 안에서 루즈볼을 다투면 2번째 선수도 공 쪽으로
  looseBack: 3,     // 루즈볼 2번째 선수: 공에서 골문 쪽으로 떨어져 받쳐 주는 거리(m)
  coverMin: 6,      // 커버 선수: 공과 골대 사이, 골대에 가까울 때(m)
  coverMax: 9,      // 〃 마지막 3분의 1 지역 끝쪽일 때(m)
  blockDist: 25,    // 상대가 우리 골문 이 거리(m) 안에서 공을 잡으면 압박 선수가 슈팅 길을 막음
  blockKeep: 1.5,   // 슈팅 길을 막을 때 공과의 거리(m)
  runnerDist: 30,   // 우리 골문 이 거리(m) 안으로 뛰어드는 상대는 가장 가까운 수비수가 따라붙음
  lineGap: 2.5,     // 수비 라인(센터백 · 풀백) 높이 차이 최대(m)
  loose2Eta: 60,    // 루즈볼: 2번째 선수가 1번째보다 이 프레임(60 = 1초) 안에 닿을 수 있으면 같이 공으로 전력 (사용자 승인)
};
/** 루즈볼까지 전력으로 가면 걸리는 프레임 (대략) */
const looseEta = p => dist2(p, ball) / Math.max(0.05, maxRunSpeed(p));
/** 루즈볼에서 2번째 선수도 공으로 가야 하나: 공이 우리 진영이거나 두 팀이 가까이서 다툼 */
function looseSecondChase(p) {
  const atk = p.isBlue ? 1 : -1;
  if (ball.x * atk < 0) return true;
  const nearMe = Math.min(...fieldPlayers(p.isBlue ? teamA : teamB).map(m => dist2(m, ball)));
  return nearMe < DEF_AI.loose2Dist && nearestOppDist(ball.x, ball.z, p.isBlue) < DEF_AI.loose2Dist;
}
/** 우리 박스 쪽으로 뛰어드는 상대 중, p가 가장 가까운 수비수인 상대 (없으면 null) */
function boxRunnerFor(p) {
  if (!(p.role === 'CB' || p.role === 'FB' || p.position === 'CDM')) return null;
  const atk = p.isBlue ? 1 : -1, own = -atk * FIELD_W / 2;
  const carrier = ball.owner || ball.holdByGk;
  const defs = fieldPlayers(p.isBlue ? teamA : teamB).filter(m => m.role === 'CB' || m.role === 'FB' || m.position === 'CDM');
  let best = null, bd = Infinity;
  for (const o of fieldPlayers(p.isBlue ? teamB : teamA)) {
    if (o.role === 'GK' || o === carrier) continue;
    if (Math.hypot(o.x - own, o.z) > DEF_AI.runnerDist) continue;
    const [gx, gz] = norm2(own - o.x, -o.z);
    if (o.vx * gx + o.vz * gz < 0.04) continue;          // 골문 쪽으로 뛰고 있는 선수만
    let nearest = null, nd = Infinity;
    for (const m of defs) { const d = dist2(m, o); if (d < nd) { nd = d; nearest = m; } }
    if (nearest === p && nd < bd) { bd = nd; best = o; }
  }
  return best;
}
/** 수비 라인 평균 높이 (자기 골라인에서 거리) — 라인 유지용 */
function backLineDepth(isBlue) {
  const atk = isBlue ? 1 : -1, own = -atk * FIELD_W / 2;
  const L = fieldPlayers(isBlue ? teamA : teamB).filter(m => m.role === 'CB' || m.role === 'FB');
  return L.length ? L.reduce((a, m) => a + (m.x - own) * atk, 0) / L.length : null;
}
function dangerousRunner(p) {
  const atk = p.isBlue ? 1 : -1;
  const opp = fieldPlayers(p.isBlue ? teamB : teamA);
  let best = null, bestS = 0;
  for (const o of opp) {
    if (o.role === 'GK') continue;
    const ahead = (o.x - ball.x) * atk < -1;
    if (!ahead) continue;
    const s = Math.abs(o.x - ball.x) - Math.abs(o.z - p.homeZ) * 0.3;
    if (s > bestS) { bestS = s; best = o; }
  }
  return best;
}

function runLaneOpen(p) {
  const atk = p.isBlue ? 1 : -1;
  const opp = p.isBlue ? teamB : teamA;
  let blockers = 0;
  for (const o of opp) {
    if (o.sentOff || o.role === 'GK') continue;
    const inFront = (o.x - p.x) * atk > 0 && Math.abs(o.x - p.x) < 18;
    if (inFront && Math.abs(o.z - p.z) < 7) blockers++;
  }
  return blockers < 2;
}

// ===================== 전술 =====================
const DEF_STYLES = [
  { id: 'deep', name: '뒤로 물러서기', desc: '수비 라인을 낮추고 촘촘하게 — 뒷공간을 안 내줌' },
  { id: 'balance', name: '밸런스', desc: '기본 높이 · 상황에 맞춰 압박' },
  { id: 'press', name: '강한 압박', desc: '라인을 올리고 2명이 공을 몰아붙임 — 체력 소모 큼' },
  { id: 'zonal', name: '지역 수비', desc: '사람보다 공간을 지킴 — 대형 유지, 옆으로 덜 쏠림' },
];
const ATK_STYLES = [
  { id: 'possession', name: '점유율', desc: '가까이 붙어 짧은 패스로 풀어 감' },
  { id: 'balance', name: '밸런스', desc: '기본' },
  { id: 'counter', name: '빠른 역습', desc: '공을 뺏으면 공격진이 바로 뒷공간으로 침투' },
  { id: 'wing', name: '측면 공격', desc: '넓게 벌리고 풀백 오버래핑 · 크로스 위주' },
  { id: 'direct', name: '직선적 공격', desc: '최전방 침투를 자주 — 길게 연결' },
];
// 포지션별 선수 역할: atk/def = 행동 점수 가감, da/dd = 공격/수비 시 깊이(m), w = 공격 시 폭 배율
const TAC_ROLES = {
  ST: [
    { id: 'poacher', name: '포처', desc: '박스 안에서 마무리 — 수비 가담 적음', atk: { BOX_RUN: 12, MAKE_RUN: 4 }, def: { HOLD_POSITION: 6, PRESS_BALL: -3 }, da: 2 },
    { id: 'false9', name: '가짜 공격수', desc: '내려와서 연계 · 공간 만들기', atk: { FIND_SPACE: 14, SUPPORT_ATTACK: 10, MAKE_RUN: -10, BOX_RUN: -10 }, da: -8 },
    { id: 'runner', name: '침투형', desc: '수비 뒷공간으로 계속 침투', atk: { MAKE_RUN: 14, BOX_RUN: 6 }, da: 4 },
    { id: 'target', name: '타깃형', desc: '중앙에서 버티며 공중볼 · 등지는 플레이', atk: { HOLD_POSITION: 10, MAKE_RUN: -6, BOX_RUN: 8 }, w: 0.6 },
    { id: 'pressfw', name: '압박형 공격수', desc: '최전방부터 수비 압박', def: { PRESS_BALL: 10 }, dd: 4 },
  ],
  WG: [
    { id: 'winger', name: '윙어', desc: '측면에 붙어 돌파 · 크로스', atk: { MOVE_WIDE: 12 }, w: 1.1 },
    { id: 'inside', name: '인사이드 포워드', desc: '안쪽으로 파고들어 슈팅', atk: { BOX_RUN: 12, MAKE_RUN: 6, MOVE_WIDE: -8 }, w: 0.75 },
    { id: 'wingdef', name: '수비형 윙어', desc: '수비 가담 많이', def: { MARK_OPPONENT: 8, RECOVER_DEFENSIVE_SHAPE: 8 }, dd: -4 },
  ],
  CAM: [
    { id: 'playmaker', name: '플레이메이커', desc: '공간을 찾아 공을 받고 뿌림', atk: { FIND_SPACE: 10, MAKE_RUN: -4 }, da: -2 },
    { id: 'shadow', name: '섀도 스트라이커', desc: '최전방 뒤에서 박스로 침투', atk: { BOX_RUN: 12, MAKE_RUN: 8 }, da: 4 },
  ],
  CM: [
    { id: 'b2b', name: '박스 투 박스', desc: '공수 양쪽 다 뛰어다님', atk: { SUPPORT_ATTACK: 6, BOX_RUN: 6 }, def: { PRESS_BALL: 4 } },
    { id: 'deeplying', name: '딥라잉 플레이메이커', desc: '뒤에서 공을 받아 경기 조율', atk: { HOLD_POSITION: 6, FIND_SPACE: 6, MAKE_RUN: -8, BOX_RUN: -10 }, da: -5 },
    { id: 'mezzala', name: '메찰라', desc: '측면 하프스페이스로 침투', atk: { MAKE_RUN: 10, MOVE_WIDE: 6 }, da: 3, w: 1.15 },
  ],
  CDM: [
    { id: 'anchor', name: '앵커', desc: '수비진 앞을 지킴', atk: { HOLD_POSITION: 10, MAKE_RUN: -8 }, def: { COVER_SPACE: 8 }, da: -3 },
    { id: 'ballwinner', name: '볼 위닝', desc: '적극적으로 공을 뺏으러 감', def: { PRESS_BALL: 10, MARK_OPPONENT: 6 }, dd: 2 },
    { id: 'regista', name: '레지스타', desc: '깊은 곳에서 공격 전개', atk: { FIND_SPACE: 10, SUPPORT_ATTACK: 6 } },
  ],
  FB: [
    { id: 'attfb', name: '공격적 풀백', desc: '자주 오버래핑', atk: { OVERLAP: 14, MOVE_WIDE: 6, SUPPORT_ATTACK: 6 }, da: 5 },
    { id: 'deffb', name: '수비적 풀백', desc: '자리를 지키며 수비 우선', atk: { HOLD_POSITION: 10, OVERLAP: -20 }, da: -5 },
    { id: 'invfb', name: '인버티드 풀백', desc: '공격 시 중앙으로 좁혀 미드필더처럼', atk: { SUPPORT_ATTACK: 8, MOVE_WIDE: -10, OVERLAP: -10 }, w: 0.5 },
  ],
  CB: [
    { id: 'stopper', name: '스토퍼', desc: '앞으로 나가 상대 공격수를 막음', def: { MARK_OPPONENT: 8, PRESS_BALL: 4 }, dd: 2 },
    { id: 'cover', name: '커버', desc: '뒤에 남아 뒷공간 커버', def: { COVER_SPACE: 8, TRACK_RUNNER: 6 }, dd: -2 },
    { id: 'bpd', name: '볼 플레잉 수비수', desc: '공격 시 조금 올라가 전개에 참여', atk: { SUPPORT_ATTACK: 6 }, da: 3 },
  ],
  GK: [
    { id: 'linegk', name: '라인 키퍼', desc: '골라인 근처를 지킴' },
    { id: 'sweeper', name: '스위퍼 키퍼', desc: '앞으로 나와 뒷공간 커버' },
  ],
};
const roleGroup = pos => ({ ST: 'ST', LW: 'WG', RW: 'WG', CAM: 'CAM', CM: 'CM', CDM: 'CDM', LB: 'FB', RB: 'FB', CB: 'CB', GK: 'GK' }[pos] || 'CM');
const TAC_ROLE_BY_ID = Object.fromEntries(Object.values(TAC_ROLES).flat().map(r => [r.id, r]));
function ensureTactics() {
  const T = userSetup.tactics = userSetup.tactics || {};
  if (!DEF_STYLES.some(x => x.id === T.def)) T.def = 'balance';
  if (!ATK_STYLES.some(x => x.id === T.atk)) T.atk = 'balance';
  if (!T.roles || typeof T.roles !== 'object') T.roles = {};
  if (!T.duties || typeof T.duties !== 'object') T.duties = {};
  for (const d of DUTIES) if (T.duties[d.id] === undefined) T.duties[d.id] = null; // null = 자동
  return T;
}
// ===================== 전담 역할 (주장 · 키커) — 전술 화면 「전담 역할」 탭 =====================
// 카드 uid로 저장 → 라인업 자리를 바꿔도 그 선수를 따라감. 지정한 선수가 선발 11명에 없으면(또는 퇴장) 자동
const DUTIES = [
  { id: 'cap', short: 'C', name: '주장', desc: '로비에서 조종하는 선수 · 우승 세리머니에서 트로피를 들고 입장', auto: '오버롤이 가장 높은 선수', stat: r => statsOf(r).ovr, statName: '오버롤' },
  { id: 'fk', short: 'FK', name: '프리키커', desc: '상대 골문 가까이(직접 프리킥)에서 차는 선수', auto: '공에서 가장 가까운 선수', stat: r => statsOf(r).o?.freekick, statName: '프리킥' },
  { id: 'pk', short: 'PK', name: '페널티킥 키커', desc: '경기 중 페널티킥을 차는 선수 (승부차기 순서는 따로)', auto: '공에서 가장 가까운 선수', stat: r => statsOf(r).o?.penalty, statName: '페널티' },
  { id: 'cl', short: '좌CK', name: '좌측 코너킥 키커', desc: '공격 방향 기준 왼쪽 코너킥', auto: '공에서 가장 가까운 선수', stat: r => statsOf(r).o?.crossing, statName: '크로스' },
  { id: 'cr', short: '우CK', name: '우측 코너킥 키커', desc: '공격 방향 기준 오른쪽 코너킥', auto: '공에서 가장 가까운 선수', stat: r => statsOf(r).o?.crossing, statName: '크로스' },
];
const DUTY_FK_RANGE = 35; // 프리키커가 차는 프리킥: 상대 골문에서 이 거리(m) 안 · 간접 프리킥 아님 (더 먼 프리킥은 예전처럼 가장 가까운 선수)
/** 전담 역할로 지정한 선수의 roster 인덱스 (선발 11명 안에 있을 때만, 아니면 -1) */
function dutyR(id) {
  const uid = ensureTactics().duties[id];
  if (uid == null) return -1;
  const L = (ensureRoster(), userSetup.lineup);
  return L.xi.find(r => userSetup.roster[r]?.uid === uid) ?? -1;
}
/** 주장 roster 인덱스: 지정한 선수 · 없으면 선발 중 오버롤 최고 */
function captainR() {
  const r = dutyR('cap');
  if (r >= 0) return r;
  const L = (ensureRoster(), userSetup.lineup);
  let cap = L.xi[0], best = -1;
  for (const x of L.xi) { const o = statsOf(x).ovr; if (o > best) { best = o; cap = x; } }
  return cap;
}
/** 경기 중 우리 팀(teamA) 전담 키커 (지정 안 했거나 뛸 수 없으면 null = 자동) */
function dutyTaker(id) {
  const uid = ensureTactics().duties[id];
  if (uid == null) return null;
  return teamA.find(p => p.uid === uid && !p.sentOff && !p.redCard) || null;
}
/** 선발 i번 자리의 역할 (그 자리 포지션에 맞는 것만, 없으면 기본 첫 번째) */
function tacRoleOf(i) {
  const T = ensureTactics();
  const slot = getFormationSlots(userSetup.formation)[i];
  const list = TAC_ROLES[roleGroup(slot?.position)] || [];
  return (list.find(r => r.id === T.roles[i]) || list[0])?.id || null;
}
const teamTac = isBlue => (isBlue ? ensureTactics() : { def: 'balance', atk: 'balance' });

/** 팀 전체가 하나의 블록처럼 움직이는 기본 자리.
 *  · 수비 라인 높이가 공 위치에 따라 오르내리고, 미드필더·공격수는 그 위에 일정 간격으로 선다
 *  · 수비할 땐 세로로 촘촘하고 좁게, 공격할 땐 넓고 길게
 *  · 블록 전체가 공 쪽으로 옆으로 미끄러짐 */
function shapePoint(p, situation) {
  const atk = p.isBlue ? 1 : -1;
  const ownGoal = -atk * FIELD_W / 2;
  const posStat = statMul(p, 'positioning');
  const car = ball.owner || ball.holdByGk;
  // 우리 팀이 몰고 올라가면 1초쯤 뒤 공 위치를 기준으로 미리 같이 올라감
  const leadX = car && car.isBlue === p.isBlue ? car.vx * 45 : 0;
  const ballDepth = (ball.x + leadX - ownGoal) * atk;   // 우리 골라인에서 공까지 거리
  const attack = situation === 'attack';
  const TT = teamTac(p.isBlue), R = TAC_ROLE_BY_ID[p.tacRole] || {};
  // 수비 스타일: 라인 높이 · 촘촘함
  const dLine = TT.def === 'deep' ? -6 : TT.def === 'press' ? 6 : 0;
  const lineDepth = attack
    ? clamp(ballDepth - 24 + (TT.atk === 'counter' ? -3 : 0), 14, FIELD_W * 0.55)
    : clamp(ballDepth - 15 + dLine, 9, FIELD_W * (TT.def === 'press' ? 0.5 : TT.def === 'deep' ? 0.34 : 0.42));
  const compact = attack ? (TT.atk === 'possession' ? 0.72 : 0.82) : (TT.def === 'deep' ? 0.5 : 0.6);
  const backDepth = 21 * FSCALE;                        // 포백의 기본 깊이
  let depth = lineDepth + ((p.slotDepth ?? backDepth) - backDepth) * compact;
  if (p.role === 'ST' && !attack) depth = Math.min(depth, Math.max(lineDepth + 30, ballDepth - 3)); // 최전방은 공 근처에서 대기
  depth += (posStat - 0.75) * STAT_FX.positioning.depth; // 위치선정: 공격 때 더 좋은 깊이
  depth += attack ? (R.da || 0) + (TT.atk === 'counter' && (p.role === 'ST' || p.role === 'WG') ? 5 : 0) : (R.dd || 0); // 역할 · 역습
  // 약간의 자유로움: 선수마다 천천히 다른 방향으로 흔들림
  const wander = Math.sin(simTime / 2300 + p.num * 1.7) * (1.5 + dumb(p) * 6);
  const x = ownGoal + atk * (depth + wander);
  const width = (attack ? (TT.atk === 'wing' ? 1.12 : TT.atk === 'possession' ? 0.92 : 1.0) * (R.w || 1) : (TT.def === 'zonal' ? 0.8 : 0.72));
  const slide = attack ? 0.16 : (TT.def === 'zonal' ? 0.2 : 0.32);
  const z = p.homeZ * width + ball.z * slide + Math.cos(simTime / 2900 + p.num) * 1.2;
  return {
    x: clamp(x, -FIELD_W / 2 + 3, FIELD_W / 2 - 3),
    z: clamp(z, -FIELD_H / 2 + 2.5, FIELD_H / 2 - 2.5),
  };
}

/** 자기 자리에서 너무 멀리 가지 않게 (포지션마다 허용 반경) */
const LEASH = { CB: 9, FB: 15, MF: 15, WG: 16, ST: 16 };
const FREE_ACTIONS = new Set(['PRESS_BALL', 'RECEIVE_BALL', 'RUN_IN_BEHIND', 'OVERLAP', 'BOX_RUN', 'SCREEN', 'MAKE_RUN', 'FIND_SPACE']);
function leashPoint(p, action, tx, tz, shape) {
  if (FREE_ACTIONS.has(action)) return [tx, tz];
  const r = (LEASH[p.role] || 14) * (action === 'TRACK_RUNNER' ? 1.4 : 1) * (1 + dumb(p) * 0.8);
  const dx = tx - shape.x, dz = tz - shape.z;
  const d = Math.hypot(dx, dz);
  if (d <= r) return [tx, tz];
  return [shape.x + dx / d * r, shape.z + dz / d * r];
}

function separatePoint(p, tx, tz) {
  const mates = p.isBlue ? teamA : teamB;
  for (const m of mates) {
    if (m === p || m.sentOff || m.role === 'GK') continue;
    const dx = tx - m.x, dz = tz - m.z;
    const d = Math.hypot(dx, dz);
    if (d < 5 && d > 0.05) {
      tx += (dx / d) * (5 - d) * 0.6;
      tz += (dz / d) * (5 - d) * 0.6;
    }
  }
  return {
    x: clamp(tx, -FIELD_W / 2 + 2, FIELD_W / 2 - 2),
    z: clamp(tz, -FIELD_H / 2 + 2, FIELD_H / 2 - 2),
  };
}

function pickPresser(isBlue) {
  const keyT = isBlue ? 'bluePressT' : 'redPressT';
  const keyP = isBlue ? 'bluePress' : 'redPress';
  const carrier = ball.owner || ball.holdByGk;
  const theyHave = !carrier || carrier.isBlue !== isBlue;
  if (!theyHave && carrier) {
    teamAi[keyP] = null;
    return null;
  }
  teamAi[keyT] = Math.max(0, teamAi[keyT] - 1);
  const team = fieldPlayers(isBlue ? teamA : teamB).filter(p => p.role !== 'GK');
  const keyC = isBlue ? 'blueCover' : 'redCover';
  if (!carrier) {
    // 루즈볼: 공에 가장 빨리 닿는 선수가 간다 (예측 궤적 기준)
    let best = null, second = null, bk = Infinity, sk = Infinity;
    for (const p of team) {
      if (isBlue && p === getActive()) continue;
      const k = predictIntercept(p).k;
      if (k < bk) { second = best; sk = bk; best = p; bk = k; }
      else if (k < sk) { second = p; sk = k; }
    }
    teamAi[keyP] = best;
    teamAi[keyC] = second;
    teamAi[keyT] = 10;
    return best;
  }
  // 공 가진 상대를 '골문 쪽에서' 가장 빨리 막을 수 있는 선수가 압박
  const atk = isBlue ? 1 : -1;
  const ownGoalX = -atk * FIELD_W / 2;
  const danger = Math.hypot(carrier.x - ownGoalX, carrier.z) < 32; // 우리 골문 근처
  const carrierDepth = (carrier.x - ownGoalX) * atk;
  if (carrierDepth > FIELD_W * 0.68 && !carrier.role?.includes?.('GK')) {
    // 상대가 자기 진영 깊은 곳에서 공을 돌리면 대형 유지 (가까운 1명만 견제)
    let near = null, nd = 12;
    for (const p of team) {
      if (isBlue && p === getActive()) continue;
      const d = dist2(p, carrier);
      if (d < nd) { nd = d; near = p; }
    }
    teamAi[keyP] = near;
    teamAi[keyC] = null;
    teamAi.danger = teamAi.danger || {};
    teamAi.danger[isBlue ? 'blue' : 'red'] = false;
    return near;
  }
  const look = isBlue ? 12 : 12 * oppIQ();
  const fx = carrier.x + carrier.vx * look, fz = carrier.z + carrier.vz * look;
  const [gx, gz] = norm2(ownGoalX - fx, -fz);
  const px = fx + gx * 1.2, pz = fz + gz * 1.2;
  let best = null, bestS = -Infinity, second = null, secondS = -Infinity;
  for (const p of team) {
    if (isBlue && p === getActive()) continue;
    const spd = SPRINT * 0.85 * statMul(p, 'speed') * sprintMult(p);
    const t = Math.hypot(px - p.x, pz - p.z) / spd * (1 + STAT_FX.aggression.press * (0.65 - statMul(p, 'aggression'))); // 적극적인 선수가 먼저 압박하러 감
    let sc = -t;
    if ((carrier.x - p.x) * atk > -0.5) sc += 10;          // 이미 골문 쪽에 있음
    if (!danger && p.role === 'CB') sc -= 18;              // 멀 땐 센터백은 라인 유지
    if (!danger && p.role === 'ST') sc -= 8;
    sc += (p.playerAttributes?.defense || 0.5) * 6;
    if ((p.stamina || 0) < 25 && !danger) sc -= 20;
    if (p === teamAi[keyP] && teamAi[keyT] > 0) sc += 12;   // 담당 자주 안 바뀌게
    if (sc > bestS) { second = best; secondS = bestS; bestS = sc; best = p; }
    else if (sc > secondS) { secondS = sc; second = p; }
  }
  if (best !== teamAi[keyP]) teamAi[keyT] = 40;
  teamAi[keyP] = best;
  teamAi[keyC] = second;
  teamAi.danger = teamAi.danger || {};
  teamAi.danger[isBlue ? 'blue' : 'red'] = danger;
  return teamAi[keyP];
}

function updateTeamAi() {
  const carrier = ball.owner || ball.holdByGk;
  const poss = !carrier ? 'loose' : carrier.isBlue ? 'blue' : 'red';
  if (poss !== teamAi.poss) {
    teamAi.poss = poss;
    teamAi.possFlip = 10;
    teamAi.blueOverlap = null;
    teamAi.redOverlap = null;
  } else if (teamAi.possFlip > 0) teamAi.possFlip--;
  teamAi.bluePress = pickPresser(true);
  teamAi.redPress = pickPresser(false);
}

const ATTACK_WEIGHT = {
  ST: { MAKE_RUN: 26, FIND_SPACE: 20, SUPPORT_ATTACK: 12, HOLD_POSITION: 4, MOVE_WIDE: 2 },
  LW: { MOVE_WIDE: 24, MAKE_RUN: 14, FIND_SPACE: 14, SUPPORT_ATTACK: 10, HOLD_POSITION: 4 },
  RW: { MOVE_WIDE: 24, MAKE_RUN: 14, FIND_SPACE: 14, SUPPORT_ATTACK: 10, HOLD_POSITION: 4 },
  CM: { SUPPORT_ATTACK: 22, FIND_SPACE: 18, MAKE_RUN: 8, HOLD_POSITION: 8, COVER_SPACE: 4 },
  CAM: { FIND_SPACE: 22, SUPPORT_ATTACK: 16, MAKE_RUN: 14, HOLD_POSITION: 4 },
  CDM: { HOLD_POSITION: 20, COVER_SPACE: 18, SUPPORT_ATTACK: 10, MAKE_RUN: 2, FIND_SPACE: 6 },
  CB: { HOLD_POSITION: 26, RECOVER_DEFENSIVE_SHAPE: 14, SUPPORT_ATTACK: 3, MAKE_RUN: 1 },
  LB: { MOVE_WIDE: 16, SUPPORT_ATTACK: 14, HOLD_POSITION: 12, MAKE_RUN: 7, COVER_SPACE: 6 },
  RB: { MOVE_WIDE: 16, SUPPORT_ATTACK: 14, HOLD_POSITION: 12, MAKE_RUN: 7, COVER_SPACE: 6 },
};
const DEFEND_WEIGHT = {
  ST: { HOLD_POSITION: 14, PRESS_BALL: 4, COVER_SPACE: 4, FIND_SPACE: 6 },
  LW: { MOVE_WIDE: 10, HOLD_POSITION: 10, PRESS_BALL: 4, MARK_OPPONENT: 6 },
  RW: { MOVE_WIDE: 10, HOLD_POSITION: 10, PRESS_BALL: 4, MARK_OPPONENT: 6 },
  CM: { COVER_SPACE: 16, PRESS_BALL: 6, MARK_OPPONENT: 8, RECOVER_DEFENSIVE_SHAPE: 8 },
  CAM: { COVER_SPACE: 10, PRESS_BALL: 6, FIND_SPACE: 6, HOLD_POSITION: 8 },
  CDM: { COVER_SPACE: 24, MARK_OPPONENT: 10, RECOVER_DEFENSIVE_SHAPE: 12, PRESS_BALL: 4 },
  CB: { COVER_SPACE: 22, MARK_OPPONENT: 16, TRACK_RUNNER: 18, RECOVER_DEFENSIVE_SHAPE: 14, PRESS_BALL: 2 },
  LB: { MARK_OPPONENT: 20, TRACK_RUNNER: 12, COVER_SPACE: 10, PRESS_BALL: 4, RECOVER_DEFENSIVE_SHAPE: 8 },
  RB: { MARK_OPPONENT: 20, TRACK_RUNNER: 12, COVER_SPACE: 10, PRESS_BALL: 4, RECOVER_DEFENSIVE_SHAPE: 8 },
};

function scoreAction(p, situation, presser) {
  const scores = {
    HOLD_POSITION: 6, SUPPORT_ATTACK: 0, MAKE_RUN: 0, MOVE_WIDE: 0, FIND_SPACE: 0,
    PRESS_BALL: 0, COVER_SPACE: 0, MARK_OPPONENT: 0, RECOVER_DEFENSIVE_SHAPE: 0,
    RECEIVE_BALL: 0, TRACK_RUNNER: 0, OVERLAP: 0, BOX_RUN: 0,
  };
  const table = situation === 'defend' ? DEFEND_WEIGHT : ATTACK_WEIGHT;
  const row = table[p.position] || table.CM || {};
  for (const [k, v] of Object.entries(row)) scores[k] += v;
  // 전술: 선수 역할 · 팀 공격/수비 스타일
  const R = TAC_ROLE_BY_ID[p.tacRole], TT = teamTac(p.isBlue);
  if (R) for (const [k, v] of Object.entries((situation === 'defend' ? R.def : R.atk) || {})) scores[k] = (scores[k] || 0) + v;
  if (situation === 'attack') {
    if (TT.atk === 'possession') { scores.FIND_SPACE += 8; scores.SUPPORT_ATTACK += 6; scores.MAKE_RUN -= 6; }
    if (TT.atk === 'counter' && (p.role === 'ST' || p.role === 'WG')) scores.MAKE_RUN += 10;
    if (TT.atk === 'wing') { scores.MOVE_WIDE += p.role === 'WG' || p.role === 'FB' ? 10 : 0; scores.OVERLAP += p.role === 'FB' ? 10 : 0; }
    if (TT.atk === 'direct' && (p.role === 'ST' || p.position === 'CAM')) { scores.MAKE_RUN += 10; scores.BOX_RUN += 6; }
  } else if (situation === 'defend') {
    if (TT.def === 'press' && p.role !== 'CB' && dist2(p, ball) < 13) scores.PRESS_BALL += 16; // 두 번째 압박
    if (TT.def === 'deep') { scores.PRESS_BALL -= 4; scores.COVER_SPACE += 6; scores.RECOVER_DEFENSIVE_SHAPE += 6; }
    if (TT.def === 'zonal') { scores.MARK_OPPONENT -= 10; scores.COVER_SPACE += 10; }
  }
  if (situation === 'loose') {
    scores.RECEIVE_BALL += p === presser ? 18 : 2;
    scores.PRESS_BALL += p === presser ? 10 : -8;
    scores.HOLD_POSITION += p.position === 'CB' || p.position === 'CDM' ? 8 : 0;
  }
  if (situation === 'attack') {
    scores.PRESS_BALL -= 12;
    if (!runLaneOpen(p)) scores.MAKE_RUN -= 16;
    else if (p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.position === 'CAM') scores.MAKE_RUN += 6;
    const carrier = ball.owner || ball.holdByGk;
    if (carrier && carrier !== p) {
      const passDist = dist2(p, carrier);
      if (passDist > 8 && passDist < 28) scores.FIND_SPACE += 6;
      if (passDist < 5) scores.SUPPORT_ATTACK -= 8;
      const atk = p.isBlue ? 1 : -1;
      // 공 가진 동료가 압박받으면 가까운 두 명이 빈 공간으로 빠져 패스길을 만들어 줌
      const pressOn = nearestOppDist(carrier.x, carrier.z, carrier.isBlue) < 4.5;
      if (pressOn) {
        const helpers = fieldPlayers(p.isBlue ? teamA : teamB)
          .filter(m => m !== carrier && m.role !== 'GK')
          .sort((a, b) => dist2(a, carrier) - dist2(b, carrier)).slice(0, 2);
        if (helpers.includes(p)) scores.FIND_SPACE += 32;
      }
      // 동료가 앞으로 몰고 올라가면 공격진은 침투, 미드필더는 따라붙음
      const forward = carrier.vx * atk > 0.05;
      if (forward) {
        if (p.role === 'ST' || p.role === 'WG' || p.position === 'CAM') scores.MAKE_RUN += 16;
        if (p.role === 'MF') scores.FIND_SPACE += 10;
        if (p.role !== 'CB') scores.HOLD_POSITION -= 8;
      }
      if (carrier.x * atk > 0 && p.role !== 'CB' && p.role !== 'GK') scores.HOLD_POSITION -= 6;
      const goalX = atk * FIELD_W / 2;
      const side = Math.sign(p.homeZ) || 1;
      const cz = carrier.z;
      // 오버래핑: 같은 쪽 측면에서 공 가진 동료를 바깥으로 돌아 앞질러 감
      const key = p.isBlue ? 'blueOverlap' : 'redOverlap';
      if (p.role === 'FB' && Math.sign(cz) === side && Math.abs(cz) > 5 &&
          (carrier.x - p.x) * atk > 0 && carrier.x * atk > -14 && (p.stamina || 0) > 40 &&
          (!teamAi[key] || teamAi[key] === p)) {
        scores.OVERLAP += 42;
      }
      // 마지막 3분의 1 지역: 박스 안으로 침투
      if ((goalX - carrier.x) * atk < 34) {
        if (p.role === 'ST') scores.BOX_RUN += 34;
        if (p.role === 'WG' && Math.sign(p.homeZ) !== Math.sign(cz || 1)) scores.BOX_RUN += 30;
        if (p.position === 'CAM') scores.BOX_RUN += 20;
        if (p.position === 'CM' && p.num % 2 === 0) scores.BOX_RUN += 16;
      }
    }
  }
  if (situation === 'defend') {
    if (p === presser) scores.PRESS_BALL += 28;
    else scores.PRESS_BALL -= 18;
    if (dangerousRunner(p)) scores.TRACK_RUNNER += p.position === 'CB' || p.position === 'LB' || p.position === 'RB' ? 10 : 2;
    if (p !== presser && boxRunnerFor(p)) scores.TRACK_RUNNER += 30; // 우리 박스 쪽으로 침투하는 상대는 가장 가까운 수비수가 따라붙음
  }
  const stam = (p.stamina || 100) / 100;
  if (stam < 0.55) {
    scores.MAKE_RUN -= 8;
    scores.PRESS_BALL -= 6;
    scores.FIND_SPACE -= 4;
    scores.HOLD_POSITION += 6;
  }
  if (stam < 0.35) {
    scores.MAKE_RUN -= 14;
    scores.PRESS_BALL -= 16;
    scores.TRACK_RUNNER -= 8;
    scores.FIND_SPACE -= 8;
    scores.HOLD_POSITION += 16;
    scores.COVER_SPACE += 6;
  }
  if (stam < 0.22) {
    scores.PRESS_BALL = -40;
    scores.MAKE_RUN = -30;
    scores.HOLD_POSITION += 20;
  }
  scores[p.currentAction] = (scores[p.currentAction] || 0) + (teamAi.possFlip > 0 ? 0 : 7);
  p.actionScores = scores;
  let best = p.currentAction || 'HOLD_POSITION';
  let bestS = -Infinity;
  for (const [k, v] of Object.entries(scores)) {
    if (v > bestS) { bestS = v; best = k; }
  }
  return best;
}

// 공 궤적 예측 (매 프레임 1번 계산해서 모든 선수가 공유)
const BALL_PATH_N = 100;
const ballPath = new Float32Array(BALL_PATH_N * 3);
let ballPathLen = 0;
function computeBallPath() {
  ballPathLen = 0;
  if (ball.owner || ball.holdByGk) return;
  const s = { x: ball.x, y: ball.y, z: ball.z, vx: ball.vx, vy: ball.vy, vz: ball.vz, wx: ball.wx, wy: ball.wy, wz: ball.wz, inGoal: ball.inGoal };
  for (let i = 0; i < BALL_PATH_N; i++) {
    stepBallPhysics(s);
    ballPath[i * 3] = s.x;
    ballPath[i * 3 + 1] = s.y;
    ballPath[i * 3 + 2] = s.z;
    ballPathLen++;
    if (Math.abs(s.x) > FIELD_W / 2 + 2 || Math.abs(s.z) > FIELD_H / 2 + 2) break;
  }
}

/** 이 선수가 공을 가장 빨리 따라잡을 수 있는 지점과 프레임 */
function predictIntercept(p, forwardOnly = false) {
  if (!ballPathLen) return { x: ball.x, z: ball.z, k: dist2(p, ball) / (SPRINT * 0.9) };
  const spd = (p.role === 'GK' ? SPRINT * 0.85 * GK_SLOW.k : SPRINT * 0.92) * statMul(p, 'speed') * sprintMult(p);
  // 받는 선수: 공이 뒤에서 날아오면 뒤로 돌아가지 말고, 공이 가는 방향(앞쪽)에서 만남
  const bs = Math.hypot(ball.vx, ball.vz);
  const fwd = forwardOnly && bs > 0.12;
  const bdx = fwd ? ball.vx / bs : 0, bdz = fwd ? ball.vz / bs : 0;
  for (let k = 0; k < ballPathLen; k++) {
    const x = ballPath[k * 3], y = ballPath[k * 3 + 1], z = ballPath[k * 3 + 2];
    if (y > 2.1) continue;
    if (fwd && (x - p.x) * bdx + (z - p.z) * bdz < -0.4) continue; // 선수 뒤쪽 지점은 건너뜀
    if (Math.hypot(x - p.x, z - p.z) - 0.8 <= spd * (k + 1)) return { x, z, k: k + 1 };
  }
  const k = ballPathLen - 1;
  const x = ballPath[k * 3], z = ballPath[k * 3 + 2];
  return { x, z, k: ballPathLen + Math.hypot(x - p.x, z - p.z) / spd };
}

/** 공 가진 동료가 패스하기 좋은 '빈 공간' — 상대와 멀고, 패스길이 열려 있고, 되도록 앞쪽 */
function findOpenSpot(p, carrier) {
  if (p.openSpot && p.openSpotT > 0) { p.openSpotT--; return p.openSpot; }
  const atk = p.isBlue ? 1 : -1;
  const opps = fieldPlayers(p.isBlue ? teamB : teamA);
  const mates = fieldPlayers(p.isBlue ? teamA : teamB);
  const line = offsideLineX(p.isBlue);
  const cap = p.isBlue ? Math.max(line, ball.x) - 0.7 : Math.min(line, ball.x) + 0.7;
  let best = null, bestS = -Infinity;
  for (const r of [9, 13, 18]) {
    for (let deg = -120; deg <= 120; deg += 30) {
      const a = deg * Math.PI / 180;
      let x = carrier.x + Math.cos(a) * atk * r;
      let z = carrier.z + Math.sin(a) * r;
      x = p.isBlue ? Math.min(x, cap) : Math.max(x, cap);          // 오프사이드 안 걸리게
      x = clamp(x, -FIELD_W / 2 + 3, FIELD_W / 2 - 3);
      z = clamp(z, -FIELD_H / 2 + 2.5, FIELD_H / 2 - 2.5);
      let oppD = 99;
      for (const o of opps) oppD = Math.min(oppD, Math.hypot(o.x - x, o.z - z));
      let mateCrowd = 0;
      for (const m of mates) if (m !== p && m !== carrier && Math.hypot(m.x - x, m.z - z) < 7) mateCrowd++;
      const risk = laneRisk(carrier.x, carrier.z, x, z, 0.7, p.isBlue);
      const sc = Math.min(oppD, 10) * 1.6 - risk * 12 + (x - carrier.x) * atk * 0.35
        - Math.hypot(x - p.x, z - p.z) * 0.25 - mateCrowd * 6;
      if (sc > bestS) { bestS = sc; best = { x, z }; }
    }
  }
  p.openSpot = best;
  p.openSpotT = 12;
  return best;
}

/** 상대 수비 라인에서 가장 넓게 벌어진 틈 (침투할 통로) */
function findChannelZ(p) {
  const atk = p.isBlue ? 1 : -1;
  const line = offsideLineX(p.isBlue);
  const zs = fieldPlayers(p.isBlue ? teamB : teamA)
    .filter(o => o.role !== 'GK' && Math.abs(o.x - line) < 10).map(o => o.z).sort((a, b) => a - b);
  const edges = [-FIELD_H / 2 + 4, ...zs, FIELD_H / 2 - 4];
  let best = p.z, bestS = -Infinity;
  for (let i = 0; i < edges.length - 1; i++) {
    const w = edges[i + 1] - edges[i];
    const mid = (edges[i] + edges[i + 1]) / 2;
    const sc = w - Math.abs(mid - p.z) * 0.45 - Math.abs(mid) * 0.08;
    if (sc > bestS) { bestS = sc; best = mid; }
  }
  return best;
}

function receivePoint(p) {
  const m = predictIntercept(p, true);
  return {
    x: clamp(m.x, -FIELD_W / 2 + 0.5, FIELD_W / 2 - 0.5),
    z: clamp(m.z, -FIELD_H / 2 + 0.5, FIELD_H / 2 - 0.5),
  };
}

function desiredTarget(p, action) {
  const atk = p.isBlue ? 1 : -1;
  const pos = p.position;
  const carrier = ball.owner || ball.holdByGk;
  const side = p.homeZ < 0 ? -1 : 1;
  const situation = matchSituation(p);
  const shape = shapePoint(p, situation);
  let tx = shape.x;
  let tz = shape.z;
  const line = offsideLineX(p.isBlue);

  if (action === 'MOVE_WIDE') {
    tx = shape.x + atk * 3;
    tz = side * (FIELD_H / 2 - 6.5);
    // 같은 쪽 풀백이 오버래핑 중이면 윙어는 안쪽으로
    const fb = (p.isBlue ? teamA : teamB).find(m => m !== p && m.role === 'FB' && Math.sign(m.homeZ) === side);
    if (fb && (fb.x - p.homeX) * atk > 6 && p.role === 'WG') tz = side * 10;
  } else if (action === 'MAKE_RUN') {
    const cap = p.isBlue ? line - 1.1 : line + 1.1;
    tx = p.x + atk * (8 + (p.playerAttributes?.positioning || 0.5) * 4 * (0.7 + statMul(p, 'positioning') * STAT_FX.positioning.run)); // 위치선정: 침투 거리
    tx = p.isBlue ? Math.min(tx, cap, FIELD_W / 2 - 8) : Math.max(tx, cap, -FIELD_W / 2 + 8);
    // 수비수 사이 빈 틈으로 대각선 침투, 라인에 붙어서 스루패스를 기다림
    tz = lerp(p.z, findChannelZ(p), 0.7);
  } else if (action === 'FIND_SPACE') {
    if (carrier && carrier.isBlue === p.isBlue) {
      const spot = findOpenSpot(p, carrier);
      tx = spot.x; tz = spot.z;
    } else {
      const cx = carrier ? carrier.x : ball.x;
      const cz = carrier ? carrier.z : ball.z;
      tx = cx + atk * (pos === 'CDM' ? -5 : 7);
      tz = cz + side * (pos === 'ST' ? 3.5 : 8);
    }
  } else if (action === 'SUPPORT_ATTACK') {
    const cx = carrier ? carrier.x : ball.x;
    const cz = carrier ? carrier.z : ball.z;
    tx = cx - atk * 5;
    tz = cz + side * 6.5;
  } else if (action === 'PRESS_BALL') {
    // 골문 쪽으로 돌아가 길을 막고(jockey), 가까워지면 공을 향해 태클
    const own = -atk * (FIELD_W / 2);
    const c = ball.owner || null;
    const lead = c ? clamp(dist2(p, ball) / 0.18, 0, 14) : 0;
    const fx = ball.x + (c ? c.vx * lead : 0), fz = ball.z + (c ? c.vz * lead : 0);
    const [gx, gz] = norm2(own - fx, -fz);
    const goalSide = (ball.x - p.x) * atk > -0.3;
    if (p.lunge > 0 || (!c && dist2(p, ball) < 1.9)) { tx = ball.x; tz = ball.z; } // 태클 들어감
    else {
      // 골문 쪽에서 일정 거리를 두고 같이 움직이며 길을 막음
      const nearGoal = c && Math.hypot(c.x + atk * FIELD_W / 2, c.z) < DEF_AI.blockDist; // 우리 골문 25m 안 → 슈팅 길(공 → 골대)을 바짝 막음
      const keep = !goalSide ? 0.8 : nearGoal ? DEF_AI.blockKeep : teamAi.danger?.[p.isBlue ? 'blue' : 'red'] ? 1.7 : 2.6;
      tx = fx + gx * keep; tz = fz + gz * keep;
    }
  } else if (action === 'OVERLAP') {
    const c = carrier || ball;
    const cap = p.isBlue ? Math.max(line, ball.x) - 0.8 : Math.min(line, ball.x) + 0.8;
    tx = c.x + atk * 10;
    tx = p.isBlue ? Math.min(tx, cap, FIELD_W / 2 - 6) : Math.max(tx, cap, -FIELD_W / 2 + 6);
    tz = side * (FIELD_H / 2 - 4);
  } else if (action === 'BOX_RUN') {
    const goalX = atk * FIELD_W / 2;
    const cz = Math.sign((carrier || ball).z || 1);
    if (p.role === 'ST') { tx = goalX - atk * 6.5; tz = cz * 2.5; }            // 니어 포스트
    else if (p.role === 'WG') { tx = goalX - atk * 7.5; tz = -cz * 5; }          // 파 포스트
    else if (p.position === 'CAM') { tx = goalX - atk * 12; tz = -cz * 1; }      // 페널티 스팟
    else { tx = goalX - atk * 19; tz = -cz * 4; }                                 // 박스 바깥 세컨볼
    const cap = p.isBlue ? Math.max(line, ball.x) - 0.6 : Math.min(line, ball.x) + 0.6;
    tx = p.isBlue ? Math.min(tx, cap) : Math.max(tx, cap);
  } else if (action === 'RUN_IN_BEHIND') {
    tx = p.runTarget ? p.runTarget.x : tx;
    tz = p.runTarget ? p.runTarget.z : tz;
  } else if (action === 'SCREEN') {
    // 2번째 수비수: 공과 골문 사이 + 가장 위험한 패스 길목
    const own = -atk * (FIELD_W / 2);
    const [gx, gz] = norm2(own - ball.x, -ball.z);
    const danger = dangerousRunner(p) || markTarget(p);
    const near = teamAi.danger?.[p.isBlue ? 'blue' : 'red'];
    const ballDepth = Math.hypot(ball.x - own, ball.z);
    let gap = near || situation === 'loose' ? DEF_AI.looseBack : 6;
    if (ballDepth < FIELD_W / 3) gap = lerp(DEF_AI.coverMin, DEF_AI.coverMax, clamp((ballDepth - 12) / (FIELD_W / 3 - 12), 0, 1)); // 마지막 3분의 1: 공과 골대 사이 6~9m
    tx = ball.x + gx * gap;
    tz = ball.z + gz * gap;
    if (danger && !near) { tx = lerp(tx, (ball.x + danger.x) / 2, 0.5); tz = lerp(tz, (ball.z + danger.z) / 2, 0.5); }
  } else if (action === 'COVER_SPACE') {
    const own = -atk * (FIELD_W / 2);
    tx = lerp(shape.x, (ball.x * 0.45 + own * 0.55), 0.55);
    tz = lerp(shape.z, ball.z * 0.28, 0.45);
  } else if (action === 'MARK_OPPONENT') {
    const mark = markTarget(p);
    if (mark) { tx = mark.x - atk * 1.8; tz = mark.z; }
  } else if (action === 'TRACK_RUNNER') {
    const br = boxRunnerFor(p), runner = br || dangerousRunner(p);
    if (runner) {
      if (br) { const own = -atk * FIELD_W / 2; const [gx, gz] = norm2(own - br.x, -br.z); tx = br.x + gx * 1.2 + br.vx * 8; tz = br.z + gz * 1.2 + br.vz * 8; } // 골문 쪽에 붙어서 같이 뜀
      else { tx = runner.x - atk * 2.2; tz = runner.z; }
    }
  } else if (action === 'RECEIVE_BALL') {
    // 띄운 패스는 낙하지점으로, 땅볼은 공과 만날 지점으로
    if (p.lobLand && p.lobLand.ttl > 0) p.lobLand.ttl--;
    const meet = p.lobLand && p.lobLand.ttl > 0 && !ball.owner && (ball.y > 0.5 || Math.hypot(ball.vx, ball.vz) > 0.15 && dist2(p, ball) > 3) ? p.lobLand : receivePoint(p);
    if (p.lobLand && (ball.owner || ball.holdByGk || p.lobLand.ttl <= 0)) p.lobLand = null;
    tx = meet.x;
    tz = meet.z;
  } else if (action === 'RECOVER_DEFENSIVE_SHAPE' || action === 'HOLD_POSITION') {
    tx = shape.x;
    tz = shape.z;
  }
  // 수비 라인 유지: 수비할 때 센터백 · 풀백은 라인 평균 높이에서 2.5m 넘게 벗어나지 않음 (마크 · 추적 · 압박 중은 제외)
  if (situation === 'defend' && (p.role === 'CB' || p.role === 'FB') && (action === 'HOLD_POSITION' || action === 'RECOVER_DEFENSIVE_SHAPE' || action === 'COVER_SPACE')) {
    const L = backLineDepth(p.isBlue);
    if (L !== null) { const own = -atk * FIELD_W / 2; const dpt = clamp((tx - own) * atk, L - DEF_AI.lineGap, L + DEF_AI.lineGap); tx = own + atk * dpt; }
  }
  if (action === 'PRESS_BALL' || action === 'RECEIVE_BALL' || action === 'SCREEN' || action === 'RUN_IN_BEHIND') {
    return {
      x: clamp(tx, -FIELD_W / 2 + 1, FIELD_W / 2 - 1),
      z: clamp(tz, -FIELD_H / 2 + 1, FIELD_H / 2 - 1),
    };
  }
  [tx, tz] = leashPoint(p, action, tx, tz, shape);
  return separatePoint(p, tx, tz);
}

function canAiSprint(p, urgency = 0.5) {
  const st = p.stamina || 0;
  if (st < 28) return false;
  if (st < 42 && urgency < 0.75) return false;
  if (st < 58 && urgency < 0.45) return false;
  return true;
}

/** 붙어서 기다리다가 기회가 오면 태클 (상대가 등을 돌림 / 터치가 길어짐 / 골문 근처 / 오래 버팀) */
function decideLunge(p) {
  if (p.lunge > 0) { p.lunge--; return; }
  const c = ball.owner;
  if (!c || c.isBlue === p.isBlue) return;
  const d = dist2(p, c);
  if (d > 3.4) { p.containT = 0; return; }
  p.containT = (p.containT || 0) + 1;
  const atk = p.isBlue ? 1 : -1;
  const ownGoal = -atk * FIELD_W / 2;
  const [gx, gz] = norm2(ownGoal - c.x, -c.z);
  const facingAway = (c.faceX * gx + c.faceZ * gz) < -0.2;          // 공격수가 골문을 등짐
  const looseTouch = dist2(c, ball) > 0.7 && Math.hypot(c.vx, c.vz) > 0.15; // 빠르게 몰면서 공이 발에서 멂
  const danger = teamAi.danger?.[p.isBlue ? 'blue' : 'red'];
  const def = (statMul(p, 'standTackle') + statMul(p, 'marking')) / 2;
  const AG = STAT_FX.aggression;
  let chance = (0.006 + def * 0.006 + dumb(p) * 0.03) * (AG.lunge + statMul(p, 'aggression') * AG.lungeK); // 낮은 리그는 성급하게 몸을 날림 · 적극적일수록 자주
  if (facingAway) chance += 0.03;
  if (looseTouch) chance += 0.025;
  if (danger) chance += 0.02;
  if (p.containT > 70) chance += 0.03;
  if (Math.random() < chance) { p.lunge = 18; p.containT = 0; }
}

function steerOutfield(p) {
  if (p.role === 'GK' || p.sentOff) return;
  if (!p.targetPosition) p.targetPosition = { x: p.homeX, z: p.homeZ };
  // 반응 속도: 공이 갑자기 바뀐 직후엔 하던 대로 움직이다가 늦게 반응
  if (ball.joltF != null && !ball.owner && simFrame - ball.joltF < Math.max(0, 1.05 - statMul(p, 'reactions')) * STAT_FX.react) return;
  const situation = matchSituation(p);
  const presser = p.isBlue ? teamAi.bluePress : teamAi.redPress;
  p.actionLock = (p.actionLock || 0) - 1;
  if (p.actionLock <= 0 || teamAi.possFlip > 0) {
    p.currentAction = scoreAction(p, situation, presser);
    p.actionLock = (teamAi.possFlip > 0 ? 8 : 20) * (1 + dumb(p) * 1.5);
  }
  const cover = p.isBlue ? teamAi.blueCover : teamAi.redCover;
  if (p.expectPass > 0) {
    p.expectPass--;
    if (ball.owner || ball.holdByGk) p.expectPass = 0;
  }
  if (p.runTarget && (ball.owner || ball.holdByGk || p.runTarget.ttl <= 0)) p.runTarget = null;
  if (p.runTarget && !ball.owner) {
    p.runTarget.ttl--;
    if (dist2(p, ball) < 4.5 || Math.hypot(p.runTarget.x - p.x, p.runTarget.z - p.z) < 1.2) {
      p.runTarget = null;
      p.currentAction = 'RECEIVE_BALL';
    } else p.currentAction = 'RUN_IN_BEHIND';
  } else if (pendingReceiver === p || (p.expectPass > 0 && !ball.owner)) p.currentAction = 'RECEIVE_BALL';
  else if (p === presser && situation === 'loose') p.currentAction = 'RECEIVE_BALL';
  else if (p === cover && situation === 'loose' && presser && looseEta(p) - looseEta(presser) <= DEF_AI.loose2Eta) p.currentAction = 'RECEIVE_BALL'; // 2번째 선수도 1초 안에 닿으면 공으로 전력
  else if (p === cover && situation === 'loose' && looseSecondChase(p)) p.currentAction = 'SCREEN'; // 2번째 선수: 공 바로 뒤(골문 쪽 3m)에서 받쳐 줌 — 첫 선수와 부딪히지 않고 흘러나온 공을 잡음
  else if (p === presser && situation === 'defend') {
    p.currentAction = 'PRESS_BALL';
    decideLunge(p);
  }
  else if (p === cover && situation === 'defend') p.currentAction = 'SCREEN';
  if (p.currentAction !== 'PRESS_BALL') p.lunge = 0;
  // 오버래핑은 한 팀에 한 명만
  const ovKey = p.isBlue ? 'blueOverlap' : 'redOverlap';
  if (p.currentAction === 'OVERLAP') teamAi[ovKey] = p;
  else if (teamAi[ovKey] === p) teamAi[ovKey] = null;
  // 세트피스 중엔 공에 달려들지 않음
  if (phase === 'setpiece' && (p.currentAction === 'PRESS_BALL' || p.currentAction === 'RECEIVE_BALL')) p.currentAction = 'MARK_OPPONENT';
  // 스루패스 사전 침투: 우리 편이 W(스루)를 준비하는 동안 받을 선수가 수비 틈 쪽 · 라인 바로 앞까지 먼저 뜀
  if (p.preRun) {
    const own = ball.owner;
    if (--p.preRun.ttl <= 0 || !own || own === p || own.isBlue !== p.isBlue) p.preRun = null;
    else p.currentAction = 'MAKE_RUN';
  }
  const goal = p.preRun ? { x: p.preRun.x, z: p.preRun.z } : desiredTarget(p, p.currentAction || 'HOLD_POSITION');
  const snap = ['RECEIVE_BALL', 'PRESS_BALL', 'RUN_IN_BEHIND'].includes(p.currentAction) ? 0.5 : p.currentAction === 'SCREEN' ? 0.25 : 0.1;
  p.targetPosition.x = lerp(p.targetPosition.x, goal.x, snap);
  p.targetPosition.z = lerp(p.targetPosition.z, goal.z, snap);
  const d = Math.hypot(p.targetPosition.x - p.x, p.targetPosition.z - p.z);
  const attr = p.playerAttributes?.speed || 0.75;
  const spdStat = statMul(p, 'speed');
  const accStat = statMul(p, 'accel');
  let spd = WALK * (0.9 + attr * 0.45) * sprintMult(p) * spdStat;
  p.sprinting = false;

  const act = p.currentAction;
  let urgency = 0;
  if (act === 'PRESS_BALL') urgency = dist2(p, ball) < 11 ? 1 : 0.7;
  else if (act === 'RECEIVE_BALL') urgency = p.lobLand || p.runTarget || situation === 'loose' ? 1 : dist2(p, ball) > 6 ? 0.85 : 0.4; // 루즈볼은 전력으로
  else if (act === 'TRACK_RUNNER') urgency = 0.8;
  else if (act === 'MAKE_RUN') urgency = p.preRun ? 1 : 0.75;
  else if (act === 'FIND_SPACE') urgency = d > 5 ? 0.6 : 0.3;
  else if (act === 'SCREEN') urgency = situation === 'loose' ? 0.9 : 0.6;
  else if (act === 'OVERLAP') urgency = 0.8;
  else if (act === 'BOX_RUN') urgency = 0.7;
  else if (act === 'RUN_IN_BEHIND') urgency = 1;

  if (situation === 'attack') {
    // 팀이 올라가는데 내 자리보다 6m 이상 뒤에 있으면 뛰어서 따라붙음
    const sp = shapePoint(p, situation);
    if ((sp.x - p.x) * (p.isBlue ? 1 : -1) > 6) urgency = Math.max(urgency, 0.7);
  }
  // 루즈볼: 공으로 가는 1~2번째 선수 · 받쳐 주는 선수는 걷지 않고 전력 (도착 직전 감속도 공 바로 앞에서만)
  const looseRun = situation === 'loose' && !ball.owner && !ball.holdByGk && (act === 'RECEIVE_BALL' || act === 'SCREEN') && dist2(p, ball) > 1.2;
  if (looseRun && p.stamina > 8) {
    spd = SPRINT * sprintMult(p) * (0.72 + attr * 0.2) * spdStat * (0.92 + accStat * 0.1);
    p.sprinting = true;
  } else if (urgency >= 0.45 && canAiSprint(p, urgency) && d > 3.5) {
    const sprintBoost = 0.68 + attr * 0.22;
    spd = Math.min(SPRINT * sprintMult(p) * sprintBoost * spdStat * (0.92 + accStat * 0.1), spd * 1.28);
    p.sprinting = true;
  }
  const hurryLob = act === 'RECEIVE_BALL' && p.lobLand && d > 0.8; // 낙하지점까지는 감속 없이
  if (urgency >= 0.45 && hurryLob && !p.sprinting && canAiSprint(p, urgency)) { spd = SPRINT * sprintMult(p) * spdStat * 0.85; p.sprinting = true; }
  if (act !== 'PRESS_BALL' && act !== 'RUN_IN_BEHIND' && !hurryLob && !(looseRun && act === 'RECEIVE_BALL')) spd *= clamp(d / (5.5 / Math.max(0.7, accStat)), looseRun ? 0.6 : 0.28, 1);
  if (act === 'PRESS_BALL' || act === 'TRACK_RUNNER' || act === 'MARK_OPPONENT') spd *= 0.94 + sm(p, 'marking') * STAT_FX.marking.k; // 대인 수비: 상대를 따라붙는 속도
  if (act === 'PRESS_BALL') {
    const c = ball.owner;
    const cSpd = c ? Math.hypot(c.vx, c.vz) : 0;
    const db = dist2(p, ball);
    spd = Math.max(spd, WALK * 1.1 * spdStat, Math.min(cSpd, maxRunSpeed(p)));
    if (db > 2.2 && (canAiSprint(p, 1) || teamAi.danger?.[p.isBlue ? 'blue' : 'red'])) {
      spd = Math.max(spd, SPRINT * sprintMult(p) * 0.9 * spdStat);
      p.sprinting = true;
    }
    if (db < 0.4) spd *= 0.5;
  }

  moveToward(p, p.targetPosition.x, p.targetPosition.z, spd);
  if (p.currentAction === 'RECEIVE_BALL' && ball.y > 1.05 && dist2(p, ball) < 4) {
    p.jumpY = Math.min(0.55, (p.jumpY || 0) + 0.08);
  }
}

function aiTeammate(p) {
  if (p.sentOff) return;
  if (devFlags.on && p.role !== 'GK' && devAiOverride(p, devFlags.mateAi)) return;
  if (p.role === 'GK') { aiGk(p); return; }
  steerOutfield(p);
}

function pickAiPassTarget(from, team) {
  const atk = from.isBlue ? 1 : -1;
  let best = null;
  let bestS = -Infinity;
  for (const m of fieldPlayers(team)) {
    if (m === from || m.role === 'GK') continue;
    const d = dist2(from, m);
    if (d < 3 || d > 42) continue;
    const ahead = (m.x - from.x) * atk;
    let s = ahead * 1.1 - d * 0.35;
    s += (m.actionScores?.FIND_SPACE || 0) * 0.35;
    s += (m.actionScores?.MAKE_RUN || 0) * 0.25;
    s += (m.actionScores?.SUPPORT_ATTACK || 0) * 0.2;
    if (m.position === 'ST' || m.position === 'CAM') s += 6;
    if (m.position === 'LW' || m.position === 'RW') s += 4;
    const marked = nearestOpp(m);
    if (marked && dist2(m, marked) < 5) s -= 10;
    // 패스 길목에 상대가 있으면 감점
    const [lx, lz] = norm2(m.x - from.x, m.z - from.z);
    for (const o of fieldPlayers(from.isBlue ? teamB : teamA)) {
      const t = (o.x - from.x) * lx + (o.z - from.z) * lz;
      if (t < 1 || t > d - 1) continue;
      const perp = Math.abs((o.x - from.x) * lz - (o.z - from.z) * lx);
      if (perp < 1.6) s -= 14;
    }
    if (phase === 'play' && isOffsideAtPass(from, m)) s -= 60;
    if (s > bestS) { bestS = s; best = m; }
  }
  return best || nearestTeammate(from, team);
}

// ===== AI 판단용 헬퍼 =====
function oppsOf(p) { return fieldPlayers(p.isBlue ? teamB : teamA); }
function matesOf(p) { return fieldPlayers(p.isBlue ? teamA : teamB); }

function nearestOppDist(x, z, isBlue) {
  let best = Infinity;
  for (const o of fieldPlayers(isBlue ? teamB : teamA)) {
    const d = Math.hypot(o.x - x, o.z - z);
    if (d < best) best = d;
  }
  return best;
}

/** 패스길 위험도: 공이 지나가는 동안 상대가 길목에 닿을 수 있으면 위험 */
function laneRisk(fromX, fromZ, toX, toZ, ballSpd, isBlue) {
  const D = Math.hypot(toX - fromX, toZ - fromZ);
  if (D < 0.1) return 0;
  const lx = (toX - fromX) / D, lz = (toZ - fromZ) / D;
  let risk = 0;
  for (const o of fieldPlayers(isBlue ? teamB : teamA)) {
    const t = (o.x - fromX) * lx + (o.z - fromZ) * lz;
    if (t < 0.5 || t > D + 1) continue;
    const perp = Math.abs((o.x - fromX) * lz - (o.z - fromZ) * lx);
    const frames = t / Math.max(0.3, ballSpd);
    const reach = (o.role === 'GK' ? 1.6 : 1.0) + frames * WALK * 0.9;
    if (perp < reach) risk += (reach - perp) / reach;
  }
  return risk;
}

/** 슛 기대값 비슷한 점수: 골문이 보이는 각도, 거리, 슛 길목의 수비수 */
function shotQuality(p, x = p.x, z = p.z) {
  const atk = p.isBlue ? 1 : -1;
  const goalX = atk * FIELD_W / 2;
  if ((goalX - x) * atk <= 0) return 0;
  const dx = Math.abs(goalX - x);
  const d = Math.hypot(dx, z);
  if (d > 34) return 0;
  const angle = Math.abs(Math.atan2(GOAL_W / 2 - z, dx) - Math.atan2(-GOAL_W / 2 - z, dx));
  let q = angle * 1.6 / (1 + d * 0.06);
  for (const o of fieldPlayers(p.isBlue ? teamB : teamA)) {
    if (o.role === 'GK') continue;
    const t = ((o.x - x) * (goalX - x) + (o.z - z) * (0 - z)) / (d * d);
    if (t <= 0 || t >= 1) continue;
    const px = x + (goalX - x) * t, pz = z - z * t;
    if (Math.hypot(o.x - px, o.z - pz) < 1.0 + t * 1.6) q *= 0.55;
  }
  return q * (0.8 + shotAcc(p, Math.hypot((p.isBlue ? FIELD_W / 2 : -FIELD_W / 2) - p.x, p.z)) * 0.25);
}

/** 앞쪽으로 가장 길게 뚫려 있는 드리블 방향 */
function bestDribbleDir(p) {
  const atk = p.isBlue ? 1 : -1;
  let best = [atk, 0], bestS = -Infinity, bestFree = 0;
  for (const a of [-1.2, -0.7, -0.35, 0, 0.35, 0.7, 1.2]) {
    const dx = Math.cos(a) * atk, dz = Math.sin(a);
    let free = 15;
    for (const o of oppsOf(p)) {
      const t = (o.x - p.x) * dx + (o.z - p.z) * dz;
      if (t <= 0 || t > 15) continue;
      const perp = Math.abs((o.x - p.x) * dz - (o.z - p.z) * dx);
      if (perp < 2.4) free = Math.min(free, t - (2.4 - perp));
    }
    if (Math.abs(p.z + dz * 6) > FIELD_H / 2 - 2) free -= 8;
    if (Math.abs(p.x + dx * 6) > FIELD_W / 2 - 2) free -= 8;
    const s = free + Math.cos(a) * 3;
    if (s > bestS) { bestS = s; best = [dx, dz]; bestFree = free; }
  }
  return { dir: best, free: bestFree };
}

/** 공 가진 AI의 선택지(슛/패스/로빙/스루/크로스/드리블)를 점수로 비교 */
function aiDecide(p, pressDist) {
  const atk = p.isBlue ? 1 : -1;
  const goalX = atk * FIELD_W / 2;
  const opts = [];
  const q = shotQuality(p);
  if (q > 0.08) opts.push({ kind: 'shot', u: q * 160 - 12 });

  for (const m of matesOf(p)) {
    if (m === p || m.role === 'GK') continue;
    const d = dist2(p, m);
    if (d < 4 || d > 50) continue;
    const offside = isOffsideAtPass(p, m);
    const progress = (m.x - p.x) * atk;
    const open = Math.min(nearestOppDist(m.x, m.z, p.isBlue), 9);
    const runBonus = m.currentAction === 'OVERLAP' ? 8 : m.currentAction === 'BOX_RUN' ? 5 : 0;
    const base = progress * 0.8 + open * 2 - d * 0.1 + shotQuality(m) * 45 + runBonus;
    if (!offside) {
      const v = groundPassSpeed(d);
      const risk = laneRisk(p.x, p.z, m.x, m.z, (v + 0.3) / 2, p.isBlue);
      if (risk < 0.7 && d < 36) opts.push({ kind: 'pass', mate: m, lofted: false, u: base - risk * 12 });
      if (d > 14) opts.push({ kind: 'pass', mate: m, lofted: true, u: base - Math.max(0, 4.5 - open) * 4 - 7 });
    }
    // 스루: 받을 선수 앞 공간에 상대보다 먼저 닿을 수 있으면
    if (m.role !== 'CB' && progress > -3 && !offside && Math.random() < 0.25 + aiIQ(p) * 0.75) {
      const lead = throughLeadPoint(p, m, 0.45);
      const oppT = (nearestOppDist(lead.x, lead.z, p.isBlue) - 1) / (SPRINT * 0.9);
      if (oppT > lead.runFrames * 0.9 && (lead.x - p.x) * atk > 4) {
        const lr = laneRisk(p.x, p.z, lead.x, lead.z, 0.8, p.isBlue);
        opts.push({ kind: 'through', mate: m, lead, u: (lead.x - p.x) * atk + 10 + shotQuality(m, lead.x, lead.z) * 60 - lr * 10 });
      }
    }
  }
  // 측면에서 박스 안으로 크로스
  if (Math.abs(p.z) > 13 && (goalX - p.x) * atk < 26 && Math.random() < 0.35 + aiIQ(p) * 0.65) {
    for (const m of matesOf(p)) {
      if (m === p || m.role === 'GK') continue;
      if ((goalX - m.x) * atk < 15 && Math.abs(m.z) < 11) {
        opts.push({ kind: 'cross', mate: m, u: 20 + Math.min(nearestOppDist(m.x, m.z, p.isBlue), 5) * 2.5 });
      }
    }
  }
  const dr = bestDribbleDir(p);
  let du = dr.free * 1.4 + dr.dir[0] * atk * 4 + statMul(p, 'dribbling') * 4 - 4;
  if (pressDist < 2.2) du -= 12;
  opts.push({ kind: 'dribble', dir: dr.dir, free: dr.free, u: du });

  let best = opts[0];
  for (const o of opts) {
    o.u += Math.random() * (3 + dumb(p) * 28);
    if (o.u > best.u) best = o;
  }
  return best;
}

function aiExecutePass(p, mate, lofted = false) {
  if (!mate) return false;
  if (phase === 'play' && isOffsideAtPass(p, mate)) { callOffside(p, mate); return true; }
  const kind = lofted ? 'lob' : dist2(p, mate) > 28 ? 'long' : 'short';
  return !!doPass(p, kind, 0.5, { target: mate });
}

function aiThroughPass(p, mate, lead) {
  if (phase === 'play' && isOffsideAtPass(p, mate)) { callOffside(p, mate); return; }
  doPass(p, 'through', 0.45, { target: mate, lead });
}

function aiCross(p, mate) {
  doPass(p, 'cross', 0.75, { target: mate });
}

function aiTryShot(p, force = false) {
  const atk = p.isBlue ? 1 : -1;
  const goalX = atk * FIELD_W / 2;
  const dist = Math.hypot(p.x - goalX, p.z);
  if (!force && shotQuality(p) < 0.12) return false;
  const finish = shotAcc(p, dist);
  const shotPow = statMul(p, 'shotPower');
  const fatigue = staminaFatigue(p);
  const gk = oppsOf(p).find(o => o.role === 'GK');
  // 키퍼가 비운 쪽, 각도가 좁으면 먼 포스트
  let side = gk ? (gk.z > 0.3 ? -1 : gk.z < -0.3 ? 1 : (Math.random() < 0.5 ? -1 : 1)) : (Math.random() < 0.5 ? -1 : 1);
  if (Math.abs(p.z) > 6) side = -Math.sign(p.z);
  let aimZ = side * (GOAL_W / 2 - 0.75);
  decideKickFoot(p, goalX, aimZ);
  const tk = shotTurnK(p, goalX, aimZ); // 몸 방향과 슛 방향 차이 감점 (SHOT_BODY · AI도 같음 — 사용자 결정)
  const err = GOAL_W * Math.max(0.03, 0.26 - finish * 0.15 + fatigue * 0.22 + dist * 0.004 + dumb(p) * 0.22) * footErr(p) * composureErr(p) * volleyErr(p) * tk.err;
  aimZ += (Math.random() - 0.5) * 2 * err;
  const spd = clamp(1.0 + dist * 0.012, 1.0, 1.45) * (0.82 + shotPow * STAT_FX.shotPow) * tk.pow;
  const low = Math.random() < 0.55;
  const vy = ((low ? 0.05 + dist * 0.002 : 0.1 + dist * 0.006) + fatigue * 0.06) * 1.12;
  kickFrom(p, spd, goalX, aimZ, { lift: 0.08, vy, isShot: true, spin: { side: 0, top: 0.45 } });
  stats.shots[p.isBlue ? 0 : 1]++;
  return true;
}

/** 공 가진 AI: 짧게 판단 → 실행, 드리블 중엔 뚫린 방향으로 */
function aiCarrier(p) {
  const presser = nearestOpp(p);
  const pressDist = presser ? dist2(p, presser) : 99;
  p.targetPosition = p.targetPosition || { x: p.x, z: p.z };
  if (pressDist < 2.2 && p.aiTimer > 5) p.aiTimer = 5; // 압박 오면 빨리 판단

  if (p.aiTimer <= 0 && kickCooldown <= 0 && dribReach(p)) {
    const plan = aiDecide(p, pressDist);
    if (plan.kind === 'shot') { aiTryShot(p, true); p.aiTimer = 30; return; }
    if (plan.kind === 'pass') { aiExecutePass(p, plan.mate, plan.lofted); p.aiTimer = 30; return; }
    if (plan.kind === 'through') { aiThroughPass(p, plan.mate, plan.lead); p.aiTimer = 30; return; }
    if (plan.kind === 'cross') { aiCross(p, plan.mate); p.aiTimer = 30; return; }
    p.dribDir = plan.dir;
    p.dribFree = plan.free;
    p.aiTimer = (pressDist < 4 ? 7 : 13) * (1 + dumb(p) * 1.3);
  }
  const atk = p.isBlue ? 1 : -1;
  const [dx, dz] = p.dribDir || [atk, 0];
  const tx = clamp(p.x + dx * 6, -FIELD_W / 2 + 2, FIELD_W / 2 - 2);
  const tz = clamp(p.z + dz * 6, -FIELD_H / 2 + 2.5, FIELD_H / 2 - 2.5);
  p.targetPosition.x = lerp(p.targetPosition.x, tx, 0.3);
  p.targetPosition.z = lerp(p.targetPosition.z, tz, 0.3);
  const bGap = Math.hypot(ball.x - p.x, ball.z - p.z);
  if (bGap > DRIBBLE.touchR + 0.15) {
    // 공이 앞에 나가 있으면 공이 굴러갈 자리 쪽으로 가서 새 방향으로 터치 (공은 터치 때만 방향이 바뀜)
    const lead = clamp(bGap * 3, 2, 10), bx = ball.x + ball.vx * lead, bz = ball.z + ball.vz * lead;
    const w = clamp((bGap - DRIBBLE.touchR) / 1.0, 0, 1);
    p.targetPosition.x = lerp(p.targetPosition.x, bx + dx * 0.4, w); p.targetPosition.z = lerp(p.targetPosition.z, bz + dz * 0.4, w);
  }
  const open = (p.dribFree || 0) > 7;
  const wantSprint = canAiSprint(p, open ? 0.8 : pressDist < 5 ? 1 : 0.3) && (open || pressDist < 5);
  p.sprinting = wantSprint;
  p.dribAim = { x: dx, z: dz, f: simFrame }; // 터치할 때 공을 보낼 방향
  const spdStat = statMul(p, 'speed');
  const accStat = statMul(p, 'accel');
  const drib = dribSpeedMul(p, wantSprint); // 사람과 같은 드리블 속도 배율 (DRIB_SPEED)
  const spd = (wantSprint
    ? SPRINT * sprintMult(p) * (0.72 + (p.playerAttributes?.speed || 0.7) * 0.2) * spdStat * (0.92 + accStat * 0.1)
    : WALK * (1.0 + (p.playerAttributes?.accel || 0.7) * 0.12) * spdStat * (0.9 + accStat * 0.12)) * drib;
  moveToward(p, p.targetPosition.x, p.targetPosition.z, spd);
}

function aiSetpieceKick(p) {
  if (setpiece.type === 'kickoff') {
    const mates = matesOf(p).filter(m => m !== p && m.role !== 'GK' && (m.x - p.x) * (p.isBlue ? 1 : -1) < 2)
      .sort((a, b) => dist2(a, p) - dist2(b, p));
    const mate = mates[Math.floor(Math.random() * Math.min(2, mates.length))];
    if (mate) aiExecutePass(p, mate, false);
    else kickFrom(p, 0.5, p.x - (p.isBlue ? 8 : -8), p.z);
    return;
  }
  if (setpiece.type === 'penalty') {
    const aim = (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 2.3);
    startPenRun(p, 0.3 + Math.random() * 0.5, aim);
  } else if (setpiece.type === 'freekick') {
    const near = Math.hypot(ball.x + FIELD_W / 2, ball.z) < 30;
    if (near && !setpiece.indirect && Math.random() < 0.62) {
      // 벽을 넘겨 감아차기 — 마그누스 효과로 골문 쪽으로 휨
      const aimZ = (Math.random() < 0.5 ? -1 : 1) * GOAL_W * 0.35;
      const [dx, dz] = norm2(-FIELD_W / 2 - ball.x, aimZ - ball.z);
      const side = curlToward(dx, dz, 0, -ball.z || 1) * 0.7;
      // 휘는 만큼 반대쪽으로 겨냥 (왼쪽 벡터 L=(dz,-dx) 반대)
      kickFrom(p, 1.12, -FIELD_W / 2, aimZ + Math.sign(side) * dx * 1.8, {
        lift: 0.18, vy: 0.34, isShot: true, spin: { side, top: 0.5 },
      });
      stats.shots[1]++;
    } else {
      aiExecutePass(p, pickAiPassTarget(p, teamB), true);
    }
  } else if (setpiece.type === 'corner') {
    // 박스 안에서 가장 자유로운 공격수에게 띄움
    const inBox = teamB.filter(m => !m.sentOff && m !== p && m.x < -FIELD_W / 2 + 16 && Math.abs(m.z) < 12);
    let mate = null, bestOpen = -1;
    for (const m of inBox) {
      const o = nearestOppDist(m.x, m.z, false) + Math.random();
      if (o > bestOpen) { bestOpen = o; mate = m; }
    }
    if (mate) aiCross(p, mate);
    else {
      const tx = -FIELD_W / 2 + 8, tz = (Math.random() - 0.5) * 10;
      const L = loftedLaunch(Math.hypot(tx - ball.x, tz - ball.z), 0.7);
      kickFrom(p, L.spd, tx, tz, { lift: 0.05, vy: L.vy });
      stats.passes[1]++;
    }
  } else if (setpiece.type === 'throw') {
    const long = Math.random() < 0.3;
    throwIn(p, findThrowTarget(p, long ? 26 : 16), long);
  } else if (setpiece.type === 'goalkick') {
    const mate = pickAiPassTarget(p, teamB);
    const upfield = true;
    if (mate && dist2(p, mate) > 6) {
      aiExecutePass(p, mate, upfield && dist2(p, mate) > 16);
    } else {
      const tx = ball.x - (upfield ? 30 : 12), tz = clamp(ball.z * 0.6, -FIELD_H / 2 + 3, FIELD_H / 2 - 3);
      const L = loftedLaunch(Math.hypot(tx - ball.x, tz - ball.z), 0.5);
      kickFrom(p, L.spd, tx, tz, { lift: 0.05, vy: L.vy });
      stats.passes[1]++;
    }
  }
}

function aiOpponent(p) {
  if (p.sentOff) return;
  if (devFlags.on && p.role !== 'GK' && devAiOverride(p, devFlags.oppAi)) return;
  p.aiTimer--;

  if (phase === 'setpiece' && setpiece && setpiece.taker === p && !setpiece.teamBlue) {
    if (setpiece.cut) return;
    p.vx = 0;
    p.vz = 0;
    if (p.aiTimer <= 0) {
      aiSetpieceKick(p);
      p.aiTimer = 40;
    }
    return;
  }

  if (p.role === 'GK') { aiGk(p); return; }

  if (ball.owner === p) {
    p.currentAction = 'SUPPORT_ATTACK';
    aiCarrier(p);
    return;
  }
  steerOutfield(p);
}
