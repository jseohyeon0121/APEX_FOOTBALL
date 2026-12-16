// APEX FOOTBALL — 20_market.js
// 이적시장 (선수 도감 · 검색)
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 이적시장 (선수 정보 · 능력치 보기) =====
// ----- 이적시장 = 선수 도감: 모든 선수(BS 190명 + SD 카드) 검색 · 정보 보기 -----
// 같은 선수라도 카드 종류(BS · SD)가 다르면 별도 카드 (tid가 다름: SD = SD_TID0 + sid)
const CARD_KINDS = { BS: 'BS (Basic Start)', SD: 'SD (Sports Day)', PC: 'PC (Physical Education Class)', SP: 'SP (Special)' }; // 카드 종류 이름
const MKT_GROUPS = { all: ['전체', null], fw: ['공격', ['ST', 'LW', 'RW']], mf: ['미드필더', ['CAM', 'CM', 'CDM']], df: ['수비', ['CB', 'LB', 'RB']], gk: ['골키퍼', ['GK']] };
const MKT_POS_GRP = [['fw', 'FW'], ['mf', 'MF'], ['df', 'DF'], ['gk', 'GK']];     // 포지션 그룹 (검색 화면 이름)
const MKT_POS = ['ST', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'LB', 'CB', 'RB', 'GK'];   // 세부 포지션
const MKT_FOOT = { right: '오른발', left: '왼발', both: '양발' };                  // 오른발/왼발 = 주발 기준(양발잡이 포함) · 양발 = 약발 5
const MKT_SORT = { ovr: '오버롤', name: '이름', age: '나이', height: '키' };
const MKT_SORT_DIR = { ovr: 'desc', name: 'asc', age: 'asc', height: 'desc' };          // 정렬을 고를 때 기본 방향 (▲▼ 버튼으로 바꿈)
const MKT_OVR = { min: 1, max: 150 };                                              // 오버롤 범위 입력 한계
const emptyMktFilter = () => ({ q: '', kinds: [], seasons: [], grps: [], pos: [], clubs: [], nations: [], ovrMin: null, ovrMax: null, feet: [], own: 'all' });
let mktUi = { ...emptyMktFilter(), sort: 'ovr', dir: 'desc', open: false };
const ownedCount = tid => (ensureRoster(), userSetup.roster.filter(c => c.tid === tid).length);
const dexKind = T => T.type || CARD_TYPE;
const dexSeasonOf = T => (dexKind(T) === CARD_TYPE ? CARD_SEASON : '');
const dexAll = () => [...playerDb(), ...sdPlayers(), ...pcPlayers(), ...spPlayers()];
/** 도감 수집 기록: 한 번이라도 얻은 선수 카드(tid) — 계정 저장 · 예전 계정은 지금 가진 카드부터 */
function dexSeen() {
  const s = new Set(Array.isArray(userSetup.dexSeen) ? userSetup.dexSeen : []);
  let ch = !Array.isArray(userSetup.dexSeen);
  for (const c of ensureRoster()) if (!s.has(c.tid)) { s.add(c.tid); ch = true; }
  if (ch) userSetup.dexSeen = [...s];
  return s;
}
function openMarket() {
  ensureInv();
  phase = 'market';
  showMenuPanel('market');
  renderMarket();
}
/** 카드 이름 글자 크기: 기본은 크게(카드 폭의 11.8%), 긴 이름은 카드 안에 다 들어가게 줄임 */
const NAME_FIT = { max: 0.118, min: 0.07, room: 0.62 }; // 최대 · 최소 글자 크기(카드 폭 비율) · 이름이 쓸 수 있는 폭
function nameFit(name) {
  const em = [...String(name)].reduce((a, ch) => a + (ch === ' ' ? 0.3 : /[가-힣]/.test(ch) ? 0.98 : 0.62), 0);
  const k = clamp(NAME_FIT.room / Math.max(em, 0.1), NAME_FIT.min, NAME_FIT.max);
  return k < NAME_FIT.max ? ` style="font-size:calc(var(--w) * ${k.toFixed(3)})"` : '';
}
function dexCard(T, cls = '', enh = 1, ovr = T.ovr) {
  const ty = dexKind(T);
  return `<div class="fc ${cardCls(ty)}${cls}"><span class="fc-glow"></span>${ty === 'SP' ? SP_FX : ''}${ovrTag(ovr)}<span class="fc-pos">${T.pos}</span>
    ${cardFace(T)}<span class="fc-no e${enh}">${enh}</span>
    <span class="fc-bot"><span class="fc-bs">${ty}</span><span class="fc-nm"${nameFit(T.name)}>${escapeHtml(T.name)}</span></span></div>`;
}
const dexClubText = T => orgOf(T); // BS = 구단 · SD/SP = 학교 · 반 (CARD_SCHOOL)
/** 걸려 있는 조건 목록 [키, 값, 태그 글자] — 태그를 누르면 그 조건만 해제 */
function mktTags() {
  const f = mktUi, out = [];
  if (f.q.trim()) out.push(['q', null, `검색: ${f.q.trim()}`]);
  for (const v of f.kinds) out.push(['kinds', v, CARD_KINDS[v] || v]);
  for (const v of f.seasons) out.push(['seasons', v, v ? `시즌 ${v}` : '시즌 없음']);
  for (const v of f.grps) out.push(['grps', v, MKT_POS_GRP.find(g => g[0] === v)?.[1] || v]);
  for (const v of f.pos) out.push(['pos', v, v]);
  for (const v of f.clubs) out.push(['clubs', v, v === 'fa' ? '자유계약' : clubName(v)]);
  for (const v of f.nations) out.push(['nations', v, v]);
  if (f.ovrMin != null || f.ovrMax != null) out.push(['ovr', null, f.ovrMax == null ? `오버롤 ${f.ovrMin} 이상` : f.ovrMin == null ? `오버롤 ${f.ovrMax} 이하` : `오버롤 ${f.ovrMin}~${f.ovrMax}`]);
  for (const v of f.feet) out.push(['feet', v, MKT_FOOT[v]]);
  if (f.own !== 'all') out.push(['own', null, f.own === 'own' ? '보유한 카드만' : '안 가진 카드만']);
  return out;
}
function mktClearTag(k, v) {
  if (k === 'q') mktUi.q = '';
  else if (k === 'ovr') { mktUi.ovrMin = null; mktUi.ovrMax = null; }
  else if (k === 'own') mktUi.own = 'all';
  else mktUi[k] = mktUi[k].filter(x => x !== v);
}
/** 모든 조건을 만족하는 선수만 (같은 칸 안에서 여러 개 고르면 그중 하나만 맞아도 됨) */
function marketList() {
  const f = mktUi, q = f.q.trim().toLowerCase();
  const posSet = new Set([...f.grps.flatMap(g => MKT_GROUPS[g]?.[1] || []), ...f.pos]);
  const lo = f.ovrMin ?? -Infinity, hi = f.ovrMax ?? Infinity;
  const dir = f.dir === 'asc' ? 1 : -1;
  const key = { ovr: T => T.ovr, name: T => T.name, age: T => T.age || 0, height: T => T.height || 0 }[f.sort] || (T => T.ovr);
  return dexAll().filter(T => {
    const kind = dexKind(T);
    if (q && !(T.name.toLowerCase().includes(q) || String(T.nation || '').includes(q) || T.pos.toLowerCase() === q)) return false;
    if (f.kinds.length && !f.kinds.includes(kind)) return false;
    if (f.seasons.length && !f.seasons.includes(dexSeasonOf(T))) return false;
    if (posSet.size && !posSet.has(T.pos)) return false;
    if (f.clubs.length && !(kind === 'BS' && f.clubs.includes(T.club || 'fa'))) return false; // SD · SP 카드는 구단 없음
    if (f.nations.length && !f.nations.includes(T.nation)) return false;
    if (T.ovr < lo || T.ovr > hi) return false;
    if (f.feet.length && !f.feet.some(ft => (ft === 'both' ? T.weakFoot >= 5 : (T.foot || 'right') === ft))) return false;
    if (f.own !== 'all' && (f.own === 'own') !== (ownedCount(T.tid) > 0)) return false;
    return true;
  }).sort((a, b) => { const x = key(a), y = key(b); const c = typeof x === 'string' ? x.localeCompare(y, 'ko') : x - y; return (c * dir) || (b.ovr - a.ovr) || a.tid - b.tid; });
}
function renderMarket(keepFocus = false) {
  const el = $('market-body');
  if (!el) return;
  const list = marketList(), all = dexAll(), seen = dexSeen();
  const prog = k => { const L = k ? all.filter(T => dexKind(T) === k) : all; return [L.filter(T => seen.has(T.tid)).length, L.length]; };
  const [pa, ta] = prog(), [pb, tb] = prog('BS'), [ps, ts] = prog('SD'), [pp, tp] = prog('SP'), [pq, tq] = prog('PC');
  const f = mktUi;
  const nations = [...new Set(all.map(T => T.nation).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  const seasons = [...new Set(all.map(dexSeasonOf))];
  const chips = (k, items) => items.map(([v, n]) => `<button type="button" class="chip ${f[k].includes(v) ? 'active' : ''}" data-fk="${k}" data-fv="${escapeHtml(v)}">${escapeHtml(n)}</button>`).join('');
  const tags = mktTags();
  el.innerHTML = `<div class="dx-top">
      <div class="dx-search"><input id="dx-q" type="search" placeholder="선수 이름 · 국적 · 포지션 검색" value="${escapeHtml(f.q)}"></div>
      <button type="button" class="chip dx-fbtn ${f.open ? 'active' : ''}" id="dx-fbtn">🔍 상세 검색${tags.length ? ` <b>${tags.length}</b>` : ''}</button>
      <span class="dx-own">${[['all', '전체'], ['own', '보유'], ['not', '미보유']].map(([k, n]) => `<button type="button" class="chip ${f.own === k ? 'active' : ''}" data-own="${k}">${n}</button>`).join('')}</span>
      <span class="dx-prog" title="한 번이라도 얻은 카드">도감 수집 <b>${pa}</b> / ${ta} <small>BS ${pb}/${tb} · SD ${ps}/${ts}${tq ? ` · PC ${pq}/${tq}` : ''}${tp ? ` · SP ${pp}/${tp}` : ''}</small></span>
    </div>
    <div class="dx-filter ${f.open ? 'show' : ''}">
      <div class="dxf-row"><span>카드 종류</span><div>${chips('kinds', Object.entries(CARD_KINDS))}</div></div>
      <div class="dxf-row"><span>카드 시즌</span><div>${chips('seasons', seasons.map(s => [s, s || '시즌 없음 (SD · PC · SP)']))}</div></div>
      <div class="dxf-row"><span>포지션</span><div>${chips('grps', MKT_POS_GRP)}<i class="dxf-sep"></i>${chips('pos', MKT_POS.map(p => [p, p]))}</div></div>
      <div class="dxf-row"><span>소속 구단</span><div>${chips('clubs', [...TEAM_COLORS.map(c => [c.id, clubName(c.id)]), ['fa', '자유계약']])}</div></div>
      <div class="dxf-row"><span>국적</span><div>${chips('nations', nations.map(n => [n, n]))}</div></div>
      <div class="dxf-row"><span>오버롤</span><div><input type="number" id="dx-omin" min="${MKT_OVR.min}" max="${MKT_OVR.max}" placeholder="최소" value="${f.ovrMin ?? ''}"> ~ <input type="number" id="dx-omax" min="${MKT_OVR.min}" max="${MKT_OVR.max}" placeholder="최대" value="${f.ovrMax ?? ''}"></div></div>
      <div class="dxf-row"><span>주발</span><div>${chips('feet', Object.entries(MKT_FOOT))}<small class="dxf-note">오른발 · 왼발 = 주발 기준(양발잡이 포함) · 양발 = 약발 5</small></div></div>
    </div>
    <div class="mk-bar"><div class="dx-tags">${tags.map(([k, v, n]) => `<button type="button" class="dx-tag" data-tk="${k}" data-tv="${escapeHtml(v ?? '')}">${escapeHtml(n)} <i>✕</i></button>`).join('') || '<small class="dx-notag">걸린 조건 없음</small>'}${tags.length ? '<button type="button" class="chip dx-reset" id="dx-reset">필터 초기화</button>' : ''}</div>
      <span class="mk-sp"></span><span class="mk-sl">${list.length}명 · 정렬</span>${Object.entries(MKT_SORT).map(([k, n]) => `<button type="button" class="chip ${f.sort === k ? 'active' : ''}" data-s="${k}">${n}</button>`).join('')}<button type="button" class="chip" id="dx-dir" title="정렬 방향">${f.dir === 'asc' ? '▲ 오름차순' : '▼ 내림차순'}</button></div>
    <div class="dx-grid">${list.map(T => { const n = ownedCount(T.tid); return `<button type="button" class="dx-item ${n ? 'own' : 'none'}" data-id="${T.tid}">${dexCard(T)}<span class="dx-meta"><b>${escapeHtml(T.name)}</b><small>${T.nation} · ${dexClubText(T)}</small></span>${n ? `<span class="dx-own-b">보유 ${n}</span>` : ''}</button>`; }).join('') || '<div class="dx-empty">검색 결과가 없어요</div>'}</div>`;
  const qi = $('dx-q');
  qi?.addEventListener('input', () => { mktUi.q = qi.value; renderMarket(true); });
  if (keepFocus && qi) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
  $('dx-fbtn')?.addEventListener('click', () => { mktUi.open = !mktUi.open; renderMarket(); });
  el.querySelectorAll('[data-own]').forEach(b => b.addEventListener('click', () => { mktUi.own = b.dataset.own; renderMarket(); }));
  el.querySelectorAll('[data-fk]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.fk, v = b.dataset.fv, arr = mktUi[k];
    mktUi[k] = arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
    renderMarket();
  }));
  const num = v => (v === '' ? null : clamp(Math.round(Number(v)), MKT_OVR.min, MKT_OVR.max));
  $('dx-omin')?.addEventListener('change', e => { mktUi.ovrMin = num(e.target.value); renderMarket(); });
  $('dx-omax')?.addEventListener('change', e => { mktUi.ovrMax = num(e.target.value); renderMarket(); });
  el.querySelectorAll('.dx-tag').forEach(b => b.addEventListener('click', () => { mktClearTag(b.dataset.tk, b.dataset.tv); renderMarket(); }));
  $('dx-reset')?.addEventListener('click', () => { Object.assign(mktUi, emptyMktFilter()); renderMarket(); });
  el.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => { mktUi.sort = b.dataset.s; mktUi.dir = MKT_SORT_DIR[b.dataset.s] || 'desc'; renderMarket(); }));
  $('dx-dir')?.addEventListener('click', () => { mktUi.dir = mktUi.dir === 'asc' ? 'desc' : 'asc'; renderMarket(); });
  el.querySelectorAll('.dx-item').forEach(b => b.addEventListener('click', () => { mkPrevEnh = 1; openMarketInfo(Number(b.dataset.id)); }));
}
// ----- 강화 단계 미리보기 (실제 강화는 안 바뀜) -----
let mkPrevEnh = 1; // 도감 상세에서 고른 강화 단계 (도감 = 훈련 없는 기본 카드 · 지금 단계 1강)
/** 강화 단계 고르기 줄: cur = 지금 단계 · sel = 미리보기 단계 */
const enhPicker = (cur, sel, id) => `<div class="enh-pv" id="${id}"><span class="enh-pv-h">강화 미리보기 <small>지금 ${cur}강</small>${sel !== cur ? '<em>미리보기</em>' : ''}</span>
  <div class="enh-pv-b">${Array.from({ length: ENH_MAX }, (_, k) => k + 1).map(l => `<button type="button" data-enh="${l}" class="${l === sel ? 'on' : ''} ${l === cur ? 'cur' : ''}">${l}</button>`).join('')}</div></div>`;
const upTxt = d => (d > 0 ? `<i class="up">+${d}</i>` : '');
function openMarketInfo(id) {
  const el = $('pinfo');
  const m = tplOf(id);
  if (!el || !m) return;
  const lv = clamp(mkPrevEnh, 1, ENH_MAX), add = ENH_BONUS[lv] - ENH_BONUS[1];
  const fo = Object.fromEntries(FO_KEYS.map(k => [k, m.fo[k] + add]));
  const keySet = new Set(posKeys(m.pos));
  const ovr = Math.round(posKeys(m.pos).reduce((a, k) => a + fo[k], 0) / keySet.size);
  const cols = FO_COLS.map(col => col.filter(k => pdTab === 'all' || keySet.has(k))).filter(c => c.length);
  const statCols = cols.map(col => `<div class="pdc">${col.map(k => `<div class="pdc-r ${keySet.has(k) ? 'key' : ''}"><span data-tip="${statTip(k)}" data-tipk="${k}">${FO_LABEL[k]}</span><b style="color:${statColor(fo[k])}">${fo[k]}${upTxt(fo[k] - m.fo[k])}</b></div>`).join('')}</div>`).join('');
  const g0 = foGroups(m.fo, m.pos === 'GK'), g1 = foGroups(fo, m.pos === 'GK');
  const ty = dexKind(m), sd = ty !== CARD_TYPE; // SD · SP = 구단 없는 카드
  const info = [['소속', orgOf(m)], ['국적', m.nation], ['나이', `${m.age}세`], ['키', `${m.height}cm`], ['몸무게', `${m.weight}kg`], ['주발 · 약발', footText(m)], ['카드', sd ? CARD_KINDS[ty] : `${CARD_KINDS.BS} ${CARD_SEASON}`], ['보유', `${ownedCount(m.tid)}장`]];
  const no = sd ? `${ty}-${String(m.sid + 1).padStart(3, '0')}` : String(m.tid + 1).padStart(3, '0');
  el.innerHTML = `<div class="pd-box">
    <button type="button" class="pd-x" id="pd-x">✕</button>
    <div class="pd-l">${dexCard(m, 'big', lv, ovr)}<div class="mk-info">${info.map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('')}</div></div>
    <div class="pd-r">
      <div class="pd-head">${badgeHtml(dexKind(m))}<span class="nm">${escapeHtml(m.name)}</span><span style="color:#94a3b8;font-weight:700">선수 도감 · No.${no}</span><span class="ps">${m.pos}</span></div>
      ${enhPicker(1, lv, 'mk-enh')}
      <div class="pd-grp">${g1.map(([n, v], k) => `<div><small>${n}</small><b>${v}${upTxt(v - g0[k][1])}</b></div>`).join('')}</div>
      <div class="pd-tabs"><button type="button" data-t="all" class="${pdTab === 'all' ? 'on' : ''}">총 능력치</button><button type="button" data-t="pos" class="${pdTab === 'pos' ? 'on' : ''}">${m.pos} · 오버롤 ${ovr}${upTxt(ovr - m.ovr)}</button></div>
      <div class="pd-stats"><div class="pdc-wrap">${statCols}</div></div>
      <div class="pd-btns"><button type="button" class="btn ghost" id="pd-close">닫기</button></div>
    </div></div>`;
  el.classList.add('show');
  const close = () => el.classList.remove('show');
  $('pd-x')?.addEventListener('click', close);
  $('pd-close')?.addEventListener('click', close);
  el.querySelectorAll('.pd-tabs button').forEach(b => b.addEventListener('click', () => { pdTab = b.dataset.t; openMarketInfo(id); }));
  el.querySelectorAll('#mk-enh [data-enh]').forEach(b => b.addEventListener('click', () => { mkPrevEnh = Number(b.dataset.enh); openMarketInfo(id); }));
}

// ----- 보관함: 라인업(선발 · 교체 · 후보) 밖의 선수 카드 + 아이템 -----
let storeUi = { sel: null, sort: 'ovr', f: 'all', ovr: 'all', q: '', rel: false, pick: new Set() };
const RES_MAX = 20; // 후보 최대 인원
// ----- 보관함 인원 설정값: 같은 선수(동일 인물) 카드는 여러 장이어도 1명으로 셈 -----
const STORE = { base: 100, step: 10, max: 200 }; // 기본 최대 · 확장권 1장당 · 확장 최대
const storeMax = () => clamp(userSetup.storeMax || STORE.base, STORE.base, STORE.max);
/** 보관함 인원 = 라인업 밖 카드의 서로 다른 선수 수 */
const storeCount = () => new Set(storageList().map(r => userSetup.roster[r].tid)).size;
/** 이 선수(tid) 카드가 보관함에 들어갈 수 있나 (이미 같은 선수가 있으면 꽉 차도 들어감) */
const storeHasRoom = tid => storeCount() < storeMax() || storageList().some(r => userSetup.roster[r].tid === tid);
const ST_OVR = { all: ['전체', 0, 999], lo: ['~59', 0, 59], m6: ['60~69', 60, 69], m7: ['70~79', 70, 79], hi: ['80+', 80, 999] };
function openStore() {
  ensureInv();
  phase = 'store';
  showMenuPanel('store');
  renderStore();
}
function renderStore(keepFocus = false) {
  const el = $('store-body');
  if (!el) return;
  const g = MKT_GROUPS[storeUi.f]?.[1], [, lo, hi] = ST_OVR[storeUi.ovr] || ST_OVR.all, q = storeUi.q.trim().toLowerCase();
  const total = storageList().length;
  const list = storageList().map(r => ({ r, s: rStats(r) }))
    .filter(({ r, s }) => (!g || g.includes(posOf(r))) && s.ovr >= lo && s.ovr <= hi && (!q || pname(r).toLowerCase().includes(q)))
    .sort((a, b) => storeUi.sort === 'pos' ? a.s.nat.localeCompare(b.s.nat) || b.s.ovr - a.s.ovr : storeUi.sort === 'name' ? pname(a.r).localeCompare(pname(b.r), 'ko') : b.s.ovr - a.s.ovr);
  for (const r of [...storeUi.pick]) if (inSquad(r) || r >= userSetup.roster.length) storeUi.pick.delete(r);
  if (storeUi.sel != null && !list.some(x => x.r === storeUi.sel)) storeUi.sel = null;
  const sel = storeUi.sel, rel = storeUi.rel, L = userSetup.lineup;
  const side = rel
    ? `<div class="st-rel"><div class="st-rel-h">선수 방출</div><p>방출할 카드를 눌러 여러 장 고르세요. 방출한 카드는 사라지고 되돌릴 수 없어요.</p>
        <div class="st-rel-n">선택 <b>${storeUi.pick.size}</b>장</div>
        <div class="st-btns"><button type="button" class="btn ghost" id="st-all">보이는 카드 전체 선택 (${list.length})</button><button type="button" class="btn ghost" id="st-none">선택 해제</button>
        <button type="button" class="btn danger-b" id="st-release" ${storeUi.pick.size ? '' : 'disabled'}>선택한 ${storeUi.pick.size}장 방출</button><button type="button" class="btn ghost" id="st-rel-x">방출 모드 끝내기</button></div></div>`
    : sel == null ? '<div class="st-empty">카드를 눌러 보세요.<br>상점의 <b>BS 랜덤 선수팩</b>에서 뽑은 선수가 여기에 모여요.<br><br>같은 선수 · 시즌 · 종류 카드는 <b>한계 돌파</b> 재료로 쓸 수 있어요.</div>'
    : (() => { const s = rStats(sel); return `<div class="st-sel">${fcCard(sel, s, 'big')}<div class="st-nm">${escapeHtml(pname(sel))}</div><div class="st-sub">${s.nat} · OVR ${s.ovr} · ${enhLv(s.t)}강 · 돌파 ${lbCount(s.t)}/${LB_MAX}</div>
        <div class="st-btns"><button type="button" class="btn" id="st-info">상세 정보</button><button type="button" class="btn" id="st-pm">선수 관리</button><button type="button" class="btn" id="st-in">라인업에 넣기</button><button type="button" class="btn ghost" id="st-res" ${L.res.length >= RES_MAX ? 'disabled' : ''}>후보로 추가 (${L.res.length}/${RES_MAX})</button></div></div>`; })();
  const chips = (obj, key, attr) => Object.entries(obj).map(([k, v]) => `<button type="button" class="chip ${storeUi[key] === k ? 'active' : ''}" data-${attr}="${k}">${Array.isArray(v) ? v[0] : v}</button>`).join('');
  el.innerHTML = `<div class="st-wrap"><div class="st-left">
      <div class="mk-bar"><span class="st-count ${storeCount() >= storeMax() ? 'full' : ''}">보관 <b>${storeCount()}</b> / ${storeMax()}명 <small>(카드 ${total}장${list.length !== total ? ` · 표시 ${list.length}` : ''})</small></span><input class="mk-q" id="st-q" placeholder="이름 검색" value="${escapeHtml(storeUi.q)}"><span class="mk-sp"></span><button type="button" class="btn ${rel ? '' : 'ghost'} st-relbtn" id="st-rel">${rel ? '방출 모드 ON' : '선수 방출'}</button></div>
      <div class="mk-bar st-fbar"><span class="mk-sl">포지션</span>${chips(MKT_GROUPS, 'f', 'f')}<span class="mk-sl">오버롤</span>${chips(ST_OVR, 'ovr', 'o')}<span class="mk-sp"></span><span class="mk-sl">정렬</span>${[['ovr', '오버롤'], ['pos', '포지션'], ['name', '이름']].map(([k, n]) => `<button type="button" class="chip ${storeUi.sort === k ? 'active' : ''}" data-s="${k}">${n}</button>`).join('')}</div>
      <div class="st-grid ${rel ? 'rel' : ''}">${list.map(({ r, s }) => `<button type="button" class="st-item ${rel ? (storeUi.pick.has(r) ? 'pk' : '') : sel === r ? 'on' : ''}" data-r="${r}">${fcCard(r, s)}${rel ? `<i class="st-chk">${storeUi.pick.has(r) ? '✓' : ''}</i>` : ''}</button>`).join('') || '<div class="dx-empty">조건에 맞는 카드가 없어요</div>'}</div>
    </div><div class="st-side">${side}</div></div>`;
  el.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => { storeUi.sort = b.dataset.s; renderStore(); }));
  el.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { storeUi.f = b.dataset.f; renderStore(); }));
  el.querySelectorAll('[data-o]').forEach(b => b.addEventListener('click', () => { storeUi.ovr = b.dataset.o; renderStore(); }));
  const qi = $('st-q');
  qi?.addEventListener('input', () => { storeUi.q = qi.value; renderStore(true); });
  qi?.addEventListener('keydown', e => e.stopPropagation());
  if (keepFocus && qi) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
  el.querySelectorAll('.st-item').forEach(b => b.addEventListener('click', () => {
    const r = Number(b.dataset.r);
    if (storeUi.rel) { if (storeUi.pick.has(r)) storeUi.pick.delete(r); else storeUi.pick.add(r); }
    else storeUi.sel = r;
    renderStore();
  }));
  $('st-rel')?.addEventListener('click', () => { storeUi.rel = !storeUi.rel; storeUi.pick.clear(); renderStore(); });
  $('st-rel-x')?.addEventListener('click', () => { storeUi.rel = false; storeUi.pick.clear(); renderStore(); });
  $('st-all')?.addEventListener('click', () => { list.forEach(x => storeUi.pick.add(x.r)); renderStore(); });
  $('st-none')?.addEventListener('click', () => { storeUi.pick.clear(); renderStore(); });
  $('st-release')?.addEventListener('click', storeReleaseConfirm);
  $('st-info')?.addEventListener('click', () => openPlayerInfo(sel));
  $('st-pm')?.addEventListener('click', () => openPlayerMenu(sel));
  $('st-in')?.addEventListener('click', () => storeToLineup(sel));
  $('st-res')?.addEventListener('click', () => {
    if (userSetup.lineup.res.length >= RES_MAX) { toast(`후보는 최대 ${RES_MAX}명이에요`); return; }
    userSetup.lineup.res.push(sel); storeUi.sel = null; saveSetup(); toast(`${pname(sel)} → 후보 (${userSetup.lineup.res.length}/${RES_MAX})`); renderStore();
  });
}
/** 방출 확인 → 카드 삭제 (강화 · 훈련된 카드가 섞여 있으면 경고) */
function storeReleaseConfirm() {
  const rs = [...storeUi.pick].filter(r => !inSquad(r));
  if (!rs.length) return;
  const grown = rs.filter(r => { const t = userSetup.train[r]; return enhLv(t) > 1 || t.lv > 0 || lbCount(t) > 0 || Object.keys(t.sp || {}).length; }).length;
  const el = $('sq-confirm');
  el.innerHTML = `<div class="sqc-box"><div class="sqc-h">선수 ${rs.length}명 방출</div>
    <p>선택한 카드 <b>${rs.length}장</b>이 사라집니다. 되돌릴 수 없어요.${grown ? `<br><b style="color:#f87171">훈련 · 강화 · 한계 돌파한 카드 ${grown}장이 포함돼 있어요!</b>` : ''}</p>
    <div class="sqc-btns"><button type="button" class="btn ghost" id="rel-no">취소</button><button type="button" class="btn" id="rel-yes">방출</button></div></div>`;
  el.classList.add('show');
  $('rel-no')?.addEventListener('click', () => el.classList.remove('show'));
  $('rel-yes')?.addEventListener('click', () => {
    el.classList.remove('show');
    removeCards(rs);
    storeUi.pick.clear(); storeUi.sel = null;
    saveSetup();
    toast(`🗑 ${rs.length}명 방출 완료`);
    renderStore();
  });
}
/** 보관함 카드를 라인업의 한 자리와 맞바꿈 (바뀐 선수는 보관함으로) */
function storeToLineup(r) {
  const el = $('sq-confirm');
  if (!el) return;
  const L = (ensureRoster(), userSetup.lineup);
  const slots = getFormationSlots(userSetup.formation);
  const row = (kind, k, rr, label) => `<button type="button" class="sqp-row${gkSwapOk(`${kind}:${k}`, rr, 'store:0', r) ? '' : ' no'}" data-k="${kind}:${k}"><span class="pos">${label}</span><span>${escapeHtml(pname(rr))}</span><span class="nat">${posOf(rr)}</span><b>${statsOf(rr).ovr}</b></button>`;
  el.innerHTML = `<div class="sqc-box wide"><div class="sqc-h">${escapeHtml(pname(r))}와(과) 바꿀 선수</div>
    <div class="sqp-list">${L.xi.map((rr, k) => row('xi', k, rr, slots[k].label)).join('')}${L.subs.map((rr, k) => row('subs', k, rr, 'SUB')).join('')}${L.res.map((rr, k) => row('res', k, rr, 'RES')).join('')}</div>
    <div class="sqc-btns"><button type="button" class="btn ghost" id="sqp-x">취소</button></div></div>`;
  el.classList.add('show');
  $('sqp-x')?.addEventListener('click', () => el.classList.remove('show'));
  el.querySelectorAll('.sqp-row').forEach(b => b.addEventListener('click', () => {
    const [kind, k] = b.dataset.k.split(':');
    const out = L[kind][+k];
    if (!gkSwapOk(b.dataset.k, out, 'store:0', r)) { toast('🧤 골키퍼 자리는 골키퍼끼리만 바꿀 수 있어요'); return; }
    L[kind][+k] = r;
    saveSetup();
    el.classList.remove('show');
    storeUi.sel = out;
    toast(`🔁 ${pname(r)} → 라인업 · ${pname(out)} → 보관함`);
    renderStore();
  }));
}

// ----- 전술: 포메이션 · 수비/공격 스타일 · 선수별 역할 -----
function openTactics() {
  ensureInv();
  ensureTactics();
  phase = 'tactics';
  showMenuPanel('tactics');
  renderTactics();
}
// 축구판 위 카드 위치(라인업 · 전술 공용) — 줄마다 고르게
function pitchLayout(slots) {
  const rowsX = [];
  for (const f of [...slots].sort((a, b) => a.ox - b.ox)) if (!rowsX.length || f.ox - rowsX[rowsX.length - 1] > 3.5) rowsX.push(f.ox);
  const rowOf = ox => rowsX.reduce((bi, v, k) => (Math.abs(v - ox) < Math.abs(rowsX[bi] - ox) ? k : bi), 0);
  return slots.map(f => ({ x: 50 + f.oz * 42, y: 85 - rowOf(f.ox) * (70 / Math.max(1, rowsX.length - 1)) }));
}
const PITCH_LINES = '<div class="sq-lines"><i class="box"></i><i class="six"></i><i class="arc"></i><i class="half"></i></div>';
const tacUi = { sel: 10, tab: 'role', duty: 'cap' }; // tab: 'role' = 역할 부여(포메이션 자리별) · 'duty' = 전담 역할(주장 · 키커)
function renderTactics() {
  const el = $('tactics-body');
  if (!el) return;
  const T = ensureTactics();
  const slots = getFormationSlots(userSetup.formation);
  if (tacUi.sel >= slots.length) tacUi.sel = 0;
  const opt = (list, cur, key) => list.map(x => `<button type="button" class="tc-opt ${cur === x.id ? 'on' : ''}" data-${key}="${x.id}"><b>${x.name}</b><small>${x.desc}</small></button>`).join('');
  const pos = pitchLayout(slots);
  const dutyTab = tacUi.tab === 'duty', capR = captainR();
  const dutyMarks = i => DUTIES.filter(d => d.id === 'cap' ? capR === xiR(i) : dutyR(d.id) === xiR(i)).map(d => d.short).join(' · ');
  const cards = slots.map((f, i) => {
    const s = slotStats(i), role = TAC_ROLE_BY_ID[tacRoleOf(i)] || {};
    const on = dutyTab ? dutyR(tacUi.duty) === xiR(i) || (tacUi.duty === 'cap' && capR === xiR(i)) : tacUi.sel === i;
    const badge = dutyTab ? (dutyMarks(i) || '') : (role.name || '-');
    return `<button type="button" class="sq-card tc-card${on ? ' active' : ''}" data-i="${i}" style="left:${pos[i].x}%;top:${pos[i].y}%">${fcCard(i, s)}${badge ? `<span class="tc-rb${dutyTab ? ' duty' : ''}">${badge}</span>` : ''}</button>`;
  }).join('');
  const si = tacUi.sel, sf = slots[si], list = TAC_ROLES[roleGroup(sf.position)] || [], cur = tacRoleOf(si);
  const roleList = slots.map((f, i) => `<button type="button" class="tc-mini ${i === si ? 'on' : ''}" data-i="${i}"><span class="pos">${f.label}</span><span class="nm">${escapeHtml(pname(xiR(i)))}</span><b>${(TAC_ROLE_BY_ID[tacRoleOf(i)] || {}).name || '-'}</b></button>`).join('');
  const tabs = `<div class="tc-tabs"><button type="button" class="tc-tab ${dutyTab ? '' : 'on'}" data-tctab="role">역할 부여</button><button type="button" class="tc-tab ${dutyTab ? 'on' : ''}" data-tctab="duty">전담 역할</button></div>`;
  const D = DUTIES.find(d => d.id === tacUi.duty) || DUTIES[0], dR = dutyR(D.id);
  const dutyWho = d => { const r = dutyR(d.id); return r >= 0 ? escapeHtml(pname(r)) : d.id === 'cap' ? `자동 · ${escapeHtml(pname(capR))}` : '자동'; };
  const roleCol = `
      <div class="tc-h">${sf.label} · ${escapeHtml(pname(xiR(si)))} <small>역할 선택</small></div>
      <div class="tc-opts one">${list.map(x => `<button type="button" class="tc-opt ${x.id === cur ? 'on' : ''}" data-role="${x.id}"><b>${x.name}</b><small>${x.desc}</small></button>`).join('')}</div>
      <div class="tc-h">선발 11명 역할 <small>눌러서 선수 선택</small></div>
      <div class="tc-minis">${roleList}</div>`;
  const dutyCol = `
      <div class="tc-h">전담 역할 <small>역할을 고른 뒤 선수를 누르세요 (축구판 카드도 됨)</small></div>
      <div class="tc-opts one">${DUTIES.map(d => `<button type="button" class="tc-opt tc-duty ${d.id === D.id ? 'on' : ''}" data-duty="${d.id}"><b>${d.name}<em>${dutyWho(d)}</em></b><small>${d.desc}</small></button>`).join('')}</div>
      <div class="tc-h">${D.name} <small>${D.statName} 높은 순</small></div>
      <div class="tc-minis"><button type="button" class="tc-mini ${dR < 0 ? 'on' : ''}" data-dset="auto"><span class="pos">자동</span><span class="nm">${D.auto}</span><b></b></button>${slots.map((f, i) => ({ f, i, v: D.stat(xiR(i)) ?? 0 })).sort((a, b) => b.v - a.v).map(({ f, i, v }) => `<button type="button" class="tc-mini ${dR === xiR(i) ? 'on' : ''}" data-dset="${i}"><span class="pos">${f.label}</span><span class="nm">${escapeHtml(pname(xiR(i)))}</span><b>${v}</b></button>`).join('')}</div>`;
  el.innerHTML = `<div class="tc-wrap3">
    <div class="tc-col">
      <div class="tc-h">포메이션</div>
      <div class="tc-forms">${Object.keys(FORMATIONS).map(f => `<button type="button" class="chip ${userSetup.formation === f ? 'active' : ''}" data-fm="${f}">${f}</button>`).join('')}</div>
      <div class="tc-h">수비 스타일</div><div class="tc-opts">${opt(DEF_STYLES, T.def, 'def')}</div>
      <div class="tc-h">공격 스타일</div><div class="tc-opts">${opt(ATK_STYLES, T.atk, 'atk')}</div>
    </div>
    <div class="tc-pitchwrap"><div class="sq-pitch tc-pitch">${PITCH_LINES}${cards}</div></div>
    <div class="tc-col">${tabs}${dutyTab ? dutyCol : roleCol}
    </div>
  </div>`;
  el.querySelectorAll('[data-fm]').forEach(b => b.addEventListener('click', () => { userSetup.formation = b.dataset.fm; activeFormation = userSetup.formation; saveSetup(); renderTactics(); toast(`포메이션 ${userSetup.formation}`); }));
  el.querySelectorAll('[data-def]').forEach(b => b.addEventListener('click', () => { T.def = b.dataset.def; saveSetup(); renderTactics(); }));
  el.querySelectorAll('[data-atk]').forEach(b => b.addEventListener('click', () => { T.atk = b.dataset.atk; saveSetup(); renderTactics(); }));
  const setDuty = i => { // 전담 역할 지정 (i = 선발 자리 · 'auto' = 자동)
    T.duties[D.id] = i === 'auto' ? null : userSetup.roster[xiR(+i)]?.uid ?? null;
    saveSetup(); renderTactics();
    toast(i === 'auto' ? `${D.name}: 자동` : `${D.name}: ${pname(xiR(+i))}`);
  };
  el.querySelectorAll("[data-tctab]").forEach(b => b.addEventListener("click", () => { tacUi.tab = b.dataset.tctab; renderTactics(); }));
  el.querySelectorAll('[data-duty]').forEach(b => b.addEventListener('click', () => { tacUi.duty = b.dataset.duty; renderTactics(); }));
  el.querySelectorAll('[data-dset]').forEach(b => b.addEventListener('click', () => setDuty(b.dataset.dset)));
  el.querySelectorAll('.tc-card, .tc-mini[data-i]').forEach(b => b.addEventListener('click', () => { if (dutyTab && b.classList.contains('tc-card')) { setDuty(b.dataset.i); return; } tacUi.sel = Number(b.dataset.i); renderTactics(); }));
  el.querySelectorAll('[data-role]').forEach(b => b.addEventListener('click', () => { T.roles[si] = b.dataset.role; saveSetup(); renderTactics(); }));
}

function goMenu(where) {
  if (where !== 'squad' && where !== 'guide' && where !== 'settings' && phase === 'squad_setup' && squadDirty()) { leaveSquad(() => goMenu(where)); return; }
  if (where !== 'squad' && where !== 'guide' && where !== 'settings' && phase === 'squad_setup') squadEdit = null;
  if (where === 'market') { openMarket(); return; }
  if (where === 'store') { openStore(); return; }
  if (where === 'tactics') { openTactics(); return; }
  if (where === 'guide') { $('guide')?.classList.add('show'); return; }
  if (where === 'team') { openClubInfo(); return; }
  if (where === 'squad') { openSquadSetup(); return; }
  if (where === 'training') { openTraining(); return; }
  if (where === 'pm') { openPlayerMgmt(); return; }
  if (where === 'shop') { openShop(); return; }
  if (where === 'items') { openItems(); return; }
  if (where === 'settings') { openSettings(); return; }
  showTitleMenu();
}
