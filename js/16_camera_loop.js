// APEX FOOTBALL — 16_camera_loop.js
// 카메라 · 렌더 동기화 · 메인 업데이트(1/60초)
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 카메라 =====
/** 진영: 후반(연장 후반 포함)엔 중계 카메라가 경기장 반대편으로 → 화면에서 두 팀 공격 방향이 바뀜 (방향키도 화면 기준으로) */
function camSideNow() { return (half === 2 || half === 4) && !inPens && !fkMode ? -1 : 1; }
/** 카메라가 긴 쪽 관중석 안쪽/뒤로 가면 그쪽 관중석을 투명하게 → 반대로 멀어지면 다시 보이게 */
function updateStandFade(frameDt) {
  const cz = camera.position.z, lim = FIELD_H / 2 + 11;
  // 벤치: 먼 쪽 터치라인 근처 스로인이거나 카메라가 벤치 쪽(터치라인 밖)에 있으면 흐리게 → 시야를 가리지 않음
  const thr = phase === 'setpiece' && setpiece?.type === 'throw' && setpiece.z < 0 ? setpiece : null;
  for (const g of benches) {
    const near = (cz < -FIELD_H / 2 && Math.abs(camera.position.x - g.position.x) < 4.5 + BENCH_FADE.camRange) || (thr && Math.abs(thr.x - g.position.x) < BENCH_FADE.throwRange);
    const want = near ? BENCH_FADE.op : 1;
    const k = 1 - Math.pow(1 - 0.18, frameDt * 60);
    let op = g.userData.op + (want - g.userData.op) * k;
    if (Math.abs(op - want) < 0.01) op = want;
    if (op === g.userData.op) continue;
    g.userData.op = op;
    for (const o of g.children) {
      const m = o.material, base = o.userData.baseOp ?? 1, tr = base * op < 0.999;
      if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
      m.opacity = base * op;
      m.depthWrite = !tr;
    }
  }
  for (const [g, zs] of [['far', -1], ['near', 1]]) {
    const G = standGroups[g];
    const want = zs * cz > lim ? 0 : 1;
    const k = 1 - Math.pow(1 - 0.12, frameDt * 60);
    let op = G.userData.op + (want - G.userData.op) * k;
    if (Math.abs(op - want) < 0.01) op = want;
    if (op === G.userData.op && G.userData.done) continue;
    G.userData.op = op;
    G.userData.done = op === want;
    G.visible = op > 0.01;
    G.traverse(o => {
      if (!o.material) return;
      const m = o.material, tr = op < 0.999;
      if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
      m.opacity = op;
      m.depthWrite = !tr;
    });
  }
}
const _look = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const camLook = new THREE.Vector3(0, 0.5, 0);
/** 카메라가 관중석 계단/벽 속으로 들어가지 않게 높이를 올림 */
function keepCamInBowl(v) {
  const overZ = Math.abs(v.z) - (FIELD_H / 2 + 6.5);
  const overX = Math.abs(v.x) - (FIELD_W / 2 + 7.5);
  const over = Math.max(overZ, overX);
  if (over > 0) v.y = Math.max(v.y, over > 11 ? 14 : 2 + over * 0.8);
  return v;
}
let renderFrameNo = 0;
function updateCamera(frameDt) {
  renderFrameNo++;
  if (pack3d) { updatePack3d(); return; } // BS 선수팩 개봉: 터널 입장 장면
  const k = a => 1 - Math.pow(1 - a, frameDt * 60); // 프레임레이트 무관 보간
  camZoom = lerp(camZoom, pshot ? 1 : 0, k(pshot ? 0.06 : 0.1));
  const fov = 50 - camZoom * 5; // 아주 살짝 줌인
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (phase === 'sp_intro' && spIntro) {
    const S = spIntro;
    if (S.t <= 55) {
      // 심판 클로즈업: 휘슬
      const fy = referee.mesh.rotation.y, fx = Math.sin(fy), fz = Math.cos(fy);
      _camTarget.set(referee.x + fx * 3.4 + fz * 1.2, 1.75, referee.z + fz * 3.4 - fx * 1.2);
      _look.set(referee.x, 1.6, referee.z);
    } else {
      // 공 세팅: 키커를 옆에서
      const p = S.taker;
      const [dx, dz] = norm2(S.spot.x - p.x || 1, S.spot.z - p.z || 0.01);
      _camTarget.set(S.spot.x - dz * 5.2 - dx * 2, 2.1, S.spot.z + dx * 5.2 - dz * 2);
      _look.set(lerp(p.x, S.spot.x, 0.5), 0.9, lerp(p.z, S.spot.z, 0.5));
    }
    if (S.t === 1 || S.t === 56) { camera.position.copy(keepCamInBowl(_camTarget)); camLook.copy(_look); }
    camera.position.lerp(keepCamInBowl(_camTarget), k(0.08));
    camLook.lerp(_look, k(0.12));
    camera.lookAt(camLook);
    return;
  }
  if (phase === 'prematch' && pre) {
    const st = pre.stage;
    if (st === 'lineup') { const a = performance.now() / 9000; _camTarget.set(Math.sin(a) * 62, 30, Math.cos(a) * 48); _look.set(0, 2, 0); }
    else if (st === 'walk') {
      // 지미집: 터널 위 높은 곳에서 내려다보다가, 선수들을 따라 천천히 내려오며 정면으로 돌아 들어감
      let lz = -FIELD_H / 2 - 6; for (const p of teamA) lz = Math.max(lz, p.z);
      const u = Math.min(1, pre.t / 560), e = u * u * (3 - 2 * u);
      _camTarget.set(lerp(-13, 7, e), lerp(15, 3.3, e), lerp(-24, LINE_Z + 11, e));
      _look.set(lerp(0, 1, e), 1.3, Math.min(LINE_Z, lz - 2));
    }
    else if (st === 'shake') {
      // 레일 카메라: 악수하는 줄을 따라 옆으로 천천히 이동
      const u = Math.min(1, pre.t / 420);
      const x = lerp(12, -17, u);
      _camTarget.set(x, 2.5 + Math.sin(u * Math.PI) * 0.6, LINE_Z + 7.2);
      _look.set(x - 2.5, 1.35, LINE_Z);
    }
    else {
      // 드론: 선수들이 흩어지는 동안 천천히 위로 솟으며 경기장을 한 바퀴
      const a = 0.4 + pre.t / 520;
      _camTarget.set(Math.sin(a) * 26, Math.min(26, 8 + pre.t * 0.05), 14 + Math.cos(a) * 22);
      _look.set(0, 0, 0);
    }
    if (pre.t === 1 && st === 'lineup') { camera.position.copy(_camTarget); camLook.copy(_look); }
    camera.position.lerp(keepCamInBowl(_camTarget), k(st === 'lineup' ? 0.02 : 0.03));
    camLook.lerp(_look, k(0.05));
    camera.lookAt(camLook);
    return;
  }
  if (phase === 'replay' && replay) {
    let side = replayGoalSide;
    const gx = side * (FIELD_W / 2);
    const ang = replay.passes[replay.pass].angle;
    const [dx, dz] = norm2(gx - ball.x, -ball.z);
    if (ang === 'tv') { const cs = camSideNow(); _camTarget.set(ball.x - 2 * cs, 10, ball.z + 17 * cs); _look.set(ball.x, 0.5, ball.z); }
    else if (ang === 'reverse') { _camTarget.set(ball.x + side * 3, 9, Math.max(ball.z - 15, -FIELD_H / 2 - 4)); _look.set(ball.x, 0.5, ball.z); }
    else if (ang === 'high') { _camTarget.set(ball.x - side * 6, 26, ball.z + 6); _look.set(ball.x, 0, ball.z); }
    else if (ang === 'shooter') { _camTarget.set(ball.x - dx * 8 - dz * 2, 3.4, ball.z - dz * 8 + dx * 2); _look.set(ball.x + dx * 6, 1, ball.z + dz * 6); }
    else if (ang === 'goal') { _camTarget.set(gx + side * 6, 5.2, ball.z >= 0 ? -3.5 : 3.5); _look.set(ball.x, ball.y * 0.6, ball.z); }
    else if (ang === 'gkview') {
      // 골문 안 키퍼 머리 뒤에서 키커를 바라봄 (키퍼에 가리지 않게 살짝 위·옆)
      // 공이 향한 쪽 골문 안쪽 모서리, 키퍼 허리 높이(1m)에서 키커를 바라봄
      const cz = (replay.cornerZ || 1) * (GOAL_W / 2 - 0.25);
      _camTarget.set(gx + side * (GOAL_D - 0.25), 1.35, cz); // 키퍼 가슴 높이
      const lk = side * (FIELD_W / 2 - PEN_SPOT);
      _look.set(lerp(lk, ball.x, 0.35), 0.85, ball.z * 0.35);
    }
    else if (ang === 'side45') {
      // 골대 옆 대각선 앞쪽, 조금 높은 곳: 키커·공·키퍼·골문이 한 화면에 겹치지 않고 보임
      const sz = (ball.z >= 0 ? 1 : -1);
      _camTarget.set(gx - side * 7.5, 3.4, sz * 10);
      _look.set(lerp(ball.x, gx, 0.35), 1.0, ball.z * 0.5);
    }
    else { _camTarget.set(gx + side * (GOAL_D - 0.4), 1.7, 0); _look.set(ball.x, ball.y, ball.z); }
    keepCamInBowl(_camTarget);
    if (snapReplayCam) { camera.position.copy(_camTarget); camLook.copy(_look); snapReplayCam = false; }
    camera.position.lerp(_camTarget, k(0.18));
    camLook.lerp(_look, k(0.25));
    camera.lookAt(camLook);
    return;
  }
  if (phase === 'goal_pause' && replayMode === 'live') {
    // 골 직후: 득점한 선수 쪽으로 다가가는 중계 카메라
    const sc = lastToucher && !lastToucher.sentOff ? lastToucher : ball;
    _camTarget.set(sc.x - replayGoalSide * 6, 4.5, sc.z + 9 * camSideNow());
    _look.set(sc.x, 1.2, sc.z);
    camera.position.lerp(keepCamInBowl(_camTarget), k(0.06));
    camLook.lerp(_look, k(0.1));
    camera.lookAt(camLook);
    return;
  }
  if (phase === 'pen_celebrate' && celeb) {
    const g = celeb.gk;
    let cx = 0, cz = 0;
    for (const m of celeb.mates) { cx += m.x; cz += m.z; }
    cx /= Math.max(1, celeb.mates.length); cz /= Math.max(1, celeb.mates.length);
    const [ax, az] = norm2(g.x - cx, g.z - cz);   // 동료들 → 주인공 방향
    const far = Math.hypot(g.x - cx, g.z - cz);
    const mx = lerp(g.x, cx, 0.5), mz = lerp(g.z, cz, 0.5);
    if (celeb.t < 175) {
      // ① 경기장 옆 높은 곳에서 넓게: 주인공과 달려오는 동료들이 한 화면에
      const sideZ = g.z >= 0 ? 1 : -1;
      _camTarget.set(mx - ax * 5, 20.5, mz + sideZ * 22.5);
      _look.set(mx, 0, mz);
    } else if (celeb.t < 250) {
      // ② 주인공 정면 클로즈업 (가슴 높이) — 뒤로 동료들이 달려 들어옴
      _camTarget.set(g.x - ax * 3.2 + az * 0.8, 1.6, g.z - az * 3.2 - ax * 0.8);
      _look.set(g.x, 1.35 + (g.jumpY || 0), g.z);
    } else {
      // ③ 껴안는 무리 가까이, 천천히 돌며
      // 지금 카메라가 있는 방향에서 그대로 이어 돌기 시작 (무리를 가로질러 들어가지 않게)
      if (celeb.orbitA0 === undefined) celeb.orbitA0 = Math.atan2(camera.position.z - g.z, camera.position.x - g.x) - 250 / 130;
      const a = celeb.orbitA0 + celeb.t / 130;
      // 거리·높이 고정: 헹가래 때 카메라가 들어갔다 나오지 않음
      _camTarget.set(g.x + Math.cos(a) * 4.3, 2.0, g.z + Math.sin(a) * 4.3);
      _look.set(g.x, 1.35 + (g.jumpY || 0) * 0.25, g.z);
    }
    if (celeb.t === 1) { camera.position.copy(keepCamInBowl(_camTarget)); camLook.copy(_look); }
    // 컷 전환은 끊지 않고 천천히 미끄러지듯 이동 (전환 직후 약 1.2초 동안 느리게)
    const sinceCut = celeb.t < 175 ? celeb.t : celeb.t < 250 ? celeb.t - 175 : celeb.t - 250;
    const glide = celeb.t > 1 && sinceCut < 70;
    camera.position.lerp(keepCamInBowl(_camTarget), k(glide ? 0.035 : 0.07));
    if (celeb.t >= 175) {
      // 클로즈업 이후엔 주인공에게 일정 거리 이상 다가가지 않음
      const dx = camera.position.x - g.x, dz = camera.position.z - g.z, d = Math.hypot(dx, dz);
      const minD = celeb.t >= 250 ? 3.9 : 3.0;
      if (d < minD && d > 0.01) { camera.position.x = g.x + dx / d * minD; camera.position.z = g.z + dz / d * minD; }
    }
    camLook.lerp(_look, k(glide ? 0.06 : 0.1));
    camera.lookAt(camLook);
    return;
  }
  // 승부차기: 차고 난 뒤 · 골이 들어가도 같은 화면 유지
  if (inPens && penCam && (phase === 'play' || phase === 'goal_pause')) {
    const gs = penCam.gs;
    _camTarget.set(penCam.x - gs * 11, 3.5, 0); // 골문 정중앙 뒤에서 똑바로
    _look.set(gs * FIELD_W / 2 - gs * 4, 0.9, 0);
    camera.position.lerp(keepCamInBowl(_camTarget), k(0.12));
    camLook.lerp(_look, k(0.15));
    camera.lookAt(camLook);
    return;
  }
  if (phase === 'goal_pause' && replayMode) {
    const side = replayGoalSide;
    const gx = side * (FIELD_W / 2);
    if (replayMode === 'fp') {
      _camTarget.set(ball.x - side * 5, ball.y + 1.2, ball.z + 1);
      _look.set(gx + side * 2, 1.2, 0);
    } else if (replayMode === 'side') {
      _camTarget.set(gx - side * 8, 4, ball.z + 14);
      _look.set(ball.x, ball.y, ball.z);
    } else if (replayMode === 'gk') {
      _camTarget.set(gx + side * (GOAL_D - 0.4), 1.6, 0.5);
      _look.set(ball.x - side * 6, 1, ball.z);
    } else {
      const kicker = lastToucher;
      _camTarget.set((kicker ? kicker.x : ball.x - side * 12) - side * 2.5, 1.6, (kicker ? kicker.z : 0) + 2);
      _look.set(gx, 1.2, 0);
    }
    camera.position.lerp(keepCamInBowl(_camTarget), k(0.1));
    camLook.lerp(_look, k(0.15));
    camera.lookAt(camLook);
    return;
  }
  if (phase === 'setpiece' && setpiece?.cut && setpiece.taker) {
    const gs = setpiece.teamBlue ? 1 : -1;
    const tk = setpiece.taker;
    _camTarget.set(setpiece.x + gs * 2.5, 1.9, setpiece.z - gs * 5.2);
    _look.set(tk.x, 0.9, tk.z);
    camera.position.lerp(keepCamInBowl(_camTarget), k(0.08));
    camLook.lerp(_look, k(0.12));
    camera.lookAt(camLook);
    return;
  }
  if (fkCam && (phase === 'play' || phase === 'goal_pause' || phase === 'fk_wait')) {
    fkCam.t++;
    // 리그: 공이 누구·무엇에 맞거나(벽·키퍼·골대) 방향이 꺾이면, 또는 잡히면 바로 중계 카메라로
    if (!fkMode && phase === 'play') {
      const h = Math.hypot(ball.vx, ball.vz);
      if (!fkCam.dir && h > 0.05) fkCam.dir = [ball.vx / h, ball.vz / h, h];
      const turned = fkCam.dir && h > 0.03 && (ball.vx * fkCam.dir[0] + ball.vz * fkCam.dir[1]) / h < 0.8;
      const slowed = fkCam.dir && h < fkCam.dir[2] * 0.45 && ball.y > BALL_R + 0.05; // 공중에서 갑자기 느려짐 = 어딘가 맞음
      if (fkCam.dir) fkCam.dir[2] = Math.max(h, fkCam.dir[2] * 0.97);
      const touched = lastToucher && fkCam.kicker && lastToucher !== fkCam.kicker;
      if (fkCam.t > 210 || ball.owner || ball.holdByGk || ball.blockedShot || touched || turned || slowed) fkCam = null;
    }
    if (!fkCam) { /* 아래 기본 카메라로 */ }
    else if (fkCam) {
      camera.position.lerp(keepCamInBowl(fkCam.pos), k(0.2));
      camLook.lerp(fkCam.look, k(0.2));
      camera.lookAt(camLook);
      return;
    }
  }
  if (phase === 'setpiece' && setpiece && (setpiece.type === 'corner' || setpiece.type === 'freekick' || setpiece.type === 'penalty') && setpiece.taker) {
    const goalSign = setpiece.teamBlue ? 1 : -1;
    const goalX = goalSign * (FIELD_W / 2);
    const [bx, bz] = norm2(ball.x - goalX, ball.z);
    const pen = setpiece.type === 'penalty';
    if (pen) {
      const bx = inPens && penCam ? penCam.x : ball.x, bz = inPens && penCam ? penCam.z : ball.z;
      _camTarget.set(bx - goalSign * 11, 3.5, 0); // 골문 정중앙 뒤에서 똑바로
      _look.set(goalX - goalSign * 4, 0.9, 0);
      camera.position.lerp(keepCamInBowl(_camTarget), k(0.12));
      camLook.lerp(_look, k(0.15));
      camera.lookAt(camLook);
      return;
    }
    const back = pen ? 7 : setpiece.type === 'corner' ? 11.5 : 13.5;
    const camH = pen ? 2.6 : setpiece.type === 'corner' ? 3.6 : 3.9;
    _camTarget.set(ball.x + bx * back, camH, ball.z + bz * back);
    _look.set(lerp(ball.x, goalX, pen ? 0.9 : 0.62), 1.3, lerp(ball.z, 0, pen ? 1 : 0.45));
    camera.position.lerp(keepCamInBowl(_camTarget), k(0.1));
    camLook.lerp(_look, k(0.12));
    camera.lookAt(camLook);
    return;
  }
  if (inMenus()) {
    const a = performance.now() / 14000;
    // 로비에서는 배경 선수를 따라감 (시작 자리에 있으면 예전과 같은 화면)
    const st = phase === 'menu' && lobby.star ? lobby.star : null;
    if (st && lobby.tp) {
      // 3인칭: 선수 뒤 조금 위에서 골대 쪽을 봄 (선수 등 · 어깨가 보임). 골대 방향을 따라 부드럽게 돔
      const T = LOBBY.tp, [fx, fz] = lobbyFwd(st);
      _camTarget.set(st.x - fx * T.back, T.h, st.z - fz * T.back);
      _look.set(st.x + fx * T.ahead, T.lookH, st.z + fz * T.ahead);
      camera.position.lerp(keepCamInBowl(_camTarget), k(T.follow));
      camLook.lerp(_look, k(T.turn));
      camera.lookAt(camLook);
      return;
    }
    // 기본 로비 화면: 시작 자리의 선수를 예전과 같은 각도로 비춤 (선수가 움직이면 따라감)
    const bx = st ? st.x : -3.5, bz = st ? st.z : 0.8;
    _camTarget.set(bx - 12.5 + Math.sin(a) * 4, 10.5, bz + 14.2 + Math.cos(a) * 3);
    _look.set(bx - 1, 0.4, bz - 0.3);
    camera.position.lerp(_camTarget, k(st ? 0.04 : 0.03));
    camLook.lerp(_look, k(st ? 0.06 : 0.05));
    camera.lookAt(camLook);
    return;
  }
  // 방송 카메라: 공을 따라가되 공격 방향으로 살짝 앞을 비춤
  //  · 따라갈 지점을 부드럽게(스프링) 움직이고 카메라는 그 지점에서 항상 같은 각도로 → 패스할 때 화면이 휙휙 돌지 않음
  const carrier = ball.owner || ball.holdByGk;
  const dt = Math.min(0.05, frameDt);
  const fresh = camF.f !== renderFrameNo - 1; // 다른 카메라에서 막 넘어옴
  camF.f = renderFrameNo;
  const wantLead = carrier ? (carrier.isBlue ? 4 : -4) : clamp(ball.vx * 6, -4, 4);
  const focus = ctMode && CT_STEPS[ct.step]?.id === 'move' && ct.me ? ct.me : ball; // 조작 튜토리얼 이동 단계(공 없음)는 선수를 따라감
  const tx = clamp(focus.x, -FIELD_W / 2 + 6, FIELD_W / 2 - 6);
  const tz = clamp(focus.z * 0.85, -FIELD_H / 2 + 1, FIELD_H / 2 - 1); // 옆(위아래) 이동은 조금 덜 따라감
  if (fresh && !camF.init) { camF.x = tx; camF.z = tz; camF.lead = wantLead; camF.vx = camF.vz = camF.vl = 0; camF.init = true; }
  camF.lead = sdamp(camF.lead, wantLead, camF, 'vl', 1.2, dt);
  camF.x = sdamp(camF.x, tx, camF, 'vx', 0.5, dt);
  camF.z = sdamp(camF.z, tz, camF, 'vz', 0.75, dt);
  const fx = clamp(camF.x + camF.lead, -FIELD_W / 2 + 6, FIELD_W / 2 - 6), fz = camF.z;
  const cs = camSideNow();
  _camTarget.set(fx - 2 * cs, 22, fz + 26 * cs);
  _look.set(fx, 0.5, fz);
  // 위치와 바라보는 점을 같은 비율로 움직여 각도가 흔들리지 않게 (다른 화면에서 넘어올 땐 천천히)
  const r = fresh ? 0.05 : Math.max(0.05, camF.blend = Math.min(0.35, (camF.blend || 0.05) + 0.004));
  if (fresh) camF.blend = 0.05;
  camera.position.lerp(keepCamInBowl(_camTarget), k(r));
  camLook.lerp(_look, k(r));
  camera.lookAt(camLook);
}
/** 스프링처럼 부드럽게 목표를 따라감 (속도까지 이어져서 갑자기 꺾이지 않음) */
function sdamp(cur, target, o, key, T, dt) {
  const w = 2 / T, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const ch = cur - target, tmp = ((o[key] || 0) + w * ch) * dt;
  o[key] = ((o[key] || 0) - w * tmp) * e;
  return target + (ch + tmp) * e;
}
const camF = { x: 0, z: 0, lead: 0, vx: 0, vz: 0, vl: 0, f: -9, init: false, blend: 0.05 };

// ===== 렌더 동기화 =====
function previewSetpieceTrajectory(from) {
  const action = charge.action || (setpiece?.type === 'freekick' ? 'shoot' : 'lob');
  const power = charge.action ? charge.power : 0.6;
  const kp = setpieceKickParams(from, action, power, true);
  const [dx, dz] = norm2(kp.tx - ball.x, kp.tz - ball.z);
  const st = makeLaunch(ball.x, ball.z, BALL_R + kp.lift, dx, dz, kp.spd, kp.vy, kp.spin);
  const arr = trajGeo.attributes.position.array;
  let n = 0;
  let landX = st.x, landZ = st.z;
  let wasAir = false;
  for (; n < TRAJ_N; n++) {
    arr[n * 3] = st.x;
    arr[n * 3 + 1] = Math.max(0.08, st.y);
    arr[n * 3 + 2] = st.z;
    stepBallPhysics(st);
    const air = st.y > BALL_R + 0.02;
    if (wasAir && !air) { landX = st.x; landZ = st.z; n++; break; }
    if (air) wasAir = true;
    landX = st.x; landZ = st.z;
    if (!wasAir && n > 50) break;              // 땅볼은 50프레임만
    if (Math.abs(st.x) > FIELD_W / 2 + 3 || Math.abs(st.z) > FIELD_H / 2 + 3) { n++; break; }
  }
  trajGeo.setDrawRange(0, n);
  trajGeo.attributes.position.needsUpdate = true;
  trajGeo.computeBoundingSphere();
  kickGuide.computeLineDistances();
  kickAimRing.position.set(landX, 0.06, landZ);
  setKickCone(ball.x, ball.z, dx, dz, 5, 0.18);
}

let showAllTags = false;
// 화면 보간: 시뮬레이션은 1/60초 단위로 띄엄띄엄 진행(게임 속도 80%·프리킥 68% 등)되므로
// 그리는 프레임에서는 직전 스텝과 현재 스텝 사이를 부드럽게 이어 덜덜거림을 없앰
let rAlpha = 1;
function snapPrev() {
  for (const p of allPlayers()) { p.px = p.x; p.pz = p.z; }
  ball.px = ball.x; ball.py = ball.y; ball.pz = ball.z;
}
function ix(o, k, pk) { // 크게 순간이동한 경우엔 보간하지 않음
  const a = o[pk];
  if (a === undefined || Math.abs(o[k] - a) > 3) return o[k];
  return a + (o[k] - a) * rAlpha;
}
function syncMeshes() {
  updateNets();
  const gauge = charge.power;
  const active = getActive();
  for (const p of allPlayers()) {
    if (p.sentOff) { p.mesh.visible = false; continue; }
    p.mesh.position.set(ix(p, 'x', 'px'), 0, ix(p, 'z', 'pz'));
    if (Math.hypot(p.faceX, p.faceZ) > 0.1) p.mesh.rotation.y = Math.atan2(p.faceX, p.faceZ) + (phase === 'replay' ? 0 : p.kickYaw || 0); // + 슛할 때 몸 돌림 (SHOT_BODY)
    p.mesh.userData.ring.visible = p === active && phase !== 'prematch' && phase !== 'sp_intro';
    // 이름표: 기본은 내가 조작하는 선수만 (N키로 전체 표시 토글), 리플레이·세리머니 때는 모두 숨김
    const spr = p.mesh.userData.sprite;
    const cine = phase === 'replay' || phase === 'pen_celebrate' || phase === 'ended' || phase === 'prematch' || phase === 'sp_intro';
    const spKicker = ((phase === 'setpiece' && (setpiece?.type === 'freekick' || setpiece?.type === 'corner') && setpiece.teamBlue) || fkRun) ? (setpiece?.taker || fkRun?.p) : null; // 프리킥 · 코너킥 키커: 이름표 + 게이지 보임
    const lobCh = !!(phase === 'menu' && p === lobby.star && lobby.ch); // 로비 슛 게이지 (true/false로 — visible에 null이 들어가면 three.js가 그려 버림)
    spr.visible = !cine && (!(phase === 'menu' && lobby.tp) || lobCh) && (p === active || p === spKicker || showAllTags); // 로비 3인칭에선 이름표 숨김 (슛 게이지 모을 땐 보임)
    if (spr.visible) {
      const sc = p === active ? 1 : 0.72;
      spr.scale.set(2.18 * sc, 0.9 * sc, 1);
      spr.material.opacity = p === active ? 1 : 0.6;
    }
    const mine = p === active || p === spKicker;
    updatePlayerGauge(p, lobCh ? lobby.ch.power : mine ? gauge : 0, lobCh ? true : mine && !!charge.action);
    animatePlayer(p);
  }
  referee.mesh.position.set(referee.x, 0, referee.z);
  if (Math.hypot(referee.vx, referee.vz) > 0.01) referee.mesh.rotation.y = Math.atan2(referee.vx, referee.vz);
  animatePlayer(referee);

  // 공: 위치 + 굴러가는 회전
  const bxr = ix(ball, 'x', 'px'), byr = ix(ball, 'y', 'py'), bzr = ix(ball, 'z', 'pz');
  const prev = ballMesh.userData.prev || { x: bxr, z: bzr };
  const mx = bxr - prev.x, mz = bzr - prev.z;
  const moved = Math.hypot(mx, mz);
  if (moved > 1e-4 && moved < 3) {
    _axis.set(mz, 0, -mx).normalize();
    _q.setFromAxisAngle(_axis, moved / BALL_R);
    ballMesh.quaternion.premultiply(_q);
  }
  ballMesh.userData.prev = { x: bxr, z: bzr };
  ballMesh.position.set(bxr, byr, bzr);
  ballShadow.position.set(bxr, 0.03, bzr);
  // 손에 든 공: 실제 두 손 사이에 그림
  const carrier = allPlayers().find(p => !p.sentOff && ballInHands(p));
  if (carrier) { const h = updateHandMid(carrier); if (h) { ballMesh.position.set(h.x, h.y, h.z); ballShadow.position.set(h.x, 0.03, h.z); } }
  const h = Math.max(0, byr - BALL_R);
  ballShadow.scale.setScalar(1 + h * 0.18);
  ballShadow.material.opacity = ball.lastShot && !ball.owner ? SHOT_TRAIL.shadow : clamp(0.38 - h * 0.035, 0.1, 0.38); // 슛 중엔 그림자를 진하게
  updateShotTrail(bxr, byr, bzr);

  // 로비: 선수는 3인칭 화면 기준으로 움직이므로 화살표도 실제 움직이는 방향 (경기용 getInputDir은 경기장 기준이라 어긋났음)
  const [inX, inZ] = phase === 'menu' ? (lobby.dir && lobbyCtlOn() ? lobby.dir : [0, 0]) : getInputDir();
  const penUser = phase === 'setpiece' && setpiece?.type === 'penalty' && setpiece.teamBlue && setpiece.taker === active && !setpiece.cut;
  penAim.visible = !!penUser;
  if (penUser) {
    const gs = 1;
    const gx = gs * FIELD_W / 2;
    penAim.position.set(gx - 0.05, Math.min(Math.max(0.3, penHeight(penRun ? penRun.power : charge.action ? charge.power : 0)), GOAL_H + 1.2), penRun ? penRun.aimZ : penAimZ); // 아래에서 시작해 게이지만큼 올라감, 차는 동안엔 정한 높이에 고정
    penAim.rotation.set(0, -Math.PI / 2, 0);
  }
  const aimedSet = phase === 'setpiece' && (setpiece?.type === 'corner' || setpiece?.type === 'freekick') && setpiece.taker === active && setpiece.teamBlue;
  const showArrow = active && !active.sentOff && (inX || inZ || aimedSet || penUser) && phase !== 'kickoff';
  dirArrow.visible = !!showArrow;
  if (showArrow) {
    let ax = aimedSet ? setAimX : inX;
    let az = aimedSet ? setAimZ : inZ;
    let px = active.x, pz = active.z;
    if (penUser) {
      // 페널티: 공 밑에서 조준점(골문) 쪽을 가리킴 — ←→ 누르는 방향과 같이 움직임
      [ax, az] = norm2(FIELD_W / 2 - ball.x, penAimZ - ball.z);
      px = ball.x; pz = ball.z;
    }
    dirArrow.position.set(px, 0, pz);
    dirArrow.rotation.y = Math.atan2(ax, az);
  }

  const showGuide = aimedSet && !(fkPassInPlay() && FK_PASS_OF[charge.action]); // 프리킥 패스를 모으는 중엔 프리킥 궤적 안 보임 (인플레이 패스처럼)
  kickGuide.visible = !!showGuide;
  kickAimRing.visible = !!showGuide;
  kickCone.visible = !!showGuide;
  if (showGuide) previewSetpieceTrajectory(setpiece.taker);
  syncSetpieceUi();
}

const debugLines = [];
const mmCanvas = $('minimap');
const mmCtx = mmCanvas && mmCanvas.getContext ? mmCanvas.getContext('2d') : null;
function drawMinimap() {
  if (!mmCtx || inMenus()) return;
  const W = mmCanvas.width, H = mmCanvas.height;
  const pad = 6;
  const sx = (W - pad * 2) / FIELD_W, sz = (H - pad * 2) / FIELD_H;
  const cs = camSideNow(); // 후반엔 화면과 같게 뒤집어서
  const X = x => pad + (cs * x + FIELD_W / 2) * sx;
  const Z = z => pad + (cs * z + FIELD_H / 2) * sz;
  const X0 = x => pad + (x + FIELD_W / 2) * sx, Z0 = z => pad + (z + FIELD_H / 2) * sz; // 좌우·위아래 대칭인 선
  const g = mmCtx;
  g.clearRect(0, 0, W, H);
  // 잔디 (반 투명 어두운 초록 + 줄무늬)
  g.fillStyle = 'rgba(18,64,30,0.38)';
  g.fillRect(X0(-FIELD_W / 2), Z0(-FIELD_H / 2), FIELD_W * sx, FIELD_H * sz);
  for (let i = 0; i < 10; i += 2) {
    g.fillStyle = 'rgba(255,255,255,0.03)';
    g.fillRect(X0(-FIELD_W / 2 + i * FIELD_W / 10), Z0(-FIELD_H / 2), FIELD_W / 10 * sx, FIELD_H * sz);
  }
  // 라인 (연한 크림색)
  g.strokeStyle = 'rgba(240,236,190,0.6)';
  g.lineWidth = 3;
  g.strokeRect(X0(-FIELD_W / 2), Z0(-FIELD_H / 2), FIELD_W * sx, FIELD_H * sz);
  g.beginPath(); g.moveTo(X0(0), Z0(-FIELD_H / 2)); g.lineTo(X0(0), Z0(FIELD_H / 2)); g.stroke();
  g.beginPath(); g.ellipse(X(0), Z(0), CIRCLE_R * sx, CIRCLE_R * sz, 0, 0, Math.PI * 2); g.stroke();
  const arcA = Math.acos((PEN_W - PEN_SPOT) / CIRCLE_R);
  for (const sd of [-1, 1]) {
    const gx = sd * FIELD_W / 2;
    g.strokeRect(Math.min(X(gx), X(gx - sd * PEN_W)), Z0(-PEN_H / 2), PEN_W * sx, PEN_H * sz);
    g.strokeRect(Math.min(X(gx), X(gx - sd * SIX_W)), Z0(-SIX_H / 2), SIX_W * sx, SIX_H * sz);
    const spot = gx - sd * PEN_SPOT;
    g.fillStyle = 'rgba(240,236,190,0.9)';
    g.beginPath(); g.arc(X(spot), Z(0), 2.5, 0, Math.PI * 2); g.fill();
    g.beginPath();
    if (sd * cs < 0) g.ellipse(X(spot), Z(0), CIRCLE_R * sx, CIRCLE_R * sz, 0, -arcA, arcA);
    else g.ellipse(X(spot), Z(0), CIRCLE_R * sx, CIRCLE_R * sz, 0, Math.PI - arcA, Math.PI + arcA);
    g.stroke();
  }
  g.fillStyle = 'rgba(240,236,190,0.9)';
  g.beginPath(); g.arc(X(0), Z(0), 2.5, 0, Math.PI * 2); g.fill();
  // 선수: 흰 테두리 원 (우리 팀은 팀 색, 상대는 어두운 색), 조작 중인 선수는 노란 +
  const home = colorById(userSetup.colorId || 'blue').css;
  const active = getActive();
  for (const p of allPlayers()) {
    if (p.sentOff || p === active) continue;
    g.beginPath();
    g.arc(X(p.x), Z(p.z), 7, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.beginPath();
    g.arc(X(p.x), Z(p.z), 3.6, 0, Math.PI * 2);
    g.fillStyle = p.isBlue ? home : '#1f2937';
    g.fill();
  }
  // 공
  g.beginPath();
  g.arc(X(ball.x), Z(ball.z), 3.4, 0, Math.PI * 2);
  g.fillStyle = '#fff59d';
  g.fill();
  if (active && !active.sentOff) {
    const ax = X(active.x), az = Z(active.z);
    g.strokeStyle = '#1f2937';
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(ax - 8, az); g.lineTo(ax + 8, az); g.moveTo(ax, az - 8); g.lineTo(ax, az + 8); g.stroke();
    g.strokeStyle = '#ffd23f';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(ax - 8, az); g.lineTo(ax + 8, az); g.moveTo(ax, az - 8); g.lineTo(ax, az + 8); g.stroke();
  }
}

function syncAiDebug() {
  const box = $('ai-debug');
  if (!aiDebug) {
    for (const l of debugLines) l.visible = false;
    if (box) box.style.display = 'none';
    return;
  }
  while (debugLines.length < 22) {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]),
      new THREE.LineBasicMaterial({ color: 0xfde047 })
    );
    line.visible = false;
    scene.add(line);
    debugLines.push(line);
  }
  const players = allPlayers();
  players.forEach((p, i) => {
    const line = debugLines[i];
    const show = !p.sentOff && p.role !== 'GK' && p.targetPosition;
    line.visible = !!show;
    if (!show) return;
    line.geometry.setFromPoints([
      new THREE.Vector3(p.x, 0.25, p.z),
      new THREE.Vector3(p.targetPosition.x, 0.25, p.targetPosition.z),
    ]);
    const pressing = teamAi.bluePress === p || teamAi.redPress === p;
    line.material.color.setHex(pressing ? 0xfb7185 : p.currentAction === 'MAKE_RUN' ? 0x22d3ee : 0xfde047);
  });
  if (!box) return;
  box.style.display = 'block';
  const poss = teamAi.poss === 'blue' ? 'BLUE 공격' : teamAi.poss === 'red' ? 'RED 공격' : '루즈볼';
  const rows = players.filter(p => !p.sentOff && p.role !== 'GK').map(p => {
    const press = (teamAi.bluePress === p || teamAi.redPress === p) ? ' PRESS' : '';
    const sc = Math.round(p.actionScores?.[p.currentAction] || 0);
    return `${p.isBlue ? 'B' : 'R'}${p.num} ${p.position} ${p.currentAction}${press} (${sc})`;
  });
  box.textContent = `${activeFormation} vs ${userSetup.cpuFormation} · ${poss}\n` + rows.join('\n');
}

// ===== 메인 업데이트 (항상 1/60초 단위) =====
function update() {
  simTime += FIXED_DT * 1000;
  simFrame++;
  if (phase === 'menu') { updateLobbyPlay(); return; } // 로비: 배경 선수 조작만
  if (devFlags.on && devTick) devTick();
  if (ball.lockT > 0) ball.lockT--;
  updateTimer();
  if (crowdExcite > 0) crowdExcite = Math.max(0, crowdExcite - 0.004);
  if (foulCd > 0) foulCd--;
  if (headingCd > 0) headingCd--;
  updateLandMarker();
  if (phase === 'replay') { updateReplay(); return; }
  if (phase === 'prematch') { updatePreMatch(); return; }
  if (phase === 'coin') return; // 동전 던지기 중: 모두 멈춤
  if (phase === 'sp_intro') { updateSpIntro(); return; }
  if (phase === 'pen_celebrate') {
    const recTail = celeb && celeb.t < 75;
    updatePenCelebration();
    if (recTail) recordPenTail();
    updateReferee();
    return;
  }
  if (phase === 'fk_wait') {
    if (ctMode) { ctUpdate(); return; } // 조작 튜토리얼 끝 화면
    updateBallFree();
    if (--fkState.wait <= 0) nextFreeKick();
    return;
  }
  computeBallPath();
  if (phase === 'play' || phase === 'setpiece') updateTeamAi();

  if (phase === 'goal_pause') {
    goalPauseTimer--;
    updateBallFree();
    if (goalRecLeft > 0 && !inPens) { recordFrame(); goalRecLeft--; }
    if (goalPauseTimer <= 0) {
      if (inPens && penState) {
        clearCelebrations();
        replayBadge.classList.remove('show');
        replayMode = null;
        if (penState.pendingResult !== undefined) resolvePenKick(!!penState.pendingResult);
        else setupPenKick();
      } else {
        startReplay();
      }
    }
    if (phase !== 'goal_pause') return;
  }

  if (kickCooldown > 0) kickCooldown--;
  if (ball.throwTtl > 0 && --ball.throwTtl <= 0) ball.throwTo = null;
  if (switchLock > 0) switchLock--;

  updatePowerShot();
  updateQueuedKick();
  if (charge.action && (phase === 'play' || phase === 'setpiece')) {
    charge.power = Math.min(1, charge.power + realK() / TUNE.gauge.charge);
    const held = actionHeld(charge.action);
    if (!held) {
      releaseAction(charge.action, charge.power);
      charge.action = null;
      charge.power = 0;
    }
  }

  if (phase === 'play' || phase === 'setpiece' || phase === 'goal_pause' || phase === 'kickoff') {
    const active = getActive();
    // 내가 키퍼를 조작 중이어도 상대 슛이 날아오면 키퍼 AI가 막음 (예전엔 그대로 서 있었음)
    const gkShotIn = active?.role === 'GK' && !inPens && !ball.owner && !ball.holdByGk && ball.lastShot && ball.shotTeamBlue === false;
    for (const p of teamA) updatePlayer(p, p === active && !gkShotIn, FIXED_DT);
    for (const p of teamB) updatePlayer(p, false, FIXED_DT);
    if (phase !== 'goal_pause') separatePlayers();
    if (phase === 'play' || phase === 'setpiece' || phase === 'kickoff') updateDribble();
    if (phase === 'play') {
      updateBallFree();
      checkOutOfPlay();
      if (!fkMode) checkFouls();
      watchPenShot();
      watchFreeKick();
      ctUpdate();
      if (ball.owner?.isBlue || ball.holdByGk?.isBlue) stats.possession[0]++;
      else if (ball.owner || ball.holdByGk) stats.possession[1]++;
    }
    if (phase === 'play' || phase === 'setpiece') {
      releaseOpponentGk();
      releaseUserGk();
    }
    enforceClearance();
    enforceSetpieceShape();
    updatePenCut();
    updatePenRun();
    updateFkRun();
    keepersFaceForward();
  }
  updateReferee();
  if (!inPens && (phase === 'play' || (phase === 'setpiece' && (fkRun || penRun)))) recordFrame();
  if (inPens && penState?.decisive && !setpiece?.cut && (phase === 'play' || (phase === 'setpiece' && penRun) || (phase === 'goal_pause' && penPostRec++ < 50))) recordFrame();
  if (saveReplayPending > 0 && --saveReplayPending === 0) {
    if (phase === 'play') startSaveReplay();
  }
}

const PENS_SLOW = 0.5, FK_SLOW = 0.85; // 경기 속 승부차기 · 프리킥 슬로 (프리킥 연습 · 승부차기 모드는 안 씀)
let lastFrame = performance.now();
let accum = 0;
function loop(now) {
  let frameDt = (now - lastFrame) / 1000;
  lastFrame = now;
  if (!(frameDt > 0)) frameDt = 0;
  frameDt = Math.min(frameDt, 0.25);
  const fkPractice = fkMode && !ctMode; // 프리킥 연습 모드 · 승부차기 모드(pkOnly)는 느리게 하지 않음 (사용자 요청 '속도 저하 없이')
  const fkSlow = phase !== 'replay' && !fkPractice && (fkMode || (phase === 'setpiece' && setpiece?.type === 'freekick') || !!fkCam);
  simScale = inPens && !pkOnly ? TIME_SCALE * PENS_SLOW : fkSlow ? TIME_SCALE * FK_SLOW : TIME_SCALE; // 경기 속 승부차기 절반 · 프리킥 15% 느리게 (리플레이 제외)
  if (devFlags.on) simScale *= devFlags.speed;
  if (paused) frameDt = 0;
  accum += frameDt * simScale; // 게임 전체 템포(패스·달리기·공·시계·애니메이션)
  let steps = 0;
  while (accum >= FIXED_DT && steps < 6) {
    snapPrev();
    update();
    accum -= FIXED_DT;
    steps++;
  }
  if (steps >= 6) accum = 0; // 탭 전환 후 몰아서 돌리지 않음
  rAlpha = clamp(accum / FIXED_DT, 0, 1);
  // 불투명 메뉴가 화면을 덮고 있으면 3D 관련 갱신 · 렌더를 모두 생략 (메뉴 렉 방지)
  const covered = menuRoot?.classList.contains('dim') && menuRoot.classList.contains('show') && !pack3d; // 선수팩 3D 연출 중에는 그림
  if (covered) { updateBgm(); requestAnimationFrame(loop); return; }
  animDt = frameDt * simScale; // 선수 동작 재생 (게임 시간)
  updateCrowd(simTime);
  updateStadium(now);
  updateCrowdAudio(now);
  updateBgm();
  updateHud();
  updatePowerShotUi();
  updateCurlTag();
  // 카메라도 보간된 위치를 따라가게 (잠시 바꿨다가 되돌림)
  const sv = [ball.x, ball.y, ball.z];
  ball.x = ix(ball, 'x', 'px'); ball.y = ix(ball, 'y', 'py'); ball.z = ix(ball, 'z', 'pz');
  updateCamera(frameDt);
  updateStandFade(frameDt);
  [ball.x, ball.y, ball.z] = sv;
  syncMeshes();
  syncAiDebug();
  drawMinimap();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
