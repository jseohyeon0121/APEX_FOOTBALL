// APEX FOOTBALL — 13_fouls_setpieces.js
// 파울/카드 · 세트피스 배치 · 아웃
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 파울 / 카드 =====
function issueCard(offender, isYellow) {
  const ti = offender.isBlue ? 0 : 1;
  if (isYellow) {
    offender.yellowCards++;
    stats.yellows[ti]++;
    if (offender.yellowCards >= 2) {
      offender.redCard = true;
      stats.reds[ti]++;
      showMsg(`경고 누적 퇴장 — ${offender.num}번`, 1900);
      comm.red(offender.num);
      sendOffPlayer(offender);
    } else {
      showMsg(`옐로카드 — ${offender.num}번`, 1400);
      comm.yellow(offender.num);
    }
  } else {
    offender.redCard = true;
    stats.reds[ti]++;
    showMsg(`레드카드 — ${offender.num}번`, 1900);
    comm.red(offender.num);
    sendOffPlayer(offender);
  }
}

function sendOffPlayer(p) {
  p.sentOff = true;
  p.vx = p.vz = 0;
  p.x = p.isBlue ? -FIELD_W / 2 - 20 : FIELD_W / 2 + 20;
  p.z = 0;
  p.mesh.visible = false;
  if (ball.owner === p) ball.owner = null;
  if (ball.holdByGk === p) ball.holdByGk = null;
  if (pendingReceiver === p) pendingReceiver = null;
  if (p.isBlue && teamA[activeIdx] === p) manualSwitch();
}

/** 명백한 득점 기회 저지(DOGSO): 골 30m 이내, 공격자 앞을 막는 수비수가 없음 */
function isDogso(offender, victim) {
  const atkSign = victim.isBlue ? 1 : -1;
  const goalX = atkSign * FIELD_W / 2;
  if (Math.hypot(goalX - victim.x, victim.z) > 30) return false;
  if (ball.owner !== victim) return false;
  const defenders = fieldPlayers(offender.isBlue ? teamA : teamB).filter(d => d !== offender && d.role !== 'GK');
  return !defenders.some(d => (d.x - victim.x) * atkSign > 0 && Math.abs(d.z - victim.z) < 10);
}

// ===== 경고 점수 (판정 개선 J1 · A3: 예전 경고 주사위 55% · 25% · 6% · 40% · 20% → 점수가 기준을 넘으면 경고) =====
// 점수 = 뒤에서 behind + 슬라이딩 slide + 부딪히는 속도(서로 다가가던 속도, m/프레임) × impactK + (적극성 − 0.65) × aggK
const CARD = { yellow: 0.65, behind: 0.55, slide: 0.45, impactK: 3.0, aggK: 0.5 };
/** 파울한 선수가 상대 쪽으로 다가가던 속도 (상대가 멀어지던 만큼 뺌 — 같이 달리다 뒤에서 부딪히면 작음 · 마주 오면 큼) */
function foulImpact(off, vic) {
  const [nx, nz] = norm2(vic.x - off.x, vic.z - off.z);
  return Math.max(0, (off.vx - vic.vx) * nx + (off.vz - vic.vz) * nz);
}
function cardYellow(off, vic, behind, slide) {
  const C = CARD;
  const pts = (behind ? C.behind : 0) + (slide ? C.slide : 0) + foulImpact(off, vic) * C.impactK + (statMul(off, 'aggression') - 0.65) * C.aggK;
  return pts >= C.yellow;
}

/** 태클 순간 파울 판정. 뒤에서 / 전력질주로 들어갈수록 위험 */
function tackleFoul(tackler, carrier, won) {
  if (foulCd > 0 || phase !== 'play' || tackler.role === 'GK') return false;
  const [cfx, cfz] = norm2(carrier.faceX, carrier.faceZ);
  const [tx, tz] = norm2(carrier.x - tackler.x, carrier.z - tackler.z);
  const fromBehind = tx * cfx + tz * cfz > 0.5;
  const def = statMul(tackler, 'standTackle');
  let chance = 0.03 + (tackler.sprinting ? 0.06 : 0) + (fromBehind ? 0.15 : 0) - def * 0.02 + (statMul(tackler, 'aggression') - 0.65) * STAT_FX.aggression.foul;
  if (won) chance *= 0.35;
  if (Math.random() >= clamp(chance, 0.005, 0.3)) return false; // (파울이 나는지는 J2 — 발 접촉으로 바꿀 예정)
  awardFoul(tackler, carrier, carrier.x, carrier.z, cardYellow(tackler, carrier, fromBehind, false)); // 경고 = 점수 (A3)
  return true;
}

function awardFoul(offender, victim, atX, atZ, yellow = false) {
  foulCd = 40;
  stats.fouls[offender.isBlue ? 0 : 1]++;
  sndWhistle('short');
  referee.foulTimer = 50;
  referee.x = atX + 1.5;
  referee.z = atZ + 1.2;
  const inBox = inPenaltyBox(atX, atZ, offender.isBlue);
  const dogso = isDogso(offender, victim);

  if (dogso && !inBox) issueCard(offender, false);       // 레드
  else if (dogso && inBox) issueCard(offender, true);    // 박스 안: 페널티 + 경고 (삼중 처벌 완화 규칙)
  else if (yellow) issueCard(offender, true);

  if (inBox) {
    setTimeout(() => showMsg('페널티킥!', 1600), 900);
    const penX = offender.isBlue ? -FIELD_W / 2 + PEN_SPOT : FIELD_W / 2 - PEN_SPOT;
    beginSetpiece('penalty', victim.isBlue, penX, 0);
    return;
  }
  if (!yellow && !dogso) showMsg('파울 — 프리킥', 1200);
  beginSetpiece('freekick', victim.isBlue, clamp(atX, -FIELD_W / 2 + 3, FIELD_W / 2 - 3), clamp(atZ, -FIELD_H / 2 + 3, FIELD_H / 2 - 3));
}

// 차징 (A4): 몸 간격 gap(m) 안 · 공 가진 선수 등 뒤 (방향 cos > behind) · 다가가던 속도 > minV(m/프레임, 몸싸움 차이로 ±)
const CHARGE = { gap: PLAYER_R * 1.9, behind: 0.55, minV: 0.06 };
/** 공 없는 몸싸움: 볼 캐리어를 뒤에서 전력으로 들이받으면 차징 파울 */
function checkFouls() {
  if (phase !== 'play' || foulCd > 0) return;
  const carrier = ball.owner;
  if (!carrier || ball.holdByGk) return;
  const opp = fieldPlayers(carrier.isBlue ? teamB : teamA);
  // 판정 개선 J1 · A4: 예전 '뒤에서 붙으면 30% 주사위' → 몸이 실제로 부딪히고(몸 간격 안) 뒤에서 · 부딪히는 속도가 기준을 넘으면 파울
  // 옆에서 어깨로 미는 건 정상 몸싸움. 몸싸움 능력치가 높은 쪽으로 부딪히면 기준이 높아짐(덜 밀림) · 경고는 점수(CARD)
  for (const a of opp) {
    if (a.role === 'GK' || !a.sprinting) continue;
    if (dist2(a, carrier) > CHARGE.gap) continue;
    a.chargeCd = (a.chargeCd || 0) - 1;
    if (a.chargeCd > 0) continue;
    const [cfx, cfz] = norm2(carrier.faceX, carrier.faceZ);
    const [tx, tz] = norm2(carrier.x - a.x, carrier.z - a.z);
    if (tx * cfx + tz * cfz <= CHARGE.behind) continue;
    const need = CHARGE.minV * clamp(1 + (strengthOf(carrier) - strengthOf(a)) * STAT_FX.strength, 0.7, 1.35);
    if (foulImpact(a, carrier) > need) {
      a.chargeCd = 30;
      awardFoul(a, carrier, carrier.x, carrier.z, cardYellow(a, carrier, true, false));
      return;
    }
  }
}

/** 사람이 조작하는 선수의 목표 속도 (경기 · 로비 공통). 공을 몰거나 치고 달리기로 쫓는 중이면 드리블 배율(DRIB_SPEED) */
function humanTopSpeed(p, sprint) {
  const spdStat = statMul(p, 'speed'), body = bodySpeedMul(p);
  const v = sprint ? (p.role === 'GK' ? SPRINT * 0.88 * GK_SLOW.k : SPRINT) * sprintMult(p) * spdStat * body : (p.role === 'GK' ? WALK * 0.95 * GK_SLOW.k : WALK) * spdStat * body; // 사람이 조작하는 키퍼도 × GK_SLOW
  const dribbling = ball.owner === p || (ball.knockBy === p && !ball.owner && !ball.holdByGk) || (phase === 'menu' && p === lobby.star && lobby.knock);
  return v * (dribbling ? dribSpeedMul(p, sprint) : 1);
}
/** 방향키 쪽으로 몸을 돌리며 targetSpd까지 가속 (경기 · 로비 공통). drib = 공을 몰고 있음 → 공이 굴러갈 자리(공 뒤)로 가서 새 방향으로 터치 */
function steerHuman(p, dx, dz, targetSpd, dtSec, drib) {
  const T = STAT_FX.turn;
  const agi = (T.lo + sm(p, 'agility') * T.agi + sm(p, 'balance') * T.bal) * (drib ? 0.85 + sm(p, 'dribbling') * T.drib : 1); // 민첩성 · 밸런스 (공을 몰면 드리블)
  const turnRate = 1 - Math.pow(0.9, dtSec * 60 * agi);
  let [sx, sz] = [dx, dz];
  if (drib && dturnTry(p, dx, dz)) { dturnBody(p, targetSpd); return; } // 반대 방향 턴 (DTURN)
  if (drib) {
    // 드리블: 공은 터치 때만 방향이 바뀜 → 방향키를 틀면 먼저 공이 굴러갈 자리로 가서(공 뒤쪽) 새 방향으로 터치
    p.dribAim = { x: dx, z: dz, f: simFrame };
    const gap = Math.hypot(ball.x - p.x, ball.z - p.z);
    const reachNow = p.drib?.close > 0 ? DRIBBLE.touchRClose : DRIBBLE.touchR; // 붙여서 몰기 중엔 발 닿는 거리(touchRClose) 안의 공은 쫓지 않음 (공을 지나친 뒤 뒤돌아 쫓다 꼬이던 문제)
    if (gap > reachNow && gap <= DRIBBLE.lose) { // 공이 놓칠 거리(lose) 안이면 끝까지 공을 따라감 (예전 reach 1.8m까지만 → 질주 중 크게 꺾으면 공을 두고 방향키 쪽으로 가 버렸음)
      const lead = clamp(gap / Math.max(Math.hypot(p.vx, p.vz), 0.08), 0, 14);
      [sx, sz] = norm2(ball.x + ball.vx * lead - dx * DRIBBLE.behind - p.x, ball.z + ball.vz * lead - dz * DRIBBLE.behind - p.z);
    }
  }
  [p.faceX, p.faceZ] = turnToward(p.faceX || sx, p.faceZ || sz, sx, sz, turnRate);
  const cur = Math.hypot(p.vx, p.vz);
  const blend = targetSpd > cur ? STAT_FX.accel.lo + statMul(p, 'accel') * STAT_FX.accel.k : 0.35; // 가속력: 최고 속력까지 걸리는 시간
  // 공을 몰며 크게 꺾으면(좌우 연타 · 반대로) 속도를 줄여 공을 발에 붙여 둠
  // (반대 방향 턴을 하려고 공에 다가가는 중(dturnWant)엔 줄이지 않음 — 줄이면 앞서 굴러가는 공을 못 따라잡아 턴이 안 나왔음)
  const turnK = drib && p.dturnWant !== simFrame && (p.faceX * dx + p.faceZ * dz) < DRIBBLE.turnSlowCos ? DRIBBLE.turnSlow : 1;
  const next = lerp(cur, targetSpd * turnK, blend);
  p.vx = p.faceX * next;
  p.vz = p.faceZ * next;
}
function updatePlayer(p, isActive, dtSec) {
  if (p.sentOff) {
    p.vx = 0; p.vz = 0;
    return;
  }
  if (p.tackleCd > 0) p.tackleCd--;
  if (p.dispossessCd > 0) p.dispossessCd--;
  if (p.kickAnim > 0) p.kickAnim--;
  stepKickYaw(p); // 슛할 때 몸 돌림 (겉모습만)
  if (p.touchAnim > 0) p.touchAnim--;
  if (p.dive > 0) { p.dive--; if (p.dive === 0 && p.role === 'GK' && ball.holdByGk !== p && !inPens) p.stun = Math.max(p.stun || 0, Math.round(clamp(1.2 - statMul(p, 'agility'), 0.1, 1) * STAT_FX.gkGetUp)); } // 키퍼: 다이빙 뒤 일어나는 시간 (민첩성)
  if (p.dive <= 0 && p.role === 'GK' && !p.penDive && p.jumpY > 0) p.jumpY = Math.max(0, p.jumpY - 0.05);
  p.sprinting = false;
  if (p.jumpY > 0) p.jumpY = Math.max(0, p.jumpY - 0.04);
  if (phase !== 'play') { p.tackle = null; p.stun = 0; }
  if (p.stun > 0 || p.tackle) {
    // 태클 중엔 태클 방향으로 미끄러지고, 실패한 슬라이딩 뒤엔 잠시 일어나는 중
    if (!updateTackle(p)) { p.stun--; p.vx *= 0.8; p.vz *= 0.8; }
    p.x = clamp(p.x + p.vx, -FIELD_W / 2 - 1.5, FIELD_W / 2 + 1.5);
    p.z = clamp(p.z + p.vz, -FIELD_H / 2 - 1.5, FIELD_H / 2 + 1.5);
    return;
  }

  if (p === userGkInPens() && (phase === 'setpiece' || phase === 'play')) {
    userPenGk(p);
  } else if (phase === 'kickoff') {
    p.vx = 0; p.vz = 0;
  } else if (phase === 'halftime' || phase === 'ended' || phase === 'goal_pause' || phase === 'et_offer') {
    p.vx *= 0.8; p.vz *= 0.8;
  } else if (phase === 'setpiece') {
    const penGk = setpiece?.type === 'penalty' && p.role === 'GK' && p.isBlue !== setpiece.teamBlue;
    const penWall = setpiece?.type === 'penalty' && p !== setpiece.taker && !penGk;
    const koWait = setpiece?.type === 'kickoff' && p !== setpiece.taker;
    if (penWall || penGk || koWait) {
      p.vx = 0; p.vz = 0;
    } else if (isActive && setpiece?.taker === p) {
      const aimed = setpiece.type === 'corner' || setpiece.type === 'freekick';
      const [dx, dz] = getInputDir();
      if (aimed) {
        // 세밀 조준: 살짝 누르면 아주 조금, 계속 누르고 있으면 점점 빨라짐
        const yawHeld = !fkRun && (keys.ArrowLeft || keys.ArrowRight), loftHeld = !fkRun && (keys.ArrowUp || keys.ArrowDown);
        aimHold.yaw = yawHeld ? aimHold.yaw + dtSec : 0;
        aimHold.loft = loftHeld ? aimHold.loft + dtSec : 0;
        const ramp = (h) => h < 0.35 ? 0.12 : Math.min(0.75, 0.12 + (h - 0.35) * 0.55);
        const yawSpeed = ramp(aimHold.yaw) * dtSec * realK();
        if (yawHeld && keys.ArrowLeft) setAimYaw -= yawSpeed;
        if (yawHeld && keys.ArrowRight) setAimYaw += yawSpeed;
        setAimYaw = clamp(setAimYaw, -0.9, 0.9);
        const loftSpeed = ramp(aimHold.loft) * 1.4 * dtSec * realK();
        if (loftHeld && keys.ArrowUp) setLoft = Math.min(1, setLoft + loftSpeed);
        if (loftHeld && keys.ArrowDown) setLoft = Math.max(-1, setLoft - loftSpeed);
        if (!fkRun) {
          refreshSetAim(setpiece.teamBlue, setpiece.type === 'freekick' ? ball : p);
          p.faceX = setAimX;
          p.faceZ = setAimZ;
        }
      } else if (setpiece.type === 'penalty') {
        // 키커 뒤 카메라 기준: ← 왼쪽, → 오른쪽으로 조준점 이동. 몸은 공을 봄
        const gs = setpiece.teamBlue ? 1 : -1;
        const mv = 3.2 * dtSec * realK();
        if (keys.ArrowLeft) penAimZ -= mv * gs;
        if (keys.ArrowRight) penAimZ += mv * gs;
        penAimZ = clamp(penAimZ, -GOAL_W / 2 - 0.8, GOAL_W / 2 + 0.8);
        [p.faceX, p.faceZ] = norm2(ball.x - p.x, ball.z - p.z);
      } else if (setpiece.type === 'kickoff') {
        [p.faceX, p.faceZ] = [setpiece.teamBlue ? 1 : -1, 0];
      } else if (dx || dz) {
        const rate = 1 - Math.pow(0.9, dtSec * 60);
        [p.faceX, p.faceZ] = turnToward(p.faceX, p.faceZ, dx, dz, rate);
      }
      p.vx = 0; p.vz = 0;
    } else if (setpiece?.taker === p && p.isBlue) {
      p.vx = 0; p.vz = 0;
    } else if (setpiece?.wall?.some(w => w.p === p)) {
      p.vx = 0; p.vz = 0;
    } else if (p.isBlue) aiTeammate(p);
    else aiOpponent(p);
  } else if (isActive) {
    if (pendingReceiver === p && ((ball.owner && ball.owner !== p) || ball.holdByGk)) pendingReceiver = null;
    const chasingPass = pendingReceiver === p && !ball.owner && !ball.holdByGk;
    if (chasingPass) {
      p.receiveTicks = (p.receiveTicks || 0) + 1;
      if (p.receiveTicks > (ctMode ? CT.receiveF : 200)) pendingReceiver = null; // 조작 튜토리얼은 멀리 간 스루 패스도 끝까지 쫓음
    } else p.receiveTicks = 0;
    if (chasingPass && p.receiveTicks <= (ctMode ? CT.receiveF : 200)) {
      let meet = receivePoint(p);
      if (p.lobLand && p.lobLand.ttl-- > 0 && ball.y > 0.5) meet = p.lobLand; // 로빙 낙하지점에서 기다림
      else if (p.lobLand && ball.y <= 0.5 && ball.vy <= 0 && kickCooldown <= 0) p.lobLand = null; // 착지한 뒤에만 (차는 순간엔 공이 아직 땅에 있음)
      const rt = p.runTarget;
      if (rt && rt.ttl > 0) {
        // 공이 이미 출발했으면 '공이 실제로 지나갈 길'에서 앞쪽으로 만나는 지점으로 뜀
        // (침투 목표까지 갔다가 공이 덜 와서 되돌아오거나, 왔다 갔다 하지 않게)
        rt.ttl--;
        if (!ballPathLen) { if (Math.hypot(rt.x - p.x, rt.z - p.z) > 1.2) meet = rt; else p.runTarget = null; }
        else p.runTarget = null;
      }
      const dMeet = Math.hypot(meet.x - p.x, meet.z - p.z);
      const [mx, mz] = norm2(meet.x - p.x, meet.z - p.z);
      const [dx, dz] = getInputDir();
      let ix = mx;
      let iz = mz;
      if ((dx || dz) && dMeet > 0.3) {
        const dot = dx * mx + dz * mz;
        if (dot > 0.2 || dist2(p, ball) < 2.4) {
          ix = mx * 0.62 + dx * 0.38;
          iz = mz * 0.62 + dz * 0.38;
          const n = Math.hypot(ix, iz) || 1;
          ix /= n;
          iz /= n;
        }
      }
      if (dMeet > 0.55) {
        const rate = 1 - Math.pow(0.82, dtSec * 60);
        [p.faceX, p.faceZ] = turnToward(p.faceX || ix, p.faceZ || iz, ix, iz, rate);
        // E를 누르고 있거나 공이 멀면 전력질주 — 가까워졌다고 갑자기 걷지 않음
        p.sprinting = (keys.KeyE || dist2(p, ball) > 7 || (p.runTarget && p.runTarget.ttl > 0)) && p.stamina > 3;
        const want = (p.sprinting ? SPRINT * sprintMult(p) : WALK * 1.3) * statMul(p, 'speed') * bodySpeedMul(p);
        const cur = Math.hypot(p.vx, p.vz);
        const spd = want >= cur ? lerp(cur, want, STAT_FX.accel.lo + sm(p, 'accel') * STAT_FX.accel.k) : lerp(cur, want, 0.12); // 가속력 · 감속은 천천히
        p.vx = p.faceX * spd;
        p.vz = p.faceZ * spd;
      } else {
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
    } else {
      const [dx, dz] = getInputDir();
      const wantSprint = keys.KeyE && p.stamina > 1 && (dx || dz); // 스프린트는 E만 (Shift = 치고 달리기)
      p.sprinting = !!wantSprint;
      const targetSpd = humanTopSpeed(p, wantSprint); // 드리블 3단계: 방향키 = 가벼운 드리블 · E = 거의 공 없이 뛰는 속도 · 치고 달리기 쫓기 = E 드리블과 같은 속도
      if (pshot && pshot.p === p && ball.owner === p) {
        // 파워 슛 게이지 중: 몸 방향 고정 (뒤돌 수 없음) · 방향키를 누르고 있으면 그 방향 그대로 계속 달림
        p.faceX = pshot.fx; p.faceZ = pshot.fz;
        const cur = Math.hypot(p.vx, p.vz);
        const next = (dx || dz) ? lerp(cur, targetSpd, 0.2) : cur * 0.75;
        p.vx = p.faceX * next; p.vz = p.faceZ * next;
      } else if (p.dturn) dturnBody(p, targetSpd); // 반대 방향 턴 중 (방향키를 떼도 끝까지)
      else if (dx || dz) steerHuman(p, dx, dz, targetSpd, dtSec, ball.owner === p && !ball.holdByGk);
      else { p.vx *= 0.75; p.vz *= 0.75; }
    }
  } else if (ctHold(p)) { /* 조작 튜토리얼: 표시된 자리에 서 있음 */ }
  else if (p.isBlue) aiTeammate(p);
  else aiOpponent(p);

  updateStamina(p, dtSec, p.sprinting, isActive);

  p.x += p.vx;
  p.z += p.vz;
  p.x = clamp(p.x, -FIELD_W / 2 - 1.5, FIELD_W / 2 + 1.5);
  p.z = clamp(p.z, -FIELD_H / 2 - 1.5, FIELD_H / 2 + 1.5);
  if (p.role === 'GK') {
    // 키퍼도 박스 밖으로 나올 수 있음(규칙). AI 키퍼만 박스 안에 머물게 함
    if (!isActive) {
      if (p.isBlue) p.x = clamp(p.x, -FIELD_W / 2 + 0.3, -FIELD_W / 2 + PEN_W - 1);
      else p.x = clamp(p.x, FIELD_W / 2 - PEN_W + 1, FIELD_W / 2 - 0.3);
      p.z = clamp(p.z, -PEN_H / 2 + 1, PEN_H / 2 - 1);
    } else if (ball.holdByGk === p) {
      // 손으로 잡은 채 박스 밖으로 나가면 핸드볼 → 박스 경계에서 멈춤
      if (p.isBlue) p.x = Math.min(p.x, -FIELD_W / 2 + PEN_W - 0.6);
      p.z = clamp(p.z, -PEN_H / 2 + 0.6, PEN_H / 2 - 0.6);
    }
  }

  if (phase === 'play') tryPossess(p);
}

/** 선수끼리 겹치지 않게 밀어냄 */
/** 선수끼리 겹치지 않게 밀어냄 (몸통 지름 + 여유 = 1.1m) */
const BODY_GAP = 1.1;
function separatePlayers() {
  const list = allPlayers().filter(p => !p.sentOff);
  const locked = new Set();
  if (phase === 'setpiece' && setpiece) {
    if (setpiece.taker) locked.add(setpiece.taker);
    for (const w of setpiece.wall || []) locked.add(w.p);
  }
  for (let iter = 0; iter < 3; iter++) {
    let moved = false;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        let dx = b.x - a.x, dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d >= BODY_GAP) continue;
        if (d < 1e-4) { dx = Math.random() - 0.5; dz = Math.random() - 0.5; d = Math.hypot(dx, dz); }
        const nx = dx / d, nz = dz / d;
        const lockA = locked.has(a), lockB = locked.has(b);
        if (lockA && lockB) continue;
        const over = BODY_GAP - d;
        // 공 가진 선수는 덜 밀림 (몸싸움에서 공을 지킴)
        // 몸싸움(+체중)이 센 쪽은 덜 밀림 (판정 개선 J1 · A2 — 몸 부딪힘)
        const push = a.isBlue !== b.isBlue ? clamp((strengthOf(a) - strengthOf(b)) * STAT_FX.strength, -0.3, 0.3) : 0;
        let wa = lockA ? 0 : (ball.owner === a ? 0.3 : 1) * (1 - push);
        let wb = lockB ? 0 : (ball.owner === b ? 0.3 : 1) * (1 + push);
        const sum = wa + wb || 1;
        a.x -= nx * over * (wa / sum); a.z -= nz * over * (wa / sum);
        b.x += nx * over * (wb / sum); b.z += nz * over * (wb / sum);
        // 서로를 향해 달리던 속도 성분은 줄임 (계속 파고드는 것 방지)
        const ra = a.vx * nx + a.vz * nz;
        if (ra > 0 && !lockA) { a.vx -= nx * ra * 0.5; a.vz -= nz * ra * 0.5; }
        const rb = b.vx * nx + b.vz * nz;
        if (rb < 0 && !lockB) { b.vx -= nx * rb * 0.5; b.vz -= nz * rb * 0.5; }
        moved = true;
      }
    }
    if (!moved) break;
  }
}

function updateReferee() {
  if (phase === 'kickoff') { referee.vx = referee.vz = 0; return; }
  if (referee.foulTimer > 0) {
    referee.foulTimer--;
    referee.vx = referee.vz = 0;
    return;
  }
  const ox = 3.5 + Math.sin(simTime / 900) * 1.2;
  const oz = -6 + Math.cos(simTime / 1100) * 1.5;
  const tx = clamp(ball.x + ox, -FIELD_W / 2 + 3, FIELD_W / 2 - 3);
  const tz = clamp(ball.z + oz, -FIELD_H / 2 + 3, FIELD_H / 2 - 3);
  const d = Math.hypot(tx - referee.x, tz - referee.z);
  if (d < 0.3) { referee.vx = referee.vz = 0; return; }
  const [dx, dz] = norm2(tx - referee.x, tz - referee.z);
  const spd = WALK * (d > 10 ? 1.3 : 0.85);
  referee.vx = dx * spd;
  referee.vz = dz * spd;
  referee.x += referee.vx;
  referee.z += referee.vz;
}

function releaseOpponentGk() {
  const gk = teamB.find(p => p.role === 'GK' && !p.sentOff);
  if (!gk || inPens || phase !== 'play') return;
  const holding = ball.holdByGk === gk || ball.owner === gk;
  if (!holding) {
    gk.holdTicks = 0;
    return;
  }
  gk.faceX = -1;
  gk.holdTicks = (gk.holdTicks || 0) + 1;
  const needed = ball.holdByGk === gk ? 50 : 12;
  if (gk.holdTicks < needed || kickCooldown > 0) return;

  const mates = teamB.filter(m => m !== gk && !m.sentOff && m.role !== 'GK');
  let best = null;
  let bestS = -Infinity;
  for (const m of mates) {
    const d = dist2(gk, m);
    if (d < 6 || d > 38) continue;
    let s = (gk.x - m.x) * 0.55 - d * 0.08;
    if (teamA.some(o => !o.sentOff && dist2(o, m) < 7)) s -= 12;
    if (m.position === 'CB' || m.position === 'CDM' || m.position === 'LB' || m.position === 'RB') s += 5;
    if (s > bestS) { bestS = s; best = m; }
  }
  let tx, tz, loft = false;
  if (best) {
    tx = best.x - 2;
    tz = best.z;
    loft = dist2(gk, best) > 18;
  } else {
    tx = gk.x - 26;
    tz = clamp(gk.z * 0.4 + (Math.random() - 0.5) * 12, -FIELD_H / 2 + 4, FIELD_H / 2 - 4);
    loft = true;
  }
  tx = clamp(tx, -FIELD_W / 2 + 6, FIELD_W / 2 - 6);
  tz = clamp(tz, -FIELD_H / 2 + 3, FIELD_H / 2 - 3);
  const kickStat = gkm(gk, 'gkKicking');
  if (best) {
    aiExecutePass(gk, best, loft);
  } else {
    const KF = STAT_FX.gkKick, kq = KF.lo + kickStat * KF.k;               // GK 킥: 멀리 · 정확하게
    tz += gauss() * Math.max(0, 1.05 - kickStat * 1.4) * 4;
    const L = loftedLaunch(Math.hypot(tx - gk.x, tz - gk.z) * kq, 0.6);
    kickFrom(gk, L.spd, tx, tz, { lift: 0.05, vy: L.vy });
    stats.passes[1]++;
  }
  gk.holdTicks = 0;
}

/** 내 키퍼가 손으로 6초 넘게 들고 있으면 자동 킥 (6초 룰) */
function releaseUserGk() {
  const gk = ball.holdByGk;
  if (!gk || !gk.isBlue || inPens || phase !== 'play') return;
  gk.holdTicks = (gk.holdTicks || 0) + 1;
  if (gk.holdTicks === 300) showMsg('6초 룰 — 공을 내보내세요!', 1200);
  if (gk.holdTicks >= 390 && kickCooldown <= 0) {
    const mate = pickAiPassTarget(gk, teamA);
    if (mate) {
      aiExecutePass(gk, mate, dist2(gk, mate) > 16);
      setActive(mate);
    }
    gk.holdTicks = 0;
  }
}

// ===== 세트피스 배치 =====
function buildPenaltyWall(teamBlue, taker, gk) {
  const goalSign = teamBlue ? 1 : -1;
  const wall = [];
  const others = allPlayers().filter(p => p !== taker && p !== gk && !p.sentOff);
  if (inPens) {
    // 승부차기: 나머지는 센터서클에 모임
    others.forEach((p, i) => {
      const x = (i % 2 ? 1.2 : -1.2);
      const z = -((others.length - 1) * 0.5) + i;
      wall.push({ p, x, z });
    });
  } else {
    // 페널티 박스 + 아크 밖에 대기
    const edgeX = goalSign * (FIELD_W / 2 - PEN_W) - goalSign * 2.2;
    const atk = others.filter(p => p.isBlue === teamBlue && p.role !== 'GK');
    const def = others.filter(p => p.isBlue !== teamBlue && p.role !== 'GK');
    const place = (list, xOff) => list.forEach((p, i) => {
      const z = -((list.length - 1) * 1.6) / 2 + i * 1.6;
      wall.push({ p, x: edgeX + xOff, z: Math.abs(z) < CIRCLE_R - 4 ? z + Math.sign(z || 1) * 5 : z });
    });
    place(atk, 0);
    place(def, -goalSign * 1.3);
    // 키커 팀 키퍼는 자기 골문 앞
    const ownGk = others.find(p => p.isBlue === teamBlue && p.role === 'GK');
    if (ownGk) wall.push({ p: ownGk, x: -goalSign * (FIELD_W / 2 - 3), z: 0 });
  }
  for (const w of wall) {
    w.p.x = w.x; w.p.z = w.z;
    w.p.vx = w.p.vz = 0;
    w.p.faceX = goalSign; w.p.faceZ = 0;
  }
  return wall;
}

/** 프리킥 수비벽: 공과 골 사이 9.15m, 거리에 따라 2~5명 */
function buildFreeKickWall(teamBlue, ballX, ballZ) {
  const goalX = (teamBlue ? 1 : -1) * (FIELD_W / 2);
  const distGoal = Math.hypot(goalX - ballX, ballZ);
  if (distGoal > 35) return [];
  const [dx, dz] = norm2(goalX - ballX, -ballZ);
  const wallDist = Math.min(SET_CLEAR, distGoal - 2);
  // 벽 중심은 가까운 골대 쪽으로 약간 치우침
  const cx = ballX + dx * wallDist;
  const cz = ballZ + dz * wallDist - Math.sign(ballZ) * 0.5;
  const px = -dz;
  const pz = dx;
  const count = distGoal < 22 ? 5 : distGoal < 28 ? 4 : 3;
  const defenders = (teamBlue ? teamB : teamA)
    .filter(p => p.role !== 'GK' && !p.sentOff)
    .sort((a, b) => dist2(a, { x: cx, z: cz }) - dist2(b, { x: cx, z: cz }))
    .slice(0, count);
  const gap = 0.75;
  const wall = [];
  defenders.forEach((p, i) => {
    const off = -((defenders.length - 1) * gap) / 2 + i * gap;
    const x = clamp(cx + px * off, -FIELD_W / 2 + 0.5, FIELD_W / 2 - 0.5);
    const z = clamp(cz + pz * off, -FIELD_H / 2 + 1, FIELD_H / 2 - 1);
    wall.push({ p, x, z });
    p.x = x;
    p.z = z;
    p.vx = 0;
    p.vz = 0;
    p.faceX = -dx;
    p.faceZ = -dz;
  });
  return wall;
}

function placeCornerPlayers(teamBlue, ballZ) {
  const goalSign = teamBlue ? 1 : -1;
  const atkTeam = teamBlue ? teamA : teamB;
  const defTeam = teamBlue ? teamB : teamA;
  const attackers = atkTeam.filter(p => !p.sentOff && p !== setpiece?.taker &&
    (p.role === 'ST' || p.role === 'WG' || p.role === 'CB' || p.position === 'CAM' || p.position === 'CM')).slice(0, 5);
  const spots = [[6, -3], [8, 2.5], [10.5, -0.5], [7, 5.5], [12, 4]];
  attackers.forEach((p, i) => {
    const [ox, oz] = spots[i];
    p.x = goalSign * (FIELD_W / 2 - ox);
    p.z = oz * Math.sign(ballZ || 1) * -1;
    p.vx = p.vz = 0;
    p.faceX = goalSign;
  });
  // 수비는 공격수를 골대 쪽에서 맨마킹 + 니어포스트 1명
  const defenders = defTeam.filter(p => !p.sentOff && p.role !== 'GK')
    .sort((a, b) => Math.abs(a.x - goalSign * FIELD_W / 2) - Math.abs(b.x - goalSign * FIELD_W / 2));
  attackers.forEach((a, i) => {
    const d = defenders[i];
    if (!d) return;
    d.x = a.x + goalSign * 0.9;
    d.z = a.z + (Math.random() - 0.5) * 0.6;
    d.vx = d.vz = 0;
    d.faceX = -goalSign;
  });
  const near = defenders[attackers.length];
  if (near) {
    near.x = goalSign * (FIELD_W / 2 - 1);
    near.z = Math.sign(ballZ || 1) * (GOAL_W / 2 + 0.5);
  }
}

function pushClear(p, x, z, minD) {
  let dx = p.x - x;
  let dz = p.z - z;
  let d = Math.hypot(dx, dz);
  if (d >= minD) return;
  if (d < 0.001) { dx = 0; dz = 1; d = 1; }
  p.x = x + (dx / d) * minD;
  p.z = z + (dz / d) * minD;
  p.vx = 0;
  p.vz = 0;
}

function enforceClearance() {
  if (phase !== 'setpiece' || !setpiece) {
    // 키퍼가 손으로 잡고 있을 땐 바로 앞에서 방해 못 하게
    if (ball.holdByGk && phase === 'play') {
      for (const p of allPlayers()) {
        if (p.sentOff || p.isBlue === ball.holdByGk.isBlue) continue;
        pushClear(p, ball.holdByGk.x, ball.holdByGk.z, 3);
      }
    }
    return;
  }
  const side = setpiece.teamBlue;
  const wallSet = new Set((setpiece.wall || []).map(w => w.p));
  for (const p of allPlayers()) {
    if (p.sentOff || p.isBlue === side || p === setpiece.taker || wallSet.has(p)) continue;
    if (setpiece.type === 'throw') pushClear(p, ball.x, ball.z, THROW_CLEAR);
    else if (setpiece.type === 'freekick' || setpiece.type === 'corner') pushClear(p, ball.x, ball.z, SET_CLEAR);
    else if (setpiece.type === 'goalkick') {
      // 골킥: 상대는 페널티 박스 밖
      const blueBox = side;
      if (inPenaltyBox(p.x, p.z, blueBox)) {
        p.x = blueBox ? -FIELD_W / 2 + PEN_W + 1 : FIELD_W / 2 - PEN_W - 1;
        p.vx = p.vz = 0;
      }
    }
  }
}

function enforceSetpieceShape() {
  if (phase !== 'setpiece' || !setpiece) return;
  for (const spot of setpiece.wall || []) {
    spot.p.x = spot.x;
    spot.p.z = spot.z;
    spot.p.vx = 0;
    spot.p.vz = 0;
  }
  if (setpiece.type === 'penalty' && setpiece.gk && !(setpiece.gk.dive > 0)) {
    setpiece.gk.x = setpiece.gkX;
    setpiece.gk.z = setpiece.gkZ ?? 0;
    setpiece.gk.vx = 0;
    setpiece.gk.vz = 0;
  }
}

// ===== 아웃 / 세트피스 =====
const SETPIECE_LABEL = {
  throw: '스로인',
  corner: '코너킥',
  goalkick: '골킥',
  freekick: '프리킥',
  penalty: '페널티킥',
};

function beginSetpiece(type, teamBlue, x, z, opts = {}) {
  if (ball.pass) resolvePass(type === 'throw' || type === 'corner' || type === 'goalkick' ? 'out' : 'fail');
  fkCam = null;
  fkRun = null;
  runRec = -1;
  if (ctMode && !opts.fk) { ctEvent('out'); return; }
  if (fkMode && !opts.fk) { fkResult(false, type === 'goalkick' || type === 'corner' ? '골문 밖!' : '실패!'); return; }
  phase = 'setpiece';
  recCount = 0;
  thirdPersonCam = type === 'corner' || type === 'freekick';
  clockPaused = true;
  pendingReceiver = null;
  charge = { action: null, power: 0 };
  resetBall(x, z);
  ball.fromThrow = type === 'throw';
  if (type === 'throw') ball.y = 2.15;

  const team = teamBlue ? teamA : teamB;
  let taker = opts.taker || null;
  if (!taker && type === 'goalkick') taker = team.find(p => p.role === 'GK' && !p.sentOff);
  if (!taker && teamBlue && !fkMode && !ctMode && !pkOnly && !inPens && userSetup?.tactics) { // 우리 팀 전담 키커 (전술 「전담 역할」)
    if (type === 'penalty') taker = dutyTaker('pk');
    else if (type === 'corner') taker = dutyTaker(z < 0 ? 'cl' : 'cr'); // 우리 팀은 +x 골문을 공격 (후반엔 카메라만 돌아감) → 공격 방향을 보면 왼쪽 = -z
    else if (type === 'freekick' && !opts.indirect && Math.hypot(FIELD_W / 2 - x, z) <= DUTY_FK_RANGE) taker = dutyTaker('fk');
  }
  if (!taker) {
    let bestD = Infinity;
    for (const p of team) {
      if (p.role === 'GK' || p.sentOff) continue;
      const d = dist2(p, { x, z });
      if (d < bestD) { bestD = d; taker = p; }
    }
  }
  if (!taker) taker = team.find(p => !p.sentOff);
  if (!taker) return;

  const goalSign = teamBlue ? 1 : -1;
  if (type === 'goalkick') {
    ball.x = teamBlue ? -FIELD_W / 2 + SIX_W : FIELD_W / 2 - SIX_W;
    ball.z = clamp(z, -SIX_H / 2 + 1, SIX_H / 2 - 1);
  }
  // 키커는 공 뒤에 선다
  if (type === 'throw') {
    taker.x = ball.x;
    taker.z = ball.z + (ball.z > 0 ? 0.3 : -0.3);
    taker.faceX = 0;
    taker.faceZ = ball.z > 0 ? -1 : 1;
  } else {
    const [bx, bz] = norm2(ball.x - goalSign * (FIELD_W / 2), ball.z);
    const back = type === 'goalkick' ? 1.6 : 1.35;
    const [ux, uz] = type === 'goalkick' ? [-goalSign, 0] : [bx, bz];
    taker.x = ball.x + ux * back;
    taker.z = ball.z + uz * back;
    taker.faceX = -ux;
    taker.faceZ = -uz;
  }
  taker.vx = taker.vz = 0;
  ball.owner = taker;

  if (type === 'penalty') {
    const gk = (teamBlue ? teamB : teamA).find(pl => pl.role === 'GK' && !pl.sentOff);
    const gkX = teamBlue ? FIELD_W / 2 - 0.3 : -FIELD_W / 2 + 0.3;
    if (gk) {
      gk.x = gkX;
      gk.z = 0;
      gk.vx = gk.vz = 0;
      gk.faceX = teamBlue ? -1 : 1;
      gk.dive = 0;
    }
    setpiece = { type, teamBlue, x: ball.x, z: ball.z, taker, gk, gkX };
    setpiece.wall = buildPenaltyWall(teamBlue, taker, gk);
    taker.x = ball.x - goalSign * 3.6;
    taker.z = ball.z + goalSign * 3.2 * penSide(taker); // 주발 기준: 오른발잡이는 공 왼쪽 · 왼발잡이는 오른쪽에서 도움닫기
    [taker.faceX, taker.faceZ] = norm2(ball.x - taker.x, ball.z - taker.z);
    penAimZ = 0;
    penRun = null;
    if (gk) { gk.penDive = null; gk.jumpY = 0; }
  } else {
    setpiece = { type, teamBlue, x: ball.x, z: ball.z, taker, wall: null, indirect: !!opts.indirect };
    if (type === 'freekick') setpiece.wall = buildFreeKickWall(teamBlue, ball.x, ball.z);
    if (type === 'freekick' && teamBlue) {
      const [ux, uz] = norm2(ball.x - goalSign * (FIELD_W / 2), ball.z); // 공 → 내 쪽
      const side = taker.preferredFoot === 'left' ? 1 : -1;
      taker.x = ball.x + ux * 3.0 + uz * side * 1.5;
      taker.z = ball.z + uz * 3.0 - ux * side * 1.5;
      [taker.faceX, taker.faceZ] = norm2(ball.x - taker.x, ball.z - taker.z);
      setpiece.standX = taker.x; setpiece.standZ = taker.z;
    }
    else if (type === 'corner') placeCornerPlayers(teamBlue, ball.z);
  }
  if (teamBlue) setActive(taker);
  else taker.aiTimer = 40 + Math.floor(Math.random() * 25);

  const label = SETPIECE_LABEL[type] || type;
  setpieceHint.style.display = 'block';
  const K = keyDisp; // 키 설정을 바꿨으면 바뀐 키 이름으로
  let hint = `${teamName(teamBlue)} ${label}${setpiece.indirect ? ' (간접)' : ''}`;
  if (teamBlue) {
    if (type === 'throw') hint += ` — 방향키로 받을 선수 · ${K('KeyS')} 짧게(16m) / ${K('KeyA')} 길게(26m)`;
    else if (type === 'corner') hint += ` — ${K('ArrowLeft')}${K('ArrowRight')} 조준 · ${K('KeyA')} 띄우기 / ${K('KeyS')} 패스 / ${K('KeyD')} 슛`;
    else if (type === 'goalkick') hint += ` — ${['KeyS', 'KeyA', 'KeyW', 'KeyD'].map(K).join('/')}`;
    else if (type === 'freekick') hint += ` — ${K('ArrowLeft')}${K('ArrowRight')} 조준 · ${K('KeyA')} 띄우기 / ${K('KeyS')} 패스 / ${K('KeyD')} 슛`;
    else if (type === 'penalty') hint += ` — 방향키 + ${K('KeyD')}로 슛`;
  }
  if (type === 'penalty') hint = teamBlue ? `방향키 + ${K('KeyD')} 슛` : (userGkInPens() ? `방향키 + ${K('KeyD')} 다이빙` : '');
  setpieceHint.textContent = hint;
  if (type === 'penalty' && !hint) setpieceHint.style.display = 'none';
  if (type === 'corner' || type === 'freekick') pointSetAimAtGoal(teamBlue, type === 'freekick' ? ball : taker);
  setLoft = 0;
  if (!inPens) showMsg(label, 1200);
  // 경기 중 프리킥·코너킥·페널티킥: 심판 휘슬 → 키커가 공을 세팅하는 장면
  if (!fkMode && !inPens && !opts.noIntro && (type === 'freekick' || type === 'corner' || type === 'penalty')) startSpIntro(type, label);
}
