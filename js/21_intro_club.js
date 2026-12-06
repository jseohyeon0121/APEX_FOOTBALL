// APEX FOOTBALL — 21_intro_club.js
// 인트로 · 로그인 · 구단 창단 · 라인업 저장
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 인트로 → 로그인 → (처음이면) 구단 창단 → 로비 =====
function showIntro() {
  phase = 'intro';
  clockPaused = true;
  showMenuPanel('intro');
  setupLobbyScene();
}

function showLogin() {
  phase = 'login';
  showMenuPanel('login');
  const idIn = $('login-id');
  if (idIn) {
    idIn.value = lastUserId() || '';
    setTimeout(() => (idIn.value ? $('login-pw') : idIn)?.focus?.(), 50);
  }
  if ($('login-pw')) $('login-pw').value = '';
  setLoginMsg('');
}

function setLoginMsg(t, ok = false) {
  const m = $('login-msg');
  if (!m) return;
  m.textContent = t;
  m.classList.toggle('ok', ok);
}

function submitLogin(register) {
  const id = ($('login-id')?.value || '').trim();
  const pw = $('login-pw')?.value || '';
  const r = register ? registerAccount(id, pw) : loginAccount(id, pw);
  if (!r.ok) { setLoginMsg(r.msg); return; }
  rebuildTeamsFromSetup();
  if (!userSetup.colorId) openClubSetup(true);
  else showTitleMenu();
}

function logout() {
  currentUser = null;
  resetUserSetup();
  rebuildTeamsFromSetup();
  showLogin();
}

let clubFirst = false;
function openClubSetup(first) {
  clubFirst = !!first;
  phase = 'club_setup';
  showMenuPanel('team');
  const nameIn = $('club-name-input');
  if (nameIn) nameIn.value = userSetup.clubName || '';
  const t = $('club-setup-title');
  if (t) t.textContent = first ? '구단 창단' : '구단 관리';
  const save = $('btn-club-save');
  if (save) save.textContent = first ? '구단 창단' : '저장';
  const back = $('btn-team-back');
  if (back) back.style.visibility = first ? 'hidden' : 'visible';
  if (back) back.textContent = '구단 관리로';
  renderColorGrid();
}

function updateClubPreview() {
  const c = colorById(userSetup.colorId || 'blue');
  const name = (($('club-name-input')?.value || '').trim()) || `${c.name} FC`;
  const svg = $('club-crest-preview');
  if (svg) svg.innerHTML = crestSvg(userSetup.colorId ? c.css : '#334155', escapeHtml(name.slice(0, 1)));
  const n = $('club-name-preview');
  if (n) n.textContent = name;
  const save = $('btn-club-save');
  if (save) save.disabled = !userSetup.colorId;
  renderClubRosterPreview();
}
/** 구단 창단: 고른 팀 컬러 구단의 기본 선수 20명 · 선발 평균 오버롤 미리 보기 */
function renderClubRosterPreview() {
  const el = $('club-roster-preview');
  if (!el) return;
  if (!clubFirst) { el.innerHTML = ''; el.style.display = 'none'; return; }
  el.style.display = '';
  if (!userSetup.colorId) { el.innerHTML = '<div class="crp-empty">팀 컬러를 고르면 그 구단의 기본 선수 20명이 보여요</div>'; return; }
  const club = clubPlayers(userSetup.colorId);
  const xi = club.filter(t => t.grp === 'xi');
  const avg = Math.round(xi.reduce((a, t) => a + t.ovr, 0) / Math.max(1, xi.length));
  const grp = (title, g) => `<div class="crp-g">${title}</div>${club.filter(t => t.grp === g).map(t => `<div class="crp-r"><span class="pos">${t.pos}</span><span class="nm">${escapeHtml(t.name)}</span><small>${escapeHtml(t.nation)}</small><b>${t.ovr}</b></div>`).join('')}`;
  el.innerHTML = `<div class="crp-h"><span>기본 선수 ${club.length}명</span><span>선발 평균 <b>${avg}</b></span></div><div class="crp-list">${grp('선발', 'xi')}${grp('교체', 'subs')}${grp('후보', 'res')}</div>`;
}

function saveClub() {
  if (!userSetup.colorId) return;
  const name = (($('club-name-input')?.value || '').trim()).slice(0, 14);
  userSetup.clubName = name || `${colorById(userSetup.colorId).name} FC`;
  userSetup.oppColorId = pickOppColor(userSetup.colorId);
  if (clubFirst) { userSetup.rosterV = 0; ensureRoster(); userSetup.tut = { on: true, seen: {} }; } // 창단: 고른 팀 컬러 구단 선수 20명으로 시작 · 새 계정만 메뉴 안내 켬
  saveSetup();
  rebuildTeamsFromSetup();
  if (clubFirst) { showTitleMenu(); ctAsk(); } else openClubInfo(); // 새 계정: 조작 튜토리얼을 할지 물어봄
}

$('btn-resume')?.addEventListener('click', () => setPaused(false));
$('btn-pause-guide')?.addEventListener('click', () => $('guide')?.classList.add('show'));
$('btn-abort')?.addEventListener('click', () => { $('pause-main').style.display = 'none'; $('pause-confirm').style.display = 'block'; });
$('btn-abort-no')?.addEventListener('click', () => { $('pause-main').style.display = 'block'; $('pause-confirm').style.display = 'none'; });
$('btn-abort-yes')?.addEventListener('click', abortMatch);
window.addEventListener('blur', () => { if (canPause() && !paused) setPaused(true); }); // 창을 벗어나면 자동 일시정지

function openSettings() {
  const el = $('settings');
  if (!el) return;
  for (const k of ['master', 'bgm', 'sfx', 'crowd']) {
    const inp = $('set-' + k);
    if (!inp) continue;
    inp.value = Math.round(settings[k] * 100);
    $('setv-' + k).textContent = inp.value;
  }
  const as = $('set-aspect'); if (as) as.value = ASPECTS[settings.aspect] || settings.aspect === 'fill' ? settings.aspect : '16:9';
  keyCapture = null; renderKeySettings(); showHeld();
  el.classList.add('show');
}
for (const k of ['master', 'bgm', 'sfx', 'crowd']) {
  $('set-' + k)?.addEventListener('input', e => {
    settings[k] = Number(e.target.value) / 100;
    $('setv-' + k).textContent = e.target.value;
    initAudio(); applyVolumes(); saveSettings();
  });
}
$('set-aspect')?.addEventListener('change', e => { settings.aspect = e.target.value; saveSettings(); applyAspect(); });
$('btn-set-close')?.addEventListener('click', () => $('settings')?.classList.remove('show'));
$('btn-set-test')?.addEventListener('click', () => { initAudio(); setTimeout(() => { sndKick(0.8); sndCheer(0.9); sndDrum(0.4, 0.7); sndDrum(0.9, 0.7); sndWhistle('short'); }, 50); });
$('btn-pause-settings')?.addEventListener('click', openSettings);

function showTitleMenu() {
  if (ctMode) endCtrlTutorial(false);
  commStop();
  if (!currentUser) { showLogin(); return; }
  apcOpp = null;
  fkMode = false;
  inPens = false;
  phase = 'menu';
  clockPaused = true;
  thirdPersonCam = false;
  showMenuPanel('title');
  updateLobby();
  setupLobbyScene();
}

let lgView = 'pick'; // 'pick' = 리그 고르기 · 'season' = 고른 리그의 순위표 · 기록 · 라운드 진행
/** 리그 화면 열기: 리그를 이미 골랐으면 항상 내 리그 화면, 아직이면 리그 선택 화면 */
function openLeagueSelect() {
  lgView = userSetup.leaguePicked ? 'season' : 'pick';
  apcOpp = null;
  fkMode = false; inPens = false;
  phase = 'league_select';
  clockPaused = true;
  overlay.classList.remove('show');
  showMenuPanel('league');
  const S = userSetup.season;
  if (!S || S.leagueId !== userSetup.leagueId) newSeason();
  userSetup.season.teams.find(t => t.user).name = teamName(true);
  renderLeagueChips();
  renderSeason();
}

function openSquadSetup() {
  phase = 'squad_setup';
  if (!userSetup.boosts || userSetup.boosts.length !== 11) {
    userSetup.boosts = Array.from({ length: 11 }, () => emptyBoosts());
  }
  ensureRoster();
  // 라인업 편집 시작: 지금 라인업을 '저장된 상태'로 기억 → 저장하기 전까지는 바꾼 것이 확정되지 않음
  if (!squadEdit) squadEdit = { formation: userSetup.formation, lineup: JSON.parse(JSON.stringify(userSetup.lineup)) };
  if (!(squadUi.selR >= 0 && squadUi.selR < userSetup.roster.length)) squadUi.selR = userSetup.lineup.xi[0];
  squadUi.swapFrom = null;
  showMenuPanel('squad');
  renderFormationChips();
  renderPlayerList();
  renderStatEditor();
}

function renderColorGrid() {
  if (!colorGrid) return;
  colorGrid.innerHTML = '';
  for (const c of TEAM_COLORS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'color-card' + (userSetup.colorId === c.id ? ' selected' : '');
    card.innerHTML = `<div class="color-swatch" style="background:${c.css}"></div><span>${c.name}</span>`;
    card.addEventListener('click', () => {
      userSetup.colorId = c.id;
      renderColorGrid();
    });
    colorGrid.appendChild(card);
  }
  updateClubPreview();
}

function renderLeagueChips() {
  const box = $('league-chips');
  if (!box) return;
  const S = userSetup.season, busy = S && !S.done && S.round > 0;
  const pick = lgView === 'pick';
  box.style.display = pick ? '' : 'none';
  const sb = $('season-body'); if (sb) sb.style.display = pick ? 'none' : '';
  const play = $('btn-play-match'); if (play) play.style.display = pick ? 'none' : '';
  const rs = document.querySelector('#menu-league .league-reset'); if (rs) rs.style.visibility = pick ? 'hidden' : 'visible';
  const mp = document.querySelector('#menu-league .menu-p');
  if (mp) mp.innerHTML = pick ? `리그를 고르세요. 8개 구단이 홈·원정 두 번씩 맞붙는 14경기 시즌 · 높은 리그일수록 상대가 강하고 보상이 커요.${busy ? ` <b class="lg-busy">진행 중: ${escapeHtml(currentLeague().name)} ${S.round}/14</b>` : ''}` : '';
  if (!pick) return;
  box.innerHTML = LEAGUES.map(lg => {
    const cur = userSetup.leagueId === lg.id, locked = busy && !cur;
    return `<button type="button" class="league-card lg-${lg.tier} ${cur ? 'selected' : ''} ${locked ? 'locked' : ''}" data-lg="${lg.id}">
      ${leagueEmblem(lg)}<strong>${lg.tier === 'apl' ? '<span class="apl-name">APL</span><small class="apl-sub">Apex Premier League</small>' : lg.name}</strong>
      <span>상대 평균 OVR <b>${lg.base}</b></span><span class="lg-spec">${lg.enh}강 · 훈련 ${lg.tr} · 보상 ×${LEAGUE_MULT[LEAGUES.indexOf(lg)]}</span>${cur && busy ? '<i class="lg-now">진행 중</i>' : cur ? '<i class="lg-now">현재 리그</i>' : ''}</button>`;
  }).join('');
  box.querySelectorAll('[data-lg]').forEach(b => b.addEventListener('click', () => {
    const lg = leagueById(b.dataset.lg);
    if (busy && userSetup.leagueId !== lg.id) { toast('🔒 시즌이 끝날 때까지 다른 리그를 고를 수 없어요 (리그 화면 아래 「리그 초기화」)', 2600); return; }
    confirmLeague(lg);
  }));
}
/** 리그 선택 확인 창: [선택] → 리그 확정 후 리그 화면 · [취소] / Esc / 바깥 클릭 → 리그 선택 화면 그대로 */
function confirmLeague(lg) {
  const el = $('settle-pop');
  if (!el) return;
  const idx = LEAGUES.indexOf(lg);
  const name = lg.tier === 'apl' ? 'APL <small>Apex Premier League</small>' : escapeHtml(lg.name);
  el.innerHTML = `<div class="stl-box lgc">
    <div class="lgc-emb">${leagueEmblem(lg)}</div>
    <div class="lgc-name">${name}</div>
    <div class="lgc-q">이 리그를 선택하시겠습니까?</div>
    <div class="lgc-spec"><span>상대 평균 OVR <b>${lg.base}</b></span><span>${lg.enh}강 · 훈련 ${lg.tr}</span><span>보상 <b>×${LEAGUE_MULT[idx]}</b></span></div>
    <div class="lgc-note">🔒 한 번 고르면 「리그 초기화」 전까지 바꿀 수 없어요 (초기화하면 시즌 기록이 지워져요)</div>
    <div class="lgc-btns"><button type="button" class="btn ghost" id="lgc-no">취소</button><button type="button" class="btn" id="lgc-yes">선택</button></div>
  </div>`;
  el.classList.add('show');
  const close = () => { el.classList.remove('show'); el.onclick = null; window.removeEventListener('keydown', onKey, true); };
  const onKey = ev => { if (ev.code === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); close(); } };
  window.addEventListener('keydown', onKey, true);
  el.onclick = ev => { if (ev.target === el) close(); };
  $('lgc-no')?.addEventListener('click', close);
  $('lgc-yes')?.addEventListener('click', () => {
    close();
    if (userSetup.leagueId !== lg.id || !userSetup.season || userSetup.season.leagueId !== lg.id) { userSetup.leagueId = lg.id; newSeason(); }
    userSetup.leaguePicked = true;
    saveSetup();
    lgView = 'season';
    renderLeagueChips();
    tutQueue('league'); // 리그를 고른 직후: 경기 진행 · 결산 안내
    renderSeason();
    panelEnter($('menu-league'));
  });
}

function renderFormationChips() {
  if (!formationChips) return;
  formationChips.innerHTML = '';
  for (const name of Object.keys(FORMATIONS)) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip' + (userSetup.formation === name ? ' active' : '');
    chip.textContent = name;
    chip.addEventListener('click', () => {
      userSetup.formation = name;
      activeFormation = name;
      squadChanged();
      renderFormationChips();
      renderPlayerList();
      renderStatEditor();
    });
    formationChips.appendChild(chip);
  }
}

/** 라인업: 반 코트에 선발 카드 · 오른쪽에 선발 / 교체 / 후보 목록. 카드 · 목록 줄을 마우스로 끌어다 놓으면 서로 자리 바꿈 */
let squadUi = { swapFrom: null, selR: 0 };
const PLACE_NAME = { xi: '선발', subs: '교체', res: '후보' };
const placeKey = r => { const pl = placeOf(r); return `${pl.kind}:${pl.idx}`; };
// ----- 라인업 저장 -----
let squadEdit = null; // { formation, lineup } = 마지막으로 저장된 라인업 (편집 중일 때만)
const squadDirty = () => !!squadEdit && (squadEdit.formation !== userSetup.formation || JSON.stringify(squadEdit.lineup) !== JSON.stringify(userSetup.lineup));
function squadChanged() { renderSquadSaveBar(); }
function renderSquadSaveBar() {
  const b = $('btn-squad-save'), m = $('sq-dirty');
  const d = squadDirty();
  if (b) b.disabled = !d;
  if (m) m.textContent = d ? '● 저장하지 않은 변경 사항이 있어요' : '';
}
function squadCommit() {
  if (!squadEdit) return;
  squadEdit = { formation: userSetup.formation, lineup: JSON.parse(JSON.stringify(userSetup.lineup)) };
  saveSetup();
  renderSquadSaveBar();
  toast('✅ 라인업을 저장했어요');
}
function squadRevert() {
  if (!squadEdit) return;
  userSetup.formation = squadEdit.formation;
  activeFormation = squadEdit.formation;
  userSetup.lineup = JSON.parse(JSON.stringify(squadEdit.lineup));
}
/** 라인업 화면에서 다른 곳으로 갈 때: 저장 안 한 변경이 있으면 물어봄 (머무르기 / 저장하고 나가기 / 저장 안 하고 나가기) */
function leaveSquad(next) {
  if (phase !== 'squad_setup' || !squadEdit) { next(); return; }
  if (!squadDirty()) { squadEdit = null; next(); return; }
  const el = $('sq-confirm');
  if (!el) { squadRevert(); squadEdit = null; next(); return; }
  el.innerHTML = `<div class="sqc-box"><div class="sqc-h">라인업이 저장되지 않았어요</div>
    <p>바꾼 라인업을 저장하지 않고 나가면 <b>원래 라인업</b>으로 돌아가요.<br>이 화면에 머무를까요?</p>
    <div class="sqc-btns"><button type="button" class="btn ghost" id="sqc-leave">저장 안 하고 나가기</button><button type="button" class="btn ghost" id="sqc-save">저장하고 나가기</button><button type="button" class="btn" id="sqc-stay">머무르기</button></div></div>`;
  el.classList.add('show');
  const close = () => el.classList.remove('show');
  $('sqc-stay')?.addEventListener('click', close);
  $('sqc-save')?.addEventListener('click', () => { close(); squadCommit(); squadEdit = null; next(); });
  $('sqc-leave')?.addEventListener('click', () => { close(); squadRevert(); squadEdit = null; toast('원래 라인업으로 돌아갔어요'); next(); });
}
/** 골키퍼 자리(선발 GK 칸)와 골키퍼 선수는 골키퍼끼리만 맞바꿈 */
function gkSlotKey(k) {
  const [a, ai] = k.split(':');
  return a === 'xi' && getFormationSlots(userSetup.formation)[+ai]?.position === 'GK';
}
function gkSwapOk(ka, ra, kb, rb) {
  const ga = posOf(ra) === 'GK', gb = posOf(rb) === 'GK';
  if (gkSlotKey(ka) || gkSlotKey(kb)) return ga && gb;
  // 필드 선발 칸에 골키퍼를 넣는 것도 막음
  if ((ka.startsWith('xi:') && gb) || (kb.startsWith('xi:') && ga)) return ga && gb;
  return true;
}
function swapPlaces(ka, kb) {
  if (!ka || !kb || ka === kb) return;
  const L = (ensureRoster(), userSetup.lineup);
  const [a, ai] = ka.split(':'), [b, bi] = kb.split(':');
  const ra = L[a][+ai], rb = L[b][+bi];
  if (ra == null || rb == null) return;
  if (!gkSwapOk(ka, ra, kb, rb)) { toast('🧤 골키퍼 자리는 골키퍼끼리만 바꿀 수 있어요'); return; }
  L[a][+ai] = rb; L[b][+bi] = ra;
  squadChanged();
  toast(`🔁 ${pname(ra)} ↔ ${pname(rb)}`);
}
/** 끌어다 놓기 (카드 · 목록 줄 공통) */
function bindDrag(root) {
  root.querySelectorAll('[data-place]').forEach(el => {
    el.setAttribute('draggable', 'true');
    el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', el.dataset.place); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); document.body.classList.add('sq-dragging'); });
    el.addEventListener('dragend', () => { el.classList.remove('dragging'); document.body.classList.remove('sq-dragging'); document.querySelectorAll('.drop-on').forEach(x => x.classList.remove('drop-on')); });
    el.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; el.classList.add('drop-on'); });
    el.addEventListener('dragleave', () => el.classList.remove('drop-on'));
    el.addEventListener('drop', e => {
      e.preventDefault();
      el.classList.remove('drop-on');
      const from = e.dataTransfer.getData('text/plain');
      if (!from || from === el.dataset.place) return;
      swapPlaces(from, el.dataset.place);
      squadUi.swapFrom = null;
      renderPlayerList(); renderStatEditor();
    });
  });
}
function renderPlayerList() {
  if (!playerListEl) return;
  ensureInv();
  const slots = getFormationSlots(userSetup.formation);
  // 세로 위치: 줄(비슷한 깊이끼리 묶음)마다 고르게 — 카드가 위아래로 겹치지 않게
  const pos = pitchLayout(slots);
  let cards = '';
  slots.forEach((f, i) => {
    const s = slotStats(i);
    const x = pos[i].x, y = pos[i].y;
    const off = s.nat !== f.position && !(POS_KEYS[s.nat] === POS_KEYS[f.position]);
    cards += `
      <button type="button" class="sq-card${squadUi.swapFrom != null && squadUi.swapFrom !== s.r && !gkSwapOk(placeKey(squadUi.swapFrom), squadUi.swapFrom, `xi:${i}`, s.r) ? ' no' : ''}${squadUi.selR === s.r ? ' active' : ''}${squadUi.swapFrom === s.r ? ' swap-from' : ''}${off ? ' offpos' : ''}" data-r="${s.r}" data-place="xi:${i}" style="left:${x}%;top:${y}%" title="${off ? `주 포지션 ${s.nat}` : ''}">
        ${fcCard(i, s)}
      </button>`;
  });
  playerListEl.innerHTML = `<div class="sq-pitch"><div class="sq-lines"><i class="box"></i><i class="six"></i><i class="arc"></i><i class="half"></i></div>${cards}</div>`;
  playerListEl.querySelectorAll('.sq-card').forEach(btn => {
    btn.addEventListener('click', () => squadPick(Number(btn.dataset.r)));
    btn.addEventListener('dblclick', () => { if (squadUi.swapFrom == null) openPlayerInfo(Number(btn.dataset.r)); });
  });
  bindDrag(playerListEl);
  $('menu-squad')?.classList.toggle('swapping', squadUi.swapFrom != null);
}
function squadPick(r) {
  if (squadUi.swapFrom != null) {
    const a = squadUi.swapFrom;
    squadUi.swapFrom = null;
    if (a !== r) swapPlaces(placeKey(a), placeKey(r));
  }
  squadUi.selR = r;
  renderPlayerList();
  renderStatEditor();
}

/** 오른쪽: 고른 선수 요약 + 상세 정보 · 선수 관리 · 교체 + 선발 / 교체 / 후보 목록 */
function renderStatEditor() {
  const el = $('sq-side');
  if (!el) return;
  ensureInv();
  const L = userSetup.lineup;
  const i = squadUi.selR;
  const s = statsOf(i); // (라인업 화면의 강화 미리보기는 사용자 요청으로 뺌 — 도감 상세에만 있음)
  const row = (r, place, label) => {
    const x = statsOf(r);
    return `<button type="button" class="sq-row ${squadUi.swapFrom != null && squadUi.swapFrom !== r && !gkSwapOk(placeKey(squadUi.swapFrom), squadUi.swapFrom, place, r) ? 'no' : ''} ${r === i ? 'on' : ''} ${squadUi.swapFrom === r ? 'swap-from' : ''}" data-r="${r}" data-place="${place}"><span class="pos">${label}</span><span class="nm">${faceImg('sm', cardTpl(r))}${badgeHtml(cardTypeOf(r))}${pname(r)}</span><span class="nat">${x.nat}</span><b>${x.ovr}</b></button>`;
  };
  const slots = getFormationSlots(userSetup.formation);
  const grp = (title, kind, arr, labelFn) => `<div class="sq-grp"><span>${title}</span><small>${arr.length}명</small></div>${arr.map((r, k) => row(r, `${kind}:${k}`, labelFn(r, k))).join('')}`;
  el.innerHTML = `
    <div class="sq-head">
      <div><div class="sq-hn">${badgeHtml(cardTypeOf(i))} ${pname(i)}</div><div class="sq-ho"><span>${labelOf(i)}</span> <b>${s.ovr}</b> <small class="sq-pl">${PLACE_NAME[placeOf(i).kind]} · 주 포지션 ${s.nat}</small></div><div class="sq-hm">${escapeHtml(teamName(true))} · ${footText(s.slot)}</div></div>
      <div class="sq-hface">${faceImg('', cardTpl(i))}</div>
    </div>
    <div class="sq-groups">${foGroups(s.fo, s.isGk).map(([n, v]) => `<div><small>${n}</small><b style="color:${statColor(v)}">${v}</b></div>`).join('')}</div>
    <div class="sq-acts">
      <button type="button" class="btn" id="sq-info">상세 정보</button>
      <button type="button" class="btn" id="sq-pm">선수 관리</button>
      <button type="button" class="btn swap ${squadUi.swapFrom != null ? 'on' : ''}" id="sq-swap">${squadUi.swapFrom != null ? '교체 취소' : '교체'}</button>
      ${placeOf(i).kind === 'res' ? '<button type="button" class="btn ghost" id="sq-tostore">보관함으로</button>' : ''}
    </div>
    <div class="sq-swap-msg">${squadUi.swapFrom != null ? `${pname(squadUi.swapFrom)}와(과) 자리를 바꿀 선수를 고르세요` : '카드 · 목록을 끌어다 다른 선수에 놓으면 자리 교체'}</div>
    <div class="sq-th"><span>포지션</span><span>선수명</span><span>주 포지션</span><span>능력치</span></div>
    <div class="sq-rows">
      ${grp('선발 라인업', 'xi', L.xi, (r, k) => slots[k].label)}
      ${grp('교체', 'subs', L.subs, () => 'SUB')}
      ${grp(`후보 (최대 ${RES_MAX})`, 'res', L.res, () => 'RES')}
    </div>`;
  el.querySelectorAll('.sq-row').forEach(b => {
    b.addEventListener('click', () => squadPick(Number(b.dataset.r)));
    b.addEventListener('dblclick', () => { if (squadUi.swapFrom == null) openPlayerInfo(Number(b.dataset.r)); });
  });
  bindDrag(el);
  $('sq-info')?.addEventListener('click', () => openPlayerInfo(i));
  $('sq-pm')?.addEventListener('click', () => openPlayerMenu(i));
  $('sq-swap')?.addEventListener('click', () => { squadUi.swapFrom = squadUi.swapFrom != null ? null : i; renderPlayerList(); renderStatEditor(); });
  $('sq-tostore')?.addEventListener('click', () => { const k = L.res.indexOf(i); if (k < 0) return; L.res.splice(k, 1); squadUi.swapFrom = null; squadUi.selR = L.xi[0]; squadChanged(); toast(`${pname(i)} → 보관함`); renderPlayerList(); renderStatEditor(); });
  renderSquadSaveBar();
}
