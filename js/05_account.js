// APEX FOOTBALL — 05_account.js
// 계정 (로컬 로그인 · 회원가입 · 저장)
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 계정 (이 브라우저에만 저장되는 로컬 계정) =====
const ACC_KEY = 'apexFootball.accounts.v1';
const LAST_KEY = 'apexFootball.lastUser';
// 모든 계정 초기화: 이 숫자를 올리면 다음 실행 때 저장된 계정 · 구단이 한 번 전부 지워짐 (설정 · 키 배치는 유지)
const ACCOUNT_RESET_V = 1;
const RESET_KEY = 'apexFootball.accountResetV';
try {
  if (Number(localStorage.getItem(RESET_KEY)) !== ACCOUNT_RESET_V) {
    localStorage.removeItem(ACC_KEY);
    localStorage.removeItem(LAST_KEY);
    localStorage.setItem(RESET_KEY, String(ACCOUNT_RESET_V));
  }
} catch (e) { /* 저장 불가 환경 */ }
let currentUser = null;
function readAccounts() {
  try { return JSON.parse(localStorage.getItem(ACC_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function writeAccounts(a) {
  try { localStorage.setItem(ACC_KEY, JSON.stringify(a)); } catch (e) { /* 저장 불가 환경 */ }
}
function lastUserId() { try { return localStorage.getItem(LAST_KEY); } catch (e) { return null; } }
/** 비밀번호를 그대로 저장하지 않도록 간단한 해시 (진짜 보안용은 아님) */
function hashPw(id, pw) {
  const str = `apex:${id}:${pw}`;
  let h1 = 0x811c9dc5, h2 = 0x9e3779b1;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ (c + i), 2246822519) ^ (h2 >>> 13);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
function resetUserSetup() {
  userSetup.colorId = null;
  userSetup.oppColorId = null;
  userSetup.clubName = '';
  userSetup.formation = '4-3-3';
  activeFormation = '4-3-3';
  userSetup.leagueId = 'semi1';
  userSetup.leaguePicked = false;
  userSetup.storeMax = 100;
  userSetup.selectedIdx = 0;
  userSetup.boosts = Array.from({ length: 11 }, () => emptyBoosts());
  userSetup.inv = null;
  userSetup.train = null;
  userSetup.pids = null;
  userSetup.roster = null;
  userSetup.rosterV = 0;
  userSetup.lineup = null;
  userSetup.club = null;
  userSetup.tut = null; // 메뉴 안내: 새 계정(창단)만 켜짐
  userSetup.scoins = 0;
  userSetup.dexSeen = null; // 도감 수집 기록 (한 번이라도 얻은 카드 tid)
}
function applySetup(d) {
  if (!d) return;
  if (d.colorId && TEAM_COLORS.some(c => c.id === d.colorId)) userSetup.colorId = d.colorId;
  if (typeof d.clubName === 'string') userSetup.clubName = d.clubName.slice(0, 14);
  if (d.formation && FORMATIONS[d.formation]) { userSetup.formation = d.formation; activeFormation = d.formation; }
  if (d.leagueId && LEAGUES.some(l => l.id === d.leagueId)) userSetup.leagueId = d.leagueId;
  userSetup.boosts = Array.from({ length: 11 }, () => emptyBoosts()); // 강화 포인트 시스템 삭제
  userSetup.pids = Array.isArray(d.pids) ? d.pids.slice(0, 11) : null;
  userSetup.coins = Math.max(0, Math.floor(Number(d.coins) || 0));
  userSetup.scoins = Math.max(0, Math.floor(Number(d.scoins) || 0)); // S코인 (예전 계정은 0)
  userSetup.dexSeen = Array.isArray(d.dexSeen) ? d.dexSeen.filter(Number.isInteger) : null; // 없으면 지금 가진 카드부터 기록
  userSetup.apc = d.apc && Array.isArray(d.apc.teams) && d.apc.teams.length === 8 ? d.apc : null;
  userSetup.season = d.season && Array.isArray(d.season.teams) && d.season.teams.length === 8 && Array.isArray(d.season.sched) ? d.season : null;
  // 예전 계정(leaguePicked 없음): 시즌을 1라운드라도 진행했으면 이미 고른 것으로 봄
  userSetup.storeMax = Math.max(100, Math.min(200, Math.floor(Number(d.storeMax) || 100)));
  userSetup.tut = d.tut && typeof d.tut === 'object' ? { on: !!d.tut.on, seen: d.tut.seen && typeof d.tut.seen === 'object' ? d.tut.seen : {} } : null;
  const S0 = userSetup.season;
  userSetup.leaguePicked = typeof d.leaguePicked === 'boolean' ? d.leaguePicked : !!(S0 && S0.leagueId === userSetup.leagueId && (S0.round > 0 || S0.done));
  if (d.inv && typeof d.inv === 'object') userSetup.inv = d.inv;
  if (Array.isArray(d.train) && d.train.length >= 11) userSetup.train = d.train.map(t => ({ lv: clamp(Math.floor(t?.lv || 0), 0, TRAIN_LV_CAP), brk: clamp(Math.floor(t?.brk || 0), 0, TRAIN_LV_CAP - TRAIN_BASE_MAX), exp: Math.max(0, Math.floor(t?.exp || 0)), brkFail: clamp(Math.floor(t?.brkFail || 0), 0, 100), bonus: migrateFo(t?.bonus), sp: migrateFo(t?.sp), enh: clamp(Math.floor(t?.enh || 1), 1, 10), lb: clamp(Math.floor(t?.lb || 0), 0, 5), lbExp: Math.max(0, Math.floor(t?.lbExp || 0)) }));
  userSetup.rosterV = d.rosterV || 0;
  userSetup.roster = Array.isArray(d.roster) && d.roster.length >= 11 ? d.roster.map(x => (Number.isInteger(x?.tid) ? { uid: String(x.uid || Math.random()), tid: x.tid, season: x.type === 'SD' || x.type === 'SP' || x.type === 'PC' ? '' : (x.season || CARD_SEASON), type: x.type || CARD_TYPE } : null)) : null;
  if (userSetup.roster && userSetup.roster.some(x => !x)) userSetup.roster = null;
  userSetup.lineup = d.lineup && typeof d.lineup === 'object' ? d.lineup : null;
  userSetup.tactics = d.tactics && typeof d.tactics === 'object' ? d.tactics : null;
  userSetup.club = d.club && typeof d.club === 'object' ? d.club : null;
  userSetup.fkKicker = Number.isInteger(d.fkKicker) ? d.fkKicker : null;
  if (Array.isArray(d.pkOrder)) userSetup.pkOrder = d.pkOrder.filter(n => Number.isInteger(n) && n >= 1 && n <= 99).slice(0, 11);
  if (userSetup.colorId) userSetup.oppColorId = pickOppColor(userSetup.colorId);
}
/** 지금 계정의 구단 · 리그 · 포메이션 · 선수별 강화를 저장 */
let dataVer = 0; // 저장할 때마다 +1 (화면 캐시 무효화용)
function saveSetup() {
  dataVer++;
  if (!currentUser) return;
  const a = readAccounts();
  if (!a[currentUser]) return;
  a[currentUser].setup = {
    colorId: userSetup.colorId,
    clubName: userSetup.clubName,
    formation: squadEdit ? squadEdit.formation : userSetup.formation, // 라인업 편집 중엔 저장된(확정) 라인업을 씀
    leagueId: userSetup.leagueId,
    leaguePicked: !!userSetup.leaguePicked,
    storeMax: userSetup.storeMax || STORE.base,
    boosts: userSetup.boosts,
    pkOrder: userSetup.pkOrder,
    coins: userSetup.coins || 0,
    scoins: userSetup.scoins || 0,
    dexSeen: userSetup.dexSeen || null,
    apc: userSetup.apc || null,
    season: userSetup.season || null,
    inv: userSetup.inv || null,
    train: userSetup.train || null,
    pids: userSetup.pids || null,
    roster: userSetup.roster || null,
    rosterV: userSetup.rosterV || 0,
    lineup: (squadEdit ? squadEdit.lineup : userSetup.lineup) || null,
    tactics: userSetup.tactics || null,
    club: userSetup.club || null,
    fkKicker: userSetup.fkKicker ?? null,
    tut: userSetup.tut || null,
  };
  writeAccounts(a);
}
function validId(id) { return /^[A-Za-z0-9가-힣_]{2,12}$/.test(id); }
function loginAccount(id, pw) {
  if (!id || !pw) return { ok: false, msg: '아이디와 비밀번호를 입력하세요.' };
  const a = readAccounts();
  const acc = a[id];
  if (!acc) return { ok: false, msg: '없는 아이디입니다. "새 계정 만들기"를 눌러 주세요.' };
  if (acc.pw !== hashPw(id, pw)) return { ok: false, msg: '비밀번호가 틀렸습니다.' };
  currentUser = id;
  resetUserSetup();
  applySetup(acc.setup);
  try { localStorage.setItem(LAST_KEY, id); } catch (e) { /* 무시 */ }
  return { ok: true };
}
function registerAccount(id, pw) {
  if (!validId(id)) return { ok: false, msg: '아이디는 2~12자 한글·영문·숫자·_ 만 됩니다.' };
  if (pw.length < 4) return { ok: false, msg: '비밀번호는 4자 이상이어야 합니다.' };
  const a = readAccounts();
  if (a[id]) return { ok: false, msg: '이미 있는 아이디입니다. 로그인해 주세요.' };
  a[id] = { pw: hashPw(id, pw), setup: null, created: Date.now() };
  writeAccounts(a);
  currentUser = id;
  resetUserSetup();
  try { localStorage.setItem(LAST_KEY, id); } catch (e) { /* 무시 */ }
  return { ok: true };
}

function colorById(id) {
  return TEAM_COLORS.find(c => c.id === id) || TEAM_COLORS[0];
}

function pickOppColor(myId) {
  // 대비가 큰 색을 상대에게
  const me = colorById(myId);
  let best = null, bestD = -1;
  for (const c of TEAM_COLORS) {
    if (c.id === myId) continue;
    const r1 = (me.hex >> 16) & 255, g1 = (me.hex >> 8) & 255, b1 = me.hex & 255;
    const r2 = (c.hex >> 16) & 255, g2 = (c.hex >> 8) & 255, b2 = c.hex & 255;
    let d = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
    if (c.id === 'red' || c.id === 'blue') d += 40; // 클래식 매치업 선호
    if (d > bestD) { bestD = d; best = c; }
  }
  return best?.id || 'red';
}

function teamName(blue) {
  if (blue) return userSetup.clubName || `${colorById(userSetup.colorId || 'blue').name} FC`;
  if (apcOpp) return apcOpp.name;
  const lg = currentLeague();
  return `${colorById(userSetup.oppColorId || 'red').name} CPU (${lg.short || lg.name})`;
}


function statValue(boosts, key, base = STAT_BASE) {
  return base + (boosts?.[key] || 0);
}

function buildCustomStats(boosts, base = STAT_BASE) {
  const o = {};
  for (const d of STAT_DEFS) o[d.key] = statValue(boosts, d.key, base);
  return o;
}

/** 체력 구간별 전체 스탯 감소량 (내 팀·상대 팀 똑같이 적용)
 *  90% 이하 -1 · 80% 이하 -2 · 70% 이하 -4 · 60% 이하 -8 · 50% 이하 -12 · 40% 이하 -16
 *  · 30% 이하 -20 · 20% 이하 -24 · 10% 이하 -28 */
const STAMINA_STEPS = [[90, 1], [80, 2], [70, 4], [60, 8], [50, 12], [40, 16], [30, 20], [20, 24], [10, 28]];
const STAMINA_REGEN_K = 0.9; // 질주하지 않을 때 체력 회복 빠르기 배율 — 소폭 하향 10% (사용자 요청 '소폭 하향' · 임의로 정한 값, 예전 1)
const STAMINA_PEN_K = 0.9; // 위 감소량에 곱함 — 감소 폭 10% 줄임 (사용자 요청, 예전 1) → 실제 -0.9 · -1.8 · -3.6 · -7.2 · -10.8 · -14.4 · -18 · -21.6 · -25.2
function staminaPenalty(p) {
  const st = p?.stamina ?? 100;
  let pen = 0;
  for (const [lim, v] of STAMINA_STEPS) if (st <= lim) pen = v;
  return Math.round(pen * STAMINA_PEN_K * 10) / 10;
}
