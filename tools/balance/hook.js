// =====================================================================
//  APEX FOOTBALL — 밸런스 측정 훅 (테스트 전용 · 게임은 이 파일을 읽지 않음)
//  run.js가 게임 페이지에 넣어서 씀. 게임 코드는 바꾸지 않고, 전역 함수를 감싸서 횟수만 셈.
//  window.__bal.match()  : CPU 대 CPU 한 경기 (양 팀 모두 AI · 화면 그리기 없이 update만 반복)
//  window.__bal.shots()  : 슛 기계 — 사람 슛(D · 감아차기 · 파워슛)을 거리 · 구석별로 차고 골/선방/빗나감
// =====================================================================
'use strict';
(() => {
  if (window.__bal) return;
  const B = window.__bal = {};
  let auto = false;

  // ----- 사람 조작 끄기: 자동 경기 중엔 아무도 조작하지 않음 (우리 팀 세트피스 키커만 예외) -----
  const ga0 = getActive, sa0 = setActive;
  getActive = function () {
    if (!auto) return ga0();
    if (phase === 'setpiece' && setpiece?.teamBlue && setpiece.taker) return setpiece.taker;
    return null;
  };
  setActive = function (p) { if (!auto) return sa0(p); };
  // 우리 팀 동료 AI는 공을 가졌을 때 판단이 없음(사람이 조작하니까) → 자동 경기에선 상대 팀과 같은 판단(aiCarrier)을 씀
  const tm0 = aiTeammate;
  aiTeammate = function (p) {
    if (auto && !p.sentOff) p.aiTimer = (p.aiTimer || 0) - 1; // 상대 팀 AI(aiOpponent)처럼 판단 대기 시간을 줄임
    if (auto && ball.owner === p && !p.sentOff && p.role !== 'GK' && phase === 'play') { p.currentAction = 'SUPPORT_ATTACK'; aiCarrier(p); return; }
    return tm0(p);
  };

  // ----- 횟수 세기 -----
  let C = null; // 지금 세는 묶음
  const inc = (k, n = 1) => { if (C) C[k] = (C[k] || 0) + n; };
  const wrap = (name, fn) => { const f0 = window[name]; if (typeof f0 !== 'function') return; window[name] = function (...a) { return fn(f0, this, a); }; };
  let inCharge = false, frameTackle = false;
  wrap('checkFouls', (f, t, a) => { inCharge = true; try { return f.apply(t, a); } finally { inCharge = false; } });
  wrap('awardFoul', (f, t, a) => { inc(inCharge ? 'foulCharge' : 'foulTackle'); if (a[4]) inc('yellowAsk'); return f.apply(t, a); });
  wrap('issueCard', (f, t, a) => { inc(a[1] ? 'yellow' : 'red'); return f.apply(t, a); });
  wrap('tryHeading', (f, t, a) => { const cr = ball.pass && ball.pass.kind === 'cross' ? ball.pass.team : null; const r = f.apply(t, a); if (r) { inc('header'); if (cr !== null) inc(a[0].isBlue === cr ? 'crossHeadAtt' : 'crossHeadDef'); } return r; });
  const gkc = B.gkc = { catch: 0, punch: 0 }; // 키퍼 선방: 잡기 · 쳐내기
  wrap('executeSave', (f, t, a) => { const r = f.apply(t, a); const k = ball.holdByGk === a[0] ? 'catch' : 'punch'; gkc[k]++; inc(k === 'catch' ? 'gkCatch' : 'gkPunch'); return r; });
  wrap('gkCatch', (f, t, a) => { const cr = ball.pass && ball.pass.kind === 'cross'; const r = f.apply(t, a); if (cr && ball.holdByGk === a[0]) inc('crossGk'); return r; }); // 크로스를 키퍼가 잡음
  wrap('tackleChance', (f, t, a) => { if (a[2] === 'auto') inc('bodyTry'); return f.apply(t, a); }); // 예전 버전 (몸으로 뺏기 = 확률)
  wrap('bodyDuelWon', (f, t, a) => { inc('bodyTry'); if (C && B.trace) (C.duel ||= []).push(+duelMargin(...a).toFixed(3)); return f.apply(t, a); }); // 새 버전 (몸으로 뺏기 = 공까지 거리)
  wrap('cardYellow', (f, t, a) => { if (C && B.trace) (C.card ||= []).push(+cardPts(...a).toFixed(3)); return f.apply(t, a); });
  // (trace용) 게임 공식과 같은 계산으로 여유 · 점수를 기록 — 기준값을 맞출 때만 씀
  function duelMargin(p, o, front) {
    const D = BODY_DUEL, CF = STAT_FX.carrier;
    const tk = (statMul(p, 'standTackle') + statMul(p, 'marking')) / 2;
    const hold = statMul(o, 'dribbling') * CF.drib + statMul(o, 'balance') * CF.bal + statMul(o, 'agility') * CF.agi;
    const pow = clamp(1 + (strengthOf(p) - strengthOf(o)) * STAT_FX.strength, 0.7, 1.35);
    const shield = Math.hypot(o.vx, o.vz) < 0.06 && Math.hypot(ball.x - p.x, ball.z - p.z) > Math.hypot(o.x - p.x, o.z - p.z);
    const adv = D.base + (tk - hold) * D.skillK + (pow - 1) * D.strK + (front > 0.35 ? D.front : D.side) - (shield ? D.shield : 0);
    return dist2(o, ball) + adv - dist2(p, ball);
  }
  function cardPts(off, vic, behind, slide) {
    const K = CARD;
    return (behind ? K.behind : 0) + (slide ? K.slide : 0) + foulImpact(off, vic) * K.impactK + (statMul(off, 'aggression') - 0.65) * K.aggK;
  }
  onGameEvent = e => { // 게임의 let onGameEvent (window 속성이 아니라서 window.onGameEvent로는 연결 안 됨)
    if (!C) return;
    if (e.type === 'aerial') { inc('aerial'); if (e.won) inc('aerialDef'); }
    else if (e.type === 'pass' && e.kind === 'cross') inc('cross');
    else if (e.type === 'pass_result' && e.kind === 'cross') inc('cross_' + e.result);
    else if (e.type === 'tackle_start') inc('tackleTry');
    else if (e.type === 'tackle_win') { inc('tackleWin'); frameTackle = true; }
    else if (e.type === 'tackle_fail') inc('tackleFail');
    else if (e.type === 'tackle_loose') { inc('tackleLoose'); frameTackle = true; }
  };

  /** 한 프레임 진행 + 관찰로 세기 (뺏기 · 블록 · 첫 터치 튐 · 세트피스) */
  let prevBlocked = false, prevSp = null, wasLoose = false;
  const heavy = new Map();
  function step() {
    const o0 = ball.owner, kc0 = kickCooldown;
    frameTackle = false;
    snapPrev(); update();
    const o1 = ball.owner;
    if (o0 && o1 && o0 !== o1 && o0.isBlue !== o1.isBlue) inc(frameTackle ? 'stealTackle' : 'stealBody');
    if (o0 && !o1 && phase === 'play' && kickCooldown <= kc0 && !ball.holdByGk && !ball.lastShot && !ball.pass) inc('dribLose');
    if (ball.blockedShot && !prevBlocked) inc('block');
    prevBlocked = !!ball.blockedShot;
    if (setpiece && setpiece !== prevSp) inc('sp_' + setpiece.type);
    prevSp = setpiece;
    const L = phase === 'play' && !ball.owner && !ball.holdByGk && !ball.pass && !ball.lastShot && ball.y < 1.2;
    if (L) { inc('looseF'); if (!wasLoose) inc('loose'); } wasLoose = L;
    for (const p of teamA.concat(teamB)) { if (heavy.has(p) && heavy.get(p) !== p.heavyKph) inc('heavyTouch'); heavy.set(p, p.heavyKph); }
  }

  /** CPU 대 CPU 한 경기. 같은 조건: 우리 팀 = 계정 구단, 상대 = opp 구단(친선) · 4-3-3 */
  B.match = (o = {}) => {
    globalThis.__skipPreMatch = true;
    apcOpp = null;
    userSetup.oppColorId = o.opp || 'red';
    userSetup.cpuFormation = o.form || '4-3-3';
    menuRoot?.classList.remove('show');
    resetMatch();
    activeIdx = -1;
    auto = true;
    C = {};
    heavy.clear(); prevBlocked = false; prevSp = null; wasLoose = false;
    let frames = 0, stuck = 0, last = '', err = null;
    const max = o.maxFrames || 40000;
    try {
      while (frames < max && phase !== 'ended') {
        frames++;
        if (phase === 'halftime') { startSecondHalf(); continue; }
        if (phase === 'et_offer') { endMatch(); break; }
        if (phase === last && phase === 'setpiece' && setpiece?.teamBlue) stuck++; else stuck = 0;
        last = phase;
        if (stuck > 45) { // 우리 팀 세트피스: 사람이 누를 차례 → 자동으로 처리
          stuck = 0;
          const tp = setpiece.type;
          releaseAction(tp === 'penalty' || tp === 'goalkick' ? 'shoot' : 'ground', 0.55);
        }
        step();
      }
    } catch (e) { err = String(e.stack || e).slice(0, 400); }
    auto = false;
    const R = { frames, phase, score: [...score], shots: [...stats.shots], sot: [...stats.shotsOnTarget], passes: [...stats.passes], fouls: [...stats.fouls], yellows: [...stats.yellows], reds: [...stats.reds], ev: C, err };
    C = null;
    return R;
  };

  /** 슛 기계: 우리 ST가 상대 골문 앞 d m에서 사람처럼 슛 (상대 키퍼만 남김)
   *  kind: 'shoot'(D) · 'finesse'(Z+D) · 'power'(F+D, 게이지 t) · aim: 'up' · 'down' · 'center'
   *  o.fin: 슈터 골 결정력 · 중거리 슛 · 커브를 이 값으로 (없으면 그대로) · o.pw: D 누른 정도 · o.t: 파워슛 게이지 위치 */
  B.shots = (kind, aim, d, n, o = {}) => {
    const sh = teamA.find(p => p.role === 'ST') || teamA[9], gk = teamB.find(p => p.role === 'GK');
    const s0 = { ...sh.customStats };
    if (o.fin != null) { for (const k of ['finishing', 'longShots', 'curve']) sh.customStats[k] = o.fin; statCenterCache = null; }
    const R = { goal: 0, save: 0, miss: 0, block: 0, n: 0, zs: [] }; const c0 = { ...B.gkc };
    for (let t = 0; t < n; t++) {
      phase = 'play'; setpiece = null; spIntro = null; pendingGoalKick = null; inPens = false; half = 1; fkCam = null; pshot = null; charge.action = null; directKick = false;
      for (const p of allPlayers()) { if (p !== sh && p !== gk) { p.x = -52 + (p.num % 5); p.z = (p.num % 7) * 5 - 15; p.vx = p.vz = 0; } p.stamina = 100; p.dive = 0; p.gs = null; p.jumpY = 0; p.penDive = null; }
      for (const k in keys) keys[k] = false;
      const ang = (Math.random() - 0.5) * 0.5;
      const place = () => { sh.x = FIELD_W / 2 - d * Math.cos(ang); sh.z = d * Math.sin(ang); sh.vx = sh.vz = 0; [sh.faceX, sh.faceZ] = norm2(FIELD_W / 2 - sh.x, -sh.z); ball.owner = sh; ball.holdByGk = null; ball.x = sh.x + 0.5 * sh.faceX; ball.z = sh.z + 0.5 * sh.faceZ; ball.y = BALL_R; ball.vx = ball.vy = ball.vz = 0; ball.lastShot = false; ball.pass = null; ball.blockedShot = false; };
      gk.x = FIELD_W / 2 - 1; gk.z = 0; gk.vx = gk.vz = 0;
      place();
      for (let i = 0; i < 90; i++) { place(); snapPrev(); update(); } // 키퍼가 자리 잡을 시간
      phase = 'play'; kickCooldown = 0; sa0(sh);
      if (aim === 'up') keys.ArrowUp = true; else if (aim === 'down') keys.ArrowDown = true;
      const s0a = score[0];
      if (kind === 'finesse') releaseAction('finesse', o.pw ?? 0.5);
      else if (kind === 'power') { pshot = { t: o.t ?? 0.56, hold: o.hold ?? 0.35, p: sh, fx: sh.faceX, fz: sh.faceZ }; firePowerShot(); }
      else releaseAction('shoot', o.pw ?? 0.45);
      for (const k in keys) keys[k] = false;
      // 골라인 도착 예측 (유효 슛 여부)
      const b = { ...ball }; let line = null;
      for (let i = 0; i < 240; i++) { stepBallPhysics(b); if (b.x >= FIELD_W / 2) { line = { z: b.z, y: b.y }; break; } }
      if (line) R.zs.push(+line.z.toFixed(2));
      let res = 'miss';
      const sot0 = stats.shotsOnTarget[0];
      for (let i = 0; i < 240; i++) {
        snapPrev(); update();
        if (score[0] > s0a) { res = 'goal'; break; }
        if (stats.shotsOnTarget[0] > sot0) { res = 'save'; break; }
        if (ball.blockedShot) { res = 'block'; break; }
        if (Math.abs(ball.x) > FIELD_W / 2 + 0.3 || phase !== 'play') break;
        if (!ball.lastShot && !ball.owner) break;
      }
      score[0] = s0a; R[res]++; R.n++;
    }
    sh.customStats = s0; statCenterCache = null; phase = 'play';
    R.catch = B.gkc.catch - c0.catch; R.punch = B.gkc.punch - c0.punch;
    return R;
  };
})();
