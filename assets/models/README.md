# assets/models — 선수 3D 모델 · 동작 파일

여기에는 **게임용으로 합친 파일만** 있어요. 원본 파일은 올리지 않아요.

| 파일 | 내용 | 출처 · 라이선스 |
|---|---|---|
| `apex_player.glb` (약 1.3MB) | 사람 모델 1개: 맨몸(옷에 가린 곳은 지움) · **옷 `kit`**(상의 · 칼라 라운드(기본)/V넥 · 소매 끝동 · 반바지 · 양말 · 축구화 = 메시 1개 · 끝은 두께 있게 말려 접힘, 부위 번호를 정점 색 R에 담음 — `tools/anim_lab/cloth.js`의 `PART`) · 눈 · 눈썹 · 머리 3종(짧게 · 가르마 · 긴 머리) · 수염. 뼈 65개(UE 이름) | Quaternius **Universal Base Characters** (Superhero_Male, Standard) · Hairstyles — **CC0 1.0** (퍼블릭 도메인) |
| `apex_anims.glb` (약 3.4MB) | 동작 31개 (메시 없음, 같은 뼈대) — idle · walk · jog · sprint / shot · shot_L · run_shot · run_shot_L · pass · pass_L · header · tackle · tackle_L · throw_in · mx_jog · off_idle / 키퍼 gk_idle · gk_side · gk_side_R · gk_catch · gk_dive · gk_dive_L · gk_block · gk_block_R · gk_scoop · gk_miss · gk_pass · gk_dropkick · gk_dropkick_L · gk_place · gk_throw (_L · _R = 좌우대칭본) | idle · walk · jog · sprint = Quaternius **Universal Animation Library** (CC0 1.0) / 나머지 27개 = **Mixamo** 동작 19개를 이 뼈대로 옮기고(리타겟) 좌우대칭한 것 |

- 만든 도구: `tools/anim_lab/build.js` (원본은 비공개 저장소에만 있음 · 자세한 건 `tools/anim_lab/README.md`)
- 동작 정보(길이 · 반복 여부 · 차는 발 · 발이 공에 닿는 시각 · 동작 자체 속도 · 이동 경로)는 `apex_anims.glb` 안의 `Armature` 노드 extras(`apex.clips`)에 있어요.
- 결과 · 그림: `docs/모델_M1_결과.md` · 옷: `docs/모델_옷_결과.md` · 게임 적용: `docs/모델_M2_결과.md` · `docs/모델_M3_결과.md`

**동작(애니메이션)은 이 게임 전용이에요. 따로 꺼내서 다른 곳에 쓰지 마세요.** (Mixamo 동작은 원본 파일을 따로 배포하면 안 됨 — Adobe 약관)

Models & animations (idle · walk · jog · sprint) by **Quaternius** (https://quaternius.com) — CC0 1.0 Universal.

**올리지 말 것:** Mixamo에서 받은 원본 `.fbx` · Quaternius 원본 압축 파일 (원본은 비공개 저장소 `APEX_MODEL_SRC`에 있음).
