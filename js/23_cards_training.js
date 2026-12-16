// APEX FOOTBALL — 23_cards_training.js
// FC식 능력치 34종 · 선수 카드 · 훈련 · 특훈 · 강화
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== FC식 능력치 34종 (화면 표시 · 훈련 · 특훈 기준) =====
const FO_STATS = [
  ['sprint', '속력'], ['accel', '가속력'], ['finishing', '골 결정력'], ['shotPower', '슛 파워'], ['longShots', '중거리 슛'], ['positioning', '위치 선정'], ['volleys', '발리슛'],
  ['penalty', '페널티 킥'], ['shortPass', '짧은 패스'], ['vision', '시야'], ['crossing', '크로스'], ['longPass', '긴 패스'], ['freekick', '프리킥'], ['curve', '커브'],
  ['dribbling', '드리블'], ['ballControl', '볼 컨트롤'], ['agility', '민첩성'], ['balance', '밸런스'], ['reactions', '반응 속도'], ['marking', '대인 수비'], ['standTackle', '태클'],
  ['interceptions', '가로채기'], ['heading', '헤더'], ['slideTackle', '슬라이딩 태클'], ['strength', '몸싸움'], ['stamina', '스태미너'], ['aggression', '적극성'], ['jump', '점프'], ['composure', '침착성'],
  ['gkDiving', 'GK 다이빙'], ['gkHandling', 'GK 핸들링'], ['gkKick', 'GK 킥'], ['gkReflex', 'GK 반응속도'], ['gkPos', 'GK 위치 선정'],
];
const FO_KEYS = FO_STATS.map(s => s[0]);
const FO_LABEL = Object.fromEntries(FO_STATS);
const FO_COLS = [FO_KEYS.slice(0, 7), FO_KEYS.slice(7, 14), FO_KEYS.slice(14, 21), FO_KEYS.slice(21, 29), FO_KEYS.slice(29)];
const GK_FO = new Set(['gkDiving', 'gkHandling', 'gkKick', 'gkReflex', 'gkPos']);
/** 포지션별 오버롤 결정 주요 능력치 */
const POS_KEYS = {
  ST: ['sprint', 'accel', 'finishing', 'shotPower', 'longShots', 'positioning', 'volleys', 'shortPass', 'dribbling', 'ballControl', 'reactions', 'heading', 'strength'],
  CAM: ['sprint', 'accel', 'finishing', 'longShots', 'positioning', 'shortPass', 'vision', 'longPass', 'dribbling', 'ballControl', 'agility', 'reactions'],
  CM: ['finishing', 'longShots', 'positioning', 'shortPass', 'vision', 'longPass', 'dribbling', 'ballControl', 'reactions', 'standTackle', 'interceptions', 'stamina'],
  RW: ['sprint', 'accel', 'finishing', 'longShots', 'positioning', 'shortPass', 'vision', 'crossing', 'dribbling', 'ballControl', 'agility', 'reactions'],
  CDM: ['shortPass', 'vision', 'longPass', 'ballControl', 'reactions', 'marking', 'standTackle', 'interceptions', 'slideTackle', 'strength', 'stamina', 'aggression'],
  RB: ['sprint', 'accel', 'shortPass', 'crossing', 'ballControl', 'reactions', 'marking', 'standTackle', 'interceptions', 'heading', 'slideTackle', 'stamina'],
  CB: ['sprint', 'shortPass', 'ballControl', 'reactions', 'marking', 'standTackle', 'interceptions', 'heading', 'slideTackle', 'strength', 'aggression', 'jump'],
  GK: ['gkDiving', 'gkHandling', 'gkKick', 'gkReflex', 'gkPos', 'reactions'],
};
POS_KEYS.LW = POS_KEYS.RW; POS_KEYS.LB = POS_KEYS.RB; POS_KEYS.LM = POS_KEYS.RW; POS_KEYS.RM = POS_KEYS.RW;
const posKeys = pos => POS_KEYS[pos] || POS_KEYS.CM;
const posOf = r => cardTpl(r).pos; // 선수의 원래 포지션 (훈련 · 특훈 기준)
/** 옛 저장 데이터(게임용 키) → 새 능력치 키 */
const OLD2FO = { speed: 'sprint', pass: 'shortPass', defense: 'standTackle', staminaRegen: 'stamina', reaction: 'gkReflex', gkPositioning: 'gkPos', diving: 'gkDiving', handling: 'gkHandling', gkKicking: 'gkKick' };
function migrateFo(obj) {
  const o = {};
  for (const [k, n] of Object.entries(obj || {})) { const nk = FO_LABEL[k] ? k : OLD2FO[k]; if (nk && n > 0) o[nk] = (o[nk] || 0) + Math.floor(n); }
  return o;
}
/** 34개 능력치 → 경기 계산용 능력치: 34개 모두 그대로(상한 STAT_MAX) + 예전 이름(별칭) 몇 개
 *  · 능력치마다 따로 쓰임 (예: 태클 = 스탠딩 태클만, 슬라이딩 = 슬라이딩 태클만, 헤딩 정확도 = 헤더, 높이 = 점프) */
function gameStats(f0, isGk) {
  const f = {};
  for (const k of FO_KEYS) f[k] = clamp(Math.round(f0[k] ?? STAT_BASE), 1, STAT_MAX);
  const r = (...v) => Math.round(v.reduce((a, b) => a + b, 0) / v.length);
  return {
    ...f,
    speed: f.sprint, staminaRegen: f.stamina,
    pass: r(f.shortPass, f.shortPass, f.longPass), defense: r(f.marking, f.standTackle, f.interceptions, f.slideTackle),
    // 키퍼 반응 = GK 반응속도 70% + 반응 속도 30% · 필드 선수 반응 = 반응 속도
    reaction: isGk ? r(f.gkReflex, f.gkReflex, f.reactions) : f.reactions, gkPositioning: f.gkPos, diving: f.gkDiving, handling: f.gkHandling, gkKicking: f.gkKick,
  };
}
function foGroups(f, isGk) {
  const r = (...k) => Math.round(k.reduce((a, x) => a + f[x], 0) / k.length);
  return isGk
    ? [['다이빙', f.gkDiving], ['핸들링', f.gkHandling], ['킥', f.gkKick], ['반응속도', f.gkReflex], ['스피드', r('sprint', 'accel')], ['위치선정', f.gkPos]]
    : [['스피드', r('sprint', 'accel')], ['슛', r('finishing', 'shotPower', 'longShots', 'positioning', 'volleys', 'penalty')], ['패스', r('shortPass', 'vision', 'crossing', 'longPass', 'freekick', 'curve')],
      ['드리블', r('dribbling', 'ballControl', 'agility', 'balance', 'reactions')], ['수비', r('marking', 'standTackle', 'interceptions', 'heading', 'slideTackle')], ['피지컬', r('strength', 'stamina', 'aggression', 'jump', 'composure')]];
}
/** 선수 i(라인업 자리)의 능력치: 기본 + 훈련 + 특훈 · 오버롤 = 자기 포지션 주요 능력치 평균 */
/** 선수 r의 능력치. slot을 주면 그 자리(포지션)의 주요 능력치로 오버롤 — 능력치 자체는 선수 원래 포지션 기준 */
function rStats(r, slot = null, enhOver = null) { // enhOver: 강화 미리보기 단계 (실제 강화는 안 바뀜)
  ensureRoster();
  const me = cardTpl(r);
  const nat = me.pos;
  const pos = slot?.position || nat;
  const t = userSetup.train?.[r] || emptyTrain();
  const base = me.fo, fo = {};
  const enh = ENH_BONUS[enhOver ? clamp(enhOver, 1, ENH_MAX) : enhLv(t)]; // 강화: 전체 능력치 +
  for (const k of FO_KEYS) fo[k] = Math.min(STAT_MAX, base[k] + (t.bonus?.[k] || 0) + (t.sp?.[k] || 0) + enh); // 한계치 200
  const keys = posKeys(pos);
  const ovr = Math.round(keys.reduce((a, k) => a + fo[k], 0) / keys.length);
  const isGk = pos === 'GK';
  const sl = Object.assign({}, slot || { label: nat, position: nat, role: nat === 'GK' ? 'GK' : '' }, { foot: me.foot, weakFoot: me.weakFoot });
  return { r, tpl: me, slot: sl, isGk, pos, nat, t, base, fo, keys, ovr, enh, o: gameStats(fo, isGk) };
}
function slotStats(i) { return rStats(xiR(i), getFormationSlots(userSetup.formation)[i]); }
const teamOvr = () => Math.round(Array.from({ length: 11 }, (_, i) => slotStats(i).ovr).reduce((a, b) => a + b, 0) / 11);
const spPool = i => (posOf(i) === 'GK' ? posKeys('GK') : FO_KEYS.filter(k => !GK_FO.has(k)));
const statColor = v => (v >= 105 ? '#f97316' : v >= 98 ? '#eab308' : v >= 92 ? '#84cc16' : '#94a3b8');
const lvBadge = t => `<span class="tlv" title="훈련 레벨">${t?.lv || 0}</span>`;
/** FC식 선수 카드 (오버롤이 얼굴 위에) */
const FACE_CARD = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f5f9"/><stop offset="1" stop-color="#cbd5e1"/></linearGradient></defs><path d="M6 64c2-14 12-20 26-20s24 6 26 20z" fill="#94a3b8"/><path d="M26 40h12v7c0 3-12 3-12 0z" fill="#b6c2d1"/><ellipse cx="32" cy="27" rx="12" ry="14" fill="url(#sk)"/><path d="M19 24c0-10 6-15 13-15s13 5 13 15c-3-5-8-7-13-7s-10 2-13 7z" fill="#475569"/></svg>`);
function fcCard(i, s = slotStats(i), cls = '') {
  i = s.r;
  const ty = cardTypeOf(i); // 카드 종류 (BS · SD · SP) — SD는 같은 틀에 테두리 · 안쪽 판 · 종류 글자색만 다름 · SP는 흰 · 금 · 검정 + 반짝임(spFx)
  return `<div class="fc ${cardCls(ty)}${cls}"><span class="fc-glow"></span>${ty === 'SP' ? SP_FX : ''}${ovrTag(s.ovr)}<span class="fc-pos">${s.slot.label}</span>
    ${cardFace(cardTpl(i))}<span class="fc-no e${enhLv(s.t)}">${enhLv(s.t)}</span>
    <span class="fc-bot"><span class="fc-bs">${ty}</span><span class="fc-nm"${nameFit(pname(i))}>${pname(i)}</span></span></div>`;
}

// ----- 상점 -----
function openShop() {
  ensureInv();
  phase = 'shop';
  showMenuPanel('shop');
  renderShop();
}

// ----- 내 아이템 -----
function openItems() {
  ensureInv();
  phase = 'items';
  showMenuPanel('items');
  renderItems();
}
function rollTable(table) { let r = Math.random(), acc = 0; for (const [v, p] of table) { acc += p; if (r < acc) return v; } return table[table.length - 1][0]; }
function renderItems() {
  const el = $('items-body');
  if (!el) return;
  const v = ensureInv();
  // 가진 아이템만 표시
  const box = (id, name) => v[id] > 0 ? `<div class="it-card it-box"><div class="it-art">${ITEM_ART[id]}</div><div class="sc-name">${name}</div><div class="sc-own">${v[id].toLocaleString()}개</div>
    <div class="it-btns"><button type="button" class="btn" data-open="${id}" data-n="1">열기</button><button type="button" class="btn ghost" data-open="${id}" data-n="999" ${v[id] > 1 ? '' : 'disabled'}>모두 열기</button></div></div>` : '';
  const card = (art, name, n) => n > 0 ? `<div class="it-card it-c"><div class="it-art">${art}</div>${name ? `<div class="sc-name">${name}</div>` : ''}<div class="sc-own">× ${n.toLocaleString()}</div></div>` : '';
  const sec = (title, cls, html) => html.trim() ? `<div class="it-sec">${title}</div><div class="it-grid ${cls}">${html}</div>` : '';
  const html = sec('상자', '', `${box('trainBox', '훈련박스')}${box('breakBox', '훈련돌파박스')}${box('enhBox', '강화 박스')}${box('bsPack', 'BS 랜덤 선수팩')}${box('sdPack', 'SD 랜덤 선수팩')}${box('mixPack', 'SD · PC · SP 랜덤 선수팩')}${box('spPack', 'SP 스페셜 선수팩')}`)
    + sec('훈련 재료', 'g7', EXP_CARDS.map(e => card(expCardArt(e), '', v.exp[e] || 0)).join('') + card(ITEM_ART.breakTk, '', v.breakTk) + card(ITEM_ART.redistTk, '', v.redist) + card(ITEM_ART.spTkCard, '', v.spTk))
    + sec('강화 카드', 'g7', Array.from({ length: ENH_CARD_MAX }, (_, k) => k + 1).map(l => card(enhCardArt(l), '', v.enhCard[l] || 0)).join(''))
    + sec('한계 돌파 카드', 'g7', LB_CARD_EXPS.map(e => card(lbCardArt(e), '', v.lbCard[e] || 0)).join(''))
    + sec('보관함', '', v.storeTk > 0 ? `<div class="it-card it-box"><div class="it-art">${ITEM_ART.storeTk}</div><div class="sc-name">보관함 확장권</div><div class="sc-own">${v.storeTk.toLocaleString()}개 · 지금 최대 ${storeMax()}명</div>
      <div class="it-btns"><button type="button" class="btn" id="it-store-use" ${storeMax() >= STORE.max ? 'disabled' : ''}>사용 (+${STORE.step}명)</button></div></div>` : '');
  el.innerHTML = html || '<div class="it-empty">가진 아이템이 없어요 — 상점에서 상자를 사거나 경기 · 구단 레벨 보상으로 받을 수 있어요</div>';
  el.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openBox(b.dataset.open, Number(b.dataset.n))));
  $('it-store-use')?.addEventListener('click', () => {
    if (!(v.storeTk > 0) || storeMax() >= STORE.max) return;
    v.storeTk--; userSetup.storeMax = storeMax() + STORE.step;
    saveSetup(); renderItems();
    toast(`🗄 보관함 최대 인원 ${userSetup.storeMax}명`);
  });
}
function showResult(title, lines) {
  const el = $('result-pop');
  if (!el) return;
  el.innerHTML = `<div class="rp-box glass"><div class="rp-h">${escapeHtml(title)}</div>${lines.map(l => `<div class="rp-l">${escapeHtml(l)}</div>`).join('')}<button type="button" class="btn" id="rp-ok">확인</button></div>`;
  el.classList.add('show');
  $('rp-ok')?.addEventListener('click', () => el.classList.remove('show'));
}

// ----- 선수 훈련 · 훈련 돌파 -----
let trainUi = { tab: 'train', sel: 0, sort: 'group', pick: { 100: 0, 250: 0, 500: 0, 1000: 0 } };
// 선수 관리 목록 정렬: 기본(선발 · 교체 · 후보 · 보관함[오버롤순]) · 오버롤순 · 포지션별
const TR_SORTS = [['group', '기본'], ['ovr', '오버롤'], ['pos', '포지션']];
const POS_SORT = ['GK', 'CB', 'LB', 'LWB', 'RB', 'RWB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'CF', 'ST'];
function trSorted(rs) {
  const ovrOf = r => statsOf(r).ovr;
  if (trainUi.sort === 'ovr') return rs.map(r => [r, ovrOf(r)]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(x => x[0]);
  if (trainUi.sort === 'pos') return rs.map(r => [r, POS_SORT.indexOf(posOf(r)), ovrOf(r)]).sort((a, b) => a[1] - b[1] || b[2] - a[2]).map(x => x[0]);
  // 기본: 라인업 순서 그대로, 보관함만 오버롤순
  const sq = rs.filter(r => inSquad(r)), st = rs.filter(r => !inSquad(r)).map(r => [r, rStats(r).ovr]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  return [...sq, ...st];
}
function openTraining(tab, sel) {
  ensureInv();
  if (tab) trainUi.tab = tab;
  if (sel != null) trainUi.sel = sel;
  trainUi.stick = sel != null ? sel : null; trainUi.retab = sel == null;
  spUi = { k: null, res: null };
  enhUi.slots = [];
  lbUi = { dup: [], lbc: {} };
  phase = 'training';
  trainUi.pick = { 100: 0, 250: 0, 500: 0, 1000: 0 };
  showMenuPanel('train');
  renderTraining();
}
function pickedExp() { return EXP_CARDS.reduce((a, e) => a + e * (trainUi.pick[e] || 0), 0); }
/** 고른 EXP로 몇 레벨까지 오르는지 · 드는 코인 */
function trainPreview(t, addExp) {
  let lv = t.lv, exp = t.exp + addExp, coin = 0;
  const max = trainMax(t);
  while (lv < max) {
    const need = trainNeed(lv + 1);
    if (exp < need.exp) break;
    exp -= need.exp; coin += need.coin; lv++;
  }
  return { lv, exp, coin, max };
}
function renderTraining() {
  const el = $('train-body');
  if (!el) return;
  const v = ensureInv();
  const slots = getFormationSlots(userSetup.formation);
  animNum($('train-coin'), userSetup.coins || 0);
  document.querySelectorAll('#menu-train .tr-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === trainUi.tab));
  if (!(trainUi.sel >= 0 && trainUi.sel < ensureRoster().length)) trainUi.sel = 0;
  const grpName = { xi: '선발', subs: '교체', res: '후보', store: '보관함' };
  // 이 탭에서 쓸 수 있는 선수만 (방금 작업한 선수는 탭을 바꾸기 전까지 남겨 둠)
  // 지금 고른 선수는 작업 뒤 조건이 끝나도 남겨 둠 (탭을 바꿀 때만 다시 고름)
  if (!trainUi.retab && trainUi.sel >= 0) trainUi.stick = trainUi.sel;
  trainUi.retab = false;
  const shown = trSorted(rosterOrder().filter(r => trEligible(trainUi.tab, r) || r === trainUi.stick));
  if (!shown.includes(trainUi.sel)) { trainUi.sel = shown.length ? shown[0] : -1; trainUi.stick = trainUi.sel; }
  // 왼쪽 목록은 데이터 · 탭 · 선택 · 정렬이 바뀔 때만 다시 그림 (카드 고르기 등은 오른쪽만 갱신 → 렉 감소 · 스크롤 유지)
  const listKey = `${dataVer}|${trainUi.tab}|${trainUi.sel}|${trainUi.sort}|${shown.length}`;
  let listFull = null;
  if (el._listKey !== listKey || !el.querySelector('.tr-list')) {
    let lastG = null;
    const list = shown.map(r => {
      const s = statsOf(r), g = placeOf(r).kind;
      const head = trainUi.sort === 'group' && g !== lastG ? `<div class="tr-grp">${grpName[g]}</div>` : '';
      lastG = g;
      return `${head}<button type="button" class="tr-pl ${trainUi.sel === r ? 'on' : ''}" data-i="${r}"><span class="pos">${labelOf(r)}</span><span class="nm">${faceImg('sm', cardTpl(r))}${badgeHtml(cardTypeOf(r))}${pname(r)}</span>${lvBadge(s.t)}<b>${s.ovr}</b></button>`;
    }).join('');
    const hidden = rosterOrder().length - shown.length;
    const sorts = TR_SORTS.map(([k, n]) => `<button type="button" class="tr-sort ${trainUi.sort === k ? 'on' : ''}" data-sort="${k}">${n}</button>`).join('');
    listFull = `<div class="tr-lhead"><span class="tr-lico">${PM_ART[trainUi.tab] || ''}</span><b>${TR_TAB_NAME[trainUi.tab] || ''} 가능 선수</b><small>${shown.length}명${hidden ? ` · 제외 ${hidden}명` : ''}</small></div><div class="tr-sorts">${sorts}</div>${list || '<div class="tr-lempty">해당 선수 없음</div>'}`;
    el._listKey = listKey;
  }
  const put = (mainCls, mainHtml) => {
    if (!el.querySelector('.tr-wrap')) el.innerHTML = '<div class="tr-wrap"><div class="tr-list"></div><div class="tr-main"></div></div>';
    if (listFull != null) { const L = el.querySelector('.tr-list'), st = L.scrollTop; L.innerHTML = listFull; L.scrollTop = st; }
    const M = el.querySelector('.tr-main');
    M.className = `tr-main ${mainCls}`;
    M.innerHTML = `<div class="tr-wm">${PM_ART[trainUi.tab] || ''}</div>${mainHtml}`;
    if (!el._deleg) {
      el._deleg = true;
      el.addEventListener('click', e => {
        const so = e.target.closest('.tr-sort');
        if (so) { trainUi.sort = so.dataset.sort; renderTraining(); return; }
        const b = e.target.closest('.tr-pl');
        if (!b || trainUi.anim) return;
        spUi = { k: null, res: null }; enhUi.slots = []; lbUi = { dup: [], lbc: {} };
        trainUi.sel = Number(b.dataset.i); trainUi.stick = trainUi.sel; trainUi.pick = { 100: 0, 250: 0, 500: 0, 1000: 0 };
        renderTraining();
      });
    }
  };
  if (trainUi.sel < 0) {
    put('', `<div class="tr-none"><div class="tr-none-art">${PM_ART[trainUi.tab] || ''}</div><b>${TR_TAB_NAME[trainUi.tab]}</b><p>${TR_EMPTY[trainUi.tab] || ''}</p></div>`);
    return;
  }
  const s = rStats(trainUi.sel);
  const t = s.t;
  const home = colorById(userSetup.colorId || 'blue');
  const card = fcCard(trainUi.sel, s);
  let main = '';
  if (trainUi.tab === 'train') {
    const add = pickedExp();
    const pv = trainPreview(t, add);
    const need = t.lv < trainMax(t) ? trainNeed(t.lv + 1) : null;
    const stats = s.keys.map(k => `<div class="ts"><span data-tip="${statTip(k)}" data-tipk="${k}">${statLabel(k)}</span><b>${s.fo[k]}</b>${t.bonus[k] ? `<em>+${t.bonus[k]}</em>` : ''}</div>`).join('');
    const pct = need ? Math.min(100, (Math.min(need.exp, t.exp + add) / need.exp) * 100) : 100;
    main = `
      <div class="tr-top">
        ${card}
        <div class="tr-info">
          <div class="tr-lv"><span>LV <b>${t.lv}</b></span><span class="arr">»</span><span>LV <b class="${pv.lv > t.lv ? 'up' : ''}">${pv.lv}</b>/${pv.max}</span></div>
          <div class="ts-grid">${stats}</div>
          <div class="tr-bar"><i style="width:${pct}%"></i><span>${need ? `${Math.min(need.exp, t.exp + add).toLocaleString()} / ${need.exp.toLocaleString()} EXP` : (t.lv >= fullLv(trainUi.sel) ? '최대 훈련 레벨' : '최대 레벨 — 훈련 돌파가 필요해요')}</span></div>
          <div class="tr-cost"><span class="coin">A</span> ${pv.coin.toLocaleString()} <small>(보유 ${(userSetup.coins || 0).toLocaleString()})</small></div>
          <div class="tr-note">훈련 레벨이 1 오를 때마다 ${s.pos} 주요 능력치 ${s.keys.length}개 중 랜덤으로 +1씩 2번 (10레벨 = +20) · 훈련 합계 <b>+${trainSum(t)}</b></div>
        </div>
      </div>
      <div class="tr-pick-h">훈련으로 사용할 EXP 카드를 선택하세요. (클릭 = 1장 추가 · 우클릭 = 1장 빼기)<b>선택한 EXP +${add.toLocaleString()}</b></div>
      <div class="tr-cards">${EXP_CARDS.every(e => !v.exp[e]) ? '<div class="tr-empty">보유한 EXP 카드가 없어요 — 상점에서 훈련박스를 사서 \'내 아이템\'에서 열어 주세요</div>' : ''}${EXP_CARDS.filter(e => v.exp[e] > 0).map(e => `<button type="button" class="expcard e${e} ${trainUi.pick[e] ? 'on' : ''}" data-e="${e}"><div>EXP</div><b>+${e}</b><small>x${v.exp[e] - (trainUi.pick[e] || 0)}</small>${trainUi.pick[e] ? `<i>${trainUi.pick[e]}</i>` : ''}</button>`).join('')}</div>
      <div class="tr-actions">
        <button type="button" class="btn ghost" id="tr-clear">모두 비우기</button>
        <button type="button" class="btn ghost" id="tr-auto">일괄 선택</button>
        <button type="button" class="btn ghost" id="tr-redist">훈련 재분배 (보유 ${v.redist})</button>
        <button type="button" class="btn tr-go" id="tr-go">훈련</button>
      </div>`;
  } else if (trainUi.tab === 'redist') {
    main = redistPage(s, card, v);
  } else if (trainUi.tab === 'sp' || trainUi.tab === 'sprd') {
    main = spPage(s, card, trainUi.tab);
  } else if (trainUi.tab === 'enh') {
    main = enhPage(s, card, v);
  } else if (trainUi.tab === 'lb') {
    main = lbPage(s, card, v);
  } else {
    const bm = brkMax(trainUi.sel); // 카드 종류별 돌파 상한 (BS 5 · SD 8)
    const nb = t.brk < bm ? BREAK_COST[t.brk] : null;
    const autoMax = nb ? clamp(Math.min(Math.floor(v.breakTk / nb[1]), Math.floor((userSetup.coins || 0) / nb[0])), 1, 999) : 1;
    main = `
      <div class="brk"><div class="brk-l">
        ${nb ? `<div class="brk-rate">돌파 성공 확률 <b id="brk-rate-n">${breakRate(t)}%</b><small id="brk-rate-s">성공 확률 ${t.brkFail || 0}% 증가</small></div>` : ''}
        <div class="brk-circle"><svg class="brk-ring" viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="46"/><circle class="fg" id="brk-fg" cx="50" cy="50" r="46"/></svg>${card}<div class="brk-flash" id="brk-flash"></div></div>
        <div class="brk-lv"><span>훈련 돌파 레벨</span><span class="arr">›</span><b id="brk-lvn">${String(t.brk).padStart(2, '0')}</b><small>/${String(bm).padStart(2, '0')}</small></div>
        <div class="brk-sub">훈련 레벨 ${String(t.lv).padStart(2, '0')}/${String(trainMax(t)).padStart(2, '0')}</div>
        </div><div class="brk-r">
        <div class="brk-note"><div class="bn-h">훈련 돌파 유의 사항</div><div>• 훈련 돌파 레벨이 1 증가할수록 최대 훈련 레벨이 1 늘어납니다. (이 카드 최대 ${fullLv(trainUi.sel)}레벨)</div><div>• 실패 횟수마다 다음 시도의 성공 확률이 1% 증가합니다. (돌파권 · A코인은 실패해도 소모)</div></div>
        ${nb ? `<div class="brk-cost"><span>🎫 <b id="brk-tk">${v.breakTk}</b> / ${nb[1]}</span><span><span class="coin">A</span> ${nb[0].toLocaleString()}</span></div>
        <button type="button" class="btn brk-go" id="brk-go" ${v.breakTk >= nb[1] && (userSetup.coins || 0) >= nb[0] ? '' : 'disabled'}>훈련 돌파 (${t.brk + 1}돌파)</button>
        <div class="brk-auto">
          <div class="ba-row"><span>연속 훈련 돌파 횟수</span><b id="brk-auto-nv">${autoMax}</b></div>
          <input type="range" id="brk-auto-n" min="1" max="${autoMax}" value="${autoMax}">
          <div class="ba-row"><span>목표 돌파 레벨</span><b id="brk-auto-gv">${bm}</b></div>
          <input type="range" id="brk-auto-goal" min="${t.brk + 1}" max="${bm}" value="${bm}">
          <div class="ba-btns"><button type="button" class="btn" id="brk-auto">연속 돌파</button><button type="button" class="btn ghost" id="brk-stop" style="display:none">중지</button></div>
        </div>`
        : '<div class="brk-cost done">최대 돌파 완료</div>'}
        <div class="brk-log" id="brk-log"></div>
      </div></div>`;
  }
  put(`tm-${trainUi.tab}`, main);
  $('sp-to-rd')?.addEventListener('click', () => { trainUi.tab = 'sprd'; trainUi.retab = false; spUi = { k: null, res: null }; renderTraining(); });
  el.querySelectorAll('.expcard').forEach(b => {
    b.addEventListener('click', () => {
      const e = Number(b.dataset.e);
      const have = Number(v.exp[e] || 0), cur = Number(trainUi.pick[e] || 0);
      if (cur < have) { trainUi.pick[e] = cur + 1; renderTraining(); }
      else toast(have ? '이 EXP 카드를 모두 선택했어요' : 'EXP 카드가 없어요 — 상점에서 훈련박스를 사서 \'내 아이템\'에서 열어 주세요', 2400);
    });
    b.addEventListener('contextmenu', ev => { ev.preventDefault(); const e = Number(b.dataset.e); if (trainUi.pick[e] > 0) { trainUi.pick[e]--; renderTraining(); } });
  });
  $('tr-clear')?.addEventListener('click', () => { trainUi.pick = { 100: 0, 250: 0, 500: 0, 1000: 0 }; renderTraining(); });
  $('tr-auto')?.addEventListener('click', autoPickExp);
  $('tr-go')?.addEventListener('click', doTrain);
  $('tr-redist')?.addEventListener('click', openRedist);
  el.querySelectorAll('.spt-st').forEach(b => b.addEventListener('click', () => { spUi.k = b.dataset.k; renderTraining(); }));
  $('sp-go')?.addEventListener('click', doSpecial);
  el.querySelectorAll('.enh-pick').forEach(b => b.addEventListener('click', () => enhAdd(Number(b.dataset.l))));
  el.querySelectorAll('.enh-slot.full').forEach(b => b.addEventListener('click', () => { enhUi.slots.splice(Number(b.dataset.s), 1); renderTraining(); }));
  $('enh-clear')?.addEventListener('click', () => { enhUi.slots = []; renderTraining(); });
  $('enh-auto')?.addEventListener('click', enhAuto);
  $('enh-go')?.addEventListener('click', doEnhance);
  $('enh-auto-go')?.addEventListener('click', doEnhanceAuto);
  $('enh-stop')?.addEventListener('click', () => { trainUi.stop = true; });
  $('enh-auto-goal')?.addEventListener('input', e => { enhUi.goal = Number(e.target.value); $('enh-auto-gv').textContent = `${e.target.value}강`; });
  $('enh-to-lb')?.addEventListener('click', () => { trainUi.tab = 'lb'; trainUi.retab = false; renderTraining(); });
  el.querySelectorAll('.lbm').forEach(b => b.addEventListener('click', () => lbToggle(b.dataset.k)));
  el.querySelectorAll('.lb-slot[data-k]').forEach(b => b.addEventListener('click', () => lbRemove(b.dataset.k)));
  $('lb-clear')?.addEventListener('click', () => { lbUi = { dup: [], lbc: {} }; renderTraining(); });
  $('lb-go')?.addEventListener('click', lbConfirm);
  el.querySelectorAll('.spt-col').forEach(c => c.addEventListener('click', () => {
    const t = userSetup.train[trainUi.sel];
    if (c.dataset.pick === 'new') t.sp = spUi.res;
    spUi = { k: null, res: null };
    saveSetup();
    renderTraining();
    toast(c.dataset.pick === 'new' ? '새 특훈 결과를 적용했어요' : '기존 특훈을 유지했어요');
  }));
  $('brk-go')?.addEventListener('click', doBreak);
  $('brk-auto')?.addEventListener('click', doBreakAuto);
  $('brk-stop')?.addEventListener('click', () => { trainUi.stop = true; });
  $('brk-auto-n')?.addEventListener('input', e => { $('brk-auto-nv').textContent = e.target.value; });
  $('brk-auto-goal')?.addEventListener('input', e => { $('brk-auto-gv').textContent = e.target.value; });
}
/** 일괄 선택: 최대 레벨까지 필요한 만큼 큰 카드부터 */
function autoPickExp() {
  const v = ensureInv();
  const t = userSetup.train[trainUi.sel];
  trainUi.pick = { 100: 0, 250: 0, 500: 0, 1000: 0 };
  let need = 0;
  for (let l = t.lv + 1; l <= trainMax(t); l++) need += trainNeed(l).exp;
  need -= t.exp;
  for (const e of EXP_CARDS) while (need > 0 && trainUi.pick[e] < v.exp[e] && (need >= e || e === 100)) { trainUi.pick[e]++; need -= e; }
  if (need > 0) for (const e of [...EXP_CARDS].reverse()) while (need > 0 && trainUi.pick[e] < v.exp[e]) { trainUi.pick[e]++; need -= e; }
  renderTraining();
}
function doTrain() {
  const v = ensureInv();
  const i = trainUi.sel;
  const t = userSetup.train[i];
  const add = pickedExp();
  if (!add) { toast('EXP 카드를 먼저 선택하세요'); return; }
  if (t.lv >= trainMax(t)) { toast('최대 훈련 레벨이에요 — 훈련 돌파가 필요해요'); return; }
  const pv = trainPreview(t, add);
  if ((userSetup.coins || 0) < pv.coin) { toast('A코인이 부족해요'); return; }
  for (const e of EXP_CARDS) v.exp[e] -= trainUi.pick[e] || 0;
  const isGk = getFormationSlots(userSetup.formation)[i]?.role === 'GK';
  const ups = {};
  const from = t.lv;
  t.exp += add;
  while (t.lv < trainMax(t)) {
    const need = trainNeed(t.lv + 1);
    if (t.exp < need.exp || userSetup.coins < need.coin) break;
    t.exp -= need.exp; userSetup.coins -= need.coin; t.lv++;
    for (let n = 0; n < 2; n++) {
      const k = pick(posKeys(posOf(i)));
      t.bonus[k] = (t.bonus[k] || 0) + 1;
      ups[k] = (ups[k] || 0) + 1;
    }
  }
  trainUi.pick = { 100: 0, 250: 0, 500: 0, 1000: 0 };
  saveSetup();
  renderTraining();
  const lines = Object.entries(ups).map(([k, n]) => `${statLabel(k)} +${n}`);
  showResult(t.lv > from ? `훈련 완료! LV ${from} → ${t.lv}` : `EXP +${add.toLocaleString()} 적립`, lines.length ? lines : [`다음 레벨까지 ${(trainNeed(t.lv + 1).exp - t.exp).toLocaleString()} EXP`]);
}
/** 돌파 1회 시도 (원형 게이지 연출) → 성공 여부 */
function attemptBreak(fast = false) {
  return new Promise(resolve => {
    const v = ensureInv();
    const t = userSetup.train[trainUi.sel];
    if (t.brk >= brkMax(trainUi.sel)) { resolve(null); return; }
    const [coin, tk] = BREAK_COST[t.brk];
    if (v.breakTk < tk || (userSetup.coins || 0) < coin) { resolve(null); return; }
    v.breakTk -= tk; userSetup.coins -= coin;
    const ok = Math.random() * 100 < breakRate(t);
    saveSetup();
    updateBreakNumbers();
    const fg = $('brk-fg'), flash = $('brk-flash');
    const C = 2 * Math.PI * 46;
    const target = ok ? 1 : 0.84 + Math.random() * 0.12;
    const dur = fast ? (ok ? 650 : 600) : (ok ? 1900 : 1750);
    const t0 = performance.now();
    if (fg) { fg.classList.remove('ok', 'no'); fg.style.strokeDasharray = String(C); fg.style.strokeDashoffset = String(C); }
    if (flash) flash.className = 'brk-flash';
    const done = () => {
      if (ok) { t.brk++; t.brkFail = 0; } else t.brkFail = (t.brkFail || 0) + 1;
      saveSetup();
      resolve(ok);
    };
    const step = now => {
      if (!fg) { done(); return; }
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 2.6);
      fg.style.strokeDashoffset = String(C * (1 - target * e));
      if (k < 1) { requestAnimationFrame(step); return; }
      fg.classList.add(ok ? 'ok' : 'no');
      if (flash) { flash.textContent = ok ? '돌파 성공!' : '실패'; flash.className = 'brk-flash show ' + (ok ? 'ok' : 'no'); }
      setTimeout(done, fast ? 380 : 900);
    };
    requestAnimationFrame(step);
  });
}
function updateBreakNumbers() {
  const v = ensureInv();
  const t = userSetup.train[trainUi.sel];
  const set = (id, txt) => { const e = $(id); if (e) e.textContent = txt; };
  set('brk-tk', `${v.breakTk}`);
  animNum($('train-coin'), userSetup.coins || 0);
  set('brk-rate-n', `${breakRate(t)}%`);
  set('brk-rate-s', `성공 확률 ${t.brkFail || 0}% 증가`);
  set('brk-lvn', String(t.brk).padStart(2, '0'));
}
async function doBreak() {
  if (trainUi.anim) return;
  const t = userSetup.train[trainUi.sel];
  if (t.brk >= brkMax(trainUi.sel)) return;
  trainUi.anim = true;
  setBreakButtons(true);
  const ok = await attemptBreak(false);
  trainUi.anim = false;
  if (ok == null) toast('돌파권이나 A코인이 부족해요');
  renderTraining();
  const r = $('brk-log');
  if (r && ok != null) r.innerHTML = ok ? `<b class="ok">훈련 돌파 성공! ${t.brk}돌파</b> · 최대 훈련 레벨 ${trainMax(t)}` : `<b class="no">훈련 돌파 실패</b> · 다음 성공 확률 ${breakRate(t)}%`;
}
/** 연속 돌파: 목표 레벨에 닿거나, 정한 횟수만큼 하거나, 재료가 떨어질 때까지 */
async function doBreakAuto() {
  if (trainUi.anim) return;
  const t = userSetup.train[trainUi.sel];
  const maxN = Number($('brk-auto-n')?.value || 1), goal = Number($('brk-auto-goal')?.value || t.brk + 1);
  trainUi.anim = true; trainUi.stop = false;
  setBreakButtons(true);
  const startBrk = t.brk;
  let n = 0, fails = 0;
  const log = $('brk-log');
  while (n < maxN && t.brk < goal && !trainUi.stop) {
    const ok = await attemptBreak(true);
    if (ok == null) break;
    n++;
    if (!ok) fails++;
    if (log) log.innerHTML = `연속 돌파 진행 중… <b>${n}</b> / ${maxN}회 · 성공 ${t.brk - startBrk} · 실패 ${fails}`;
    const lv = $('brk-lvn'); if (lv && ok) { lv.classList.remove('pop'); void lv.offsetWidth; lv.classList.add('pop'); }
  }
  trainUi.anim = false;
  renderTraining();
  const l2 = $('brk-log');
  if (l2) l2.innerHTML = `연속 돌파 결과: <b>${n}회</b> 시도 · <b class="ok">${t.brk - startBrk}돌파 성공</b> (${startBrk} → ${t.brk}) · 실패 ${fails}${n === 0 ? ' — 돌파권이나 A코인이 부족해요' : ''}`;
}
function setBreakButtons(busy) {
  for (const id of ['brk-go', 'brk-auto']) { const b = $(id); if (b) b.disabled = busy; }
  const st = $('brk-stop'); if (st) st.style.display = busy ? '' : 'none';
}
// 재분배: 7개 능력치 선택 → 훈련 합계를 그 7개에 랜덤 분배 → 유지/재분배 중 선택
let redistUi = null;
function openRedist() {
  const v = ensureInv();
  const t = userSetup.train[trainUi.sel];
  if (!trainSum(t)) { toast('훈련으로 오른 능력치가 아직 없어요'); return; }
  if (v.redist <= 0) { toast('훈련 재분배권이 없어요 (상점에서 구매)'); return; }
  const isGk = posOf(trainUi.sel) === 'GK';
  const ks = posKeys(posOf(trainUi.sel));
  const need = Math.min(7, ks.length);
  // 고를 수 있는 능력치가 필요한 개수뿐이면(골키퍼 6개) 처음부터 전부 선택
  redistUi = { stats: ks, need, chosen: new Set(ks.length <= need ? ks : []), result: null };
  renderRedist();
}
function renderRedist() {
  const el = $('redist');
  if (!el || !redistUi) return;
  const t = userSetup.train[trainUi.sel];
  const R = redistUi;
  if (!R.result) {
    el.innerHTML = `<div class="rd-box"><div class="rd-title">/ 훈련 재분배 /</div>
      <p>재분배할 능력치 <b>${R.need}개</b>를 고르세요. 훈련 합계 <b>+${trainSum(t)}</b>가 고른 능력치에 랜덤으로 다시 나뉘어요.</p>
      <div class="rd-pick">${R.stats.map(k => `<button type="button" class="rd-st ${R.chosen.has(k) ? 'on' : ''}" data-k="${k}">${statLabel(k)} <small>+${t.bonus[k] || 0}</small></button>`).join('')}</div>
      <div class="rd-btns"><button type="button" class="btn ghost" id="rd-cancel">취소</button><button type="button" class="btn" id="rd-roll" ${R.chosen.size === R.need ? '' : 'disabled'}>재분배 (${R.chosen.size}/${R.need} · 재분배권 1개 사용)</button></div></div>`;
    el.querySelectorAll('.rd-st').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.k;
      if (R.chosen.has(k)) R.chosen.delete(k); else if (R.chosen.size < R.need) R.chosen.add(k);
      // 창 전체를 다시 그리지 않고 버튼만 갱신 (창이 튀지 않게)
      b.classList.toggle('on', R.chosen.has(k));
      const roll = $('rd-roll');
      if (roll) { roll.disabled = R.chosen.size !== R.need; roll.textContent = `재분배 (${R.chosen.size}/${R.need} · 재분배권 1개 사용)`; }
    }));
    $('rd-cancel')?.addEventListener('click', () => { el.classList.remove('show'); redistUi = null; });
    $('rd-roll')?.addEventListener('click', rollRedist);
  } else {
    const keys = R.stats.filter(k => (t.bonus[k] || 0) || R.result[k]);
    const col = (title, src, cmp) => `<div class="rd-col ${cmp ? 'new' : ''}" data-pick="${cmp ? 'new' : 'keep'}"><div class="rd-h">${title}</div>
      ${keys.map(k => { const a = src[k] || 0, b = t.bonus[k] || 0; const c = !cmp ? '' : a > b ? 'up' : a < b ? 'down' : ''; return `<div class="rd-row"><span data-tip="${statTip(k)}" data-tipk="${k}">${statLabel(k)}</span><b class="${c}">${a}</b></div>`; }).join('')}</div>`;
    el.innerHTML = `<div class="rd-box"><div class="rd-title">/ 훈련 재분배 /</div><p>기존 훈련 능력치와 재분배된 훈련 능력치 중 선택하세요.</p>
      <div class="rd-cmp">${col('훈련 능력치 유지', t.bonus, false)}${col('훈련 능력치 재분배', R.result, true)}</div></div>`;
    el.querySelectorAll('.rd-col').forEach(c => c.addEventListener('click', () => {
      if (c.dataset.pick === 'new') t.bonus = R.result;
      saveSetup();
      el.classList.remove('show');
      redistUi = null;
      renderTraining();
      toast(c.dataset.pick === 'new' ? '재분배된 능력치를 적용했어요' : '기존 능력치를 유지했어요');
    }));
  }
  if (!el.classList.contains('show')) el.classList.add('show');
}
function rollRedist() {
  const v = ensureInv();
  const t = userSetup.train[trainUi.sel];
  const R = redistUi;
  if (!R || R.chosen.size !== R.need || v.redist <= 0) return;
  v.redist--;
  const total = trainSum(t);
  const ch = [...R.chosen];
  const res = {};
  for (let n = 0; n < total; n++) { const k = pick(ch); res[k] = (res[k] || 0) + 1; }
  R.result = res;
  saveSetup();
  renderRedist();
}

// ----- 선수 정보 (상세) -----
// ----- 선수 관리 (허브) -----
// 선수 관리 아이콘 (SVG) — 훈련=회색 꼬깔 · 훈련 돌파=축구공 · …
const PM_ART = {
  store: `<svg viewBox="0 0 100 100"><rect x="18" y="14" width="64" height="74" rx="6" fill="#0f766e"/><rect x="24" y="20" width="52" height="28" rx="3" fill="#5eead4"/><rect x="24" y="54" width="52" height="28" rx="3" fill="#5eead4"/><rect x="42" y="31" width="16" height="5" rx="2" fill="#0f766e"/><rect x="42" y="65" width="16" height="5" rx="2" fill="#0f766e"/><circle cx="78" cy="76" r="15" fill="#f59e0b" stroke="#fff" stroke-width="3"/><path d="M78 68v16M70 76h16" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>`,
  train: `<svg viewBox="0 0 100 100"><ellipse cx="50" cy="88" rx="40" ry="6" fill="rgba(0,0,0,0.25)"/><rect x="12" y="76" width="76" height="11" rx="3" fill="#6b7280"/><path d="M43 10h14l21 67H22z" fill="#9ca3af"/><path d="M39 24h22l4.4 14H34.6z" fill="#e5e7eb"/><path d="M31.5 48h37l4.4 14h-45.8z" fill="#e5e7eb"/><path d="M43 10h5l-15 67h-11z" fill="#fff" opacity=".22"/></svg>`,
  break: `<svg viewBox="0 0 100 100"><defs><clipPath id="pmball"><circle cx="50" cy="50" r="39"/></clipPath><radialGradient id="pmbg" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cbd5e1"/></radialGradient></defs><circle cx="50" cy="50" r="40" fill="url(#pmbg)" stroke="#0f172a" stroke-width="3"/><g clip-path="url(#pmball)" fill="#0f172a" stroke="#0f172a" stroke-width="2.6" stroke-linejoin="round"><polygon points="50,35 64,45 59,61 41,61 36,45"/><line x1="50" y1="35" x2="50" y2="20"/><line x1="64" y1="45" x2="78" y2="40"/><line x1="59" y1="61" x2="68" y2="74"/><line x1="41" y1="61" x2="32" y2="74"/><line x1="36" y1="45" x2="22" y2="40"/><polygon points="40,4 60,4 58,20 50,20 42,20"/><polygon points="88,30 96,52 84,48 78,40"/><polygon points="76,86 62,96 62,80 68,74"/><polygon points="24,86 38,96 38,80 32,74"/><polygon points="12,30 4,52 16,48 22,40"/></g></svg>`,
  redist: `<svg viewBox="0 0 100 100"><rect x="46" y="18" width="8" height="64" rx="3" fill="#475569"/><rect x="30" y="80" width="40" height="8" rx="4" fill="#334155"/><rect x="14" y="22" width="72" height="6" rx="3" fill="#64748b"/><circle cx="50" cy="20" r="7" fill="#f59e0b"/><path d="M20 28l-12 26h24z M80 28l-12 26h24z" fill="none" stroke="#94a3b8" stroke-width="2"/><path d="M6 54h28a14 9 0 0 1-28 0z M66 54h28a14 9 0 0 1-28 0z" fill="#f59e0b"/></svg>`,
  sp: `<svg viewBox="0 0 100 100"><path d="M34 6h12l8 28H40z" fill="#2563eb"/><path d="M66 6H54l-8 28h14z" fill="#dc2626"/><circle cx="50" cy="60" r="30" fill="#f59e0b" stroke="#b45309" stroke-width="4"/><circle cx="50" cy="60" r="22" fill="#fbbf24"/><path d="M50 44l5 10.5 11.5 1.5-8.4 8 2.1 11.4L50 69.8 39.8 75.4l2.1-11.4-8.4-8 11.5-1.5z" fill="#fff7ed"/></svg>`,
  sprd: `<svg viewBox="0 0 100 100"><path d="M50 12a38 38 0 0 1 36 26" fill="none" stroke="#a855f7" stroke-width="7" stroke-linecap="round"/><path d="M90 30l-3 14-12-7z" fill="#a855f7"/><path d="M50 88a38 38 0 0 1-36-26" fill="none" stroke="#ec4899" stroke-width="7" stroke-linecap="round"/><path d="M10 70l3-14 12 7z" fill="#ec4899"/><path d="M50 28l7 14.5 16 2.3-11.6 11.3 2.8 15.9L50 64.5 35.8 72l2.8-15.9L27 44.8l16-2.3z" fill="#fbbf24" stroke="#b45309" stroke-width="2.5" stroke-linejoin="round"/></svg>`,
  enh: `<svg viewBox="0 0 100 100"><path d="M50 6l36 20v48L50 94 14 74V26z" fill="#0ea5e9" stroke="#0369a1" stroke-width="3"/><path d="M50 6l36 20L50 46 14 26z" fill="#7dd3fc" opacity=".7"/><path d="M30 60l20-18 20 18" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 76l20-18 20 18" fill="none" stroke="#fde047" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  lb: `<svg viewBox="0 0 100 100"><g stroke="#facc15" stroke-width="4" stroke-linecap="round"><line x1="12" y1="14" x2="22" y2="24"/><line x1="88" y1="14" x2="78" y2="24"/><line x1="50" y1="2" x2="50" y2="14"/></g><path d="M34 46V32a16 16 0 0 1 31-6" fill="none" stroke="#94a3b8" stroke-width="9" stroke-linecap="round"/><rect x="20" y="44" width="60" height="48" rx="9" fill="#7c3aed" stroke="#4c1d95" stroke-width="3"/><circle cx="50" cy="64" r="7" fill="#fde047"/><rect x="47" y="66" width="6" height="14" rx="2" fill="#fde047"/></svg>`,
  skill: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#475569"/><text x="50" y="68" font-size="52" font-weight="900" text-anchor="middle" fill="#e2e8f0">?</text></svg>`,
};
const PM_TILES = [
  { id: 'train', name: '훈련', desc: 'EXP 카드로 훈련 레벨 올리기', c: '#64748b' },
  { id: 'break', name: '훈련 돌파', desc: '최대 훈련 레벨 늘리기', c: '#0f172a' },
  { id: 'redist', name: '훈련 재분배', desc: '훈련 능력치 다시 나누기', c: '#d97706' },
  { id: 'sp', name: '특훈', desc: '훈련 레벨 10 달성 시 해금 · 첫 특훈', c: '#2563eb' },
  { id: 'sprd', name: '특훈 재분배', desc: '특훈 결과를 다시 뽑아 고르기', c: '#a855f7' },
  { id: 'enh', name: '강화', desc: '강화 카드로 전체 능력치 올리기 (기본 5강 · 최대 10강)', c: '#0284c7' },
  { id: 'lb', name: '한계 돌파', desc: '같은 선수 카드 · 한계 돌파 카드로 강화 상한 올리기', c: '#7c3aed' },
  { id: 'skill', name: '스킬 변경', wip: true, c: '#475569' },
];
const TR_TAB_NAME = { train: '훈련', break: '훈련 돌파', redist: '훈련 재분배', sp: '특훈', sprd: '특훈 재분배', enh: '강화', lb: '한계 돌파' };
/** 탭마다 목록에 보일 선수 — 그 기능을 지금 쓸 수 있는 선수만 */
function trEligible(tab, r) {
  const t = userSetup.train[r];
  if (!t) return false;
  const full = SP_UNLOCK_LV;
  switch (tab) {
    case 'train': return t.lv < trainMax(t);
    case 'break': return t.brk < brkMax(r);
    case 'redist': return trainSum(t) > 0;
    case 'sp': return t.lv >= full && !Object.keys(t.sp || {}).length;
    case 'sprd': return Object.keys(t.sp || {}).length > 0;
    case 'enh': return enhLv(t) < enhCap(t);
    case 'lb': return lbCount(t) < LB_MAX;
  }
  return true;
}
const TR_EMPTY = {
  train: '훈련할 수 있는 선수가 없어요 — 모두 최대 훈련 레벨이에요. 훈련 돌파로 최대 레벨을 늘려 보세요.',
  break: '훈련 돌파할 수 있는 선수가 없어요 — 모두 최대 돌파예요.',
  redist: '재분배할 훈련 능력치가 있는 선수가 없어요 — 먼저 훈련을 해 주세요.',
  sp: `특훈할 수 있는 선수가 없어요 — 훈련 레벨 ${10}을 달성한(아직 특훈 안 한) 선수만 보여요.`,
  sprd: '특훈 재분배할 수 있는 선수가 없어요 — 특훈을 한 선수만 보여요.',
  enh: '강화할 수 있는 선수가 없어요 — 강화 상한에 닿은 선수는 한계 돌파가 필요해요.',
  lb: '한계 돌파할 수 있는 선수가 없어요 — 모두 최대 돌파예요.',
};
function openPlayerMgmt() {
  ensureInv();
  phase = 'pm';
  showMenuPanel('pm');
  const el = $('pm-body');
  if (!el) return;
  el.innerHTML = PM_TILES.map(t => { const n = t.wip ? 0 : rosterOrder().filter(r => trEligible(t.id, r)).length; return `<button type="button" class="pm-tile ${t.wip ? 'wip' : ''}" data-t="${t.id}" style="--c:${t.c}"><span class="pm-bgart">${PM_ART[t.id]}</span>${t.name}<small>${t.wip ? '' : t.desc}</small>${t.wip ? '' : `<span class="pm-cnt">가능 ${n}명</span>`}<span class="pm-ico">${PM_ART[t.id]}</span>${t.wip ? '<span class="wip-tag">제작중</span><span class="pm-wip-s">제작중</span>' : ''}</button>`; }).join('');
  el.querySelectorAll('.pm-tile').forEach(b => b.addEventListener('click', () => {
    const t = PM_TILES.find(x => x.id === b.dataset.t);
    if (t.wip) { toast('🚧 제작 중인 기능이에요'); return; }
    openTraining(t.id);
  }));
}

// ----- 선수 관리 메뉴 (라인업 · 상세 정보에서) -----
function openPlayerMenu(i) {
  const el = $('pmenu');
  if (!el) return;
  const v = ensureInv();
  const t = userSetup.train[i];
  const full = fullLv(i), spLv = SP_UNLOCK_LV, bm = brkMax(i);
  const spOn = t.lv >= spLv;
  const items = [
    { tab: 'train', ico: '🏋️', name: '훈련', sub: t.lv >= full ? '훈련 최대 레벨 도달' : t.lv >= trainMax(t) ? '최대 레벨 — 훈련 돌파 필요' : `LV ${t.lv} / ${trainMax(t)}` },
    { tab: 'redist', ico: '⚖️', name: '훈련 재분배', sub: `재분배권 ${v.redist}개` },
    { tab: 'break', ico: '⬢', name: '훈련 돌파', sub: t.brk >= bm ? '훈련 돌파 최대 레벨 도달' : `돌파 ${t.brk} / ${bm}` },
    { tab: 'sp', ico: '✦', name: '특훈', sub: !spOn ? `훈련 ${spLv}레벨 달성 시 해금` : Object.keys(t.sp || {}).length ? '특훈 완료' : '특훈 가능', dim: !spOn || Object.keys(t.sp || {}).length > 0 },
    { tab: 'sprd', ico: '✦', name: '특훈 재분배', sub: Object.keys(t.sp || {}).length ? `재분배권 ${v.spTk}개` : '특훈 후 가능', dim: !Object.keys(t.sp || {}).length },
    { tab: 'enh', ico: '⬆', name: '강화', sub: enhLv(t) >= ENH_MAX ? '최대 강화 (10강)' : enhLv(t) >= enhCap(t) ? `${enhLv(t) + 1}강 잠김 · 한계 돌파 필요` : `${enhLv(t)}강 → ${enhLv(t) + 1}강` },
    { tab: 'lb', ico: '✦', name: '한계 돌파', sub: lbCount(t) >= LB_MAX ? '최대 돌파 완료' : `${lbCount(t)} / ${LB_MAX}회 · 상한 +${enhCap(t)}강` },
    { ico: '?', name: '스킬 변경', sub: '제작 중', wip: true },
  ];
  el.innerHTML = `<div class="pmn-box"><div class="pmn-h"><span>${labelOf(i)} ${pname(i)} · 선수 관리</span><button type="button" id="pmn-x">✕</button></div>
    ${items.map((it, k) => `<button type="button" class="pmn-it ${it.wip ? 'wip' : ''} ${it.dim ? 'dim' : ''}" data-k="${k}"><span class="i">${it.ico}</span><span><b>${it.name}</b>${it.sub ? `<small>${it.sub}</small>` : ''}</span></button>`).join('')}</div>`;
  el.classList.add('show');
  const close = () => el.classList.remove('show');
  $('pmn-x')?.addEventListener('click', close);
  el.addEventListener('click', e => { if (e.target === el) close(); }, { once: true });
  el.querySelectorAll('.pmn-it').forEach(b => b.addEventListener('click', () => {
    const it = items[Number(b.dataset.k)];
    if (it.wip) { toast('🚧 제작 중인 기능이에요'); return; }
    close();
    $('pinfo')?.classList.remove('show');
    squadUi.selR = i;
    leaveSquad(() => openTraining(it.tab, i));
  }));
}

// ----- 특훈 -----
let spUi = { k: null, res: null };
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function spText(sp) {
  const e = Object.entries(sp || {}).filter(([, n]) => n);
  return e.length ? e.map(([k, n]) => `${statLabel(k)} <b>+${n}</b>`).join(' · ') : '없음';
}
function doSpecial() {
  const i = trainUi.sel;
  const t = userSetup.train[i];
  if (t.lv < SP_UNLOCK_LV) { toast(`훈련 ${SP_UNLOCK_LV}레벨을 달성해야 특훈을 할 수 있어요`); return; }
  if (!spUi.k) { toast('올리고 싶은 능력치를 먼저 고르세요'); return; }
  const v = ensureInv();
  const again = Object.keys(t.sp || {}).length > 0;
  if (again && v.spTk < 1) { toast('특훈 재분배권이 없어요 (상점에서 구매)'); return; }
  if (again) v.spTk--;
  const res = { [spUi.k]: randInt(1, 3) };
  // 고르지 않은 능력치 중 서로 다른 2개를 +1~2
  const rest = spPool(i).filter(k => k !== spUi.k);
  for (let n = 0; n < 2 && rest.length; n++) res[rest.splice(Math.floor(Math.random() * rest.length), 1)[0]] = randInt(1, 2);
  if (!Object.keys(t.sp || {}).length) {
    t.sp = res;
    saveSetup();
    renderTraining();
    { const f = rStats(i).fo; showResult('특훈 완료!', Object.entries(res).map(([k, n]) => `${statLabel(k)} ${f[k] - n} (+${n})`)); }
    return;
  }
  spUi.res = res;
  saveSetup();
  renderTraining();
}
// ----- 강화 화면 -----
let enhUi = { slots: [] };
function enhRate(slots, target) { return Math.min(100, slots.reduce((a, l) => a + enhCardRate(l, target), 0)); }
function enhAdd(l) {
  const v = ensureInv();
  const t = userSetup.train[trainUi.sel];
  const target = enhLv(t) + 1;
  if (target > enhCap(t)) return;
  if (!enhCardRate(l, target)) { toast(`${target}강 강화에는 이 카드를 쓸 수 없어요`); return; }
  if (enhUi.slots.length >= 5) { toast('강화 카드는 5장까지 넣을 수 있어요'); return; }
  const used = enhUi.slots.filter(x => x === l).length;
  if (used >= (v.enhCard[l] || 0)) { toast(`${l}강 강화 카드가 더 없어요`); return; }
  if (enhRate(enhUi.slots, target) >= 100) { toast('이미 성공 확률 100%예요'); return; }
  enhUi.slots.push(l);
  renderTraining();
}
/** 자동 채우기: 확률이 높은 카드(낮은 단계부터 아끼지 않게: 목표 단계 카드 → 바로 아래 단계)로 100%까지 */
function enhAuto() {
  const v = ensureInv();
  const t = userSetup.train[trainUi.sel];
  const target = enhLv(t) + 1;
  if (target > enhCap(t)) return;
  enhFill(t, v);
  if (!enhUi.slots.length) toast('쓸 수 있는 강화 카드가 없어요 — 상점에서 강화 박스를 사서 \'내 아이템\'에서 열어 주세요', 2600);
  renderTraining();
}
/** 슬롯 자동 채우기 (낮은 단계 카드부터 100%까지) */
function enhFill(t, v) {
  const target = enhLv(t) + 1;
  enhUi.slots = [];
  if (target > enhCap(t)) return;
  // 한 단계 아래 → 목표 이상(낮은 단계부터) → 더 낮은 카드로 남은 칸 채우기
  const order = [target - 1, ...Array.from({ length: ENH_CARD_MAX - target + 1 }, (_, i) => target + i), ...Array.from({ length: Math.max(0, target - 2) }, (_, i) => target - 2 - i)].filter(l => l >= 1 && l <= ENH_CARD_MAX);
  for (const l of order) {
    while (enhUi.slots.length < 5 && enhRate(enhUi.slots, target) < 100 && enhUi.slots.filter(x => x === l).length < (v.enhCard[l] || 0)) enhUi.slots.push(l);
  }
}
// ----- 연속 강화: 목표 단계까지 자동 채우기 → 강화를 반복 (카드 부족 · 상한 · 중지 시 멈춤) -----
const ENH_AUTO_DELAY = 650; // 한 번 시도마다 간격(ms)
async function doEnhanceAuto() {
  if (trainUi.anim) return;
  const v = ensureInv();
  const i = trainUi.sel, t = userSetup.train[i];
  const goal = Math.min(enhCap(t), Number($('enh-auto-goal')?.value) || enhCap(t));
  const start = enhLv(t), ovr0 = statsOf(i).ovr;
  if (start >= goal) return;
  trainUi.anim = true; trainUi.stop = false;
  enhUi.log = [];
  let tries = 0, used = 0, why = '';
  renderTraining();
  while (true) {
    if (trainUi.stop) { why = '중지'; break; }
    if (enhLv(t) >= goal) { why = '목표 달성'; break; }
    enhFill(t, v);
    if (!enhUi.slots.length) { why = '강화 카드 부족'; break; }
    const cur = enhLv(t), target = cur + 1, rate = enhRate(enhUi.slots, target);
    for (const l of enhUi.slots) v.enhCard[l] = Math.max(0, (v.enhCard[l] || 0) - 1);
    used += enhUi.slots.length; tries++;
    const ok = Math.random() * 100 < rate;
    if (ok) t.enh = target;
    enhUi.log.unshift(`<span class="${ok ? 'ok' : 'no'}">${tries}회 · ${target}강 ${rate}% → ${ok ? '성공' : '실패'}</span>`);
    enhUi.slots = [];
    saveSetup();
    renderTraining();
    const fx = document.querySelector('.tr-main .fc');
    if (fx) { fx.classList.remove('enh-flash', 'enh-fail'); void fx.offsetWidth; fx.classList.add(ok ? 'enh-flash' : 'enh-fail'); }
    await new Promise(r => setTimeout(r, ENH_AUTO_DELAY));
  }
  trainUi.anim = false; trainUi.stop = false;
  saveSetup();
  renderTraining();
  showResult(`연속 강화 종료 — ${why}`, [`${start}강 → ${enhLv(t)}강 (시도 ${tries}회 · 카드 ${used}장 사용)`, `오버롤 ${ovr0} → ${statsOf(i).ovr}`]);
}
function doEnhance() {
  const v = ensureInv();
  const i = trainUi.sel;
  const t = userSetup.train[i];
  const cur = enhLv(t), target = cur + 1;
  if (target > enhCap(t) || !enhUi.slots.length) return;
  const rate = enhRate(enhUi.slots, target);
  for (const l of enhUi.slots) v.enhCard[l] = Math.max(0, (v.enhCard[l] || 0) - 1); // 성공 · 실패 모두 카드 소모
  enhUi.slots = [];
  const ok = Math.random() * 100 < rate;
  const before = statsOf(i).ovr;
  if (ok) t.enh = target;
  saveSetup();
  renderTraining();
  if (ok) showResult(`${target}강 강화 성공!`, [`전체 능력치 +${ENH_BONUS[target] - ENH_BONUS[cur]} (누적 +${ENH_BONUS[target]})`, `오버롤 ${before} → ${statsOf(i).ovr}`]);
  else showResult('강화 실패', [`성공 확률 ${rate}% — 강화 카드는 소모됐어요`, `${cur}강 그대로`]);
}
function enhPage(s, card, v) {
  const t = s.t, cur = enhLv(t), target = cur + 1, cap = enhCap(t);
  const stepTxt = l => (l < 2 ? '기본' : `+${ENH_BONUS[l]}`);
  const lvRow = `<div class="enh-lv l10">${Array.from({ length: ENH_MAX }, (_, k) => k + 1).map(l => `<div class="el e${l} ${l <= cur ? 'done' : ''} ${l === target && l <= cap ? 'next' : ''} ${l > cap ? 'lock' : ''}"><b>${l > cap ? '🔒' : ''}${l}강</b><small>${stepTxt(l)}</small></div>`).join('')}</div>`;
  if (cur >= ENH_MAX) {
    return `<div class="spt"><div class="spt-l">${card}</div><div class="spt-r"><div class="spt-h">강화</div>${lvRow}<div class="spt-lock">최대 강화(${ENH_MAX}강) 달성 — 전체 능력치 +${ENH_BONUS[ENH_MAX]}</div></div></div>`;
  }
  if (target > cap) {
    return `<div class="spt"><div class="spt-l">${card}<div class="spt-now">현재 ${cur}강 · 상한 ${cap}강</div></div><div class="spt-r"><div class="spt-h">강화</div>${lvRow}
      <div class="spt-lock">🔒 ${target}단계 강화 잠김 — 한계 돌파 필요<br><small>한계 돌파 1회마다 강화 상한선이 +1강 올라가요 (최대 ${ENH_MAX}강)</small></div>
      <button type="button" class="btn brk-go" disabled>${target}강 강화</button>
      <button type="button" class="btn ghost" id="enh-to-lb">한계 돌파 하러 가기</button></div></div>`;
  }
  const rate = enhRate(enhUi.slots, target);
  const slots = Array.from({ length: 5 }, (_, k) => {
    const l = enhUi.slots[k];
    return l ? `<button type="button" class="enh-slot full c${l}" data-s="${k}" title="눌러서 빼기"><b>${l}강</b><small>강화 카드</small><i>${enhCardRate(l, target)}%</i></button>` : '<div class="enh-slot"><small>빈 칸</small></div>';
  }).join('');
  const picks = Array.from({ length: ENH_CARD_MAX }, (_, k) => k + 1).map(l => {
    const left = (v.enhCard[l] || 0) - enhUi.slots.filter(x => x === l).length;
    const r = enhCardRate(l, target);
    return `<button type="button" class="enh-pick c${l} ${r ? '' : 'no'}" data-l="${l}" ${left > 0 && r ? '' : 'disabled'}><b>${l}강</b><small>${r ? `장당 ${r}%` : '사용 불가'}</small><i>× ${left}</i></button>`;
  }).join('');
  return `<div class="spt"><div class="spt-l">${card}<div class="spt-now">현재 ${cur}강 · 전체 능력치 ${cur > 1 ? '+' + ENH_BONUS[cur] : '+0'} · 상한 ${cap}강</div></div><div class="spt-r">
    <div class="spt-h">강화 <small class="enh-to">${cur}강 → ${target}강 (전체 능력치 +${ENH_BONUS[target] - ENH_BONUS[cur]})</small></div>
    ${lvRow}
    <div class="spt-p">강화 카드를 최대 <b>5장</b>. ${target}강 강화: <b>${target}강 이상 장당 40%</b> · <b>${target - 1}강 20%</b>${target > 2 ? ` · 더 낮은 카드도 사용 가능 (${ENH_LOW_RATE.slice(1, target - 1).join('/')}%)` : ''}. 실패하면 카드만 사라져요.</div>
    <div class="enh-slots">${slots}</div>
    <div class="enh-picks p10">${picks}</div>
    <div class="spt-cost"><span>성공 확률 <b class="enh-rate">${rate}%</b></span><span><button type="button" class="btn ghost enh-mini" id="enh-auto">자동 채우기</button><button type="button" class="btn ghost enh-mini" id="enh-clear">비우기</button></span></div>
    <button type="button" class="btn brk-go" id="enh-go" ${enhUi.slots.length && !trainUi.anim ? '' : 'disabled'}>${target}강 강화</button>
    <div class="enh-auto">
      <span class="ea-t">연속 강화</span>
      <span class="ea-g">목표 <b id="enh-auto-gv">${cap}강</b></span>
      <input type="range" id="enh-auto-goal" min="${target}" max="${cap}" value="${Math.max(target, Math.min(cap, enhUi.goal || cap))}" ${trainUi.anim ? 'disabled' : ''}>
      ${trainUi.anim ? '<button type="button" class="btn ghost enh-mini" id="enh-stop">중지</button>' : '<button type="button" class="btn enh-mini" id="enh-auto-go">연속 강화</button>'}
    </div>
    <div class="enh-log">${(enhUi.log || []).slice(0, 4).join('')}</div>
  </div></div>`;
}
