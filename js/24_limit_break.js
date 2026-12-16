// APEX FOOTBALL — 24_limit_break.js
// 한계 돌파 · 특훈/재분배 화면 · 선수 상세 정보 · 구단 레벨 · 구단 관리 · 개발자 모드
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===================== 한계 돌파 =====================
/** 한계 돌파 카드 지급 (보상 · 개발자 모드 공용) */
function giveLimitBreakCard(exp, n = 1) {
  if (!LB_CARD_EXPS.includes(exp) || !(n > 0)) return false;
  const v = ensureInv();
  v.lbCard[exp] = (v.lbCard[exp] || 0) + Math.floor(n);
  saveSetup();
  return true;
}
const lbCardCls = e => 'x' + (LB_CARD_EXPS.indexOf(e) + 1); // 색: 낮을수록 회색/파랑 → 높을수록 빨강/금색
/** 재료 판정: 대상 카드 r에 카드 m을 넣을 수 있나 (자기 자신 · 스쿼드 등록 카드 불가, 선수 · 시즌 · 종류가 모두 같아야 함) */
function isLbMaterial(r, m) {
  if (r === m || inSquad(m)) return false;
  const R = ensureRoster(), a = R[r], b = R[m];
  return !!a && !!b && a.tid === b.tid && a.season === b.season && a.type === b.type;
}
/** EXP 계산: 지금 돌파 횟수 · 게이지 + 추가 EXP → 결과 (넘친 EXP는 다음 단계로 이월, 최대 횟수를 넘는 EXP는 소멸) */
function lbCalc(count, exp, add) {
  let c = count, e = exp + add, gained = 0;
  while (e >= LB_EXP_NEED && c < LB_MAX) { e -= LB_EXP_NEED; c++; gained++; }
  let wasted = 0;
  if (c >= LB_MAX) { wasted = e; e = 0; }
  return { count: c, exp: e, gained, wasted };
}
let lbUi = { dup: [], lbc: {} };
const lbAddExp = () => lbUi.dup.length * LB_DUP_EXP + Object.entries(lbUi.lbc).reduce((a, [e, n]) => a + Number(e) * n, 0);
function lbMaterials(r) {
  const v = ensureInv();
  const dups = userSetup.roster.map((_, m) => m).filter(m => isLbMaterial(r, m) && !lbUi.dup.includes(m)).map(m => ({ k: 'd' + m, exp: LB_DUP_EXP, m }));
  const cards = LB_CARD_EXPS.map(e => ({ k: 'c' + e, exp: e, left: (v.lbCard[e] || 0) - (lbUi.lbc[e] || 0) })).filter(x => x.left > 0);
  return [...dups, ...cards].sort((a, b) => b.exp - a.exp); // 기본 정렬: 경험치 높은 순
}
function lbToggle(k) {
  const r = trainUi.sel, t = userSetup.train[r];
  if (lbCount(t) >= LB_MAX) return;
  if (k[0] === 'd') { const m = Number(k.slice(1)); if (isLbMaterial(r, m) && !lbUi.dup.includes(m)) lbUi.dup.push(m); }
  else { const e = Number(k.slice(1)), v = ensureInv(); if ((lbUi.lbc[e] || 0) < (v.lbCard[e] || 0)) lbUi.lbc[e] = (lbUi.lbc[e] || 0) + 1; }
  renderTraining();
}
function lbRemove(k) {
  if (k[0] === 'd') lbUi.dup = lbUi.dup.filter(m => m !== Number(k.slice(1)));
  else { const e = Number(k.slice(1)); if (lbUi.lbc[e] > 1) lbUi.lbc[e]--; else delete lbUi.lbc[e]; }
  renderTraining();
}
function lbConfirm() {
  const add = lbAddExp();
  if (!add) return;
  const el = $('sq-confirm');
  const t = userSetup.train[trainUi.sel], res = lbCalc(lbCount(t), t.lbExp || 0, add);
  el.innerHTML = `<div class="sqc-box"><div class="sqc-h">재료 카드가 사라집니다</div>
    <p>선택한 재료(${lbUi.dup.length ? `선수 카드 ${lbUi.dup.length}장` : ''}${lbUi.dup.length && Object.keys(lbUi.lbc).length ? ' · ' : ''}${Object.entries(lbUi.lbc).map(([e, n]) => `EXP ${e} ×${n}`).join(' · ')})를 사용해 <b>EXP +${add}</b>를 얻어요.<br>한계 돌파 <b>${res.gained}회</b> 예정${res.wasted ? ` · <b style="color:#f87171">초과된 EXP ${res.wasted}는 소멸됩니다</b>` : ''}</p>
    <div class="sqc-btns"><button type="button" class="btn ghost" id="lbc-no">취소</button><button type="button" class="btn" id="lbc-yes">한계 돌파</button></div></div>`;
  el.classList.add('show');
  $('lbc-no')?.addEventListener('click', () => el.classList.remove('show'));
  $('lbc-yes')?.addEventListener('click', () => { el.classList.remove('show'); doLimitBreak(); });
}
function doLimitBreak() {
  const v = ensureInv();
  const uid = userSetup.roster[trainUi.sel].uid;
  const add = lbAddExp();
  const t = userSetup.train[trainUi.sel];
  const before = enhCap(t);
  const res = lbCalc(lbCount(t), t.lbExp || 0, add);
  for (const [e, n] of Object.entries(lbUi.lbc)) v.lbCard[e] = Math.max(0, (v.lbCard[e] || 0) - n); // 한계 돌파 카드 차감
  removeCards(lbUi.dup);                                                                    // 재료 선수 카드 삭제
  trainUi.sel = Math.max(0, userSetup.roster.findIndex(c => c.uid === uid)); trainUi.stick = trainUi.sel;
  const tt = userSetup.train[trainUi.sel];
  tt.lb = res.count; tt.lbExp = res.exp;
  lbUi = { dup: [], lbc: {} };
  saveSetup();
  renderTraining();
  lbFx(trainUi.sel, before, enhCap(tt), res);
}
/** 성공 연출: 카드가 빛나고 자물쇠가 풀림 · 여러 번 돌파면 상한 숫자가 차례로 올라감 */
function lbFx(r, from, to, res) {
  const el = $('lb-fx');
  if (!el) return;
  const card = fcCard(r, rStats(r), 'big');
  el.innerHTML = `<div class="lbfx-box"><div class="lbfx-card">${card}</div><div class="lbfx-r"><div class="lbfx-lock">${to > from ? '🔒' : '✦'}</div><div class="lbfx-num">+${from}강</div>
    <div class="lbfx-t">${to > from ? `한계 돌파 성공!` : '돌파 EXP 충전'}</div><div class="lbfx-s">${to > from ? `강화 상한선 +${from}강 → +${to}강` : `게이지 ${res.exp} / ${LB_EXP_NEED}`}</div>
    <button type="button" class="btn" id="lbfx-ok">확인</button></div></div>`;
  el.classList.add('show');
  const lock = el.querySelector('.lbfx-lock'), num = el.querySelector('.lbfx-num');
  let c = from;
  const tick = () => {
    if (c >= to) return;
    c++;
    lock.classList.remove('open'); void lock.offsetWidth; lock.textContent = '🔒'; lock.classList.add('open');
    setTimeout(() => { lock.textContent = '🔓'; }, 260);
    num.textContent = `+${c}강`; num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop');
    if (c < to) setTimeout(tick, 700);
  };
  setTimeout(tick, 450);
  $('lbfx-ok')?.addEventListener('click', () => el.classList.remove('show'));
}
function lbPage(s, card, v) {
  const r = trainUi.sel, t = s.t;
  const cnt = lbCount(t), cap = enhCap(t), exp = t.lbExp || 0;
  if (cnt >= LB_MAX) {
    return `<div class="spt"><div class="spt-l">${card}</div><div class="spt-r"><div class="spt-h">한계 돌파</div>
      <div class="lb-top"><div class="lb-arrow"><b>+${cap}</b></div></div>
      <div class="spt-lock">✦ 최대 돌파 완료 (${LB_MAX}회) — 강화 상한 +${ENH_MAX}강</div>
      <div class="lb-btns"><button type="button" class="btn brk-go" disabled>최대 돌파 완료</button></div></div></div>`;
  }
  const add = lbAddExp(), res = lbCalc(cnt, exp, add);
  const pctCur = Math.min(100, exp / LB_EXP_NEED * 100);
  const pctNew = res.gained ? 100 : Math.min(100, (exp + add) / LB_EXP_NEED * 100);
  const slotItems = [...lbUi.dup.map(m => `<button type="button" class="lb-slot dup" data-k="d${m}" title="눌러서 빼기"><span class="mini">${pname(m)}</span><i>+${LB_DUP_EXP}</i></button>`),
    ...Object.entries(lbUi.lbc).map(([e, n]) => `<button type="button" class="lb-slot ${lbCardCls(Number(e))}" data-k="c${e}" title="눌러서 하나 빼기"><b>EXP ${e}</b><i>×${n}</i></button>`)].join('');
  const mats = lbMaterials(r);
  const list = mats.map(x => x.m != null
    ? `<button type="button" class="lbm dup" data-k="${x.k}"><span class="lbm-c">${escapeHtml(pname(x.m))}<small>${cardTpl(x.m).pos} · ${[ensureRoster()[x.m]?.type || CARD_TYPE, ensureRoster()[x.m]?.season].filter(Boolean).join(' ')}</small></span><i>EXP ${x.exp}</i></button>`
    : `<button type="button" class="lbm ${lbCardCls(x.exp)}" data-k="${x.k}"><span class="lbm-c"><b>${x.exp}</b><small>한계 돌파 카드 ×${x.left}</small></span><i>EXP ${x.exp}</i></button>`).join('')
    || '<div class="lb-empty">재료로 쓸 수 있는 카드가 없어요 (같은 선수 카드는 보관함에 있어야 하고, 라인업에 등록된 카드는 쓸 수 없어요)</div>';
  return `<div class="spt"><div class="spt-l">${card}<div class="spt-now">현재 ${enhLv(t)}강 · 상한 ${cap}강 · 돌파 ${cnt}/${LB_MAX}회</div></div><div class="spt-r lb-r">
    <div class="spt-h">한계 돌파</div>
    <div class="lb-top"><div class="lb-arrow big"><b>+${cap}</b><span>→</span>${res.gained ? `<b class="open">🔓 +${Math.min(ENH_MAX, ENH_BASE_MAX + res.count)}</b>` : `<b class="locked">🔒 +${cap + 1}</b>`}</div><div class="lb-lockt ${res.gained ? 'ok' : ''}">${res.gained ? `돌파 ${res.gained}회 · 강화 상한 +${cap}강 → +${Math.min(ENH_MAX, ENH_BASE_MAX + res.count)}강` : `${cap + 1}단계 강화단계 잠김`}</div></div>
    <div class="lb-gauge"><div class="lb-fill new" style="width:${pctNew}%"></div><div class="lb-fill" style="width:${pctCur}%"></div><span>${exp}${add ? ` <em>+${add}</em>` : ''} / ${LB_EXP_NEED}</span></div>
    <div class="lb-prev">${add ? `얻게 될 EXP <b>+${add}</b> · 돌파 <b>${res.gained}회</b> 예정${res.gained ? ` (상한 +${Math.min(ENH_MAX, ENH_BASE_MAX + res.count)}강)` : ''}${res.wasted ? ` · <b class="warn">초과된 EXP는 소멸됩니다 (${res.wasted})</b>` : ''}` : '재료를 고르면 얻게 될 EXP가 여기 보여요'}</div>
    <div class="lb-slots">${slotItems || '<span class="lb-guide">다음 카드를 재료로 사용 가능합니다<br>- 한계 돌파 카드<br>- 동일 선수, 동일 시즌, 동일 종류 카드</span>'}</div>
    <div class="lb-list">${list}</div>
    <div class="lb-btns"><button type="button" class="btn ghost" id="lb-clear">모두 비우기</button><button type="button" class="btn brk-go" id="lb-go" ${add ? '' : 'disabled'}>한계 돌파</button></div>
  </div></div>`;
}
function spPage(s, card, mode = 'sp') {
  const t = s.t;
  const raw = k => s.fo[k] - (t.sp?.[k] || 0); // 특훈 빼고 (기본 + 훈련)
  const val = (k, n) => n ? `${raw(k)} <em class="sp-up">(+${n})</em>` : `${raw(k)}`;
  const full = SP_UNLOCK_LV;
  const stats = spPool(trainUi.sel);
  let right;
  const hasSp = Object.keys(t.sp || {}).length > 0;
  if (mode === 'sp' && hasSp && !spUi.res) {
    right = `<div class="spt-p">이 선수는 특훈을 마쳤어요. 결과를 다시 뽑으려면 <b>특훈 재분배</b>를 이용하세요.</div><div class="spt-done">${Object.entries(t.sp).map(([k, n]) => `<div><span data-tip="${statTip(k)}" data-tipk="${k}">${statLabel(k)}</span><b>+${n}</b></div>`).join('')}</div><button type="button" class="btn brk-go" id="sp-to-rd">특훈 재분배로</button>`;
  } else if (mode === 'sprd' && !hasSp) {
    right = `<div class="spt-lock">특훈을 한 선수만 특훈 재분배를 할 수 있어요</div>`;
  } else if (t.lv < full) {
    right = `<div class="spt-lock">🔒 특훈은 훈련 레벨 ${full}을 달성하면 열려요<br><small>현재 훈련 LV ${t.lv} / ${trainMax(t)} · 훈련 돌파로 최대 레벨을 ${full}까지 올리세요</small></div>`;
  } else if (spUi.res) {
    const col = (title, sp, pk) => `<div class="spt-col" data-pick="${pk}"><div class="h">${title}</div>${Object.entries(sp).map(([k, n]) => `<div class="r"><span data-tip="${statTip(k)}" data-tipk="${k}">${statLabel(k)}</span><b>${val(k, n)}</b></div>`).join('') || '<div class="r">없음</div>'}</div>`;
    right = `<div class="spt-p">기존 특훈과 새 특훈 결과 중 하나를 고르세요.</div><div class="spt-res">${col('기존 특훈 유지', t.sp, 'keep')}${col('새 특훈 적용', spUi.res, 'new')}</div>`;
  } else {
    right = `<div class="spt-p">올리고 싶은 능력치 <b>1개</b>를 고르세요. 고른 능력치는 <b>+1~3</b>, 고르지 않은 능력치 중 <b>2개</b>가 각각 <b>+1~2</b> 랜덤으로 올라요.<br>다시 특훈하면 기존 결과와 새 결과 중 고를 수 있어요.</div>
      <div class="spt-grid">${stats.map(k => `<button type="button" class="spt-st ${spUi.k === k ? 'on' : ''}" data-k="${k}"><span data-tip="${statTip(k)}" data-tipk="${k}">${statLabel(k)}</span><small>${raw(k)}${t.sp?.[k] ? `<em>+${t.sp[k]}</em>` : ''}</small></button>`).join('')}</div>
      <div class="spt-cost">${Object.keys(t.sp || {}).length ? `<span>✦ 특훈 재분배권 1개 사용</span><span>보유 ${ensureInv().spTk}개</span>` : '<span>첫 특훈은 무료예요</span>'}</div>
      <button type="button" class="btn brk-go" id="sp-go" ${spUi.k ? '' : 'disabled'}>${Object.keys(t.sp || {}).length ? '특훈 재분배' : '특훈'}</button>`;
  }
  return `<div class="spt"><div class="spt-l">${card}<div class="spt-now">현재 특훈: ${Object.keys(t.sp || {}).length ? Object.entries(t.sp).map(([k, n]) => `${statLabel(k)} ${val(k, n)}`).join(' · ') : '없음'}</div></div><div class="spt-r"><div class="spt-h">${mode === 'sprd' ? '특훈 재분배' : '특훈'}</div>${right}</div></div>`;
}
function redistPage(s, card, v) {
  const t = s.t;
  return `<div class="rdt"><div class="rdt-l">${card}</div><div class="rdt-r"><div class="rdt-h">훈련 재분배</div>
    <div class="rdt-p">훈련으로 오른 능력치 <b>+${trainSum(t)}</b>를 ${s.pos} 주요 능력치 중 고른 ${Math.min(7, s.keys.length)}개 능력치에 다시 랜덤으로 나눠요. 결과를 보고 기존/재분배 중 고를 수 있어요.</div>
    <div class="rdt-grid">${s.keys.map(k => `<div class="rdt-st"><span data-tip="${statTip(k)}" data-tipk="${k}">${statLabel(k)}</span><b>+${t.bonus[k] || 0}</b></div>`).join('')}</div>
    <div class="spt-cost"><span>🔄 훈련 재분배권 <b>${v.redist}</b>개 보유</span></div>
    <button type="button" class="btn brk-go" id="tr-redist">훈련 재분배</button></div></div>`;
}

// ----- 상세 정보 (FC식 총 능력치 · 포지션 주요 능력치) -----
const STAT_DESC = {
  sprint: '전력 질주 시 선수의 최고 속력을 결정합니다.', accel: '최고 속력에 도달하는 시간을 결정합니다.',
  agility: '드리블 · 몸싸움 시 균형 유지와 빠른 동작에 영향을 줍니다.', balance: '태클 돌파 · 몸싸움 · 밀고 당기기에서 균형 유지에 영향을 줍니다.',
  jump: '헤딩 경합과 공중볼 경합에서 이길 확률에 영향을 줍니다.', stamina: '경기 중 얼마나 지치는지를 결정합니다.',
  strength: '몸싸움 · 볼 보호 · 공중볼 경합 등 물리적 경합에 영향을 줍니다.', aggression: '태클과 압박을 얼마나 적극적으로 하는지 영향을 줍니다.',
  composure: '압박받는 상황에서 패스 · 슛을 얼마나 침착하게 하는지 영향을 줍니다.', interceptions: '근처의 패스를 차단하고 루즈볼을 간수하는 데 영향을 줍니다.',
  positioning: '공격 시 적절한 위치를 잡고 침투하는 판단에 영향을 줍니다.', reactions: '공의 궤적을 읽고 빠르게 반응하는 데 영향을 줍니다.',
  vision: '주변을 잘 인식해 짧은 패스 · 긴 패스 · 스루 패스를 정확하게 합니다.', ballControl: '공 컨트롤 시 공이 덜 튀어 나갑니다.',
  dribbling: '볼 터치와 드리블 턴이 빨라지고 태클을 당해도 공을 잘 간수합니다.', crossing: '크로스의 속도와 정확도에 영향을 줍니다.',
  longPass: '로빙 패스의 정확도에 영향을 줍니다.', shortPass: '짧은 패스의 속도와 정확도에 영향을 줍니다.',
  curve: '슛 · 패스 시 공이 얼마나 휘는지에 영향을 줍니다. (프리킥 · 감아차기)', shotPower: '슈팅의 최고 속력을 결정합니다.',
  longShots: '먼 거리에서 슈팅할 때 정확도를 결정합니다.', finishing: '슈팅 정확도에 영향을 주며 골대와의 거리에 따라 반영 비중이 달라집니다.',
  freekick: '프리킥 정확도에 영향을 줍니다.', penalty: '페널티킥 정확도에 영향을 줍니다.',
  heading: '헤딩 슈팅의 정확도와 헤딩 반응에 영향을 줍니다.', volleys: '바운드되는 공을 슈팅할 때 정확도에 영향을 줍니다.',
  marking: '드리블하는 상대에 대한 반응과 압박 거리에 영향을 줍니다.', slideTackle: '슬라이딩 태클의 정확도에 영향을 줍니다.',
  standTackle: '스탠딩 태클의 정확도에 영향을 줍니다.', gkDiving: '빠르고 정확한 다이빙에 영향을 줍니다.',
  gkHandling: '공을 쳐내기보다 손으로 잡아내는 데 영향을 줍니다.', gkKick: '골킥 · 펀트가 얼마나 멀리 가는지 결정합니다.',
  gkPos: '여러 슈팅을 막을 수 있는 위치를 정확하게 잡는 데 영향을 줍니다.', gkReflex: '슛에 반응하는 속도에 영향을 줍니다.',
};
/** 능력치에 마우스를 올리면 나오는 설명 (말풍선: 이름 + 설명) */
(() => {
  const tip = document.createElement('div'); tip.id = 'stat-tip'; document.body.appendChild(tip);
  document.addEventListener('mouseover', e => {
    const el = e.target.closest?.('[data-tip]');
    if (!el || !el.dataset.tip) { tip.classList.remove('show'); return; }
    tip.innerHTML = `<b>${FO_LABEL[el.dataset.tipk] || ''}</b>${el.dataset.tip}`;
    const r = el.getBoundingClientRect();
    tip.classList.add('show');
    const w = tip.offsetWidth, h = tip.offsetHeight;
    // 게임 화면(검은 여백 제외) 안에만 — 위에 자리가 없으면 아래로
    const g = wrap.getBoundingClientRect(), L = Math.max(0, g.left) + 6, T = Math.max(0, g.top) + 6, R = Math.min(innerWidth, g.right) - 6, B = Math.min(innerHeight, g.bottom) - 6;
    tip.style.left = `${clamp(r.left, L, Math.max(L, R - w))}px`;
    tip.style.top = `${r.top - h - 6 < T ? Math.min(r.bottom + 6, B - h) : r.top - h - 6}px`;
  });
})();
/** 능력치에 마우스를 올리면 나오는 설명 */
const statTip = k => (STAT_DESC[k] || '').replace(/"/g, '&quot;');
let pdTab = 'all';
function openPlayerInfo(i, showBd = false) {
  const el = $('pinfo');
  if (!el) return;
  ensureInv();
  const s = statsOf(i); // i = 선수단 번호
  const t = s.t;
  const full = fullLv(i), spLv = SP_UNLOCK_LV;
  const add = k => (t.bonus?.[k] || 0) + (t.sp?.[k] || 0) + s.enh;
  const keySet = new Set(s.keys);
  const cols = FO_COLS.map(col => col.filter(k => pdTab === 'all' || keySet.has(k))).filter(c => c.length);
  const statCols = cols.map(col => `<div class="pdc">${col.map(k => `<div class="pdc-r"><span data-tip="${statTip(k)}" data-tipk="${k}">${FO_LABEL[k]}</span><b class="${add(k) ? 'up' : ''}">${s.fo[k]}</b></div>`).join('')}</div>`).join('');
  const spSum = Object.values(t.sp || {}).reduce((a, b) => a + b, 0);
  const row = (lab, val, cell) => `<div class="pd-row"><div class="k"><span>${lab}</span>${cell}</div><div class="v">${val}</div></div>`;
  const bdRow = k => `<div class="bd-r" data-k="${k}"><span data-tip="${statTip(k)}" data-tipk="${k}">${FO_LABEL[k]}</span><i>${s.base[k]}</i><i class="${t.bonus?.[k] ? 'plus' : 'z'}">${t.bonus?.[k] || 0}</i><i class="${t.sp?.[k] ? 'plus' : 'z'}">${t.sp?.[k] || 0}</i><i class="${s.enh ? 'plus' : 'z'}">${s.enh}</i><b>${s.fo[k]}</b></div>`;
  const bdHead = '<div class="bd-r bd-h"><span>능력치</span><i>기본</i><i>훈련</i><i>특훈</i><i>강화</i><b>종합</b></div>';
  const third = Math.ceil(FO_KEYS.length / 3);
  const bd = `<div class="pd-bd"><div class="pd-bd-h"><span>능력치 상세 <small>기본 + 훈련 + 특훈 + 강화 = 종합</small></span><button type="button" id="pd-bd-x">✕</button></div>
    <div class="bd-grid">${[0, 1, 2].map(c => `<div>${bdHead}${FO_KEYS.slice(c * third, (c + 1) * third).map(bdRow).join('')}</div>`).join('')}</div>
    <div class="bd-desc" id="bd-desc"><b>${FO_LABEL[s.keys[0]]}</b> ${STAT_DESC[s.keys[0]]}</div></div>`;
  el.innerHTML = `<div class="pd-box">
    <button type="button" class="pd-x" id="pd-x">✕</button>
    <div class="pd-l">
      ${fcCard(i, s, 'big')}
      <div class="pd-nav"><button type="button" id="pd-prev">«</button><span>${rosterOrder().indexOf(i) + 1} / ${rosterOrder().length}</span><button type="button" id="pd-next">»</button></div>
    </div>
    <div class="pd-r">
      <div class="pd-head">${badgeHtml(cardTypeOf(i))}<span class="nm">${pname(i)}</span><span style="color:#94a3b8;font-weight:700">${escapeHtml(teamName(true))} · ${footText(s.slot)}</span><span class="ps">${s.slot.label}</span></div>
      ${row('훈련', t.lv, `<span class="pd-bar"><i style="width:${t.lv / full * 100}%"></i><em>${t.lv >= trainMax(t) ? 'MAX' : `${t.lv} / ${trainMax(t)}`}</em></span>`)}
      <div class="pd-two">
        ${row('훈련 돌파', t.brk, `<span class="pd-pips">${Array.from({ length: brkMax(i) }, (_, k) => `<i class="${k < t.brk ? 'on' : ''}"></i>`).join('')}</span>`)}
        ${row('특훈', spSum ? `+${spSum}` : '-', `<span class="pd-sp">${t.lv < spLv ? `훈련 ${spLv}레벨 달성 시 해금` : spText(t.sp)}</span>`)}
      </div>
      <div class="pd-grp">${foGroups(s.fo, s.isGk).map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('')}</div>
      <div class="pd-tabs"><button type="button" data-t="all" class="${pdTab === 'all' ? 'on' : ''}">총 능력치</button><button type="button" data-t="pos" class="${pdTab === 'pos' ? 'on' : ''}">${s.pos} · 오버롤 ${s.ovr}</button></div>
      <div class="pd-stats" id="pd-stats" title="눌러서 능력치 상세 보기"><div class="hint">눌러서 능력치 상세 보기 ›</div><div class="pdc-wrap">${statCols}</div></div>
      <div class="pd-btns"><button type="button" class="btn" id="pd-pm">선수 관리</button><button type="button" class="btn ghost" id="pd-close">닫기</button></div>
    </div>
    ${showBd ? bd : ''}
  </div>`;
  el.classList.add('show');
  const close = () => el.classList.remove('show');
  $('pd-x')?.addEventListener('click', close);
  $('pd-close')?.addEventListener('click', close);
  { const ord = rosterOrder(), k = ord.indexOf(i), n = ord.length;
    $('pd-prev')?.addEventListener('click', () => openPlayerInfo(ord[(k + n - 1) % n]));
    $('pd-next')?.addEventListener('click', () => openPlayerInfo(ord[(k + 1) % n])); }
  $('pd-stats')?.addEventListener('click', () => openPlayerInfo(i, true));
  $('pd-bd-x')?.addEventListener('click', () => openPlayerInfo(i, false));
  $('pd-pm')?.addEventListener('click', () => openPlayerMenu(i));
  el.querySelectorAll('.pd-tabs button').forEach(b => b.addEventListener('click', () => { pdTab = b.dataset.t; openPlayerInfo(i); }));
  el.querySelectorAll('.bd-r[data-k]').forEach(r => r.addEventListener('mouseenter', () => { const d = $('bd-desc'); if (d) d.innerHTML = `<b>${FO_LABEL[r.dataset.k]}</b> ${STAT_DESC[r.dataset.k] || ''}`; }));
  el.querySelector('.pd-box').style.animation = showBd ? 'none' : '';
}

// ----- 구단 레벨 -----
const clubNeed = lv => 300 + 150 * (lv - 1);
function ensureClub() {
  if (!userSetup.club || typeof userSetup.club !== 'object') userSetup.club = {};
  const c = userSetup.club;
  c.lv = Math.max(1, Math.floor(c.lv || 1));
  c.exp = Math.max(0, Math.floor(c.exp || 0));
  if (!c.founded) c.founded = readAccounts()[currentUser]?.created || Date.now();
  return c;
}
/** 경기 EXP: 승 120 · 무 70 · 패 40 + 득점당 10 (최대 60) */
/** 레벨 업 보상: 매 레벨 훈련박스 10 · 훈련돌파박스 5 / 5의 배수 +훈련 재분배권 1 / 10의 배수 +특훈 재분배권 1 */
function levelReward(lv) {
  const r = { trainBox: 10, breakBox: 5 };
  if (lv % 5 === 0) r.redist = 1;
  if (lv % 10 === 0) r.spTk = 1;
  return r;
}
const REWARD_NAME = { trainBox: '훈련박스', breakBox: '훈련돌파박스', redist: '훈련 재분배권', spTk: '특훈 재분배권' };
const rewardText = r => Object.entries(r).map(([k, n]) => `${REWARD_NAME[k]} ${n}개`).join(' · ');
function addClubExp(n) {
  const c = ensureClub();
  const from = c.lv;
  const v = ensureInv();
  const got = {};
  c.exp += n;
  while (c.exp >= clubNeed(c.lv)) {
    c.exp -= clubNeed(c.lv); c.lv++;
    for (const [k, q] of Object.entries(levelReward(c.lv))) { v[k] = (v[k] || 0) + q; got[k] = (got[k] || 0) + q; }
  }
  lastLevelReward = got;
  return c.lv - from;
}
let lastLevelReward = {};
// ----- 구단 관리 (정보) -----
function openClubInfo() {
  phase = 'club_info';
  showMenuPanel('club');
  const el = $('club-body');
  if (!el) return;
  const c = ensureClub();
  const home = colorById(userSetup.colorId || 'blue');
  const d = new Date(c.founded);
  const lg = currentLeague();
  const pct = Math.min(100, c.exp / clubNeed(c.lv) * 100);
  el.innerHTML = `
    <div class="ci-top">
      <div class="ci-crest"><svg viewBox="0 0 64 72">${crestSvg(home.css, escapeHtml(teamName(true).slice(0, 1)))}</svg></div>
      <div class="ci-name"><b>${escapeHtml(teamName(true))}</b><span>감독 ${escapeHtml(currentUser || '-')}</span>
        <div class="ci-lv"><span class="lvb">Lv.${c.lv}</span><span class="ci-bar"><i style="width:${pct}%"></i></span><small>${c.exp.toLocaleString()} / ${clubNeed(c.lv).toLocaleString()} EXP</small></div></div>
    </div>
    <div class="ci-grid">
      <div class="ci-card"><small>구단 창단일</small><b>${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.</b></div>
      <div class="ci-card"><small>구단 레벨</small><b>Lv.${c.lv}</b></div>
      <div class="ci-card"><small>현재 전술</small><b>${userSetup.formation}</b></div>
      <div class="ci-card"><small>팀 평균 오버롤</small><b>${teamOvr()}</b></div>
      <div class="ci-card"><small>팀 컬러</small><b><span class="ci-sw" style="background:${home.css}"></span>${home.name}</b></div>
      <div class="ci-card"><small>참가 리그</small><b>${lg.name}</b></div>
    </div>
    <div class="ci-note">경기를 하면 구단 EXP를 얻어요 — 승리 120 · 무승부 70 · 패배 40 · 득점당 +10 (최대 60)</div>
    <div class="ci-rw"><b>다음 레벨 보상 (Lv.${c.lv + 1})</b> ${rewardText(levelReward(c.lv + 1))}<small>매 레벨 훈련박스 10 · 훈련돌파박스 5 / 5레벨마다 +훈련 재분배권 / 10레벨마다 +특훈 재분배권</small></div>
    <div class="ci-btns"><button type="button" class="btn" id="btn-club-color">🎨 팀 컬러 바꾸기</button></div>`;
  $('btn-club-color')?.addEventListener('click', () => openClubSetup(false));
}

// ----- 개발자 모드: 로비에서 M 7번 -----
let devTaps = 0, devT = 0;
function devTap() {
  const now = performance.now();
  if (now - devT > 2500) devTaps = 0;
  devT = now;
  if (++devTaps >= 7) {
    devTaps = 0;
    const v = ensureInv();
    // 개발자 지급 (예전 지급량 기준: 코인 ×100 · 나머지 ×10)
    const DEV = { coins: 10000000, scoins: 10000, breakTk: 10000, redist: 200, spTk: 100, enhBox: 200, lbEach: 30, lb1000: 100, exp1000: 1000, expSmall: 100, bsPack: 100, sdPack: 100, spPack: 100, mixPack: 100, trainBox: 100, breakBox: 100, enhCard: 10 };
    userSetup.coins = (userSetup.coins || 0) + DEV.coins;
    v.breakTk += DEV.breakTk;
    v.redist += DEV.redist;
    v.spTk += DEV.spTk;
    v.enhBox += DEV.enhBox;
    v.bsPack += DEV.bsPack;
    v.sdPack += DEV.sdPack; v.spPack = (v.spPack || 0) + DEV.spPack; v.mixPack = (v.mixPack || 0) + DEV.mixPack;
    userSetup.scoins = (userSetup.scoins || 0) + DEV.scoins;
    v.trainBox += DEV.trainBox;
    v.breakBox += DEV.breakBox;
    for (let l = 1; l <= ENH_CARD_MAX; l++) v.enhCard[l] = (v.enhCard[l] || 0) + DEV.enhCard;
    for (const e of LB_CARD_EXPS) giveLimitBreakCard(e, e === 1000 ? DEV.lb1000 : DEV.lbEach); // 한계 돌파 카드는 지금은 개발자 모드에서만
    v.exp[1000] += DEV.exp1000;
    for (const e of [100, 250, 500]) v.exp[e] += DEV.expSmall;
    saveSetup();
    updateLobby?.();
    toast('🛠 개발자 모드: A코인 1,000만 · 돌파권 1만 · 재분배권 200 · 특훈 재분배권 100 · 강화 박스 200 · BS · SD · SP 선수팩 100 · 한계 돌파 카드(1000 ×100 · 나머지 ×30) · EXP 카드 · 훈련/돌파 박스 100 · 강화 카드 1~10강 ×10 지급', 4000);
  }
}
