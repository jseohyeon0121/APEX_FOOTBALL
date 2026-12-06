// APEX FOOTBALL — 26_start.js
// 버튼 연결 · 게임 시작
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
function startMatchFromMenu() {
  if (!userSetup.colorId) { openClubSetup(true); return; }
  userSetup.oppColorId = pickOppColor(userSetup.colorId);
  const forms = Object.keys(FORMATIONS);
  userSetup.cpuFormation = forms[Math.floor(Math.random() * forms.length)];
  if (menuRoot) menuRoot.classList.remove('show');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // SPACE가 버튼을 다시 누르지 않게
  resetMatch();
}

$('btn-game-start')?.addEventListener('click', () => openLeagueSelect());
$('btn-fk')?.addEventListener('click', openFkPick);
$('btn-pk')?.addEventListener('click', pkMode);
$('btn-apc')?.addEventListener('click', () => openApc());
for (const id of ['btn-shop-back', 'btn-items-back', 'btn-market-back', 'btn-store-back', 'btn-tactics-back']) $(id)?.addEventListener('click', showTitleMenu);
$('btn-train-back')?.addEventListener('click', () => { if (!trainUi.anim) openPlayerMgmt(); });
document.querySelectorAll('#tabbar button').forEach(b => b.addEventListener('click', () => { if (trainUi.anim) return; goMenu(b.dataset.tab); }));
$('btn-logout2')?.addEventListener('click', () => logout());
$('btn-live')?.addEventListener('click', () => toast('🚧 실시간 매치는 제작 중인 기능이에요'));
applyAspect();
$('btn-shop-items')?.addEventListener('click', openItems);
$('btn-items-shop')?.addEventListener('click', openShop);
document.querySelectorAll('#menu-train .tr-tab').forEach(b => b.addEventListener('click', () => { if (trainUi.anim) return; trainUi.tab = b.dataset.tab; trainUi.stick = null; trainUi.retab = true; spUi = { k: null, res: null }; renderTraining(); panelEnter($('menu-train')); }));
$('btn-guide-close')?.addEventListener('click', () => $('guide')?.classList.remove('show'));
$('btn-tut-replay')?.addEventListener('click', tutReplay);
$('btn-ctut-replay')?.addEventListener('click', () => { // 가이드: 조작 튜토리얼 다시 하기 (경기 중엔 안 됨)
  if (TUT_MATCH.has(phase) && !ctMode) { showMsg('경기가 끝난 뒤 로비에서 할 수 있어요', 1600); return; }
  if (ctMode) endCtrlTutorial(false);
  startCtrlTutorial();
});
document.querySelectorAll('#guide .g-tabs button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('#guide .g-tabs button').forEach(x => x.classList.toggle('on', x === b));
  const grow = b.dataset.gt === 'grow';
  const g = document.querySelector('#guide .g-grow'), c = document.querySelector('#guide .g-ctl');
  if (g) g.style.display = grow ? '' : 'none';
  if (c) c.style.display = grow ? 'none' : '';
}));
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => goMenu(b.dataset.go)));
$('btn-team-back')?.addEventListener('click', () => openClubInfo());
$('btn-club-save')?.addEventListener('click', saveClub);
$('club-name-input')?.addEventListener('input', updateClubPreview);
$('btn-squad-back')?.addEventListener('click', () => leaveSquad(showTitleMenu));
$('btn-squad-save')?.addEventListener('click', squadCommit);
$('btn-league-back')?.addEventListener('click', showTitleMenu);
$('btn-play-match')?.addEventListener('click', seasonGo);
$('btn-league-reset')?.addEventListener('click', () => {
  const b = $('btn-league-reset');
  if (!b.dataset.armed) {
    b.dataset.armed = '1';
    b.textContent = '한 번 더 누르면 초기화돼요 (시즌 기록 삭제)';
    setTimeout(() => { delete b.dataset.armed; b.textContent = '리그 초기화'; }, 3000);
    return;
  }
  delete b.dataset.armed;
  b.textContent = '리그 초기화';
  userSetup.leaguePicked = false;
  newSeason();
  lgView = 'pick';
  renderLeagueChips();
  renderSeason();
  panelEnter($('menu-league'));
  toast('리그를 초기화했어요 — 새 리그를 고를 수 있어요');
});
$('btn-login')?.addEventListener('click', () => submitLogin(false));
$('btn-register')?.addEventListener('click', () => submitLogin(true));
$('btn-logout')?.addEventListener('click', logout);
$('login-pw')?.addEventListener('keydown', e => { if (e.key === 'Enter') submitLogin(false); });
$('login-id')?.addEventListener('keydown', e => { if (e.key === 'Enter') $('login-pw')?.focus(); });
$('menu-intro')?.addEventListener('click', showLogin);

// 인트로부터 시작 (뒤에는 경기장과 선수 한 명)
rebuildTeamsFromSetup();
placeForKickoff(true);
showIntro();
requestAnimationFrame(loop);
