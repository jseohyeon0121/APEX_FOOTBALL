// =====================================================================
//  APEX FOOTBALL — 밸런스 측정 실행 (Node.js + Playwright, 테스트 전용)
//  사용:  node tools/balance/run.js match 28          ← CPU 대 CPU 28경기 → 팀당 경기당 평균
//         node tools/balance/run.js shots 40          ← 슛 기계: 거리 × 구석 × 슛 종류, 칸마다 40번
//         node tools/balance/run.js all 28 40 out.json
//  옵션(환경 변수): THREE=three 패키지 폴더 또는 build/three.module.js 경로(인터넷 없이 · addons도 같이) · PORT(기본 8790)
//  게임 폴더를 이 스크립트가 직접 서빙함 (python 서버 필요 없음). 결과 JSON은 마지막 인자 파일로 저장.
// =====================================================================
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '../..')); // ROOT = 다른 버전 게임 폴더(전후 비교용)
const PORT = +(process.env.PORT || 8790);
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };
const [mode = 'match', a1 = '28', a2 = '40', outFile] = process.argv.slice(2);

function serve() {
  return http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(PORT);
}

async function openGame(b) {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  if (process.env.THREE) { // three 패키지 폴더(또는 build/three.module.js) — 선수 모델을 읽는 addons(GLTFLoader 등)도 같은 패키지에서
    const base = process.env.THREE.endsWith('.js') ? path.resolve(path.dirname(process.env.THREE), '..') : process.env.THREE;
    await p.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(base, r.request().url().split(/three@[^/]+/)[1] || '/build/three.module.js')) }));
  }
  const errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/`);
  await p.waitForSelector('#menu-intro', { state: 'visible' });
  // 테스트 계정 만들기 → 구단(블루) 창단
  await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  await p.fill('#login-id', 'bal' + Date.now() % 1e6); await p.fill('#login-pw', '1234'); await p.click('#btn-register'); await p.waitForTimeout(600);
  await p.click('#color-grid > *:nth-child(1)'); await p.fill('#club-name-input', '측정'); await p.click('#btn-club-save'); await p.waitForTimeout(900);
  for (let i = 0; i < 4; i++) { if (await p.evaluate(() => !!document.querySelector('#ctut-ask.show'))) await p.click('#ctut-skip'); await p.waitForTimeout(150); }
  await p.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'hook.js'), 'utf8') });
  return { p, errs };
}

const avg = (R, f) => R.reduce((s, r) => s + f(r), 0) / R.length;
function summarize(R) {
  const both = k => avg(R, r => (r[k][0] + r[k][1]) / 2);
  const ev = k => avg(R, r => (r.ev[k] || 0) / 2); // 팀당
  const evM = k => avg(R, r => r.ev[k] || 0);     // 경기당 (양 팀 합)
  const goals = both('score'), sot = both('sot');
  return {
    경기: R.length,
    '팀당 경기당': { 슈팅: +both('shots').toFixed(2), 유효슈팅: +sot.toFixed(2), 득점: +goals.toFixed(2), 패스: +both('passes').toFixed(1), 파울: +both('fouls').toFixed(2), 경고: +both('yellows').toFixed(2), 퇴장: +both('reds').toFixed(3) },
    '경기당(양 팀 합)': {
      선방: +avg(R, r => r.sot[0] + r.sot[1] - r.score[0] - r.score[1]).toFixed(2),
      블록: +evM('block').toFixed(2), 코너킥: +evM('sp_corner').toFixed(2), 프리킥: +evM('sp_freekick').toFixed(2), 페널티킥: +evM('sp_penalty').toFixed(2),
      '뺏기(태클)': +evM('stealTackle').toFixed(2), '뺏기(몸으로)': +evM('stealBody').toFixed(2), '몸으로 뺏기 시도': +evM('bodyTry').toFixed(2),
      '태클 시도': +evM('tackleTry').toFixed(2), '태클 성공': +evM('tackleWin').toFixed(2),
      '파울(태클/몸)': +evM('foulTackle').toFixed(2), '파울(차징)': +evM('foulCharge').toFixed(2),
      헤딩: +evM('header').toFixed(2), 공중볼경합: +evM('aerial').toFixed(2), '공중볼 수비 승': +evM('aerialDef').toFixed(2),
      크로스: +evM('cross').toFixed(2), '크로스 성공': +(evM('cross_success') + evM('cross_success_other')).toFixed(2), '크로스 가로채기': +evM('cross_intercept').toFixed(2), '크로스 공격 헤딩': +evM('crossHeadAtt').toFixed(2), '크로스 수비 헤딩': +evM('crossHeadDef').toFixed(2), '크로스 키퍼 잡음': +evM('crossGk').toFixed(2),
      '첫 터치 튐': +evM('heavyTouch').toFixed(2), '드리블 놓침': +evM('dribLose').toFixed(2), 루즈볼: +evM('loose').toFixed(2),
    },
    오류: R.filter(r => r.err).map(r => r.err).slice(0, 3),
  };
}

(async () => {
  const srv = serve();
  const b = await chromium.launch();
  const out = {};
  try {
    const { p, errs } = await openGame(b);
    if (mode === 'match' || mode === 'all') {
      const R = [];
      for (let m = 0; m < +a1; m++) {
        const r = await p.evaluate(tr => { window.__bal.trace = tr; return window.__bal.match(); }, !!process.env.TRACE);
        R.push(r);
        process.stderr.write(`경기 ${m + 1}/${a1}  ${r.score.join(':')}  슈팅 ${r.shots.join('/')}  ${r.err ? '오류 ' + r.err.slice(0, 80) : ''}\n`);
      }
      out.match = summarize(R);
      out.matchRaw = R;
    }
    if (mode === 'shots' || mode === 'all') {
      const n = +(mode === 'all' ? a2 : a1);
      const T = {};
      for (const kind of ['shoot', 'finesse', 'power']) for (const d of [8, 12, 16, 22, 28]) for (const aim of ['up', 'center']) {
        const r = await p.evaluate(([k, a, dd, nn]) => window.__bal.shots(k, a, dd, nn), [kind, aim, d, n]);
        const key = `${kind} ${aim} ${d}m`;
        T[key] = { 골: Math.round(r.goal / r.n * 100), 선방: Math.round(r.save / r.n * 100), 빗나감: Math.round(r.miss / r.n * 100), n: r.n, 잡기: r.catch, 쳐내기: r.punch };
        process.stderr.write(`${key}  골 ${T[key].골}%  선방 ${T[key].선방}%  빗나감 ${T[key].빗나감}%  잡기 ${r.catch} · 쳐내기 ${r.punch}\n`);
      }
      out.shots = T;
      // 파워슛 게이지 위치별 (빨강 0~0.12 · 노랑 0.12~0.46 · 초록 0.46~0.66 · 노랑 0.66~0.78 · 빨강 0.78~)
      const P = {};
      for (const t of [0.05, 0.2, 0.35, 0.44, 0.56, 0.7, 0.76, 0.9]) {
        const r = await p.evaluate(([nn, tt]) => window.__bal.shots('power', 'up', 18, nn, { t: tt }), [n, t]);
        P['t=' + t] = { 골: Math.round(r.goal / r.n * 100), 선방: Math.round(r.save / r.n * 100), 빗나감: Math.round(r.miss / r.n * 100), n: r.n };
        process.stderr.write(`파워슛 18m 위쪽 구석 게이지 ${t}  골 ${P['t=' + t].골}%  빗나감 ${P['t=' + t].빗나감}%\n`);
      }
      out.powerGauge = P;
      // 골 결정력별 (일반 D · 16m · 위쪽 구석)
      const F = {};
      for (const fin of [40, 60, 80, 100, 130]) {
        const r = await p.evaluate(([nn, ff]) => window.__bal.shots('shoot', 'up', 16, nn, { fin: ff }), [n, fin]);
        F['결정력 ' + fin] = { 골: Math.round(r.goal / r.n * 100), 선방: Math.round(r.save / r.n * 100), 빗나감: Math.round(r.miss / r.n * 100), n: r.n };
        process.stderr.write(`D 16m 위쪽 구석 결정력 ${fin}  골 ${F['결정력 ' + fin].골}%  빗나감 ${F['결정력 ' + fin].빗나감}%\n`);
      }
      out.finishing = F;
    }
    out.consoleErrors = errs.slice(0, 10);
  } finally { await b.close(); srv.close(); }
  const { matchRaw, ...show } = out;
  console.log(JSON.stringify(show, null, 1));
  if (outFile) fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
})();
