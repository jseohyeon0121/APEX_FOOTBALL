# assets/models — 선수 3D 모델 · 동작 파일 자리

여기에 **게임용으로 합친 파일만** 올려요. 원본 파일은 올리지 않아요.
- `apex_player.glb`: Quaternius 사람 모델 (CC0)
- `apex_anims.glb`: Quaternius UAL 동작과 Mixamo 동작을 합친 파일

**올리지 말 것:**
- Mixamo에서 받은 원본 `.fbx` 파일. 원본 파일은 배포하면 안 되기 때문이에요.
- Quaternius에서 받은 원본 압축 파일

**올리는 방법:**
1. GitHub 웹에서 이 폴더를 열어요.
2. **Add file → Upload files**를 누르고, 합치기 도구(`tools/anim_lab/pack.html`)로 만든 파일 두 개를 끌어다 놓아요.
3. **Commit changes**를 눌러요.

파일 하나는 25MB까지 올릴 수 있어요. 자세한 내용은 `docs/모델_움직임_판정_설계.md` 3장에 있어요.

지금은 이 폴더가 비어 있어서 게임은 코드로 만든 모델을 써요.
