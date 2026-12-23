// APEX FOOTBALL — 08_input.js
// 입력 · 키 설정 · 스루패스 설정값
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 입력 =====
// 조작 키 바꾸기: 실제 누른 키(물리 키) → 게임 안의 기본 키 이름으로 바꿔서 처리
// 바꿀 수 있는 키 전체 (사용자 요청 '모든 게임 조작키 편집') — [동작 id, 이름, 기본 키(= 게임 코드가 보는 키 이름), 설명, 묶음]
//  묶음 'def'(수비 태클) 키는 공을 가졌을 때만 쓰는 키(슛 · 짧은 패스 · 로빙 · 스루)와 겹쳐도 됨 (예전처럼 S · D 같이 씀)
const KEY_ACTIONS = [
  ['up', '위로 이동', 'ArrowUp', '슛 구석 · 프리킥 높이 · 승부차기 순서 고르기도'], ['down', '아래로 이동', 'ArrowDown', '슛 구석 · 프리킥 높이 · 승부차기 순서 고르기도'],
  ['left', '왼쪽으로 이동', 'ArrowLeft', '프리킥 · 페널티 조준 · 키퍼 다이빙 방향 · 로비 슛 구석도'], ['right', '오른쪽으로 이동', 'ArrowRight', '프리킥 · 페널티 조준 · 키퍼 다이빙 방향 · 로비 슛 구석도'],
  ['sprint', '스프린트 (질주)', 'KeyE', '누른 채로 · 수비 때 따라붙기'], ['knock', '치고 달리기', 'ShiftLeft', '달리는 도중'], ['knock2', '치고 달리기 (두 번째 키)', 'ShiftRight', ''],
  ['ground', '짧은 패스', 'KeyS', '스로인 짧게 · 킥오프 · 파워슛 취소도'], ['modZ', '긴 패스 · 감아차기 (Z)', 'KeyZ', '누른 채 짧은 패스 = 긴 패스 · 누른 채 슛 = 감아차기'],
  ['lob', '로빙 · 크로스', 'KeyA', '스로인 길게도'], ['through', '스루 패스', 'KeyW', ''], ['modQ', '로빙 스루 (Q)', 'KeyQ', '누른 채 스루 패스'],
  ['shoot', '슛', 'KeyD', '헤딩 · 파워슛 발사 · 페널티 · 승부차기 키퍼 다이빙 · 승부차기 순서 고르기도'], ['power', '파워슛 (F)', 'KeyF', '누른 채 슛'],
  ['tackleStand', '스탠딩 태클 (수비 중)', 'KeyS', '', 'def'], ['tackleSlide', '슬라이딩 태클 (수비 중)', 'KeyD', '', 'def'],
  ['switch', '선수 교체', 'Tab', '프리킥 · 코너킥 땐 키커 바꾸기'], ['kickType', '킥 종류 (프리킥 · 코너킥)', 'KeyC', ''], ['tags', '이름표 전환', 'KeyN', ''],
  ['skip', '연출 넘기기 · 다음', 'Space', '리플레이 · 킥오프 · 하프타임 · 동전 · 선수팩 · 메뉴 안내 · 경기 전 행사 다음'], ['confirm', '확인 · 전체 넘기기', 'Enter', '경기 전 행사 전체 넘기기 · 승부차기 순서 확정 · 동전 · 메뉴 안내'],
];
// 바꿀 수 없는 키 (사용자 결정: Esc만 고정 · M · F3은 테스트용)
const KEY_FIXED = [['Escape', '일시정지 · 창 닫기 · 프리킥 연습 끝내기 · 메뉴 안내 건너뛰기'], ['KeyM', '로비에서 7번 = 개발자 모드 (테스트용)'], ['F3', 'AI 디버그 표시 (테스트용)']];
const KEY_FIXED_CODES = KEY_FIXED.map(([c]) => c);
const KEY_DEFAULT = Object.fromEntries(KEY_ACTIONS.map(([a, , k]) => [a, k]));
const KEY_DEF_OK = ['shoot', 'ground', 'lob', 'through']; // 수비 태클 키와 겹쳐도 되는 키 (공을 가졌을 때만 쓰는 키)
const keyGroupOf = a => KEY_ACTIONS.find(x => x[0] === a)?.[4] || 'play';
const keyMap = () => Object.assign({}, KEY_DEFAULT, settings.keymap || {});
/** a와 b가 같은 키를 써도 되는지 */
const keyShareOk = (a, b) => { const ga = keyGroupOf(a), gb = keyGroupOf(b); if (ga === gb) return false; const play = ga === 'def' ? b : a; return KEY_DEF_OK.includes(play); };
let phys2log = {};
function rebuildKeymap() {
  phys2log = {};
  const km = keyMap();
  for (const [a, , def, , g] of KEY_ACTIONS) if (g !== 'def') phys2log[km[a]] = def;
  // 다른 키로 옮긴 기본 키는 (다른 동작에 쓰이지 않으면) 아무 동작 안 함
  for (const [a, , def, , g] of KEY_ACTIONS) if (g !== 'def' && km[a] !== def && !(def in phys2log)) phys2log[def] = 'Unbound_' + def;
}
const keyCodeOf = code => phys2log[code] || code;
/** 수비 태클 키: 실제 누른 키(물리 키)로 봄 — 'stand' | 'slide' | null */
const tackleKindOf = phys => { const km = keyMap(); return phys === km.tackleStand ? 'stand' : phys === km.tackleSlide ? 'slide' : null; };
const keyEv = ev => ({ code: keyCodeOf(ev.code), phys: ev.code, key: ev.key, repeat: ev.repeat, target: ev.target, preventDefault: () => ev.preventDefault() });
const keyName = c => ({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: '왼 Shift', ShiftRight: '오른 Shift', ControlLeft: '왼 Ctrl', ControlRight: '오른 Ctrl', AltLeft: '왼 Alt', AltRight: '오른 Alt', Space: 'Space', Enter: 'Enter', Tab: 'Tab', Escape: 'Esc', Backspace: '←Backspace', CapsLock: 'Caps Lock', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`' }[c] || String(c).replace(/^Key|^Digit/, '').replace(/^Numpad/, '숫자패드 '));
/** 기본 키 이름(게임 코드가 보는 키) → 지금 실제로 누를 키 이름. 동작 id를 줘도 됨 */
function keyDisp(codeOrAction) {
  const km = keyMap();
  if (km[codeOrAction]) return keyName(km[codeOrAction]);
  const a = KEY_ACTIONS.find(x => x[2] === codeOrAction && x[4] !== 'def');
  return keyName(a ? km[a[0]] : codeOrAction);
}
// 안내 글(가이드 · 튜토리얼 · 힌트)의 키 이름을 바뀐 키로: <kbd>D</kbd> · <b>D</b> · <kbd data-ka="tackleStand">S</kbd>
const KEY_DISP_DEF = { '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight', Shift: 'ShiftLeft', Space: 'Space', Enter: 'Enter', Tab: 'Tab' };
for (const [, , def] of KEY_ACTIONS) if (/^Key/.test(def)) KEY_DISP_DEF[def.slice(3)] = def;
function keyRelabel(html) {
  return String(html).replace(/<(kbd|b)( data-ka="(\w+)")?>([^<]{1,6})<\/\1>/g, (m, tag, at, act, txt) => {
    if (act) return `<${tag}${at}>${keyDisp(act)}</${tag}>`;
    const code = KEY_DISP_DEF[txt];
    return code ? `<${tag}>${keyDisp(code)}</${tag}>` : m;
  });
}
/** 화면 안 안내(가이드 등)를 바뀐 키로 다시 씀 — 원본은 data-keysrc에 둠 */
function relabelKeysIn(el) {
  if (!el) return;
  if (el.dataset.keysrc == null) el.dataset.keysrc = el.innerHTML;
  el.innerHTML = keyRelabel(el.dataset.keysrc);
}
function relabelAllKeys() { relabelKeysIn($('guide')?.querySelector('.g-ctl')); relabelKeysIn($('pshot')?.querySelector('.ps-label')); }
// 설정 화면: 지금 실제로 눌려 있는 키 표시 (키보드가 동시에 몇 개까지 읽는지 확인용) · 키 바꾸기
const heldPhys = new Set();
let keyCapture = null, keyAsk = null; // keyAsk = 겹침 확인 중 { a, code, others }
function showHeld() { const el = $('set-held'); if (el) el.textContent = heldPhys.size ? [...heldPhys].map(keyName).join(' + ') : '없음'; }
function keySetAndSave(km) { settings.keymap = km; saveSettings(); rebuildKeymap(); relabelAllKeys(); }
/** 키 바꾸기 적용: 겹치는 동작은 지금 키와 서로 바꿈 */
function keyApply(a, code) {
  const km0 = keyMap(), km = { ...km0 }, old = km[a];
  for (const b of Object.keys(km)) if (b !== a && km[b] === code && !keyShareOk(a, b)) km[b] = old;
  km[a] = code;
  // 수비 태클 키가 같이 쓰던 공격 키가 옮겨져 겹치게 되면 태클 키도 그 공격 키를 따라감 (예: 슛을 옮기면 슬라이딩도 같이)
  const clash = d => Object.keys(km).some(x => x !== d && km[x] === km[d] && !keyShareOk(d, x));
  for (const [d, , , , g] of KEY_ACTIONS) if (g === 'def' && d !== a && clash(d)) {
    const partner = Object.keys(km0).find(x => keyGroupOf(x) !== 'def' && km0[x] === km0[d] && km[x] !== km0[x]);
    if (partner && keyShareOk(d, partner)) km[d] = km[partner];
  }
  keySetAndSave(km);
}
window.addEventListener('keydown', ev => {
  heldPhys.add(ev.code); showHeld();
  if (!keyCapture) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  const a = keyCapture; keyCapture = null;
  if (ev.code === 'Escape') { renderKeySettings(); return; }
  if (KEY_FIXED_CODES.includes(ev.code)) { renderKeySettings(`${keyName(ev.code)}는 고정 키라서 쓸 수 없어요`); return; }
  const km = keyMap();
  if (km[a] === ev.code) { renderKeySettings(); return; }
  const others = Object.keys(km).filter(b => b !== a && km[b] === ev.code && !keyShareOk(a, b));
  const hard = keyGroupOf(a) === 'def' ? others.filter(b => keyGroupOf(b) !== 'def') : [];
  if (hard.length) { renderKeySettings(`태클 키는 「${hard.map(keyLabelOf).join('」 · 「')}」 키와 같이 쓸 수 없어요 (슛 · 짧은 패스 · 로빙 · 스루 키와는 같이 쓸 수 있어요)`); return; }
  if (others.length) { keyAsk = { a, code: ev.code, others }; renderKeySettings(); return; } // 겹침 → 확인 받고 바꿈
  keyApply(a, ev.code); renderKeySettings();
}, true);
window.addEventListener('keyup', ev => { heldPhys.delete(ev.code); showHeld(); }, true);
window.addEventListener('blur', () => { heldPhys.clear(); showHeld(); });
const keyLabelOf = a => KEY_ACTIONS.find(x => x[0] === a)?.[1] || a;
function renderKeySettings(msg) {
  const box = $('set-keys');
  if (!box) return;
  const km = keyMap();
  // 저장된 값에 겹침이 남아 있으면 (예전 설정 등) 표시
  const dup = new Set(); for (const a in km) for (const b in km) if (a < b && km[a] === km[b] && !keyShareOk(a, b)) { dup.add(a); dup.add(b); }
  box.innerHTML = KEY_ACTIONS.map(([a, label, , note]) => `<div class="sk-row${dup.has(a) ? ' dup' : ''}"${note ? ` title="${note}"` : ''}><span>${label}${note ? `<small>${note}</small>` : ''}</span><button type="button" class="sk-btn${keyCapture === a ? ' wait' : ''}" data-a="${a}">${keyCapture === a ? '키를 누르세요' : keyName(km[a])}</button></div>`).join('')
    + KEY_FIXED.map(([c, note]) => `<div class="sk-row fixed" title="${note}"><span>${note}</span><button type="button" class="sk-btn" disabled>${keyName(c)} 🔒</button></div>`).join('');
  const m = $('set-keymsg');
  if (!m) return;
  if (keyAsk) {
    const { a, code, others } = keyAsk;
    m.innerHTML = `<div class="sk-ask">⚠ <b>${keyName(code)}</b>는 이미 「${others.map(keyLabelOf).join('」 · 「')}」에 쓰고 있어요. 바꾸면 「${others.map(keyLabelOf).join('」 · 「')}」은(는) 「${keyLabelOf(a)}」의 지금 키 <b>${keyName(km[a])}</b>로 바뀌어요.
      <span class="sk-ask-btns"><button type="button" class="btn" id="sk-yes">서로 바꾸기</button><button type="button" class="btn ghost" id="sk-no">취소</button></span></div>`;
    $('sk-yes').onclick = () => { const k = keyAsk; keyAsk = null; keyApply(k.a, k.code); renderKeySettings(`「${keyLabelOf(k.a)}」 = ${keyName(k.code)}`); };
    $('sk-no').onclick = () => { keyAsk = null; renderKeySettings(); };
  } else m.textContent = msg || (dup.size ? '⚠ 빨간 줄은 한 키가 두 기능에 겹쳐 있어요 — 둘 중 하나를 바꿔 주세요' : '');
}
$('set-keys')?.addEventListener('click', e => { const b = e.target.closest('.sk-btn'); if (!b || b.disabled) return; keyAsk = null; keyCapture = b.dataset.a; renderKeySettings(); b.blur(); });
$('btn-keys-reset')?.addEventListener('click', () => { keyAsk = null; keyCapture = null; keySetAndSave({}); renderKeySettings('기본값으로 되돌렸어요'); });

window.addEventListener('keydown', ev => {
  const e = keyEv(ev);
  if (e.target && e.target.tagName === 'INPUT') return; // 아이디·구단 이름 입력 중
  if (phase === 'menu' && e.code === 'KeyM' && !e.repeat) devTap();
  if (e.code === 'Escape') { for (const id of ['fkpick', 'pmenu', 'pinfo', 'redist', 'result-pop', 'buy-pop']) { const m = $(id); if (m?.classList.contains('show')) { m.classList.remove('show'); if (id === 'buy-pop') shopBuy = null; return; } } } // 상점 구매 창도 Esc로 닫힘 (= 취소, 점검 때 고침)
  if (phase === 'intro') { showLogin(); return; }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Space'].includes(e.code) || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Space'].includes(e.phys)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Escape' && $('guide')?.classList.contains('show')) { $('guide').classList.remove('show'); return; }
  if (e.code === 'Escape' && $('settings')?.classList.contains('show')) { $('settings').classList.remove('show'); return; }
  if (paused) {
    if (e.code === 'Escape') {
      if ($('pause-confirm').style.display === 'block') { $('pause-main').style.display = 'block'; $('pause-confirm').style.display = 'none'; }
      else setPaused(false);
    }
    return; // 일시정지 중엔 다른 키 무시
  }
  if (phase === 'pen_order') { penOrderKey(e.code); return; }
  if (phase === 'sp_intro') { if (e.code === 'Space' || e.code === 'Enter') endSpIntro(); else if (e.code === 'Escape' && canPause()) setPaused(true); return; }
  if (phase === 'prematch') { if (e.code === 'Space') preNext(); else if (e.code === 'Enter') endPreMatch(); else if (e.code === 'Escape' && canPause()) setPaused(true); return; }
  if (e.code === 'Escape' && canPause()) { setPaused(true); return; }
  keys[e.code] = true;

  if (e.code === 'Space' || e.code === 'Enter') {
    if (inMenus()) return;
    if (e.code !== 'Space') return;
    if (phase === 'replay' && replay?.kind === 'save') { finishSaveReplay(); return; }
    if (phase === 'replay' && replay?.kind === 'pen') { finishPenReplay(); return; }
    if (phase === 'pen_celebrate') { finishPenCelebration(); return; }
    if (phase === 'setpiece' && setpiece?.cut) { endPenCut(); return; }
    if ((phase === 'replay' || phase === 'goal_pause') && !inPens) { finishGoalSequence(); return; }
    if (phase === 'kickoff') startKickoff();
    else if (phase === 'halftime') {
      if (half === 1) startSecondHalf();
      else if (half === 3) startEtSecond();
    } else if (phase === 'et_offer') startExtraTime();
    else if (phase === 'ended') { if (apcOpp?.kind === 'league') openLeagueSelect(); else if (apcOpp) openApc(); else showTitleMenu(); }
    return;
  }
  if (e.code === 'Escape' && $('guide')?.classList.contains('show')) {
    $('guide').classList.remove('show');
    return;
  }
  if (inMenus()) return;
  if (e.code === 'KeyN' && !inMenus()) {
    showAllTags = !showAllTags;
    showMsg(showAllTags ? '이름표: 전체 선수 표시' : '이름표: 조작 선수만', 1000);
    return;
  }
  if (e.code === 'F3') {
    e.preventDefault();
    aiDebug = !aiDebug;
    const box = $('ai-debug');
    if (box) box.style.display = aiDebug ? 'block' : 'none';
    return;
  }
  if (phase !== 'play' && phase !== 'setpiece') return;

  if (phase === 'setpiece' && setpiece?.teamBlue && (setpiece.type === 'freekick' || setpiece.type === 'corner')) {
    if (e.code === 'KeyC') { setKickIdx = (setKickIdx + 1) % SET_KICKS.length; return; }
    if (e.code === 'Tab') { changeKicker(); return; }
  }
  if (e.code === 'Tab' && !ctMode) manualSwitch();

  if (e.code === 'KeyD' && userGkInPens()) { if (!setpiece?.cut) userGkDive(); return; }
  // 파워 슛: 게이지가 도는 중에 D를 다시 누르는 타이밍
  if (e.code === 'KeyD' && pshot) { if (pshot.released && !e.repeat) firePowerShot(); return; } // 처음 D를 뗀 뒤 D 한 번 더 = 슛 (누르고 있는 동안 = 높이)
  if (e.code === 'KeyS' && pshot) { pshot = null; return; } // S = 취소
  // 파워 슛 시작: F를 누른 채 D → 게이지 시작. 이때 바라보던 방향으로 몸 방향 고정
  if (e.code === 'KeyD' && keys.KeyF && phase === 'play' && !charge.action) {
    const p = getActive();
    if (p && !p.sentOff && (ball.owner === p || shotBufferable(p))) {
      const [fx, fz] = norm2(p.faceX || (p.isBlue ? 1 : -1), p.faceZ || 0);
      pshot = { t: 0, p, fx, fz, hold: 0, released: false };
      return;
    }
  }
  // 수비 중: S = 스탠딩 태클 · D = 슬라이딩 태클
  const tkKind = tackleKindOf(e.phys); // 수비 태클은 따로 정한 키 (기본 S · D)
  if (phase === 'play' && tkKind && !keys.KeyF) {
    const p = getActive();
    const mine = ball.owner === p || ball.holdByGk === p;
    const receiving = pendingReceiver === p && !ball.owner;
    const aerial = !ball.owner && ball.y > 0.9;
    const ourLoose = shotBufferable(p); // 우리 공을 받으러 가는 중: S · D = 다이렉트 패스 · 슛 선입력
    if (p && !mine && !receiving && !aerial && !ourLoose && !(ball.owner && ball.owner.isBlue)) { if (startTackle(p, tkKind)) return; }
  }
  // Shift = 치고 달리기 (스프린트는 E만)
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat && phase === 'play' && !charge.action && !pshot) { knockOn(getActive()); return; }
  if (CHARGE_KEYS[e.code] && !charge.action && !setpiece?.cut) {
    const p = getActive();
    const can = (ball.owner === p || ball.holdByGk === p) ||
      (phase === 'setpiece' && setpiece && setpiece.taker === p);
    // 선입력: 공이 아직 발에 없거나(받는 중 · 굴러오는 우리 공) 직전 킥 직후여도 슛 · 패스를 미리 눌러 둘 수 있음 → 공을 잡는 순간 바로 (다이렉트)
    const shotKey = phase === 'play' && p && !p.sentOff && ball.holdByGk !== p && (ball.owner === p || shotBufferable(p));
    if ((can && kickCooldown <= 0 && !p.sentOff) || shotKey) {
      if (phase === 'setpiece' && setpiece) {
        if (setpiece.type === 'throw' && e.code !== 'KeyS' && e.code !== 'KeyA') return;
        if (setpiece.type === 'kickoff' && e.code === 'KeyD') return;
        if (setpiece.type === 'penalty' && e.code !== 'KeyD') return;
      }
      charge.action = CHARGE_KEYS[e.code];
      if (charge.action === 'shoot' && keys.KeyZ && !zUsed && phase === 'play') charge.action = 'finesse'; // Z+D 감아차기 (긴 패스에 쓴 Z는 다시 눌러야 함)
      const fkP = fkPassInPlay(); // 프리킥 패스 = 인플레이 패스 (Z+S · Q+W도 같게)
      if (charge.action === 'ground' && keys.KeyZ && (phase === 'play' || fkP)) { charge.action = 'long'; zUsed = true; } // Z+S 긴 패스 → 이 Z는 '사용됨'
      if (charge.action === 'through' && keys.KeyQ && (phase === 'play' || fkP)) charge.action = 'lobThrough'; // Q+W 로빙 스루
      charge.power = 0;
      if ((charge.action === 'through' || charge.action === 'lobThrough') && ((phase === 'play' && ball.owner === p) || (fkP && setpiece.taker === p))) (fkP ? withFkDir(() => startPreRun(p, charge.action)) : startPreRun(p, charge.action));
    }
  }
});
window.addEventListener('keyup', ev => {
  const e = keyEv(ev);
  keys[e.code] = false;
  if (e.code === 'KeyZ') zUsed = false; // Z를 떼면 다시 감아차기에 쓸 수 있음
  if (e.code === 'KeyD' && pshot && !pshot.lobby) pshot.released = true; // 파워슛: 처음 D를 뗌 → 높이 확정
  if (charge.action && e.code === (ACTION_KEY[charge.action] || Object.keys(CHARGE_KEYS).find(c => CHARGE_KEYS[c] === charge.action))) {
    releaseAction(charge.action, charge.power);
    charge.action = null;
    charge.power = 0;
  }
});
// 창 포커스를 잃으면 눌린 키가 '눌린 채로' 남는 버그 방지
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  charge.action = null;
  charge.power = 0;
});
window.addEventListener('resize', () => applyAspect());

function getInputDir() {
  if (inputDirOverride) return inputDirOverride;
  let dx = 0, dz = 0;
  if (keys.ArrowLeft) dx -= 1;
  if (keys.ArrowRight) dx += 1;
  if (keys.ArrowUp) dz -= 1;
  if (keys.ArrowDown) dz += 1;
  // 후반: 카메라가 반대편이므로 화면 기준 방향 = 경기장 좌표 반대
  if (phase === 'play' || (phase === 'setpiece' && !(setpiece && ['corner', 'freekick', 'penalty'].includes(setpiece.type)))) { const cs = camSideNow(); dx *= cs; dz *= cs; }
  return norm2(dx, dz);
}

function turnToward(px, pz, tx, tz, rate) {
  let cur = Math.atan2(px || 0, pz || 1);
  const target = Math.atan2(tx, tz);
  let diff = target - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  cur += diff * clamp(rate, 0, 1);
  return [Math.sin(cur), Math.cos(cur)];
}

function refreshSetAim(teamBlue, from) {
  const gx = (teamBlue ? 1 : -1) * (FIELD_W / 2);
  const [bx, bz] = norm2(gx - from.x, 0 - from.z);
  const c = Math.cos(setAimYaw);
  const s = Math.sin(setAimYaw);
  setAimX = bx * c - bz * s;
  setAimZ = bx * s + bz * c;
}

function pointSetAimAtGoal(teamBlue, from) {
  setAimYaw = 0;
  refreshSetAim(teamBlue, from);
}

function manualSwitch() {
  const cur = getActive();
  if (ball.owner === cur || ball.holdByGk === cur) return; // 공 가진 선수는 교체 불가
  if (ball.holdByGk?.isBlue && ball.holdByGk !== cur) {
    setActive(ball.holdByGk);
    return;
  }
  let best = null, bestD = Infinity;
  for (const p of teamA) {
    if (p.role === 'GK' || p === cur || p.sentOff) continue;
    const d = dist2(p, ball);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) setActive(best);
}

function nearestTeammate(from, team = teamA) {
  let best = null, bestD = Infinity;
  for (const p of team) {
    if (p === from || p.role === 'GK' || p.sentOff) continue;
    const d = dist2(from, p);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

/** 스루패스 목표: 받는 선수 '앞의 빈 공간'. 선수가 전력으로 뛰어 도착하는 시간에 공도 도착하게 */
/** 스루패스 목표 = 받는 선수 '앞의 빈 공간'.
 *  · 수비 라인이 앞에 있으면 그 뒤 공간으로 찌른다
 *  · 앞/대각선 여러 방향 중 상대가 가장 늦게 닿는 곳을 고른다
 *  · 공은 선수가 그 공간에 뛰어 들어가는 시간에 맞춰 도착한다 */
// ===================== 스루패스 설정값 (숫자는 여기서 바꾸면 됨) =====================
const THROUGH = {
  gapMin: 3,        // 이보다 좁은 수비수 사이 틈은 피함(m)
  beyondMin: 4,     // 수비 라인 뒤로 보내는 거리: 게이지 약하게(m)
  beyondMax: 8,     // 〃 게이지 세게(m)
  laneClear: 1.5,   // 패스 길에서 수비수가 이보다 가까우면 막히기 쉬운 길로 봄(m)
  scan: 14,         // 받을 선수 옆으로 몇 m까지 틈을 찾아볼지
  preRunT: 120,     // W를 누른 뒤 받을 선수가 미리 침투하는 최대 시간(프레임)
};
/** 스루패스 목표: 상대 수비 라인의 빈 틈을 지나 받을 선수가 도착할 앞 공간
 *  틈 넓이 · 패스 길이 막혔는지 · 받을 선수가 수비보다 먼저 닿는지 · 방향키를 함께 따져 가장 좋은 곳 */
function throughGap(from, t, power = 0.5, inputDir = null, lofted = false) {
  const atk = from.isBlue ? 1 : -1;
  const goalX = atk * FIELD_W / 2;
  const line = offsideLineX(from.isBlue);
  const opps = fieldPlayers(from.isBlue ? teamB : teamA);
  const defs = opps.filter(o => o.role !== 'GK');
  const lineDefs = defs.filter(o => Math.abs(o.x - line) < 7 || ((o.x - t.x) * atk > -1 && (o.x - t.x) * atk < 16));
  const beyond = lerp(THROUGH.beyondMin, THROUGH.beyondMax, clamp(power, 0, 1));
  let bx = atk > 0 ? Math.max(line + beyond, t.x + 5) : Math.min(line - beyond, t.x - 5);
  bx = atk > 0 ? Math.min(bx, goalX - 7) : Math.max(bx, goalX + 7); // 키퍼 품으로 바로 가지 않게
  const runSpd = SPRINT * 0.9 * statMul(t, 'speed') * sprintMult(t);
  const sx = phase === 'setpiece' ? ball.x : from.x, sz = phase === 'setpiece' ? ball.z : from.z;
  let best = null;
  for (let dz = -THROUGH.scan; dz <= THROUGH.scan; dz += 1) {
    const z = clamp(t.z + dz, -FIELD_H / 2 + 3, FIELD_H / 2 - 3);
    const x = clamp(bx, -FIELD_W / 2 + 3, FIELD_W / 2 - 3);
    // 수비 라인에서 양옆으로 가장 가까운 수비수까지 = 틈
    let left = 15, right = 15;
    for (const d of lineDefs) { const g = d.z - z; if (g >= 0) right = Math.min(right, g); else left = Math.min(left, -g); }
    const gap = left + right, half = Math.min(left, right);
    // 땅볼 패스 길: 패스하는 선수 → 목표 사이에 수비수가 얼마나 가까운가
    let lane = 99;
    if (!lofted) for (const d of defs) lane = Math.min(lane, segPointDist(d.x, d.z, sx, sz, x, z));
    const runFrames = Math.hypot(x - t.x, z - t.z) / runSpd;
    let oppT = Infinity;
    for (const o of opps) {
      const os = (o.role === 'GK' ? SPRINT * 0.6 : SPRINT * 0.85) * statMul(o, 'speed');
      oppT = Math.min(oppT, Math.max(0, Math.hypot(o.x - x, o.z - z) - 1) / os);
    }
    let sc = Math.min(gap, 12) * 1.2 + (half >= THROUGH.gapMin / 2 ? 8 : -12);
    if (left >= 15 || right >= 15) sc -= 7;             // 수비수 사이가 아니라 라인 바깥쪽이면 감점 (사이 틈 우선)
    if (!lofted) sc += lane >= THROUGH.laneClear ? 6 : (lane - THROUGH.laneClear) * 12; // 막히기 쉬운 길은 크게 감점
    sc += clamp(oppT - runFrames, -30, 30) * 0.6;      // 받을 선수가 먼저 닿는 곳
    sc -= Math.abs(dz) * 0.7;                          // 너무 옆으로 꺾이는 침투는 감점
    if (inputDir && (inputDir[0] || inputDir[1])) { const [ux, uz] = norm2(x - t.x, z - t.z); sc += (ux * inputDir[0] + uz * inputDir[1]) * 10; }
    { const h = Math.sin(x * 12.9898 + z * 78.233 + from.num * 3.17) * 43758.5453; sc += (h - Math.floor(h) - 0.5) * 2 * Math.max(0, 1.1 - statMul(from, 'vision')) * STAT_FX.vision * 14; } // 시야: 낮으면 좋은 틈을 덜 정확히 고름 (같은 자리면 같은 판단)
    if (!best || sc > best.score) best = { x, z, runFrames, oppT, score: sc, gap, lane };
  }
  return best;
}
/** W를 누르는 순간: 받을 동료를 미리 골라 수비 틈 쪽으로 뛰게 함 (오프사이드가 안 되게 라인 바로 앞까지) */
function startPreRun(p, kind) {
  const { dir, input } = passDir(p, true);
  const t = selectPassTarget(p, kind, dir, input);
  if (!t || t.role === 'GK') return;
  const atk = p.isBlue ? 1 : -1, line = offsideLineX(p.isBlue);
  const g = throughGap(p, t, 0.5, input ? dir : null, kind === 'lobThrough');
  const x = atk > 0 ? Math.min(line - 0.6, Math.max(t.x, line - 6)) : Math.max(line + 0.6, Math.min(t.x, line + 6));
  t.preRun = { x, z: lerp(t.z, g.z, 0.8), ttl: THROUGH.preRunT };
}
/** 스루패스(W) 목표점 — throughGap 결과 */
function throughLeadPoint(from, t, power, inputDir = [0, 0]) {
  return throughGap(from, t, power, inputDir, false);
}

/** 스로인 받을 동료: 던질 수 있는 거리 안에서 고름 */
function findThrowTarget(from, maxD) {
  const [dirX, dirZ] = from.isBlue ? getInputDir() : [0, 0];
  let best = null, bestS = -Infinity;
  for (const t of matesOf(from)) {
    if (t === from || t.role === 'GK') continue;
    const d = dist2(from, t);
    if (d < 3 || d > maxD + 14) continue;
    let s = -Math.abs(d - maxD * 0.6) * (d > maxD ? 1.6 : 1) + Math.min(nearestOppDist(t.x, t.z, from.isBlue), 6) * 1.5;
    if (dirX || dirZ) {
      const [tx, tz] = norm2(t.x - from.x, t.z - from.z);
      s += (tx * dirX + tz * dirZ) * 20;
    }
    if (s > bestS) { bestS = s; best = t; }
  }
  return best;
}

/** 스로인: 손으로 던지므로 짧고 낮게 */
function throwIn(p, t, long, power = 0.5) {
  const maxD = long ? 15 : 10;
  let tx, tz;
  // 받는 선수 발 앞 (살짝 앞쪽)으로 부드럽게
  if (t) { tx = t.x + (t.faceX || 0) * 0.5; tz = t.z + (t.faceZ || 0) * 0.5; }
  else { tx = ball.x + (p.isBlue ? 1 : -1) * 6; tz = ball.z - Math.sign(ball.z) * 4; }
  // 옆(터치라인 방향)으로 던져도 공이 라인 밖에 머물며 바로 아웃되지 않게: 항상 경기장 안쪽으로 최소 2.5m
  const side = Math.sign(ball.z) || 1;
  const inner = FIELD_H / 2 - 2.5;
  if (side * tz > inner) tz = side * inner;
  let d = Math.hypot(tx - ball.x, tz - ball.z);
  if (d > maxD) { const k = maxD / d; tx = ball.x + (tx - ball.x) * k; tz = ball.z + (tz - ball.z) * k; d = maxD; }
  if (side * tz > inner) tz = side * inner;
  // 손을 떠나는 위치는 터치라인 바로 위 (라인 밖 0.2m에서 출발하면 옆으로 던질 때 그대로 아웃 판정)
  ball.z = side * (FIELD_H / 2);
  d = Math.hypot(tx - ball.x, tz - ball.z);
  // 천천히: 체공을 길게, 받는 선수 무릎 높이(0.45m)로 도착 → 바로 트래핑
  const T = clamp(14 + d * 1.3, 18, 36);
  const vy = (0.6 - 2.0 + GRAVITY * T * (T - 1) / 2) / T + 0.06;
  const spd = airSpdFor(Math.max(0.15, d), vy - 0.06, Math.round(T), Math.max(0.15, d) * (1 - AIR_DRAG) / (1 - Math.pow(AIR_DRAG, T))); // T 프레임 뒤 d m (실제 물리)
  kickFrom(p, spd, tx, tz, { vy: vy - 0.06 });
  stats.passes[p.isBlue ? 0 : 1]++;
  if (t) {
    t.expectPass = 80;
    t.lobLand = { x: tx, z: tz, ttl: Math.ceil(T + 20) }; // 낙하 지점에서 기다림
    ball.throwTo = t; ball.throwTtl = Math.ceil(T + 6); // 날아가는 동안 상대는 못 끊음
  }
}

/** 오프사이드: 패스 순간 리시버가 상대 진영에서 공·두 번째 마지막 수비수보다 골에 가까우면 */
function isOffsideAtPass(passer, receiver) {
  if (devFlags.noOffside) return false;
  if (!passer || !receiver || passer.role === 'GK') return false;
  const attackBlue = passer.isBlue;
  const opp = attackBlue ? teamB : teamA;
  if (attackBlue && receiver.x <= 0) return false;
  if (!attackBlue && receiver.x >= 0) return false;
  const byGoal = [...fieldPlayers(opp)].sort((a, b) => attackBlue ? b.x - a.x : a.x - b.x);
  const secondLast = byGoal[1] || byGoal[0];
  if (!secondLast) return false;
  if (attackBlue) return receiver.x > ball.x + 0.5 && receiver.x > secondLast.x + 0.35;
  return receiver.x < ball.x - 0.5 && receiver.x < secondLast.x - 0.35;
}

function callOffside(passer, receiver) {
  showMsg('오프사이드!', 1400);
  // 간접 프리킥: 오프사이드 위치에서 수비팀 재개
  beginSetpiece('freekick', !passer.isBlue, receiver.x, receiver.z, { indirect: true });
}
