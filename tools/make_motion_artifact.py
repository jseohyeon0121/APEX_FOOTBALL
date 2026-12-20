#!/usr/bin/env python3
"""모션 편집기 → Claude 앱 「아티팩트」 페이지 만들기 (사용자 요청 '여기에서 바로 모션 수정')
tools/motion_editor.html을 그대로 쓰고, 아티팩트 판임을 켜고(EDITOR_ARTIFACT) 머리/몸만 꺼냄.
게임 파일(faces.js · js 3개 · glb 2개 · motions.json)은 아티팩트에 같은 경로로 같이 올림 (FILES).
glb는 아티팩트가 그 종류를 안 올려 줘서 이름 끝에 .wasm을 붙여 올림(내용은 그대로 — 편집기가 아티팩트 판에선 .glb.wasm을 읽음).
사용: python3 tools/make_motion_artifact.py 출력.html"""
import re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ['faces.js', 'js/03_player_model.js', 'js/03_player_glb.js', 'js/10_tackle_shot.js',
         'assets/models/apex_player.glb', 'assets/models/apex_anims.glb', 'motions.json']
src = (ROOT / 'tools/motion_editor.html').read_text(encoding='utf-8')
head = src.split('<head>', 1)[1].split('</head>', 1)[0]
body = src.split('<body>', 1)[1].split('</body>', 1)[0]
head = re.sub(r'<meta charset[^>]*>\s*|<meta name="viewport"[^>]*>\s*|<link rel="stylesheet" href="\.\./fonts[^>]*>\s*', '', head)
head = head.replace('<title>APEX FOOTBALL · 모션 편집기</title>',
  '<title>APEX 모션 편집기</title>\n<meta name="claude:search" content="APEX FOOTBALL 선수 3D 모델의 동작(모션)을 고르고 숫자로 조정하는 편집기. '
  '왼쪽 3D 미리보기에서 동작 하나 또는 게임처럼 달리는 모습을 보고, 오른쪽 탭에서 상황별 동작 · 걸음 · 달리기 · 동작 빠르기 값을 바꿈. 어두운 남색 화면의 애니메이션 도구.">')
out = head + '\n<script>window.EDITOR_ARTIFACT = true;</script>\n' + body
pathlib.Path(sys.argv[1]).write_text(out, encoding='utf-8')
print('ok', len(out), 'files:', ' '.join(FILES))
