// 합치기 실행: node tools/anim_lab/build.js
//   SRC=원본 폴더(비공개 저장소 APEX_MODEL_SRC를 받은 곳, 기본 ../apex_model_src)
//   OUT=결과 폴더(기본 assets/models) · ALL=1 이면 Mixamo 동작 전부(확인용 — 공개 저장소엔 1단계 동작만)
//   THREE=three 패키지 폴더(인터넷이 막힌 곳에서만 — package/ 경로)
// 원본은 이 컴퓨터 안에서만 읽고(서버 없음 · Playwright가 파일을 바로 넘김), 결과 glb 2개만 만듦.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const HERE = __dirname, APP = path.resolve(HERE, '../..');
const SRC = path.resolve(process.env.SRC || path.join(APP, '../apex_model_src'));
const OUT = path.resolve(process.env.OUT || path.join(APP, 'assets/models'));

// ===== 넣을 동작 (1단계 M1) =====
const UAL1 = 'UAL1_Standard.glb', MXD = 'mixamo/';
const CLIPS = [
  { name: 'idle', file: UAL1, anim: 'Idle_Loop', loop: true, label: 'Quaternius UAL1 Idle_Loop' },
  { name: 'walk', file: UAL1, anim: 'Walk_Loop', loop: true, label: 'Quaternius UAL1 Walk_Loop' },
  { name: 'jog', file: UAL1, anim: 'Jog_Fwd_Loop', loop: true, label: 'Quaternius UAL1 Jog_Fwd_Loop' },
  { name: 'sprint', file: UAL1, anim: 'Sprint_Loop', loop: true, label: 'Quaternius UAL1 Sprint_Loop' },
  { name: 'shot', mirror: 'shot_L', file: MXD + 'Kick Soccerball.fbx', kick: 'r', inPlace: true, label: 'Mixamo Kick Soccerball' },
  { name: 'run_shot', mirror: 'run_shot_L', file: MXD + 'Strike Foward Jog.fbx', kick: 'r', inPlace: true, label: 'Mixamo Strike Foward Jog' },
];
// 나중 단계용 (ALL=1 일 때만 — 옮기기가 잘 되는지 미리 확인)
const LATER = [
  ['pass', 'Soccer Pass', 'r'], ['header', 'Header'], ['tackle', 'Soccer Tackle'], ['throw_in', 'Throw In'], ['mx_jog', 'Jog Forward', null, true],
  ['off_idle', 'Offensive Idle', null, false, true], ['gk_idle', 'Goalkeeper Idle', null, false, true], ['gk_side', 'Goalkeeper Sidestep'], ['gk_catch', 'Goalkeeper Catch'],
  ['gk_dive', 'Goalkeeper Diving Save', null, false, false, 'gk_dive_L'], ['gk_block', 'Goalkeeper Body Block'], ['gk_scoop', 'Goalkeeper Scoop'], ['gk_miss', 'Goalkeeper Miss'],
  ['gk_pass', 'Goalkeeper Pass'], ['gk_dropkick', 'Goalkeeper Drop Kick', 'r'], ['gk_place', 'Goalkeeper Placing Ball'], ['gk_throw', 'Goalie Throw'],
].map(([name, f, kick, inPlace, loop, mirror]) => ({ name, file: MXD + f + '.fbx', kick, inPlace: inPlace ?? true, loop: !!loop, mirror, label: 'Mixamo ' + f }));
const HAIR = [['glTF (Godot -Unreal)/Hair_Buzzed.gltf', 'hair_buzzed'], ['glTF (Godot -Unreal)/Hair_SimpleParted.gltf', 'hair_parted'],
  ['glTF (Godot -Unreal)/Hair_Long.gltf', 'hair_long'], ['glTF (Godot -Unreal)/Hair_Beard.gltf', 'beard']];

const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.png': 'image/png', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.fbx': 'application/octet-stream' };
const serve = (root) => r => {
  const f = path.join(root, decodeURIComponent(new URL(r.request().url()).pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: 'nf' });
  r.fulfill({ contentType: TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', body: fs.readFileSync(f) });
};

(async () => {
  if (!fs.existsSync(path.join(SRC, UAL1))) throw new Error('원본 폴더를 못 찾음: ' + SRC);
  const b = await chromium.launch(); const p = await b.newPage();
  if (process.env.THREE) await p.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(process.env.THREE, r.request().url().split('three@0.160.0/')[1])) }));
  await p.route('http://lab/**', serve(HERE)); await p.route('http://src/**', serve(SRC));
  const logs = []; p.on('console', m => { if (m.type() !== 'log') logs.push(m.type() + ': ' + m.text()); }); p.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  await p.goto('http://lab/build.html'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  const cfg = { character: 'Godot - UE/Superhero_Male_FullBody.gltf', clips: process.env.ALL ? CLIPS.concat(LATER) : CLIPS, hair: HAIR };
  const r = await p.evaluate(c => window.build(c), cfg);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'apex_anims.glb'), Buffer.from(r.anims, 'base64'));
  fs.writeFileSync(path.join(OUT, 'apex_player.glb'), Buffer.from(r.player, 'base64'));
  console.log(JSON.stringify(r.report, null, 1));
  for (const f of ['apex_player.glb', 'apex_anims.glb']) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + 'KB');
  if (logs.length) console.log('--- 경고 ---\n' + logs.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
