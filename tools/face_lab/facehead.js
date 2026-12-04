// APEX FOOTBALL — 사진 기반 얼굴 데이터 → three.js 머리 (시험용 · 게임과 분리)
// 결과 그룹은 게임의 머리 뼈(head bone) 좌표 기준 → 나중에 게임에선 머리 뼈에 그대로 붙이면 동작을 따라감
export const HEAD = {
  faceGlow: 0.14,   // 사진 자체 밝기 (조명 + 이만큼 — 사진에 이미 그늘이 있어 너무 어둡지 않게)
  rough: 0.72,      // 피부 거칠기
  hairScale: 1.09,  // 머리카락 덩어리 크기 (두개골 대비)
  hairBack: 0.04,   // 뒤통수 머리카락 끝 높이(m)
  earR: 0.024,      // 귀 크기(m)
  fringe: 0.014,    // 앞머리가 얼굴 윗부분을 덮는 깊이(m) (사진 속 앞머리와 이어지게)
};

/** data(facebuild 결과) + 얼굴 텍스처 + 기본 얼굴 삼각형 → THREE.Group */
export function buildPhotoHead(THREE, data, tex, tris, opts = {}) {
  const H = { ...HEAD, ...opts };
  const group = new THREE.Group();
  const skinC = new THREE.Color(data.skin), hairC = new THREE.Color(data.hair);
  const skinMat = opts.skinMat || new THREE.MeshStandardMaterial({ color: skinC, roughness: H.rough });
  skinMat.emissive = skinC.clone().multiplyScalar(H.faceGlow); // 얼굴 사진과 같은 밝기로 (이음새가 안 보이게)
  // ① 얼굴 (사진 텍스처 · 가장자리는 피부색으로 섞임)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(data.verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  g.setAttribute('fade', new THREE.Float32BufferAttribute(data.fade, 1));
  g.setIndex(tris.flat());
  g.computeVertexNormals();
  tex.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: H.rough, emissive: new THREE.Color(H.faceGlow, H.faceGlow, H.faceGlow), emissiveMap: tex });
  faceMat.onBeforeCompile = sh => {
    sh.uniforms.skinC = { value: skinC };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade;\nvarying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 skinC;\nvarying float vFade;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(skinC, diffuseColor.rgb, vFade);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vFade;');
  };
  const face = new THREE.Mesh(g, faceMat); face.name = 'face';
  group.add(face);
  // ② 두개골 (얼굴 가장자리가 붙는 면)
  const S = data.skull;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), skinMat);
  skull.scale.set(S.rx, S.ry, S.rz); skull.position.set(0, S.cy, 0); skull.name = 'skull';
  group.add(skull);
  // ③ 귀
  const hl = data.hairline;
  for (let i = 0; i < 2; i++) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(H.earR, 12, 10), skinMat);
    ear.scale.set(0.45, 1.25, 0.85);
    ear.position.set(Math.sign(hl.earX[i]) * S.rx * 0.98, hl.ear[i] + 0.012, -0.012);
    group.add(ear);
  }
  // ④ 머리카락: 두개골보다 조금 큰 덩어리 — 머리선(앞 이마 · 옆 관자놀이 · 뒤 목덜미) 아래는 접어 올림
  const hg = new THREE.SphereGeometry(1, 40, 28), P = hg.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i) * S.rx * H.hairScale, y = P.getY(i) * S.ry * H.hairScale + S.cy, z = P.getZ(i) * S.rz * H.hairScale;
    const a = Math.atan2(x, z); // 0 = 앞 · ±π = 뒤
    const c = Math.cos(a), lim = c >= 0 ? lerp(hl.side + 0.008, hl.front - H.fringe, c * c) : lerp(hl.side + 0.01, S.cy - S.ry + H.hairBack, c * c);
    if (y < lim) y = lim;
    P.setXYZ(i, x, y, z);
  }
  hg.computeVertexNormals();
  const hair = new THREE.Mesh(hg, opts.hairMat || new THREE.MeshStandardMaterial({ color: hairC, roughness: 0.78 }));
  hair.name = 'hair';
  group.add(hair);
  group.userData = { face, skull, hair, skinMat, faceMat };
  return group;
}
const lerp = (a, b, t) => a + (b - a) * t;
