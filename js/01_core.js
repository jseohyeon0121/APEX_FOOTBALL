// APEX FOOTBALL — 01_core.js
// DOM · 상수 · 이동 속도 · 능력치 기준 · 공 물리 설정값 · Three.js 기본 · 공통 수학 함수
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
const { THREE, SD_FACES, buildFaceGeometry } = APEX_BOOT; // three.js · faces.js (main.js가 import)
const BASE_URL = APEX_BOOT.BASE; // 게임 폴더 주소 (사진 · 데이터 경로 기준)
// =====================================================================
//  3D 축구 — 리팩터링 버전
//  · 60Hz 고정 시뮬레이션 (모니터 주사율과 무관하게 같은 속도)
//  · 마그누스 효과(= 전류의 자기작용과 같은 꼴의 힘)로 감아차기/드롭슛 구현
//      전류가 자기장에서 받는 힘   F = I(L × B)   (플레밍 왼손 법칙)
//      회전하는 공이 받는 힘        F = k(ω × v)
//    → 힘이 항상 속도에 수직이라 공의 '속력'은 그대로, '방향'만 휜다.
// =====================================================================

// ===== DOM =====
const $ = id => document.getElementById(id);
const wrap = $('game-wrap');
const scoreText = $('score-text');
const matchTimeEl = $('match-time');
const halfLabel = $('half-label');
const msgEl = $('msg');
const overlay = $('overlay');
const overlayTitle = $('overlay-title');
const overlaySub = $('overlay-sub');
const spaceHint = $('space-hint');
const statsBox = $('stats-box');
const setpieceHint = $('setpiece-hint');
const setpieceUi = $('setpiece-ui');
const setpieceKickType = $('setpiece-kick-type');
const setpiecePowerFill = $('setpiece-power-fill');
const stamPos = $('stam-pos');
const stamName = $('stam-name');
const stamFill = $('stam-fill');
const stamPct = $('stam-pct');
const replayBadge = $('replay-badge');

// ===== 상수 =====
const FIELD_W = 115;  // 실제 규격(105)보다 조금 넓게 — 선수 간격이 여유 있게 보이도록
const FIELD_H = 74;
const FSCALE = FIELD_W / 105; // 포메이션 좌표(105m 기준)를 넓어진 경기장에 맞춤
const GOAL_W = 7.32;
const GOAL_D = 2.5;
const GOAL_H = 2.44;
const PEN_W = 16.5;
const PEN_H = 40.32;
const SIX_W = 5.5;
const SIX_H = 18.32;
const PEN_SPOT = 11;
const CIRCLE_R = 9.15;
const PLAYER_R = 0.55;
const BALL_R = 0.22;
const POST_R = 0.08;
// ===================== 이동 속도 · 능력치 효과 기준 (사용자 결정 — 숫자는 여기서 바꾸면 됨) =====================
// 능력치 효과 = 능력치 ÷ STAT_REF (예전 100 → 80: 표시 숫자는 그대로, 경기 속 효과만 전체적으로 ×1.25 — 속도 · 패스 · 슛 · 키퍼 등 모두)
const STAT_REF = 80;
const STAT_REF_OLD = 100;
const WALK0 = 0.11475, SPRINT0 = 0.2023; // 예전 걷기(방향키) · 질주(E) 속도 — 경기 전 입장 · 세리머니 · 공 들고 걷기 같은 연출은 그대로 이 값
// 평균 선수 실제 속도 기준: 방향키 = 예전 E 질주 속도 × walk · E = 예전 E 질주 속도 × sprint (능력치 효과가 오른 만큼 나눠서 맞춤)
const SPEED_UP = { walk: 1.0, sprint: 1.65 * 0.88 }; // E: 1.65배의 88% (= 약 1.45배, 사용자 요청)
const WALK = SPRINT0 * SPEED_UP.walk * STAT_REF / STAT_REF_OLD;
const SPRINT = SPRINT0 * SPEED_UP.sprint * STAT_REF / STAT_REF_OLD;
const THROW_CLEAR = 2;      // 규칙상 스로인 수비 거리 2m
const SET_CLEAR = 9.15;     // 프리킥/코너 9.15m

const FIXED_DT = 1 / 60;
// 게임 전체 속도: 1/60초 고정 스텝을 실제 1초에 몇 번 돌릴지 (선수 · 공 · 애니메이션 · AI · 시계가 모두 같은 비율)
const GAME_SPEED_BASE = 0.8;  // 예전 전체 속도 (80%)
const GAME_SPEED_K = 0.92 * 0.9; // 그 92%로 (사용자 요청 '전체 속도 100 → 92') → 다시 90%로 (사용자 요청 '게임 템포 100 → 90')
const TIME_SCALE = GAME_SPEED_BASE * GAME_SPEED_K;
let simScale = TIME_SCALE;
/** 게이지·조준처럼 '실제 시간' 기준으로 움직여야 하는 것의 보정값 */
function realK() { return TIME_SCALE / simScale; } // 전체 게임 속도 (모든 움직임과 시계가 같은 비율로 느림)
// 경기 시계: 시뮬레이션 1초에 경기 시간 rate분. 정규 시간(전 · 후반)만 regK를 곱함 → 실제 경기 시간이 조금 더 김 (연장 · 승부차기 · 빠른 진행은 그대로)
const MATCH_CLOCK = { rate: 40 / 60, regK: 0.988 };
const GRAVITY = 0.022;
const AIR_DRAG = 0.993;      // (예전 공기 저항 — 굴러가는 공 마찰 · 사람/AI 땅볼 패스 세기 공식에만 남음)
const ROLL_FRICTION = 0.97;  // (예전 굴림 마찰 — 2프레임에 1번 걸리던 값. 지금은 같은 거리가 되게 매 프레임 √0.97)
// ===================== 공 물리 설정값 (docs/공_물리_보고서.md 제안 A~E — 사용자 승인) =====================
const BALL_PHYS = {
  rollEach: Math.sqrt(ROLL_FRICTION), // A: 굴러갈 때 마찰을 매 프레임 고르게 (예전 2프레임에 0.97 → 매 프레임 0.985 · 굴러가는 거리 같음)
  quad: 0.009,      // B: 공중에서 공기 저항 = 0.009 × 속도² (앞 · 옆 · 위아래 3방향 · 예전 수평만 × 0.993)
  magnus: 0.011,    // C: 마그누스 세기 (예전 0.012)
  spinDecay: 0.995, // C: 회전이 줄어드는 비율 / 프레임 (예전 0.988 — 회전이 오래 감)
  bounce: 0.5,      // E: 튀는 높이 = 들어온 속도의 50% (예전 35%)
  bounceStop: 0.04, //    이보다 약하게 튀면 멈춤 (예전 그대로)
  bounceMin: 0.06,  //    이보다 세게 떨어진 공만 '바운드'로 봄 (아래 두 값 적용)
  bounceFr: 0.12,   // E: 바운드 때 수평 속도 −12% (예전 −3%)
  bounceSpin: 0.08, // E: 바운드 때 회전 영향 — 탑스핀은 더 나가고 백스핀은 덜 나감 (회전 1당 ± 0.08)
};
const MAGNUS_K = BALL_PHYS.magnus;     // ω×v 비례상수 (자기장 세기 B 같은 역할)
const SPIN_DECAY = BALL_PHYS.spinDecay;

const SHOT_SPEED_SCALE = 0.88; // 슛 기본 파워 상향
// 공 속도 (모든 킥 · 헤딩 · 세트피스 · 굴러가는 공): 공의 시간만 이 배율로 흐름 → 날아가는 길 · 거리 · 낙하지점은 그대로, 속도만 느려짐
//  1 = 예전, 0.9 = 10% 느리게. 공 궤적 예측(키퍼 · 받는 선수 · 낙하지점 표시)도 같은 물리를 써서 그대로 맞음
const BALL_SPEED = 0.9;
// 슛 궤적 (일반 · 다이렉트 · 감아차기 · 파워슛 — 로빙 · 크로스 · 프리킥은 그대로): 앞으로 나가는 힘을 키우고
//  탑스핀(아래로 꺾임) 대신 약한 역회전(위로 뜨는 힘)을 줘서, 크게 솟았다 떨어지는 포물선이 아니라 낮고 곧게 뻗다가 살짝 떠오르게.
//  골라인 높이(게이지 기준 TUNE.shot)는 그대로 맞춤
const SHOT_ARC = {
  spd: 1,                 // 일반 · 다이렉트 슛 속도 배율 (사용자 지정 1배 = 원래 속도)
  minSpd: 0.85,            // 게이지를 짧게 눌렀을 때 기본 속도 (원래 값) · 최대 1.55
  back: 0.7, backK: 0.15, // 역회전 = back + 게이지(최대 0.8) × backK  (사용자 요청: 예전 0.4 + 게이지 × 0.1과 제안 D 1.0 + 게이지 × 0.2의 중간 · 그 전 탑스핀 0.3 + 게이지 × 0.55)
  finCurl: 3.2,           // 감아차기 옆회전 배율 (사용자 지정 3.2배 — 더 바깥에서 크게 휘게, 예전 1 → 2.5)
  // 감아차기 속도 · 높이 · 위아래 회전은 아래 FINESSE (예전 finSpd 0.88배 · 위아래 회전 없음)
  pwrSpd: 1.18, pwrTop: -0.6,  // 파워슛 속도 배율(사용자 지정 1.18배) · 역회전 0.6 (공 물리 D: 예전 0.1 · 그 전 탑스핀 0.35)
};
// 파워슛 높이 (사용자 결정): F+D에서 처음 D를 누르고 있던 시간 = 골라인 높이 (일반 D와 같은 게이지 속도 · 같은 크로스바 규칙 TUNE.shot)
//  짧게 = lowY · inMax(0.7)까지 = highY · 더 길게 = 일반 D처럼 크로스바 위로. 화면에 높이 표시 없음
const PSHOT_HEIGHT = { lowY: 0.3, highY: 2.2 };
// 파워슛 노랑 · 빨강 (판정 개선 J1 · A13: 예전 '옆으로 / 위로' 주사위 → 초록에서 벗어난 정도 e 하나로 이어지게)
// e = 초록 끝에서 0 → 노랑 · 빨강 경계에서 1 → 빨강 끝까지 커짐(최대 eMax). 초록일 때 자리에서
// 바깥쪽(기둥 쪽)으로 e×zOut m + 좌우 흩어짐 sd e×zSd m · 위로 e×yUp m (± e×ySd) — 초록 바로 옆은 살짝, 노랑 끝 · 빨강은 크게 빗나감
const PSHOT_MISS = { zOut: 4.0, zSd: 0.6, yUp: 2.5, ySd: 0.3, eMax: 2.5 };
// 파워슛 게이지 결과 표시: D로 멈춘 순간 막대 전체가 맞춘 구간 색으로 바뀌어 이 시간(실제 ms) 동안 보임
const PSHOT_RESULT_MS = 700;
const PSHOT_SPEED_K = 1.05 * 1.03; // 파워슛 게이지 차는 속도 배율 (사용자 요청 '5% 상향' → 그 뒤 '파워슛은 3%만' 한 번 더, 예전 1)
const PSHOT_FRAMES = 63 / PSHOT_SPEED_K; // 파워슛 게이지가 끝까지 도는 프레임 (이전 76보다 20% 빠르게 → 63 → 60 → 지금 약 58)
const GAUGE_SPEED_K = 1.08;  // 패스 · 슛 게이지 차는 속도 배율 (사용자 요청 '전체적으로 8% 빠르게', 예전 1)
const PSHOT_HOLD_K = 1.03;   // 파워슛 높이(처음 D 누른 시간) 게이지 배율 — 파워슛은 3%만 (사용자 요청)
const CHARGE_FRAMES = 21 / GAUGE_SPEED_K;   // 패스/로빙/스루/슛 게이지가 가득 차는 프레임 (21 → 약 19.4)
const PSHOT_HOLD_FRAMES = 21 / PSHOT_HOLD_K; // 파워슛 높이 게이지 (21 → 약 20.4)
const LOFT_KINDS = new Set(['lob', 'long', 'lobThrough']); // 띄운 패스 (받는 쪽은 가슴 · 발로 트래핑)
const CHARGE_KEYS = { KeyA: 'lob', KeyW: 'through', KeyS: 'ground', KeyD: 'shoot' };
/** 조합 키 동작이 어느 키를 떼면 나가는지 */
const ACTION_KEY = { long: 'KeyS', lobThrough: 'KeyW', finesse: 'KeyD' };
const actionHeld = a => !!keys[ACTION_KEY[a] || Object.keys(CHARGE_KEYS).find(c => CHARGE_KEYS[c] === a)];

// menu | team_select | squad_setup | play | kickoff | goal_pause | halftime | setpiece | ended | et_offer
let phase = 'menu';
let pendingGoalKick = null; // 공이 골라인을 나간 뒤 골킥까지 기다리는 중 { at(골킥할 프레임), defendingBlue, z } (GOALKICK_DELAY)
let half = 1; // 1,2,3(ET1),4(ET2)
let clockPaused = false;

// ===== Three.js =====
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7fb2dc);
scene.fog = new THREE.Fog(0x7fb2dc, 170, 340);

const viewW = () => wrap?.offsetWidth || innerWidth;
const viewH = () => wrap?.offsetHeight || innerHeight;
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 400);
camera.position.set(0, 28, 32);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
wrap.insertBefore(renderer.domElement, wrap.firstChild);
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;

function srgb(tex) {
  if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const hemiLight = new THREE.HemisphereLight(0xffffff, 0x3a5a2a, 0.9);
scene.add(hemiLight);
const sun = new THREE.DirectionalLight(0xfff2d6, 1.15);
sun.position.set(30, 60, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 42, bottom: -42, near: 1, far: 160 });
scene.add(sun);


// ===== 공통 수학 함수 (다른 파일이 불러오는 순간부터 쓰므로 맨 앞에 둠) =====
function dist2(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function norm2(x, z) {
  const l = Math.hypot(x, z);
  return l > 0.0001 ? [x / l, z / l] : [0, 0];
}
function powerRange(min, max, p) { return lerp(min, max, clamp(p, 0, 1)); }
