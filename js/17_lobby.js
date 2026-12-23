// APEX FOOTBALL — 17_lobby.js
// 메뉴 UI · 로비 선수 조작
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 메뉴 UI =====
const menuRoot = $('menu-root');
const menuTitle = $('menu-title');
const menuTeam = $('menu-team');
const menuSquad = $('menu-squad');
const colorGrid = $('color-grid');
const formationChips = $('formation-chips');
const playerListEl = $('player-list');
const MENU_PHASES = new Set(['intro', 'login', 'club_setup', 'menu', 'league_select', 'squad_setup', 'apc', 'training', 'shop', 'items', 'pm', 'club_info']);
function inMenus() { return MENU_PHASES.has(phase); }

/** 로비 배경: 우리 팀 주장(전술 「전담 역할」 · 지정 안 하면 오버롤 최고) 한 명만 공 앞에 서 있음 — 방향키로 조종 */
function setupLobbyScene() {
  let star = null;
  if (userSetup?.lineup?.xi?.length === 11 && userSetup.roster) {
    // 라인업이 바뀐 뒤 아직 경기 선수를 다시 만들지 않았으면 다시 만듦 (주장 겉모습 · 능력치가 맞게)
    if (teamA.length !== 11 || teamA.some((p, i) => p.uid !== (userSetup.roster[xiR(i)]?.uid ?? null))) rebuildTeamsFromSetup();
    star = teamA[userSetup.lineup.xi.indexOf(captainR())] || null;
  }
  star = star || teamA.find(p => p.role === 'ST') || teamA[9];
  ensureStadium(userSetup?.colorId || 'blue'); // 로비 = 내 홈구장
  for (const p of allPlayers()) p.mesh.visible = p === star;
  referee.mesh.visible = false;
  if (star) { star.sentOff = false; star.kickAnim = 0; star.touchAnim = 0; }
  activeIdx = teamA.indexOf(star);
  lobby.star = star; lobby.tp = false; lobby.idle = 0;
  lobbyReset();
}

// ===================== 로비: 배경 선수 조작 (방향키 이동 · D 슛) =====================
// 홈 화면이 열려 있고 다른 창 · 글자 입력이 없을 때만. 위쪽 골대(+x) 반코트 안에서만 움직임 (중앙선 · 경기장 밖으로 못 나감).
// 방향키를 누르면 카메라가 선수 뒤 3인칭(골대를 바라봄)으로 바뀌고, 5초 동안 조작이 없거나 다른 메뉴를 열면 원래 로비 카메라 + 시작 위치로.
const LOBBY = {
  home: { x: FIELD_W / 4, z: 0 },                              // 시작 자리: 위쪽 골라인과 센터 서클의 딱 중간, 골대를 바라봄
  area: { x0: 0.5, x1: FIELD_W / 2 - 0.5, z: FIELD_H / 2 - 0.5 }, // 움직일 수 있는 곳 (중앙선 ~ 골라인, 터치라인 안)
  cheer: 0.45,                   // 골 넣었을 때 짧은 환호 크기 (0~1)
  ballBack: 150,                 // 슛한 공이 경기장 안에 멈춰 있을 때 발밑으로 돌아오기까지 (프레임, 60 = 1초)
  outBack: 60,                   // 공이 밖으로 나가거나 골이 들어가면 이만큼 뒤 발밑으로 (프레임)
  idleSec: 5,                    // 이 시간(초) 동안 조작이 없으면 원래 로비 카메라로
  // 3인칭 카메라: 선수 뒤 back(m) · 높이 h(m)에서 선수 앞 ahead(m) · 높이 lookH(m)를 봄. follow = 따라가는 부드러움
  tp: { back: 6.5, h: 3.0, ahead: 12, lookH: 0.5, follow: 0.07, turn: 0.06 },
};
const lobby = { star: null, dir: null, shot: null, ch: null, ballT: 0, keyD: false, tp: false, idle: 0, outT: 0 }; // idle = 마지막 조작 시각(ms)
/** 지금 로비 조작을 받아도 되나 */
function lobbyCtlOn() {
  if (phase !== 'menu' || !lobby.star || !menuRoot?.classList.contains('show') || menuRoot.classList.contains('dim')) return false;
  if (!menuTitle || menuTitle.style.display === 'none') return false;
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return false;
  // 홈 위에 떠 있는 창(설정 · 가이드 · 구매 · 상자 개봉 등)이 있으면 조작 안 함
  for (const el of document.querySelectorAll('#game-wrap > .show, body > .show, #game-wrap > div.show')) if (el.id !== 'toast' && el.id !== 'menu-root' && el.id !== 'pshot' && !el.contains(menuRoot)) return false; // 파워슛 게이지 막대는 창이 아님
  return true;
}
/** 선수 · 공을 시작 자리로 (골대를 바라봄) */
function lobbyReset() {
  const p = lobby.star; if (!p) return;
  p.x = LOBBY.home.x; p.z = LOBBY.home.z; p.vx = p.vz = 0; p.drib = null;
  p.faceX = 1; p.faceZ = 0;
  lobby.shot = null; lobby.knock = false; lobby.ballT = 0; lobby.outT = 0; lobby.ch = null; lobby.keyD = false; if (pshot?.lobby) pshot = null;
  resetBall(p.x + 0.6, p.z + 0.12);
}
/** 3인칭 카메라 기준 앞(골대 쪽) 방향 */
function lobbyFwd(p) { return norm2(FIELD_W / 2 - p.x, -p.z); }
/** 매 프레임(1/60초): 로비 선수 이동 · 드리블 · 슛 */
function updateLobbyPlay() {
  const p = lobby.star;
  if (!p) return;
  if (p.kickAnim > 0) p.kickAnim--;
  stepKickYaw(p); // 슛할 때 몸 돌림 (겉모습만)
  if (p.touchAnim > 0) p.touchAnim--;
  const on = lobbyCtlOn();
  if (!on) { keys.ArrowUp = keys.ArrowDown = keys.ArrowLeft = keys.ArrowRight = false; lobby.ch = null; if (pshot?.lobby) pshot = null; }
  const iu = (on && keys.ArrowUp ? 1 : 0) - (on && keys.ArrowDown ? 1 : 0), ir = (on && keys.ArrowRight ? 1 : 0) - (on && keys.ArrowLeft ? 1 : 0);
  const moving = iu || ir;
  // 3인칭 켜기 · 끄기 (끌 때 선수 · 공은 시작 자리로)
  const now = performance.now();
  if (on && (moving || keys.KeyD)) { lobby.tp = true; lobby.idle = now; }
  else if (lobby.tp && (!on || now - lobby.idle > LOBBY.idleSec * 1000)) { lobby.tp = false; lobbyReset(); return; } // 실제 시간 기준
  // 방향키 → 지금 보이는 화면 기준 (카메라가 실제로 보는 방향: ↑ 화면 안쪽 · ↓ 바깥쪽 · ← → 화면 왼쪽 · 오른쪽).
  //  카메라가 돌아가는 중이거나 3인칭으로 바뀌는 순간에도 항상 화면과 맞음. 선수는 달리는 쪽을 봄
  const [fx, fz] = norm2(camLook.x - camera.position.x, camLook.z - camera.position.z);
  const rx = -fz, rz = fx;
  const [dx, dz] = norm2(fx * iu + rx * ir, fz * iu + rz * ir);
  lobby.dir = (iu || ir) ? [dx, dz] : null; // 발밑 화살표 = 실제로 움직이는 방향
  // 이동: 경기와 같은 규칙 (humanTopSpeed · steerHuman — 방향키 = 가벼운 드리블 · E = 질주 드리블 · 공이 굴러갈 자리로 가서 터치 · 가속력 · 민첩성)
  const sprint = !!(on && moving && keys.KeyE);
  const owns = !lobby.shot;
  if (owns) { ball.owner = p; ball.holdByGk = null; }
  p.sprinting = sprint && moving;
  if (p.dturn) dturnBody(p, humanTopSpeed(p, sprint)); // 반대 방향 턴 중 (경기와 같음)
  else if (moving) steerHuman(p, dx, dz, humanTopSpeed(p, sprint), FIXED_DT, owns);
  else { p.vx *= 0.75; p.vz *= 0.75; }
  const A = LOBBY.area;
  const nx = clamp(p.x + p.vx, A.x0, A.x1), nz = clamp(p.z + p.vz, -A.z, A.z); // 중앙선 · 골라인 · 터치라인에서 막힘
  if (nx !== p.x + p.vx) p.vx = 0; if (nz !== p.z + p.vz) p.vz = 0; // 막힌 쪽 속도는 0 (공이 혼자 앞서 나가지 않게)
  p.x = nx; p.z = nz;
  if (lobby.shot) {
    ball.owner = null;
    // 드리블하다 놓친 공(루즈볼): 굴러가다가 선수가 다시 닿으면 잡음 (경기와 같음)
    const slowEnough = !lobby.knock || Math.hypot(ball.vx, ball.vz) * BALL_SPEED <= Math.max(Math.hypot(p.vx, p.vz), 0.05) * 1.02; // 치고 달리기: 공이 선수보다 느려진 뒤에 잡음 (경기 tryPossess와 같음)
    if (lobby.shot === 'loose' && slowEnough && ball.y < 0.6 && Math.hypot(ball.x - p.x, ball.z - p.z) < DRIBBLE.touchR + 0.15) {
      lobby.shot = null; lobby.knock = false; lobby.ballT = 0; lobby.outT = 0; p.drib = null;
      ball.vy = 0; ball.y = BALL_R; ball.owner = p; updateDribble(); ball.owner = null;
      return;
    }
    // 슛한 공: 물리대로 날아감. 골문 안으로 들어가면 그물에서 멈춤 · 밖으로 나가거나 골이면 잠시 뒤 발밑으로
    const wasIn = ball.x <= FIELD_W / 2;
    stepBallPhysics(ball); // 골대 · 그물 충돌 포함 (그물이 출렁임 — updateNets)
    if (wasIn && ball.x > FIELD_W / 2 && Math.abs(ball.z) < GOAL_W / 2 && ball.y < GOAL_H) {
      lobby.outT = 1; sndNet(Math.min(1, Math.hypot(ball.vx, ball.vz) + 0.3)); sndCheer(LOBBY.cheer); // 골: 그물 소리 + 짧은 환호 (문구 없음)
    }
    const out = Math.abs(ball.x) > FIELD_W / 2 || Math.abs(ball.z) > FIELD_H / 2;
    if (out && !lobby.outT) lobby.outT = 1;
    if (lobby.outT) lobby.outT++;
    if (++lobby.ballT > LOBBY.ballBack || lobby.outT > LOBBY.outBack) {
      lobby.shot = null; lobby.knock = false; lobby.ballT = 0; lobby.outT = 0;
      ball.vx = ball.vz = ball.vy = 0; ball.y = BALL_R;
      ball.x = p.x + (p.faceX || 1) * 0.6; ball.z = p.z + (p.faceZ || 0) * 0.6; ball.trap = null;
    }
    return;
  }
  // 드리블 (경기와 같은 툭툭 치기) — 공이 너무 멀어지면(DRIBBLE.lose) 루즈볼로 굴러감
  ball.owner = p; ball.holdByGk = null;
  updateDribble();
  if (!ball.owner) { lobby.shot = 'loose'; lobby.ballT = 0; return; }
  ball.owner = null;
  // Shift = 치고 달리기 (경기와 같음: 달리는 도중에만 · 공이 최대 4m · E 질주 중 6m 앞섬 · 쫓는 속도 = E 드리블 속도)
  const shNow = on && (keys.ShiftLeft || keys.ShiftRight), shEdge = shNow && !lobby.keyShift;
  lobby.keyShift = shNow;
  if (shEdge && moving && !pshot?.lobby && !lobby.ch && lobbyKnock(p, dx, dz)) return;
  // 슛 — 경기와 같은 키: D 누른 시간 = 높이 · Z+D 감아차기 · F+D 파워슛(게이지 도는 중 D 한 번 더). 구석은 ← → (화면 기준)
  const dNow = on && keys.KeyD, dEdge = dNow && !lobby.keyD;
  lobby.keyD = dNow;
  if (pshot?.lobby) {
    pshot.t += 1 / TUNE.gauge.pshot;
    if (!pshot.released) { if (dNow) pshot.hold = Math.min(1.2, pshot.hold + 1 / TUNE.gauge.pshotHold); else pshot.released = true; } // 처음 D를 누르고 있는 시간 = 높이 (경기와 같음)
    if (!on) pshot = null;
    else if ((dEdge && pshot.released) || pshot.t >= 1) { const ps = pshot; pshot = null; ps.t = Math.min(1, ps.t); pshotShowResult(ps); lobbyKick('power', ps.t, ps.hold); }
  } else if (dEdge && on && keys.KeyF) {
    const [fx, fz] = norm2(p.faceX || 1, p.faceZ || 0);
    pshot = { t: 0, p, fx, fz, lobby: true, hold: 0, released: false }; // 경기와 같은 파워슛 게이지 UI (#pshot)
  } else if (dEdge) lobby.ch = { action: keys.KeyZ ? 'finesse' : 'shoot', power: 0 };
  if (pshot?.lobby) { p.faceX = pshot.fx; p.faceZ = pshot.fz; } // 파워슛 준비 중엔 몸 방향 고정
  if (lobby.ch) {
    if (!on) lobby.ch = null;
    else if (dNow) lobby.ch.power = Math.min(1, lobby.ch.power + 1 / TUNE.gauge.charge);
    else { const c = lobby.ch; lobby.ch = null; lobbyKick(c.action, c.power); }
  }
}
/** 로비 치고 달리기: knockOn과 같은 세기 계산 (공은 굴러가는 공 — 선수보다 느려진 뒤 다시 잡음) */
function lobbyKnock(p, dx, dz) {
  if ((p.knockCd || 0) > simFrame || Math.hypot(p.vx, p.vz) < KNOCK.minSpd || Math.hypot(ball.x - p.x, ball.z - p.z) > DRIBBLE.reach) return false;
  const K = KNOCK, drib = clamp(statMul(p, 'dribbling'), 0, 1.2), sprint = !!keys.KeyE;
  const d = lerp(K.dist[0], K.dist[1], sprint ? 1 : 0) * (1 + (Math.random() * 2 - 1) * K.wobble * clamp(1.1 - drib, 0, 1));
  const [vw, vs] = ownRunSpeeds(p), vr = (sprint ? vs : vw) * dribSpeedMul(p, sprint); // 쫓는 속도 = 드리블 속도 (경기 knockOn과 같음)
  const v0 = knockV0(d, vr, Math.hypot(p.vx, p.vz), STAT_FX.accel.lo + sm(p, 'accel') * STAT_FX.accel.k, Math.max(0, (ball.x - p.x) * dx + (ball.z - p.z) * dz));
  p.faceX = dx; p.faceZ = dz;
  Object.assign(ball, makeLaunch(ball.x, ball.z, BALL_R, dx, dz, v0, 0, null));
  ball.owner = null; ball.trap = null; ball.knuckle = false; ball.curl = 0; ball.powerShot = false; ball.lastShot = false;
  p.kickAnim = 12; p.kickLeft = p.preferredFoot === 'left'; p.drib = null; p.knockCd = simFrame + K.cd;
  lobby.shot = 'loose'; lobby.knock = true; lobby.ballT = 0; lobby.outT = 0;
  sndKick(0.5);
  return true;
}
/** 로비 슛: 위쪽 골대(+x)를 향해 경기와 같은 계산으로 참 (키퍼 없음 · 기록 · 해설 없음) */
// 로비 슛 조준 설정 (사용자 요청 '대각선으로 움직이며 찬 슛이 빗나감' 수정)
//  예전: ← → 구석 = 게이지 · 결정력에 따라 가운데에서 약 3.8~4.2m → 기둥(3.66m) 밖이라 ← · → · 대각선 슛이 거의 다 빗나감
//  지금: 일반 D슛 구석 = 경기와 같은 구석(SHOT_AIM: 기둥 안쪽 0.45m · 결정력만큼 가운데로 몰림 · aimShotZ)
const LOBBY_SHOT = {
  diagCorner: true, // 대각선(↖ ↗ ↙ ↘)도 ← → 성분대로 구석 (false = 대각선은 가운데)
};
function lobbyKick(kind, power, hold = 0) {
  const p = lobby.star, goalX = FIELD_W / 2;
  const [cfx, cfz] = norm2(camLook.x - camera.position.x, camLook.z - camera.position.z);
  const diag = (keys.ArrowUp || keys.ArrowDown) && !LOBBY_SHOT.diagCorner;
  const sideKey = diag ? 0 : (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  const sideZ = sideKey * (Math.sign(cfx) || 1); // 화면 오른쪽 = 카메라 오른쪽 벡터(-cfz, cfx)의 z 방향
  const finish = statMul(p, 'finishing'), shotPow = statMul(p, 'shotPower'), curve = curveStat(p);
  let tz, ty, spd, spin, vy0 = 0.12, curl = 0, isPower = false, fin = null;
  const tk = shotTurnK(p, goalX, sideZ * (GOAL_W / 2 - SHOT_AIM.cornerIn)); // 몸 방향과 슛 방향 차이 감점 (경기와 같음 · SHOT_BODY)
  if (kind === 'shoot') {
    const G = TUNE.shot;
    ty = shotHoldY(power);
    ty += gauss() * 0.1 * clamp(1.4 - finish, 0.4, 1.2) * tk.err;
    if (sideZ) tz = aimShotZ(sideZ, finish, tk.err); // 구석: 경기와 같은 계산 (골대 안 구석 · 결정력 낮으면 가운데 쪽 · 흩어짐)
    else tz = (Math.random() - 0.5) * GOAL_W * 0.08 * clamp(1.4 - finish, 0.35, 1.2) * tk.err; // 가운데: 예전 그대로 (× 꺾어 차기 오차)
    if (power > G.barMax) tz += Math.sign(tz || (Math.random() - 0.5)) * GOAL_W * (power - G.barMax) * 0.8;
    spd = powerRange(SHOT_ARC.minSpd, 1.55, Math.min(power, 0.85)) * (0.88 + shotPow * 0.2) * SHOT_ARC.spd * tk.pow;
    spin = { side: 0, top: -(SHOT_ARC.back + Math.min(power, 0.8) * SHOT_ARC.backK) };
  } else if (kind === 'finesse') {
    const sgn = sideZ || -(Math.sign(p.z) || (Math.random() < 0.5 ? -1 : 1)); // 기본: 먼 쪽 포스트
    tz = sgn * (GOAL_W / 2 - 0.55);
    const [ddx, ddz] = norm2(goalX - p.x, tz - p.z);
    const sideMag = 0.2 + curve * 0.55;
    const dSpd = powerRange(SHOT_ARC.minSpd, 1.55, Math.min(power, 0.85)) * (0.88 + shotPow * 0.2) * SHOT_ARC.spd; // 같은 게이지 로비 D슛 속도
    curl = Math.min(1, sideMag * curve * 1.4);
    // 경기와 같은 규칙: 같은 게이지 일반 D슛보다 FINESSE.yAdd만 높게 · spdK배 속도
    const fs = solveFinesse(p, goalX, tz, power, dSpd, curlToward(ddx, ddz, 0, -sgn) * sideMag * SHOT_ARC.finCurl * FINESSE.curlComp, tk.pow);
    fin = fs; spd = fs.spd; spin = fs.spin;
  } else {
    // 파워슛: 게이지가 초록에서 벗어난 정도대로 — 경기와 같음
    isPower = true;
    tz = sideZ ? sideZ * GOAL_W * 0.33 : (Math.random() - 0.5) * GOAL_W * 0.4;
    ty = shotHoldY(hold, PSHOT_HEIGHT.lowY, PSHOT_HEIGHT.highY); // 처음 D를 누른 시간 = 높이 (경기와 같음)
    tz += gauss() * (0.12 + (1 - finish) * 0.6) * tk.err; ty += gauss() * 0.15 * tk.err;
    [tz, ty] = pshotMissApply(power, tz, ty); // 노랑 · 빨강 = 초록에서 벗어난 만큼 흩어지고 뜸 (경기와 같음)
    spd = 1.62 * 1.128 * (0.88 + shotPow * 0.22) * SHOT_ARC.pwrSpd * tk.pow;
    spin = { side: 0, top: SHOT_ARC.pwrTop }; vy0 = 0.14;
  }
  const sol = fin || solveShot(p, goalX, tz, Math.max(0.15, ty), spd, vy0, spin);
  const atBall = shotFromBall(p); // 조준 계산(solveShot)과 같은 출발 자리 — 공을 가진 채면 실제 공 자리
  const [dx, dz] = atBall ? norm2(goalX - ball.x, sol.aimZ - ball.z) : norm2(goalX - p.x, sol.aimZ - p.z);
  const sx = atBall ? ball.x : p.x + dx * 0.9, sz = atBall ? ball.z : p.z + dz * 0.9;
  Object.assign(ball, makeLaunch(sx, sz, BALL_R, dx, dz, spd * SHOT_SPEED_SCALE, sol.vy, spin));
  ball.owner = null; ball.holdByGk = null; ball.trap = null; ball.knuckle = false; ball.curl = curl; ball.powerShot = isPower;
  ball.lastShot = false; ball.kt = 0; ball.kph = Math.random() * Math.PI * 2;
  if (SHOT_BODY.on) shotBodyTurn(p, dx, dz); else { p.faceX = dx; p.faceZ = dz; } // 몸(달리는) 방향 그대로 · 겉모습만 조금 (경기와 같음)
  p.kickAnim = 14; p.kickLeft = p.preferredFoot === 'left'; p.drib = null;
  glbKickCue(p, { isShot: true, lead: GLB_ACT.kickLead }); // 새 모델 슛 동작 (겉모습만)
  lobby.shot = true; lobby.knock = false; lobby.ballT = 0; lobby.outT = 0;
  sndKick(Math.min(1.4, spd / 1.3));
}
// 로비에서는 방향키 · D로 페이지가 움직이거나 버튼이 눌리지 않게
window.addEventListener('keydown', ev => {
  if (!lobbyCtlOn()) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyD', 'Space', 'Tab'].includes(keyCodeOf(ev.code)) || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code)) ev.preventDefault();
}, true);

function crestSvg(css, letter) {
  return `<defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.35"/><stop offset="1" stop-color="#000" stop-opacity="0.25"/></linearGradient></defs>
    <path d="M32 2 L60 10 L58 40 C56 56 44 65 32 70 C20 65 8 56 6 40 L4 10 Z" fill="#0a1024" stroke="#fff" stroke-width="2.5"/>
    <path d="M32 8 L54 14 L52 39 C50 52 41 59 32 63 C23 59 14 52 12 39 L10 14 Z" fill="${css}"/>
    <path d="M32 8 L54 14 L52 39 C50 52 41 59 32 63 C23 59 14 52 12 39 L10 14 Z" fill="url(#cg)"/>
    <circle cx="32" cy="34" r="12" fill="none" stroke="#fff" stroke-width="2"/>
    <text x="32" y="39.5" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="900" font-size="15" fill="#fff">${letter}</text>
    <text x="32" y="57" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="7" fill="#fff" letter-spacing="1">FC</text>`;
}
function escapeHtml(t) {
  return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function updateLobby() {
  const home = colorById(userSetup.colorId || 'blue');
  if (!userSetup.oppColorId) userSetup.oppColorId = pickOppColor(home.id);
  const away = colorById(userSetup.oppColorId);
  const lg = currentLeague();
  const set = (id, v) => { const e = $(id); if (e) e.textContent = v; };
  const crest = $('club-crest');
  if (crest) crest.innerHTML = crestSvg(home.css, escapeHtml(teamName(true).slice(0, 1)));
  set('club-name', teamName(true));
  set('club-user', currentUser || '-');
  set('club-lv', `Lv.${ensureClub().lv}`);
  set('bottom-user', currentUser || '-');
  set('nm-form', userSetup.formation);
  animNum($('coin-amt'), userSetup.coins || 0);
  animNum($('scoin-amt'), userSetup.scoins || 0);
  set('nm-home', teamName(true));
  set('nm-away', `${away.name} CPU`);
  set('nm-info', `최근 리그: ${lg.name} · 상대 능력치 ${lg.base}`);
  const hs = $('nm-home-shirt'), as = $('nm-away-shirt');
  if (hs) hs.style.background = home.css;
  if (as) as.style.background = away.css;
}

let pkOnly = false; // 로비의 '승부차기' 모드

function toast(msg, ms = 1800) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms);
}
