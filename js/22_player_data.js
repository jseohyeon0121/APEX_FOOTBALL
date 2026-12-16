// APEX FOOTBALL — 22_player_data.js
// 훈련/강화/한계 돌파 설정값 · 선수 데이터(players.json · players_sd.json) · SD 겉모습
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 선수 카드 · 훈련 · 훈련 돌파 · 상점 · 내 아이템 =====
const CARD_BADGE = 'BS'; // 기본 지급 선수 = BS(베이스) 카드
const badgeHtml = (t = CARD_BADGE) => `<span class="cbadge${t === 'SD' ? ' sd' : t === 'SP' ? ' sp' : t === 'PC' ? ' pc' : ''}">${t}</span>`;
// SP 카드 디자인: 'd1' 흰 진주(지금) · 'd2' 블랙 골드 · 'd3' 화이트 마블 · 'd4' 골드 선버스트 · 'd5' 크리스탈 컷 · 'd6' 블랙·화이트 반반 · 'd7' 블랙 크리스탈 컷 — 사용자가 7번 고름
const SP_DESIGN = 'd7';
// SP 위쪽 문장: 'c1' 별 3개(지금) · 'c0' 없음 · 'c2' 큰 별 + 빛살 · 'c3' 왕관 · 'c4' SPECIAL 리본 · 'c5' 월계관 + 별 — 사용자가 '없음' 고름
const SP_CREST = 'c0';
// SP 테두리 무늬(d7, 보석 없음): 'f0' 지금(1판에서 보석만 뺌) · 'f1' 금 덩굴 · 'f2' 아르데코 · 'f3' 빛살 · 날개 · 'f4' 레이스 — 후보는 tools/sp_designs.html
const SP_FRAME = 'f0';
// SP 가장 바깥 금 테두리: 'r0' 지금(사선 새김 금) · 'r1' 거울 금 · 'r2' 꼬인 금줄 · 'r3' 금 구슬 줄 · 'r4' 검정 에나멜 · 'r5' 그리스 무늬 · 'r6' 금 사슬 — 후보는 tools/sp_designs.html
const SP_RING = 'r4'; // 사용자가 E(검정 에나멜) 고름
// PC 카드 디자인: 'p36c' 성운 구름 옅게 + 작은 별 (사용자 결정 · 다른 시안은 tools/pc_designs.html)
const PC_DESIGN = 'p36c';
const cardCls = t => (t === 'SD' ? 'sd ' : t === 'SP' ? `sp ${SP_DESIGN} ${SP_CREST} ${SP_FRAME} ${SP_RING} ` : t === 'PC' ? `pc ${PC_DESIGN} ` : ''); // 카드 종류별 .fc 클래스 (BS = 없음)
// 카드 오버롤 숫자: 2자리 · 3자리 모두 같은 글자 크기 (.fc-ovr · --ovr-font — style.css, 사용자 요청) · o3 = 3자리 표시(모양은 같음)
const ovrTag = o => `<span class="fc-ovr${String(o).length >= 3 ? ' o3' : ''}">${o}</span>`;
// SP 카드 위에 얹는 반짝임: 테두리 장식(frame) · 지나가는 빛(sheen) · 반짝이는 별(spk) · 위쪽 금색 문장 — 모양 · 움직임은 style.css의 .fc.sp (겉모습만)
const SP_FX = `<span class="sp-fx"><i class="sp-frame"></i><i class="sp-crest"></i><i class="sp-sheen"></i>${Array.from({ length: 7 }, (_, k) => `<i class="sp-spk k${k}"></i>`).join('')}</span>`;
// ===================== 훈련 · 훈련 돌파 설정값 (숫자는 여기서 바꾸면 됨) =====================
const TRAIN_BASE_MAX = 5;                 // 기본 최대 훈련 레벨
const BREAK_MAX_BY = { BS: 5, SD: 8, PC: 8, SP: 15 }; // 카드 종류별 훈련 돌파 최대 횟수 (BS 최대 10레벨 · SD 최대 13레벨 · SP 최대 20레벨 — 사용자 결정 · PC 8회 = SD와 같게, 임의로 정한 값)
const BREAK_MAX = BREAK_MAX_BY.BS;        // (BS 기준 — 예전 코드 호환)
const TRAIN_LV_CAP = TRAIN_BASE_MAX + Math.max(...Object.values(BREAK_MAX_BY)); // 저장 데이터 범위 (20)
const SP_UNLOCK_LV = 10;                  // 특훈 해금 훈련 레벨 (BS · SD 같음)
// 돌파 n번째(1~15)의 [A코인, 돌파권] · 성공 확률(%) — 6~8번째(→11~13레벨)는 SD · SP (사용자 확인 수치)
// 9~15번째(→14~20레벨)는 SP만 — 임의로 정한 값 (8번째 뒤로 비용은 조금씩 더 늘고 확률은 조금씩 줄게)
const BREAK_COST = [[500, 10], [750, 12], [900, 15], [1200, 18], [1500, 22], [1800, 26], [2200, 30], [2700, 35],
  [3300, 40], [4000, 46], [4800, 53], [5700, 61], [6700, 70], [7800, 80], [9000, 90]];
const BREAK_RATE = [50, 30, 25, 20, 15, 12, 10, 8, 7, 6, 5, 4, 4, 3, 3]; // 실패할 때마다 그 선수의 다음 확률 +1%
const cardTypeOf = r => userSetup.roster?.[r]?.type || 'BS';
const brkMax = r => BREAK_MAX_BY[cardTypeOf(r)] ?? BREAK_MAX_BY.BS; // 이 카드의 훈련 돌파 최대 횟수
const fullLv = r => TRAIN_BASE_MAX + brkMax(r);                      // 이 카드의 최대 훈련 레벨
const breakRate = t => Math.min(100, BREAK_RATE[t.brk] + (t.brkFail || 0));
// ----- 강화 -----
// ===================== 강화 · 한계 돌파 설정값 (숫자는 여기서 바꾸면 됨) =====================
const ENH_BASE_MAX = 5;                 // 기본 강화 상한선
const ENH_MAX = 10;                     // 강화 최대 단계 (한계 돌파 5회)
// 강화 단계별 전체 능력치 보너스 (누적): 2강 +1 · 3강 +2 · 4강 +2 · 5강 +3 · 6강 +3 · 7강 +3 · 8강 +4 · 9강 +4 · 10강 +5
const ENH_BONUS = [0, 0, 1, 3, 5, 8, 11, 14, 18, 22, 27];
const enhLv = t => clamp(Math.floor(t?.enh || 1), 1, ENH_MAX);
const ENH_CARD_MAX = 10;                // 강화 카드 1~10강
/** 강화 카드 1장 성공 확률(%): 목표 단계 T — (T-1)강 카드 20% · T강 이상 카드 40% · 3강 강화에는 1강 카드도 10% · 그 외 낮은 카드 사용 불가 */
// 강화 카드 장당 확률: 목표 단계 이상 40% · 한 단계 아래 20% · 그 아래는 단계마다 줄어듦 (모든 카드 사용 가능)
const ENH_LOW_RATE = [20, 10, 5, 3, 2, 1, 1, 1, 1]; // 목표보다 1, 2, 3 … 단계 낮은 카드
const enhCardRate = (cardLv, target) => (cardLv >= target ? 40 : ENH_LOW_RATE[Math.min(ENH_LOW_RATE.length - 1, target - cardLv - 1)]);
const ENH_TABLE = [[1, 0.49], [2, 0.25], [3, 0.15], [4, 0.065], [5, 0.03], [6, 0.008], [7, 0.004], [8, 0.002], [9, 0.0007], [10, 0.0003]];
const LB_MAX = 5;                       // 한계 돌파 최대 횟수 (상한선 +5 → 10강)
const LB_EXP_NEED = 1000;               // 돌파 1회에 필요한 EXP
const LB_DUP_EXP = 1000;                // 같은 선수 · 시즌 · 종류 카드 1장 = EXP
const LB_CARD_EXPS = [300, 500, 600, 1000, 1500, 3000, 4500]; // 한계 돌파 카드 종류 (상점 판매 없음)
const lbCount = t => clamp(Math.floor(t?.lb || 0), 0, LB_MAX);
const enhCap = t => Math.min(ENH_MAX, ENH_BASE_MAX + lbCount(t)); // 지금 강화할 수 있는 최대 단계
const SHOP = [
  { id: 'trainBox', name: '훈련박스', price: 1000, ico: '📦', desc: '열면 훈련 EXP 카드 1장 — +100(50%) · +250(35%) · +500(10%) · +1000(5%)' },
  { id: 'breakBox', name: '훈련돌파박스', price: 1500, ico: '🎁', desc: '열면 훈련 돌파권 — 1장(50%) · 2장(30%) · 5장(15%) · 10장(5%)' },
  { id: 'redist', name: '훈련 재분배권', price: 3000, ico: '🔄', desc: '훈련으로 오른 능력치를 고른 7개 능력치에 다시 랜덤 분배' },
  { id: 'spTk', name: '특훈 재분배권', price: 5000, ico: '✦', desc: '특훈 재분배 1회에 1개 사용 — 기존 결과와 새 결과 중 선택' },
  { id: 'enhBox', name: '강화 박스', price: 4000, ico: '⬆', desc: '열면 강화 카드 1장 — 1강 49% · 2강 25% · 3강 15% · 4강 6.5% · 5강 3% · 6~10강 1%' },
  { id: 'bsPack', name: 'BS 랜덤 선수팩', price: 10000, ico: '🃏', desc: '모든 선수(8구단 + 이적시장 190명) 중 1명 · 모두 같은 확률 · 보관함으로' },
  { id: 'storeTk', name: '보관함 확장권', price: 10000, ico: '🗄', desc: '쓰면 보관함 최대 인원 +10명 (기본 100명 · 최대 200명) · 아이템 화면에서 사용' },
  { id: 'sdPack', name: 'SD 랜덤 선수팩', price: SD_PACK_PRICE, cur: 'S', ico: '🃏', desc: 'SD(Sports Day) 선수 중 1명 · 모두 같은 확률 · 보관함으로 · S코인으로 구매' },
  { id: 'mixPack', name: 'SD · PC · SP 랜덤 선수팩', price: MIX_PACK_PRICE, cur: 'S', ico: '🃏', desc: 'SD 80% · PC 19% · SP 1% 중 1명 · 보관함으로 · S코인으로 구매' }, // SP 스페셜 선수팩은 상점에서 뺌 (사용자 요청)
];
const EXP_CARDS = [1000, 500, 250, 100];
const statLabel = k => FO_LABEL[k] || STAT_DEFS.find(d => d.key === k)?.label || k;
const trainNeed = lv => ({ exp: 500 + 250 * (lv - 1), coin: 100 + 50 * (lv - 1) }); // lv = 올라갈 레벨
function emptyTrain() { return { lv: 0, brk: 0, exp: 0, bonus: {}, brkFail: 0, sp: {}, enh: 1, lb: 0, lbExp: 0 }; }
function emptyInv() { return { trainBox: 0, breakBox: 0, redist: 0, breakTk: 0, spTk: 0, enhBox: 0, bsPack: 0, sdPack: 0, spPack: 0, mixPack: 0, exp: { 100: 0, 250: 0, 500: 0, 1000: 0 }, enhCard: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 }, lbCard: { 300: 0, 500: 0, 600: 0, 1000: 0, 1500: 0, 3000: 0, 4500: 0 } }; }
function ensureInv() {
  if (!userSetup.inv) userSetup.inv = emptyInv();
  const v = userSetup.inv;
  v.exp = Object.assign({ 100: 0, 250: 0, 500: 0, 1000: 0 }, v.exp || {});
  v.enhCard = Object.assign({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 }, v.enhCard || {});
  v.lbCard = Object.assign({ 300: 0, 500: 0, 600: 0, 1000: 0, 1500: 0, 3000: 0, 4500: 0 }, v.lbCard || {});
  for (const k of ['trainBox', 'breakBox', 'redist', 'breakTk', 'spTk', 'enhBox', 'bsPack', 'sdPack', 'spPack', 'mixPack', 'storeTk']) v[k] = Math.max(0, Math.floor(v[k] || 0));
  ensureRoster();
  return v;
}
const trainMax = t => TRAIN_BASE_MAX + (t?.brk || 0);

// ===================== 선수 도감 (모든 선수 = BS 카드 템플릿) =====================
// · 8구단(팀 컬러) × 20명: 선발 11 · 교체 7 · 후보 2 — 선발 평균 오버롤 약 65
// · 이적시장(도감) 전용 선수 30명 (오버롤 높음)
// · 카드 종류 'BS', 시즌 '26
const CARD_SEASON = "'26", CARD_TYPE = 'BS';
// 선수 데이터는 players.json 에서 불러옴 (오버롤 ovr은 능력치 fo로 자동 계산)
const PLAYER_JSON = APEX_BOOT.PLAYER_JSON; // players.json — main.js가 먼저 불러옴
const CLUB_SUFFIX = { blue: 'FC', red: '유나이티드', white: '시티', black: '로버스', green: '애슬레틱', orange: '원더러스', yellow: '레인저스', cyan: '알비온' };
const clubName = colorId => { const c = TEAM_COLORS.find(t => t.id === colorId); return c ? `${c.name} ${CLUB_SUFFIX[c.id] || 'FC'}` : '자유계약'; };
let PLAYER_DB = null;
function playerDb() {
  if (PLAYER_DB) return PLAYER_DB;
  const db = (PLAYER_JSON.players || []).map((p, i) => ({ ...p, tid: i, fo: { ...p.fo } }));
  for (const t of db) { const ks = posKeys(t.pos); t.ovr = Math.round(ks.reduce((a, k) => a + (t.fo[k] || 0), 0) / ks.length); }
  return (PLAYER_DB = db);
}
// ----- SD(Sports Day) 카드 선수: players_sd.json (players.json과 따로) · 번호(tid) = SD_TID0 + sid -----
// 능력치를 다 채운 선수만 게임에 들어감 (fo 합이 0인 선수는 빠짐) · BS 선수팩 · 도감 · 구단에는 안 섞임
const SD_TID0 = 1000;
const SD_JSON = APEX_BOOT.SD_JSON; // players_sd.json — main.js가 먼저 불러옴
let SD_MAP = null;
function sdDb() {
  if (SD_MAP) return SD_MAP;
  SD_MAP = new Map((SD_JSON.players || []).filter(p => p && p.fo && Object.values(p.fo).some(v => v > 0)).map((p, k) => {
    const sid = Number.isInteger(p.sid) ? p.sid : k;
    const t = { ...p, sid, tid: SD_TID0 + sid, type: 'SD', club: null, grp: null, fo: { ...p.fo } };
    const ks = posKeys(t.pos); t.ovr = Math.round(ks.reduce((a, q) => a + (t.fo[q] || 0), 0) / ks.length);
    return [t.tid, t];
  }));
  return SD_MAP;
}
const sdPlayers = () => [...sdDb().values()];
// ----- SP(Special) 카드 선수: players_sp.json (따로 · 사용자가 tools/sp_input.html로 능력치 입력) · 번호(tid) = SP_TID0 + sid -----
// SD와 같은 방식: 능력치를 하나라도 쓴 선수만 게임에 들어감 (전부 0이면 숨김 — 사용자 결정)
const SP_TID0 = 2000;
const SP_JSON = APEX_BOOT.SP_JSON || { players: [] };
let SP_MAP = null;
function spDb() {
  if (SP_MAP) return SP_MAP;
  SP_MAP = new Map((SP_JSON.players || []).filter(p => p && p.fo && Object.values(p.fo).some(v => v > 0)).map((p, k) => {
    const sid = Number.isInteger(p.sid) ? p.sid : k;
    const t = { ...p, sid, tid: SP_TID0 + sid, type: 'SP', club: null, grp: null, fo: { ...p.fo } };
    const ks = posKeys(t.pos); t.ovr = Math.round(ks.reduce((a, q) => a + (t.fo[q] || 0), 0) / ks.length);
    return [t.tid, t];
  }));
  return SP_MAP;
}
const spPlayers = () => [...spDb().values()];
const isSpTid = tid => tid >= SP_TID0 && tid < PC_TID0;
// ----- PC(Physical Education Class) 카드 선수: players_pc.json (따로 · 사용자가 tools/pc_input.html로 능력치 입력) · 번호(tid) = PC_TID0 + sid -----
// SD · SP와 같은 방식: 능력치를 하나라도 쓴 선수만 게임에 들어감
const PC_TID0 = 3000;
const PC_JSON = APEX_BOOT.PC_JSON || { players: [] };
let PC_MAP = null;
function pcDb() {
  if (PC_MAP) return PC_MAP;
  PC_MAP = new Map((PC_JSON.players || []).filter(p => p && p.fo && Object.values(p.fo).some(v => v > 0)).map((p, k) => {
    const sid = Number.isInteger(p.sid) ? p.sid : k;
    const t = { ...p, sid, tid: PC_TID0 + sid, type: 'PC', club: null, grp: null, fo: { ...p.fo } };
    const ks = posKeys(t.pos); t.ovr = Math.round(ks.reduce((a, q) => a + (t.fo[q] || 0), 0) / ks.length);
    return [t.tid, t];
  }));
  return PC_MAP;
}
const pcPlayers = () => [...pcDb().values()];
const isPcTid = tid => tid >= PC_TID0;
const kindPlayers = k => (k === 'SD' ? sdPlayers() : k === 'PC' ? pcPlayers() : k === 'SP' ? spPlayers() : []);
/** SD · PC · SP 랜덤 선수팩 1장: 종류 확률(MIX_PACK_RATE) → 그 종류 선수 중 같은 확률 (선수가 0명인 종류는 빼고 나눔) */
function rollMixPack() {
  const R = MIX_PACK_RATE.filter(([k]) => kindPlayers(k).length);
  if (!R.length) return null;
  let x = Math.random() * R.reduce((a, [, w]) => a + w, 0), k = R[R.length - 1][0];
  for (const [kk, w] of R) { if (x < w) { k = kk; break; } x -= w; }
  const L = kindPlayers(k);
  return L[Math.floor(Math.random() * L.length)].tid;
}
// SD · SP 카드 소속 (구단 대신 학교 · 반 — 사용자 결정). 표시만 · 구단 필터 · 유니폼은 그대로(구단 없음)
const CARD_SCHOOL = { SD: '여수고등학교 2-5반', SP: '여수고등학교 2-4반', PC: '여수고등학교 2-5반' }; // PC = SD와 같은 반 (임의로 정한 값)
const orgOf = T => CARD_SCHOOL[kindOfTid(T.tid)] || clubName(T.club); // 소속 표시 글자 (BS = 구단 · 자유계약)
const isSdTid = tid => tid >= SD_TID0 && tid < SP_TID0;
/** 카드 종류 (선수 번호로): BS · SD · SP */
const kindOfTid = tid => (isPcTid(tid) ? 'PC' : isSpTid(tid) ? 'SP' : isSdTid(tid) ? 'SD' : CARD_TYPE);
const tplOf = tid => (isPcTid(tid) ? pcDb().get(tid) : isSpTid(tid) ? spDb().get(tid) : isSdTid(tid) ? sdDb().get(tid) : playerDb()[tid]) || playerDb()[0];
/** 주발 · 약발 표시: 주발이 먼저 — "오른발 5 · 왼발 3" (weakFoot 5 = 양발잡이) */
const footText = t => { const w = clamp(Math.round(t?.weakFoot ?? 3), 1, 5); return t?.foot === 'left' ? `왼발 5 · 오른발 ${w}` : `오른발 5 · 왼발 ${w}`; };
// 선수 사진: players.json의 "photo" 칸(photos 폴더 안 파일 이름)을 실제 주소로 바꿔 줌. 빈 칸이면 null
const PHOTO_DIR = './photos/';
/** 선수 사진 주소: "photo" 칸이 경로(img/faces/SD/…)면 그대로, 파일 이름만 있으면 photos 폴더 · 없으면 null */
const photoUrlOf = T => (T?.photo ? new URL(T.photo.includes('/') ? T.photo : PHOTO_DIR + T.photo, BASE_URL).href : null);
const playerPhotoUrl = tid => photoUrlOf(tplOf(tid));
// ===================== SD 선수 겉모습 (faces.js의 SD_FACES · 판정과 무관) =====================
/** 3D 모델용 겉모습 (SD 선수만 · faces.js에 없으면 null) */
function lookOf(T) {
  if (!T || (T.type !== 'SD' && T.type !== 'PC')) return null; // PC 카드도 같은 사람이면 SD 얼굴 (이름으로 찾음)
  const L = SD_FACES[T.name];
  return L ? { ...L, name: T.name } : null;
}
// SP 카드 큰 사진(머리 ~ 허벅지, 사용자 요청 '전체적인 모습이 잘 보이게'): 카드에만 씀 — 작은 얼굴(라인업 목록 등)은 "photo" 그대로
// 선수 이름 → 사진 경로 (없으면 예전처럼 "photo"를 카드에 씀) · 카드 안 크기 · 자리는 style.css .fc-face.ph.full
const SP_CARD_PHOTO = { '문건주': 'img/faces/SP/card/문건주.png' };
/** 카드 얼굴: 사진이 있으면 사진, 없으면 회색 얼굴 그림 */
const cardFace = T => {
  const full = T?.type === 'SP' && SP_CARD_PHOTO[T.name];
  if (full) return `<img class="fc-face ph full" src="${new URL(full, BASE_URL).href}" alt="" loading="lazy">`;
  const u = photoUrlOf(T); return u ? `<img class="fc-face ph" src="${u}" alt="" loading="lazy">` : `<img class="fc-face" src="${FACE_CARD}" alt="">`;
};
const clubPlayers = colorId => playerDb().filter(t => t.club === colorId);

// ----- 내 선수 카드: roster[r] = { uid, tid, season, type } · 훈련/강화/한계돌파는 train[r] -----
// 라인업: 선발 11 · 교체 7 · 후보 2 (lineup.xi/subs/res = r 목록) · 그 밖의 카드는 보관함
const ROSTER_V = 2;
let cardUidSeq = 0;
function newCard(tid) { const ty = kindOfTid(tid); return { uid: Date.now().toString(36) + (++cardUidSeq).toString(36) + Math.floor(Math.random() * 1e6).toString(36), tid, season: ty === CARD_TYPE ? CARD_SEASON : '', type: ty }; } // SD · SP는 시즌 표기 없음
function ensureRoster() {
  let R = userSetup.roster;
  if (userSetup.rosterV !== ROSTER_V || !Array.isArray(R) || R.length < 11 || R.some(c => !Number.isInteger(c?.tid))) {
    // 기본 선수 대신 내 구단(팀 컬러) 선수 20명으로 시작 — 예전 기본 선수 · 훈련 기록은 정리
    const club = clubPlayers(userSetup.colorId || 'blue');
    R = club.map(t => newCard(t.tid));
    userSetup.roster = R;
    userSetup.train = R.map(() => emptyTrain());
    userSetup.lineup = { xi: club.map((t, k) => (t.grp === 'xi' ? k : -1)).filter(k => k >= 0), subs: club.map((t, k) => (t.grp === 'subs' ? k : -1)).filter(k => k >= 0), res: club.map((t, k) => (t.grp === 'res' ? k : -1)).filter(k => k >= 0) };
    userSetup.rosterV = ROSTER_V;
    userSetup.pids = null;
  }
  if (!Array.isArray(userSetup.train) || userSetup.train.length !== R.length) {
    const old = Array.isArray(userSetup.train) ? userSetup.train : [];
    userSetup.train = R.map((_, r) => old[r] || emptyTrain());
  }
  const L = userSetup.lineup;
  const all = L ? [...(L.xi || []), ...(L.subs || []), ...(L.res || [])] : [];
  const ok = L && Array.isArray(L.xi) && L.xi.length === 11 && Array.isArray(L.subs) && Array.isArray(L.res)
    && new Set(all).size === all.length && all.every(r => Number.isInteger(r) && r >= 0 && r < R.length);
  if (!ok) userSetup.lineup = { xi: Array.from({ length: 11 }, (_, i) => i), subs: Array.from({ length: Math.min(7, R.length - 11) }, (_, k) => 11 + k), res: Array.from({ length: clamp(R.length - 18, 0, 2) }, (_, k) => 18 + k) };
  return R;
}
const inSquad = r => { const L = (ensureRoster(), userSetup.lineup); return L.xi.includes(r) || L.subs.includes(r) || L.res.includes(r); };
const storageList = () => { ensureRoster(); return userSetup.roster.map((_, r) => r).filter(r => !inSquad(r)); };
/** 카드 추가 (보관함으로) → r */
function addCard(tid) { ensureRoster(); userSetup.roster.push(newCard(tid)); userSetup.train.push(emptyTrain()); dexSeen(); return userSetup.roster.length - 1; } // 도감 수집 기록도 남김
/** 카드 삭제 (한계 돌파 재료 등) — 라인업 번호도 맞춰서 당김 */
function removeCards(rs) {
  ensureRoster();
  const del = new Set(rs.filter(r => !inSquad(r)));
  if (!del.size) return;
  const map = []; let n = 0;
  userSetup.roster.forEach((_, r) => { map[r] = del.has(r) ? -1 : n++; });
  userSetup.roster = userSetup.roster.filter((_, r) => !del.has(r));
  userSetup.train = userSetup.train.filter((_, r) => !del.has(r));
  const L = userSetup.lineup;
  for (const k of ['xi', 'subs', 'res']) L[k] = L[k].map(r => map[r]);
  if (Number.isInteger(trainUi?.sel)) trainUi.sel = Math.max(0, map[trainUi.sel] ?? 0);
  if (Number.isInteger(trainUi?.stick)) trainUi.stick = map[trainUi.stick] ?? null;
  if (Number.isInteger(squadUi?.selR)) squadUi.selR = Math.max(0, map[squadUi.selR] ?? 0);
}
const cardTpl = r => tplOf(ensureRoster()[r]?.tid ?? 0);
const xiR = i => (ensureRoster(), userSetup.lineup.xi[i]);
/** 경기용: 선발 11자리의 등번호 */
function ensurePids() { ensureRoster(); return userSetup.lineup.xi.map(r => cardTpl(r).num); }
const pname = r => cardTpl(r).name;
function placeOf(r) {
  const L = (ensureRoster(), userSetup.lineup);
  let k = L.xi.indexOf(r); if (k >= 0) return { kind: 'xi', idx: k };
  k = L.subs.indexOf(r); if (k >= 0) return { kind: 'subs', idx: k };
  k = L.res.indexOf(r); if (k >= 0) return { kind: 'res', idx: k };
  return { kind: 'store', idx: storageList().indexOf(r) };
}
const labelOf = r => { const pl = placeOf(r); return pl.kind === 'xi' ? getFormationSlots(userSetup.formation)[pl.idx].label : posOf(r); };
const rosterOrder = () => { ensureRoster(); const L = userSetup.lineup; return [...L.xi, ...L.subs, ...L.res, ...storageList()]; };
/** 선수 r의 능력치: 선발이면 그 자리 포지션 기준 오버롤, 아니면 원래 포지션 기준 */
const statsOf = r => { const pl = placeOf(r); return pl.kind === 'xi' ? slotStats(pl.idx) : rStats(r); };
const trainSum = t => Object.values(t?.bonus || {}).reduce((a, b) => a + b, 0);
