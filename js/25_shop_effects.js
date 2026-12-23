// APEX FOOTBALL — 25_shop_effects.js
// 상점 · 아이템 그림 · 상자/선수팩 개봉 연출 · 숫자/패널 효과
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 미니 페이스 (회색 사람 일러스트 · 전체 공통) =====
const FACE_URL = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cbd5e1"/><stop offset="1" stop-color="#94a3b8"/></linearGradient><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f5f9"/><stop offset="1" stop-color="#cbd5e1"/></linearGradient></defs><rect width="64" height="64" rx="10" fill="url(#bg)"/><path d="M8 64c2-13 11-19 24-19s22 6 24 19z" fill="#64748b"/><path d="M26 41h12v7c0 3-12 3-12 0z" fill="#b6c2d1"/><ellipse cx="32" cy="28" rx="12" ry="14" fill="url(#sk)"/><path d="M19 25c0-10 6-15 13-15s13 5 13 15c-3-5-8-7-13-7s-10 2-13 7z" fill="#475569"/></svg>`);
const faceImg = (cls = '', T = null) => { const u = photoUrlOf(T); return u ? `<img class="face ph ${cls}" src="${u}" alt="" loading="lazy">` : `<img class="face ${cls}" src="${FACE_URL}" alt="">`; };

// ===== 상점 (상품 카드 + 구매 창) =====
// ===== 아이템 그림: 흰 상자 · 흰 카드에 기능 아이콘 (훈련=꼬깔 · 훈련 돌파=축구공 · 강화=보석 · 한계 돌파=자물쇠) =====
let artSeq = 0;
/** 같은 SVG를 여러 번 그려도 그라데이션 id가 겹치지 않게 */
function uniqSvg(str) { const n = ++artSeq; return str.replace(/id="([\w-]+)"/g, `id="$1_${n}"`).replace(/url\(#([\w-]+)\)/g, `url(#$1_${n})`); }
const emb = (k, x, y, w) => PM_ART[k].replace('<svg viewBox="0 0 100 100">', `<svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="0 0 100 100">`);
function boxArt(k, c) {
  return uniqSvg(`<svg viewBox="0 0 120 120" class="ia ia-box"><defs><linearGradient id="bf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe5ee"/></linearGradient><linearGradient id="bs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d5dce6"/><stop offset="1" stop-color="#b8c2d0"/></linearGradient></defs>
    <ellipse cx="62" cy="108" rx="44" ry="6" fill="rgba(0,0,0,0.3)"/>
    <polygon points="88,44 104,33 104,93 88,105" fill="url(#bs)" stroke="#94a3b8" stroke-width="1.2"/>
    <rect x="16" y="44" width="72" height="61" rx="3" fill="url(#bf)" stroke="#94a3b8" stroke-width="1.2"/>
    <polygon points="16,44 32,33 104,33 88,44" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2"/>
    <rect x="47" y="44" width="10" height="61" fill="${c}"/><polygon points="47,44 57,44 73,33 63,33" fill="${c}"/><polygon points="88,68 104,57 104,64 88,75" fill="${c}" opacity="0.85"/>
    <path d="M60 33 C48 18 38 26 52 33 Z M66 33 C78 18 88 26 74 33 Z" fill="${c}" stroke="rgba(0,0,0,0.25)" stroke-width="1"/><circle cx="63" cy="32" r="4" fill="${c}"/>
    <circle cx="52" cy="76" r="20" fill="#fff" stroke="${c}" stroke-width="3.5"/>${emb(k, 37, 61, 30)}</svg>`);
}
function cardArt(k, c, top, val, small = '') {
  return uniqSvg(`<svg viewBox="0 0 90 120" class="ia ia-card"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e6ebf2"/></linearGradient></defs>
    <rect x="4" y="4" width="82" height="112" rx="9" fill="url(#cg)" stroke="${c}" stroke-width="3"/>
    <path d="M4 13 a9 9 0 0 1 9 -9 h64 a9 9 0 0 1 9 9 v15 h-82z" fill="${c}"/>
    <text x="45" y="22" text-anchor="middle" font-size="11" font-weight="900" fill="#fff" font-family="sans-serif" letter-spacing="1">${top}</text>
    <circle cx="45" cy="58" r="22" fill="#fff" stroke="${c}" stroke-opacity="0.35" stroke-width="2"/>${emb(k, 25, 38, 40)}
    <text x="45" y="102" text-anchor="middle" font-size="${String(val).length > 4 ? 15 : 18}" font-weight="900" fill="${c}" font-family="sans-serif">${val}</text>
    ${small ? `<text x="45" y="112" text-anchor="middle" font-size="7.5" font-weight="800" fill="#64748b" font-family="sans-serif">${small}</text>` : ''}
    <path d="M10 34 L28 34 L14 112 L8 112z" fill="#fff" opacity="0.35"/></svg>`);
}
const EXP_COL = { 100: '#22c55e', 250: '#3b82f6', 500: '#a855f7', 1000: '#f59e0b' };
const ENH_COL = [null, '#64748b', '#b87333', '#9ca3af', '#eab308', '#5eb8c4', '#10b981', '#38bdf8', '#a855f7', '#f97316', '#ef4444'];
const LB_COL = { 300: '#64748b', 500: '#22c55e', 600: '#14b8a6', 1000: '#3b82f6', 1500: '#a855f7', 3000: '#eab308', 4500: '#ef4444' };
const expCardArt = e => cardArt('train', EXP_COL[e] || '#22c55e', '훈련 카드', `+${e}`, 'EXP');
const enhCardArt = l => cardArt('enh', ENH_COL[l] || '#64748b', '강화 카드', `${l}강`);
const lbCardArt = e => cardArt('lb', LB_COL[e] || '#7c3aed', '한계 돌파', String(e), 'EXP');
const SD_PACK_SVG = `<svg viewBox="0 0 120 120" class="ia"><defs><linearGradient id="sp1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffcc33"/><stop offset=".5" stop-color="#ff7a00"/><stop offset="1" stop-color="#b3200c"/></linearGradient></defs><rect x="26" y="18" width="62" height="84" rx="8" fill="#0b0b0d" stroke="#3a3a40" stroke-width="2" transform="rotate(-10 57 60)"/><rect x="34" y="16" width="62" height="86" rx="8" fill="url(#sp1)" stroke="#0b0b0d" stroke-width="3"/><text x="65" y="56" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="sans-serif">SD</text><text x="65" y="82" text-anchor="middle" font-size="26" font-weight="900" fill="#0b0b0d" font-family="sans-serif">?</text></svg>`;
// SD · PC · SP 랜덤 선수팩 그림: 주황(SD) · 보라(PC) · 금(SP) 카드 세 장을 겹침
const MIX_PACK_SVG = `<svg viewBox="0 0 120 120" class="ia"><defs><linearGradient id="mx1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffcc33"/><stop offset=".5" stop-color="#ff7a00"/><stop offset="1" stop-color="#b3200c"/></linearGradient><linearGradient id="mx2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c084fc"/><stop offset=".55" stop-color="#6d28d9"/><stop offset="1" stop-color="#1e0b3a"/></linearGradient><linearGradient id="mx3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6d5"/><stop offset=".4" stop-color="#e6c25a"/><stop offset="1" stop-color="#9a6f12"/></linearGradient></defs><rect x="14" y="24" width="54" height="76" rx="7" fill="url(#mx3)" stroke="#0b0b0d" stroke-width="2.5" transform="rotate(-14 41 62)"/><rect x="52" y="24" width="54" height="76" rx="7" fill="url(#mx2)" stroke="#0b0b0d" stroke-width="2.5" transform="rotate(14 79 62)"/><rect x="33" y="16" width="54" height="80" rx="7" fill="url(#mx1)" stroke="#0b0b0d" stroke-width="3"/><text x="60" y="50" text-anchor="middle" font-size="15" font-weight="900" fill="#fff" font-family="sans-serif">SD·PC</text><text x="60" y="66" text-anchor="middle" font-size="13" font-weight="900" fill="#fff6d5" font-family="sans-serif">SP</text><text x="60" y="88" text-anchor="middle" font-size="20" font-weight="900" fill="#0b0b0d" font-family="sans-serif">?</text></svg>`;
const SP_PACK_SVG = `<svg viewBox="0 0 120 120" class="ia"><defs><linearGradient id="spg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6d5"/><stop offset=".35" stop-color="#e6c25a"/><stop offset=".6" stop-color="#9a6f12"/><stop offset="1" stop-color="#f4dc8a"/></linearGradient><linearGradient id="spg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ece6d6"/></linearGradient></defs><rect x="26" y="18" width="62" height="84" rx="8" fill="#0b0b0d" stroke="url(#spg1)" stroke-width="2" transform="rotate(-10 57 60)"/><rect x="34" y="16" width="62" height="86" rx="8" fill="url(#spg2)" stroke="url(#spg1)" stroke-width="4"/><path d="M42 92 L84 30" stroke="#e6c25a" stroke-opacity=".55" stroke-width="7"/><path d="M50 98 L90 40" stroke="#fff" stroke-opacity=".8" stroke-width="3"/><text x="65" y="58" text-anchor="middle" font-size="22" font-weight="900" fill="#0b0b0d" font-family="sans-serif">SP</text><text x="65" y="84" text-anchor="middle" font-size="24" font-weight="900" fill="#b8891c" font-family="sans-serif">★</text></svg>`;
const BS_PACK_SVG = `<svg viewBox="0 0 120 120" class="ia"><defs><linearGradient id="bp1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#1e3a8a"/></linearGradient></defs><rect x="26" y="18" width="62" height="84" rx="8" fill="#0f172a" stroke="#64748b" stroke-width="2" transform="rotate(-10 57 60)"/><rect x="34" y="16" width="62" height="86" rx="8" fill="url(#bp1)" stroke="#e0f2fe" stroke-width="2.5"/><text x="65" y="56" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" font-family="sans-serif">BS</text><text x="65" y="82" text-anchor="middle" font-size="26" font-weight="900" fill="#fde047" font-family="sans-serif">?</text></svg>`;
const ITEM_ART = {
  get bsPack() { return uniqSvg(BS_PACK_SVG); },
  get sdPack() { return uniqSvg(SD_PACK_SVG); },
  get spPack() { return uniqSvg(SP_PACK_SVG); },
  get mixPack() { return uniqSvg(MIX_PACK_SVG); },
  get redist() { return ITEM_ART.redistTk; },
  get spTk() { return ITEM_ART.spTkCard; },
  get trainBox() { return boxArt('train', '#64748b'); },
  get breakBox() { return boxArt('break', '#1f2937'); },
  get enhBox() { return boxArt('enh', '#0284c7'); },
  get breakTk() { return cardArt('break', '#1f2937', '훈련 돌파권', '돌파권'); },
  get redistTk() { return cardArt('redist', '#d97706', '훈련 재분배', '재분배권'); },
  get spTkCard() { return cardArt('sprd', '#a855f7', '특훈 재분배', '재분배권'); },
  get storeTk() { return cardArt('store', '#0f766e', '보관함 확장', '+10명'); },
};
let shopBuy = null;
function renderShop() {
  const el = $('shop-body');
  if (!el) return;
  const v = ensureInv();
  const own = { trainBox: v.trainBox, breakBox: v.breakBox, redist: v.redist, spTk: v.spTk, enhBox: v.enhBox, bsPack: v.bsPack, storeTk: v.storeTk, sdPack: v.sdPack, spPack: v.spPack, mixPack: v.mixPack }; // 보관함 확장권도 (예전엔 빠져서 '보유 undefined개')
  const feat = SHOP[1];
  el.innerHTML = `
    <div class="shop-hero">
      <div class="shop-banner">
        <div class="sb-chain"></div>
        <div class="sb-sub">APEX FOOTBALL</div>
        <div class="sb-title">TRAINING SHOP</div>
        <div class="sb-desc">훈련박스 · 훈련돌파박스 · 훈련 재분배권 · 특훈 재분배권 · 강화 박스</div>
        <div class="sb-art">${ITEM_ART.trainBox}${ITEM_ART.breakBox}${ITEM_ART.redist}</div>
      </div>
      <div class="shop-feat" data-id="${feat.id}">
        <div class="sf-h">추천 상품</div>
        <div class="sf-body"><div class="sf-art">${ITEM_ART[feat.id]}</div><div><b>${feat.name}</b><div class="sf-price"><span class="coin">A</span> ${feat.price.toLocaleString()}</div></div></div>
        <div class="sf-bar">보유 ${own[feat.id]}개</div>
      </div>
    </div>
    <div class="shop-row">${SHOP.map(it => `
      <button type="button" class="shop-item" data-id="${it.id}">
        <div class="si-art si-${it.id}">${ITEM_ART[it.id]}</div>
        <div class="si-bar">보유 ${own[it.id]}개</div>
        <div class="si-name">${it.name}</div>
        <div class="si-price">${it.cur === 'S' ? scoinIco() : '<span class="coin">A</span>'} ${it.price.toLocaleString()}</div>
      </button>`).join('')}</div>`;
  el.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => openBuy(b.dataset.id)));
  animNum($('shop-coin'), userSetup.coins || 0);
  animNum($('shop-scoin'), userSetup.scoins || 0);
}
function openBuy(id) {
  const it = SHOP.find(x => x.id === id);
  if (it?.cur === 'S') {
    if (id === 'sdPack' && !sdPlayers().length) { toast('SD 선수를 준비 중이에요 — 곧 추가돼요'); return; }
    if (id === 'spPack' && !spPlayers().length) { toast('SP 선수를 준비 중이에요 — 곧 추가돼요'); return; }
    if (id === 'mixPack' && rollMixPack() == null) { toast('SD · PC · SP 선수를 준비 중이에요 — 곧 추가돼요'); return; }
    const have = userSetup.scoins || 0;
    if (have < it.price) { toast(`S코인이 부족해요 (보유 ${have.toLocaleString()} / ${it.price.toLocaleString()})`, 2400); return; }
  }
  shopBuy = { id, n: 1 };
  renderBuy();
}
function renderBuy() {
  const el = $('buy-pop');
  if (!el || !shopBuy) return;
  const it = SHOP.find(s => s.id === shopBuy.id);
  const isS = it.cur === 'S', wallet = () => (isS ? userSetup.scoins : userSetup.coins) || 0; // S코인 상품은 S코인으로
  const coins = wallet();
  const capN = it.id === 'storeTk' ? Math.max(0, (STORE.max - storeMax()) / STORE.step - (ensureInv().storeTk || 0)) : 999; // 확장권: 최대 200명까지 쓸 수 있는 장수만
  const maxN = () => Math.max(1, Math.min(999, capN, Math.floor(wallet() / it.price)));
  shopBuy.n = clamp(shopBuy.n, 1, maxN());
  el.innerHTML = `<div class="bp-box">
    <div class="bp-title">상품 구매</div>
    <div class="bp-grid">
      <div class="bp-art">${ITEM_ART[it.id]}</div>
      <div class="bp-info">
        <div class="bp-name">${it.name}</div>
        <div class="bp-desc">${escapeHtml(it.desc)}</div>
        <div class="bp-line"></div>
        <div class="bp-row"><span>보유금액</span><b>${coins.toLocaleString()}</b></div>
        <div class="bp-row green"><span>가격</span><b>${it.price.toLocaleString()}</b></div>
        <div class="bp-row"><span>수량 <small class="bp-max">(최대 ${maxN()}개)</small></span><span class="bp-qty"><input type="text" inputmode="numeric" id="bp-n" maxlength="3" value="${shopBuy.n}" title="눌러서 숫자로 입력"><span><button type="button" id="bp-up">▲</button><button type="button" id="bp-dn">▼</button></span></span></div>
        <div class="bp-total"><span>총 결제금액</span><b><span id="bp-total"></span> ${isS ? scoinIco() : '<span class="coin">A</span>'}</b></div>
        <div class="bp-btns"><button type="button" class="bp-buy" id="bp-buy">구매</button><button type="button" class="bp-cancel" id="bp-cancel">취소</button></div>
      </div>
    </div></div>`;
  el.classList.add('show');
  const inp = $('bp-n');
  // 창은 다시 그리지 않고 숫자만 바꿈 (창이 흔들리지 않게)
  const update = (fromTyping = false) => {
    const total = it.price * shopBuy.n;
    if (!fromTyping && inp) inp.value = shopBuy.n;
    $('bp-total').textContent = total.toLocaleString();
    $('bp-buy').disabled = wallet() < total;
  };
  update();
  const step = d => { shopBuy.n = clamp(shopBuy.n + d, 1, maxN()); update(); };
  $('bp-up')?.addEventListener('click', () => step(1));
  $('bp-dn')?.addEventListener('click', () => step(-1));
  inp?.addEventListener('focus', () => inp.select());
  inp?.addEventListener('click', () => inp.select());
  inp?.addEventListener('input', () => {
    const digits = inp.value.replace(/\D/g, '');
    if (digits !== inp.value) inp.value = digits;
    if (!digits) return; // 지우는 중에는 그대로 둠
    shopBuy.n = clamp(Number(digits), 1, maxN());
    if (String(shopBuy.n) !== digits) inp.value = shopBuy.n;
    update(true);
  });
  inp?.addEventListener('blur', () => { if (!inp.value) inp.value = shopBuy.n; });
  inp?.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'ArrowUp') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); step(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); $('bp-buy')?.click(); }
  });
  $('bp-cancel')?.addEventListener('click', () => { el.classList.remove('show'); shopBuy = null; });
  $('bp-buy')?.addEventListener('click', () => {
    if (!shopBuy) return;
    const v = ensureInv();
    const t2 = it.price * shopBuy.n;
    if (wallet() < t2) { toast(isS ? `S코인이 부족해요 (보유 ${wallet().toLocaleString()} / ${t2.toLocaleString()})` : 'A코인이 부족해요'); return; }
    if (it.id === 'storeTk' && capN <= 0) { toast(`보관함은 최대 ${STORE.max}명까지 늘릴 수 있어요`); return; }
    if (isS) userSetup.scoins -= t2; else userSetup.coins -= t2;
    v[it.id] += shopBuy.n;
    saveSetup();
    toast(`${it.name} ${shopBuy.n}개 구매 완료!`);
    el.classList.remove('show');
    shopBuy = null;
    renderShop();
  });
}

// ===== 상자 개봉 연출 (상자가 빛나며 열림 → 카드 등장 → 획득 아이템) =====
let boxAnim = null;
function rarityOf(id, val) {
  if (id === 'enhBox') return ['r0', 'r0', 'r1', 'r2', 'r3', 'r3', 'r3', 'r3', 'r3', 'r3', 'r3'][val] || 'r0';
  if (id === 'bsPack' || id === 'sdPack' || id === 'spPack' || id === 'mixPack') return val >= 85 ? 'r3' : val >= 75 ? 'r2' : val >= 64 ? 'r1' : 'r0';
  const order = id === 'trainBox' ? [100, 250, 500, 1000] : [1, 2, 5, 10];
  return ['r0', 'r1', 'r2', 'r3'][order.indexOf(val)] || 'r0';
}
function openBox(id, n = 1) {
  const v = ensureInv();
  n = Math.min(n, v[id]);
  if (n <= 0 || boxAnim || packFx) return;
  const isPack = id === 'bsPack' || id === 'sdPack' || id === 'spPack' || id === 'mixPack'; // 선수팩 (BS · SD · SP · SD/PC/SP 같은 방식)
  if (id === 'mixPack' && rollMixPack() == null) { toast('SD · PC · SP 선수를 준비 중이에요 — 곧 추가돼요'); return; }
  if (id === 'sdPack' && !sdPlayers().length) { toast('SD 선수를 준비 중이에요 — 곧 추가돼요'); return; }
  if (id === 'spPack' && !spPlayers().length) { toast('SP 선수를 준비 중이에요 — 곧 추가돼요'); return; }
  if (isPack && storeCount() >= storeMax()) { toast('🗄 보관함에 선수가 다 찼어요 — 방출하거나 보관함 확장권을 써 주세요', 2600); return; }
  const got = {};
  let best = 0, stopped = false;
  for (let i = 0; i < n; i++) {
    if (isPack && storeCount() >= storeMax()) { stopped = true; break; } // 중간에 꽉 차면 멈춤 (남은 팩은 그대로)
    v[id]--;
    let val;
    if (id === 'trainBox') { val = rollTable([[100, 0.5], [250, 0.35], [500, 0.1], [1000, 0.05]]); v.exp[val]++; }
    else if (id === 'enhBox') { val = rollTable(ENH_TABLE); v.enhCard[val]++; }
    else if (id === 'bsPack') { val = Math.floor(Math.random() * playerDb().length); addCard(val); } // 모든 선수 같은 확률 → 보관함
    else if (id === 'sdPack') { const L = sdPlayers(); val = L[Math.floor(Math.random() * L.length)].tid; addCard(val); } // SD 선수 같은 확률 → 보관함
    else if (id === 'spPack') { const L = spPlayers(); val = L[Math.floor(Math.random() * L.length)].tid; addCard(val); } // SP 선수 같은 확률 → 보관함
    else if (id === 'mixPack') { val = rollMixPack(); addCard(val); } // SD 80 · PC 19 · SP 1% → 보관함
    else { val = rollTable([[1, 0.5], [2, 0.3], [5, 0.15], [10, 0.05]]); v.breakTk += val; }
    got[val] = (got[val] || 0) + 1;
    best = isPack ? Math.max(best, tplOf(val).ovr) : Math.max(best, val);
  }
  saveSetup();
  renderItems();
  if (isPack) { if (stopped) toast(`🗄 보관함에 선수가 다 찼어요 — 남은 선수팩 ${v[id]}개는 그대로 있어요`, 3000); openPackFx(Object.entries(got).flatMap(([val, c]) => Array(c).fill(Number(val))), id); return; }
  const el = $('box-open');
  if (!el) return;
  const name = id === 'trainBox' ? '훈련박스' : id === 'enhBox' ? '강화 박스' : id === 'bsPack' ? 'BS 랜덤 선수팩' : '훈련돌파박스';
  const cards = Object.entries(got).sort((a, b) => b[0] - a[0]).map(([val, c]) => {
    if (id === 'bsPack') { const T = tplOf(Number(val)); return `<div class="bo-card ${rarityOf(id, T.ovr)} pk"><div class="bc-in"><small>${T.pos} · ${clubName(T.club)}</small><b>${T.ovr}</b><em>${escapeHtml(T.name)}</em></div><div class="bc-cnt">× ${c}</div></div>`; }
    const r = rarityOf(id, Number(val));
    const art = id === 'trainBox' ? expCardArt(Number(val)) : id === 'enhBox' ? enhCardArt(Number(val)) : ITEM_ART.breakTk;
    return `<div class="bo-card ${r} art"><div class="bc-art">${art}</div>${id === 'breakBox' ? `<small class="bc-sub">돌파권 ${val}장</small>` : ''}<div class="bc-cnt">× ${c}</div></div>`;
  }).join('');
  const list = Object.entries(got).sort((a, b) => b[0] - a[0]).map(([val, c]) => `<div class="bo-li"><span>${id === 'trainBox' ? `EXP +${val} 카드` : id === 'enhBox' ? `${val}강 강화 카드` : id === 'bsPack' ? `${escapeHtml(tplOf(Number(val)).name)} (${tplOf(Number(val)).pos} ${tplOf(Number(val)).ovr}) → 보관함` : `훈련 돌파권 ${val}장`}</span><b>${c}개</b></div>`).join('');
  el.innerHTML = `
    <div class="bo-title">${name} <small>${n}개 개봉</small></div>
    <div class="bo-stage">
      <div class="bo-glow ${rarityOf(id, best)}"></div>
      <div class="bo-box">${ITEM_ART[id]}<div class="bo-lid"></div></div>
      <div class="bo-beam"></div>
      <div class="bo-silhouette"></div>
      <div class="bo-cards ${Object.keys(got).length > 5 ? 'many' : ''}" id="bo-cards">${cards}</div>
      ${Object.keys(got).length > 5 ? `<div class="bo-more">← 마우스 휠로 좌우 이동 · 전체 ${Object.keys(got).length}종 →</div>` : ''}
    </div>
    <div class="bo-got"><div class="bo-gh">획득한 아이템 <b>${Object.values(got).reduce((a, b) => a + b, 0)}개</b></div><div class="bo-list">${list}</div></div>
    <div class="bo-btns">
      ${v[id] > 0 ? `<button type="button" class="btn ghost" id="bo-again">1개 더 개봉 (남은 ${v[id]}개)</button>` : ''}
      <button type="button" class="btn" id="bo-ok">확인</button>
    </div>
    <div class="bo-skip">클릭하면 건너뛰기</div>`;
  el.className = 'show s1';
  wheelX($('bo-cards')); wheelX(el.querySelector('.bo-list'));
  boxAnim = { t: [] };
  const go = (cls, ms) => boxAnim.t.push(setTimeout(() => { el.className = 'show ' + cls; }, ms));
  go('s2', 1150); go('s3', 1650); go('s4', 2350);
  boxAnim.t.push(setTimeout(() => { boxAnim = null; }, 2400));
  el.onclick = e => {
    if (e.target.id === 'bo-ok') { el.className = ''; return; }
    if (e.target.id === 'bo-again') { el.className = ''; boxAnim = null; openBox(id, 1); return; }
    if (boxAnim) { boxAnim.t.forEach(clearTimeout); boxAnim = null; el.className = 'show s4'; }
  };
}

// ===================== BS 선수팩 개봉 연출 =====================
// (예전 CSS 터널 연출 설명) → 흰 섬광 → 경기장 무대에서 공개
// 여러 장이면: 가장 오버롤 높은 선수를 메인으로, 나머지는 아래 줄(마우스 휠로 좌우 이동)
// BS 선수팩 개봉: 실제 3D 경기장에서 뽑은 선수(가장 좋은 1명)가 터널에서 걸어 나옴 → 빛 → 카드 공개 (결과 화면)
const PACK3D = {
  dark: 700,      // 어두운 터널 입구만 보이는 시간(ms)
  walk: 3200,     // 터널 안 → 경기장까지 걸어 나오는 시간(ms)
  hold: 500,      // 멈춰 선 뒤 빛이 터지기 전까지(ms)
  from: -44.5,    // 걸어 나오기 시작하는 z (터널 안쪽)
  to: -33.5,      // 멈추는 z (터널 앞 잔디)
};
let pack3d = null; // { mesh, t0, tier, done, hidden }
const packTier = ovr => (ovr >= 80 ? 't3' : ovr >= 72 ? 't2' : ovr >= 66 ? 't1' : 't0');
let packFx = null;
function wheelX(el) { el?.addEventListener('wheel', e => { if (el.scrollWidth <= el.clientWidth) return; e.preventDefault(); el.scrollLeft += (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX); }, { passive: false }); }
// SP 카드 결과 화면: 카드 둘레로 튀어 나가는 금 · 흰 조각 (첫 사진의 금빛 조각 느낌 · 겉모습만)
const SP_SHARDS = `<span class="sp-shards">${Array.from({ length: 14 }, (_, k) => `<i class="sh${k}"></i>`).join('')}</span>`;
// 선수팩 결과 화면 배경 (사용자 요청): BS = 검정에 가까운 회색(예전 SD 배경색) 하나로 — 팀 색에 따라 안 바뀜
// SD = 주황 시안 's1' 불빛 · 's2' 사선 줄무늬 · 's3' 빛줄기 · 's4' 점무늬 · 's5' 불꽃 · 's6' 크리스탈 / PC = 보라 시안 'p1' 불빛 · 'p2' 성운 · 'p3' 빛줄기 · 'p4' 크리스탈 · 'p5' 체육관 코트 · 'p6' 오로라 (style.css 끝 · 사용자가 고르면 이 값만 바꿈)
const PACK_BG = { BS: '#475569', SD: 's4', PC: 'p2' }; // 사용자 결정: SD s4 점무늬 · PC p2 성운 + 별(별 작게 · 성운 더 연하게)
function openPackFx(tids, packId = 'bsPack') {
  const el = $('pack-open');
  if (!el || !tids.length) return;
  const all = tids.map(tplOf).sort((a, b) => b.ovr - a.ovr || a.tid - b.tid);
  const best = all[0];
  const tier = packTier(best.ovr);
  el.innerHTML = `
    <div class="pk-flash"></div>
    <div class="pk-stage">
      <div class="pk-lights"></div>
      <div class="pk-banner" id="pk-banner"></div>
      <div class="pk-strip-wrap">${all.length > 1 ? `<div class="pk-strip-h">획득 선수 <b>${all.length}명</b> <small>마우스 휠로 좌우 이동 · 눌러서 크게 보기</small></div><div class="pk-strip" id="pk-strip">${all.map((T, k) => `<button type="button" class="pk-mini ${packTier(T.ovr)} ${k === 0 ? 'on' : ''}" data-k="${k}">${dexCard(T)}<small>${T.pos}</small></button>`).join('')}</div>` : ''}</div>
      <div class="pk-btns">${ensureInv()[packId] > 0 ? `<button type="button" class="btn ghost" id="pk-again">1개 더 개봉 (남은 ${ensureInv()[packId]}개)</button>` : ''}<button type="button" class="btn" id="pk-ok">확인</button></div>
    </div>
    <div class="pk-skip">클릭 · Space 건너뛰기</div>`;
  const showMain = k => {
    const T = all[k], g = foGroups(T.fo, T.pos === 'GK');
    const ty = dexKind(T), sp = ty === 'SP';
    const org = orgOf(T); // 소속 (SD · SP = 학교 · 반)
    const bg = sp ? ' sp' : ty === 'SD' ? ` sd ${PACK_BG.SD}` : ty === 'PC' ? ` pc ${PACK_BG.PC}` : ''; // BS = 팀 색 없이 검정에 가까운 회색 하나 (사용자 요청)
    $('pk-banner').innerHTML = `<div class="pkb-bg${bg}" style="--cc:${sp ? '#b8891c' : PACK_BG.BS}"></div>
      <div class="pkb-l"><b class="pkb-ovr">${T.ovr}</b><small>${T.pos} · ${escapeHtml(T.nation)}</small><em>${escapeHtml(org)}</em></div>
      <div class="pkb-card ${sp ? 'sp' : packTier(T.ovr)}">${sp ? SP_SHARDS : ''}${dexCard(T, 'big')}</div>
      <div class="pkb-r"><b class="pkb-ovr">${T.ovr}</b><div class="pkb-st">${g.map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('')}</div></div>
      <div class="pkb-name"><span>${ty} ${escapeHtml(T.name)}</span><small>${T.pos} · ${footText(T)} · ${escapeHtml(T.nation)} · ${escapeHtml(org)} → 보관함</small></div>`;
    el.querySelectorAll('.pk-mini').forEach(b => b.classList.toggle('on', Number(b.dataset.k) === k));
  };
  showMain(0);
  const spx = best.type === 'SP' ? ' spx' : ''; // SP 카드: 금 · 흰 빛 연출
  el.className = `show ${tier}${spx} p3d`;
  packFx = { t: [] };
  startPack3d(best, tier);
  const finish = () => { if (!packFx) return; packFx.t.forEach(clearTimeout); packFx = null; if (pack3d) pack3d.t0 = Math.min(pack3d.t0, performance.now() - total); /* 결과 화면 뒤로 경기장 · 선수를 계속 보여 줌 (건너뛰면 마지막 자세로) */ el.className = `show ${tier}${spx} p7`; packFx = null; setTimeout(() => { if (el.classList.contains('p7')) el.className = `show ${tier}${spx} p8`; }, 450); };
  const total = PACK3D.dark + PACK3D.walk + PACK3D.hold;
  packFx.t.push(setTimeout(finish, total));
  packFx.skip = finish;
  wheelX($('pk-strip'));
  el.onclick = e => {
    const id = e.target.closest('button')?.id;
    const mini = e.target.closest('.pk-mini');
    if (packFx) { finish(); return; }
    if (mini) { showMain(Number(mini.dataset.k)); return; }
    if (id === 'pk-ok') { el.className = ''; endPack3d(); return; }
    if (id === 'pk-again') { el.className = ''; endPack3d(); openBox(packId, 1); }
  };
}
window.addEventListener('keydown', ev => { if (packFx?.skip && ['Space', 'Enter'].includes(keyCodeOf(ev.code))) { ev.preventDefault(); packFx.skip(); } }, true);
/** 3D 입장 시작: 메뉴를 잠시 숨기고, 다른 선수 · 공은 감추고, 뽑은 선수 모델을 터널 안에 세움 */
function startPack3d(T, tier) {
  endPack3d();
  const club = TEAM_COLORS.find(c => c.id === T.club);
  const isGk = T.pos === 'GK';
  const color = isGk ? 0x84cc16 : club ? club.hex : 0xe2e8f0; // 이적시장 선수(소속 없음)는 흰 유니폼
  const mesh = createPlayerMesh(color, T.num || 10, T.pos, isGk, { height: T.height, weight: T.weight, look: lookOf(T) });
  mesh.userData.sprite.visible = false;
  const hidden = [];
  for (const o of [...allPlayers().map(p => p.mesh), referee.mesh, ballMesh, ballShadow]) if (o.visible) { o.visible = false; hidden.push(o); }
  const p = { x: 0, z: PACK3D.from, vx: 0, vz: 0, faceX: 0, faceZ: 1, num: T.num || 10, role: isGk ? 'GK' : 'ST', preferredFoot: T.foot === 'left' ? 'left' : 'right', mesh };
  pack3d = { p, t0: performance.now(), hidden, tier };
  menuRoot?.classList.add('pack3d');
  sndCheer(0.5);
}
function endPack3d() {
  if (!pack3d) return;
  disposePlayerMesh(pack3d.p.mesh);
  for (const o of pack3d.hidden) o.visible = true;
  pack3d = null;
  menuRoot?.classList.remove('pack3d');
}
/** 매 화면: 선수 걷기 + 카메라 (updateCamera에서 부름) */
function updatePack3d() {
  const P = pack3d, p = P.p, t = performance.now() - P.t0;
  const k = clamp((t - PACK3D.dark) / PACK3D.walk, 0, 1);
  const e = k < 0.85 ? k / 0.85 : 1;               // 걸어 나오다가 마지막엔 멈춰 섬
  const z = lerp(PACK3D.from, PACK3D.to, e * (2 - e) * 0.25 + e * 0.75); // 거의 일정하게 걷다가 끝에서 부드럽게 멈춤
  p.vz = z - p.z; p.vx = 0; p.z = z;
  p.mesh.position.set(0, 0, p.z);
  p.mesh.rotation.y = 0;
  p.animDt = (t - (P.lastT ?? t)) / 1000; P.lastT = t; // 새 모델 동작 재생 (실제 시간)
  animatePlayer(p);
  // 카메라: 터널 정면 잔디에서 살짝 낮게 → 선수가 나오면 조금씩 뒤로 물러나며 올라감
  const c = clamp(t / (PACK3D.dark + PACK3D.walk + PACK3D.hold), 0, 1);
  camera.position.set(Math.sin(c * 1.2) * 1.6, lerp(1.2, 2.1, c), lerp(-29.5, -27.5, c));
  camLook.set(0, lerp(1.6, 1.2, c), lerp(-40, p.z, Math.min(1, c * 1.4)));
  camera.lookAt(camLook);
}
// ===== 숫자가 촤르륵 올라가는 표시 =====
function animNum(el, to) {
  if (!el) return;
  const from = Number(el.dataset.v ?? to);
  el.dataset.v = to;
  if (from === to || typeof requestAnimationFrame === 'undefined') { el.textContent = to.toLocaleString(); return; }
  const t0 = performance.now(), dur = 650;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e).toLocaleString();
    if (k < 1 && el.dataset.v == to) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ===== 패널이 열릴 때 부드럽게 등장 =====
function panelEnter(el) {
  if (!el) return;
  el.classList.remove('enter');
  void el.offsetWidth;
  el.classList.add('enter');
  clearTimeout(el._enterT);
  el._enterT = setTimeout(() => el.classList.remove('enter'), 900);
}
