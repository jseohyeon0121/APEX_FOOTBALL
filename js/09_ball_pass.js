// APEX FOOTBALL — 09_ball_pass.js
// 공 물리(마그누스) · 패스 시스템 · 주발/약발
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// =====================================================================
//  공 물리 — 마그누스 효과
//  전류의 자기작용: F = I L × B   (전류 방향 × 자기장 방향 → 수직인 힘)
//  회전하는 공   : F = k ω × v   (회전축 × 진행 방향 → 수직인 힘)
//   · 옆회전(ω가 위아래 축)   → 좌우로 휨 = 감아차기
//   · 탑스핀(ω가 왼쪽 축)     → 아래로 꺾임 = 드롭슛
//   · 백스핀(ω가 오른쪽 축)   → 위로 뜨는 힘 = 오래 뜨는 로빙
//  힘이 속도에 항상 수직이라 일을 하지 않음 → 속력은 그대로, 방향만 변함
// =====================================================================
function applyMagnus(b, s = 1) {
  const ax = MAGNUS_K * s * (b.wy * b.vz - b.wz * b.vy);
  const ay = MAGNUS_K * s * (b.wz * b.vx - b.wx * b.vz);
  const az = MAGNUS_K * s * (b.wx * b.vy - b.wy * b.vx);
  b.vx += ax;
  b.vy += ay;
  b.vz += az;
}

/** 진행 방향(dx,dz) 기준 스핀을 ω 벡터로. side>0 이면 왼쪽으로 휨, top>0 이면 아래로 꺾임 */
function spinVector(dx, dz, side = 0, top = 0) {
  // 왼쪽 벡터 L = up × d = (dz, 0, -dx) — 탑스핀의 회전축
  return { wx: dz * top, wy: side, wz: -dx * top };
}

/** 골대(기둥/크로스바/그물) 충돌. 기둥·크로스바에 맞으면 true */
function collideGoalFrame(b) {
  let hit = false;
  const r = POST_R + BALL_R;
  for (const side of [-1, 1]) {
    const gx = side * (FIELD_W / 2);
    if (Math.abs(b.x - gx) > GOAL_D + 1.5) continue;
    for (const pz of [-GOAL_W / 2, GOAL_W / 2]) {
      if (b.y > GOAL_H + r) continue;
      const dx = b.x - gx, dz = b.z - pz;
      const d = Math.hypot(dx, dz);
      if (d < r && d > 1e-5) {
        const nx = dx / d, nz = dz / d;
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) {
          b.vx -= 1.7 * vn * nx;
          b.vz -= 1.7 * vn * nz;
          hit = true;
        }
        b.x = gx + nx * r;
        b.z = pz + nz * r;
      }
    }
    if (Math.abs(b.z) < GOAL_W / 2) {
      const dx = b.x - gx, dy = b.y - GOAL_H;
      const d = Math.hypot(dx, dy);
      if (d < r && d > 1e-5) {
        const nx = dx / d, ny = dy / d;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= 1.6 * vn * nx;
          b.vy -= 1.6 * vn * ny;
          hit = true;
        }
        b.x = gx + nx * r;
        b.y = GOAL_H + ny * r;
      }
    }
    // 골문 입구로 들어오면 그물 안에 가둠
    const behind = side > 0 ? b.x > gx : b.x < gx;
    if (!b.inGoal && behind && Math.abs(b.z) < GOAL_W / 2 && b.y < GOAL_H) b.inGoal = side;
    // 그물 안에 있을 때만 가둠 (골라인 밖 경기장 쪽으로 굴러 나오면 그대로 자유롭게)
    if (b.inGoal === side && side * (b.x - gx) > 0) {
      const depth = side * (b.x - gx); // 골라인에서 그물 안쪽으로 들어간 깊이
      const lim = GOAL_D - BALL_R;
      if (depth > lim) {
        // 뒷그물: 공이 그물을 밀고 들어가며 급감속 → 늘어난 그물이 살짝 되밀어냄
        const over = depth - lim;
        if (b.vx * side > 0) b.vx *= 0.66;
        b.vx -= side * over * 0.1;
        b.vz *= 0.86; b.vy *= 0.86;
        if (over > 0.75) { b.x = gx + side * (lim + 0.75); b.vx = -side * Math.abs(b.vx) * 0.3; }
      }
      const limZ = GOAL_W / 2 - BALL_R, overZ = Math.abs(b.z) - limZ;
      if (overZ > 0) {
        const sz = Math.sign(b.z);
        if (b.vz * sz > 0) b.vz *= 0.6;
        b.vz -= sz * overZ * 0.12;
        b.vx *= 0.9;
        if (overZ > 0.45) { b.z = sz * (limZ + 0.45); b.vz = -sz * Math.abs(b.vz) * 0.3; }
      }
      if (b.y > GOAL_H - BALL_R) {
        const overY = b.y - (GOAL_H - BALL_R);
        if (b.vy > 0) b.vy *= 0.5;
        b.vy -= overY * 0.15;
        b.vx *= 0.9; b.vz *= 0.9;
        if (overY > 0.4) { b.y = GOAL_H - BALL_R + 0.4; b.vy = -Math.abs(b.vy) * 0.3; }
      }
    }
  }
  return hit;
}

/** 공 1프레임 물리 (실제 진행과 궤적 미리보기에서 같은 함수 사용) */
// 공 시간 배율(BALL_SPEED)을 적용한 한 프레임당 감쇠값
const BS_AIR = Math.pow(AIR_DRAG, BALL_SPEED), BS_SPIN = Math.pow(SPIN_DECAY, BALL_SPEED);
const BS_ROLL_EACH = Math.pow(AIR_DRAG * BALL_PHYS.rollEach, BALL_SPEED); // 굴러갈 때 매 프레임 (예전 '공기 매 프레임 + 마찰 2프레임에 1번'과 같은 거리)
const BS_GSPIN = [Math.pow(0.8, BALL_SPEED), Math.pow(0.85, BALL_SPEED)];
function stepBallPhysics(b) {
  const s = BALL_SPEED; // 공의 시간이 s배로 흐름 (속도 값은 그대로, 한 프레임에 s만큼만 진행)
  const P = BALL_PHYS;
  const airborne = b.y > BALL_R + 0.02;
  if (airborne) applyMagnus(b, s);
  if (airborne && b.knuckle) {
    b.kt = (b.kt || 0) + s;
    const sp = Math.hypot(b.vx, b.vz);
    b.vz += Math.sin(b.kt * 0.31 + b.kph) * 0.0065 * sp * s;
    b.vy += Math.cos(b.kt * 0.27 + b.kph * 1.7) * 0.004 * sp * s;
  } else if (!airborne) b.knuckle = false;
  b.x += b.vx * s;
  b.z += b.vz * s;
  b.y += b.vy * s;
  if (airborne) {
    // 공기 저항: 속도 제곱에 비례 · 3방향 (빠른 공은 많이, 느린 공은 조금 느려짐)
    const f = Math.max(0, 1 - P.quad * Math.hypot(b.vx, b.vy, b.vz) * s);
    b.vx *= f; b.vz *= f; b.vy *= f;
  } else {
    // 굴러가는 공: 매 프레임 같은 마찰
    b.vx *= BS_ROLL_EACH; b.vz *= BS_ROLL_EACH;
  }
  b.vy -= GRAVITY * s;
  if (b.y < BALL_R) {
    const hitV = -b.vy;
    b.y = BALL_R;
    b.vy *= -P.bounce;
    if (Math.abs(b.vy) < P.bounceStop) b.vy = 0;
    if (hitV > P.bounceMin) {
      // 바운드: 수평 속도가 줄고, 회전에 따라 더 나가거나(탑스핀) 덜 나감(백스핀)
      b.vx *= 1 - P.bounceFr; b.vz *= 1 - P.bounceFr;
      const h = Math.hypot(b.vx, b.vz);
      if (h > 1e-6) {
        const top = (b.wx * b.vz - b.wz * b.vx) / h;
        const nh = Math.max(0, h + P.bounceSpin * top);
        b.vx *= nh / h; b.vz *= nh / h;
      }
    }
    // 땅에 닿으면 스핀이 마찰로 빠르게 줄어듦
    b.wx *= BS_GSPIN[0]; b.wy *= BS_GSPIN[1]; b.wz *= BS_GSPIN[0];
  }
  b.wx *= BS_SPIN; b.wy *= BS_SPIN; b.wz *= BS_SPIN;
  return collideGoalFrame(b);
}

/** 띄운 공 (실제 물리): 수직 속도 vy로 찼을 때 첫 낙하(또는 frames 프레임)까지 간 수평 거리가 d가 되는 속도 */
function airSpdFor(d, vy, frames = 0, spd0 = 0.5) {
  let spd = Math.max(0.05, spd0);
  for (let i = 0; i < 4; i++) {
    const st = makeLaunch(0, 0, BALL_R + 0.05, 1, 0, spd, vy, null);
    let k = 0, air = false;
    while (k < 240) {
      stepBallPhysics(st); k++;
      if (frames ? k >= frames : false) break;
      if (st.y > BALL_R + 0.1) air = true;
      if (!frames && air && st.y <= BALL_R + 0.01) break;
    }
    if (st.x > 0.3) spd *= Math.max(0.2, d) / st.x;
  }
  return spd;
}

const ROLL_F = AIR_DRAG * ROLL_FRICTION; // (AI 땅볼 패스 세기 공식 groundV0 · groundPassSpeed 전용 — A-1: 세기는 예전 그대로 · 실제로 굴러가는 거리는 stepBallPhysics)

/** 띄운 공이 정확히 d 미터 앞에 떨어지도록 속도/수직속도 계산.
 *  예전 로빙은 위로만 높이 떴는데, 이제 거리에 맞춰 낮고 빠른 포물선으로 앞으로 나감 */
function loftedLaunch(d, power = 0.5) {
  const T = clamp((19 + d * 0.72) * lerp(1.1, 0.88, power), 21, 70); // 더 높이 띄움 // 체공 프레임 (세게 찰수록 낮고 빠름)
  const vy = GRAVITY * (T - 1) / 2;
  const spd = airSpdFor(d, vy, 0, Math.max(0.2, d) * (1 - AIR_DRAG) / (1 - Math.pow(AIR_DRAG, T))); // 실제 물리로 낙하 거리 맞춤 (공기 저항이 속도 제곱이라)
  return { spd, vy, T };
}

/** 땅볼이 d 미터를 frames 프레임에 도착하도록 하는 초속 */
function groundPassSpeed(d, frames = null) {
  d = Math.max(0, d);
  let v;
  if (frames) v = d * (1 - ROLL_F) / (1 - Math.pow(ROLL_F, Math.max(4, frames)));
  else v = 0.13 + d * (1 - ROLL_F); // 도착할 때 0.13 정도만 남게 (부드럽게 굴러가는 패스)
  return clamp(Math.max(v, d * (1 - ROLL_F) + 0.05), 0.26, 1.0);
}

/** 로빙 패스: 받는 선수가 공이 떨어질 때 서 있을 곳(발 바로 앞)으로 */
/** 로빙 패스 체공 시간을 TUNE.lob.slow 배로 늘림 (공이 덜 빠르게 · 더 높이) */
function lobSlow(L, d) {
  const T = L.T * TUNE.lob.slow, vy = GRAVITY * (T - 1) / 2;
  return { T, vy, spd: airSpdFor(d, vy, 0, Math.max(0.2, d) * (1 - AIR_DRAG) / (1 - Math.pow(AIR_DRAG, T))) };
}
function lobToFeet(p, t, power) {
  const moving = Math.hypot(t.vx, t.vz) > 0.04;
  let tx = t.x, tz = t.z, L = null;
  for (let i = 0; i < 3; i++) {
    const d = Math.hypot(tx - p.x, tz - p.z) - 0.9;
    L = lobSlow(loftedLaunch(d, power * 0.6), d);
    // 뛰고 있으면 공이 떨어질 때쯤의 위치 + 발 앞 0.6m
    const run = moving ? Math.min(L.T / BALL_SPEED, 60) : 0; // 공이 느려진 만큼 받는 선수가 더 뜀
    const [fx, fz] = norm2(t.vx || t.faceX || 0.01, t.vz || t.faceZ || 0);
    tx = t.x + t.vx * run + fx * 0.6;
    tz = t.z + t.vz * run + fz * 0.6;
  }
  // 정확도: 패스 능력·체력에 따라 아주 약간만 흔들림
  const err = Math.max(0, 1.02 - statMul(p, 'longPass')) * 2 + staminaFatigue(p) * 1.2;
  tx += (Math.random() - 0.5) * err;
  tz += (Math.random() - 0.5) * err;
  tx = clamp(tx, -FIELD_W / 2 + 1, FIELD_W / 2 - 1);
  tz = clamp(tz, -FIELD_H / 2 + 1, FIELD_H / 2 - 1);
  const sx = phase === 'setpiece' ? ball.x : p.x, sz = phase === 'setpiece' ? ball.z : p.z;
  const off = phase === 'setpiece' ? 0 : 0.9;
  const d = Math.hypot(tx - sx, tz - sz) - off;
  L = lobSlow(loftedLaunch(d, power * 0.6), d);
  // 실제 물리로 한 번 굴려 보고 낙하 거리가 정확히 맞도록 속도 보정
  const spd = airSpdFor(d, L.vy, 0, L.spd);
  return { x: tx, z: tz, spd, vy: L.vy, T: L.T };
}

function makeLaunch(ox, oz, y, dx, dz, spd, vy, spin) {
  const w = spinVector(dx, dz, spin?.side || 0, spin?.top || 0);
  return { x: ox, z: oz, y, vx: dx * spd, vz: dz * spd, vy, ...w, inGoal: 0 };
}

/** 감아차기 기본 방향: 오른발 인사이드 → 왼쪽으로 휨 (+1) · 이번 킥에 쓰는 발 기준 */
function curlSignFor(p) {
  if (!p) return 1;
  const left = p.kickFoot && simFrame - p.kickFoot.f <= 1 ? p.kickFoot.left : p.preferredFoot === 'left';
  return left ? -1 : 1;
}

// ===================== 주발 · 약발 설정값 (숫자는 여기서 바꾸면 됨) =====================
const WEAK_FOOT = {
  err: [1, 3.0, 2.3, 1.7, 1.3, 1.0],    // 약발 수치(1~5)별 오차 배율 (약발로 찰 때만)
  pow: [1, 0.85, 0.90, 0.94, 0.97, 1.0], // 약발 수치(1~5)별 공 세기
  angle: 60,      // 몸 방향에서 주발 쪽으로 이 각도(°)보다 많이 꺾어 차면 약발
  ballSide: 0.2,  // 다이렉트 킥: 공이 몸 중심에서 약발 쪽으로 이 거리(m)보다 멀면 약발
};
/** 이번 킥에 쓸 발 정하기 → p.kickFoot = { left, weak, errMul, powMul, f } (kickFrom에서 쓰고 지움)
 *  needLeft: 감아차기처럼 휘는 방향 때문에 써야 하는 발이 정해진 경우 (true = 왼발 · false = 오른발) */
function decideKickFoot(p, tx, tz, needLeft = null) {
  const mainLeft = p.preferredFoot === 'left';
  const keep = { left: mainLeft, weak: false, errMul: 1, powMul: 1, f: simFrame };
  if (phase === 'setpiece' || ball.holdByGk === p) return (p.kickFoot = keep); // 세트피스 · 키퍼 킥은 항상 주발
  let weak;
  if (needLeft !== null) weak = needLeft !== mainLeft;
  else {
    const [fx, fz] = norm2(p.faceX || 0, p.faceZ || 1);
    const [dx, dz] = norm2(tx - p.x, tz - p.z);
    const rx = -fz, rz = fx;                      // 몸 오른쪽 방향
    const ms = mainLeft ? -1 : 1;                  // 주발 쪽 = +
    const ang = Math.atan2(ms * (dx * rx + dz * rz), dx * fx + dz * fz) * 180 / Math.PI;
    weak = ang > WEAK_FOOT.angle;                  // 주발 쪽으로 너무 꺾어 참 → 반대발 인사이드가 자연스러움
    if (!weak && directKick) weak = ms * ((ball.x - p.x) * rx + (ball.z - p.z) * rz) < -WEAK_FOOT.ballSide; // 공이 약발 쪽으로 옴
  }
  if (!weak) return (p.kickFoot = keep);
  const w = clamp(Math.round(p.weakFoot ?? 3), 1, 5);
  return (p.kickFoot = { left: !mainLeft, weak: true, errMul: WEAK_FOOT.err[w], powMul: WEAK_FOOT.pow[w], f: simFrame });
}
/** 지금 킥의 약발 오차 배율 (주발이면 1) */
const footErr = p => (p.kickFoot && simFrame - p.kickFoot.f <= 1 ? p.kickFoot.errMul : 1);

/** (dx,dz)로 찬 공이 (wantX,wantZ) 쪽으로 휘려면 side 부호가 무엇인지 */
function curlToward(dx, dz, wantX, wantZ) {
  return Math.sign(dz * wantX - dx * wantZ) || 1;
}

/** 슛 시작점: 공을 몰고 있으면 실제 공 자리에서 (차는 순간 공이 옆으로 순간이동하지 않게) */
const shotFromBall = p => phase !== 'setpiece' && ball.owner === p && Math.hypot(ball.x - p.x, ball.z - p.z) < 2.2;
function kickFrom(owner, power, tx, tz, opts = {}) {
  const fromSet = phase === 'setpiece';
  const wasThrow = fromSet && setpiece?.type === 'throw';
  const handKick = ball.holdByGk === owner; // 키퍼가 손에 든 공 (동작 고르기용 · 겉모습만)
  const atBall = fromSet || (opts.isShot && shotFromBall(owner)) || (ball.owner === owner && ball.y < 0.6 && !ball.holdByGk); // 드리블 중이면 실제 공 자리에서 참 (공 순간이동 없음)
  const ox = atBall ? ball.x : owner.x;
  const oz = atBall ? ball.z : owner.z;
  const [dx, dz] = norm2(tx - ox, tz - oz);
  const startX = atBall ? ball.x : owner.x + dx * 0.9;
  const startZ = atBall ? ball.z : owner.z + dz * 0.9;
  const startY = (wasThrow ? 2.0 : BALL_R) + (opts.lift || 0);
  ball.knockBy = null;
  const kf = owner.kickFoot && simFrame - owner.kickFoot.f <= 1 && !fromSet ? owner.kickFoot : null;
  if (kf && !opts.footScaled) power *= kf.powMul; // 약발: 공 세기 약간 감소
  owner.kickLeft = kf ? kf.left : owner.preferredFoot === 'left'; // 킥 동작에 쓸 발
  owner.kickFoot = null;
  if (opts.isShot) power *= SHOT_SPEED_SCALE; // 슛 속도 전체적으로 낮춤
  ball.knuckle = !!opts.knuckle;
  lastKickRec = recTotal;
  ball.kt = 0;
  ball.kph = Math.random() * Math.PI * 2;
  const st = makeLaunch(startX, startZ, startY, dx, dz, power, (opts.vy || 0) + (wasThrow ? 0.06 : 0), opts.spin);
  ball.owner = null;
  ball.holdByGk = null;
  Object.assign(ball, st);
  ball.lastShot = !!opts.isShot;
  ball.shotX0 = ball.x; ball.shotZ0 = ball.z; // 슛 위치 (키퍼 선방률: 먼 슛일수록 잘 막음)
  sndKick(Math.min(1.4, power / 1.3));
  if (opts.isShot && !inPens && phase !== 'setpiece') { if (opts.powerShot) comm.power(); else comm.shot(); }
  ball.netSnd = false;
  ball.oohDone = false;
  ball.throwTo = null; ball.throwTtl = 0; ball.trap = null;
  ball.airContest = undefined;
  ball.curl = opts.curl || 0;
  ball.powerShot = !!opts.powerShot;
  ball.shotTeamBlue = opts.isShot ? !!owner.isBlue : null;
  ball.blockedShot = false;
  ball.fromThrow = wasThrow || !!opts.fromThrow;
  ball.indirect = fromSet && !!setpiece?.indirect;
  ball.indirectTeam = ball.indirect ? owner.isBlue : null;
  kickCooldown = 14;
  lastToucher = owner;
  ball.loftMark = !opts.isShot && !wasThrow && (opts.vy || 0) > 0.08; // 띄운 패스 · 크로스 → 낙하지점 표시
  if (opts.isShot && !fromSet && SHOT_BODY.on) shotBodyTurn(owner, dx, dz); // 슛: 몸(달리는) 방향은 그대로 · 겉모습만 최대 35° (SHOT_BODY)
  else { owner.faceX = dx; owner.faceZ = dz; owner.kickYawT = null; owner.kickYaw = 0; }
  owner.kickAnim = 14;
  glbKickCue(owner, { isShot: !!opts.isShot, thrown: wasThrow, hand: handKick, lofted: (opts.vy || 0) > 0.08, dist: Math.hypot(tx - owner.x, tz - owner.z) }); // 새 모델 동작 (겉모습만)
  if (owner.role === 'GK') owner.holdTicks = 0;
  if (fromSet) {
    // 프리킥: 찬 뒤에도 차기 전 카메라 화면을 그대로 유지
    // 패스(S · Z+S · A · W …)로 차면 바로 일반 경기 카메라로 · 슛(D)만 고정 카메라 연출
    fkCam = setpiece?.type === 'freekick' && opts.isShot ? { pos: camera.position.clone(), look: camLook.clone(), t: 0, kicker: owner } : null;
    thirdPersonCam = false;
    phase = 'play';
    setpiece = null;
    setpieceHint.style.display = 'none';
    if (setpieceUi) setpieceUi.classList.remove('show');
    kickAimRing.visible = false;
    kickCone.visible = false;
    kickGuide.visible = false;
    clockPaused = inPens || fkMode;
  }
  if (inPens && penState) {
    penState.waiting = true;
    penState.shotTimer = 0;
  }
}

/** 코너/프리킥 조준 킥 파라미터 (실제 킥과 궤적 미리보기가 공유) */
function setpieceKickParams(p, action, power, preview = false) {
  const dist = action === 'lob'
    ? (16 + power * 30)
    : action === 'through'
      ? 12 + power * THROUGH_GAUGE_K * 16 // 스루패스 게이지 75%
      : action === 'shoot'
        ? 18 + power * 24
        : 10 + power * 14;
  const tx = ball.x + setAimX * dist;
  const tz = ball.z + setAimZ * dist;
  const cross = action === 'lob';
  const shot = action === 'shoot';
  let spd = clamp(dist * 0.03, 0.42, shot ? 1.35 : cross ? 1.05 : 0.95) * (cross ? 0.95 : 1);
  if (shot) spd *= 0.88 + statMul(p, 'shotPower') * 0.2;
  else spd *= (0.92 + statMul(p, 'pass') * 0.1) * 0.85;
  const top = shot ? 0.35 + power * 0.35 : 0;
  // 킥 종류에 따른 회전 (마그누스 효과로 휘거나 떨어짐)
  const kind = p.isBlue ? SET_KICKS[setKickIdx].id : 'inside';
  const foot = curlSignFor(p);              // 오른발 = +1 (왼쪽으로 휨)
  const curveK = 0.55 + curveStat(p) * 0.6; // 커브 능력이 높을수록 더 크게 휨
  let side = 0, spinTop = 0, vyAdd = 0, spdK = 1, knuckle = false;
  if (kind === 'inside') { side = foot * curveK * (0.75 + power * 0.35); spinTop = 0.25; }
  else if (kind === 'outside') { side = -foot * curveK * (0.55 + power * 0.25); spinTop = 0.2; }
  else if (kind === 'knuckle') { side = 0; spinTop = 0.05; spdK = 1.08; knuckle = true; }
  else if (kind === 'drop') { side = 0; spinTop = 1.05; vyAdd = 0.05; spdK = 0.97; }
  const loftAdj = p.isBlue ? setLoft * 0.09 : 0;
  if (cross) {
    let L = loftedLaunch(dist, power), curlK = 1;
    if (setpiece && setpiece.type === 'corner') { // 코너킥 크로스: 같은 곳에 CROSS_HEIGHT_K배 높이로 (오래 떠 있는 만큼 회전으로 더 휘지 않게 옆 회전을 줄임)
      const T0 = L.T; L = loftHeightK(dist, L, CROSS_HEIGHT_K); curlK = Math.pow(T0 / L.T, CORNER_CURL_P);
    }
    return {
      tx, tz, spd: L.spd * (0.96 + statMul(p, 'crossing') * 0.04) * (kind === 'knuckle' ? 1.03 : 1),
      lift: 0.05, vy: L.vy + loftAdj, isShot: false,
      spin: { side: side * 0.8 * curlK, top: kind === 'drop' ? 0.5 : -0.05 }, knuckle,
    };
  }
  if (shot) {
    // 프리킥 슛: 게이지 절반 이상이면 벽(2m)을 넘고, 탑스핀으로 크로스바 아래로 떨어짐
    // 프리킥 능력이 낮을수록 조준이 조금씩 빗나감
    const fkErr = preview ? 0 : gauss() * Math.max(0, 1.0 - statMul(p, 'freekick')) * 0.06; // 미리보기 궤적엔 오차 없음 (조준점 고정)
    const ex = tx - ball.x, ez = tz - ball.z, ce = Math.cos(fkErr), se = Math.sin(fkErr);
    return {
      tx: ball.x + ex * ce - ez * se, tz: ball.z + ex * se + ez * ce,
      spd: lerp(0.95, 1.35, power) * (0.82 + statMul(p, 'shotPower') * STAT_FX.shotPow) * spdK,
      lift: 0.12,
      vy: lerp(0.2, 0.42, power) + vyAdd + loftAdj,
      isShot: true,
      spin: { side, top: 0.5 + power * 0.5 + spinTop - 0.25 },
      knuckle,
      curl: Math.min(1, Math.abs(side) * curveStat(p)),
    };
  }
  return {
    tx, tz, spd,
    lift: 0,
    vy: 0,
    isShot: false,
    spin: { side: 0, top },
  };
}

function fkRating(p) {
  return Math.round((statMul(p, 'freekick') * 0.6 + statMul(p, 'curve') * 0.25 + statMul(p, 'shotPower') * 0.15) * 100);
}
/** 게이지(0~1) → 골라인에서의 공 높이. 0.88 넘게 누르면 크로스바 위로 */
function penHeight(power) {
  if (power <= 0.88) return lerp(0.15, 2.2, power / 0.88);
  return 2.2 + (power - 0.88) * 9;
}
function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 0.5; }

/** 페널티킥: 조준한 곳(좌우) + 게이지(높이)로 정확히 날아가되, 골 결정력이 낮을수록 / 구석·높게 찰수록 오차가 커짐 */
let penRun = null;
const PEN_SIDE_GAP = 0.3; // 페널티 도움닫기 끝 디딤발 자리: 공에서 옆으로 떨어진 거리(m)
/** 페널티 키커가 서는 쪽: 차는 방향 기준 +1 = 공 오른쪽(왼발잡이) · -1 = 공 왼쪽(오른발잡이) */
const penSide = p => (p?.preferredFoot === 'left' ? 1 : -1);
let penCam = null; // 승부차기 카메라 기준점 (공을 찬 뒤에도 화면이 안 바뀌게)
/** 슛 키를 떼면 키커가 공까지 몇 걸음 달려와서 찬다 */
function startPenRun(p, power, aimZ) {
  if (penRun) return;
  const gs = p.isBlue ? 1 : -1;
  p.kickLeft = p.preferredFoot === 'left'; // 페널티는 항상 주발
  penRun = {
    p, power, aimZ, t: 0, T: 30, // 도움닫기 (빠르게)
    fx: p.x, fz: p.z,
    tx: ball.x - gs * 0.75, tz: ball.z + gs * PEN_SIDE_GAP * penSide(p), // 디딤발 자리: 주발 반대쪽 옆
  };
  runRec = recTotal;
}
/** 키퍼는 등 뒤(자기 골문)를 돌아보지 않음 · 골이 들어간 뒤엔 정면(경기장 쪽)을 봄 */
function keepersFaceForward() {
  for (const p of allPlayers()) {
    if (p.role !== 'GK' || p.sentOff) continue;
    const out = p.isBlue ? 1 : -1;
    // 다이빙 중: 뛰는 순간의 방향으로 몸을 고정 (공을 따라 몸이 돌아가지 않음)
    if (p.dive > 0) {
      if (!p.diveFace) {
        let fx = p.faceX, fz = p.faceZ;
        if (fx * out < 0.6) { fx = out * 0.6; fz = Math.sign(fz || 1) * 0.8; }
        p.diveFace = norm2(fx, fz);
      }
      [p.faceX, p.faceZ] = p.diveFace;
      continue;
    }
    p.diveFace = null;
    if (p === getActive() && p.isBlue && !inPens) continue;
    if (ball.owner === p || ball.holdByGk === p) continue;
    const ownGoalNear = Math.abs(p.x) > FIELD_W / 2 - 20;
    if (!ownGoalNear) continue;
    if (phase === 'goal_pause' || ball.inGoal) {
      [p.faceX, p.faceZ] = turnToward(p.faceX || out, p.faceZ || 0, out, 0, 0.12);
    } else if (p.faceX * out < 0.55) {
      // 공이 등 뒤로 가도 골문 쪽을 돌아보지 않고 앞을 본 채로 (뒷걸음질)
      [p.faceX, p.faceZ] = norm2(out * 0.55, Math.sign(p.faceZ || 1) * 0.835);
    }
  }
}
/** 프리킥 도움닫기: 몇 걸음 달려와 발이 공에 닿는 순간 킥 */
function startFkRun(p, k) {
  const [dx, dz] = norm2(k.tx - ball.x, k.tz - ball.z);
  const side = p.preferredFoot === 'left' ? 1 : -1;
  fkRun = {
    p, k, t: 0, T: 38, fx: p.x, fz: p.z,
    // 디딤발 자리: 공 바로 뒤 옆
    tx: ball.x - dx * 0.7 - dz * side * 0.32, tz: ball.z - dz * 0.7 + dx * side * 0.32,
  };
  runRec = recTotal;
}
function updateFkRun() {
  if (!fkRun) return;
  if (phase !== 'setpiece' || setpiece?.type !== 'freekick') { fkRun = null; return; }
  const r = fkRun;
  r.t++;
  const k = Math.min(1, r.t / r.T);
  const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
  const nx = lerp(r.fx, r.tx, e), nz = lerp(r.fz, r.tz, e);
  r.p.vx = nx - r.p.x; r.p.vz = nz - r.p.z;
  r.p.x = nx; r.p.z = nz;
  [r.p.faceX, r.p.faceZ] = norm2(ball.x - r.p.x, ball.z - r.p.z);
  if (r.t === r.T - 7) { r.p.kickAnim = 14; glbKickCue(r.p, { isShot: !!r.k.isShot, lead: GLB_ACT.runLead }); }
  if (r.t >= r.T) {
    fkRun = null;
    runKickRec = recTotal;
    kickFrom(r.p, r.k.spd, r.k.tx, r.k.tz, r.k);
    if (r.k.isShot) stats.shots[0]++;
    else stats.passes[0]++;
    pendingReceiver = null;
  }
}
function updatePenRun() {
  if (!penRun) return;
  if (phase !== 'setpiece' || setpiece?.type !== 'penalty') { penRun = null; return; }
  const r = penRun;
  r.t++;
  const k = Math.min(1, r.t / r.T);
  const e = k * k * (3 - 2 * k) * 0.25 + k * 0.75; // 살짝 가속하며 달려옴
  const nx = lerp(r.fx, r.tx, e), nz = lerp(r.fz, r.tz, e);
  r.p.vx = nx - r.p.x;
  r.p.vz = nz - r.p.z;
  r.p.x = nx; r.p.z = nz;
  [r.p.faceX, r.p.faceZ] = norm2(ball.x - r.p.x + (r.p.isBlue ? 0.6 : -0.6), ball.z - r.p.z);
  if (r.t === r.T - 7) { r.p.kickAnim = 14; glbKickCue(r.p, { isShot: true, lead: GLB_ACT.runLead }); } // 다리를 뒤로 뺐다가
  if (r.t >= r.T) {                       // 발이 공에 닿는 순간 슛
    penRun = null;
    runKickRec = recTotal;
    penaltyShot(r.p, r.power, r.aimZ);
  }
}

function userGkInPens() {
  if (!inPens || !penState || penState.kickerBlue) return null;
  const gk = teamA.find(p => p.role === 'GK' && !p.sentOff);
  return gk && teamA[activeIdx] === gk ? gk : null;
}
/** 키퍼 조작: ←→ 골라인 따라 이동(화면 기준), D 다이빙(방향키 누른 쪽, 없으면 제자리 점프) */
function userPenGk(p) {
  const gs = penCam ? penCam.gs : -1;         // 키커가 차는 방향
  const lineX = gs * (FIELD_W / 2 - 0.3);
  const scr = keys.ArrowLeft ? -1 : keys.ArrowRight ? 1 : 0;
  const worldZ = scr * gs;                    // 키커 뒤 카메라 기준 오른쪽 = gs * +z
  if (p.dive > 0) {
    p.z = lerp(p.z, clamp(p.diveZ, -GOAL_W / 2 - 0.5, GOAL_W / 2 + 0.5), 0.16 * GK_SLOW.k); // × GK_SLOW
    const prog = 1 - p.dive / GK_PEN_DIVE_F();
    p.jumpY = Math.max(0, Math.sin(Math.PI * clamp(prog * 1.4, 0, 1)) * (p.diveHigh ? 0.8 : 0.35));
    const reachH = p.diveHigh ? 2.8 : 2.1;
    if (p.userSave && !ball.owner && !ball.holdByGk && ball.lastShot && dist2(p, ball) < (ball.y < 0.7 ? 1.55 : 1.3) && ball.y < reachH) {
      p.userSave = false;
      executeSave(p);
    }
  } else {
    // 골문을 세로 4칸으로 나눴을 때 2~3번째 칸(가운데 절반) 안에서만 이동
    if (!p.diveUsed) p.z = clamp(p.z + worldZ * 0.055 * GK_SLOW.k * realK(), -GOAL_W / 4, GOAL_W / 4); // × GK_SLOW
    p.jumpY = 0;
    // 다이빙 안 해도 몸 근처로 오는 공은 자동으로 잡거나 쳐냄
    if (!p.autoSaved && !ball.owner && !ball.holdByGk && ball.lastShot && dist2(p, ball) < (ball.y < 0.7 ? 1.45 : 1.25) && ball.y < 2.3) { // 손 + 발
      p.autoSaved = true;
      executeSave(p);
    }
  }
  p.x = lineX;
  p.faceX = -gs; p.faceZ = 0;
  p.vx = 0; p.vz = 0;
  if (setpiece?.type === 'penalty') setpiece.gkZ = p.z;
}
function userGkDive() {
  const p = userGkInPens();
  if (!p || p.dive > 0 || p.diveUsed) return;
  if (phase !== 'play' || !ball.lastShot) return; // 키커가 공을 찬 뒤에만 다이빙 가능
  const gs = penCam ? penCam.gs : -1;
  const scr = keys.ArrowLeft ? -1 : keys.ArrowRight ? 1 : 0;
  const dz = scr * gs;
  p.dive = GK_PEN_DIVE_F(); // GK_SLOW
  p.diveUsed = true;
  p.diveZ = dz ? clamp(p.z + dz * 3.3, -GOAL_W / 2 - 0.4, GOAL_W / 2 + 0.4) : p.z;
  p.diveDir = dz ? Math.sign((p.diveZ - p.z) * (p.isBlue ? 1 : -1)) : 0;
  p.diveHigh = !dz || keys.ArrowUp;
  p.userSave = true;
}

function penaltyShot(p, power, aimZ) {
  const goalSign = p.isBlue ? 1 : -1;
  const goalX = goalSign * FIELD_W / 2;
  const fin = statMul(p, 'penalty') * 0.6 + statMul(p, 'finishing') * 0.25 + statMul(p, 'composure') * 0.15; // 페널티 정확도 (침착성 포함)
  let h = penHeight(power);
  let sd = 0.1 + Math.max(0, 1 - fin) * 3.2 + staminaFatigue(p) * 0.4;
  if (Math.abs(aimZ) > GOAL_W / 2 - 0.7) sd += 0.28;  // 구석을 노리면 빗나갈 위험
  if (h > 1.8) sd += 0.18;                             // 높게 차면 위험
  const tz = aimZ + gauss() * sd;
  const ty = Math.max(BALL_R + 0.05, h + gauss() * sd * 0.6);
  // 공이 골라인에 ty 높이로 도착하도록 수직 속도 계산 (공기저항 반영)
  const D = Math.hypot(goalX - ball.x, tz - ball.z);
  const v = lerp(1.0, 1.42, power) * (0.88 + statMul(p, 'shotPower') * 0.2) * (inPens ? 0.85 : 1); // 승부차기는 공을 보고 반응할 수 있게 살짝 느리게
  const frac = D * (1 - AIR_DRAG) / v;
  const T = frac < 0.95 ? Math.log(1 - frac) / Math.log(AIR_DRAG) : D / v;
  let vy = (ty - BALL_R + GRAVITY * T * (T - 1) / 2) / T;
  { // 실제 물리(공기 저항 속도 제곱)로 골라인 높이 맞춤
    const [pdx, pdz] = norm2(goalX - ball.x, tz - ball.z);
    for (let i = 0; i < 4; i++) { const c = simGoalCross(ball.x, ball.z, BALL_R, pdx, pdz, v, vy, null, goalX); vy += (ty - c.y) / Math.max(8, c.t) * 0.9; }
  }
  [p.faceX, p.faceZ] = norm2(goalX - p.x, tz - p.z);
  kickFrom(p, v / SHOT_SPEED_SCALE, goalX, tz, { vy, isShot: true });
  p.kickAnim = Math.max(p.kickAnim, 7);
  // 키퍼: 반응속도만큼 늦게, 맞히거나 틀린 쪽으로 몸을 날림
  const gk = fieldPlayers(p.isBlue ? teamB : teamA).find(o => o.role === 'GK');
  if (gk && gk !== userGkInPens()) {
    const react = gkm(gk, 'reaction');
    const readIt = Math.random() < clamp(0.12 + react * 0.3 + (1 - fin) * 0.3, 0.15, 0.6); // 실제 키퍼도 반쯤은 방향을 못 읽음
    const stay = Math.random() < 0.12;
    const side = readIt ? Math.sign(tz || 1) : (Math.random() < 0.5 ? -1 : 1);
    gk.penDive = { delay: Math.round((4 + Math.floor((1.1 - react) * 10)) / GK_SLOW.k), z: stay ? 0 : side * (1.6 + Math.random() * 1.6), high: ty > 1.4 };
  }
  stats.shots[p.isBlue ? 0 : 1]++;
  pendingReceiver = null;
}

function changeKicker() {
  if (!setpiece || !setpiece.teamBlue || charge.action) return;
  const cur = setpiece.taker;
  const cands = teamA.filter(p => p.role !== 'GK' && (!p.sentOff || fkMode) && !p.redCard)
    .sort((a, b) => fkRating(b) - fkRating(a) || a.num - b.num);
  if (cands.length < 2) return;
  const next = cands[(cands.indexOf(cur) + 1) % cands.length];
  if (!next || next === cur) return;
  if (fkMode) fkState.kicker = teamA.indexOf(next);
  const tx = cur.x, tz = cur.z, fx = cur.faceX, fz = cur.faceZ;
  if (fkMode) {
    next.sentOff = false;
    next.mesh.visible = true;
    cur.sentOff = true;
    cur.mesh.visible = false;
    cur.x = -FIELD_W / 2 - 20;
  } else {
    cur.x = tx - fx * 2.5 + fz * 2;
    cur.z = tz - fz * 2.5 - fx * 2;
  }
  next.x = tx; next.z = tz; next.faceX = fx; next.faceZ = fz; next.vx = next.vz = 0;
  setpiece.taker = next;
  ball.owner = next;
  activeIdx = teamA.indexOf(next);
}

// =====================================================================
//  공통 패스 시스템
//  짧은 패스 · 긴 패스 · 로빙(크로스) · 스루 · 로빙 스루 모두 doPass() 하나를 거침
//  (사람 · AI 공통). 종류별로 '받을 선수 고르기 · 목표 지점 · 공 궤적 · 정확도'만 다름
// =====================================================================
// ===== 패스 세기 · 로빙 체공 · 크로스 높이 (사용자 요청) =====
const PASS_SPEED_UP = 1.1; // 사람 게이지 땅볼 패스(S · Z+S · W) 출발 속도 소폭 상향 (사용자 요청 '패스 나가는 힘 소폭 상향' · 받는 지점은 그대로)
const PASS_SPEED_K = { short: 1.25 * PASS_SPEED_UP, long: PASS_SPEED_UP, through: PASS_SPEED_UP }; // 사람 S 짧은 패스(경기 중 게이지) 출발 속도 배율 — 받는 지점(게이지 거리)은 그대로, 더 빠르게 도착 · 멈추는 곳은 더 멂
const LOB_AIR_K = 1.3;                // 사람 A 로빙(경기 중 게이지) 체공 시간 배율 — 떨어지는 지점 그대로 (중력은 그대로라 높이 약 1.69배)
const CROSS_HEIGHT_K = 2.5;           // 모든 크로스 최고 높이 배율 (사람 A 크로스 · AI 크로스 · 코너킥 A) — 떨어지는 지점 그대로 (체공 약 1.6배)
const CORNER_CURL_P = 0.75;           // 코너킥: 오래 떠 있는 만큼 옆 회전을 (예전 체공 ÷ 새 체공)^이 값 배로 줄여 떨어지는 곳을 예전과 맞춤 (측정으로 고른 값)
const MEET_Y = 1.8;                   // 높아진 크로스 · 로빙 A를 받는 선수가 기다리는 곳 = 공이 내려오며 이 높이(m)가 되는 자리 (예전: 땅에 떨어지는 지점 — 가파르게 내려오는 공은 머리 높이를 약 3m 앞에서 지나감)

/** 방금 찬 공(ball)이 내려오면서 처음 y ≤ h가 되는 곳 (실제 물리로) — 없으면 null */
function loftMeetPoint(h) {
  const st = { x: ball.x, z: ball.z, y: ball.y, vx: ball.vx, vy: ball.vy, vz: ball.vz, wx: ball.wx, wy: ball.wy, wz: ball.wz, knuckle: ball.knuckle, inGoal: 0 };
  let up = false;
  for (let i = 0; i < 400; i++) { stepBallPhysics(st); if (st.y > h + 0.3) up = true; if (up && st.vy < 0 && st.y <= h) return { x: st.x, z: st.z }; }
  return null;
}

/** 띄운 공 L(같은 거리 d에 떨어지는 궤적)의 실제 최고 높이를 k배로 — 공기 저항 때문에 체공² 비례가 아니라서 실제 물리로 2번 맞춤 */
function loftHeightK(d, L, k) {
  const y0 = BALL_R + 0.05;
  const peak = (spd, vy) => { const st = makeLaunch(0, 0, y0, 1, 0, spd, vy, null); let top = y0; for (let i = 0; i < 400 && st.vy > -0.001; i++) { stepBallPhysics(st); top = Math.max(top, st.y); } return top; };
  const want = peak(L.spd, L.vy) * k;
  let T = L.T * Math.sqrt(k), vy = 0, spd = L.spd;
  for (let i = 0; i < 3; i++) {
    vy = GRAVITY * (T - 1) / 2;
    spd = airSpdFor(d, vy, 0, L.spd * L.T / T);
    if (i === 2) break;
    T = 1 + (T - 1) * Math.pow(want / peak(spd, vy), 0.55);
  }
  return { spd, vy, T };
}

/** 조정값 — 개발자 그라운드에서 실시간으로 바꿀 수 있음 */
const TUNE = {
  short: { gMin: 5, gMax: 34, arrive: 0, minSpd: 0.5, err: 0.12, errPerM: 0.01 },
  long: { gMin: 14, gMax: 58, minD: 14, maxD: 62, arrive: 0, minSpd: 0.75, err: 0.28, errPerM: 0.022, lead: 2.6, maxSpd: 1.2, cone: 0.35 },
  lob: { gMin: 8, gMax: 55, minD: 8, maxD: 55, apex: 4.2, err: 0.2, errPerM: 0.014, cone: 0.3, slow: 1.25 }, // 예전 apex 2.6 · err 0.3 · errPerM 0.02 (더 높이 · 천천히 · 정확하게)
  cross: { gMin: 12, gMax: 50, apex: 2.4, err: 0.4, errPerM: 0.02 }, // 최고 높이는 CROSS_HEIGHT_K배 (loftHeightK)
  through: { gMin: 8, gMax: 42, err: 0.25, errPerM: 0.015, cone: 0.25 },
  lobThrough: { gMin: 12, gMax: 55, apex: 5.0, err: 0.28, errPerM: 0.018, beyond: 4, cone: 0.25 }, // 예전 apex 3.6 · err 0.4 · errPerM 0.025
  moveErr: 0.6,   // 패스하는 선수가 빠를수록 오차 (전력질주 = +60%)
  dirErr: 0.5,    // 입력 방향과 실제 패스 방향이 어긋날수록 오차
  aiErr: 1.0,     // AI 오차 배율
  tackle: { standReach: 1.05, slideReach: 1.75, standBase: 0.5, slideBase: 0.56, front: 0.12, sideMul: 0.72, backMul: 0.25, shieldMul: 0.75, alignW: 0.35, standCd: 40, slideCd: 75, slideStun: 30, standT: 12, slideT: 26 },
  claimLock: 6,
  gk: { react: 1, reactStat: 7, readErr: 0.55, standReach: 0.95, stepSpd: 0.08, diveSpd: 0.27, diveMax: 2.6, diveArm: 1.25, closeT: 9, jumpH: 0.55, saveBase: 0.92, edgeLoss: 0.45, speedLoss: 0.3, farFrom: 14, farSpan: 14, farSave: 0.3, farReach: 0.22, nearTo: 12, nearLoss: 0.15,
    // 가까운 슛 대응 (반사 신경): 위치선정이 좋으면 미리 자세를 잡아 판단이 빠름 · 몸을 날릴 틈이 없으면 팔다리를 벌려 막음 · 짧게 몸을 던짐
    posRead: 0.35, posErr: 0.6, closeRead: 0.45, closeReadD: 20, spreadZ: 1.5, spreadStat: 0.4, lungeT: 4, lungeK: 0.6,
    // 이상 동작 수정 (6번): 제자리 점프는 손이 닿는 옆 거리 안일 때만(그 밖 높은 공은 높은 다이빙) · 몸 정면으로 온 공은 몸으로 막음 · 먼 슛엔 벌리기 대신 다이빙
    jumpZ: 0.8, bodyZ: 0.45, bodyLo: 0.2, bodyHi: 1.8, bodySave: 0.9, spreadMaxD: 14 },   // 소유권이 바뀐 뒤 다른 선수가 다시 뺏을 수 없는 프레임
  shot: { lowY: 0.35, inMax: 0.7, highY: 2.05, barMax: 0.75, barY: 2.6, overK: 18 }, // 일반 슛(D) 높이: 게이지 → 골라인 높이
  gauge: { charge: CHARGE_FRAMES, pshotHold: PSHOT_HOLD_FRAMES, pshot: PSHOT_FRAMES, y1: 0.12, g1: 0.46, g2: 0.66, y2: 0.78 }, // 게이지: 가득 차는 프레임 · 파워슛 초록/노랑 구간 폭
};
let passSeq = 0;
/** 점 (px,pz)와 선분 (ax,az)-(bx,bz) 사이 거리 */
function segPointDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  const t = L > 1e-9 ? clamp(((px - ax) * dx + (pz - az) * dz) / L, 0, 1) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
let onGameEvent = null; // 개발자 그라운드가 연결
const gameEvents = [];
let lastPossTeam = null, nextTouchCause = null;
function emitEvent(type, data = {}) {
  const e = { type, t: Math.round(simTime), ...data };
  gameEvents.push(e);
  if (gameEvents.length > 300) gameEvents.shift();
  if (typeof onGameEvent === 'function') onGameEvent(e);
}
const PASS_NAME = { short: '짧은 패스', long: '긴 패스', lob: '로빙 패스', cross: '크로스', through: '스루패스', lobThrough: '로빙 스루패스' };
const pname2 = p => p ? `${p.isBlue ? '블루' : '상대'} ${p.num}번 ${p.label}` : '-';

/** 패스 방향: 방향키 > 조작 선수가 움직이는 방향 > 바라보는 방향 */
function passDir(p, useInput = true) {
  const [ix, iz] = useInput && p.isBlue ? getInputDir() : [0, 0];
  if (ix || iz) return { dir: [ix, iz], input: true };
  if (Math.hypot(p.vx, p.vz) > 0.03) return { dir: norm2(p.vx, p.vz), input: false };
  return { dir: norm2(p.faceX || (p.isBlue ? 1 : -1), p.faceZ || 0), input: false };
}
const openness = (t, passerBlue) => Math.min(nearestOppDist(t.x, t.z, passerBlue), 10);
const fwdSpeed = (t, atk) => t.vx * atk;

/** 받을 선수 고르기 (종류마다 점수 기준이 다름) */
function selectPassTarget(p, kind, dir, hasInput) {
  const atk = p.isBlue ? 1 : -1;
  const goalX = atk * FIELD_W / 2;
  const line = offsideLineX(p.isBlue);
  const flank = Math.abs(p.z) > 13 && (goalX - p.x) * atk < 30;
  let best = null, bs = -Infinity;
  const cfg = TUNE[kind === 'cross' ? 'lob' : kind];
  for (const t of (p.isBlue ? teamA : teamB)) {
    if (t === p || t.sentOff) continue;
    const isGk = t.role === 'GK';
    const d = dist2(p, t);
    const [ux, uz] = norm2(t.x - p.x, t.z - p.z);
    const dot = ux * dir[0] + uz * dir[1];
    if (isGk) { // 키퍼에게는 짧은/긴 패스로, 방향키로 키퍼를 정확히 가리킬 때만
      if (!hasInput || (kind !== 'short' && kind !== 'long') || dot < 0.8) continue;
    }
    if (kind === 'short' ? hasInput && dot < 0.05 : dot < (cfg?.cone ?? 0.25)) continue;
    const open = openness(t, p.isBlue);
    const prog = (t.x - p.x) * atk;
    let s;
    if (kind === 'short') {
      // 짧은 패스(S): 예전처럼 거리 제한 없이 방향키 쪽 동료에게 (뒤로 돌리는 먼 패스도 가능)
      const vision = statMul(p, 'vision');
      if (d < 1.5 || d > 48 + vision * 22) continue;
      s = 80 - d * (1.05 - vision * 0.25) + (hasInput ? dot * (48 + vision * 12) : (t.x - p.x) * atk * 0.45 + 25 / (d + 1) + vision * 8);
    } else if (kind === 'long') {
      if (d < TUNE.long.minD || d > TUNE.long.maxD) continue;
      s = dot * 55 + d * 0.6 + open * 2.2 + prog * 0.3;
    } else if (kind === 'lob' || kind === 'cross') {
      if (d < TUNE.lob.minD || d > TUNE.lob.maxD) continue;
      s = dot * 50 + open * 2.5 - Math.abs(d - 25) * 0.3;
      if (flank && inPenaltyBox(t.x, t.z, !p.isBlue)) s += 45; // 측면 → 박스 안 공격수 우선
    } else if (kind === 'through' || kind === 'lobThrough') {
      if (isGk || d < 4 || d > 55) continue;
      if (prog < -3 && !(hasInput && dir[0] * atk < 0)) continue;
      const run = Math.max(0, fwdSpeed(t, atk));          // 앞으로 침투하는 속도
      const ahead = nearestOppDistAhead(t, atk);            // 앞쪽 빈 공간
      s = dot * 40 + run * 140 + Math.min(ahead, 14) * 1.6 + (t.role === 'ST' || t.role === 'WG' ? 10 : 0) - d * 0.25;
      s += throughGap(p, t, 0.5, hasInput ? dir : null, kind === 'lobThrough').score * 1.2; // 수비 사이 틈으로 보낼 수 있는 선수 우선
      if (kind === 'lobThrough') {
        const toLine = (line - t.x) * atk;                  // 수비 라인까지 거리 (+ = 라인이 앞에)
        s += toLine > -2 && toLine < 14 ? 25 - toLine : -10; // 라인 바로 앞에서 뛰어드는 선수
      }
    } else continue;
    if (s > bs) { bs = s; best = t; }
  }
  return best;
}
/** t 앞쪽(공격 방향 반원)에서 가장 가까운 상대까지 거리 */
function nearestOppDistAhead(t, atk) {
  let best = 30;
  for (const o of fieldPlayers(t.isBlue ? teamB : teamA)) {
    if ((o.x - t.x) * atk < -1) continue;
    best = Math.min(best, Math.hypot(o.x - t.x, o.z - t.z));
  }
  return best;
}

/** 땅볼: 초속 v0로 d m 가는 데 걸리는 프레임 */
//  실제 물리로 굴려 봄 (A-1: 받는 선수 예측을 실제 공과 맞춤 · 예전 공식은 마찰을 2배로 잡아 25m 67프레임 → 실제 40).
//  반환값은 예전처럼 '공 시간' 프레임 (부르는 쪽이 / BALL_SPEED로 실제 프레임을 구함)
const _gfMemo = new Map();
function groundFrames(d, v0) {
  if (d <= 0) return 0;
  const key = Math.round(d * 4) * 1000 + Math.round(v0 * 200);
  if (_gfMemo.has(key)) return _gfMemo.get(key);
  const b = { x: 0, z: 0, y: BALL_R, vx: 0, vz: v0, vy: 0, wx: 0, wy: 0, wz: 0, knuckle: false };
  let n = 999;
  for (let i = 1; i <= 600; i++) {
    stepBallPhysics(b);
    if (b.z >= d) { n = i * BALL_SPEED; break; }
    if (Math.abs(b.vz) < 0.005) break;
  }
  if (_gfMemo.size > 4000) _gfMemo.clear();
  _gfMemo.set(key, n);
  return n;
}
/** 땅볼: d m 지점에서 속도가 arrive가 되는 초속 (도착 직전 자연스럽게 감속) */
const groundV0 = (d, arrive) => Math.max(0, d) * (1 - ROLL_F) + arrive;
// 짧은 패스 최고 속도: 가까우면 0.95, 먼 동료(뒤로 돌리는 패스 등)는 닿을 만큼 더 세게 (최대 1.6)
/** 땅볼이 d(m) 굴러가서 멈추게 하는 출발 속도 — 실제 공 물리로 계산 (이분 탐색) */
const _rollMemo = new Map();
function rollDist(v0) {
  // 골대와 안 부딪히게 중앙선(x=0)을 따라 z 방향으로 굴려 봄
  const b = { x: 0, z: 0, y: BALL_R, vx: 0, vz: v0, vy: 0, wx: 0, wy: 0, wz: 0, knuckle: false };
  for (let i = 0; i < 900; i++) { stepBallPhysics(b); if (Math.abs(b.vz) < 0.01) break; }
  return b.z;
}
function rollV0(d) {
  const key = Math.round(d * 4);
  if (_rollMemo.has(key)) return _rollMemo.get(key);
  let lo = 0.05, hi = 4;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (rollDist(m) < d) lo = m; else hi = m; }
  _rollMemo.set(key, hi);
  return hi;
}
// 유저 패스 게이지 → 거리(m): [게이지 0일 때, 가득일 때]
// 스루패스(W · Q+W) 게이지: 게이지 값에 이 배율을 곱해 거리 · 세기를 정함 (꽉 채워도 예전 75% 게이지만큼 — 사용자 요청)
const THROUGH_GAUGE_K = 0.75;
const PASS_GAUGE = new Proxy({}, { get: (_, k) => TUNE[k] && TUNE[k].gMax ? [TUNE[k].gMin, TUNE[k].gMax] : undefined }); // 조정값(TUNE)의 gMin~gMax
const shortCap = d => Math.max(0.95, Math.min(1.6, groundV0(d, 0.15)));

/** 띄운 공: (sx,sz)에서 (tx,tz)에 떨어지게. 정점 높이 apex 이상, 체공 T0 이상. 실제 물리로 보정 */
function loftTo(sx, sz, tx, tz, apex, T0 = 0) {
  const d = Math.max(0.5, Math.hypot(tx - sx, tz - sz));
  const vyMin = Math.sqrt(2 * GRAVITY * apex);
  const T = Math.max(T0, 2 * vyMin / GRAVITY + 1);
  const vy = GRAVITY * (T - 1) / 2;
  const spd = airSpdFor(d, vy, 0, d * (1 - AIR_DRAG) / (1 - Math.pow(AIR_DRAG, T))); // 실제 물리로 4번 보정 (예전 2번)
  return { spd, vy, T };
}

/** 정확도: 종류 기본값 + 거리 · 패스 능력 · 이동 속도 · 방향 정확도 · 체력 */
/** 패스 종류별로 쓰는 능력치 (능력치 설명 기준)
 *  짧은 패스 = 짧은 패스 · 긴 패스/로빙 = 긴 패스 · 크로스 = 크로스 · 스루 = 시야 + 짧은 패스 · 로빙 스루 = 시야 + 긴 패스 */
function passSkill(p, kind) {
  const m = k => statMul(p, k);
  switch (kind) {
    case 'short': return m('shortPass') * 0.8 + m('vision') * 0.2;
    case 'long': case 'lob': return m('longPass') * 0.8 + m('vision') * 0.2;
    case 'cross': return m('crossing') * 0.85 + curveStat(p) * 0.15;
    case 'through': return m('vision') * 0.55 + m('shortPass') * 0.45;
    case 'lobThrough': return m('vision') * 0.5 + m('longPass') * 0.5;
    default: return m('pass');
  }
}
function passError(p, kind, d, align, power, aiExtra = 0) {
  const c = TUNE[kind];
  const skill = clamp(1.35 - passSkill(p, kind) * 0.6, 0.55, 1.4);
  const mv = 1 + TUNE.moveErr * clamp(Math.hypot(p.vx, p.vz) / SPRINT, 0, 1.2);
  const dirK = 1 + TUNE.dirErr * (1 - clamp(align, 0, 1));
  const fat = 1 + staminaFatigue(p) * 1.5;
  const over = power > 0.92 ? 1 + (power - 0.92) * 20 : 1; // 너무 세게 = 크게 빗나감
  return (c.err + d * c.errPerM) * skill * mv * dirK * fat * over * (1 + aiExtra) * footErr(p) * composureErr(p); // 침착성: 압박 중 패스
}
function jitter(x, z, dx, dz, amp) {
  const lat = (Math.random() - 0.5) * 2 * amp, lon = (Math.random() - 0.5) * 1.4 * amp;
  return { x: x - dz * lat + dx * lon, z: z + dx * lat + dz * lon };
}
const inField = (x, z, m = 1) => ({ x: clamp(x, -FIELD_W / 2 + m, FIELD_W / 2 - m), z: clamp(z, -FIELD_H / 2 + m, FIELD_H / 2 - m) });

/** 받는 선수가 공이 도착할 때 있을 곳 (현재 위치 + 속도 × 시간, 발 앞 0.6m) */
function predictAt(t, frames, k = 0.45, maxLead = 3) {
  // 받는 선수는 공을 향해 마중 나오므로 미래 위치는 일부만 반영 (너무 앞에 주면 상대가 먼저 닿음)
  let lx = t.vx * Math.min(frames, 90) * k, lz = t.vz * Math.min(frames, 90) * k;
  const L = Math.hypot(lx, lz);
  if (L > maxLead) { lx *= maxLead / L; lz *= maxLead / L; }
  const [fx, fz] = norm2(t.vx || t.faceX || 0.01, t.vz || t.faceZ || 0);
  return { x: t.x + lx + fx * 0.6, z: t.z + lz + fz * 0.6 };
}

/** 로빙 스루: 수비 라인 뒤, 공격수가 달려가 공 낙하 시점에 닿을 곳 */
function lobThroughPoint(p, t, inputDir) {
  const atk = p.isBlue ? 1 : -1;
  const goalX = atk * FIELD_W / 2;
  const line = offsideLineX(p.isBlue);
  const runSpd = SPRINT * 0.92 * statMul(t, 'speed');
  const gp = throughGap(p, t, 0.6, inputDir, true); // 수비 라인 틈 뒤 공간 쪽으로 (띄우므로 패스 길은 안 따짐)
  let [rx, rz] = norm2(gp.x - t.x, gp.z - t.z);
  if (inputDir) { rx = rx * 0.6 + inputDir[0] * 0.4; rz = rz * 0.6 + inputDir[1] * 0.4; [rx, rz] = norm2(rx, rz); }
  if (rx * atk < 0.35) { rx = atk * 0.35; [rx, rz] = norm2(rx, rz); } // 앞으로는 가야 함
  let best = null, bs = -Infinity;
  for (let L = 5; L <= 30; L += 1) {
    const q = inField(t.x + rx * L, t.z + rz * L, 3);
    q.x = atk > 0 ? Math.min(q.x, goalX - 7) : Math.max(q.x, goalX + 7); // 키퍼 품으로 바로 가지 않게
    const fl = loftTo(p.x, p.z, q.x, q.z, TUNE.lobThrough.apex);
    const runT = Math.max(0, Math.hypot(q.x - t.x, q.z - t.z) - 1) / runSpd;
    let oppT = Infinity;
    for (const o of fieldPlayers(p.isBlue ? teamB : teamA)) {
      const os = (o.role === 'GK' ? SPRINT * 0.8 : SPRINT * 0.85) * statMul(o, 'speed');
      oppT = Math.min(oppT, Math.max(0, Math.hypot(o.x - q.x, o.z - q.z) - 1.2) / os);
    }
    const beyond = (q.x - line) * atk;
    let s = -Math.abs(fl.T + 4 - runT) * 1.2;           // 공 낙하와 공격수 도착을 맞춤
    s += Math.min(oppT - runT, 30) * 0.8;                // 수비보다 먼저
    s += beyond >= TUNE.lobThrough.beyond ? 12 : beyond * 2; // 라인 뒤 공간
    if (s > bs) { bs = s; best = { x: q.x, z: q.z, T: fl.T, runFrames: runT }; }
  }
  return best;
}

/**
 * 공통 패스 실행. kind: short | long | lob | cross | through | lobThrough
 * opts.target: 받을 선수를 이미 정한 경우 (AI) · opts.lead: 스루 목표 (AI)
 * 반환: 받을 선수 (못 하면 null)
 */
function doPass(p, kind, power = 0.5, opts = {}) {
  if (!p || p.sentOff) return null;
  const hasBall = ball.owner === p || ball.holdByGk === p || (phase === 'setpiece' && setpiece?.taker === p);
  if (!hasBall) return null; // 1. 공을 가진 선수만
  const isUser = p.isBlue && !opts.target;
  const { dir, input } = passDir(p, isUser);
  const atk = p.isBlue ? 1 : -1;
  const goalX = atk * FIELD_W / 2;
  if (kind === 'lob' && !opts.target && Math.abs(p.z) > 13 && (goalX - p.x) * atk < 30) kind = 'cross';
  let t = opts.target || selectPassTarget(p, kind, dir, input);
  if (!t && (kind === 'through' || kind === 'lobThrough')) t = selectPassTarget(p, kind, [atk, 0], false); // 앞쪽 침투 선수
  if (!t && kind === 'long') t = selectPassTarget(p, 'short', dir, input);
  if (!t && !opts.target) t = selectPassTarget(p, 'short', dir, false) || nearestTeammate(p, p.isBlue ? teamA : teamB);
  if (!t) return null;
  if (phase === 'play' && isOffsideAtPass(p, t)) { callOffside(p, t); return null; }
  decideKickFoot(p, t.x, t.z);

  const sx = phase === 'setpiece' ? ball.x : p.x, sz = phase === 'setpiece' ? ball.z : p.z;
  const off = phase === 'setpiece' ? 0 : 0.9;
  const aiExtra = p.isBlue && !isUser ? 0 : (!p.isBlue ? dumb(p) * 1.6 * TUNE.aiErr : 0);
  let aim, kick, landT = 0, runTarget = null;
  // 띄운 공은 발 앞 0.9m에서 출발하므로 그만큼 빼고 계산 (낙하지점이 밀리지 않게)
  const Lf = (tx, tz, apex, T0 = 0) => { const [dx, dz] = norm2(tx - sx, tz - sz); return loftTo(sx + dx * off, sz + dz * off, tx, tz, apex, T0); };
  const Lc = (tx, tz, T0 = 0) => loftHeightK(Math.max(0.5, Math.hypot(tx - sx, tz - sz) - off), Lf(tx, tz, TUNE.cross.apex, T0), CROSS_HEIGHT_K); // 크로스: 같은 곳에 CROSS_HEIGHT_K배 높이

  if (kind === 'short' || kind === 'long') {
    const c = TUNE[kind];
    const arrive = c.arrive;
    let a = { x: t.x, z: t.z }, v0 = 0.3, n = 20;
    for (let i = 0; i < 3; i++) {
      a = predictAt(t, n / BALL_SPEED); // 공이 느려진 만큼 받는 선수의 미래 위치
      if (kind === 'long') { // 긴 패스: 받는 선수 앞 빈 공간까지 활용
        const mv = Math.hypot(t.vx, t.vz) > 0.05;
        let [lx, lz] = mv ? norm2(t.vx, t.vz) : norm2(atk + (t.z - nearestOppZ(t)) * 0.02, 0);
        a.x += lx * c.lead; a.z += lz * c.lead;
      }
      const d = Math.hypot(a.x - sx, a.z - sz) - off;
      v0 = clamp(groundV0(d, arrive), c.minSpd, kind === 'long' ? c.maxSpd : shortCap(d));
      n = groundFrames(d, v0);
      if (n > 200) n = 200;
    }
    const d = Math.hypot(a.x - sx, a.z - sz);
    const [dx, dz] = norm2(a.x - sx, a.z - sz);
    const align = input ? dx * dir[0] + dz * dir[1] : 0.8;
    aim = inField(...Object.values(jitter(a.x, a.z, dx, dz, passError(p, kind, d, align, power, aiExtra))), 0.6);
    const d2 = Math.hypot(aim.x - sx, aim.z - sz) - off;
    // 가까워도 너무 느리지 않게 최소 출발 속도 · 게이지(세기)와 패스 능력치만큼 빠르게
    v0 = clamp(groundV0(d2, arrive), c.minSpd, 9) * lerp(0.92, 1.1, power) * (0.9 + passSkill(p, kind) * 0.12);
    v0 = Math.min(v0, kind === 'long' ? c.maxSpd : shortCap(d2));
    kick = [v0, aim.x, aim.z, {}];
  } else if (kind === 'lob') {
    const lob = lobToFeet(p, t, power);
    const fl = Lf(lob.x, lob.z, TUNE.lob.apex, lob.T);
    const [dx, dz] = norm2(lob.x - sx, lob.z - sz);
    aim = inField(...Object.values(jitter(lob.x, lob.z, dx, dz, passError(p, 'lob', Math.hypot(lob.x - sx, lob.z - sz), input ? dx * dir[0] + dz * dir[1] : 0.8, power, aiExtra))));
    const f2 = Lf(aim.x, aim.z, TUNE.lob.apex, lob.T * clamp(1.12 - passSkill(p, 'lob') * 0.15, 0.9, 1.1));
    kick = [f2.spd, aim.x, aim.z, { lift: 0.05, vy: f2.vy }]; landT = f2.T;
  } else if (kind === 'cross') {
    // 박스 안 공격수가 공 떨어질 때 있을 곳 (골 쪽으로 살짝 앞)
    const crossT = clamp(1.06 - statMul(p, 'crossing') * STAT_FX.crossSpd, 0.92, 1.04); // 크로스: 잘 차는 선수는 더 빠르게
    let a = { x: t.x, z: t.z }, T = 40;
    for (let i = 0; i < 3; i++) {
      a = predictAt(t, T / BALL_SPEED, 0.8, 7);
      a.x += atk * 1.2;
      const fl = Lc(a.x, a.z, (24 + Math.hypot(a.x - sx, a.z - sz) * 0.45) * crossT);
      T = fl.T;
    }
    const [dx, dz] = norm2(a.x - sx, a.z - sz);
    aim = inField(...Object.values(jitter(a.x, a.z, dx, dz, passError(p, 'cross', Math.hypot(a.x - sx, a.z - sz), input ? dx * dir[0] + dz * dir[1] : 0.8, power, aiExtra))));
    const f2 = Lc(aim.x, aim.z, (24 + Math.hypot(aim.x - sx, aim.z - sz) * 0.45) * crossT);
    kick = [f2.spd, aim.x, aim.z, { lift: 0.05, vy: f2.vy }]; landT = f2.T;
  } else if (kind === 'through') {
    const lead = opts.lead || throughLeadPoint(p, t, power, input ? dir : [0, 0]);
    const [dx, dz] = norm2(lead.x - sx, lead.z - sz);
    const d = Math.hypot(lead.x - sx, lead.z - sz);
    aim = inField(...Object.values(jitter(lead.x, lead.z, dx, dz, passError(p, 'through', d, input ? dx * dir[0] + dz * dir[1] : 0.8, Math.min(power, 0.9), aiExtra))), 2);
    const spd = groundPassSpeed(Math.hypot(aim.x - sx, aim.z - sz) - off, lead.runFrames + 8) * (0.94 + statMul(p, 'shortPass') * 0.08);
    kick = [spd, aim.x, aim.z, {}];
    runTarget = { x: lead.x, z: lead.z, ttl: Math.ceil(lead.runFrames + 40) };
  } else if (kind === 'lobThrough') {
    const q = lobThroughPoint(p, t, input ? dir : null);
    if (!q) return null;
    const [dx, dz] = norm2(q.x - sx, q.z - sz);
    aim = inField(...Object.values(jitter(q.x, q.z, dx, dz, passError(p, 'lobThrough', Math.hypot(q.x - sx, q.z - sz), input ? dx * dir[0] + dz * dir[1] : 0.8, power, aiExtra))), 2);
    const f2 = Lf(aim.x, aim.z, TUNE.lobThrough.apex);
    kick = [f2.spd, aim.x, aim.z, { lift: 0.05, vy: f2.vy }]; landT = f2.T;
    runTarget = { x: q.x, z: q.z, ttl: Math.ceil(q.T + 40) };
  } else return null;

  // 유저 패스: 세기와 거리는 받는 선수까지의 거리가 아니라 '게이지'로 정함 (방향만 받는 선수 쪽)
  const userGauge = isUser && (phase === 'play' || fkPassInPlay()) && !!PASS_GAUGE[kind]; // 프리킥 패스도 인플레이처럼 게이지로
  if (userGauge) {
    const [g0, g1] = PASS_GAUGE[kind];
    const gp = kind === 'through' || kind === 'lobThrough' ? power * THROUGH_GAUGE_K : power; // 스루패스는 게이지 75%로
    let dg = lerp(g0, g1, clamp(gp, 0, 1)) * (0.96 + passSkill(p, kind) * 0.05);
    // 받을 동료가 게이지 거리보다 훨씬 멀면 조금만 보정 (모자란 거리의 20%, 최대 6m)
    const dWant = Math.hypot(aim.x - sx, aim.z - sz);
    if (dWant > dg) dg += Math.min(6, (dWant - dg) * 0.2);
    const [ux, uz] = norm2(aim.x - sx, aim.z - sz);
    aim = inField(sx + ux * dg, sz + uz * dg, 0.6);
    const d3 = Math.hypot(aim.x - sx, aim.z - sz);
    if (kind === 'short' || kind === 'long' || kind === 'through') {
      kick = [rollV0((d3 - off) * 1.25 + 3) * (PASS_SPEED_K[kind] || 1), aim.x, aim.z, {}]; // 게이지 거리에 힘 있게 도착하고 조금 더 굴러가 멈추도록 (실제 물리로 계산) · S는 PASS_SPEED_K배 빠르게
    } else {
      let f3 = kind === 'cross' ? Lc(aim.x, aim.z) : Lf(aim.x, aim.z, TUNE[kind].apex);
      if (kind === 'lob') f3 = Lf(aim.x, aim.z, TUNE.lob.apex, f3.T * LOB_AIR_K); // 로빙 A: 같은 곳에 더 오래 떠서
      kick = [f3.spd, aim.x, aim.z, { lift: 0.05, vy: f3.vy }]; landT = f3.T;
    }
    if (runTarget) runTarget = { x: aim.x, z: aim.z, ttl: runTarget.ttl };
  }
  kickFrom(p, kick[0], kick[1], kick[2], kick[3]);
  stats.passes[p.isBlue ? 0 : 1]++;
  ball.pass = { id: ++passSeq, kind, from: p, to: t, team: p.isBlue, x: aim.x, z: aim.z, t0: simTime };
  emitEvent('pass', { kind, from: p, to: t, msg: `${PASS_NAME[kind]} ${pname2(p)} → ${pname2(t)}` });
  // 5. 받는 선수는 도착 예상 지점으로
  t.expectPass = 110;
  if (landT) {
    const m = kind === 'cross' || (kind === 'lob' && userGauge) ? loftMeetPoint(MEET_Y) : null; // 높아진 크로스 · 로빙 A: 공이 받을 높이로 내려오는 곳에서 기다림
    t.lobLand = { x: m ? m.x : aim.x, z: m ? m.z : aim.z, ttl: Math.ceil(landT + 20) };
  }
  if (runTarget) t.runTarget = runTarget;
  if (p.isBlue) { pendingReceiver = t; if (isUser) setActive(t); }
  return t;
}
function nearestOppZ(t) {
  let best = null, bd = Infinity;
  for (const o of fieldPlayers(t.isBlue ? teamB : teamA)) { const d = Math.hypot(o.x - t.x, o.z - t.z); if (d < bd) { bd = d; best = o; } }
  return best ? best.z : t.z;
}
/** 패스 결과: success(받을 선수) · success_other(우리 다른 선수) · intercept · out */
function resolvePass(result, by = null) {
  const ps = ball.pass;
  if (!ps) return;
  ball.pass = null;
  const ti = ps.team ? 0 : 1;
  stats.passOk = stats.passOk || [0, 0];
  stats.intercepts = stats.intercepts || [0, 0];
  if (result === 'success' || result === 'success_other') stats.passOk[ti]++;
  if (result === 'intercept') stats.intercepts[ti ? 0 : 1]++;
  const txt = { success: '성공', success_other: '성공 (다른 동료)', intercept: '가로채기', out: '실패 (아웃)' }[result];
  emitEvent('pass_result', { kind: ps.kind, result, by, msg: `${PASS_NAME[ps.kind]} ${txt}${by ? ` — ${pname2(by)}` : ''}` });
}
