// =====================================================================
//  APEX FOOTBALL — 시작 파일 (index.html이 불러옴)
//  게임 코드는 js/ 폴더 27개 파일로 나뉘어 있음 (GAME_FILES 순서대로).
//  ① three.js · faces.js를 불러오고 ② 글꼴 · players.json · players_sd.json을 기다린 뒤
//  ③ js/ 파일들을 모두 받아서 순서대로 한 번에 실행 → 예전 main.js 한 파일과 똑같이 동작
//     (모든 파일이 같은 전역 이름을 같이 씀 — 앞 파일에서 만든 값 · 함수를 뒤 파일이 그대로 씀)
//  새 파일을 만들면 GAME_FILES에 넣을 것. 불러오는 순간 바로 쓰는 함수는 앞 파일에 있어야 함.
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; // 새 선수 3D 모델 파일(glb) 읽기
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'; // 선수마다 모델 복제 (뼈대 포함)
import { SD_FACES, buildFaceGeometry } from './faces.js'; // SD 선수 3D 얼굴 모델 (눈 · 눈썹 · 코 · 입 · 얼굴형 — 선수별 수치도 이 파일)

const GAME_FILES = [
  '01_core.js', '02_stadium.js', '03_player_model.js', '03_player_glb.js', '04_ball_state.js', '05_account.js', '06_stats.js',
  '07_practice_tutorial.js', '08_input.js', '09_ball_pass.js', '10_tackle_shot.js', '11_ai.js', '12_possession.js',
  '13_fouls_setpieces.js', '14_sound.js', '15_match_flow.js', '16_camera_loop.js', '17_lobby.js', '18_competitions.js',
  '19_prematch_guide.js', '20_market.js', '21_intro_club.js', '22_player_data.js', '23_cards_training.js',
  '24_limit_break.js', '25_shop_effects.js', '26_start.js',
];
const BASE = new URL('./', import.meta.url);
const failScreen = msg => document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;z-index:9999;background:#050816;color:#fca5a5;display:grid;place-items:center;font:700 18px system-ui">${msg}</div>`);

// 게임 코드 파일은 글꼴 · 데이터와 함께 미리 받아 둠
const codeP = Promise.all(GAME_FILES.map(f => fetch(new URL('js/' + f, BASE), { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw new Error(`js/${f} ${r.status}`); return r.text(); })));
codeP.catch(() => {});
// 새 선수 3D 모델 (assets/models — 못 받으면 예전 코드 모델로 그림, js/03_player_glb.js MODEL_MODE)
const gltf = new GLTFLoader();
const modelP = Promise.all(['apex_player.glb', 'apex_anims.glb'].map(f => gltf.loadAsync(new URL('assets/models/' + f, BASE).href)))
  .then(([player, anims]) => ({ player, anims })).catch(e => { console.warn('선수 모델 파일을 못 불러와서 예전 모델로 그려요:', e?.message || e); return null; });

// 글꼴(Pretendard)을 먼저 불러온 뒤 경기장 광고판 · 이름표 · 등번호 같은 캔버스 글자를 그림 (최대 1.5초만 기다림)
try { await Promise.race([Promise.all(['400', '700', '800', '900'].map(w => document.fonts.load(`${w} 20px Pretendard`, '가나다ABC123'))), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* 글꼴을 못 불러와도 기본 글꼴로 계속 */ }

// 선수 데이터 (오버롤 ovr은 능력치 fo로 자동 계산)
const PLAYER_JSON = await fetch(new URL('players.json', BASE), { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw new Error(`players.json ${r.status}`); return r.json(); })
  .catch(e => { failScreen(`players.json을 불러오지 못했어요 (${e.message}) — 웹 서버(GitHub Pages · Live Server 등)로 열어 주세요`); throw e; });
// SD(Sports Day) 카드 선수 (players.json과 따로 · 없으면 0명)
const SD_JSON = await fetch(new URL('players_sd.json', BASE), { cache: 'no-cache' }).then(r => (r.ok ? r.json() : { players: [] })).catch(() => ({ players: [] }));
// SP(Special) 카드 선수 (players_sp.json · 없으면 0명)
const SP_JSON = await fetch(new URL('players_sp.json', BASE), { cache: 'no-cache' }).then(r => (r.ok ? r.json() : { players: [] })).catch(() => ({ players: [] }));
// PC(Physical Education Class) 카드 선수 (players_pc.json · 없으면 0명)
const PC_JSON = await fetch(new URL('players_pc.json', BASE), { cache: 'no-cache' }).then(r => (r.ok ? r.json() : { players: [] })).catch(() => ({ players: [] }));

// 모션 편집기 설정 (tools/motion_editor.html이 내보낸 파일 · 없으면 기본값 — 겉모습만)
const MOTIONS = await fetch(new URL('motions.json', BASE), { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
const MODEL = await modelP;
const codes = await codeP.catch(e => { failScreen(`게임 파일을 불러오지 못했어요 (${e.message}) — 웹 서버(GitHub Pages · Live Server 등)로 열어 주세요`); throw e; });

// js/ 파일들이 같이 쓰는 시작 값 (01_core.js · 22_player_data.js가 꺼내 씀)
window.APEX_BOOT = { THREE, SD_FACES, buildFaceGeometry, PLAYER_JSON, SD_JSON, SP_JSON, PC_JSON, BASE: BASE.href, MODEL, SkeletonUtils, MOTIONS };

// 순서대로 한 번에 실행 (중간에 다른 일이 끼어들지 않음). 한 파일에서 오류가 나면 뒤 파일은 실행 안 함
let failed = null;
const onErr = e => { failed ??= e; };
window.addEventListener('error', onErr);
for (let i = 0; i < GAME_FILES.length && !failed; i++) {
  const s = document.createElement('script');
  s.textContent = codes[i] + `\n//# sourceURL=${new URL('js/' + GAME_FILES[i], BASE).href}`;
  document.head.appendChild(s);
}
window.removeEventListener('error', onErr);
if (failed) console.error('게임 파일 실행 중 오류로 멈춤:', failed.filename, failed.lineno, failed.message);
