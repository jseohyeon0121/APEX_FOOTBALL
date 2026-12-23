// APEX FOOTBALL — 19_prematch_guide.js
// 경기 전 행사 · 메뉴 안내(튜토리얼)
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 경기 전 행사: 라운업 소개 → 선수 입장(1열) · 악수 → 각자 위치로 =====
let pre = null;
const LINE_Z = -13;
function startPreMatch() {
  if (globalThis.__skipPreMatch) return; // (자동 테스트)
  for (const p of allPlayers()) { p.koX = p.x; p.koZ = p.z; p.koFX = p.faceX; p.koFZ = p.faceZ; }
  const cup = apcOpp?.kind === 'apc';
  pre = { stage: cup ? 'cupintro' : 'lineup', t: 0 };
  phase = 'prematch';
  clockPaused = true;
  setMatchHudVisible(false);
  setpieceHint.style.display = 'none';
  renderLineup();
  if (cup) { renderCupIntro(); $('cup-intro')?.classList.add('show'); sndAnthem(); }
  else $('lineup')?.classList.add('show');
  preHint();
  // 선수들은 터널 안에서 대기
  const order = t => [t.find(p => p.role === 'GK'), ...t.filter(p => p.role !== 'GK')];
  [order(teamA), order(teamB)].forEach((list, side) => {
    list.forEach((p, i) => {
      p.x = (side ? 1 : -1) * 0.9; p.z = -FIELD_H / 2 - 2 - i * 1.4;
      p.vx = p.vz = 0; p.faceX = 0; p.faceZ = 1;
      p.preIdx = i; p.preSide = side;
      p.slotX = (side ? 1 : -1) * (2.4 + i * 1.25);
      p.preStage = 0; p.shake = 0;
    });
  });
  referee.x = 0; referee.z = -FIELD_H / 2 - 0.5; referee.vx = referee.vz = 0;
  ball.owner = null; ball.x = 0; ball.z = 0; ball.y = BALL_R; ball.vx = ball.vz = ball.vy = 0;
}
const PRE_LABEL = { cupintro: '대회 오프닝', lineup: '라인업 소개', walk: '선수 입장', shake: '악수', move: '위치로 이동' };
function preHint() {
  const el = $('prematch-hint');
  if (!el || !pre) return;
  el.innerHTML = `<b>${PRE_LABEL[pre.stage]}</b> · <kbd>SPACE</kbd> ${PRE_LABEL[pre.stage]} 건너뛰기 · <kbd>ENTER</kbd> 전체 건너뛰기`;
  el.classList.add('show');
}
function preNext() {
  if (!pre) return;
  const order = ['cupintro', 'lineup', 'walk', 'shake', 'move'];
  const i = order.indexOf(pre.stage);
  if (pre.stage === 'cupintro') { $('cup-intro')?.classList.remove('show'); $('lineup')?.classList.add('show'); pre.stage = 'lineup'; pre.t = 0; preHint(); return; }
  if (pre.stage === 'lineup') $('lineup')?.classList.remove('show');
  if (pre.stage === 'walk' || pre.stage === 'lineup') { // 입장을 건너뛰면 바로 줄을 선 상태로
    for (const p of allPlayers()) { p.x = p.slotX; p.z = LINE_Z; p.faceX = 0; p.faceZ = 1; p.vx = p.vz = 0; }
    referee.x = 0; referee.z = LINE_Z; referee.vx = referee.vz = 0;
  }
  if (pre.stage === 'lineup') { // 입장 장면은 터널부터
    allPlayers().forEach(p => { p.x = (p.preSide ? 1 : -1) * 0.9; p.z = -FIELD_H / 2 - 2 - p.preIdx * 1.4; p.preStage = 0; });
    referee.x = 0; referee.z = -FIELD_H / 2 - 0.5;
  }
  if (pre.stage === 'shake') {
    for (const p of teamB) { p.x = p.slotX; p.z = LINE_Z; p.shake = 0; }
  }
  if (i >= order.length - 1) { endPreMatch(); return; }
  pre.stage = order[i + 1];
  pre.t = 0;
  for (const p of allPlayers()) p.preStage = 0;
  preHint();
}
function endPreMatch() {
  pre = null;
  sndWhistle('long'); sndCheer(0.8);
  setTimeout(() => comm.kickoff(), 700);
  $('lineup')?.classList.remove('show');
  $('cup-intro')?.classList.remove('show');
  $('prematch-hint')?.classList.remove('show');
  for (const p of allPlayers()) { p.shake = 0; p.vx = p.vz = 0; }
  setMatchHudVisible(true);
  coinToss('kickoff', blue => { firstKickBlue = blue; beginKickoff(blue); }, placeForKickoff); // 동전 던지기로 킥오프 팀 (전반)
  updateHud();
}
function preMoveTo(p, tx, tz, spd) {
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d < 0.05) { p.vx = p.vz = 0; return true; }
  const st = Math.min(d, spd);
  p.vx = dx / d * st; p.vz = dz / d * st;
  p.x += p.vx; p.z += p.vz;
  [p.faceX, p.faceZ] = turnToward(p.faceX || 0, p.faceZ || 1, dx / d, dz / d, 0.25);
  return d - st < 0.05;
}
function updatePreMatch() {
  if (!pre) return;
  pre.t++;
  const all = allPlayers();
  if (pre.stage === 'cupintro') {
    if (pre.t > 290) preNext();
  } else if (pre.stage === 'lineup') {
    if (pre.t > 380) preNext();
  } else if (pre.stage === 'walk') {
    let done = true;
    for (const p of all) {
      if (pre.t < p.preIdx * 6) { done = false; continue; }
      const colX = (p.preSide ? 1 : -1) * 0.9;
      if (p.preStage === 0) { if (preMoveTo(p, colX, LINE_Z - 1.2, WALK0 * 1.25)) p.preStage = 1; done = false; }
      else if (p.preStage === 1) { if (preMoveTo(p, p.slotX, LINE_Z, WALK0 * 1.25)) p.preStage = 2; done = false; }
      else { p.vx = p.vz = 0; [p.faceX, p.faceZ] = turnToward(p.faceX, p.faceZ, 0, 1, 0.15); }
    }
    if (referee.z < LINE_Z - 0.05) { referee.vz = Math.min(WALK0 * 1.25, LINE_Z - referee.z); referee.z += referee.vz; } else referee.vz = 0;
    if (done) { pre.hold = (pre.hold || 0) + 1; if (pre.hold > 50) { pre.hold = 0; preNext(); } }
  } else if (pre.stage === 'shake') {
    // 원정팀이 홈팀 줄 앞을 지나가며 한 명씩 악수
    let done = true;
    const endX = -2.4 - 10 * 1.25 - 1.6;
    for (const p of teamB) {
      if (pre.t < p.preIdx * 7) { done = false; continue; }
      if (p.preStage === 0) { if (preMoveTo(p, p.x, LINE_Z + 0.95, WALK0 * 1.0)) p.preStage = 1; done = false; }
      else if (p.preStage === 1) { if (preMoveTo(p, endX, LINE_Z + 0.95, WALK0 * 1.15)) p.preStage = 2; done = false; }
      else { p.vx = p.vz = 0; }
      for (const h of teamA) if (Math.abs(h.x - p.x) < 0.7 && p.preStage === 1) { h.shake = 8; p.shake = 8; [h.faceX, h.faceZ] = turnToward(h.faceX, h.faceZ, 0.6, 0.8, 0.3); }
    }
    for (const h of teamA) { if (h.shake > 0) h.shake--; else [h.faceX, h.faceZ] = turnToward(h.faceX, h.faceZ, 0, 1, 0.1); h.vx = h.vz = 0; }
    for (const p of teamB) if (p.shake > 0) p.shake--;
    if (done) { pre.hold = (pre.hold || 0) + 1; if (pre.hold > 40) { pre.hold = 0; preNext(); } }
  } else if (pre.stage === 'move') {
    let done = true;
    for (const p of all) if (!preMoveTo(p, p.koX, p.koZ, WALK0 * 2)) done = false;
    if (Math.hypot(referee.x, referee.z - 6) > 0.1) { const d = Math.hypot(referee.x, referee.z - 6); referee.vx = -referee.x / d * Math.min(d, WALK0 * 1.4); referee.vz = (6 - referee.z) / d * Math.min(d, WALK0 * 1.4); referee.x += referee.vx; referee.z += referee.vz; done = false; }
    if (done || pre.t > 900) endPreMatch();
  }
}
function renderLineup() {
  const el = $('lineup');
  if (!el) return;
  const side = (team, blue) => {
    const c = colorById(blue ? userSetup.colorId || 'blue' : userSetup.oppColorId || 'red');
    const ovr = p => Math.round(STAT_DEFS.filter(d => d.roles === 'all' || d.roles === (p.role === 'GK' ? 'gk' : 'outfield')).reduce((a, d) => a + (p.customStats?.[d.key] ?? 0), 0) / STAT_DEFS.filter(d => d.roles === 'all' || d.roles === (p.role === 'GK' ? 'gk' : 'outfield')).length);
    const order = [...team].sort((a, b) => (a.role === 'GK' ? -1 : 0) - (b.role === 'GK' ? -1 : 0));
    return `<div class="lu-team" style="--tc:${c.css}">
      <div class="lu-h"><svg viewBox="0 0 64 72">${crestSvg(c.css, escapeHtml(teamName(blue).slice(0, 1)))}</svg><div><b>${escapeHtml(teamName(blue))}</b><small>${escapeHtml(blue ? activeFormation : userSetup.cpuFormation || activeFormation)} · 능력치 ${blue ? teamOvr() : oppBase()}</small></div></div>
      ${order.map((p, i) => `<div class="lu-row" style="animation-delay:${0.15 + i * 0.09}s">${faceImg('sm', p.tpl)}<span class="no">${p.num}</span><span class="po">${escapeHtml(p.label)}</span><span class="nm">${p.num}번 ${p.role === 'GK' ? '골키퍼' : escapeHtml(p.label)}</span><span class="ov">${ovr(p)}</span></div>`).join('')}
    </div>`;
  };
  const cupL = apcOpp?.kind === 'apc', lgL = apcOpp?.kind === 'league' ? currentLeague() : null;
  el.classList.toggle('cup', cupL);
  el.innerHTML = `<div class="lu-title">${lgL ? `<span class="lu-emb">${leagueEmblem(lgL)}</span>` : ''}${cupL ? '<span class="lu-star">★ ★ ★</span>' : ''}STARTING LINE-UP<small>${escapeHtml(compName())}${cupL ? ` · ${APC_ROUND_EN[userSetup.apc?.round ?? 0]}` : ''}</small></div><div class="lu-wrap">${side(teamA, true)}<div class="lu-vs">VS</div>${side(teamB, false)}</div>`;
}

let apcDraw = null; // 추첨 연출 진행
function openApc(fresh = false) {
  if (!userSetup.colorId) { openClubSetup(true); return; }
  apcOpp = null;
  fkMode = false; inPens = false;
  phase = 'apc';
  clockPaused = true;
  overlay.classList.remove('show');
  showMenuPanel('apc');
  if (fresh || !userSetup.apc) newApc();
  const A = userSetup.apc;
  A.teams.find(t => t.user).name = teamName(true);
  if (!A.drawn) startApcDraw();
  else renderApc();
}
function startApcDraw() {
  apcDraw = { n: 0 };
  renderApc();
  const tick = () => {
    if (!apcDraw || phase !== 'apc') return;
    apcDraw.n++;
    renderApc();
    if (apcDraw.n >= 8) {
      setTimeout(() => {
        if (!userSetup.apc) return;
        userSetup.apc.drawn = true; apcDraw = null; saveSetup(); renderApc();
      }, 700);
      return;
    }
    apcDraw.t = setTimeout(tick, 650);
  };
  apcDraw.t = setTimeout(tick, 900);
}
function skipApcDraw() {
  if (!apcDraw) return;
  clearTimeout(apcDraw.t);
  apcDraw = null;
  userSetup.apc.drawn = true;
  saveSetup();
  renderApc();
}
function renderApc() {
  const el = $('apc-body');
  const A = userSetup.apc;
  if (!el || !A) return;
  const shown = apcDraw ? apcDraw.n : 8;
  const team = (idx, slotOrder, res, side) => {
    if (idx == null || (slotOrder != null && slotOrder >= shown)) return `<div class="apc-team empty">${apcDraw && slotOrder === shown ? '<span class="drawing">추첨 중…</span>' : '?'}</div>`;
    const t = A.teams[idx], c = colorById(t.colorId);
    const lost = res && res.w !== idx;
    const g = res ? (side === 'a' ? res.ga : res.gb) : '';
    const pk = res?.pk ? `<small>(${side === 'a' ? res.pk[0] : res.pk[1]})</small>` : '';
    const justDrawn = apcDraw && slotOrder === shown - 1;
    return `<div class="apc-team ${t.user ? 'me' : ''} ${lost ? 'lost' : ''} ${res && !lost ? 'won' : ''} ${justDrawn ? 'pop' : ''}">
      <i class="kit" style="background:${c.css}"></i><span class="nm">${escapeHtml(t.name)}</span><span class="ov">${t.base}${t.enh ? `<small class="apc-enh">${t.enh}강</small>` : ""}</span><b class="sc">${g}${pk}</b></div>`;
  };
  const col = (r, title) => {
    const ent = r === 0 ? A.slots : (A.res[r - 1] || []).map(m => m?.w);
    const n = [4, 2, 1][r];
    let h = `<div class="apc-col r${r}"><div class="apc-rt">${title}</div>`;
    for (let m = 0; m < n; m++) {
      const res = A.res[r]?.[m];
      h += `<div class="apc-match">${team(ent[m * 2], r === 0 ? m * 2 : null, res, 'a')}${team(ent[m * 2 + 1], r === 0 ? m * 2 + 1 : null, res, 'b')}</div>`;
    }
    return h + '</div>';
  };
  const champ = A.champ != null ? A.teams[A.champ] : null;
  const champHtml = `<div class="apc-col champ"><div class="apc-rt">우승</div><div class="apc-cup ${champ ? 'has' : ''}">🏆${champ ? `<b style="color:${colorById(champ.colorId).css}">${escapeHtml(champ.name)}</b>` : '<span>?</span>'}</div></div>`;
  el.innerHTML = `<div class="apc-bracket">${col(0, '8강')}${col(1, '4강')}${col(2, '결승')}${champHtml}</div>`;
  // 안내 · 버튼
  const msg = $('apc-msg'), go = $('btn-apc-go');
  const um = A.champ == null && !A.out ? apcUserMatch(A.round) : null;
  const rn = ['8강', '4강', '결승'][A.round];
  if (apcDraw) { msg.textContent = `대진 추첨 중… ${Math.min(8, apcDraw.n)}/8`; go.textContent = '추첨 건너뛰기'; go.dataset.act = 'skip'; }
  else if ((A.champ != null || A.out) && !A.settled && !(A.prize && A.settled == null)) {
    const st = A.champ != null && champ.user ? 3 : (A.outRound ?? 0);
    msg.innerHTML = A.champ != null && champ.user ? '🏆 <b>APC 에펙컵 우승!</b> 결산하기를 눌러 우승 세리머니와 보상을 받으세요' : `<b>${APC_STAGE[st]}</b> — 결산하기를 누르면 남은 경기를 마치고 보상을 받아요`;
    go.textContent = '🏆 결산하기'; go.dataset.act = 'settle';
  } else if (A.champ != null) {
    msg.innerHTML = `${A.prize ? `결산 완료 · <b>${APC_STAGE[A.prize.stage]}</b> +${A.prize.coins.toLocaleString()} A코인 · ` : ''}우승: <b>${escapeHtml(champ.name)}</b>`;
    go.textContent = '새 대회 시작'; go.dataset.act = 'new';
  } else if (A.out) { msg.innerHTML = '<b>탈락</b>'; go.textContent = '새 대회 시작'; go.dataset.act = 'new'; }
  else if (um) {
    const o = A.teams[um.opp];
    msg.innerHTML = `${rn} 상대: <b style="color:${colorById(o.colorId).css}">${escapeHtml(o.name)}</b> · 능력치 ${o.base}`;
    go.textContent = `${rn} 진행`; go.dataset.act = 'play';
  }
  const coin = $('apc-coin');
  if (coin) coin.textContent = (userSetup.coins || 0).toLocaleString();
}
function apcGo() {
  const act = $('btn-apc-go')?.dataset.act;
  if (act === 'skip') skipApcDraw();
  else if (act === 'new') openApc(true);
  else if (act === 'rest') apcFinishAll();
  else if (act === 'settle') apcSettle();
  else if (act === 'play') startApcMatch();
}
function startApcMatch() {
  const A = userSetup.apc;
  const um = apcUserMatch(A.round);
  if (!um) return;
  const o = A.teams[um.opp];
  apcOpp = { kind: 'apc', name: o.name, colorId: o.colorId, base: o.base, iq: apcIQ(o.base), enh: o.enh, tr: o.tr };
  userSetup.oppColorId = o.colorId;
  const forms = Object.keys(FORMATIONS);
  userSetup.cpuFormation = forms[Math.floor(Math.random() * forms.length)];
  if (menuRoot) menuRoot.classList.remove('show');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  resetMatch();
  startPreMatch();
}
$('btn-apc-go')?.addEventListener('click', apcGo);
$('btn-apc-back')?.addEventListener('click', () => { skipApcDraw(); showTitleMenu(); });
function pkMode() {
  startMatchFromMenu();
  pkOnly = true;
  startPenaltyShootout();
}

/** 메뉴 화면 전환 (각 화면은 하나씩만) */
function showMenuPanel(which) {
  // 안전장치: 확인 창을 거치지 않고 라인업 화면을 떠나면 저장 안 한 변경은 되돌림
  if (which !== 'squad' && squadEdit) { if (squadDirty()) squadRevert(); squadEdit = null; }
  const panels = { intro: $('menu-intro'), login: $('menu-login'), team: menuTeam, title: menuTitle, league: $('menu-league'), squad: menuSquad, apc: $('menu-apc'), train: $('menu-train'), shop: $('menu-shop'), items: $('menu-items'), pm: $('menu-pm'), club: $('menu-club'), market: $('menu-market'), store: $('menu-store'), tactics: $('menu-tactics') };
  for (const [k, el] of Object.entries(panels)) if (el) el.style.display = k === which ? '' : 'none';
  panelEnter(panels[which]);
  if (menuRoot) {
    menuRoot.classList.add('show');
    menuRoot.classList.toggle('dim', which === 'team' || which === 'league' || which === 'squad' || which === 'apc' || which === 'train' || which === 'shop' || which === 'items' || which === 'pm' || which === 'club' || which === 'market' || which === 'store' || which === 'tactics');
    const tab = { title: 'title', pm: 'pm', train: 'pm', squad: 'squad', shop: 'shop', items: 'items', store: 'store', team: 'team', club: 'team', market: 'market', tactics: 'tactics' }[which];
    menuRoot.classList.toggle('tabs', !!tab && !(which === 'team' && clubFirst));
    document.querySelectorAll('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  }
  setMatchHudVisible(false);
  setpieceHint.style.display = 'none';
  if (setpieceUi) setpieceUi.classList.remove('show');
  overlay.classList.remove('show');
  document.querySelectorAll('.navbar button').forEach(b => b.classList.toggle('on', b.dataset.go === 'title'));
  tutQueue(which);
}

// ===================== 메뉴 안내(튜토리얼) =====================
// 새 계정(구단 창단)만 켜짐 · 각 화면을 처음 열 때 한 번씩 · 계정별 저장(userSetup.tut = { on, seen{} }) · 경기 중엔 절대 안 나옴
// 가이드의 「메뉴 안내 다시 보기」로 전부 다시 볼 수 있음
const TUT = { dim: 0.6, bubbleW: 360, delay: 350, pad: 6, gap: 12, retry: 20 }; // 어둡기 · 말풍선 폭(px) · 화면이 뜬 뒤 기다림(ms) · 강조 여백 · 말풍선 간격 · 다른 창에 가려졌을 때 다시 시도 횟수(0.5초마다)
const gkCardEl = () => [...document.querySelectorAll('#player-list .sq-card')].find(e => e.querySelector('.fc-pos')?.textContent.trim() === 'GK');
const TUT_STEPS = {
  title: [
    { sel: '#tabbar', h: '메뉴', t: '아래 메뉴로 <b>선수 관리 · 라인업 · 보관함 · 전술 · 아이템 · 상점 · 이적시장 · 구단 관리</b>에 갈 수 있어요. 가운데 <b>홈</b>을 누르면 언제든 이 화면으로 돌아와요.' },
    { sel: ['#btn-game-start', '#btn-pk'], h: '게임 모드', t: '<b>리그 경기 · APC 에펙컵 · 프리킥 연습 · 승부차기</b>를 할 수 있어요. 처음엔 리그 경기부터 시작해 보세요.' },
    { sel: '.top-icons [data-go="guide"]', h: '가이드', t: '조작법과 육성 방법은 <b>가이드</b>에서 언제든 볼 수 있어요. 이 메뉴 안내도 가이드에서 다시 볼 수 있어요.' },
  ],
  squad: [
    { sel: '#formation-chips', h: '포메이션', t: '위 버튼으로 <b>포메이션</b>을 바꿀 수 있어요. 자세한 팀 운영(스타일 · 역할)은 <b>전술</b>에서 정해요.' },
    { sel: '#player-list .sq-pitch', h: '자리 바꾸기', t: '카드를 <b>끌어서</b> 다른 자리에 놓거나, 카드를 누르고 <b>교체</b> → 바꿀 선수를 누르면 자리가 바뀌어요.' },
    { sel: gkCardEl, h: '골키퍼', t: '골키퍼 자리는 <b>골키퍼끼리만</b> 바꿀 수 있어요.' },
    { sel: '.sq-rows', h: '선발 · 교체 · 후보', t: '선발 <b>11명</b> · 교체 <b>7명</b> · 후보는 최대 <b>20명</b>까지 둘 수 있어요.' },
    { sel: '#btn-squad-save', h: '라인업 저장', t: '바꾼 뒤엔 꼭 <b>라인업 저장</b>을 눌러 주세요. 저장하지 않고 나가면 저장할지 물어봐요.' },
  ],
  pm: [
    { sel: '#pm-body', h: '선수 관리', t: '추천 순서: <b>훈련 → 훈련 돌파 → 특훈 → 강화 → 한계 돌파</b>. 각 메뉴의 <b>가능 N명</b>은 지금 그 기능을 쓸 수 있는 선수 수예요.' },
    { sel: ['#pm-body .pm-tile:nth-child(1)', '#pm-body .pm-tile:nth-child(4)'], h: '훈련 · 특훈', t: '<b>훈련</b>: EXP 카드 + A코인으로 레벨 업(기본 최대 5) · <b>훈련 돌파</b>: 최대 레벨을 10까지 · <b>특훈</b>: 훈련 10레벨부터(첫 특훈 무료) · 재분배: 재분배권으로 오른 능력치를 다시 나눠요.' },
    { sel: ['#pm-body .pm-tile:nth-child(5)', '#pm-body .pm-tile:nth-child(7)'], h: '강화 · 한계 돌파', t: '<b>강화</b>: 강화 카드로 1~10강, 실패할 수 있어요(기본 상한 5강) · <b>한계 돌파</b>: 같은 선수 카드나 한계 돌파 카드로 강화 상한을 올려요.' },
  ],
  train: [
    { sel: '.tr-tabs', h: '메뉴 탭', t: '위 탭으로 기능을 바꿔요. 추천 순서는 <b>훈련 → 훈련 돌파 → 특훈 → 강화 → 한계 돌파</b>예요.' },
    { sel: '.tr-list', h: '선수 목록', t: '목록에는 <b>지금 이 기능을 쓸 수 있는 선수만</b> 보여요. 안 보이면 조건(예: 훈련 10레벨)을 먼저 채워 주세요.' },
  ],
  store: [
    { sel: '.st-grid', h: '보관함', t: '<b>선수팩에서 뽑은 선수</b>와 라인업에 없는 선수가 모이는 곳이에요.' },
    { sel: '.st-side', h: '선수 쓰기', t: '선수를 고르면 여기서 <b>라인업에 넣기 · 후보로 추가</b>를 할 수 있어요.' },
    { sel: '#st-rel', h: '선수 방출', t: '<b>선수 방출</b>로 여러 장을 골라 정리할 수 있어요. 방출은 되돌릴 수 없어요.' },
    { sel: '.st-count', h: '보관 인원', t: '같은 선수는 1명으로 세서 기본 <b>100명</b>까지 보관해요. 보관함 확장권 1장마다 <b>+10명</b>(최대 200명). 꽉 차면 선수팩을 열 수 없어요.' },
  ],
  tactics: [
    { sel: '.tc-forms', h: '포메이션', t: '포메이션을 고르면 라인업 자리 배치가 바뀌어요.' },
    { sel: '#tactics-body .tc-col:first-child .tc-opts', h: '수비 · 공격 스타일', t: '<b>수비 스타일</b>(뒤로 물러서기 · 밸런스 · 강한 압박 · 지역 수비)과 <b>공격 스타일</b>(점유율 · 밸런스 · 빠른 역습 · 측면 공격 · 직선적 공격)을 골라요.' },
    { sel: ['.tc-pitch', '#tactics-body .tc-col:last-child'], h: '선수별 역할', t: '선수 카드를 누르면 그 자리의 <b>역할</b>(예: 포처 · 침투형 · 윙어)을 정할 수 있어요. 바꾸면 바로 저장되고, 경기에서 AI 동료들이 그대로 움직여요. 위 <b>전담 역할</b> 탭에서는 주장 · 프리키커 · 페널티킥 키커 · 좌측/우측 코너킥 키커를 정할 수 있어요 (로비에서 조종하는 선수 = 주장).' },
  ],
  shop: [
    { sel: '.shop-row', h: '상점', t: 'A코인으로 <b>훈련박스 · 훈련돌파박스 · 강화 박스 · 재분배권 · BS 랜덤 선수팩 · 보관함 확장권</b>을 살 수 있어요.' },
    { sel: '#btn-shop-items', h: '내 아이템', t: '산 상자와 선수팩은 <b>내 아이템</b>에서 열어요.' },
  ],
  items: [
    { sel: '#items-body', h: '내 아이템', t: '상자를 누르면 열려서 <b>EXP 카드 · 강화 카드</b> 등이 나와요. 선수팩에서 뽑은 선수는 <b>보관함</b>으로 가요. 보관함 확장권도 여기서 써요.' },
  ],
  league: [
    { sel: '#league-chips', h: '리그 고르기', t: '리그는 한 번 고르면 <b>리그 초기화</b> 전까지 바꿀 수 없어요. 높은 리그일수록 상대가 강하고 보상이 커요.' },
  ],
  season: [
    { sel: '#btn-play-match', h: '경기 진행', t: '라운드마다 <b>직접 플레이</b>하거나 <b>빠른 진행</b>을 고를 수 있어요. 빠른 진행은 보상이 <b>60%</b>예요.' },
    { sel: '#season-body', h: '순위표 · 결산', t: '<b>14경기</b>를 모두 치르면 <b>결산하기</b>로 순위 보상을 받아요. 1~3위는 아이템도 받고, 1위면 우승 세리머니가 있어요.' },
  ],
  apc: [
    { sel: '.apc-bracket', h: 'APC 에펙컵', t: '<b>8팀</b>이 겨루는 토너먼트예요. 8강 → 4강 → 결승, <b>지면 바로 탈락</b>이에요.' },
    { sel: '#btn-apc-go', h: '결산', t: '대회가 끝나면 <b>결산하기</b>로 성적(8강 탈락 · 4강 탈락 · 준우승 · 우승)에 맞는 보상을 받아요.' },
  ],
  market: [
    { sel: ['.dx-top', '#market-body .mk-bar'], h: '검색 · 필터', t: '<b>이름 · 국적 · 포지션</b>으로 검색하고, <b>상세 검색</b>으로 카드 종류 · 시즌 · 포지션 · 구단 · 국적 · 오버롤 · 주발 조건을 같이 걸 수 있어요. 걸린 조건은 태그로 보이고, 태그를 누르면 그 조건만 풀려요.' },
    { sel: ['.dx-own', '.dx-prog'], h: '보유한 선수', t: '<b>보유 · 미보유</b>로 내가 가진 카드만(또는 안 가진 카드만) 볼 수 있어요. 가진 선수에는 <b>보유 N</b> 표시가 붙고, 옆에 도감 수집 수(BS · SD 따로)가 보여요.' },
  ],
  club: [
    { sel: '.ci-top', h: '구단 레벨', t: '경기를 하면 <b>구단 EXP</b>가 쌓여 구단 레벨이 올라요.' },
    { sel: '.ci-rw', h: '레벨 보상', t: '레벨마다 <b>훈련박스 10 · 훈련돌파박스 5</b>, 5레벨마다 훈련 재분배권, 10레벨마다 특훈 재분배권을 받아요. 보상은 <b>내 아이템</b>으로 들어와요.' },
  ],
};
const TUT_PANEL = { title: 'menu-title', squad: 'menu-squad', pm: 'menu-pm', train: 'menu-train', store: 'menu-store', tactics: 'menu-tactics', shop: 'menu-shop', items: 'menu-items', league: 'menu-league', season: 'menu-league', apc: 'menu-apc', market: 'menu-market', club: 'menu-club' };
let tutCur = null, tutTimer = 0;
const TUT_MATCH = new Set(['play', 'setpiece', 'goal_pause', 'replay', 'kickoff', 'halftime', 'sp_intro', 'prematch', 'pen_order', 'pen_celebrate', 'fk_wait', 'ended', 'et_offer']); // 경기 중 단계 — 안내 절대 안 나옴
const tutOn = () => !!userSetup?.tut?.on;
/** 메뉴 화면이 열릴 때: 그 화면 안내를 아직 안 봤으면 잠시 뒤 띄움 */
function tutQueue(which) {
  clearTimeout(tutTimer);
  if (!tutOn() || tutCur) return;
  let key = which === 'league' ? (userSetup.leaguePicked ? 'season' : 'league') : which;
  if (!TUT_STEPS[key] || userSetup.tut.seen?.[key]) return;
  let tries = 0;
  const go = () => {
    if (tutCur || !tutOn() || userSetup.tut.seen?.[key]) return;
    if (which === 'league') key = userSetup.leaguePicked ? 'season' : 'league';
    const panel = $(TUT_PANEL[key]);
    if (!panel || panel.style.display === 'none' || !menuRoot?.classList.contains('show') || TUT_MATCH.has(phase) || fkMode || inPens) return; // 다른 화면으로 갔거나 경기 중
    // 다른 창(설정 · 가이드 · 컵 오프닝 · 확인 창 · 선수팩 연출 등)이 떠 있으면 잠시 뒤 다시
    const busy = pack3d || [...document.querySelectorAll('#game-wrap > .show, body > .show, #cup-intro.show')].some(el => el.id !== 'toast' && el.id !== 'menu-root' && el.id !== 'tut');
    if (busy) { if (++tries < TUT.retry) tutTimer = setTimeout(go, 500); return; }
    tutStart(key);
  };
  tutTimer = setTimeout(go, TUT.delay);
}
function tutEl() {
  let el = $('tut');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'tut';
  el.innerHTML = '<div class="tut-hole"></div><div class="tut-bub"><div class="tut-h"></div><div class="tut-t"></div><div class="tut-btns"><span class="tut-n"></span><button type="button" class="tut-skip">건너뛰기</button><button type="button" class="tut-next">다음</button></div></div>';
  el.style.setProperty('--tut-dim', TUT.dim);
  el.style.setProperty('--tut-w', TUT.bubbleW + 'px');
  el.querySelector('.tut-skip').addEventListener('click', () => tutEnd());
  el.querySelector('.tut-next').addEventListener('click', () => tutNext());
  document.body.appendChild(el);
  return el;
}
function tutStart(key) {
  tutCur = { key, i: 0, steps: TUT_STEPS[key] };
  const el = tutEl();
  el.classList.add('show');
  tutShow();
}
function tutNext() {
  if (!tutCur) return;
  if (++tutCur.i >= tutCur.steps.length) tutEnd(); else tutShow();
}
/** 그 화면 안내 끝 (건너뛰기 · 확인): 본 것으로 저장 */
function tutEnd() {
  if (!tutCur) return;
  userSetup.tut.seen = userSetup.tut.seen || {};
  userSetup.tut.seen[tutCur.key] = true;
  tutCur = null;
  $('tut')?.classList.remove('show');
  saveSetup();
}
/** 강조할 영역 (여러 요소면 합친 사각형) — 안 보이면 null */
function tutRect(sel) {
  const list = (Array.isArray(sel) ? sel : [sel]).map(q => typeof q === 'function' ? q() : document.querySelector(q)).filter(Boolean);
  let r = null;
  for (const e of list) {
    const b = e.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) continue;
    r = r ? { l: Math.min(r.l, b.left), t: Math.min(r.t, b.top), r: Math.max(r.r, b.right), b: Math.max(r.b, b.bottom) } : { l: b.left, t: b.top, r: b.right, b: b.bottom };
  }
  if (!r) return null;
  // 화면 안으로 자름
  r.l = Math.max(r.l, 0); r.t = Math.max(r.t, 0); r.r = Math.min(r.r, innerWidth); r.b = Math.min(r.b, innerHeight);
  return r.r - r.l > 2 && r.b - r.t > 2 ? r : null;
}
function tutShow() {
  if (!tutCur) return;
  const el = $('tut'), st = tutCur.steps[tutCur.i];
  el.querySelector('.tut-h').textContent = st.h;
  el.querySelector('.tut-t').innerHTML = st.t;
  el.querySelector('.tut-n').textContent = tutCur.steps.length > 1 ? `${tutCur.i + 1} / ${tutCur.steps.length}` : '';
  el.querySelector('.tut-next').textContent = tutCur.i === tutCur.steps.length - 1 ? '확인' : '다음';
  tutPlace();
}
/** 강조 위치 · 말풍선 자리 계산 (창 크기가 바뀌거나 화면이 움직여도 다시 맞춤) */
function tutPlace() {
  if (!tutCur) return;
  const el = $('tut'), st = tutCur.steps[tutCur.i];
  const gw = $('game-wrap')?.getBoundingClientRect();
  el.style.setProperty('--tk', clamp((gw?.width || 1600) / 1600, 0.6, 1.3).toFixed(3)); // 게임 화면 크기에 맞춰 글자 크기
  const r = tutRect(st.sel), hole = el.querySelector('.tut-hole'), bub = el.querySelector('.tut-bub');
  el.classList.toggle('nohole', !r);
  const P = TUT.pad, G = TUT.gap, M = 12, W = innerWidth, H = innerHeight;
  const bw = bub.offsetWidth, bh = bub.offsetHeight;
  let x, y;
  if (r) {
    Object.assign(hole.style, { left: `${r.l - P}px`, top: `${r.t - P}px`, width: `${r.r - r.l + P * 2}px`, height: `${r.b - r.t + P * 2}px` });
    const cx = (r.l + r.r) / 2, cy = (r.t + r.b) / 2;
    const cand = [
      [r.r + P + G, cy - bh / 2, W - (r.r + P + G) >= bw + M],          // 오른쪽
      [r.l - P - G - bw, cy - bh / 2, r.l - P - G - bw >= M],           // 왼쪽
      [cx - bw / 2, r.b + P + G, H - (r.b + P + G) >= bh + M],          // 아래
      [cx - bw / 2, r.t - P - G - bh, r.t - P - G - bh >= M],           // 위
    ];
    const ok = cand.find(c => c[2]) || [cx - bw / 2, H - bh - M]; // 자리가 없으면 아래쪽에 겹쳐서
    [x, y] = ok;
  } else { x = (W - bw) / 2; y = (H - bh) / 2; }
  bub.style.left = `${clamp(x, M, Math.max(M, W - bw - M))}px`;
  bub.style.top = `${clamp(y, M, Math.max(M, H - bh - M))}px`;
}
window.addEventListener('resize', () => { if (tutCur) requestAnimationFrame(tutPlace); });
setInterval(() => { if (tutCur) tutPlace(); }, 300); // 화면 등장 애니메이션 · 목록 변화에도 위치를 맞춤
// 안내가 떠 있는 동안 키보드: Enter/Space = 다음 · Esc = 건너뛰기 · 나머지 키는 게임으로 안 감
window.addEventListener('keydown', ev => {
  if (!tutCur) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  if (ev.repeat) return;
  const c = keyCodeOf(ev.code); // 키 설정을 바꿨으면 바뀐 키로 (Esc는 고정)
  if (c === 'Enter' || c === 'Space') tutNext();
  else if (ev.code === 'Escape') tutEnd();
}, true);
/** 가이드의 「메뉴 안내 다시 보기」: 본 기록을 지우고 켬 → 홈부터 다시 */
function tutReplay() {
  userSetup.tut = { on: true, seen: {} };
  saveSetup();
  $('guide')?.classList.remove('show');
  if (!TUT_MATCH.has(phase) && !fkMode && !inPens) showTitleMenu(); // 경기 중이면 다음에 메뉴를 열 때부터
}
