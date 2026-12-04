# 얼굴 시험 페이지 (1단계 · 게임과 분리)

사진 1장 → 3D 얼굴(사진 기반)을 만들어 원본 사진과 비교하는 시험용 폴더입니다. **게임 코드(main.js · faces.js)는 쓰지 않고, 게임도 이 폴더를 읽지 않습니다.**

## 여는 법
1. 저장소 폴더에서 `python3 -m http.server 8080` (또는 VS Code Live Server)
2. 브라우저에서 `http://localhost:8080/tools/face_lab/face_lab.html` → 비교 화면
3. 새 사진으로 만들기: `http://localhost:8080/tools/face_lab/face_build.html` → 사진 고르기 · 이름 넣기 → [만들기] → `이름.json` · `이름_face.jpg` 저장 → `data/`에 넣고 `face_lab.html`의 `PLAYERS`에 이름 추가

## 들어 있는 것
| 파일 | 내용 |
|---|---|
| `facebuild.js` | 사진의 얼굴 점 → 고개 각도를 바로잡은 얼굴 모양 + 사진 텍스처 좌표 (설정값 `BUILD`) |
| `facehead.js` | 얼굴 데이터 → three.js 머리(얼굴 · 두개골 · 귀 · 머리카락, 설정값 `HEAD`). 머리 뼈 기준 좌표라 나중에 게임 머리 뼈에 그대로 붙일 수 있음 |
| `face_build.html` · `face_lab.html` | 만들기 도구 · 비교 화면 |
| `data/canonical_face.json` | MediaPipe 기본 얼굴 그물(점 468 · 삼각형 898, Apache-2.0) |
| `data/윤희건.json` · `data/윤희건_face.jpg` | 윤희건 얼굴 데이터 · 텍스처 (입력 사진 `input/윤희건/윤희건_01.jpg`) |
| `input/윤희건/` | 받은 사진 7장 (원본 그대로 복사) |
| `mediapipe/` | MediaPipe Tasks Vision 1.3.0 (Apache-2.0, LICENSE 포함) · 얼굴 점 모델 `face_landmarker.task` — 만들기 도구에서만 씀 (인터넷 없이 동작) |

three.js는 지금 게임과 같이 CDN에서 불러옵니다(게임과 같은 상태 — 인터넷 없이 쓰려면 나중에 three.js를 폴더 안에 넣어야 함).
