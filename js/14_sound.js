// APEX FOOTBALL — 14_sound.js
// 사운드 (Web Audio 합성)
// (main.js가 js/ 파일들을 순서대로 한 번에 실행 — 모든 파일이 같은 전역 이름을 같이 씀. 순서는 main.js의 GAME_FILES)
'use strict';
// ===== 사운드: 전부 Web Audio로 합성 (외부 파일 없음) =====
const SETTINGS_KEY = 'apexFootball.settings.v2';
const settings = Object.assign({ master: 0, bgm: 0, sfx: 0, crowd: 0, aspect: '16:9' }, /* 기본은 소리 꺼짐 */ (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch (e) { return {}; } })());
rebuildKeymap();
relabelAllKeys(); // 가이드 · 파워슛 안내의 키 이름을 바뀐 키로
/** 게임 화면 비율: UI를 고정 해상도(높이 900 기준)로 만들고 창에 맞춰 통째로 확대/축소 — 어느 컴퓨터든 같은 배치, 휠 없이
 *  남는 곳은 검은 여백 · '꽉 채우기'는 높이 900에 창 비율대로 폭을 맞춤 */
const ASPECTS = { '16:9': [1600, 900], '16:10': [1600, 1000], '21:9': [2100, 900], '4:3': [1600, 1200] };
let stageScale = 1;
function applyAspect() {
  if (!wrap) return;
  const W = innerWidth, H = innerHeight;
  const [bw, bh] = ASPECTS[settings.aspect] || [Math.round(900 * W / H), 900];
  const sc = Math.min(W / bw, H / bh);
  stageScale = sc;
  Object.assign(wrap.style, { width: `${bw}px`, height: `${bh}px`, transform: `scale(${sc})`, left: `${Math.floor((W - bw * sc) / 2)}px`, top: `${Math.floor((H - bh * sc) / 2)}px` });
  wrap.style.setProperty?.('--vh', `${bh / 100}px`);
  document.documentElement.style.setProperty('--gs', String(sc)); // 게임 화면 배율 (body에 붙은 말풍선 크기용)
  camera.aspect = bw / bh;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * sc, 1.5));
  renderer.setSize(bw, bh);
}
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* 저장 불가 */ } }
const AU = { ctx: null, master: null, bgm: null, sfx: null, crowd: null, noise: null, amb: null, ambGain: null, dist: null, bgmOn: false, bgmT: 0, bgmStep: 0, drumNext: 0 };
function initAudio() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = AU.ctx = new C();
    AU.master = ctx.createGain(); AU.master.connect(ctx.destination);
    // 전체가 너무 크지 않게 살짝 눌러 줌
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(AU.master);
    for (const k of ['bgm', 'sfx', 'crowd']) { AU[k] = ctx.createGain(); AU[k].connect(comp); }
    // 노이즈 버퍼 (관중·그물·킥)
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { // 핑크 노이즈
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
    }
    AU.noise = buf;
    // 경기장 잔향 (넓은 공간 울림): 생성한 임펄스 응답
    const irLen = Math.floor(ctx.sampleRate * 3.2);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const dd = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const tt = i / ctx.sampleRate;
        dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.2) * (tt < 0.02 ? tt / 0.02 : 1) * 0.55;
      }
    }
    AU.verb = ctx.createConvolver(); AU.verb.buffer = ir;
    const verbOut = ctx.createGain(); verbOut.gain.value = 0.55;
    AU.verb.connect(verbOut); verbOut.connect(AU.crowd);
    // 관중 웅성거림: 여러 사람 목소리(성대 진동 + 모음 공명)를 겹친 소리 — 지직거리는 노이즈 대신
    AU.ambGain = ctx.createGain(); AU.ambGain.gain.value = 0;
    const amb = vowelBank(ctx, 520, 1450, 2500);
    amb.out.connect(AU.ambGain);
    AU.ambGain.connect(AU.crowd);
    const ambVerb = ctx.createGain(); ambVerb.gain.value = 0.6; AU.ambGain.connect(ambVerb); ambVerb.connect(AU.verb);
    for (let i = 0; i < 18; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = 110 + Math.random() * 190;
      const jit = ctx.createOscillator(), jg = ctx.createGain(); jit.frequency.value = 0.3 + Math.random() * 1.2; jg.gain.value = 6 + Math.random() * 14;
      jit.connect(jg); jg.connect(o.frequency);
      const vg = ctx.createGain(); vg.gain.value = 0.02;
      const am = ctx.createOscillator(), ag = ctx.createGain(); am.frequency.value = 0.15 + Math.random() * 0.9; ag.gain.value = 0.02;
      am.connect(ag); ag.connect(vg.gain);
      o.connect(vg); vg.connect(amb.in);
      o.start(); jit.start(); am.start();
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const breath = ctx.createGain(); breath.gain.value = 0.25;
    src.connect(breath); breath.connect(amb.in); src.start();
    // 기타용 디스토션
    const ws = ctx.createWaveShaper(); const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 14) * 0.9; }
    ws.curve = curve; AU.distCurve = curve;
    applyVolumes();
  } catch (e) { AU.ctx = null; }
}
function applyVolumes() {
  if (!AU.ctx) return;
  const t = AU.ctx.currentTime;
  AU.master.gain.setTargetAtTime(settings.master, t, 0.05);
  AU.bgm.gain.setTargetAtTime(settings.bgm * 0.5, t, 0.05);
  AU.sfx.gain.setTargetAtTime(settings.sfx, t, 0.05);
  AU.crowd.gain.setTargetAtTime(settings.crowd, t, 0.05);
}
window.addEventListener('pointerdown', initAudio);
window.addEventListener('keydown', initAudio);

/** 모음 공명(포먼트) 3개를 가진 필터 묶음 — 사람 목소리 느낌 */
function vowelBank(ctx, f1, f2, f3) {
  const inp = ctx.createGain(), out = ctx.createGain();
  const fs = [];
  for (const [f, q, g] of [[f1, 5, 1], [f2, 7, 0.55], [f3, 9, 0.22]]) {
    const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
    const gg = ctx.createGain(); gg.gain.value = g * 2.2;
    inp.connect(b); b.connect(gg); gg.connect(out); fs.push(b);
  }
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  const o2 = ctx.createGain(); out.connect(lp); lp.connect(o2);
  return { in: inp, out: o2, f: fs };
}
/** 군중 목소리: n명이 동시에 모음을 내지름 (와~ / 오~). 모음이 from → to 로 바뀜 */
function crowdShout({ n = 34, dur = 3, from = [320, 760, 2300], to = [780, 1250, 2600], pitchLo = 140, pitchHi = 380, rise = 1.25, fall = 0.85, gain = 0.5, spread = 0.35, verb = 0.8, t = 0 }) {
  const ctx = AU.ctx, t0 = ctx.currentTime + t;
  const bank = vowelBank(ctx, from[0], from[1], from[2]);
  bank.f.forEach((b, i) => { b.frequency.setValueAtTime(from[i], t0); b.frequency.exponentialRampToValueAtTime(to[i], t0 + 0.35); });
  const out = ctx.createGain(); out.gain.value = gain;
  bank.out.connect(out); out.connect(AU.crowd);
  const vs = ctx.createGain(); vs.gain.value = verb; out.connect(vs); vs.connect(AU.verb);
  for (let i = 0; i < n; i++) {
    const st = t0 + Math.random() * spread;
    const f = pitchLo + Math.random() * (pitchHi - pitchLo);
    const o = ctx.createOscillator(); o.type = Math.random() < 0.5 ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(f, st);
    o.frequency.exponentialRampToValueAtTime(f * rise, st + 0.3 + Math.random() * 0.2);
    o.frequency.exponentialRampToValueAtTime(f * rise * fall, st + dur);
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 4 + Math.random() * 3; vg.gain.value = f * 0.025;
    vib.connect(vg); vg.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, st);
    g.gain.exponentialRampToValueAtTime(0.06, st + 0.12 + Math.random() * 0.1);
    g.gain.setValueAtTime(0.06, st + dur * (0.45 + Math.random() * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
    o.connect(g); g.connect(bank.in);
    o.start(st); vib.start(st); o.stop(st + dur + 0.05); vib.stop(st + dur + 0.05);
  }
  // 숨소리(목소리 거친 결) 약간
  const s = ctx.createBufferSource(); s.buffer = AU.noise;
  const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(0.35, t0 + 0.2); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(ng); ng.connect(bank.in); s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
}
function noiseHit(dest, { t = 0, dur = 0.3, type = 'bandpass', freq = 1000, q = 1, gain = 0.3, attack = 0.005, rate = 1 }) {
  const ctx = AU.ctx; const t0 = ctx.currentTime + t;
  const s = ctx.createBufferSource(); s.buffer = AU.noise; s.playbackRate.value = rate;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
  return f;
}
function tone(dest, { t = 0, f = 440, f2 = null, dur = 0.2, type = 'sine', gain = 0.2, attack = 0.005, release = null }) {
  const ctx = AU.ctx; const t0 = ctx.currentTime + t;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + (release ?? dur));
  o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + (release ?? dur) + 0.05);
  return o;
}
const sfxOk = () => AU.ctx && AU.ctx.state === 'running';
/** 공 차는 소리 */
function sndKick(power = 0.5) {
  if (!sfxOk()) return;
  const p = clamp(power, 0.1, 1.4);
  tone(AU.sfx, { f: 150 + p * 40, f2: 55, dur: 0.12, gain: 0.25 + p * 0.25 });
  noiseHit(AU.sfx, { dur: 0.07, freq: 1800, q: 0.8, gain: 0.12 + p * 0.15 });
}
/** 그물 출렁이는 소리 */
function sndNet(power = 0.6) {
  if (!sfxOk()) return;
  noiseHit(AU.sfx, { dur: 0.55, freq: 3200, q: 0.5, gain: 0.12 + power * 0.12, attack: 0.02 });
  noiseHit(AU.sfx, { t: 0.04, dur: 0.4, type: 'highpass', freq: 5000, q: 0.3, gain: 0.06 });
}
/** 골대 맞는 소리 */
function sndPost() {
  if (!sfxOk()) return;
  for (const [f, g] of [[620, 0.18], [1310, 0.09], [2240, 0.05]]) tone(AU.sfx, { f, dur: 0.9, gain: g, type: 'sine' });
  noiseHit(AU.sfx, { dur: 0.06, freq: 2500, gain: 0.15 });
}
/** 휘슬: kind 'short' | 'long' | 'half'(짧게 두 번) | 'end'(세 번, 마지막 길게) */
function sndWhistle(kind = 'short') {
  if (!sfxOk()) return;
  const parts = kind === 'long' ? [[0, 0.9]] : kind === 'half' ? [[0, 0.35], [0.5, 0.9]] : kind === 'end' ? [[0, 0.35], [0.5, 0.35], [1.0, 1.2]] : [[0, 0.4]];
  for (const [t, dur] of parts) {
    const o = tone(AU.sfx, { t, f: 2650, dur, type: 'square', gain: 0.05, attack: 0.02 });
    const lfo = AU.ctx.createOscillator(), lg = AU.ctx.createGain();
    lfo.frequency.value = 30; lg.gain.value = 140; lfo.connect(lg); lg.connect(o.frequency);
    lfo.start(AU.ctx.currentTime + t); lfo.stop(AU.ctx.currentTime + t + dur + 0.05);
  }
}
/** 관중 함성 "와아아!" (골·좋은 장면) */
function sndCheer(power = 1) {
  if (!sfxOk()) return;
  crowdShout({ n: 40, dur: 4.2 * Math.min(1.2, power), gain: 0.55 * power, rise: 1.3, fall: 0.8 });
  crowdShout({ n: 20, dur: 3.2, gain: 0.3 * power, pitchLo: 260, pitchHi: 520, t: 0.15 }); // 높은 목소리 (환호)
}
/** 관중 탄식·놀라는 소리 "오오~" */
function sndOoh(power = 1) {
  if (!sfxOk()) return;
  crowdShout({ n: 30, dur: 1.9, from: [420, 820, 2400], to: [460, 760, 2300], pitchLo: 150, pitchHi: 340, rise: 1.15, fall: 0.62, gain: 0.5 * power, spread: 0.2 });
}
/** 서포터 큰북: 여러 명이 함께 치는 깊고 웅장한 소리 (+ 경기장 울림) */
function sndDrum(t = 0, g = 0.5) {
  if (!sfxOk()) return;
  const ctx = AU.ctx;
  const bus = ctx.createGain(); bus.gain.value = g;
  bus.connect(AU.crowd);
  const vs = ctx.createGain(); vs.gain.value = 0.9; bus.connect(vs); vs.connect(AU.verb);
  for (let k = 0; k < 3; k++) { // 북 3개가 살짝 어긋나게
    const t0 = ctx.currentTime + t + k * 0.012 + Math.random() * 0.01;
    const f = 62 + k * 9 + Math.random() * 4;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.9, t0); o.frequency.exponentialRampToValueAtTime(f, t0 + 0.06);
    o.frequency.exponentialRampToValueAtTime(f * 0.85, t0 + 0.8);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.55, t0 + 0.005); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
    o.connect(og); og.connect(bus); o.start(t0); o.stop(t0 + 0.95);
    // 북 가죽 배음
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2.7, t0); o2.frequency.exponentialRampToValueAtTime(f * 2.2, t0 + 0.2);
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.12, t0); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
    o2.connect(g2); g2.connect(bus); o2.start(t0); o2.stop(t0 + 0.3);
    // 채 닿는 소리
    const s = ctx.createBufferSource(); s.buffer = AU.noise;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.5, t0); sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
    s.connect(lp); lp.connect(sg); sg.connect(bus); s.start(t0, Math.random()); s.stop(t0 + 0.1);
  }
}
/** 서포터 나팔 (응원 팡파르) */
function sndHorn(t = 0) {
  if (!sfxOk()) return;
  const seq = [[392, 0.16], [523, 0.16], [659, 0.16], [784, 0.34], [659, 0.14], [784, 0.6]];
  let tt = t;
  for (const [f, d] of seq) {
    const o = tone(AU.crowd, { t: tt, f, dur: d * 0.95, type: 'sawtooth', gain: 0.07, attack: 0.03 });
    const o2 = tone(AU.verb, { t: tt, f, dur: d * 0.95, type: 'sawtooth', gain: 0.05, attack: 0.03 }); o2.detune.value = 8;
    const vib = AU.ctx.createOscillator(), vg = AU.ctx.createGain();
    vib.frequency.value = 6; vg.gain.value = 5; vib.connect(vg); vg.connect(o.frequency);
    vib.start(AU.ctx.currentTime + tt); vib.stop(AU.ctx.currentTime + tt + d);
    tt += d;
  }
}
/** 경기 중 응원 (북 박자 · 가끔 나팔) — 매 프레임 호출 */
function updateCrowdAudio(now) {
  if (!AU.ctx) return;
  const inMatch = !inMenus() && phase !== 'intro';
  const target = inMatch ? 0.5 + crowdExcite * 0.9 : 0;
  AU.ambGain.gain.setTargetAtTime(target, AU.ctx.currentTime, 0.4);
  if (!sfxOk() || !inMatch || paused) return;
  if (now > AU.drumNext) {
    // 둥·둥·둥둥둥 — 홈 서포터 응원 박자
    const hype = crowdExcite > 0.3;
    const beats = hype ? [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1] : [0, 0.5, 1.0, 1.25, 1.5];
    for (const b of beats) sndDrum(b, hype ? 0.75 : 0.6);
    // 북 박자에 맞춰 서포터들이 "오!" 하고 외침
    if (hype || Math.random() < 0.5) crowdShout({ n: 22, dur: 0.5, from: [450, 800, 2400], to: [700, 1150, 2500], pitchLo: 150, pitchHi: 260, rise: 1.1, fall: 0.9, gain: 0.25, spread: 0.06, t: beats[beats.length - 1] + 0.05 });
    if (Math.random() < (hype ? 0.6 : 0.15)) sndHorn(hype ? 0.1 : 1.8);
    AU.drumNext = now + (hype ? 2000 : 5500 + Math.random() * 7000);
  }
}

// ----- 로비 배경음악: 신나는 록 밴드 (오리지널) — 디스토션 일렉기타 2대(좌/우) · 리드 기타 · 베이스 · 드럼 -----
const BGM_BPM = 182;
const E2 = 40;
// 구성 (마디 단위): 인트로 리프 2 → 벌스 4 → 코러스 4 → 벌스 4 → 코러스 4 → 기타 솔로 4 → 코러스 4
const BGM_FORM = ['intro', 'intro', 'verse', 'verse', 'verse', 'verse', 'chorus', 'chorus', 'chorus', 'chorus',
  'verse', 'verse', 'verse', 'verse', 'chorus', 'chorus', 'chorus', 'chorus', 'solo', 'solo', 'solo', 'solo', 'chorus', 'chorus', 'chorus', 'chorus'];
// 벌스 리프 (8분음표, 근음 · m=뮤트) — 직접 만든 리프
const RIFF = [
  [E2, 'm'], [E2, 'm'], [E2 + 3, 'o'], [E2, 'm'], [E2 + 5, 'o'], [E2, 'm'], [E2 + 7, 'o'], [E2 + 5, 'o'],
  [E2, 'm'], [E2, 'm'], [E2 + 3, 'o'], [E2, 'm'], [E2 + 10, 'o'], [E2 + 8, 'o'], [E2 + 7, 'o'], [E2 + 5, 'o'],
];
const CHORUS = [E2, E2 + 8, E2 + 3, E2 + 10]; // E5 – C5 – G5 – D5
const CH_LEAD = [ // 코러스 리드 (8분음표 · 0 쉼)
  79, 0, 79, 81, 83, 0, 81, 79,   76, 0, 76, 79, 81, 0, 79, 76,
  74, 0, 76, 79, 81, 0, 83, 86,   83, 0, 81, 79, 81, 0, 0, 0,
];
const SOLO = [88, 86, 83, 81, 83, 86, 88, 91, 88, 86, 83, 86, 83, 81, 79, 81, 83, 81, 79, 76, 79, 81, 83, 86, 88, 91, 93, 91, 88, 86, 88, 0];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function bgmBus() {
  if (AU.rock) return AU.rock;
  const ctx = AU.ctx;
  const mk = pan => {
    const ws = ctx.createWaveShaper(); ws.curve = AU.distCurve; ws.oversample = '2x';
    const pre = ctx.createGain(); pre.gain.value = 2.2;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
    const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1600; mid.Q.value = 0.9; mid.gain.value = 5;
    const cab = ctx.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 4800; cab.Q.value = 0.8;
    const out = ctx.createGain(); out.gain.value = 0.16;
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    pre.connect(ws); ws.connect(hp); hp.connect(mid); mid.connect(cab); cab.connect(out);
    if (p) { p.pan.value = pan; out.connect(p); p.connect(AU.bgm); } else out.connect(AU.bgm);
    return pre;
  };
  AU.rock = { gL: mk(-0.7), gR: mk(0.7), lead: mk(0) };
  return AU.rock;
}
function gtrChord(t, root, dur, mute, side) {
  const ctx = AU.ctx, bus = bgmBus();
  const inp = side < 0 ? bus.gL : bus.gR;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(mute ? 0.5 : 0.75, t + 0.004);
  g.gain.exponentialRampToValueAtTime(mute ? 0.02 : 0.25, t + (mute ? 0.09 : dur * 0.9));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = mute ? 900 : 6000;
  g.connect(lp); lp.connect(inp);
  for (const iv of [0, 7, 12]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.value = mtof(root + iv); o.detune.value = side * 7 + (Math.random() - 0.5) * 6;
    o.connect(g); o.start(t + (side > 0 ? 0.008 : 0)); o.stop(t + dur + 0.02);
  }
}
function gtrLead(t, note, dur, bend = false) {
  const ctx = AU.ctx, bus = bgmBus();
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.42, t + 0.01);
  g.gain.setValueAtTime(0.42, t + dur * 0.8);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(bus.lead);
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(mtof(bend ? note - 2 : note), t);
  if (bend) o.frequency.exponentialRampToValueAtTime(mtof(note), t + Math.min(0.12, dur * 0.5));
  const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 6.2; vg.gain.value = dur > 0.25 ? 9 : 2;
  vib.connect(vg); vg.connect(o.frequency);
  o.connect(g); o.start(t); vib.start(t); o.stop(t + dur + 0.02); vib.stop(t + dur + 0.02);
}
function bgmBass(t, root, dur) {
  const ctx = AU.ctx;
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(root - 12);
  const ws = ctx.createWaveShaper(); ws.curve = AU.distCurve;
  const pre = ctx.createGain(); pre.gain.value = 0.6;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(pre); pre.connect(ws); ws.connect(lp); lp.connect(g); g.connect(AU.bgm); o.start(t); o.stop(t + dur + 0.02);
}
function bgmDrum(t, kind, vel = 1) {
  const ctx = AU.ctx;
  if (kind === 'k') { // 킥: 저음 + 비터 클릭
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    g.gain.setValueAtTime(0.75 * vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(AU.bgm); o.start(t); o.stop(t + 0.25);
    noiseAt(t, 0.015, 'highpass', 3000, 0.25 * vel);
  } else if (kind === 's') { // 스네어: 몸통 + 쇠줄
    const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    og.gain.setValueAtTime(0.35 * vel, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(og); og.connect(AU.bgm); o.start(t); o.stop(t + 0.14);
    noiseAt(t, 0.2, 'bandpass', 2600, 0.6 * vel, 0.6);
  } else if (kind === 'h') noiseAt(t, 0.035, 'highpass', 8000, 0.13 * vel);
  else if (kind === 'o') noiseAt(t, 0.18, 'highpass', 7000, 0.12 * vel);
  else if (kind === 'c') { noiseAt(t, 1.6, 'highpass', 5000, 0.32 * vel, 0.3); noiseAt(t, 0.9, 'bandpass', 9000, 0.15 * vel); } // 크래시
  else if (kind === 'r') noiseAt(t, 0.3, 'bandpass', 6000, 0.09 * vel, 2); // 라이드
  else if (kind === 't1' || kind === 't2') { // 탐 필인
    const o = ctx.createOscillator(), g = ctx.createGain();
    const f = kind === 't1' ? 180 : 120;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.2);
    g.gain.setValueAtTime(0.5 * vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g); g.connect(AU.bgm); o.start(t); o.stop(t + 0.3);
  }
}
function noiseAt(t, dur, type, freq, gain, q = 0.8) {
  const ctx = AU.ctx;
  const s = ctx.createBufferSource(); s.buffer = AU.noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(AU.bgm); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
/** 로비에서만 재생: 앞부분을 미리 예약 (8분음표 단위) */
function updateBgm() {
  if (!AU.ctx || AU.ctx.state !== 'running') return;
  const want = inMenus();
  const ctx = AU.ctx;
  if (want && !AU.bgmOn) { AU.bgmOn = true; AU.bgmT = ctx.currentTime + 0.1; AU.bgmStep = 0; AU.bgm.gain.cancelScheduledValues(ctx.currentTime); AU.bgm.gain.setTargetAtTime(settings.bgm * 0.5, ctx.currentTime, 0.2); }
  if (!want && AU.bgmOn) { AU.bgmOn = false; AU.bgm.gain.setTargetAtTime(0, ctx.currentTime, 0.25); return; }
  if (!AU.bgmOn) return;
  const e8 = 60 / BGM_BPM / 2;
  while (AU.bgmT < ctx.currentTime + 0.3) {
    const st = AU.bgmStep, t = AU.bgmT;
    const barN = Math.floor(st / 8), b8 = st % 8;
    const part = BGM_FORM[barN % BGM_FORM.length];
    const prevPart = BGM_FORM[(barN - 1 + BGM_FORM.length) % BGM_FORM.length];
    const nextPart = BGM_FORM[(barN + 1) % BGM_FORM.length];
    const lastOfPart = nextPart !== part;
    if (part === 'intro' || part === 'verse') {
      const [root, kind] = RIFF[(barN % 2) * 8 + b8];
      const mute = kind === 'm';
      gtrChord(t, root, mute ? e8 * 0.9 : e8 * 1.6, mute, -1);
      if (part === 'verse') gtrChord(t, root, mute ? e8 * 0.9 : e8 * 1.6, mute, 1);
      if (part === 'verse') bgmBass(t, root, e8 * 0.85);
    } else {
      const root = part === 'solo' ? [E2, E2 + 3, E2 + 5, E2 + 7][barN % 4] : CHORUS[barN % 4];
      // 코러스: 열린 파워코드를 8분음표로 힘차게
      gtrChord(t, root, e8 * 1.05, false, -1);
      gtrChord(t, root, e8 * 1.05, false, 1);
      bgmBass(t, root, e8 * 0.9);
      if (part === 'chorus') { const n = CH_LEAD[(barN % 4) * 8 + b8]; if (n) gtrLead(t, n, e8 * (CH_LEAD[(barN % 4) * 8 + b8 + 1] === 0 ? 1.9 : 0.95), b8 === 0); }
      else { // 솔로: 16분음표 속주
        const i = ((barN % 4) * 16 + b8 * 2) % SOLO.length;
        if (SOLO[i]) gtrLead(t, SOLO[i], e8 * 0.48, b8 % 4 === 0);
        if (SOLO[i + 1]) gtrLead(t + e8 / 2, SOLO[i + 1], e8 * 0.48);
      }
    }
    // 드럼
    if (part !== 'intro' || barN % BGM_FORM.length === 1) {
      const loud = part === 'chorus' || part === 'solo';
      if (b8 === 0 && prevPart !== part) bgmDrum(t, 'c');
      if (lastOfPart && b8 >= 4) { // 필인
        bgmDrum(t, b8 < 6 ? 't1' : 't2'); bgmDrum(t + e8 / 2, b8 < 6 ? 't1' : 't2', 0.8);
        if (b8 === 7) bgmDrum(t, 's');
      } else if (part === 'intro') { if (b8 >= 4) { bgmDrum(t, 's', 0.6); bgmDrum(t + e8 / 2, 's', 0.7); } }
      else {
        if (b8 === 0 || b8 === 3 || b8 === 4 || (loud && b8 === 7)) bgmDrum(t, 'k');
        if (b8 === 2 || b8 === 6) bgmDrum(t, 's');
        bgmDrum(t, loud ? 'r' : 'h', b8 % 2 ? 0.7 : 1);
        if (loud && b8 === 4 && barN % 2 === 1) bgmDrum(t, 'c', 0.6);
      }
    }
    AU.bgmT += e8; AU.bgmStep++;
  }
}

const pick = a => a[Math.floor(Math.random() * a.length)];
// 해설은 삭제됨 — 호출부는 그대로 두고 아무것도 하지 않음
const comm = new Proxy({}, { get: () => () => {} });
function commStop() {}
