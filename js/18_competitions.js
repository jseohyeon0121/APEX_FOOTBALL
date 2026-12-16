// APEX FOOTBALL — 18_competitions.js
// APC 에펙컵 · 리그 시즌 · S코인 · 우승 세리머니 · 컵대회 오프닝
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== APC 에펙컵: 8팀 토너먼트 =====
const APC_SUFFIX = ['유나이티드', '시티', '로버스', '애슬레틱', '원더러스', '레인저스', '알비온', '스포르팅'];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const APC_ENH_MIN = 5, APC_ENH_MAX = 10, APC_TR = 10; // APC 상대 강화 · 훈련
function apcIQ(base) { return clamp(0.15 + (base - 65) / 29 * 0.85, 0.15, 1); }
function newApc() {
  const mine = userSetup.colorId || 'blue';
  const others = TEAM_COLORS.filter(c => c.id !== mine);
  const suf = shuffle(APC_SUFFIX.slice());
  // 상대 7팀: 구단 선수 · 강화 5~10강 랜덤 · 훈련 10레벨
  const teams = [{ colorId: mine, name: teamName(true), base: teamOvr(), user: true }]
    .concat(others.map((c, i) => { const enh = APC_ENH_MIN + Math.floor(Math.random() * (APC_ENH_MAX - APC_ENH_MIN + 1)); return { colorId: c.id, name: `${c.name} ${suf[i]}`, enh, tr: APC_TR, base: clubXI(c.id, '4-3-3', { enh, tr: APC_TR }).ovr, user: false }; }));
  const slots = shuffle(teams.map((_, i) => i)); // 대진표 자리 → 팀 번호
  userSetup.apc = { teams, slots, round: 0, res: [[], [], []], out: false, champ: null, drawn: false };
  saveSetup();
}
/** 라운드별 대진: 이전 라운드 승자들로 */
function apcEntrants(r) {
  const A = userSetup.apc;
  if (r === 0) return A.slots.slice();
  return A.res[r - 1].map(m => m?.w);
}
function apcSim(a, b) {
  const A = userSetup.apc;
  const ra = A.teams[a].base, rb = A.teams[b].base;
  const pois = l => { let k = 0, p = Math.exp(-l), s = p, u = Math.random(); while (u > s && k < 8) { k++; p *= l / k; s += p; } return k; };
  const ga = pois(1.2 * Math.exp((ra - rb) / 18)), gb = pois(1.2 * Math.exp((rb - ra) / 18));
  let w = ga > gb ? a : gb > ga ? b : null, pk = null;
  if (w == null) {
    w = Math.random() < 0.5 + (ra - rb) / 60 ? a : b;
    const lo = 2 + Math.floor(Math.random() * 3);
    pk = w === a ? [lo + 1, lo] : [lo, lo + 1];
  }
  return { a, b, ga, gb, pk, w };
}
/** 이번 라운드에서 내 경기를 뺀 나머지를 시뮬레이션 */
function apcSimRest(r) {
  const A = userSetup.apc;
  const ent = apcEntrants(r);
  for (let m = 0; m < ent.length / 2; m++) {
    if (A.res[r][m]) continue;
    const a = ent[m * 2], b = ent[m * 2 + 1];
    if (A.teams[a].user || A.teams[b].user) continue;
    A.res[r][m] = apcSim(a, b);
  }
}
function apcUserMatch(r) {
  const A = userSetup.apc;
  const ent = apcEntrants(r);
  for (let m = 0; m < ent.length / 2; m++) {
    const a = ent[m * 2], b = ent[m * 2 + 1];
    if (A.teams[a]?.user || A.teams[b]?.user) return { m, a, b, opp: A.teams[a].user ? b : a };
  }
  return null;
}
function apcRecordUserResult(won) {
  const A = userSetup.apc;
  if (!A || A.out || A.champ != null) return;
  const um = apcUserMatch(A.round);
  if (!um) return;
  const userIsA = A.teams[um.a].user;
  const ga = userIsA ? score[0] : score[1], gb = userIsA ? score[1] : score[0];
  const pkU = penState && penState.blueTaken + penState.redTaken > 0 ? [penState.blueGoals, penState.redGoals] : null;
  const pk = pkU ? (userIsA ? pkU : [pkU[1], pkU[0]]) : null;
  const userIdx = userIsA ? um.a : um.b;
  A.res[A.round][um.m] = { a: um.a, b: um.b, ga, gb, pk, w: won ? userIdx : um.opp };
  apcSimRest(A.round);
  if (!won) { A.out = true; A.outRound = A.round; }
  if (A.round === 2) A.champ = A.res[2][0].w;
  else A.round++;
  saveSetup();
}
/** 탈락 후: 남은 경기 모두 시뮬레이션 */
function apcFinishAll() {
  const A = userSetup.apc;
  while (A.champ == null) {
    apcSimRest(A.round);
    if (A.round === 2) A.champ = A.res[2][0].w;
    else A.round++;
  }
  saveSetup();
  renderApc();
}

// ===== 리그 시즌: 8구단 · 홈/원정 2번씩 = 14경기 =====
const SEASON_PRIZE = [20000, 14000, 10000, 7000, 5000, 3500, 2500, 1500];
const SIM_ROSTER = [
  { num: 9, label: 'ST', g: 5, a: 1.5 }, { num: 10, label: 'CAM', g: 3, a: 3 }, { num: 11, label: 'LW', g: 3, a: 2.5 },
  { num: 7, label: 'RW', g: 3, a: 2.5 }, { num: 8, label: 'CM', g: 1.6, a: 2.2 }, { num: 6, label: 'CDM', g: 0.8, a: 1.4 },
  { num: 4, label: 'CB', g: 0.6, a: 0.4 }, { num: 5, label: 'CB', g: 0.6, a: 0.4 }, { num: 2, label: 'RB', g: 0.4, a: 1.1 }, { num: 3, label: 'LB', g: 0.4, a: 1.1 },
];
const seasonMonth = r => Math.min(3, Math.floor(r / 4)); // 4라운드 = 한 달
function pickW(list, key, not) { const l = list.filter(x => x !== not); let t = l.reduce((a, x) => a + x[key], 0) * Math.random(); for (const x of l) { t -= x[key]; if (t <= 0) return x; } return l[0]; }
function addStat(S, team, num, label, kind, r) {
  S.pl = S.pl || {};
  const k = `${team}-${num}`;
  const e = S.pl[k] = S.pl[k] || { team, num, label, g: 0, a: 0, mg: [0, 0, 0, 0], ma: [0, 0, 0, 0] };
  const m = seasonMonth(r);
  if (kind === 'g') { e.g++; e.mg[m]++; } else { e.a++; e.ma[m]++; }
}
function simScorers(S, team, goals, r) {
  for (let i = 0; i < goals; i++) {
    const sc = pickW(SIM_ROSTER, 'g');
    addStat(S, team, sc.num, sc.label, 'g', r);
    if (Math.random() < 0.72) { const as = pickW(SIM_ROSTER, 'a', sc); addStat(S, team, as.num, as.label, 'a', r); }
  }
}
function leagueMult() { return LEAGUE_MULT[Math.max(0, LEAGUES.findIndex(l => l.id === userSetup.leagueId))] || 1; }
function newSeason() {
  const lg = currentLeague();
  const mine = userSetup.colorId || 'blue';
  const others = shuffle(TEAM_COLORS.filter(c => c.id !== mine));
  const offs = shuffle([-4, -3, -1, 0, 1, 2, 4]);
  const suf = shuffle(['FC', '유나이티드', '시티', '로버스', '애슬레틱', '원더러스', '레인저스', '알비온']);
  const teams = [{ colorId: mine, name: teamName(true), base: teamOvr(), user: true }]
    .concat(others.map((c, i) => ({ colorId: c.id, name: clubName(c.id), base: clubXI(c.id, '4-3-3', lg).ovr, user: false })));
  // 라운드 로빈(원형 방식): 7라운드 + 홈/원정 바꿔 7라운드
  const ids = shuffle([0, 1, 2, 3, 4, 5, 6, 7]);
  const half = [];
  let arr = ids.slice();
  for (let r = 0; r < 7; r++) {
    const pairs = [];
    for (let i = 0; i < 4; i++) {
      const a = arr[i], b = arr[7 - i];
      pairs.push(r % 2 ? [b, a] : [a, b]);
    }
    half.push(pairs);
    arr = [arr[0], arr[7], ...arr.slice(1, 7)];
  }
  const sched = half.concat(half.map(rd => rd.map(([h, a]) => [a, h])));
  userSetup.season = { leagueId: lg.id, teams, sched, round: 0, res: [], done: false, prize: null };
  saveSetup();
}
function seasonTable() {
  const S = userSetup.season;
  const T = S.teams.map((t, i) => ({ i, t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
  for (const rd of S.res) for (const m of rd || []) {
    if (!m) continue;
    const H = T[m.h], A = T[m.a];
    H.p++; A.p++; H.gf += m.hg; H.ga += m.ag; A.gf += m.ag; A.ga += m.hg;
    if (m.hg > m.ag) { H.w++; A.l++; H.pts += 3; }
    else if (m.hg < m.ag) { A.w++; H.l++; A.pts += 3; }
    else { H.d++; A.d++; H.pts++; A.pts++; }
  }
  return T.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.t.name.localeCompare(y.t.name));
}
function seasonUserMatch() {
  const S = userSetup.season;
  const rd = S.sched[S.round];
  if (!rd) return null;
  for (let m = 0; m < rd.length; m++) {
    const [h, a] = rd[m];
    if (S.teams[h].user || S.teams[a].user) return { m, h, a, home: S.teams[h].user, opp: S.teams[h].user ? a : h };
  }
  return null;
}
function simScore(ra, rb, homeAdv = 0.1) {
  const pois = l => { let k = 0, p = Math.exp(-l), s2 = p, u = Math.random(); while (u > s2 && k < 8) { k++; p *= l / k; s2 += p; } return k; };
  const k = STAT_GAP / 18; // 능력치 차이 체감: 경기와 같은 기준 (예전 1/18 → STAT_GAP배)
  return [pois(1.3 * Math.exp((ra - rb) * k + homeAdv)), pois(1.3 * Math.exp((rb - ra) * k - homeAdv))];
}
function seasonRecordUserResult() {
  const S = userSetup.season;
  if (!S || S.done) return '';
  const um = seasonUserMatch();
  if (!um) return '';
  const r = S.round;
  S.res[r] = S.res[r] || [];
  S.res[r][um.m] = um.home ? { h: um.h, a: um.a, hg: score[0], ag: score[1] } : { h: um.h, a: um.a, hg: score[1], ag: score[0] };
  // 내 경기 득점·도움 기록
  const me = S.teams.findIndex(t => t.user);
  for (const g of matchGoals) {
    if (g.own || g.num == null) continue;
    const team = g.blue ? me : um.opp;
    addStat(S, team, g.num, g.label, 'g', r);
    if (g.anum != null) addStat(S, team, g.anum, g.alabel, 'a', r);
  }
  return seasonFinishRound();
}
/** 이번 라운드의 다른 경기들을 시뮬레이션하고 라운드를 넘김 (마지막 라운드면 시즌 종료 → 결산 대기) */
function seasonFinishRound() {
  const S = userSetup.season, r = S.round;
  S.res[r] = S.res[r] || [];
  S.sched[r].forEach(([h, a], m) => {
    if (S.res[r][m]) return;
    const [hg, ag] = simScore(S.teams[h].base, S.teams[a].base);
    S.res[r][m] = { h, a, hg, ag };
    simScorers(S, h, hg, r); simScorers(S, a, ag, r);
  });
  S.round++;
  let html = '';
  if (S.round >= S.sched.length) {
    S.done = true; S.settled = false; S.prize = null;
    const rank = seasonTable().findIndex(x => x.t.user) + 1;
    html = `<div class="reward season-end"><div class="rw-h">🏁 시즌 종료 — 최종 <b style="margin:0 4px;color:#fde68a">${rank}위</b></div><div class="rw-sum">리그 화면에서 <b>결산하기</b>를 눌러 순위 보상을 받으세요</div></div>`;
  }
  saveSetup();
  return html;
}
// ----- 빠른 진행: 직접 뛰지 않고 시뮬레이션 (보상 40% 감소) -----
const QUICK_SIM_RATE = 0.6; // 빠른 진행 보상 비율 (40% 감소)
function seasonQuick() {
  const S = userSetup.season;
  const um = seasonUserMatch();
  if (!S || S.done || !um) return;
  const r = S.round, me = S.teams.findIndex(t => t.user), o = S.teams[um.opp];
  const myBase = teamOvr();
  const [hg, ag] = um.home ? simScore(myBase, o.base) : simScore(o.base, myBase);
  S.res[r] = S.res[r] || [];
  S.res[r][um.m] = { h: um.h, a: um.a, hg, ag };
  const mg = um.home ? hg : ag, og = um.home ? ag : hg;
  simScorers(S, me, mg, r); simScorers(S, um.opp, og, r);
  // 보상: 결과 · 득점 · 득실 · 무실점 × 리그 보정 × 60%
  const won = mg > og, lost = mg < og, mult = leagueMult();
  const items = [[won ? '승리' : lost ? '패배' : '무승부', won ? 1500 : lost ? 300 : 700]];
  if (mg) items.push([`득점 ${Math.min(6, mg)}골`, Math.min(6, mg) * 120]);
  if (mg > og) items.push([`득실차 +${mg - og}`, Math.min(5, mg - og) * 100]);
  if (!og) items.push(['무실점', 200]);
  const base = items.reduce((a, [, v]) => a + v, 0);
  const coins = Math.round(base * mult * QUICK_SIM_RATE / 10) * 10;
  const exp = Math.round(((won ? 120 : lost ? 40 : 70) + Math.min(60, mg * 10)) * QUICK_SIM_RATE);
  userSetup.coins = (userSetup.coins || 0) + coins;
  const lvUp = addClubExp(exp);
  const endHtml = seasonFinishRound();
  renderSeason();
  const el = $('settle-pop');
  el.innerHTML = `<div class="stl-box quick"><div class="stl-h">⏩ 빠른 진행 · ${r + 1}라운드</div>
    <div class="qs-score"><span>${kitDot(S.teams[me].colorId)}${escapeHtml(S.teams[me].name)}</span><b>${mg} : ${og}</b><span>${escapeHtml(o.name)}${kitDot(o.colorId)}</span></div>
    <div class="qs-res ${won ? 'w' : lost ? 'l' : 'd'}">${won ? '승리' : lost ? '패배' : '무승부'}</div>
    <div class="stl-items">${items.map(([k, v]) => `<span>${k} ${v.toLocaleString()}</span>`).join('')}<span>× 리그 ${mult}</span><span class="cut">× 빠른 진행 ${QUICK_SIM_RATE * 100}%</span></div>
    <div class="stl-total"><span class="coin">A</span> +${coins.toLocaleString()} <small>· 구단 EXP +${exp}${lvUp ? ` · 레벨 업! Lv.${ensureClub().lv}` : ''}</small></div>
    ${endHtml ? '<div class="stl-note">🏁 시즌 마지막 경기였어요 — <b>결산하기</b>로 순위 보상을 받으세요</div>' : ''}
    <button type="button" class="btn" id="stl-ok">확인</button></div>`;
  el.classList.add('show');
  $('stl-ok')?.addEventListener('click', () => el.classList.remove('show'));
}
const kitDot = id => `<i class="kit" style="background:${colorById(id).css}"></i>`;
/** 경기 방식 고르기: 직접 플레이 / 빠른 진행 */
function seasonChooseMode() {
  const S = userSetup.season, um = seasonUserMatch();
  if (!um) return;
  const o = S.teams[um.opp];
  const el = $('settle-pop');
  el.innerHTML = `<div class="stl-box mode"><div class="stl-h">${S.round + 1}라운드 · ${um.home ? '홈' : '원정'} vs ${kitDot(o.colorId)}${escapeHtml(o.name)} <small>OVR ${o.base}</small></div>
    <div class="md-opts">
      <button type="button" class="md-opt" id="md-play"><b>🎮 직접 플레이</b><small>경기를 직접 뛰어요 · 보상 100%</small></button>
      <button type="button" class="md-opt" id="md-quick"><b>⏩ 빠른 진행</b><small>팀 능력치로 결과를 바로 계산 · 보상 ${QUICK_SIM_RATE * 100}% (40% 감소)</small></button>
    </div><button type="button" class="btn ghost" id="md-x">취소</button></div>`;
  el.classList.add('show');
  $('md-x')?.addEventListener('click', () => el.classList.remove('show'));
  $('md-play')?.addEventListener('click', () => { el.classList.remove('show'); seasonPlay(); });
  $('md-quick')?.addEventListener('click', () => { el.classList.remove('show'); seasonQuick(); });
}
// ----- 결산: 리그 순위 / 대회 성적만큼 보상 · 우승하면 세리머니 -----
const SEASON_ITEMS = [{ enhBox: 3, bsPack: 2 }, { enhBox: 2, bsPack: 1 }, { enhBox: 1, bsPack: 1 }]; // 1~3위 아이템 보상
const APC_STAGE = ['8강 탈락', '4강 탈락', '준우승', '우승'];
const APC_PRIZE = [3000, 7000, 14000, 30000];
const APC_ITEMS = [null, { enhBox: 1 }, { enhBox: 2, bsPack: 1 }, { enhBox: 4, bsPack: 3 }];
const ITEM_NAME = { enhBox: '강화 박스', bsPack: 'BS 선수팩', sdPack: 'SD 선수팩', spPack: 'SP 선수팩', mixPack: 'SD · PC · SP 선수팩', trainBox: '훈련박스', breakBox: '훈련돌파박스' };
// ===================== S코인 (스카웃 전용 코인 · SD 선수팩) 설정값 =====================
// 우승했을 때만 지급 (못 하면 0) — 리그 1위: 리그가 높을수록 +1 · APL 20 · APC 에펙컵 우승 20
const SCOIN_LEAGUE_WIN = { amateur: 0, semi3: 1, semi2: 2, semi1: 3, pro3: 4, pro2: 5, pro1: 6, master3: 7, master2: 8, master1: 9, challenger: 10, apl: 20 };
const SCOIN_APC_WIN = 20;
const SD_PACK_PRICE = 100;   // SD 랜덤 선수팩 가격 (S코인)
const SP_PACK_PRICE = 300;   // SP 스페셜 선수팩 가격 (S코인) — 임의로 정한 값 · 상점에서는 뺌(사용자 요청 'SP선수팩 삭제') · 이미 가진 팩은 아이템 화면에서 열 수 있음
// SD · PC · SP 랜덤 선수팩 (사용자 결정: S코인 300 · SD 80% · PC 19% · SP 1%) — 고른 종류 안에서는 모두 같은 확률 · 그 종류 선수가 0명이면 남은 종류끼리 비율대로
const MIX_PACK_PRICE = 300;
const MIX_PACK_RATE = [['SD', 80], ['PC', 19], ['SP', 1]];
const scoinIco = (cls = '') => `<span class="coin s ${cls}">S</span>`;
function giveItems(it) { const v = ensureInv(); for (const [k, n] of Object.entries(it || {})) v[k] = (v[k] || 0) + n; }
const itemsText = it => Object.entries(it || {}).map(([k, n]) => `${ITEM_NAME[k] || k} ${n}개`).join(' · ');
function seasonSettle() {
  const S = userSetup.season;
  if (!S || !S.done || S.settled) return;
  const tbl = seasonTable(), rank = tbl.findIndex(x => x.t.user) + 1;
  const coins = Math.round(SEASON_PRIZE[rank - 1] * leagueMult() / 10) * 10;
  const items = SEASON_ITEMS[rank - 1] || null;
  const scoins = rank === 1 ? (SCOIN_LEAGUE_WIN[S.leagueId || userSetup.leagueId] ?? 0) : 0; // S코인: 우승만
  userSetup.coins = (userSetup.coins || 0) + coins;
  userSetup.scoins = (userSetup.scoins || 0) + scoins;
  giveItems(items);
  S.settled = true; S.prize = { rank, coins, items, scoins };
  saveSetup();
  renderSeason();
  const lg = currentLeague();
  const pl = Object.values(S.pl || {}), top = k => pl.filter(e => e[k] > 0).sort((a, b) => b[k] - a[k])[0];
  const g = top('g'), a = top('a');
  const honor = [g && `⚽ 득점왕 ${S.teams[g.team].name} ${g.num}번 (${g.g}골)`, a && `🅰️ 도움왕 ${S.teams[a.team].name} ${a.num}번 (${a.a}도움)`].filter(Boolean);
  const panel = { title: `${lg.name} 시즌 결산`, big: `${rank}위`, sub: rank === 1 ? '🏆 리그 우승!' : `${tbl[0].t.name} 우승`, coins, items, honor, scoins,
    table: tbl.slice(0, 8).map((x, k) => `<div class="stl-tr ${x.t.user ? 'me' : ''}"><span>${k + 1}</span>${kitDot(x.t.colorId)}<span class="tn">${escapeHtml(x.t.name)}</span><b>${x.pts}점</b></div>`).join('') };
  if (rank === 1) playTrophyCeremony({ comp: lg.name, kind: 'league', lg, panel });
  else showSettle(panel);
}
function apcSettle() {
  const A = userSetup.apc;
  if (!A || A.settled) return;
  if (A.champ == null) apcFinishAll();
  const champ = A.teams[A.champ]?.user;
  const stage = champ ? 3 : (A.outRound ?? 0);
  const coins = APC_PRIZE[stage], items = APC_ITEMS[stage];
  const scoins = champ ? SCOIN_APC_WIN : 0; // S코인: 우승만
  userSetup.coins = (userSetup.coins || 0) + coins;
  userSetup.scoins = (userSetup.scoins || 0) + scoins;
  giveItems(items);
  A.settled = true; A.prize = { stage, coins, items, scoins };
  saveSetup();
  renderApc();
  const panel = { title: 'APC 에펙컵 결산', big: APC_STAGE[stage], sub: champ ? '🏆 APC 에펙컵 우승!' : `우승: ${A.teams[A.champ].name}`, coins, items, honor: [], table: '', scoins };
  if (champ) playTrophyCeremony({ comp: 'APEX PREMIER CUP', kind: 'cup', panel });
  else showSettle(panel);
}
function settleHtml(P) {
  return `<div class="stl-h">${escapeHtml(P.title)}</div><div class="stl-big">${escapeHtml(P.big)}</div><div class="stl-sub">${escapeHtml(P.sub)}</div>
    ${P.table ? `<div class="stl-table">${P.table}</div>` : ''}
    <div class="stl-rw"><div class="stl-total"><span class="coin">A</span> +${P.coins.toLocaleString()}</div><div class="stl-total s ${P.scoins ? '' : 'zero'}">${scoinIco()} +${(P.scoins || 0).toLocaleString()}${P.scoins ? '' : ' <small>우승하면 받아요</small>'}</div>${P.items ? `<div class="stl-it">🎁 ${itemsText(P.items)} <small>→ '아이템'</small></div>` : ''}</div>
    ${P.honor.length ? `<div class="stl-honor">${P.honor.map(h => `<span>${escapeHtml(h)}</span>`).join('')}</div>` : ''}`;
}
function showSettle(P) {
  const el = $('settle-pop');
  el.innerHTML = `<div class="stl-box">${settleHtml(P)}<button type="button" class="btn" id="stl-ok">확인</button></div>`;
  el.classList.add('show');
  $('stl-ok')?.addEventListener('click', () => el.classList.remove('show'));
}
function renderSeason() {
  const S = userSetup.season;
  const el = $('season-body');
  if (!el || !S) return;
  const tbl = seasonTable();
  const kit = id => `<i class="kit" style="background:${colorById(id).css}"></i>`;
  const rows = tbl.map((x, k) => `<tr class="${x.t.user ? 'me' : ''} ${k < 1 ? 'top' : ''}"><td>${k + 1}</td><td class="tn">${kit(x.t.colorId)}${escapeHtml(x.t.name)}<small>${x.t.base}</small></td><td>${x.p}</td><td>${x.w}</td><td>${x.d}</td><td>${x.l}</td><td>${x.gf}</td><td>${x.ga}</td><td>${x.gf - x.ga > 0 ? '+' : ''}${x.gf - x.ga}</td><td class="pts">${x.pts}</td></tr>`).join('');
  // 내 일정 14경기
  const me = S.teams.findIndex(t => t.user);
  const fx = S.sched.map((rd, r) => {
    const m = rd.findIndex(([h, a]) => h === me || a === me);
    const [h, a] = rd[m];
    const home = h === me, opp = S.teams[home ? a : h];
    const res = S.res[r]?.[m];
    let tag = '', sc = '';
    if (res) {
      const mg = home ? res.hg : res.ag, og = home ? res.ag : res.hg;
      tag = mg > og ? '<b class="w">승</b>' : mg < og ? '<b class="l">패</b>' : '<b class="d">무</b>';
      sc = `${mg} : ${og}`;
    }
    return `<div class="fx ${r === S.round && !S.done ? 'next' : ''} ${res ? 'done' : ''}"><span class="rd">R${r + 1}</span><span class="ha">${home ? '홈' : '원정'}</span>${kit(opp.colorId)}<span class="on">${escapeHtml(opp.name)}</span><span class="sc">${sc}</span>${tag}</div>`;
  }).join('');
  const um = !S.done ? seasonUserMatch() : null;
  const opp = um ? S.teams[um.opp] : null;
  const prizeList = SEASON_PRIZE.map((v, i) => `${i + 1}위 ${Math.round(v * leagueMult() / 10) * 10 >= 10000 ? (Math.round(v * leagueMult() / 100) / 10) + '만' : Math.round(v * leagueMult() / 10) * 10}`).join(' · ');
  const lgc = currentLeague();
  el.innerHTML = `
    <div class="lg-head lg-${lgc.tier}">${leagueEmblem(lgc)}<div><div class="lg-hn ${lgc.tier === 'apl' ? 'apl-name' : ''}">${escapeHtml(lgc.name)}</div><div class="lg-hs">상대 평균 OVR <b>${lgc.base}</b> · 내 팀 OVR <b>${teamOvr()}</b> · ${S.done ? '시즌 종료' : `${S.round}/14 라운드 진행`}</div></div></div>
    <div class="season">
      <div class="st-card">
        <div class="st-h">${escapeHtml(currentLeague().name)} 순위표 <small>${S.done ? '시즌 종료' : `${S.round}/14 경기`}</small></div>
        <table class="st"><thead><tr><th>#</th><th class="tn">팀</th><th>경기</th><th>승</th><th>무</th><th>패</th><th>득</th><th>실</th><th>득실</th><th>승점</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="st-prize">시즌 순위 보상 (A코인): ${prizeList}</div>
      </div>
      <div class="fx-card">
        <div class="st-h">${S.done ? (S.settled ? `🏁 결산 완료 — ${S.prize?.rank}위 · +${(S.prize?.coins || 0).toLocaleString()} A코인` : '🏁 시즌 종료 — 결산하기를 눌러 보상을 받으세요') : `다음 경기 · ${S.round + 1}라운드`}</div>
        ${opp ? `<div class="next-m">${kit(S.teams[me].colorId)}<b>${escapeHtml(S.teams[me].name)}</b><span>vs</span>${kit(opp.colorId)}<b>${escapeHtml(opp.name)}</b><small>${um.home ? '홈' : '원정'} · 상대 능력치 ${opp.base}</small></div>` : ''}
        <div class="fx-list">${fx}</div>
      </div>
    </div>
    ${seasonLeadersHtml(S)}`;
  const go = $('btn-play-match');
  if (S.done && S.prize && S.settled == null) S.settled = true; // 예전 시즌(자동 지급)은 결산 완료로
  if (go) { go.textContent = S.done ? (S.settled ? '새 시즌 시작' : '🏆 결산하기') : `${S.round + 1}라운드 진행`; go.classList.toggle('settle', !!(S.done && !S.settled)); }
}
function seasonLeadersHtml(S) {
  const pl = Object.values(S.pl || {});
  const nm = e => `<i class="kit" style="background:${colorById(S.teams[e.team].colorId).css}"></i><span class="ln">${escapeHtml(S.teams[e.team].name)} <b>${e.num}번</b> <small>${escapeHtml(e.label || '')}</small></span>`;
  const top = (key) => pl.filter(e => e[key] > 0).sort((a, b) => b[key] - a[key] || b[key === 'g' ? 'a' : 'g'] - a[key === 'g' ? 'a' : 'g']).slice(0, 5);
  const list = (arr, key, unit) => arr.length ? arr.map((e, i) => `<div class="ld ${S.teams[e.team].user ? 'me' : ''}"><span class="rk">${i + 1}</span>${nm(e)}<b class="v">${e[key]}${unit}</b></div>`).join('') : '<div class="ld empty">아직 기록이 없어요</div>';
  // 이번 달 MVP: 그 달 득점 3점 + 도움 2점
  const played = Math.max(0, S.round - 1);
  const mon = seasonMonth(played);
  const monRange = m => `${m * 4 + 1}~${Math.min(14, m * 4 + 4)}R`;
  const mvpOf = m => pl.map(e => ({ e, s: e.mg[m] * 3 + e.ma[m] * 2 })).filter(x => x.s > 0).sort((a, b) => b.s - a.s || b.e.mg[m] - a.e.mg[m])[0];
  const cur = S.round > 0 ? mvpOf(mon) : null;
  const past = [];
  for (let m = 0; m < mon; m++) { const x = mvpOf(m); if (x) past.push(`<div class="ld"><span class="rk">${m + 1}월</span>${nm(x.e)}<b class="v">${x.e.mg[m]}골 ${x.e.ma[m]}도움</b></div>`); }
  return `<div class="leaders">
    <div class="ld-card"><div class="st-h">⚽ 득점왕</div>${list(top('g'), 'g', '골')}</div>
    <div class="ld-card"><div class="st-h">🅰️ 도움왕</div>${list(top('a'), 'a', '도움')}</div>
    <div class="ld-card mvp"><div class="st-h">🏅 이번 달 리그 MVP <small>${S.round > 0 ? `${mon + 1}월 · ${monRange(mon)}` : ''}</small></div>
      ${cur ? `<div class="mvp-big">${nm(cur.e)}<b>${cur.e.mg[mon]}골 · ${cur.e.ma[mon]}도움</b></div>` : '<div class="ld empty">아직 기록이 없어요</div>'}
      ${past.length ? `<div class="mvp-past"><small>지난 달 MVP</small>${past.join('')}</div>` : ''}</div>
  </div>`;
}
function seasonGo() {
  const S = userSetup.season;
  if (!S) return;
  if (S.done) { if (!S.settled) seasonSettle(); else { userSetup.leaguePicked = false; newSeason(); lgView = 'pick'; renderLeagueChips(); renderSeason(); panelEnter($('menu-league')); } return; } // 결산 후 새 시즌 = 리그 다시 고르기
  seasonChooseMode();
}
function seasonPlay() {
  const S = userSetup.season;
  if (!S || S.done) return;
  const um = seasonUserMatch();
  if (!um) return;
  const o = S.teams[um.opp];
  const lg = currentLeague();
  apcOpp = { kind: 'league', name: o.name, colorId: o.colorId, base: o.base, iq: clamp(lg.iq + (o.base - lg.base) * 0.03, 0.1, 1), away: !um.home }; // away: 원정 = 상대 홈구장
  userSetup.oppColorId = o.colorId;
  const forms = Object.keys(FORMATIONS);
  userSetup.cpuFormation = forms[Math.floor(Math.random() * forms.length)];
  if (menuRoot) menuRoot.classList.remove('show');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  resetMatch();
  startPreMatch();
}

// ===================== 우승 세리머니 =====================
// 선수들이 한 명씩 걸어 들어와 두 줄로 서고 → 마지막으로 주장이 트로피를 들고 입장 → 다 같이 번쩍 들어 올리며 환호 · 뒤에서 불꽃 · 꽃가루
const CER_T = { first: 900, gap: 360, walk: 1500, captainWalk: 1900, crouch: 650, panel: 2600 }; // 연출 시간(ms)
let cer = null;
const CER_SKIN = ['#f1c9a5', '#e0ac85', '#c68b62', '#a26a43', '#7a4b2c', '#f5d6bd'];
const CER_HAIR = ['#1f1308', '#3b2412', '#6b4423', '#0b0b0b', '#c2a25a', '#2a1a0e'];
function cerPlayerSvg(o) {
  const sk = o.skin, sh = o.shirt, so = o.shorts, hd = o.hair;
  const arm = (x1, y1, x2, y2, x3, y3) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${sh}" stroke-width="8" stroke-linecap="round"/><path d="M${x2} ${y2} L${x3} ${y3}" stroke="${sk}" stroke-width="6.5" stroke-linecap="round"/><circle cx="${x3}" cy="${y3}" r="4" fill="${sk}"/>`;
  return `<svg viewBox="0 0 60 150" class="cp-svg">
    <ellipse cx="30" cy="147" rx="17" ry="3.5" fill="rgba(0,0,0,0.35)"/>
    <g class="leg l"><rect x="20" y="96" width="9" height="20" rx="3" fill="${sk}"/><rect x="20" y="113" width="9" height="24" rx="2" fill="${o.sock}"/><rect x="18.5" y="136" width="11.5" height="7" rx="3" fill="#111"/></g>
    <g class="leg r"><rect x="31" y="96" width="9" height="20" rx="3" fill="${sk}"/><rect x="31" y="113" width="9" height="24" rx="2" fill="${o.sock}"/><rect x="30" y="136" width="11.5" height="7" rx="3" fill="#111"/></g>
    <path d="M17 84h26l2.5 18H32l-2-5-2 5H14.5z" fill="${so}"/>
    <path d="M17 45 Q30 39 43 45 L45.5 87 H14.5 Z" fill="${sh}"/><path d="M24 41 L30 48 L36 41" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="2"/>
    <text x="30" y="72" text-anchor="middle" font-size="13" font-weight="900" fill="rgba(255,255,255,0.85)" font-family="sans-serif">${o.num}</text>
    <g class="medal"><path d="M26 42 L30 56 L34 42" fill="none" stroke="#2563eb" stroke-width="2.4"/><circle cx="30" cy="58" r="4.2" fill="#facc15" stroke="#a16207" stroke-width="1"/></g>
    <rect x="26.5" y="33" width="7" height="9" fill="${sk}"/>
    <circle cx="30" cy="27" r="10.5" fill="${sk}"/><path d="M19.5 26 Q20 14 30 14.5 Q40 14 40.5 26 Q37 19 30 19.5 Q23 19 19.5 26z" fill="${hd}"/>
    <g class="arms-dn">${arm(17, 48, 13, 66, 14, 82)}${arm(43, 48, 47, 66, 46, 82)}</g>
    <g class="arms-hold">${arm(17, 48, 16, 64, 27, 62)}${arm(43, 48, 44, 64, 33, 62)}</g>
    <g class="arms-up">${arm(17, 47, 9, 30, 6, 10)}${arm(43, 47, 51, 30, 54, 10)}</g>
  </svg>`;
}
const CUP_SVG = `<svg viewBox="0 0 80 110" class="cer-cup"><defs><linearGradient id="cupg" x1="0" x2="1"><stop offset="0" stop-color="#9ca3af"/><stop offset="0.35" stop-color="#ffffff"/><stop offset="0.6" stop-color="#d1d5db"/><stop offset="1" stop-color="#6b7280"/></linearGradient></defs>
  <path d="M22 10 Q6 12 6 34 Q6 52 26 54" fill="none" stroke="url(#cupg)" stroke-width="5"/><path d="M58 10 Q74 12 74 34 Q74 52 54 54" fill="none" stroke="url(#cupg)" stroke-width="5"/>
  <path d="M18 6 H62 Q62 52 44 64 V80 H36 V64 Q18 52 18 6z" fill="url(#cupg)"/><ellipse cx="40" cy="6" rx="22" ry="4" fill="#e5e7eb" stroke="#9ca3af"/>
  <path d="M28 80 H52 L56 92 H24z" fill="url(#cupg)"/><rect x="20" y="92" width="40" height="14" rx="2" fill="#374151"/><rect x="24" y="96" width="32" height="5" rx="1" fill="#facc15" opacity="0.8"/></svg>`;
function sndFirework(t = 0) {
  if (!sfxOk()) return;
  noiseHit(AU.sfx, { t, dur: 0.18, freq: 900, q: 0.6, gain: 0.25 });
  noiseHit(AU.sfx, { t: t + 0.08, dur: 0.9, type: 'highpass', freq: 4000, q: 0.3, gain: 0.06 });
}
function playTrophyCeremony({ comp, kind, lg, panel }) {
  const el = $('trophy-cer');
  if (!el) { showSettle(panel); return; }
  const c = colorById(userSetup.colorId || 'blue');
  const L = ensureRoster() && userSetup.lineup;
  const ids = [...L.xi, ...L.subs.slice(0, 3)];
  const cap = captainR(); // 주장 (전술 「전담 역할」 · 지정 안 하면 오버롤 최고)
  const others = ids.filter(r => r !== cap);
  const gkC = c.id === 'orange' ? '#22c55e' : '#f97316';
  const dark = `color-mix(in srgb, ${c.css} 55%, #000)`;
  const mk = (r, k) => ({ r, num: slotNum(r, k), skin: CER_SKIN[(r * 7 + 3) % CER_SKIN.length], hair: CER_HAIR[(r * 5 + 1) % CER_HAIR.length], shirt: posOf(r) === 'GK' ? gkC : c.css, shorts: posOf(r) === 'GK' ? '#111827' : '#f8fafc', sock: posOf(r) === 'GK' ? gkC : c.css });
  // 자리: 뒷줄 7명 · 앞줄 6명(가운데는 주장 자리 비움)
  const back = [14, 26, 38, 50, 62, 74, 86], front = [10, 22, 34, 66, 78, 90];
  const spots = others.map((r, k) => k < back.length ? { x: back[k], row: 'b' } : { x: front[k - back.length] ?? (8 + (k % 6) * 16), row: 'f' });
  const crest = `<svg viewBox="0 0 64 72">${crestSvg(c.css, escapeHtml(teamName(true).slice(0, 1)))}</svg>`;
  const fw = Array.from({ length: 12 }, (_, k) => `<div class="fw" style="left:${6 + (k * 41) % 88}%;top:${6 + (k * 23) % 40}%;--d:${(k * 0.37) % 2.4}s;--c:${['#fde047', '#f472b6', '#60a5fa', '#fff', '#34d399', '#fb923c'][k % 6]}">${Array.from({ length: 16 }, (_, j) => `<i style="--a:${j * 22.5}deg"></i>`).join('')}</div>`).join('');
  const conf = Array.from({ length: 80 }, (_, k) => `<i style="left:${(k * 37) % 100}%;--d:${((k * 0.173) % 3).toFixed(2)}s;--t:${(2.6 + (k % 7) * 0.35).toFixed(2)}s;--r:${(k * 47) % 360}deg;background:${['#fde047', '#e5e7eb', c.css, '#fff', '#facc15'][k % 5]}"></i>`).join('');
  el.innerHTML = `<div class="cer-bg"></div><div class="cer-glitter"></div><div class="cer-fw">${fw}</div>
    <div class="cer-arch" style="--ac:${dark}"><svg viewBox="0 0 1000 360" preserveAspectRatio="none" class="arch-svg"><path d="M40 360 V200 Q500 -60 960 200 V360 H880 V215 Q500 20 120 215 V360 Z" fill="var(--ac)" stroke="rgba(255,255,255,0.35)" stroke-width="3"/></svg>
      <div class="arch-t"><b>WINNERS</b><small>${escapeHtml(comp)} ${new Date().getFullYear()}</small></div>
      <div class="arch-crest l">${crest}</div><div class="arch-crest r">${crest}</div></div>
    <div class="cer-stage"><div class="cer-podium"></div><div class="cer-pl" id="cer-pl"></div></div>
    <div class="cer-conf">${conf}</div><div class="cer-flash"></div>
    <div class="cer-team"><b>${escapeHtml(teamName(true))}</b><small>${escapeHtml(panel.sub)}</small></div>
    <div class="cer-panel"><div class="stl-box">${settleHtml(panel)}<button type="button" class="btn" id="cer-ok">확인</button></div></div>
    <div class="cer-skip">클릭하면 건너뛰기</div>`;
  const box = $('cer-pl');
  const add = (o, spot, isCap) => {
    const d = document.createElement('div');
    d.className = `cp ${spot.row} walk${isCap ? ' cap' : ''}`;
    d.style.left = '112%';
    d.style.setProperty('--x', spot.x + '%');
    d.innerHTML = cerPlayerSvg(o) + (isCap ? CUP_SVG : '') + `<span class="cp-nm">${escapeHtml(pname(o.r))}</span>`;
    box.appendChild(d);
    return d;
  };
  el.className = 'show';
  cer = { t: [], kind };
  const at = (ms, f) => cer.t.push(setTimeout(f, ms));
  const arrive = (d, dur) => { requestAnimationFrame(() => { d.style.transition = `left ${dur}ms linear`; d.style.left = d.style.getPropertyValue('--x'); }); at(dur, () => d.classList.remove('walk')); };
  others.forEach((r, k) => at(CER_T.first + k * CER_T.gap, () => arrive(add(mk(r, k), spots[k], false), CER_T.walk)));
  const capAt = CER_T.first + others.length * CER_T.gap + 500;
  at(capAt, () => { const d = add(mk(cap, 0), { x: 50, row: 'f' }, true); d.classList.add('hold'); arrive(d, CER_T.captainWalk); sndCheer(0.6); });
  const liftAt = capAt + CER_T.captainWalk + CER_T.crouch;
  at(liftAt - CER_T.crouch, () => el.classList.add('crouch'));
  const lift = () => {
    el.classList.remove('crouch'); el.classList.add('lift');
    sndCheer(1.3); for (let k = 0; k < 6; k++) sndFirework(k * 0.42);
  };
  at(liftAt, lift);
  at(liftAt + CER_T.panel, () => el.classList.add('done'));
  el.onclick = e => {
    if (e.target.closest('#cer-ok')) { cer?.t.forEach(clearTimeout); cer = null; el.className = ''; el.innerHTML = ''; return; }
    if (!el.classList.contains('lift') && cer) {
      // 건너뛰기: 모두 제자리 → 바로 들어 올리기
      cer.t.forEach(clearTimeout); cer.t = [];
      box.innerHTML = '';
      others.forEach((r, k) => { const d = add(mk(r, k), spots[k], false); d.classList.remove('walk'); d.style.left = spots[k].x + '%'; });
      const d = add(mk(cap, 0), { x: 50, row: 'f' }, true); d.classList.remove('walk'); d.style.left = '50%';
      lift();
      cer.t.push(setTimeout(() => el.classList.add('done'), 1200));
    }
  };
}
function slotNum(r, k) { return cardTpl(r)?.num ?? k + 1; }

// ===================== 컵대회 오프닝 (리그와 다른 분위기) =====================
function sndAnthem() {
  if (!sfxOk()) return;
  // 장엄한 화음 진행 (D - G - A - D)
  const ch = [[146.8, 220, 293.7, 370], [196, 246.9, 293.7, 392], [220, 277.2, 329.6, 440], [146.8, 220, 293.7, 370, 587.3]];
  ch.forEach((notes, i) => notes.forEach(f => {
    tone(AU.sfx, { t: i * 1.05, f, dur: 1.5, type: 'triangle', gain: 0.045, attack: 0.25 });
    tone(AU.sfx, { t: i * 1.05, f: f * 2, dur: 1.3, type: 'sine', gain: 0.018, attack: 0.3 });
  }));
}
const APC_ROUND_EN = ['QUARTER-FINAL', 'SEMI-FINAL', 'FINAL'];
function renderCupIntro() {
  const el = $('cup-intro');
  if (!el) return;
  const A = userSetup.apc, rd = A?.round ?? 0;
  const me = colorById(userSetup.colorId || 'blue'), op = colorById(userSetup.oppColorId || 'red');
  const cr = (c, nm) => `<svg viewBox="0 0 64 72">${crestSvg(c.css, escapeHtml(nm.slice(0, 1)))}</svg>`;
  const stars = Array.from({ length: 8 }, (_, k) => { const a = k / 8 * Math.PI * 2 - Math.PI / 2; return `<path transform="translate(${50 + Math.cos(a) * 33} ${50 + Math.sin(a) * 33}) scale(0.9)" d="M0 -9 L2.6 -2.8 L9 -2.8 L3.8 1.2 L5.6 7.6 L0 3.8 L-5.6 7.6 L-3.8 1.2 L-9 -2.8 L-2.6 -2.8z" fill="#f8fafc"/>`; }).join('');
  const sky = Array.from({ length: 60 }, (_, k) => `<i style="left:${(k * 53) % 100}%;top:${(k * 29) % 100}%;--d:${(k * 0.21) % 3}s;--s:${1 + (k % 3)}px"></i>`).join('');
  el.innerHTML = `<div class="ci-sky">${sky}</div><div class="ci-ring"></div>
    <div class="ci-logo"><svg viewBox="0 0 100 100"><defs><radialGradient id="cib" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#1e3a8a"/><stop offset="1" stop-color="#020617"/></radialGradient></defs><circle cx="50" cy="50" r="46" fill="url(#cib)" stroke="#cbd5e1" stroke-width="2.5"/>${stars}<text x="50" y="57" text-anchor="middle" font-size="19" font-weight="900" fill="#e2e8f0" font-family="Pretendard, sans-serif" letter-spacing="1">APC</text></svg></div>
    <div class="ci-title">APEX PREMIER CUP</div><div class="ci-round">${APC_ROUND_EN[rd]} · ${['8강', '4강', '결승'][rd]}</div>
    <div class="ci-vs"><div class="ci-t l">${cr(me, teamName(true))}<b>${escapeHtml(teamName(true))}</b></div><span>VS</span><div class="ci-t r">${cr(op, teamName(false))}<b>${escapeHtml(teamName(false))}</b></div></div>`;
}
