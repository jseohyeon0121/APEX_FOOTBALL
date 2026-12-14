// APEX FOOTBALL — 12_possession.js
// 헤딩 · 소유/드리블 · 드리블 설정값 · 드리블 속도 3단계
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 헤딩 =====
// AI 헤딩 시도 (판정 개선 J1 · A9): 공이 닿는 자리에 온 뒤 base + (1.05 − 반응 속도)×k 프레임 뒤에 시도 — 평균 선수 약 8프레임(예전 매 프레임 12% 주사위의 평균 8.3과 비슷)
const HEAD_AI = { base: 5, k: 12 };
// 공중볼 경합 (판정 개선 J1 · A8): 점수 = 공중볼 능력(aerialScore) − 공까지 거리 × distK · 받을 선수 + rcvAdv · 수비 점수가 edge 넘게 높으면 수비 승
const AERIAL = { distK: 0.22, rcvAdv: 0.08, edge: 0.036 };
function tryHeading(p, force = false) {
  if (headingCd > 0 || phase !== 'play' || p.sentOff) return false;
  if (ball.owner || ball.holdByGk) return false;
  if (ball.y < 1.1 || ball.y > headReach(p)) return false; // 점프 + 키로 닿는 높이까지
  if (dist2(p, ball) > PLAYER_R + 1.35) return false;

  const isActive = p.isBlue && p === getActive();
  const isPending = pendingReceiver === p;
  // 판정 개선 J1 · A9: 예전 매 프레임 12% 주사위 → 공이 머리에 닿는 자리에 온 뒤 반응 속도만큼 기다렸다가 시도
  if (!force && !isActive && !isPending) {
    if (p.headSeen?.kph !== ball.kph) p.headSeen = { kph: ball.kph, n: 0 };
    if (++p.headSeen.n <= HEAD_AI.base + Math.max(0, 1.05 - statMul(p, 'reactions')) * HEAD_AI.k) return false;
  }

  ball.fromThrow = false;
  touchBall(p);
  headingCd = 18;
  p.jumpY = 0.5;

  let tx, tz;
  const attackSign = p.isBlue ? 1 : -1;
  const [idx, idz] = getInputDir();
  const nearGoal = Math.abs(attackSign * (FIELD_W / 2) - p.x) < 22;
  if (isActive && keys.KeyD) {
    tx = attackSign * (FIELD_W / 2);
    tz = clamp(idz * GOAL_W * 0.4, -GOAL_W / 2, GOAL_W / 2);
  } else if (isActive && (idx || idz)) {
    tx = p.x + idx * 25;
    tz = p.z + idz * 25;
  } else {
    const mate = nearestTeammate(p, p.isBlue ? teamA : teamB);
    if (!nearGoal && mate && dist2(p, mate) < 28) {
      tx = mate.x; tz = mate.z;
    } else if (nearGoal) {
      tx = attackSign * (FIELD_W / 2);
      tz = (Math.random() - 0.5) * GOAL_W * 0.6;
    } else {
      // 자기 진영이면 걷어내기
      tx = p.x + attackSign * 25;
      tz = p.z + (Math.random() - 0.5) * 15;
    }
  }

  const towardGoal = Math.abs(tx) > FIELD_W / 2 - 5 && Math.sign(tx) === attackSign;
  // 헤더: 헤딩 정확도 (압박 중이면 침착성) — 골문 쪽 헤딩은 좌우 오차, 패스 · 걷어내기도 방향이 조금 흔들림
  const HF = STAT_FX.head, hErr = (HF.err + Math.max(0, 1 - statMul(p, 'heading')) * HF.errK) * composureErr(p);
  if (towardGoal) tz += gauss() * hErr;
  else { tx += gauss() * hErr * 1.5; tz += gauss() * hErr * 1.5; }
  ball.owner = null;
  ball.holdByGk = null;
  const [dx, dz] = norm2(tx - ball.x, tz - ball.z);
  const headPow = 0.8 + statMul(p, 'heading') * HF.pow; // 헤더: 세기
  ball.vx = dx * (towardGoal ? 0.8 : 0.6) * headPow;
  ball.vz = dz * (towardGoal ? 0.8 : 0.6) * headPow;
  ball.vy = towardGoal ? -0.02 : 0.12; // 골을 노린 헤딩은 아래로 내려찍기
  ball.wx = ball.wy = ball.wz = 0;
  ball.y = Math.max(ball.y, 1.4);
  ball.lastHeader = true;
  lastKickRec = recTotal;
  ball.lastShot = towardGoal;
  ball.shotX0 = ball.x; ball.shotZ0 = ball.z;
  ball.blockedShot = false;
  if (ball.lastShot) {
    ball.shotTeamBlue = p.isBlue;
    stats.shots[p.isBlue ? 0 : 1]++;
  }
  pendingReceiver = null;
  p.kickAnim = 0;
  glbCue(p, 'header', [[0, GLB_ACT.T.header - GLB_ACT.kickLead]], { exit: GLB_ACT.T.header + GLB_ACT.exitAfter, keepY: true }); // 새 모델 헤딩 동작 (겉모습만)
  if (p.isBlue) setActive(p);
  return true;
}

// ===== 소유 / 드리블 =====
function gkCatch(p) {
  glbCatchCue(p, ball.y); // 새 모델: 낮은 공 줍기 · 높은 공 뛰어 잡기 동작 (겉모습만)
  if (ball.lastShot && ball.shotTeamBlue !== p.isBlue) { registerSave(p); triggerSaveReplay(); }
  ball.holdByGk = p;
  ball.owner = p;
  ball.vx = ball.vz = ball.vy = 0;
  ball.wx = ball.wy = ball.wz = 0;
  ball.y = 1.0;
  ball.lastShot = false;
  ball.fromThrow = false;
  touchBall(p);
  p.holdTicks = 0;
  if (pendingReceiver) pendingReceiver = null;
  if (p.isBlue) setActive(p);
}

function tryPossess(p) {
  if (p.sentOff || phase !== 'play') return;
  // 찬 직후: 처음 3프레임은 아무도, 그 뒤엔 찬 선수만 못 건드림 (상대는 패스 길목에서 바로 끊을 수 있음)
  if (kickCooldown > 11 || (kickCooldown > 0 && (p === lastToucher || ball.lastShot))) return; // 슛은 블록 판정으로만
  // 스로인 공이 우리 선수에게 가는 동안 상대는 가로챌 수 없음
  if (ball.throwTo && !ball.owner && ball.throwTtl > 0 && p.isBlue !== ball.throwTo.isBlue) return;
  if (inPens && p.role !== 'GK') return;
  if (p.dispossessCd > 0) return;
  if (ball.holdByGk) return;
  if (ball.lockT > 0) return; // 소유권이 막 바뀐 직후 (중복 판정 방지)
  if (p.stun > 0 || p.tackle) return;
  // 치고 달리기: 찬 선수는 공이 자기 달리는 속도보다 느려져 따라잡았을 때만 다시 잡음 (상대는 언제든 가로챔)
  if (ball.knockBy === p && !ball.owner && Math.hypot(ball.vx, ball.vz) * BALL_SPEED > Math.max(Math.hypot(p.vx, p.vz), 0.05) * 1.02) return;

  const gkInBox = p.role === 'GK' && inPenaltyBox(ball.x, ball.z, p.isBlue);
  const fastShot = ball.lastShot && !inPens && Math.hypot(ball.vx, ball.vz) > 0.35; // 빠른 슛은 키퍼 손 판정(gkShotLogic)으로만
  if (gkInBox && !ball.owner && ball.y < 2.6 && dist2(p, ball) <= PLAYER_R + 0.95 && !(inPens && ball.lastShot) && !fastShot) { // 승부차기 슛은 선방 판정으로만
    const wrongWay = p.dive > 0 && !p.saveRoll;
    // 백패스 규칙: 같은 팀이 발로 일부러 준 공은 손으로 잡을 수 없음
    const backpass = lastToucher && lastToucher !== p && lastToucher.isBlue === p.isBlue && !ball.lastHeader && !ball.fromThrow;
    if (!wrongWay && !backpass) {
      gkCatch(p);
      return;
    }
  }

  if (fastShot && gkInBox) return; // 키퍼는 빠른 슛을 발로 '소유'하지 않음 (손 판정으로만)
  // 스로인 받는 선수: 머리로 튕기지 않고 가슴·발로 바로 잡음
  if (ball.throwTo === p && !ball.owner && ball.y < 2.0 && ball.vy <= 0 && dist2(p, ball) <= PLAYER_R + 1.0) {
    ball.owner = p;
    ball.fromThrow = false;
    ball.throwTo = null; ball.throwTtl = 0;
    ball.vy = 0; ball.wx = ball.wy = ball.wz = 0;
    touchBall(p);
    if (pendingReceiver === p) pendingReceiver = null;
    if (p.isBlue && switchLock <= 0) setActive(p);
    return;
  }
  if (ball.throwTo && !ball.owner && ball.throwTo.isBlue === p.isBlue && ball.y >= 1.0) return;
  // 로빙·패스를 받기로 한 선수: 떨어지는 공은 머리로 튕기지 않고 가슴·발로 받아 냄
  // 우리 편 띄운 패스(로빙 · 긴 패스 · 로빙 스루): 받기로 한 선수뿐 아니라 우리 선수는 머리로 튕기지 않고 가슴 · 발로 잡음
  // (D를 누르고 있으면 헤딩) · 빠르게 떨어지는 공도 이번 프레임에 지나갈 선분 전체로 검사 · 볼 컨트롤이 좋을수록 넓게
  const loft = ball.pass && ball.pass.team === p.isBlue && LOFT_KINDS.has(ball.pass.kind);
  const wantHead = p.isBlue && p === getActive() && keys.KeyD;
  const rcvMe = pendingReceiver === p || (p.lobLand && p.lobLand.ttl > 0) || ball.pass?.to === p;
  if (!ball.owner && !wantHead && (rcvMe || loft) && ball.y < 2.5 && ball.vy <= 0.16) {
    const ctl = clamp(statMul(p, 'ballControl'), 0.4, 1.3); // 볼 컨트롤: 받는 범위 · 트래핑 시간 · 튀어 나감
    const reach = PLAYER_R + (rcvMe ? 1.05 : 0.8) + (ctl - 0.75) * 0.5;
    const nx = ball.x + ball.vx * BALL_SPEED, nz = ball.z + ball.vz * BALL_SPEED;
    if (Math.min(dist2(p, ball), segPointDist(p.x, p.z, ball.x, ball.z, nx, nz)) <= reach) {
      // 볼 컨트롤 = 받아 낼 수 있는 공 속도 — 이보다 빠른 공은 첫 터치가 튀어 나감 (넘은 만큼 멀리 · 공은 그대로 루즈볼)
      const bsp = Math.hypot(ball.vx, ball.vz), CT = STAT_FX.control, over = bsp - ctl * CT.absorb;
      if (p.heavyKph !== ball.kph && over > 0) {
        p.heavyKph = ball.kph;
        const [hx, hz] = norm2(ball.vx || p.faceX, ball.vz || p.faceZ), out = CT.out0 + over * CT.outK;
        ball.vx = hx * out; ball.vz = hz * out; ball.vy = Math.max(0, ball.vy) * 0.3;
        touchBall(p); p.lobLand = null; if (pendingReceiver === p) pendingReceiver = null;
        return;
      }
      ball.owner = p;
      ball.lockT = 4;
      ball.fromThrow = false;
      ball.vy = 0; ball.wx = ball.wy = ball.wz = 0;
      ball.lastShot = false; ball.lastHeader = false;
      p.lobLand = null;
      if (!p.isBlue) p.aiTimer = 10 + Math.random() * 14;
      // 몸 쪽으로 받아 냄: 공이 날아온 방향으로 계속 달리던 속도는 조금 줄임 · 공은 몇 프레임에 걸쳐 발 앞으로
      p.vx *= 0.8; p.vz *= 0.8;
      if (ball.y > 0.5 || dist2(p, ball) > PLAYER_R + 0.5) ball.trap = { p, t: 0, T: Math.round(6 + Math.min(ball.y, 2.2) * 3 + Math.max(0, 1.2 - ctl) * STAT_FX.control.trap), x: ball.x, z: ball.z, y: ball.y };
      touchBall(p);
      if (pendingReceiver === p) pendingReceiver = null;
      if (p.isBlue && switchLock <= 0) setActive(p);
      return;
    }
  }
  if (!ball.owner && !wantHead && (rcvMe || loft) && ball.y >= 1.1) return; // 아직 안 닿음 — 머리로 건드리지 말고 떨어지길 기다림

  if (!gkInBox && ball.y >= 1.1 && ball.y <= 2.75) {
    // 우리 편에게 가는 띄운 패스를 상대가 머리로 끊는 건 한 번의 경합으로만 (40%)
    // 공중볼 경합: 받을 선수와 수비수가 함께 닿으면 한 번만 판정 (헤딩 능력 · 공까지 거리)
    const rcv = ball.pass?.to || pendingReceiver;
    if (rcv && !ball.owner && rcv.isBlue !== p.isBlue) {
      if (dist2(p, ball) > PLAYER_R + 1.35 || headingCd > 0 || ball.y > headReach(p)) return; // 닿을 때만 경합
      if (ball.airContest === undefined) {
        // 판정 개선 J1 · A8: 예전 10~80% 주사위 → 공에 머리가 더 잘 닿는 쪽(헤더 · 점프 · 몸싸움 · 키 − 공까지 거리)이 이김
        const A = AERIAL, ps = aerialScore(p) - dist2(p, ball) * A.distK;
        const rs = aerialScore(rcv) - dist2(rcv, ball) * A.distK + A.rcvAdv; // 받기로 한 선수가 조금 유리
        ball.airContest = ps > rs + A.edge;
        emitEvent('aerial', { by: p, won: ball.airContest, msg: `공중볼 경합 — ${pname2(p)} vs ${pname2(rcv)}: ${ball.airContest ? '수비 승' : '공격 승'}` });
      }
      if (!ball.airContest) return;
      tryHeading(p, true);
      return;
    }
    tryHeading(p);
    return;
  }
  if (ball.y > 1.35) return;
  const contest = ball.owner && ball.owner !== p && ball.owner.isBlue !== p.isBlue;
  // 빠른 공은 이번 프레임에 지나갈 '선분' 전체로 검사 (선수를 뚫고 지나가지 않게)
  const reachD = ball.owner ? dist2(p, ball) : Math.min(dist2(p, ball), segPointDist(p.x, p.z, ball.x, ball.z, ball.x + ball.vx * BALL_SPEED, ball.z + ball.vz * BALL_SPEED));
  let extra = 0;
  if (!ball.owner && ball.pass && ball.pass.team !== p.isBlue) { const I = STAT_FX.intercept; extra = clamp((statMul(p, 'interceptions') - 0.65) * I.k, I.min, I.max); } // 가로채기: 상대 패스 길목
  else if (!ball.owner && !ball.pass) extra = clamp((statMul(p, 'reactions') - 0.65) * STAT_FX.looseReach, -0.15, 0.18); // 반응 속도: 루즈볼
  if (reachD > PLAYER_R + (contest ? 1.2 : 0.85) + extra) return;

  if (ball.owner && ball.owner !== p) {
    if (ball.owner.isBlue === p.isBlue) return; // 같은 팀 공은 뺏지 않음
    if (p.tackleCd > 0) return;
    const userCtrl = p.isBlue && p === teamA[activeIdx];
    if (!userCtrl && !(p.lunge > 0) && dist2(p, ball) > PLAYER_R + 0.6) return; // AI는 기다리다 태클 타이밍에만
    if (Math.hypot(p.vx, p.vz) > 0.02 || dist2(p, ball) < PLAYER_R + 0.75) {
      const prev = ball.owner;
      // 공을 가진 선수 기준으로 태클하는 선수가 어디 있나 (앞 / 옆 / 뒤)
      const [fx, fz] = norm2(prev.faceX, prev.faceZ);
      const [rx, rz] = norm2(p.x - prev.x, p.z - prev.z);
      const front = fx * rx + fz * rz; // 1 = 정면, 0 = 옆, -1 = 바로 뒤
      if (front < -0.25) {
        // 등 뒤에서는 공에 발이 닿지 않음 → 뺏을 수 없고, 무리하면 파울
        if (p.lunge > 0 || (userCtrl && p.sprinting)) tackleFoul(p, prev, false);
        p.tackleCd = 24;
        p.lunge = 0;
        return;
      }
      // 공(발 앞)에 충분히 가까워야 함
      if (dist2(p, ball) > PLAYER_R + (userCtrl ? 0.8 : 0.6)) return;
      // 몸으로 붙어서 뺏기 (태클 버튼 없이) — 판정 개선 J1 · A2: 예전 확률(tackleChance) 주사위 →
      // 공에 발이 먼저 닿는 쪽: 뺏는 선수의 공까지 거리 < 공 가진 선수의 공까지 거리 + 유리함(능력치 · 몸싸움 · 위치 · 공 보호)
      const won = bodyDuelWon(p, prev, front);
      if (tackleFoul(p, prev, won)) return;
      if (!won) {
        p.tackleCd = 30;
        p.lunge = 0;
        return;
      }
      ball.owner = p; ball.holdByGk = null;
      ball.fromThrow = false;
      ball.lockT = TUNE.claimLock;
      nextTouchCause = 'tackle';
      if (!p.isBlue) p.aiTimer = 10 + Math.random() * 15;
      p.tackleCd = 18;
      prev.dispossessCd = 42;
      const [ax, az] = norm2(prev.x - p.x, prev.z - p.z);
      prev.vx = ax * 0.06;
      prev.vz = az * 0.06;
      if (pendingReceiver && pendingReceiver !== p) pendingReceiver = null;
      if (p.isBlue) setActive(p);
      touchBall(p);
    }
    return;
  }

  if (!ball.owner) {
    ball.owner = p;
    ball.lockT = 4;
    if (!p.isBlue) p.aiTimer = 14 + Math.random() * 22; // 첫 터치 후 판단 시간 (원터치 남발 방지)
    ball.fromThrow = false;
    ball.lastShot = false;
    ball.wx = ball.wy = ball.wz = 0;
    touchBall(p);
    if (pendingReceiver === p) pendingReceiver = null;
    if (p.isBlue && switchLock <= 0) setActive(p);
  }
}

// ===== 몸으로 뺏기 설정값 (판정 개선 J1 · A2) =====
// 뺏는 선수 유리함(m) = base + (태클·대인 평균 − 버티는 힘)×skillK + (몸싸움 배율 − 1)×strK + 정면이면 front · 옆이면 side − 공 보호(천천히 · 몸으로 가림)면 shield
// 뺏는 선수의 공까지 거리 < 공 가진 선수의 공까지 거리 + 유리함 → 뺏음 (공이 발에서 떨어진 순간을 노리면 유리)
const BODY_DUEL = { base: 0.05, skillK: 0.5, strK: 0.4, front: 0.1, side: -0.1, shield: 0.25 };
function bodyDuelWon(p, o, front) {
  const D = BODY_DUEL, CF = STAT_FX.carrier;
  const tk = (statMul(p, 'standTackle') + statMul(p, 'marking')) / 2;
  const hold = statMul(o, 'dribbling') * CF.drib + statMul(o, 'balance') * CF.bal + statMul(o, 'agility') * CF.agi;
  const pow = clamp(1 + (strengthOf(p) - strengthOf(o)) * STAT_FX.strength, 0.7, 1.35);
  const shield = Math.hypot(o.vx, o.vz) < 0.06 && Math.hypot(ball.x - p.x, ball.z - p.z) > Math.hypot(o.x - p.x, o.z - p.z);
  const adv = D.base + (tk - hold) * D.skillK + (pow - 1) * D.strK + (front > 0.35 ? D.front : D.side) - (shield ? D.shield : 0);
  return dist2(p, ball) < dist2(o, ball) + adv;
}
function updateDribble() {
  const owner = ball.owner || ball.holdByGk;
  if (!owner) return;
  if (phase === 'setpiece') {
    // 세트피스: 공은 지점에 고정, 스로인만 손 위
    if (setpiece?.type === 'throw' && setpiece.taker) {
      ball.x = setpiece.taker.x + (setpiece.taker.faceX || 0) * 0.15;
      ball.z = setpiece.taker.z + (setpiece.taker.faceZ || 0) * 0.15;
      ball.y = 2.15;
    }
    ball.vx = ball.vz = ball.vy = 0;
    return;
  }
  if (ball.holdByGk === owner) {
    ball.x = owner.x + owner.faceX * 0.5;
    ball.z = owner.z + owner.faceZ * 0.5;
    ball.y = 1.05;
    ball.vx = ball.vz = ball.vy = 0;
    return;
  }
  const [fx, fz] = norm2(owner.faceX || owner.vx, owner.faceZ || owner.vz);
  const footX = owner.x + fx * 0.75, footZ = owner.z + fz * 0.75;
  const tr = ball.trap;
  if (tr && tr.p === owner && tr.t < tr.T) {
    // 띄운 공 트래핑: 가슴 · 허벅지에서 발 앞으로 부드럽게 떨어뜨림 (순간이동 없이)
    tr.t++;
    const k = tr.t / tr.T, e = k * k * (3 - 2 * k);
    tr.x += owner.vx; tr.z += owner.vz;
    ball.x = lerp(tr.x, footX, e);
    ball.z = lerp(tr.z, footZ, e);
    ball.y = Math.max(BALL_R, lerp(tr.y, BALL_R, k * k) + Math.sin(k * Math.PI) * 0.12 * (tr.y > 0.8 ? 1 : 0));
    ball.vx = owner.vx; ball.vz = owner.vz; ball.vy = 0;
    return;
  }
  ball.trap = null;
  // 드리블 (실제 공 물리): 공은 발에 닿을 때(터치)만 방향 · 속도가 바뀌고, 터치 사이엔 마지막으로 찬 방향으로 굴러가며 느려짐.
  // 몸 방향을 돌려도 공은 그대로 굴러감 → 새 방향으로 몰려면 공까지 가서 다시 터치해야 함 · 너무 멀어지면(lose) 루즈볼
  const D = DRIBBLE, spd = Math.hypot(owner.vx, owner.vz);
  const ms = owner.preferredFoot === 'left' ? -1 : 1;  // 주발 쪽 (몸 오른쪽 = (-fz, fx))
  let dr = owner.drib;
  if (!dr || dr.f !== simFrame - 1) { // 막 받은 공(지난 프레임에 내 공이 아니었음): 잠깐 발 앞으로 받아 놓음 (예전처럼 부드럽게)
    dr = owner.drib = { cd: 0, settle: D.settleF };
  }
  dr.f = simFrame;
  ball.y = BALL_R; ball.vy = 0;
  const gap = Math.hypot(ball.x - owner.x, ball.z - owner.z);
  if (dr.settle > 0) {
    dr.settle--;
    // 받은 공: 속도를 몸 속도에 맞춰 가며 발 앞으로 (한 프레임에 slideMax 이상은 안 옮김 = 순간이동 없음)
    const tx = owner.x + fx * D.near - fz * ms * D.side, tz = owner.z + fz * D.near + fx * ms * D.side;
    ball.vx = lerp(ball.vx, owner.vx, D.follow); ball.vz = lerp(ball.vz, owner.vz, D.follow);
    ball.x += ball.vx; ball.z += ball.vz;
    const ex = tx - ball.x, ez = tz - ball.z, el = Math.hypot(ex, ez), mv = Math.min(el, D.slideMax);
    if (el > 1e-6) { ball.x += ex / el * mv; ball.z += ez / el * mv; }
    return;
  }
  if (owner.dturn && !owner.dturn.seen) owner.dturn = null; // 이번 프레임에 몸 턴이 안 돌았음(조작 선수가 바뀜 등) → 턴 취소
  if (owner.dturn) { owner.dturn.seen = false; dturnBall(owner); return; } // 반대 방향 턴 중: 공을 발 앞에 붙여 같이 돎
  if (owner.dturnEnd) { // 턴 끝: 새 방향으로 짧게 툭 (붙여서 몰기로 이어짐)
    const E = owner.dturnEnd; owner.dturnEnd = null;
    const u = Math.max(Math.hypot(owner.vx, owner.vz), 0.03) + D.closeAdd;
    ball.vx = E.nx * u; ball.vz = E.nz * u; dr.close = D.closeF; dr.cd = D.touchCdClose;
  }
  // 굴러감 (마지막 터치 방향 그대로)
  ball.x += ball.vx; ball.z += ball.vz;
  ball.vx *= D.fric; ball.vz *= D.fric;
  if (dr.cd > 0) dr.cd--;
  if (gap > D.lose) { // 공이 몸에서 너무 멀어짐 → 소유가 풀려 루즈볼 (누구든 먼저 닿는 선수가 가짐)
    owner.drib = null; ball.owner = null; lastToucher = owner;
    return;
  }
  if (spd < D.moveMin) {
    // 멈춰 섬: 공이 가까우면 발바닥으로 세워 발 앞에 둠 · 멀면 그냥 굴러감
    if (gap < D.stopReach) {
      const tx = owner.x + fx * D.standAhead, tz = owner.z + fz * D.standAhead;
      ball.vx *= 0.7; ball.vz *= 0.7;
      const ex = tx - ball.x, ez = tz - ball.z, el = Math.hypot(ex, ez), mv = Math.min(el * 0.2, D.slideMax * 0.7);
      if (el > 1e-6) { ball.x += ex / el * mv; ball.z += ez / el * mv; }
    }
    return;
  }
  // 터치: 발이 공에 닿으면 지금 달리는 방향으로 다시 툭 (드리블이 좋을수록 공이 발에 가까움)
  const [vxn, vzn] = norm2(owner.vx, owner.vz), aim = owner.dribAim && owner.dribAim.f >= simFrame - 1 ? owner.dribAim : null;
  const [mx, mz] = aim ? norm2(aim.x, aim.z) : [vxn, vzn]; // 터치 방향 = 누르고 있는 방향키(사람) · 드리블 방향(AI) · 없으면 달리는 방향
  const along = (ball.x - owner.x) * mx + (ball.z - owner.z) * mz, lat = Math.abs(-(ball.x - owner.x) * mz + (ball.z - owner.z) * mx);
  // 방향을 크게 틀거나(좌우 연타 · 반대로) 막 틀었으면 '붙여서 몰기': 공을 짧게 · 가까이, 조금 더 먼 공도 발로 끌어옴
  const bsp = Math.hypot(ball.vx, ball.vz), [bdx, bdz] = bsp > 0.01 ? [ball.vx / bsp, ball.vz / bsp] : [vxn, vzn];
  const turnCos = mx * bdx + mz * bdz;
  if (turnCos < Math.cos(D.turnAng)) dr.close = D.closeF;
  else if (dr.close > 0) dr.close--;
  const close = dr.close > 0, rev = turnCos < -0.35; // rev: 거의 반대 방향 = 발바닥으로 끌어 돌림
  const reachT = close ? (rev ? D.touchRRev : D.touchRClose) : D.touchR;
  const turnWait = owner.dturnWant >= simFrame - 1; // 반대 방향 턴을 하려고 공까지 다가가는 중: 터치하지 않음
  if (!turnWait && (gap <= reachT || (along <= D.touchR && along > -D.touchBack && lat <= D.touchSide)) && dr.cd <= 0) { // 발 앞 · 옆 · 바로 뒤에 있는 공에 닿음
    const [vw, vs] = ownRunSpeeds(owner), sk = clamp((spd - vw) / Math.max(0.01, vs - vw), 0, 1); // 0 = 천천히(방향키) · 1 = 전력 질주(E) — 이 선수 자신의 걷기 · 질주 속도 기준 (예전: 모든 선수 공통 기준이라 질주 중에도 거의 0)
    const far = close ? D.farClose : lerp(D.farSlow, D.farSprint, sk) * clamp(1.25 - statMul(owner, 'dribbling') * STAT_FX.dribble.far, 0.75, 1.15);
    let u = dribTouchSpeed(spd, Math.max(0, along), far);
    // 붙여서 몰 땐 몸보다 많이 빠르게 보내지 않음. 몸이 아직 누른 방향으로 덜 돌아 느려지는 중(turnSlow)일 때만 closeSpdK배로 더 느리게
    //  (몸이 다 돈 뒤에도 느리게 보내면 다시 빨라진 선수가 공을 지나쳐 뒤돌아 쫓다 놓쳤음 — 로비 E + 좌우)
    const turning = aim && (owner.faceX * mx + owner.faceZ * mz) < D.turnSlowCos;
    if (close) u = Math.min(u, spd * (turning ? D.closeSpdK : 1) + D.closeAdd);
    // 주발 쪽으로 살짝 치우치게: 위치를 옮기지 않고 옆 방향 속도로 (순간이동 없음)
    const latS = -(ball.x - owner.x) * mz + (ball.z - owner.z) * mx; // 달리는 방향 기준 공의 옆 위치
    const latErr = clamp(ms * D.side - latS, -0.3, 0.3);             // 주발 쪽 목표 자리와의 차이
    ball.vx = mx * u - mz * latErr * D.sideK; ball.vz = mz * u + mx * latErr * D.sideK;
    dr.cd = close ? D.touchCdClose : D.touchCd;
    if (!(owner.kickAnim > 0)) { owner.touchAnim = D.touchAnimF; owner.kickLeft = owner.preferredFoot === 'left'; } // 주발로 터치하는 다리 동작
  }
}
/** 터치 세기: 지금 속력 v로 따라갈 때 공이 몸 앞 far(m)까지 나갔다가 따라잡히도록 공 속도를 고름 */
function dribTouchSpeed(v, g0, far) {
  const f = DRIBBLE.fric, maxGap = u => { let g = g0, b = u, best = g0; for (let t = 0; t < 150; t++) { g += b - v; b *= f; if (g > best) best = g; if (b < v) break; } return best; };
  let lo = v, hi = v + 0.4;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (maxGap(m) < far) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** 드리블 중인 선수가 공을 찰 수 있는 거리 안에 있나 (멀면 공까지 가서 참) */
const dribReach = p => ball.owner !== p || phase === 'setpiece' || Math.hypot(ball.x - p.x, ball.z - p.z) <= DRIBBLE.reach;
// ===================== 드리블 설정값 (숫자는 여기서 바꾸면 됨) =====================
const DRIBBLE = {
  near: 0.5,         // 막 받은 공을 내려놓는 자리 · 터치 직전 공과 몸 사이 거리(m)
  farSlow: 0.7,      // 천천히(방향키만) 몰 때 공이 가장 멀리 나가는 거리(m) (예전 0.95 — 발에 더 가깝게 · 사용자 요청)
  farSprint: 1.6,    // 전력 질주 때 공이 가장 멀리 나가는 거리(m)
  side: 0.12,        // 공이 주발 쪽으로 치우친 거리(m)
  standAhead: 0.6,   // 서 있을 때 공 위치(m)
  moveMin: 0.03,     // 이보다 느리면 터치 없이 발 앞에 세움
  follow: 0.45,      // 막 받은 공이 발 앞으로 오는 빠르기 (0~1)
  touchAnimF: 9,     // 터치 다리 동작 길이(프레임)
  // ↓ 공 물리 드리블 (사용자 승인: 터치 0.55m · 3m 넘으면 루즈볼)
  touchR: 0.55,      // 공과 몸이 이 거리 안이면 터치(발에 닿음)
  touchSide: 0.7,    // 달리는 방향 옆으로 이 거리 안 · 발 앞(touchR)부터 바로 뒤(touchBack)까지 지나가는 공도 터치
  touchBack: 0.35,
  touchCd: 8,        // 터치 뒤 다음 터치까지 최소 프레임
  fric: 0.94,        // 드리블하는 공이 구르며 느려지는 비율(프레임당)
  lose: 3.0,         // 공이 몸에서 이만큼 멀어지면 소유가 풀림(루즈볼)
  reach: 1.8,        // 이 거리 안이어야 패스 · 슛을 찰 수 있음 (멀면 공까지 가서 참)
  stopReach: 1.0,    // 멈춰 섰을 때 이 거리 안의 공은 발로 세움
  behind: 0.3,       // 방향을 틀 때 공 뒤 이 거리(m) 쪽으로 가서 새 방향으로 터치
  settleF: 10,       // 막 받은 공을 발 앞으로 받아 놓는 시간(프레임)
  // ↓ 순간이동 없애기 · 좌우 연타 · 반대로 돌기 (붙여서 몰기)
  slideMax: 0.05,    // 공을 발 앞으로 당길 때 한 프레임에 옮기는 최대 거리(m) — 이보다 크게 옮기면 순간이동처럼 보임
  sideK: 0.12,       // 터치 때 주발 쪽으로 치우치게 하는 옆 속도 비율 (위치를 바로 옮기지 않음)
  turnAng: 0.8,      // 공이 굴러가는 방향과 누른 방향이 이 각도(라디안 ≈ 46°)보다 벌어지면 붙여서 몰기
  closeF: 24,        // 크게 꺾은 뒤 붙여서 몰기를 유지하는 시간(프레임 = 0.4초)
  farClose: 0.6,     // 붙여서 몰 때 공이 몸 앞으로 나가는 최대 거리(m)
  closeAdd: 0.03,    // 붙여서 몰 때 공 속도 = 몸 속도 + 이 값까지만
  closeSpdK: 0.7,    // 질주 중 크게 꺾을 때(붙여서 몰기) 공 속도 = 지금 몸 속도 × 이 값 + closeAdd (꺾으며 몸이 느려지는 동안 공이 먼저 달아나지 않게)
  touchRClose: 0.8,  // 붙여서 몰 때 발이 닿는 거리(m)
  touchRRev: 1.0,    // 반대로 돌 때 발바닥으로 끌어오는 거리(m)
  touchCdClose: 4,   // 붙여서 몰 때 다음 터치까지(프레임)
  turnSlowCos: 0.3,  // 몸 방향과 누른 방향 사이가 이보다 벌어지면(약 73° 이상) 공을 몰며 감속
  turnSlow: 0.55,    // 그때 목표 속도 배율
};
// ===================== 드리블 반대 방향 턴 (사용자 요청 · 사람 조작 선수 + 로비만, AI는 그대로 · 숫자는 여기서 바꾸면 됨) =====================
// 공을 몰다가 공이 굴러가는 방향(공이 서 있으면 몸 방향)과 135° 이상 반대로 방향키를 누르면 자동으로 턴.
//  느릴 때(4m/s 미만) = 발바닥으로 끌어 돌리기(드래그백) 0.40초 · 빠를 때(E 포함) = 접기(컷) 0.30초 — 도는 쪽이 주발 안쪽이면 인사이드, 아니면 아웃사이드
//  턴하는 동안 공은 발 앞 0.35m에 붙어 따라옴(순간이동 없음 · 놓치지 않음) · 시간은 드리블 + 민첩성으로 0.85~1.15배
const DTURN = {
  ang: 135,         // 이 각도(°) 이상 반대로 누르면 턴
  slow: 4,          // 이 속도(경기 속 m/s) 미만이면 발바닥 끌기, 이상이면 접기
  dragT: 0.40,      // 발바닥 끌기 시간(초, 경기 시간)
  cutT: 0.30,       // 접기 시간(초)
  kLo: 0.85, kHi: 1.15, kStat: 1.5, // 시간 배율 = 1 − ((드리블 + 민첩성)/2 − 0.8) × kStat, kLo~kHi 사이 (능력치가 높을수록 빠름)
  ballGap: 0.35,    // 턴하는 동안 공과 발 사이(m)
  ballMax: 0.09,    // 턴하는 동안 공이 한 프레임에 움직이는 최대 거리(m) — 순간이동처럼 보이지 않게
  reach: 1.6,       // 공이 몸에서 이 거리 안일 때만 턴 (그보다 멀면 보통 드리블)
  startGap: 0.7,    // 공이 이보다 멀면(E 질주로 공이 앞에 나가 있음) 반대 터치 없이 공까지 다가간 뒤 턴 시작
  cd: 0.25,         // 턴이 끝난 뒤 다음 턴까지(초)
  endSpd: { drag: 0.55, cut: 0.7 }, // 턴이 끝날 때 새 방향 속도 = 목표 속도 × 이 값 (그 뒤는 보통 가속)
  stopAt: { drag: 0.45, cut: 0.35 }, // 턴 시간 중 이 비율까지 옛 방향 속도를 줄여 멈추고, 그 뒤 새 방향으로 가속
};
/** 사람 조작 선수: 반대 방향 턴을 시작할지 (steerHuman에서 부름 · 공을 몰고 있을 때만) */
function dturnTry(p, dx, dz) {
  const T = DTURN;
  if (p.dturn || ball.owner !== p || ball.holdByGk || phase === 'setpiece' || (p.dturnCd || 0) > simFrame) return false;
  const gap = Math.hypot(ball.x - p.x, ball.z - p.z);
  if (p.drib?.settle > 0 || ball.trap || gap > T.reach) return false;
  const bsp = Math.hypot(ball.vx, ball.vz);
  const [rx, rz] = bsp > 0.02 ? [ball.vx / bsp, ball.vz / bsp] : norm2(p.faceX || 1, p.faceZ || 0); // 공이 굴러가는 방향 · 서 있으면 몸 방향
  const [nx, nz] = norm2(dx, dz);
  if (rx * nx + rz * nz > Math.cos(T.ang * Math.PI / 180)) return false;
  if (gap > T.startGap) { p.dturnWant = simFrame; return false; } // 공까지 먼저 다가감 (그동안 반대로 툭 차지 않음 — updateDribble)
  const v = Math.hypot(p.vx, p.vz);
  const kind = v * 60 < T.slow ? 'drag' : 'cut';
  const sk = (statMul(p, 'dribbling') + statMul(p, 'agility')) / 2;
  const F = Math.max(6, Math.round((kind === 'drag' ? T.dragT : T.cutT) * 60 * clamp(1 - (sk - 0.8) * T.kStat, T.kLo, T.kHi)));
  // 도는 쪽: 짧은 쪽으로 (거의 정반대면 주발 안쪽으로) · 오른발 안쪽 = 몸 왼쪽(+1 = 반시계)
  const [fx, fz] = norm2(p.faceX || rx, p.faceZ || rz);
  const cr = fx * nz - fz * nx, ms = p.preferredFoot === 'left' ? -1 : 1;
  const dir = Math.abs(cr) > 0.17 ? Math.sign(cr) : ms;
  const a0 = Math.atan2(fz, fx); let a1 = Math.atan2(nz, nx), da = a1 - a0;
  while (dir > 0 && da <= 0) da += Math.PI * 2; while (dir < 0 && da >= 0) da -= Math.PI * 2;
  p.dturn = { kind, inside: dir === ms, t: 0, F, a0, da, ox: fx, oz: fz, nx, nz, v0: v, left: p.preferredFoot === 'left' };
  p.touchAnim = 0;
  return true;
}
/** 턴 중 몸 (경기 · 로비의 사람 조작 선수 — 방향키를 떼도 끝까지) */
function dturnBody(p, targetSpd) {
  const d = p.dturn, T = DTURN;
  if (ball.owner !== p || ball.holdByGk || phase === 'setpiece' || p.stun > 0 || p.tackle) { p.dturn = null; return; }
  d.t++; d.seen = true;
  const k = Math.min(1, d.t / d.F), e = k * k * (3 - 2 * k);
  const a = d.a0 + d.da * e;
  p.faceX = Math.cos(a); p.faceZ = Math.sin(a);
  const st = T.stopAt[d.kind];
  if (k < st) { const q = 1 - k / st, sp = d.v0 * q * q; p.vx = d.ox * sp; p.vz = d.oz * sp; }
  else { const sp = targetSpd * T.endSpd[d.kind] * (k - st) / (1 - st); p.vx = d.nx * sp; p.vz = d.nz * sp; }
  if (d.t >= d.F) { p.dturnEnd = { nx: d.nx, nz: d.nz }; p.dturn = null; p.dturnCd = simFrame + Math.round(T.cd * 60); }
}
/** 턴 중 공: 발 앞 ballGap에 붙여 몸과 같이 돌림 (발바닥 끌기 = 옛 방향 앞 → 발밑 → 새 방향 앞 · 접기 = 몸 방향을 따라 돎) */
function dturnBall(owner) {
  const d = owner.dturn, T = DTURN;
  const k = Math.min(1, d.t / d.F), e = k * k * (3 - 2 * k);
  let tx, tz;
  if (d.kind === 'drag') { const u = T.ballGap * (1 - 2 * e); tx = owner.x + d.ox * u; tz = owner.z + d.oz * u; if (u < 0) { tx = owner.x + d.nx * -u; tz = owner.z + d.nz * -u; } }
  else { tx = owner.x + owner.faceX * T.ballGap; tz = owner.z + owner.faceZ * T.ballGap; }
  const ex = tx - ball.x, ez = tz - ball.z, el = Math.hypot(ex, ez), mv = Math.min(el, T.ballMax);
  const mx = el > 1e-6 ? ex / el * mv : 0, mz = el > 1e-6 ? ez / el * mv : 0;
  ball.x += mx; ball.z += mz; ball.vx = mx; ball.vz = mz; ball.y = BALL_R; ball.vy = 0;
}

// ===================== 드리블 속도 3단계 (사용자 결정 · 숫자는 여기서 바꾸면 됨) =====================
// ① 방향키만 = 걷는 정도의 가벼운 드리블(공을 발 가까이) ② E = 공 없이 뛸 때와 거의 같은 속도로 몰고 감 ③ E 도중 Shift = 공을 길게 차 두고 쫓아감 (쫓는 속도 = ②와 같음)
// 속도 배율 = base + 드리블 능력치(statMul) × drib (최대 1) — 능력치 · 속력 · 가속력 차이는 그대로 반영
const DRIB_SPEED = {
  walkBase: 0.9, walkDrib: 0.08,     // 방향키만: 공 없이 걸을 때의 약 95% (예전 그대로)
  sprintBase: 0.97, sprintDrib: 0.03, // E 질주 · 치고 달리기 쫓기: 공 없이 뛸 때의 약 99% (예전 = 방향키와 같은 약 95%)
};
/** 공을 몰 때 속도 배율 (sprint = E 질주 중) — 사람 · AI · 로비 공통 */
function dribSpeedMul(p, sprint) {
  const D = DRIB_SPEED, d = statMul(p, 'dribbling');
  return Math.min(1, sprint ? D.sprintBase + d * D.sprintDrib : D.walkBase + d * D.walkDrib);
}
/** 이 선수의 걷기 · 질주 최고 속도 (드리블 터치 세기 계산용 — 능력치로 느린 선수도 질주 중이면 질주 터치) */
function ownRunSpeeds(p) { const k = statMul(p, 'speed') * bodySpeedMul(p); return [WALK * k, SPRINT * sprintMult(p) * k]; }

// 체력에 따른 저하는 statMul(스탯 감소)에서 처리하므로 여기서는 추가 감속 없음
function sprintMult(p) { return 1; }
/** 슛/패스 흔들림용 피로도 (0~0.47). 스탯 감소량에 비례 */
function staminaFatigue(p) { return staminaPenalty(p) / 60; }

function updateStamina(p, dtSec, isSprinting, isControlled) {
  if (fkMode) { p.stamina = 100; return; } // 프리킥 모드: 체력 소모 없음
  const regen = statMul(p, 'staminaRegen'), SF = STAT_FX.stamina;
  if (isSprinting) {
    p.stamina = Math.max(0, p.stamina - 2.7 * dtSec * clamp(SF.drain - regen * SF.k, 0.6, 1.4)); // 스태미너: 질주 소모량
    return;
  }
  // 조작 중인 선수도 질주(E)하지 않으면 다른 선수와 똑같이 회복 (사용자 요청 — 예전엔 조작 중엔 초당 0.096씩 줄기만 했음)
  p.stamina = Math.min(100, p.stamina + 1.68 * (SF.regen + regen * SF.rk) * 0.75 * STAMINA_REGEN_K * dtSec); // 스태미너: 회복 (보통 0.65 → 예전과 비슷) × STAMINA_REGEN_K
}
