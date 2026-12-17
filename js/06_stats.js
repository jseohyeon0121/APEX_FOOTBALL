// APEX FOOTBALL — 06_stats.js
// 능력치 차이 체감 · 능력치 효과(STAT_FX) · 경기 기록 · 포메이션 · 리플레이
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 능력치 차이 체감 (숫자는 여기서 바꾸면 됨) =====
// 경기 속 능력치 효과(속도 · 슛 · 패스 · 태클 · 키퍼 …)는 그 경기 22명 평균에서 벌어진 만큼의 STAT_GAP배만 반영.
//  1 = 예전 그대로, 0.5 = 차이가 절반 (예: 65 대 75 → 67.5 대 72.5처럼 움직임). 체력 감소는 그대로.
const STAT_GAP = 0.2; // (예전 0.5 → 0.4 → 0.2: 능력치 50과 100의 차이를 절반으로 — 사용자 요청. 평균보다 낮은 선수는 조금 올라가고 높은 선수는 조금 내려감)
const STAT_MAX = 200; // 능력치 한계치 (강화 · 훈련 · 특훈을 더해도 이 값까지)
// 키퍼 전용 능력치: 22명 평균이 아니라 '두 키퍼끼리' 평균을 기준으로 비교 (필드 선수의 GK 능력치는 10~30이라 기준이 낮아지던 문제)
const GK_STAT_KEYS = new Set(['gkDiving', 'gkHandling', 'gkKick', 'gkReflex', 'gkPos', 'diving', 'handling', 'gkKicking', 'gkPositioning', 'reaction']);
let statCenterCache = null;
function statCenter(key, gk = false) {
  if (!statCenterCache || statCenterCache.a !== teamA || statCenterCache.b !== teamB) statCenterCache = { a: teamA, b: teamB, v: {} };
  const c = statCenterCache.v;
  const ck = gk ? 'gk:' + key : key;
  if (c[ck] === undefined) {
    const L = [...teamA, ...teamB].filter(q => q.customStats && (!gk || q.role === 'GK'));
    c[ck] = L.length ? L.reduce((s, q) => s + (q.customStats[key] ?? STAT_BASE), 0) / L.length : null;
  }
  return c[ck];
}
function statMul(p, key) {
  const raw = Math.min(STAT_MAX, p?.customStats?.[key] ?? STAT_BASE);
  // 경기 선수만 (로비 · 선수팩 연출은 그대로) · 키퍼 전용 능력치는 키퍼끼리 기준 (필드 선수의 '반응'은 22명 기준)
  const gkKey = GK_STAT_KEYS.has(key) && (key !== 'reaction' || p?.role === 'GK');
  const ctr = teamA.includes(p) || teamB.includes(p) ? statCenter(key, gkKey) : null;
  const v = (ctr == null ? raw : ctr + (raw - ctr) * STAT_GAP) - staminaPenalty(p);
  return Math.max(40, v) / STAT_REF * (p?.ctWeak && GK_STAT_KEYS.has(key) ? CT.gkWeak : 1); // 조작 튜토리얼 상대 키퍼는 약하게
}
// ===================== 능력치 효과 설정값 (숫자는 여기서 바꾸면 됨) =====================
// 배율 = statMul (경기 22명 · 키퍼끼리 평균 기준, 차이는 STAT_GAP배) — 보통 선수 약 0.55~0.8
const STAT_FX = {
  accel: { lo: 0.06, k: 0.15 },          // 가속력: 프레임마다 목표 속도로 맞추는 비율 = lo + 가속×k (0.65 → 최고 속력 90%까지 약 0.3초)
  turn: { lo: 0.55, agi: 0.7, bal: 0.15, drib: 0.25 }, // 방향 전환 속도 배율 = lo + 민첩성×agi + 밸런스×bal (공을 몰면 × (0.85 + 드리블×drib))
  aiTurn: { lo: 0.1, agi: 0.3, bal: 0.06 }, // AI: 꺾을 때 속도 벡터를 맞추는 비율
  gkGetUp: 18,                           // 키퍼: 다이빙 뒤 일어나는 시간(프레임) = (1.2 − 민첩성) × gkGetUp
  stumble: 14,                           // 태클로 공을 뺏기면 비틀거리는 시간(프레임) = (1.1 − 밸런스) × stumble
  carrier: { drib: 0.6, bal: 0.25, agi: 0.15 }, // 태클을 버티는 힘 = 드리블·밸런스·민첩성 비중
  strength: 0.6,                         // 태클 · 공중볼에서 몸싸움 차이 배율 (+0.1 차이 = ±6%)
  jump: { base: 1.95, k: 0.55, gkBase: 0.3, gkK: 0.4 }, // 헤딩 닿는 높이 = base + 점프×k (+키) · 키퍼 점프 = gkBase + 점프×gkK
  stamina: { drain: 1.45, k: 0.6, regen: 0.4, rk: 0.9 }, // 질주 소모 × (drain − 스태미너×k) · 회복 × (regen + 스태미너×rk)
  aggression: { lunge: 0.55, lungeK: 0.75, press: 0.25, foul: 0.06 }, // 적극성: 몸 던지는 빈도 × (lunge + 적극×lungeK) · 압박 선수 고르기 · 파울 +
  composure: { dist: 3.5, k: 0.9, fin: 0.4 }, // 침착성: 상대가 3.5m 안이면 압박 → 슛 · 패스 오차 × (1 + 압박 × clamp(1.35 − 침착성×1.1) × k) · 일반 D는 결정력에서 (배율−1)×fin 만큼 뺌
  intercept: { k: 0.8, min: -0.25, max: 0.35 }, // 가로채기: 상대 패스에 닿는 범위 + (가로채기 − 0.65) × k m
  react: 18,                             // 반응 속도: 공이 갑자기 바뀐 뒤(블록 · 선방 · 튕김) AI가 움직이기까지 = (1.05 − 반응) × react 프레임
  looseReach: 0.3,                       // 반응 속도: 루즈볼에 닿는 범위 + (반응 − 0.65) × looseReach m
  marking: { k: 0.12 },                  // 대인 수비: 공 가진 상대를 따라갈 때 속도 × (0.94 + 대인×k)
  longShot: { from: 16, span: 12 },      // 16m부터 28m까지 정확도 기준이 결정력 → 중거리 슛으로 바뀜
  shotPow: 0.28,                         // 슛 파워: 슛 속도 × (0.82 + 슛파워×0.28)  (예전 0.88 + ×0.2)
  head: { err: 0.25, errK: 1.6, pow: 0.35 }, // 헤더: 헤딩 슛 오차 sd = err + (1 − 헤더)×errK m · 세기 × (0.8 + 헤더×pow)
  volley: 0.8,                           // 발리: 공이 떠 있을 때(0.45m 위) 찬 슛 오차 × (1 + (1 − 발리)×volley)
  volleyFin: 0.3,                        // 다이렉트 · 발리 슛: 정확도에서 (오차배율 − 1)×volleyFin 만큼 뺌 (예전 0.55)
  control: { trap: 6, absorb: 1.6, out0: 0.12, outK: 0.4 }, // 볼 컨트롤: 받을 때 트래핑 시간 + (1.2 − 컨트롤)×trap 프레임 · 받을 수 있는 공 속도 = 컨트롤×absorb (판정 개선 J1 · A10: 예전 확률 → 이 속도를 넘는 공은 첫 터치가 튐, 튀는 속도 = out0 + 넘은 만큼×outK)
  dribble: { far: 0.4 },                 // 드리블: 툭 치는 거리 × (1.25 − 드리블×far)  (높을수록 공이 발에 가까움)
  shortSpd: 0.12, crossSpd: 0.1,         // 짧은 패스 속도 × (0.92 + 짧은패스×0.12) · 크로스 체공 × (1.06 − 크로스×0.1)
  vision: 0.6,                           // 시야: 스루패스 틈 고를 때 판단 흔들림 (1 − 시야) × vision
  positioning: { depth: 8, run: 0.5 },   // 위치선정: 공격 대형 깊이 (위치 − 0.75)×depth m · 침투 거리 배율
  body: { wSpd: 0.0015, wStr: 0.004, hReach: 0.006 }, // 체중 1kg당 속도 −0.15%(76kg 넘을 때) · 몸싸움 ±0.4% · 키 1cm당 닿는 높이 ±0.6cm
  gkShift: { diving: 0.25, handling: 0.25, gkPositioning: 0.25, gkKicking: 0.25, reaction: 0.05 }, // 키퍼끼리 기준으로 바뀐 만큼 보정 (보통 키퍼 = 예전과 같은 선방)
  gk1v1: { d: 18, k: 3, max: 7.5 },      // 키퍼 위치선정: 1대1(앞에 수비 없음 · 18m 안)이면 더 앞으로 (위치 − 0.3)×k m (최대 max)
  gkKick: { lo: 0.8, k: 0.35 },          // GK 킥: 골킥 · 펀트 세기 × (lo + 킥×k)
  gkDive: { arm: 0.5, save: 0.5 },       // GK 다이빙: 팔 길이 + (다이빙 − 0.45)×arm m · 다이빙 선방 확률 × (1 + (다이빙 − 0.45)×save)
};
const sm = statMul;
// ===== 커브 능력치 효과 (사용자 요청 '커브 능력치에 따른 성능 50% 하향' → '커브 효과 자체를 절반') =====
// 경기에서 커브를 쓰는 곳(감아차기 · 프리킥이 휘는 양 · 감아차기 정확도 · 크로스 정확도)은 모두 이 값 = 커브 배율 × CURVE_FX_K
// (키퍼 하향 GK_SAVE.statK와 같은 방식 · 선수 카드 숫자 · 전술 화면 프리키커 순위(fkRating)는 그대로)
const CURVE_FX_K = 0.5;
const curveStat = p => statMul(p, 'curve') * CURVE_FX_K;
/** 키퍼 전용 배율 (키퍼끼리 기준으로 바뀐 만큼 빼서 보통 키퍼가 예전과 같게) */
/** 키퍼 점프 배율: 점프 능력치 (보통 1) */
const gkJumpK = p => clamp(STAT_FX.jump.gkBase + statMul(p, 'jump') * STAT_FX.jump.gkK, 0.6, 1.3) / (STAT_FX.jump.gkBase + 0.6 * STAT_FX.jump.gkK);
const gkm = (p, k) => Math.max(0.05, statMul(p, k) - (STAT_FX.gkShift[k] || 0));
/** 슛 정확도 기준: 가까우면 골 결정력, 멀면(16→28m) 중거리 슛 */
function shotAcc(p, d) {
  const L = STAT_FX.longShot, w = clamp((d - L.from) / L.span, 0, 1);
  return statMul(p, 'finishing') * (1 - w) + statMul(p, 'longShots') * w;
}
/** 침착성: 가까운 상대 압박만큼 오차 배율 (1 = 압박 없음) */
function composureErr(p) {
  const C = STAT_FX.composure;
  let d = Infinity; for (const o of (p.isBlue ? teamB : teamA)) if (!o.sentOff) d = Math.min(d, Math.hypot(o.x - p.x, o.z - p.z));
  const press = clamp((C.dist - d) / C.dist, 0, 1);
  return 1 + press * clamp(1.35 - statMul(p, 'composure') * 1.1, 0.2, 1.1) * C.k;
}
/** 발리: 공이 떠 있을 때 찬 슛 */
const volleyErr = p => (ball.y > 0.45 ? 1 + Math.max(0, 1 - statMul(p, 'volleys')) * STAT_FX.volley : 1);
/** 헤딩 · 공중볼에 닿는 높이: 점프 + 키 */
const headReach = p => STAT_FX.jump.base + statMul(p, 'jump') * STAT_FX.jump.k + bodyReachAdd(p);
/** 공중볼 경합 점수: 헤더 · 점프 · 몸싸움 · 키 */
const aerialScore = p => statMul(p, 'heading') * 0.35 + statMul(p, 'jump') * 0.35 + strengthOf(p) * 0.3 + bodyReachAdd(p) * 1.0;
/** 몸싸움 비교 (체중 포함) */
const strengthOf = p => statMul(p, 'strength') * bodyStrengthMul(p);
const teamAi = {
  poss: null,
  possFlip: 0,
  bluePress: null,
  redPress: null,
  bluePressT: 0,
  redPressT: 0,
  blueCover: null,
  redCover: null,
};
let activeIdx = 9;
let lastToucher = null;
let setpiece = null;
let goalPauseTimer = 0;
let lastGoalBlue = true;
let replayMode = null;
// 리플레이: 매 프레임 위치를 저장해 두었다가 골이 나면 다른 각도로 두 번 재생
const REC_N = 420; // 7초
const recBuf = new Array(REC_N);
let recHead = 0, recCount = 0, goalRecLeft = 0;
let recTotal = 0, lastKickRec = -1; // 녹화 총 프레임 수, 마지막으로 공을 찬 순간
let replay = null;
const REPLAY_ANGLES = {
  tv: '중계 카메라', reverse: '반대편 카메라', shooter: '슈터 시점', goal: '골대 뒤 카메라', gk: '키퍼 시점', high: '하늘 카메라', side45: '측면 카메라',
};
let replayGoalSide = 1;
let inPens = false;
let fkMode = false;     // 프리킥 연습 모드
const fkState = { tries: 0, goals: 0, watch: 0, wait: 0, resolved: false };
let penState = null;
let foulCd = 0;
let simFrame = 0;
/** 개발자 그라운드용 스위치 (일반 게임에서는 모두 꺼짐) */
const devFlags = { on: false, noFouls: false, noOffside: false, oppAi: 'ai', mateAi: 'ai', speed: 1, autoReset: false, infStamina: true };
let devTick = null; // 개발자 그라운드가 매 프레임 호출
let headingCd = 0;

const stats = {
  passes: [0, 0],
  possession: [0, 0],
  shots: [0, 0],
  shotsOnTarget: [0, 0],
  goals: [0, 0],
  fouls: [0, 0],
  yellows: [0, 0],
  reds: [0, 0],
};

const ball = {
  x: 0, z: 0, y: BALL_R,
  vx: 0, vz: 0, vy: 0,
  wx: 0, wy: 0, wz: 0,  // 회전(스핀) 벡터 ω
  owner: null,
  holdByGk: null,
  lastShot: false,
  shotTeamBlue: null,
  fromThrow: false,
  blockedShot: false,
  inGoal: 0,
};

function showMsg(text, ms = 1600) {
  msgEl.textContent = text;
  msgEl.classList.add('show');
  clearTimeout(showMsg._t);
  showMsg._t = setTimeout(() => msgEl.classList.remove('show'), ms);
}

const FORMATIONS = {
  '4-3-3': [
    { ox: 3, oz: 0, role: 'GK', position: 'GK', label: 'GK', foot: 'right' },
    { ox: 22, oz: -0.78, role: 'FB', position: 'LB', label: 'LB', foot: 'left' },
    { ox: 20, oz: -0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 20, oz: 0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'left' },
    { ox: 22, oz: 0.78, role: 'FB', position: 'RB', label: 'RB', foot: 'right' },
    { ox: 32, oz: 0, role: 'MF', position: 'CDM', label: 'CDM', foot: 'right' },
    { ox: 38, oz: -0.42, role: 'MF', position: 'CM', label: 'CM', foot: 'left' },
    { ox: 38, oz: 0.42, role: 'MF', position: 'CM', label: 'CM', foot: 'right' },
    { ox: 48, oz: -0.72, role: 'WG', position: 'LW', label: 'LW', foot: 'right' },
    { ox: 50, oz: 0, role: 'ST', position: 'ST', label: 'ST', foot: 'right' },
    { ox: 48, oz: 0.72, role: 'WG', position: 'RW', label: 'RW', foot: 'left' },
  ],
  '4-2-3-1': [
    { ox: 3, oz: 0, role: 'GK', position: 'GK', label: 'GK', foot: 'right' },
    { ox: 22, oz: -0.78, role: 'FB', position: 'LB', label: 'LB', foot: 'left' },
    { ox: 20, oz: -0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 20, oz: 0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'left' },
    { ox: 22, oz: 0.78, role: 'FB', position: 'RB', label: 'RB', foot: 'right' },
    { ox: 32, oz: -0.28, role: 'MF', position: 'CDM', label: 'CDM', foot: 'left' },
    { ox: 32, oz: 0.28, role: 'MF', position: 'CDM', label: 'CDM', foot: 'right' },
    { ox: 44, oz: -0.62, role: 'WG', position: 'LW', label: 'LW', foot: 'right' },
    { ox: 44, oz: 0, role: 'MF', position: 'CAM', label: 'CAM', foot: 'right' },
    { ox: 44, oz: 0.62, role: 'WG', position: 'RW', label: 'RW', foot: 'left' },
    { ox: 50, oz: 0, role: 'ST', position: 'ST', label: 'ST', foot: 'right' },
  ],
  '4-4-2': [
    { ox: 3, oz: 0, role: 'GK', position: 'GK', label: 'GK', foot: 'right' },
    { ox: 22, oz: -0.78, role: 'FB', position: 'LB', label: 'LB', foot: 'left' },
    { ox: 20, oz: -0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 20, oz: 0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'left' },
    { ox: 22, oz: 0.78, role: 'FB', position: 'RB', label: 'RB', foot: 'right' },
    { ox: 36, oz: -0.72, role: 'WG', position: 'LW', label: 'LM', foot: 'left' },
    { ox: 34, oz: -0.24, role: 'MF', position: 'CM', label: 'CM', foot: 'right' },
    { ox: 34, oz: 0.24, role: 'MF', position: 'CM', label: 'CM', foot: 'left' },
    { ox: 36, oz: 0.72, role: 'WG', position: 'RW', label: 'RM', foot: 'right' },
    { ox: 49, oz: -0.18, role: 'ST', position: 'ST', label: 'ST', foot: 'right' },
    { ox: 49, oz: 0.18, role: 'ST', position: 'ST', label: 'ST', foot: 'left' },
  ],
  '4-1-4-1': [
    { ox: 3, oz: 0, role: 'GK', position: 'GK', label: 'GK', foot: 'right' },
    { ox: 22, oz: -0.78, role: 'FB', position: 'LB', label: 'LB', foot: 'left' },
    { ox: 20, oz: -0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'left' },
    { ox: 20, oz: 0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 22, oz: 0.78, role: 'FB', position: 'RB', label: 'RB', foot: 'right' },
    { ox: 30, oz: 0, role: 'MF', position: 'CDM', label: 'CDM', foot: 'right' },
    { ox: 40, oz: -0.72, role: 'WG', position: 'LW', label: 'LM', foot: 'left' },
    { ox: 38, oz: -0.26, role: 'MF', position: 'CM', label: 'CM', foot: 'left' },
    { ox: 38, oz: 0.26, role: 'MF', position: 'CM', label: 'CM', foot: 'right' },
    { ox: 40, oz: 0.72, role: 'WG', position: 'RW', label: 'RM', foot: 'right' },
    { ox: 50, oz: 0, role: 'ST', position: 'ST', label: 'ST', foot: 'right' },
  ],
  '4-3-1-2': [
    { ox: 3, oz: 0, role: 'GK', position: 'GK', label: 'GK', foot: 'right' },
    { ox: 22, oz: -0.78, role: 'FB', position: 'LB', label: 'LB', foot: 'left' },
    { ox: 20, oz: -0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'left' },
    { ox: 20, oz: 0.28, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 22, oz: 0.78, role: 'FB', position: 'RB', label: 'RB', foot: 'right' },
    { ox: 34, oz: -0.4, role: 'MF', position: 'CM', label: 'CM', foot: 'left' },
    { ox: 32, oz: 0, role: 'MF', position: 'CDM', label: 'CDM', foot: 'right' },
    { ox: 34, oz: 0.4, role: 'MF', position: 'CM', label: 'CM', foot: 'right' },
    { ox: 43, oz: 0, role: 'MF', position: 'CAM', label: 'CAM', foot: 'right' },
    { ox: 49, oz: -0.2, role: 'ST', position: 'ST', label: 'ST', foot: 'left' },
    { ox: 49, oz: 0.2, role: 'ST', position: 'ST', label: 'ST', foot: 'right' },
  ],
  '3-5-2': [
    { ox: 3, oz: 0, role: 'GK', position: 'GK', label: 'GK', foot: 'right' },
    { ox: 20, oz: -0.4, role: 'CB', position: 'CB', label: 'CB', foot: 'left' },
    { ox: 19, oz: 0, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 20, oz: 0.4, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 32, oz: -0.82, role: 'FB', position: 'LB', label: 'LWB', foot: 'left' },
    { ox: 31, oz: -0.2, role: 'MF', position: 'CDM', label: 'CDM', foot: 'left' },
    { ox: 31, oz: 0.2, role: 'MF', position: 'CDM', label: 'CDM', foot: 'right' },
    { ox: 32, oz: 0.82, role: 'FB', position: 'RB', label: 'RWB', foot: 'right' },
    { ox: 42, oz: 0, role: 'MF', position: 'CAM', label: 'CAM', foot: 'right' },
    { ox: 49, oz: -0.2, role: 'ST', position: 'ST', label: 'ST', foot: 'left' },
    { ox: 49, oz: 0.2, role: 'ST', position: 'ST', label: 'ST', foot: 'right' },
  ],
  '3-4-3': [
    { ox: 3, oz: 0, role: 'GK', position: 'GK', label: 'GK', foot: 'right' },
    { ox: 20, oz: -0.4, role: 'CB', position: 'CB', label: 'CB', foot: 'left' },
    { ox: 19, oz: 0, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 20, oz: 0.4, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 33, oz: -0.8, role: 'FB', position: 'LB', label: 'LM', foot: 'left' },
    { ox: 34, oz: -0.24, role: 'MF', position: 'CM', label: 'CM', foot: 'left' },
    { ox: 34, oz: 0.24, role: 'MF', position: 'CM', label: 'CM', foot: 'right' },
    { ox: 33, oz: 0.8, role: 'FB', position: 'RB', label: 'RM', foot: 'right' },
    { ox: 47, oz: -0.62, role: 'WG', position: 'LW', label: 'LW', foot: 'left' },
    { ox: 50, oz: 0, role: 'ST', position: 'ST', label: 'ST', foot: 'right' },
    { ox: 47, oz: 0.62, role: 'WG', position: 'RW', label: 'RW', foot: 'right' },
  ],
  '5-3-2': [
    { ox: 3, oz: 0, role: 'GK', position: 'GK', label: 'GK', foot: 'right' },
    { ox: 24, oz: -0.82, role: 'FB', position: 'LB', label: 'LWB', foot: 'left' },
    { ox: 19, oz: -0.38, role: 'CB', position: 'CB', label: 'CB', foot: 'left' },
    { ox: 18, oz: 0, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 19, oz: 0.38, role: 'CB', position: 'CB', label: 'CB', foot: 'right' },
    { ox: 24, oz: 0.82, role: 'FB', position: 'RB', label: 'RWB', foot: 'right' },
    { ox: 34, oz: -0.36, role: 'MF', position: 'CM', label: 'CM', foot: 'left' },
    { ox: 32, oz: 0, role: 'MF', position: 'CDM', label: 'CDM', foot: 'right' },
    { ox: 34, oz: 0.36, role: 'MF', position: 'CM', label: 'CM', foot: 'right' },
    { ox: 48, oz: -0.2, role: 'ST', position: 'ST', label: 'ST', foot: 'left' },
    { ox: 48, oz: 0.2, role: 'ST', position: 'ST', label: 'ST', foot: 'right' },
  ],
};
let activeFormation = '4-3-3';

function getFormationSlots(name = activeFormation) {
  return FORMATIONS[name] || FORMATIONS['4-3-3'];
}

function attrsFor(position) {
  const table = {
    GK: { speed: 0.45, accel: 0.5, pass: 0.55, vision: 0.6, positioning: 0.8, defense: 0.85 },
    CB: { speed: 0.62, accel: 0.6, pass: 0.58, vision: 0.55, positioning: 0.75, defense: 0.86 },
    LB: { speed: 0.78, accel: 0.75, pass: 0.64, vision: 0.6, positioning: 0.68, defense: 0.7 },
    RB: { speed: 0.78, accel: 0.75, pass: 0.64, vision: 0.6, positioning: 0.68, defense: 0.7 },
    CDM: { speed: 0.68, accel: 0.66, pass: 0.74, vision: 0.72, positioning: 0.78, defense: 0.8 },
    CM: { speed: 0.74, accel: 0.72, pass: 0.78, vision: 0.76, positioning: 0.72, defense: 0.62 },
    CAM: { speed: 0.76, accel: 0.74, pass: 0.8, vision: 0.82, positioning: 0.74, defense: 0.42 },
    LW: { speed: 0.86, accel: 0.84, pass: 0.7, vision: 0.68, positioning: 0.7, defense: 0.4 },
    RW: { speed: 0.86, accel: 0.84, pass: 0.7, vision: 0.68, positioning: 0.7, defense: 0.4 },
    ST: { speed: 0.82, accel: 0.8, pass: 0.62, vision: 0.66, positioning: 0.8, defense: 0.28 },
  };
  return { ...(table[position] || table.CM) };
}

function scaleAttrs(a, k) {
  const o = {};
  for (const key in a) o[key] = a[key] * k;
  return o;
}

function makeTeam(isHome, side, opts = {}) {
  const color = opts.color ?? (isHome ? 0x2563eb : 0xdc2626);
  const gkColor = opts.gkColor ?? 0x84cc16;
  const slots = getFormationSlots(opts.formation || activeFormation);
  const dir = side === 'left' ? 1 : -1;
  const baseX = side === 'left' ? -FIELD_W / 2 : FIELD_W / 2;
  return slots.map((f, i) => {
    const x = baseX + dir * f.ox * FSCALE;
    // 오른쪽 팀은 z도 뒤집어야 LB가 실제로 그 팀의 왼쪽에 선다
    const z = (FIELD_H / 2 - 4) * f.oz * dir;
    const isGk = f.role === 'GK';
    const pno = opts.pids?.[i] ?? i + 1;
    const mesh = createPlayerMesh(isGk ? gkColor : color, pno, f.label, isGk, opts.bodies?.[i]);
    mesh.position.set(x, 0, z);
    const b = opts.boosts?.[i] || emptyBoosts();
    return {
      x, z, vx: 0, vz: 0,
      faceX: dir, faceZ: 0,
      num: pno, role: f.role, position: f.position, label: f.label, isBlue: isHome,
      teamId: isHome ? 'home' : 'away',
      homeX: x, homeZ: z, homePosition: { x, z }, mesh,
      slotDepth: f.ox * FSCALE, // 자기 골라인에서의 기본 거리 (대형 유지용)
      targetPosition: { x, z },
      currentAction: 'HOLD_POSITION',
      actionLock: 0,
      actionScores: {},
      preferredFoot: opts.bodies?.[i]?.foot || f.foot || 'right', // 선수 실제 주발 (players.json) · 없으면 자리별 발
      weakFoot: clamp(Math.round(opts.bodies?.[i]?.weakFoot ?? 3), 1, 5),
      playerAttributes: scaleAttrs(attrsFor(f.position), 1 + ((opts.statBase ?? STAT_BASE) / STAT_BASE - 1) * STAT_GAP), // 리그 기본 능력치 차이도 STAT_GAP배
      customStats: opts.homeStats?.[i] ? { ...opts.homeStats[i] } : buildCustomStats(b, opts.statBase ?? STAT_BASE),
      tacticalInstructions: {
        width: f.position === 'LW' || f.position === 'RW' || f.position === 'LB' || f.position === 'RB' ? 1 : 0.55,
        press: f.position === 'ST' ? 0.35 : f.position === 'CDM' || f.position === 'CM' ? 0.8 : 0.6,
        overlap: f.position === 'LB' || f.position === 'RB',
      },
      aiTimer: 0, tackleCd: 0, dispossessCd: 0,
      height: opts.bodies?.[i]?.height ?? 181, weight: opts.bodies?.[i]?.weight ?? 76, tpl: opts.bodies?.[i]?.tpl || null, // tpl: 사진 표시용
      tacRole: opts.roles?.[i] || null,
      uid: opts.uids?.[i] ?? null, // 내 카드 uid (전담 역할 · 주장 찾기용)
      stamina: 100,
      sprinting: false,
      yellowCards: 0,
      redCard: false,
      sentOff: false,
      holdTicks: 0,
      jumpY: 0,
      kickAnim: 0,
      dive: 0,
      animPhase: Math.random() * 6,
    };
  });
}

let teamA = [];
let teamB = [];

function allPlayers() { return [...teamA, ...teamB]; }
function fieldPlayers(team) { return team.filter(p => !p.sentOff); }
function getActive() {
  const p = teamA[activeIdx];
  if (p && !p.sentOff) return p;
  for (let i = 0; i < teamA.length; i++) {
    if (!teamA[i].sentOff && teamA[i].role !== 'GK') { activeIdx = i; return teamA[i]; }
  }
  return teamA[0];
}
function setActive(p) {
  if (!p || p.sentOff) return;
  const cur = teamA[activeIdx];
  // 내가 공을 몰고 있으면 다른 선수로 바뀌지 않음
  if (cur && cur !== p && !cur.sentOff && (ball.owner === cur || ball.holdByGk === cur) && phase === 'play') return;
  const i = teamA.indexOf(p);
  if (i >= 0) { activeIdx = i; switchLock = 18; }
}

function clearTeamsMeshes() {
  for (const p of allPlayers()) disposePlayerMesh(p.mesh);
}

function resetBall(x = 0, z = 0) {
  ball.x = x; ball.z = z; ball.y = BALL_R;
  ball.vx = ball.vz = ball.vy = 0;
  ball.wx = ball.wy = ball.wz = 0;
  ball.owner = null; ball.holdByGk = null;
  ball.lastShot = false;
  ball.shotTeamBlue = null;
  ball.fromThrow = false;
  ball.blockedShot = false;
  ball.inGoal = 0;
}

/** 팀을 새로 만들지 않고 킥오프 대형으로만 되돌림 (체력·카드 유지, 메모리 누수 없음) */
function recordFrame() {
  const ps = allPlayers();
  const need = 3 + ps.length * 10 + 2;
  let f = recBuf[recHead];
  if (!f || f.length !== need) f = recBuf[recHead] = new Float32Array(need);
  writeFrame(f, ps);
  recTotal++;
  recHead = (recHead + 1) % REC_N;
  recCount = Math.min(REC_N, recCount + 1);
}

function writeFrame(f, ps) {
  f[0] = ball.x; f[1] = ball.y; f[2] = ball.z;
  let i = 3;
  for (const p of ps) {
    const ky = p.kickYaw || 0, kc = Math.cos(ky), ks = Math.sin(ky); // 슛할 때 몸 돌림도 리플레이에 (겉모습만)
    f[i++] = p.x; f[i++] = p.z; f[i++] = p.faceX * kc + p.faceZ * ks; f[i++] = p.faceZ * kc - p.faceX * ks; f[i++] = p.vx; f[i++] = p.vz;
    f[i++] = p.jumpY || 0; f[i++] = p.kickAnim || 0; f[i++] = p.dive || 0; f[i++] = p.diveDir || 1;
  }
  f[i++] = referee.x; f[i++] = referee.z;
}

/** 세리머니 시작 후에도 공이 그물까지 들어가는(튕겨 나가는) 장면을 리플레이에 이어 붙임:
 *  선수들은 마지막 녹화 자세에서 착지만 하고, 공만 실제로 계속 움직임 */
function recordPenTail() {
  if (recCount < 2) return;
  const prev = recAt(recCount - 1);
  let f = recBuf[recHead];
  if (!f || f.length !== prev.length) f = recBuf[recHead] = new Float32Array(prev.length);
  f.set(prev);
  f[0] = ball.x; f[1] = ball.y; f[2] = ball.z;
  for (let i = 3; i + 9 < f.length - 2; i += 10) { f[i + 4] *= 0.85; f[i + 5] *= 0.85; f[i + 6] *= 0.85; f[i + 7] = 0; }
  recTotal++;
  recHead = (recHead + 1) % REC_N;
  recCount = Math.min(REC_N, recCount + 1);
}
function recAt(k) { return recBuf[(recHead - recCount + k + REC_N * 2) % REC_N]; }

function applyRecFrame(f0, f1, a) {
  const L = (i) => f0[i] + (f1[i] - f0[i]) * a;
  ball.x = L(0); ball.y = L(1); ball.z = L(2);
  ball.owner = null; ball.holdByGk = null;
  const ps = allPlayers();
  let i = 3;
  for (const p of ps) {
    p.x = L(i); p.z = L(i + 1); p.faceX = f0[i + 2]; p.faceZ = f0[i + 3];
    p.vx = f0[i + 4]; p.vz = f0[i + 5]; p.jumpY = f0[i + 6]; p.kickAnim = f0[i + 7]; p.dive = f0[i + 8]; p.diveDir = f0[i + 9];
    i += 10;
  }
  referee.x = L(i); referee.z = L(i + 1);
}

function startReplay() {
  if (recCount < 30) return finishGoalSequence();
  const end = recCount - 1;
  // 마지막 슛(킥·헤딩) 순간을 녹화 안에서 찾아 조금 앞부터
  const kickAgo = lastKickRec >= 0 ? recTotal - lastKickRec : 120;
  // 2번째(슬로): 공을 차기 0.9초(54프레임) 전부터
  const shotStart = clamp(end - kickAgo - 54, 0, Math.max(0, end - 30));
  const runStart = runRec >= 0 && lastKickRec === runKickRec ? clamp(end - (recTotal - runRec) - 4, 0, Math.max(0, end - 30)) : -1;
  // 도움닫기가 있는 킥(프리킥 등): 슬로는 도움닫기 중간부터
  const slowStart = runStart >= 0 ? clamp(Math.round((runStart + (end - kickAgo)) / 2), 0, Math.max(0, end - 30)) : shotStart;
  const first = ['tv', 'reverse', 'shooter', 'high'];
  const a1 = first[Math.floor(Math.random() * first.length)];
  const second = ['goal', 'side45', 'shooter', 'reverse'].filter(a => a !== a1);
  const a2 = second[Math.floor(Math.random() * second.length)];
  replay = {
    pass: 0,
    passes: [
      { angle: a1, start: runStart >= 0 ? runStart : Math.max(0, end - 300), speed: 1 },     // 1번째: 정상 속도
      { angle: a2, start: slowStart, speed: 0.3 },               // 2번째: 슛 차는 장면부터 슬로모션
    ],
    t: 0, end, kind: 'goal',
  };
  replay.t = replay.passes[0].start;
  phase = 'replay';
  clearCelebrations();
  replayBadge.classList.add('show');
  setReplayBadge();
  snapReplayCam = true;
}

let snapReplayCam = false;
function setReplayBadge() {
  const ps = replay.passes[replay.pass];
  const n = replay.passes.length;
  const title = replay.kind === 'save' ? '선방 REPLAY' : `REPLAY ${replay.pass + 1}/${n}`;
  replayBadge.textContent = `${title} · ${REPLAY_ANGLES[ps.angle]}${ps.speed < 1 ? ' · 슬로' : ''} — SPACE 건너뛰기`;
}

function updateReplay() {
  const ps = replay.passes[replay.pass];
  replay.t += ps.speed;
  if (replay.t >= replay.end) {
    replay.pass++;
    if (replay.pass >= replay.passes.length) return replay.kind === 'save' ? finishSaveReplay() : replay.kind === 'pen' ? finishPenReplay() : finishGoalSequence();
    replay.t = replay.passes[replay.pass].start;
    setReplayBadge();
    snapReplayCam = true;
  }
  const k = Math.floor(replay.t);
  const a = replay.t - k;
  applyRecFrame(recAt(k), recAt(Math.min(replay.end, k + 1)), a);
}

// ----- 선방 리플레이: 지금 경기 상태를 저장해 두고, 재생 후 그대로 이어서 진행 -----
let saveReplayPending = 0;
/** 지금 위치 상태를 녹화 프레임과 같은 형식으로 복사 */
function captureFrame() {
  const ps = allPlayers();
  const f = new Float32Array(3 + ps.length * 10 + 2);
  writeFrame(f, ps);
  return f;
}
let liveSnap = null;
function triggerSaveReplay() {
  return; // 선방 리플레이는 쓰지 않음 (골 리플레이만)
  if (inPens || fkMode || phase !== 'play') return;
  saveReplayPending = 40; // 선방 직후 장면까지 조금 더 녹화
}
function startSaveReplay() {
  if (recCount < 60) return;
  const end = recCount - 1;
  // 지금 상태 저장
  liveSnap = {
    f: captureFrame(),
    ball: { vx: ball.vx, vy: ball.vy, vz: ball.vz, wx: ball.wx, wy: ball.wy, wz: ball.wz, owner: ball.owner, holdByGk: ball.holdByGk, lastShot: ball.lastShot, blockedShot: ball.blockedShot, inGoal: ball.inGoal },
    phase, clockPaused, activeIdx, pendingReceiver,
  };
  const angle = Math.random() < 0.5 ? 'side45' : 'goal';
  const runStart = runRec >= 0 && lastKickRec === runKickRec ? clamp(end - (recTotal - runRec) - 4, 0, end - 30) : -1;
  const kickAt = end - (recTotal - lastKickRec);
  const slowStart = runStart >= 0 ? clamp(Math.round((runStart + kickAt) / 2), 0, end - 30) : Math.max(0, end - 170);
  replay = { pass: 0, passes: [{ angle, start: slowStart, speed: 0.35 }], t: 0, end, kind: 'save' };
  replay.t = replay.passes[0].start;
  replayGoalSide = ball.holdByGk ? (ball.holdByGk.isBlue ? -1 : 1) : (ball.x > 0 ? 1 : -1);
  phase = 'replay';
  clockPaused = true;
  replayBadge.classList.add('show');
  setReplayBadge();
  snapReplayCam = true;
}
/** 승부를 끝낸 골 / 선방 / 실축 리플레이 (슬로모션 1번) */
let penWinnerName = null;
/** 세리머니가 끝난 뒤: 승부를 결정지은 킥을 키퍼가 키커를 바라보는 시점으로 슬로 재생 */
function startPenReplay() {
  const last = penState?.lastKick;
  if (!last || recCount < 30) { endMatch(penWinnerName); return; }
  const end = recCount - 1;
  replay = { pass: 0, passes: [{ angle: 'gkview', start: 0, speed: 0.32 }], t: 0, end, kind: 'pen' };
  replay.cornerZ = Math.sign(recAt(end)[2]) || 1; // 공이 마지막에 있던 쪽 (골이 들어간/막힌 쪽)
  replayGoalSide = last.blue ? 1 : -1;
  phase = 'replay';
  replayBadge.classList.add('show');
  setReplayBadge();
  replayBadge.textContent = `${last.scored ? '결승골' : '결정적 선방'} REPLAY · 골문 안 카메라 · 슬로 — SPACE 건너뛰기`;
  snapReplayCam = true;
}
function finishPenReplay() {
  replay = null;
  replayBadge.classList.remove('show');
  replayBadge.textContent = 'REPLAY';
  clearCelebrations();
  endMatch(penWinnerName);
}

function finishSaveReplay() {
  replay = null;
  replayBadge.classList.remove('show');
  replayBadge.textContent = 'REPLAY';
  if (!liveSnap) return;
  applyRecFrame(liveSnap.f, liveSnap.f, 0);
  Object.assign(ball, liveSnap.ball);
  phase = liveSnap.phase;
  clockPaused = liveSnap.clockPaused;
  activeIdx = liveSnap.activeIdx;
  pendingReceiver = liveSnap.pendingReceiver;
  liveSnap = null;
}

/** 골 장면(세리머니 + 리플레이) 끝내고 킥오프 */
function finishGoalSequence() {
  replay = null;
  clearCelebrations();
  replayBadge.classList.remove('show');
  replayBadge.textContent = 'REPLAY';
  replayMode = null;
  if (ctMode) { ctSetup(); return; }
  if (fkMode) { nextFreeKick(); return; }
  beginKickoff(!lastGoalBlue);
}
