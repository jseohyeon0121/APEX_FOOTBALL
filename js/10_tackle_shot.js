// APEX FOOTBALL — 10_tackle_shot.js
// 태클 · 슛 조준 · 감아차기 · 파워슛 · 치고 달리기
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// =====================================================================
//  공 탈취 · 태클
// =====================================================================
/** 탈취 성공 확률: 능력치 · 위치(정면/옆/뒤) · 태클 방향과 공 방향 · 공 보호 */
function tackleChance(p, o, kind, tdir = null) {
  const c = TUNE.tackle;
  const [fx, fz] = norm2(o.faceX, o.faceZ);
  const [rx, rz] = norm2(p.x - o.x, p.z - o.z);
  const front = fx * rx + fz * rz; // 1 정면 · 0 옆 · -1 뒤
  const tk = kind === 'slide' ? statMul(p, 'slideTackle') : kind === 'stand' ? statMul(p, 'standTackle') : (statMul(p, 'standTackle') + statMul(p, 'marking')) / 2; // 슬라이딩 · 스탠딩 · 몸으로 붙기(태클+대인)
  const CF = STAT_FX.carrier, hold = statMul(o, 'dribbling') * CF.drib + statMul(o, 'balance') * CF.bal + statMul(o, 'agility') * CF.agi; // 공 가진 선수가 버티는 힘
  let ch = (kind === 'slide' ? c.slideBase : kind === 'stand' ? c.standBase : 0.42) + (tk - hold) * 1.3;
  if (front > 0.35) ch += c.front;
  else if (front > -0.25) ch *= c.sideMul;
  else ch *= c.backMul;
  if (tdir) {
    const [bx, bz] = norm2(ball.x - p.x, ball.z - p.z);
    const align = Math.max(0, tdir[0] * bx + tdir[1] * bz);
    ch *= 1 - c.alignW + c.alignW * align;
  }
  // 공 보호: 천천히 움직이며 몸으로 공을 가리고 있으면
  const shield = Math.hypot(o.vx, o.vz) < 0.06 && Math.hypot(ball.x - p.x, ball.z - p.z) > Math.hypot(o.x - p.x, o.z - p.z);
  if (shield) ch *= c.shieldMul;
  ch *= clamp(1 + (strengthOf(p) - strengthOf(o)) * STAT_FX.strength, 0.7, 1.35); // 몸싸움 (체중 포함)
  return { chance: clamp(ch, 0.05, 0.85), front };
}
// ===== 태클 성공 = 거리 판정 (사용자 요청 '태클 성공도 확률 말고 거리 판정으로' · 몸으로 뺏기 BODY_DUEL과 같은 방식) =====
// 태클하는 발이 공에 먼저 닿으면 성공: 태클 선수의 공까지 거리 < 공 가진 선수의 공까지 거리 + 유리함
// 유리함(m) = 위치별 기본[정면 · 옆 · 뒤](발을 뻗는 길이 — 슬라이딩이 더 김) + (태클 능력치 − 버티는 힘)×skillK + (몸싸움 배율 − 1)×strK
//            + (태클 방향이 공 쪽인 정도 − 1)×alignK − 공 보호(천천히 · 몸으로 가림)면 shield
// 기본값은 예전 확률(tackleChance)의 평균 성공률과 같아지게 맞춤 (측정: 스탠딩 정면 67 → 65% · 옆 37 → 37% · 뒤 13 → 12% / 슬라이딩 68 → 68% · 38 → 42% · 13 → 15%) — 임의로 정한 값
const TACKLE_DUEL = { stand: [0.33, 0.5, 0.6], slide: [0.92, 0.9, 0.8], skillK: 0.5, strK: 0.4, alignK: 0.3, shield: 0.25 };
function tackleWon(p, o, kind, tdir) {
  const D = TACKLE_DUEL, CF = STAT_FX.carrier;
  const [fx, fz] = norm2(o.faceX, o.faceZ), [rx, rz] = norm2(p.x - o.x, p.z - o.z);
  const front = fx * rx + fz * rz; // 1 정면 · 0 옆 · -1 뒤
  const tk = kind === 'slide' ? statMul(p, 'slideTackle') : statMul(p, 'standTackle');
  const hold = statMul(o, 'dribbling') * CF.drib + statMul(o, 'balance') * CF.bal + statMul(o, 'agility') * CF.agi;
  const pow = clamp(1 + (strengthOf(p) - strengthOf(o)) * STAT_FX.strength, 0.7, 1.35);
  const shield = Math.hypot(o.vx, o.vz) < 0.06 && Math.hypot(ball.x - p.x, ball.z - p.z) > Math.hypot(o.x - p.x, o.z - p.z);
  const [bx, bz] = norm2(ball.x - p.x, ball.z - p.z), align = tdir ? Math.max(0, tdir[0] * bx + tdir[1] * bz) : 1;
  const B = D[kind] || D.stand;
  const adv = (front > 0.35 ? B[0] : front > -0.25 ? B[1] : B[2]) + (tk - hold) * D.skillK + (pow - 1) * D.strK + (align - 1) * D.alignK - (shield ? D.shield : 0);
  const margin = dist2(o, ball) + adv - dist2(p, ball); // + = 태클 발이 먼저 닿음
  return { won: margin > 0, margin, front };
}
/** 개발자 그라운드: AI 대신 허수아비(제자리) · 압박(공으로 돌진) */
function devAiOverride(p, mode) {
  if (mode === 'dummy') { p.vx *= 0.7; p.vz *= 0.7; if (ball.owner !== p) [p.faceX, p.faceZ] = norm2(ball.x - p.x, ball.z - p.z); return true; }
  if (mode === 'press' && ball.owner !== p) { moveToward(p, ball.x, ball.z, SPRINT * 0.85); p.lunge = dist2(p, ball) < 2 ? 18 : 0; return true; }
  return false;
}
function startTackle(p, kind) {
  if (!p || p.sentOff || p.tackle || p.tackleCd > 0 || p.stun > 0 || p.role === 'GK') return false;
  if (ball.owner === p || ball.holdByGk === p) return false;
  let [dx, dz] = getInputDir();
  if (!dx && !dz) [dx, dz] = norm2(ball.x - p.x, ball.z - p.z);
  p.tackle = { kind, t: kind === 'slide' ? TUNE.tackle.slideT : TUNE.tackle.standT, dx, dz, hit: false };
  if (kind === 'slide') { const T = GLB_ACT.T.tackle; glbCue(p, p.preferredFoot === 'left' ? 'tackle_L' : 'tackle', [[0, T[0]], [TUNE.tackle.slideT / 60, T[1]]], { end: T[2], exit: T[1], pin: true }); } // 새 모델 슬라이딩 동작 (겉모습만)
  p.faceX = dx; p.faceZ = dz;
  emitEvent('tackle_start', { kind, by: p, msg: `${kind === 'slide' ? '슬라이딩' : '스탠딩'} 태클 시도 — ${pname2(p)}` });
  return true;
}
/** 태클 중 이동 + 판정. 처리했으면 true (일반 이동 대신) */
function updateTackle(p) {
  const T = p.tackle;
  if (!T) return false;
  const c = TUNE.tackle;
  const slide = T.kind === 'slide';
  const total = slide ? c.slideT : c.standT;
  const age = total - T.t;
  const sp = slide ? SPRINT * 1.35 * Math.max(0.1, 1 - age / (total - 4)) : SPRINT * (age < 6 ? 0.85 : 0.3);
  p.vx = T.dx * sp * statMul(p, 'speed');
  p.vz = T.dz * sp * statMul(p, 'speed');
  if (!T.hit && phase === 'play') resolveTackle(p, T);
  if (--T.t <= 0) {
    p.tackle = null;
    if (!T.hit) emitEvent('tackle_miss', { kind: T.kind, by: p, msg: `태클 헛발 — ${pname2(p)}` });
    p.tackleCd = T.won ? 16 : slide ? c.slideCd : c.standCd;
    if (slide) p.stun = T.won ? 10 : c.slideStun;
  }
  return true;
}
function resolveTackle(p, T) {
  const c = TUNE.tackle;
  const slide = T.kind === 'slide';
  if (ball.holdByGk || ball.y > 0.9) return; // 공중 · 키퍼 손 = 지상 태클 없음
  const reach = PLAYER_R + (slide ? c.slideReach : c.standReach);
  const d = Math.hypot(ball.x - p.x, ball.z - p.z);
  if (d > reach) return;
  const [bx, bz] = norm2(ball.x - p.x, ball.z - p.z);
  if (T.dx * bx + T.dz * bz < (slide ? 0.2 : -0.1)) return; // 태클 방향 앞에 있어야
  if ((ball.lockT || 0) > 0) return;
  const o = ball.owner;
  if (o && o.isBlue === p.isBlue) return;
  T.hit = true;
  if (!o) { // 자유 공: 태클로 건드림
    pokeBall(p, T, slide ? 0.3 : 0.18);
    if (!slide) { takeBall(p, 'tackle'); }
    emitEvent('tackle_loose', { kind: T.kind, by: p, msg: `태클로 자유 공 처리 — ${pname2(p)}` });
    T.won = true;
    return;
  }
  const { won, margin, front } = tackleWon(p, o, T.kind, [T.dx, T.dz]); // 거리 판정 (예전 확률 tackleChance는 남겨 둠 — 안 씀)
  const back = front < -0.25;
  if (tackleFoulExt(p, o, won, slide, back)) { T.won = false; return; }
  stats.tackles = stats.tackles || [0, 0];
  if (!won) {
    emitEvent('tackle_fail', { kind: T.kind, by: p, victim: o, margin, msg: `태클 실패 (${margin.toFixed(2)}m 늦음) — ${pname2(p)} → ${pname2(o)}` });
    return;
  }
  T.won = true;
  stats.tackles[p.isBlue ? 0 : 1]++;
  o.dispossessCd = 42;
  o.stun = Math.max(o.stun || 0, Math.round(clamp(1.1 - statMul(o, 'balance'), 0, 0.8) * STAT_FX.stumble)); // 밸런스가 낮으면 비틀거림
  // 4. 공 분리: 태클 방향으로 자연스럽게 — 스탠딩은 공이 공 가진 선수보다 내 발에 가까우면 바로 내 공 (예전 55% 주사위 → 거리)
  if (!slide && dist2(p, ball) < dist2(o, ball)) {
    takeBall(p, 'tackle');
  } else {
    ball.owner = null;
    pokeBall(p, T, slide ? 0.2 + Math.random() * 0.06 : 0.15);
    nextTouchCause = 'tackle';
    touchBall(p);
    ball.lockT = TUNE.claimLock;
  }
  emitEvent('tackle_win', { kind: T.kind, by: p, victim: o, margin, msg: `태클 성공 (${margin.toFixed(2)}m 먼저) — ${pname2(p)} ← ${pname2(o)}` });
}
function pokeBall(p, T, spd) {
  ball.owner = null; ball.holdByGk = null;
  const [dx, dz] = norm2(T.dx * 0.7 + (ball.x - p.x) * 0.3, T.dz * 0.7 + (ball.z - p.z) * 0.3);
  ball.vx = dx * spd; ball.vz = dz * spd; ball.vy = 0.02;
  ball.y = BALL_R;
  ball.wx = ball.wy = ball.wz = 0;
  ball.lastShot = false;
  if (pendingReceiver && pendingReceiver.isBlue !== p.isBlue) pendingReceiver = null;
}
/** 소유권 넘기기 (한 곳에서만) */
function takeBall(p, cause) {
  ball.owner = p; ball.holdByGk = null;
  ball.fromThrow = false; ball.lastShot = false;
  ball.vy = 0; ball.wx = ball.wy = ball.wz = 0;
  nextTouchCause = cause;
  touchBall(p);
  ball.lockT = TUNE.claimLock;
  if (pendingReceiver && pendingReceiver !== p) pendingReceiver = null;
  if (p.isBlue) setActive(p); else p.aiTimer = 10 + Math.random() * 15;
}
/** 태클 파울: 뒤에서 · 슬라이딩 · 실패일수록 위험 */
function tackleFoulExt(p, o, won, slide, back) {
  if (!slide && !back) return tackleFoul(p, o, won);
  if (foulCd > 0 || phase !== 'play') return false;
  if (devFlags.noFouls) return false;
  let ch = (slide ? 0.12 : 0.05) + (back ? 0.35 : 0) - statMul(p, slide ? 'slideTackle' : 'standTackle') * 0.05 + (statMul(p, 'aggression') - 0.65) * STAT_FX.aggression.foul;
  if (won) ch *= 0.3;
  if (Math.random() >= clamp(ch, 0.01, 0.6)) return false;
  awardFoul(p, o, o.x, o.z, cardYellow(p, o, back, slide)); // 경고 = 점수 (A3 · 13_fouls_setpieces.js CARD)
  return true;
}
/** 공이 떨어질 곳 (띄운 공일 때) — 프레임마다 1번만 계산
 *  첫 바운드 = 내려오던 공이 땅에 닿는 순간(바운드로 위로 바뀜). 예전엔 '튐이 끝나 멈춘 순간'을 150프레임 안에서 찾아서
 *  바운드 50%(공 물리 E) 뒤 높은 크로스 · 로빙은 늘 null → 키퍼가 안 나오고 낙하지점 표시도 안 떴음 (docs/크로스_측정_보고서.md 4번) */
const LAND_PRED_MAX = 240; // 미리 굴려 볼 최대 프레임 (임의로 정한 값 — 예전 150)
let landCache = { f: -1, v: null };
function predictLanding() {
  if (landCache.f === simFrame) return landCache.v;
  let v = null;
  if (!ball.owner && !ball.holdByGk && ball.y > BALL_R + 0.3) {
    const b = { ...ball };
    for (let i = 1; i < LAND_PRED_MAX; i++) {
      const pvy = b.vy;
      stepBallPhysics(b);
      if (pvy < 0 && (b.vy >= 0 || b.y <= BALL_R + 0.05)) { v = { x: b.x, z: b.z, t: i }; break; }
    }
  }
  landCache = { f: simFrame, v };
  return v;
}

/** 프리킥에서 패스 키를 인플레이 패스로 처리할지 (false = 예전 프리킥 전용 방식) */
const FK_PASS_INPLAY = true;
const FK_PASS_OF = { ground: 'short', long: 'long', lob: 'lob', through: 'through', lobThrough: 'lobThrough' };
const fkPassInPlay = () => FK_PASS_INPLAY && phase === 'setpiece' && setpiece?.type === 'freekick';
/** 프리킥 패스 방향키 = 지금 화면(키커 뒤 프리킥 카메라) 기준: ↑ 화면 안쪽 · ↓ 바깥쪽 · ← → 화면 왼쪽/오른쪽 (로비와 같은 변환) */
function fkScreenDir() {
  const iu = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0), ir = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  if (!iu && !ir) return null;
  const [fx, fz] = norm2(camLook.x - camera.position.x, camLook.z - camera.position.z);
  return norm2(fx * iu - fz * ir, fz * iu + fx * ir);
}
/** 프리킥 패스 계산 동안만 방향키를 화면 기준으로 */
function withFkDir(fn) {
  const keep = inputDirOverride;
  inputDirOverride = fkScreenDir() || keep;
  try { return fn(); } finally { inputDirOverride = keep; }
}
function releaseAction(action, power) {
  if (phase !== 'play' && phase !== 'setpiece') return;
  if (penRun || fkRun || setpiece?.cut) return;
  const p = getActive();
  const has = ball.owner === p || ball.holdByGk === p ||
    (phase === 'setpiece' && setpiece && setpiece.taker === p);
  if (!has || kickCooldown > 0 || p.sentOff || !dribReach(p)) {
    if (phase === 'play' && p && !p.sentOff && (ball.owner === p || shotBufferable(p)))
      queuedKick = { action, power, p, ttl: 45, dir: getInputDir(), reach: ball.owner === p }; // 공이 발에 오면 바로 찬다 (다이렉트 슛 · 패스) · 드리블하다 공이 멀면 공까지 가서 참
    return;
  }

  if (ctMode) ctEvent('act', { action, side: shotAimSide() });
  // 프리킥 패스 키(S · Z+S · A · W · Q+W) = 인플레이 패스와 똑같이 (받는 선수 · 게이지 · 궤적 · 정확도) — 슛(D)만 프리킥 방식
  if (fkPassInPlay() && FK_PASS_OF[action]) {
    if (withFkDir(() => doPass(p, FK_PASS_OF[action], power))) return; // 받을 동료가 없으면(프리킥 연습 등) 예전 프리킥 방식
  }
  if (phase === 'setpiece' && setpiece && (setpiece.type === 'corner' || setpiece.type === 'freekick')) {
    const k = setpieceKickParams(p, action === 'long' ? 'ground' : action === 'lobThrough' ? 'lob' : action, power);
    if (k.isShot && setpiece.indirect) showMsg('간접 프리킥 — 바로 넣으면 무효', 1200);
    if (setpiece.type === 'freekick') { startFkRun(p, k); return; }
    kickFrom(p, k.spd, k.tx, k.tz, k);
    if (k.isShot) stats.shots[0]++;
    else stats.passes[0]++;
    pendingReceiver = null;
    return;
  }

  if (phase === 'setpiece' && setpiece?.type === 'throw') {
    const t = findThrowTarget(p, action === 'lob' ? 26 : 16);
    throwIn(p, t, action === 'lob', power);
    if (t) { pendingReceiver = t; setActive(t); }
    return;
  }

  const PASS_OF = { ground: 'short', long: 'long', lob: 'lob', through: 'through', lobThrough: 'lobThrough' };
  if (PASS_OF[action]) {
    if (phase === 'setpiece' && setpiece?.type === 'throw') return;
    doPass(p, PASS_OF[action], power);
  } else if (action === 'finesse') {
    finesseShot(p, power);
  } else if (action === 'shoot') {
    if (phase === 'setpiece' && setpiece?.type === 'throw') return;
    if (phase === 'setpiece' && setpiece?.type === 'penalty') { startPenRun(p, power, penAimZ); return; }
    const goalX = p.isBlue ? FIELD_W / 2 : -FIELD_W / 2;
    decideKickFoot(p, goalX, 0);
    const fatigue = staminaFatigue(p);
    let goalZ = 0;
    const penalty = phase === 'setpiece' && setpiece?.type === 'penalty';
    const side = shotAimSide(); // ↑ 위쪽 구석 · ↓ 아래쪽 구석 · 없으면 중앙 (화면 기준)
    if (penalty) {
      // 키커 뒤 카메라 기준: ← 왼쪽 구석, → 오른쪽 구석 (↑↓는 높이)
      const sd = keys.ArrowLeft ? -1 : keys.ArrowRight ? 1 : 0;
      goalZ = sd * GOAL_W * (0.2 + power * 0.2);
    } else goalZ = side * (GOAL_W / 2 - SHOT_AIM.cornerIn); // (골킥에서 쓰는 값)

    const tk = phase === 'play' ? shotTurnK(p, goalX, goalZ) : { err: 1, pow: 1 }; // 몸 방향과 슛 방향 차이 감점 (SHOT_BODY)
    const dE = directErr(p) * footErr(p) * composureErr(p) * volleyErr(p) * (1 + fatigue * 1.5) * tk.err; // 다이렉트 · 약발 · 압박(침착성) · 떠 있는 공(발리) · 피로 · 꺾어 차기는 덜 정확

    const shotPow = statMul(p, 'shotPower');
    // 정확도 = 가까우면 골 결정력 · 멀면 중거리 슛 − 압박(침착성) · 다이렉트/떠 있는 공(발리)만큼
    const finish = shotAcc(p, Math.hypot(goalX - p.x, p.z)) - (composureErr(p) - 1) * STAT_FX.composure.fin - (directErr(p) * volleyErr(p) - 1) * STAT_FX.volleyFin;
    if (setpiece?.type === 'goalkick') {
      // 골킥: 키퍼가 차면 GK 킥 (세기 · 정확도), 필드 선수면 슛 파워
      const kq = p.role === 'GK' ? STAT_FX.gkKick.lo + gkm(p, 'gkKicking') * STAT_FX.gkKick.k : 0.9 + shotPow * 0.15;
      if (p.role === 'GK') goalZ += gauss() * Math.max(0, 1.05 - gkm(p, 'gkKicking') * 1.4) * 3;
      const spdG = powerRange(0.55, 1.15, power) * kq;
      kickFrom(p, spdG, goalX, goalZ, { lift: 0.05, vy: powerRange(0.15, 0.4, power), isShot: false, spin: { side: 0, top: -0.15 } });
      pendingReceiver = null;
      return;
    }
    // D를 얼마나 눌렀는지 = 골라인에서의 공 높이 (거리와 상관없이 같음)
    //  게이지 4칸 기준: ~2.8칸(0.70)까지 골문 안 · 2.8~3칸(0.70~0.75) 크로스바 언저리 · 그 이상은 위로 벗어남
    const G = TUNE.shot;
    let ty = shotHoldY(power);
    ty += gauss() * (0.1 + fatigue * 0.5) * clamp(1.4 - finish, 0.4, 1.2) * dE;
    if (penalty) {
      if (keys.ArrowUp) ty += 0.4;
      else if (keys.ArrowDown) ty *= 0.5;
    }
    let spd = powerRange(SHOT_ARC.minSpd, 1.55, Math.min(power, 0.85)) * SHOT_ARC.spd;
    spd *= (0.82 + shotPow * STAT_FX.shotPow) * (p.kickFoot?.powMul ?? 1) * tk.pow; // 슛 파워 · 꺾어 차기 세기
    goalZ = aimShotZ(side, finish, dE); // 골 결정력: 노린 구석으로 정확히(예리한 슛) / 낮으면 가운데 쪽으로 몰림
    if (power > G.barMax) goalZ += Math.sign(goalZ || (Math.random() - 0.5)) * GOAL_W * (power - G.barMax) * 0.8; // 너무 세면 옆으로도 조금
    const top = -(SHOT_ARC.back + Math.min(power, 0.8) * SHOT_ARC.backK); // 약한 역회전 — 낮고 곧게 (궤적은 아래 계산에 포함)
    const spin = { side: 0, top };
    const sol = solveShot(p, goalX, goalZ, Math.max(0.15, ty), spd, 0.12, spin);
    kickFrom(p, spd, goalX, sol.aimZ, { vy: sol.vy, isShot: true, spin, footScaled: true });
    if (setpiece?.type !== 'goalkick') stats.shots[0]++;
    pendingReceiver = null;
  }
}

// ===================== 슛할 때 몸 방향 (사용자 요청 '몸을 확 돌리지 말고 이동 방향을 유지한 채 차기') =====================
// 예전: 차는 순간(1프레임) 몸을 슛 방향으로 다 돌림 → 달리던 방향도 같이 꺾여 멈칫함
// 지금: 몸(달리는) 방향은 그대로 두고, 겉모습만 슛 방향 쪽으로 최대 maxTurn°까지 천천히 돌렸다가 되돌림 (kickYaw · 그리기 전용)
//       공이 날아가는 방향은 슛 조준 규칙 그대로 · 몸 방향과 슛 방향 차이가 크면 정확도 · 세기 감점 (사용자 결정 '각도별 감점')
//       사람 슛(일반 D · 다이렉트 · 달리며 · 감아차기 · 파워슛) · AI 슛 · 로비 슛 모두 (세트피스 · 페널티는 도움닫기라 예전 그대로)
const SHOT_BODY = {
  on: true,
  maxTurn: 35,   // 몸(겉모습)은 슛 방향 쪽으로 최대 35°만 돌림 (사용자 결정 추천안)
  inF: 6,        // 그 각도까지 6프레임(게임 시간 0.1초)에 걸쳐 돌림 (사용자 결정 추천안)
  holdF: 8,      // 차는 동안 그대로 (임의로 정한 값)
  outF: 14,      // 다시 달리는 방향으로 돌아오는 프레임 (임의로 정한 값)
  freeAng: 45,   // 몸 방향과 슛 방향 차이가 45°까지는 감점 없음
  midAng: 90,    // 45 → 90°: 오차 ×1 → ×errMid · 세기 ×1 → ×powMid (부드럽게 이어짐)
  errMid: 1.5, powMid: 0.9,
  fullAng: 110,  // 90 → 110°: ×errMid → ×errMax · ×powMid → ×powMax, 그 위는 그대로 (110은 임의로 정한 값)
  errMax: 2.0, powMax: 0.8,
};
motionApply('SHOT_BODY', SHOT_BODY); // 모션 편집기 값 (몸 돌림 겉모습 4개만 — maxTurn · inF · holdF · outF)
/** 몸 방향과 슛 방향 차이(°) — 몸 방향 = 지금 바라보는(달리는) 방향 */
function shotTurnAngle(p, tx, tz) {
  const atBall = shotFromBall(p);
  const [dx, dz] = norm2(tx - (atBall ? ball.x : p.x), tz - (atBall ? ball.z : p.z));
  const [fx, fz] = norm2(p.faceX || dx, p.faceZ || dz);
  return Math.acos(clamp(fx * dx + fz * dz, -1, 1)) * 180 / Math.PI;
}
/** 각도 감점: { err: 오차 배율, pow: 세기 배율, ang } */
function shotTurnK(p, tx, tz) {
  const B = SHOT_BODY, ang = shotTurnAngle(p, tx, tz);
  if (!B.on || ang <= B.freeAng) return { err: 1, pow: 1, ang };
  const ease = t => t * t * (3 - 2 * t);
  if (ang <= B.midAng) { const t = ease((ang - B.freeAng) / (B.midAng - B.freeAng)); return { err: lerp(1, B.errMid, t), pow: lerp(1, B.powMid, t), ang }; }
  const t = ease(clamp((ang - B.midAng) / (B.fullAng - B.midAng), 0, 1));
  return { err: lerp(B.errMid, B.errMax, t), pow: lerp(B.powMid, B.powMax, t), ang };
}
/** 차는 순간: 몸(겉모습)만 슛 방향 쪽으로 조금 — 실제 바라보는 방향 · 달리는 속도는 그대로 */
function shotBodyTurn(p, dx, dz) {
  const fx = p.faceX || dx, fz = p.faceZ || dz;
  let a = Math.atan2(dx, dz) - Math.atan2(fx, fz);
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  const m = SHOT_BODY.maxTurn * Math.PI / 180;
  p.kickYawT = { to: clamp(a, -m, m), t: 0 };
}
/** 매 프레임: 몸 돌림(kickYaw) 진행 — 들어갈 때 inF · 유지 holdF · 돌아올 때 outF */
function stepKickYaw(p) {
  const k = p.kickYawT;
  if (!k) { p.kickYaw = 0; return; }
  const B = SHOT_BODY, ease = t => t * t * (3 - 2 * t);
  k.t++;
  if (k.t <= B.inF) p.kickYaw = k.to * ease(k.t / B.inF);
  else if (k.t <= B.inF + B.holdF) p.kickYaw = k.to;
  else if (k.t <= B.inF + B.holdF + B.outF) p.kickYaw = k.to * (1 - ease((k.t - B.inF - B.holdF) / B.outF));
  else { p.kickYaw = 0; p.kickYawT = null; }
}

// ===================== 슛 조준 설정값 (일반 · 다이렉트 · 달리며 · 감아차기 · 파워슛 공통) =====================
// 방향: ↑ = 화면 위쪽 구석 · ↓ = 화면 아래쪽 구석 · 아무것도 안 누르거나 ← →만 = 골대 중앙 (← →는 조준에 안 씀 · 사용자 결정)
// 높이 · 세기: D를 누른 시간 (TUNE.shot · 짧게 = 낮고 약하게)
// 골 결정력(먼 슛은 중거리 슛): 높을수록 노린 구석 가까이 모임 · 낮을수록 가운데(키퍼) 쪽으로 몰리고 더 흩어짐
// (판정 개선 J1 · A12: 예전 '예리한 슛이냐 아니냐' 주사위 → 결정력에 따라 이어지는 값 하나 — 같은 결정력이면 평균 위치 · 흩어짐이 늘 같음)
const SHOT_AIM = {
  cornerIn: 0.45,                                  // 구석 = 기둥에서 안쪽으로 0.45m (가운데에서 3.21m)
  sharp: { lo: 0.05, k: 1.8, min: 0.05, max: 0.95 }, // 예리함 q = lo + (정확도 − 0.4)×k (÷ √오차배율: 다이렉트 · 약발 · 압박 · 피로)
  pull: 0.5,                                       // 가운데 쪽으로 몰리는 정도 = (1 − q) × pull (구석→가운데 거리 비율)
  sharpSd: [0.12, 0.35],                           // 좌우 흩어짐 sd = 0.12 + (1 − 정확도)×0.35 m
  pullSd: 0.6,                                     //  + (1 − q) × pullSd m (예리함이 낮을수록 더 흩어짐 — 예전 분포와 골문 안 · 키퍼 손 밖 비율이 가장 비슷한 값)
  centerSd: [0.2, 0.6],                            // 가운데를 노린 슛 흩어짐 sd = 0.2 + (1 − 정확도)×0.6 m
};
/** 방향키 → 노린 쪽 (경기장 z 부호: −1 · 0 · +1) — 화면 기준이라 후반에도 ↑ = 화면 위쪽 */
function shotAimSide() {
  const s = keys.ArrowUp && !keys.ArrowDown ? -1 : keys.ArrowDown && !keys.ArrowUp ? 1 : 0;
  return s * camSideNow();
}
/** 노린 쪽 · 정확도(골 결정력 등) · 오차 배율 → 골라인에서 실제 좌우 위치 */
function aimShotZ(side, acc, dE = 1) {
  const A = SHOT_AIM, zc = GOAL_W / 2 - A.cornerIn;
  if (!side) return gauss() * (A.centerSd[0] + Math.max(0, 1 - acc) * A.centerSd[1]) * dE;
  const q = clamp(A.sharp.lo + (acc - 0.4) * A.sharp.k, A.sharp.min, A.sharp.max) / Math.sqrt(Math.max(1, dE));
  const mean = side * zc * (1 - (1 - q) * A.pull);
  return mean + gauss() * (A.sharpSd[0] + Math.max(0, 1 - acc) * A.sharpSd[1] + (1 - q) * A.pullSd) * dE;
}

// ===== 감아차기 · 파워 슛 =====
/** 공이 골라인을 지날 때 (z, y) — 실제 물리로 미리 계산 */
function simGoalCross(ox, oz, y0, dx, dz, spd, vy, spin, goalX) {
  const b = makeLaunch(ox, oz, y0, dx, dz, spd, vy, spin);
  for (let i = 0; i < 160; i++) {
    stepBallPhysics(b);
    if ((goalX > 0 && b.x >= goalX) || (goalX < 0 && b.x <= goalX)) return { z: b.z, y: b.y, t: i + 1 };
  }
  return { z: b.z, y: b.y, t: 160 };
}
/** 목표 (tz, ty)에 정확히 들어가도록 조준점과 띄우는 힘을 맞춤 */
function solveShot(p, goalX, tz, ty, spd, vy0, spin, iters = 10, aim0 = tz, gain = 0.95) {
  let aimZ = aim0, vy = vy0, err = 0;
  const atBall = shotFromBall(p);
  for (let it = 0; it < iters; it++) {
    const [dx, dz] = atBall ? norm2(goalX - ball.x, aimZ - ball.z) : norm2(goalX - p.x, aimZ - p.z);
    const sx = atBall ? ball.x : p.x + dx * 0.9, sz = atBall ? ball.z : p.z + dz * 0.9;
    const c = simGoalCross(sx, sz, BALL_R, dx, dz, spd * SHOT_SPEED_SCALE, vy, spinVectorArgs(dx, dz, spin), goalX);
    err = Math.abs(tz - c.z) + Math.abs(ty - c.y); // 마지막으로 굴려 본 공의 빗나간 정도 (감아차기에서 씀)
    aimZ += (tz - c.z) * gain;
    vy += (ty - c.y) / Math.max(8, c.t) * 0.9;
  }
  return { aimZ, vy, err };
}
function spinVectorArgs(dx, dz, spin) { return spin; }
/** D를 누른 시간(게이지 0~1) → 골라인 높이 (TUNE.shot: 짧게 = 낮게 · 길게 = 높게 · 너무 길면 크로스바 위). lowY · highY를 바꿔 다른 슛에도 씀 */
function shotHoldY(power, lowY = TUNE.shot.lowY, highY = TUNE.shot.highY) {
  const G = TUNE.shot;
  if (power <= G.inMax) return lerp(lowY, highY, power / G.inMax);
  if (power <= G.barMax) return lerp(highY, G.barY, (power - G.inMax) / (G.barMax - G.inMax));
  return G.barY + (power - G.barMax) * G.overK;
}
// ===================== 감아차기(Z+D) 궤적 설정값 (사용자 요청 — 크게 떴다 떨어지지 않게) =====================
// 같은 게이지 · 같은 거리의 일반 D슛과 비슷한 모양으로: 골라인 높이 = D슛 + yAdd m (조금 높게) · 속도 = D슛 × spdK (앞으로 나가는 힘 조금 적게)
//  느린 공이 D슛처럼 낮게 뻗으려면 뜨는 힘이 필요해서 D슛과 같은 비율의 역회전(× topK)을 같이 줌 · 옆회전(휘는 폭)은 finCurl 3.2 그대로 + curlComp 보정
const FINESSE = {
  yAdd: 0.2,      // 골라인 높이 · 최고 높이 = 같은 게이지 D슛 + 0.2m
  spdK: 0.92,     // 속도 = 같은 게이지 D슛 × 0.92
  topK: 1.0,      // 역회전 시작값: 느린 공도 D슛과 같은 모양으로 뻗도록 계산한 값 × topK (아래 finesseTop) → solveFinesse가 최고 높이에 맞춰 다시 조정
  topGain: 0.8,   // 최고 높이를 맞출 때 역회전 조정 세기
  topMax: 3,      // 역회전 최대 (공이 위로 솟구치지 않게)
  maxIn: 2.1,     // 골문 안을 노린 게이지(TUNE.shot.inMax 이하)에선 골라인 높이 최대 2.1m (크로스바 2.44m에 맞지 않게)
  curlComp: 1.1,  // 옆회전 보정 배율 (느려진 공에서 휘는 폭을 예전 그대로)
};
/** 감아차기 역회전 시작값: D슛의 뜨는 힘 비율(ℓ = 마그누스 × 역회전 × 속도 ÷ 중력)을 보고,
 *  속도가 r배인 공이 같은 곡률로 떨어지게 하는 값 — (중력 − 뜨는 힘)/속도² 이 같아지도록: ℓ' = 1 − r²(1 − ℓ) */
function finesseTop(power, dSpd, footK = 1) {
  const dTop = SHOT_ARC.back + Math.min(power, 0.8) * SHOT_ARC.backK, v = dSpd * SHOT_SPEED_SCALE, r = FINESSE.spdK * footK;
  const l = MAGNUS_K * dTop * v / GRAVITY, l2 = 1 - r * r * (1 - l);
  return -(l2 * GRAVITY / (MAGNUS_K * v * r)) * FINESSE.topK;
}
/** 슛 한 번 미리 굴려 본 최고 높이 (solveShot과 같은 출발 위치) */
function shotApex(p, goalX, aimZ, spd, vy, spin) {
  const atBall = shotFromBall(p);
  const [dx, dz] = atBall ? norm2(goalX - ball.x, aimZ - ball.z) : norm2(goalX - p.x, aimZ - p.z);
  const b = makeLaunch(atBall ? ball.x : p.x + dx * 0.9, atBall ? ball.z : p.z + dz * 0.9, BALL_R, dx, dz, spd * SHOT_SPEED_SCALE, vy, spin);
  let apex = b.y;
  for (let i = 0; i < 160; i++) { stepBallPhysics(b); apex = Math.max(apex, b.y); if ((goalX > 0 && b.x >= goalX) || (goalX < 0 && b.x <= goalX)) break; }
  return apex;
}
/** 감아차기 발사값: 같은 게이지 D슛보다 골라인 높이 · 최고 높이 모두 yAdd만 높게 (D슛과 같은 모양) · 속도 D슛 × spdK
 *  → 역회전(뜨는 힘)과 수직 속도를 같이 맞춤. dSpd = 같은 게이지 D슛 속도(주발) · footK = 이번 킥 발 세기 배율 */
function solveFinesse(p, goalX, tz, power, dSpd, side, footK = 1) {
  const dSpin = { side: 0, top: -(SHOT_ARC.back + Math.min(power, 0.8) * SHOT_ARC.backK) };
  const dTy = Math.max(0.15, shotHoldY(power));
  const dSol = solveShot(p, goalX, tz, dTy, dSpd, 0.12, dSpin);
  const want = shotApex(p, goalX, dSol.aimZ, dSpd, dSol.vy, dSpin) + FINESSE.yAdd;
  let ty = dTy + FINESSE.yAdd;
  if (power <= TUNE.shot.inMax) ty = Math.min(ty, FINESSE.maxIn);
  const spd = dSpd * FINESSE.spdK * footK;
  let top = finesseTop(power, dSpd, footK), sol = null, best = null;
  for (let it = 0; it < 6; it++) {
    sol = solveShot(p, goalX, tz, ty, spd, sol ? sol.vy : 0.12, { side, top }, 24, sol ? sol.aimZ : tz, 0.7); // 휘는 공이라 더 여러 번 · 부드럽게 맞춤
    const ap = shotApex(p, goalX, sol.aimZ, spd, sol.vy, { side, top });
    const score = sol.err * 4 + Math.abs(ap - want); // 노린 곳에 들어가는 것이 먼저, 그다음 최고 높이
    if (!best || score < best.score) best = { score, aimZ: sol.aimZ, vy: sol.vy, top };
    if (sol.err < 0.05 && Math.abs(ap - want) < 0.03) break;
    top = clamp(top - (ap - want) * FINESSE.topGain, -FINESSE.topMax, 0); // 너무 높으면 역회전을 더 (낮고 곧게)
  }
  sol = best; top = best.top;
  return { aimZ: sol.aimZ, vy: sol.vy, spd, spin: { side, top } };
}
/** Z+D 감아차기: 먼 쪽 구석 바깥을 보고 차서 안쪽으로 휘어 들어감. 커브가 좋을수록 더 크게 휘고 정확함 */
function finesseShot(p, power) {
  const goalX = p.isBlue ? FIELD_W / 2 : -FIELD_W / 2;
  const curve = curveStat(p), finish = shotAcc(p, Math.hypot(goalX - p.x, p.z)), fatigue = staminaFatigue(p);
  // 방향은 모든 슛과 같은 규칙 (↑ 위쪽 구석 · ↓ 아래쪽 구석 · 없으면 중앙) · 바깥을 보고 차서 안쪽으로 휘어 들어감
  const side = shotAimSide();
  const tk = shotTurnK(p, goalX, side * (GOAL_W / 2 - SHOT_AIM.cornerIn)); // 몸 방향과 슛 방향 차이 감점 (SHOT_BODY)
  const dE = directErr(p) * footErr(p) * composureErr(p) * volleyErr(p) * (1 + fatigue * 1.5) * tk.err;
  const acc = finish * 0.6 + curve * 0.4 - (composureErr(p) - 1) * STAT_FX.composure.fin; // 감아차기 정확도 = 결정력 60% + 커브 40%
  const tz = aimShotZ(side, acc, dE);
  const dSpd = powerRange(SHOT_ARC.minSpd, 1.55, Math.min(power, 0.85)) * SHOT_ARC.spd * (0.82 + statMul(p, 'shotPower') * STAT_FX.shotPow); // 같은 게이지 일반 D슛 속도
  // 안쪽(골대 가운데)으로 휘게: 커브 능력만큼 회전
  const [ddx, ddz] = norm2(goalX - p.x, tz - p.z);
  const sideMag = 0.2 + curve * 0.55;
  // 휘는 방향: 구석을 노리면 골대 가운데 쪽으로(바깥 → 안쪽) · 가운데를 노리면 주발 인사이드 방향(오른발 = 키커 왼쪽으로 휨)
  const [wx, wz] = side ? [0, -side] : [ddz * curlSignFor(p), -ddx * curlSignFor(p)]; // 키커 왼쪽 = (dz, −dx)
  const spinSide = curlToward(ddx, ddz, wx, wz) * sideMag * SHOT_ARC.finCurl * FINESSE.curlComp;
  decideKickFoot(p, goalX, tz, spinSide < 0); // 안쪽으로 휘게 하려면 그 방향으로 감기는 발로 참 (약발이면 부정확)
  const sol = solveFinesse(p, goalX, tz, power, dSpd, spinSide, (p.kickFoot?.powMul ?? 1) * tk.pow), spd = sol.spd, spin = sol.spin; // 약발 세기까지 넣어 궤적 계산 (예측과 실제가 같게)
  // 좌우는 aimShotZ에서 정함 · 높이만 조금 흔들림 + 너무 세게 누르면 뜸
  const aimZ = sol.aimZ;
  const vy = sol.vy + gauss() * (0.003 + Math.max(0, 1 - acc) * 0.01) * dE + (power > 0.88 ? (power - 0.88) * 0.9 : 0);
  kickFrom(p, spd, goalX, aimZ, { vy, isShot: true, spin, curl: Math.min(1, sideMag * curve * 1.4), footScaled: true });
  stats.shots[0]++;
  pendingReceiver = null;
}

// 파워 슛: F+D로 시작 → 게이지(빨-노-초-노-빨)가 지나가는 동안 D를 다시 눌러 타이밍
let pshot = null;
const _pv = new THREE.Vector3();
let camZoom = 0; // 0~1 (파워 슛 준비 중 살짝 줌인)
function pshotZone(t) {
  const g = TUNE.gauge; // 빨강 → 노랑(길게) → 초록 → 노랑(짧게) → 빨강
  return t >= g.g1 && t < g.g2 ? 'green' : t >= g.y1 && t < g.y2 ? 'yellow' : 'red';
}
/** 파워슛 게이지가 초록에서 벗어난 정도 (초록 0 · 노랑/빨강 경계 1 · 그 밖은 더 큼, 최대 PSHOT_MISS.eMax) */
function pshotMissAmt(t) {
  const g = TUNE.gauge;
  if (t >= g.g1 && t < g.g2) return 0;
  const e = t < g.g1 ? (g.g1 - t) / (g.g1 - g.y1) : (t - g.g2) / (g.y2 - g.g2);
  return Math.min(e, PSHOT_MISS.eMax);
}
/** 노랑 · 빨강: 초록일 때 자리(tz, ty)에서 벗어난 정도만큼 바깥쪽 · 위로 빗나감 (+ 조금 흩어짐) */
function pshotMissApply(t, tz, ty) {
  const e = pshotMissAmt(t), M = PSHOT_MISS;
  if (!e) return [tz, ty];
  return [tz + (Math.sign(tz) || 1) * e * M.zOut + gauss() * e * M.zSd, ty + e * M.yUp + gauss() * e * M.ySd];
}
/** 달리면서 공이 아직 발에 오기 전(받는 중 · 우리 편이 마지막으로 건드린 굴러오는 공)에도 슛을 미리 입력할 수 있는지 */
function shotBufferable(p, keep = false) {
  if (!p || phase !== 'play' || ball.holdByGk) return false;
  if (ball.owner === p) return true;
  if (ball.owner) return false;
  if ((pendingReceiver === p || ball.pass?.to === p) && dist2(p, ball) < 35) return true; // 우리 패스를 받는 중 (원터치 슛)
  if (dist2(p, ball) >= (keep ? 12 : 9)) return false;
  // 우리 편이 마지막으로 건드린 굴러다니는 공: 상대 골문 쪽(40m 안)에서만 — 수비 지역에선 D = 슬라이딩 태클 그대로
  const atk = p.isBlue ? 1 : -1;
  return !!lastToucher && lastToucher.isBlue === p.isBlue && (atk * FIELD_W / 2 - p.x) * atk < 40;
}
// ===================== 치고 달리기 (Shift) 설정값 — 사용자 승인 =====================
const KNOCK = {
  dist: [3, 4.5],    // 공이 계속 달리는 선수보다 가장 멀리 앞서는 거리(m): 그냥 달리기 · E 질주 중 (사용자 결정 — 예전 4 · 6의 75%)
  wobble: 0.15,      // 드리블 능력치가 낮을수록 거리가 ± 이 비율까지 흔들림
  cd: 60,            // 다시 쓰려면 (프레임, 60 = 1초)
  minSpd: 0.04,      // 이보다 느리면(서 있으면) 안 됨 — 달리는 도중 길게 치는 동작 (사용자 결정)
};
/** 치고 달리기 세기: 전력으로 쫓아가는 선수(속도 vr)보다 공이 가장 멀리 앞설 때 d(m)가 되도록 (실제 공 물리로 이분 탐색) */
function knockV0(d, vr, vNow = vr, acc = 1, g0 = 0) {
  const lead = v0 => { const b = { x: 0, z: g0, y: BALL_R, vx: 0, vz: v0, vy: 0, wx: 0, wy: 0, wz: 0, knuckle: false }; let best = 0, run = 0, v = vNow;
    for (let i = 0; i < 400; i++) { stepBallPhysics(b); v = lerp(v, vr, acc); run += v; best = Math.max(best, b.z - run); if (b.vz * BALL_SPEED < v && v >= vr * 0.98) break; } return best; };
  let lo = 0.05, hi = 4;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (lead(m) < d) lo = m; else hi = m; }
  return hi;
}
/** Shift: 달리는 도중 방향키 쪽으로 공을 길게 툭 침 (스프린트 키가 아님 · 찬 뒤에도 그대로 조작) · 공은 루즈볼이라 수비가 먼저 닿으면 가로챔 */
function knockOn(p) {
  if (!p || p.sentOff || ball.owner !== p || ball.holdByGk || kickCooldown > 0 || (p.knockCd || 0) > simFrame || !dribReach(p)) return false;
  const [dx, dz] = getInputDir();
  if ((!dx && !dz) || Math.hypot(p.vx, p.vz) < KNOCK.minSpd) return false; // 달리는 도중에만 (서 있거나 방향키를 안 누르면 안 됨)
  const K = KNOCK, drib = clamp(statMul(p, 'dribbling'), 0, 1.2);
  const d = lerp(K.dist[0], K.dist[1], keys.KeyE ? 1 : 0) * (1 + (Math.random() * 2 - 1) * K.wobble * clamp(1.1 - drib, 0, 1));
  // 찬 뒤에도 선수는 그대로 사람이 조작 (자동 질주 없음) → 지금처럼 계속 달린다고 보고 세기를 계산: E를 누르고 있으면 질주 속도, 아니면 보통 달리기
  const vNow = Math.hypot(p.vx, p.vz), vr = (keys.KeyE && p.stamina > 1 ? SPRINT * sprintMult(p) : WALK) * statMul(p, 'speed') * bodySpeedMul(p) * dribSpeedMul(p, keys.KeyE && p.stamina > 1); // 쫓는 속도 = 드리블 속도 (humanTopSpeed)
  const v0 = knockV0(d, vr, vNow, STAT_FX.accel.lo + sm(p, 'accel') * STAT_FX.accel.k, Math.max(0, (ball.x - p.x) * dx + (ball.z - p.z) * dz)); // 지금 속도에서 가속하며 쫓아감 · 공이 이미 앞에 있는 거리 포함 // 찬 선수는 공이 자기보다 느려진 뒤에야 잡음 (tryPossess)
  p.faceX = dx; p.faceZ = dz;
  kickFrom(p, v0, ball.x + dx * 10, ball.z + dz * 10, {});
  p.kickAnim = 12; p.kickLeft = p.preferredFoot === 'left'; p.glbCue = null; // 치고 달리기는 동작 파일 없이 예전 짧은 차기 자세
  p.knockCd = simFrame + K.cd;
  ball.knockBy = p; // 루즈볼: 누구든 먼저 닿으면 가짐 (찬 선수는 따라잡았을 때만 — tryPossess)
  if (ctMode) ctEvent('knock', p);
  return true;
}
let queuedKick = null;
let zUsed = false; // Z+S 긴 패스에 쓴 Z (떼기 전까지는 Z+D 감아차기로 안 바뀜)
function updateQueuedKick() {
  const q = queuedKick;
  if (!q) return;
  if (--q.ttl <= 0 || phase !== 'play' || getActive() !== q.p || ball.holdByGk || (ball.owner && ball.owner !== q.p)) { queuedKick = null; return; }
  if (ball.owner !== q.p || kickCooldown > 0 || !dribReach(q.p)) return;
  queuedKick = null;
  directKick = !q.reach; // 선입력으로 받자마자 찬 공 = 다이렉트 (드리블 중 공까지 가서 찬 건 다이렉트 아님)
  inputDirOverride = q.dir || null; // 패스 방향은 뗄 때 누르고 있던 방향키
  try {
    if (q.action === 'power') firePowerShot(q.ps);
    else releaseAction(q.action, q.power);
  } finally { directKick = false; inputDirOverride = null; }
}
let directKick = false, inputDirOverride = null;
/** 다이렉트 슛 오차 배율: 잡고 찰 때보다 40% 부정확, 발리슛 능력치가 좋을수록 덜함 */
function directErr(p) { return directKick ? 1.15 + clamp(1.15 - statMul(p, 'volleys'), 0, 0.8) * 0.9 : 1; } // 다이렉트: 발리가 낮을수록 부정확 (발리 0.6 → ×1.65 · 1.0 → ×1.3)
function updatePowerShot() {
  if (!pshot) return;
  const p = pshot.p;
  if (phase !== 'play' || getActive() !== p || (ball.owner !== p && !shotBufferable(p, true))) { pshot = null; return; }
  pshot.t += realK() / TUNE.gauge.pshot;
  if (!pshot.released) { if (keys.KeyD) pshot.hold = Math.min(1.2, pshot.hold + realK() / TUNE.gauge.pshotHold); else pshot.released = true; } // 처음 D를 누르고 있는 시간 = 높이 (파워슛 높이 게이지 — 일반 D보다 덜 빨라짐, PSHOT_HOLD_K)
  if (pshot.t >= 1) { pshot.t = 1; firePowerShot(); }
}
function firePowerShot(queued) {
  const ps = queued || pshot;
  if (!queued) pshot = null;
  if (!ps) return;
  const p = ps.p;
  if (phase !== 'play') return;
  if (ball.owner !== p || kickCooldown > 0 || !dribReach(p)) {
    if (!queued && (shotBufferable(p, true) || ball.owner === p)) { queuedKick = { action: 'power', ps, p, ttl: 45, reach: ball.owner === p }; pshotShowResult(ps); }
    return;
  }
  if (ctMode) ctEvent('act', { action: 'power', side: shotAimSide() });
  pshotShowResult(ps);
  const goalX = p.isBlue ? FIELD_W / 2 : -FIELD_W / 2;
  const shotPow = statMul(p, 'shotPower'), finish = shotAcc(p, Math.hypot(goalX - p.x, p.z));
  // 방향은 모든 슛과 같은 규칙 (↑ 위쪽 구석 · ↓ 아래쪽 구석 · 없으면 중앙)
  const aim = shotAimSide();
  let tz = aim * (GOAL_W / 2 - SHOT_AIM.cornerIn);
  const tk = shotTurnK(p, goalX, tz); // 몸 방향과 슛 방향 차이 감점 (SHOT_BODY)
  const dE = directErr(p) * footErr(p) * composureErr(p) * volleyErr(p) * (1 + staminaFatigue(p) * 1.5) * tk.err;
  let ty = shotHoldY(ps.hold || 0, PSHOT_HEIGHT.lowY, PSHOT_HEIGHT.highY); // 처음 D를 누른 시간 = 골라인 높이 (너무 길면 크로스바 위)
  decideKickFoot(p, goalX, tz);
  // 초록 = 골 결정력대로(aimShotZ) · 노랑 · 빨강 = 거기서 게이지가 벗어난 만큼 흩어지고 뜸 (pshotMissApply — 주사위 없음)
  tz = aimShotZ(aim, finish - (composureErr(p) - 1) * STAT_FX.composure.fin, dE);
  ty += gauss() * 0.15 * dE;
  [tz, ty] = pshotMissApply(ps.t, tz, ty);
  const spd = 1.62 * 1.128 * (0.8 + shotPow * 0.31) * SHOT_ARC.pwrSpd * (p.kickFoot?.powMul ?? 1) * tk.pow; // 파워 슛 공 속도 (슛 파워 영향 큼) · 약발 세기까지 넣어 높이 계산
  const spin = { side: 0, top: SHOT_ARC.pwrTop };
  const sol = solveShot(p, goalX, tz, ty, spd, 0.14, spin);
  kickFrom(p, spd, goalX, sol.aimZ, { vy: sol.vy, isShot: true, spin, powerShot: true, footScaled: true });
  stats.shots[0]++;
  pendingReceiver = null;
}
/** 감아차기(Z+D)를 모으는 중이면 선수 머리 위에 '감아차기' 표시 */
function updateCurlTag() {
  const el = $('curl-tag');
  if (!el) return;
  const p = getActive();
  const on = !!p && charge.action === 'finesse' && (phase === 'play' || phase === 'setpiece');
  el.classList.toggle('show', on);
  if (!on) return;
  _pv.set(ix(p, 'x', 'px'), 3.35, ix(p, 'z', 'pz')).project(camera);
  el.style.left = `${((_pv.x + 1) / 2 * viewW()).toFixed(0)}px`;
  el.style.top = `${((1 - _pv.y) / 2 * viewH()).toFixed(0)}px`;
}
/** 파워슛 게이지 결과: D로 멈춘 위치 · 구간 색을 잠깐 보여 줌 (막대 전체가 그 색) */
let pshotResult = null;
function pshotShowResult(ps) { pshotResult = { p: ps.p, t: ps.t, zone: pshotZone(ps.t), until: performance.now() + PSHOT_RESULT_MS }; }
// 게이지 색 (사진 1 디자인): 빨강 → 주황 → 노랑 → 초록 → 노랑 → 빨강 (구간 경계는 TUNE.gauge 그대로)
const PSHOT_COLORS = { red: '#e8352b', orange: '#f08a24', yellow: '#f5d63a', green: '#7bdc3c' };
function updatePowerShotUi() {
  const bar = $('pshot');
  if (!bar) return;
  if (pshotResult && (pshot || performance.now() > pshotResult.until)) pshotResult = null;
  const st = pshot || pshotResult;
  bar.classList.toggle('show', !!st);
  if (!st) return;
  $('pshot-mark').style.left = `${(st.t * 100).toFixed(1)}%`;
  const pb = bar.querySelector('.ps-bar');
  let bg;
  if (pshot) {
    const G = TUNE.gauge, q = v => (v * 100).toFixed(1), C = PSHOT_COLORS;
    bg = `linear-gradient(90deg, ${C.red} 0%, ${C.red} ${q(G.y1)}%, ${C.orange} ${q(G.y1 + 0.02)}%, ${C.yellow} ${q(G.g1 - 0.04)}%, ${C.green} ${q(G.g1)}%, ${C.green} ${q(G.g2)}%, ${C.yellow} ${q(G.g2 + 0.03)}%, ${C.orange} ${q(G.y2 - 0.02)}%, ${C.red} ${q(G.y2)}%, ${C.red} 100%)`;
  } else bg = PSHOT_COLORS[st.zone]; // 맞춘 색으로 막대 전체를 채움 (사진 2)
  if (pb && pb.dataset.bg !== bg) { pb.style.background = bg; pb.dataset.bg = bg; }
  bar.dataset.zone = pshot ? 'run' : st.zone;
  // 선수 머리 위에 표시
  const p = st.p;
  _pv.set(ix(p, 'x', 'px'), 3.1, ix(p, 'z', 'pz')).project(camera);
  bar.style.left = `${((_pv.x + 1) / 2 * viewW()).toFixed(0)}px`;
  bar.style.top = `${((1 - _pv.y) / 2 * viewH()).toFixed(0)}px`;
}
