// APEX FOOTBALL — SD 선수 3D 얼굴 모델 (코드로 만든 눈 · 눈썹 · 코 · 입 · 볼 · 턱)
// 겉모습만 — 판정과 무관. main.js가 불러서 머리 뼈에 붙임 (사진 텍스처는 쓰지 않음 · 카드 사진은 그대로).
// 선수 1명 = 메시 2개(피부 · 나머지 정점 색)라서 경기 중에도 가벼움. 같은 선수는 모양을 한 번만 만들어 같이 씀.
import * as THREE from 'three';

// ===================== 얼굴 공통 설정값 =====================
// 좌표: 머리 뼈 기준(m) · 캐릭터는 +z를 봄 · 몸 왼쪽 = +x. 머리 공 중심 y 0.125.
export const FACE_FX = {
  skull: [0, 0.125, 0, 0.0948, 0.1154, 0.103],  // 기본 머리(두개골) 타원체 [cx, cy, cz, rx, ry, rz] — main.js 몸 모양과 같음
  blend: 0.008,                                  // 두개골과 볼 · 턱을 잇는 곡면의 부드러움(m)
  eyeY: 0.133, eyeX: 0.033, eyeR: 0.0115, irisR: 0.0068, // 눈 높이 · 가운데에서 거리 · 흰자 · 눈동자 크기
  browY: 0.158, browX: 0.036, browL: 0.03,         // 눈썹 높이 · 거리 · 길이
  noseY: 0.103, mouthY: 0.07,                      // 코끝 · 입 높이
  mouthW: 0.03,                                    // 기본 입 폭
  dark: 0x1b1410, white: 0xf3efe8, iris: 0x2a1c14, // 속눈썹 선 · 흰자 · 눈동자 색
  lipMix: 0.32, lipTint: 0xa8504a,                 // 입술 색 = 피부색에 이 색을 섞음
  mouthIn: 0x5a1f1f, teeth: 0xf4f1ea,              // 웃는 입 속 · 이
  defaultSkin: 0xe0aa8a,
};

// ===================== 선수별 얼굴 (사진을 보고 정함) =====================
// skin 피부색 · hair 머리색 · style 머리 모양(short · buzz · bangs · medium · hood) · glasses 안경테 색(없으면 생략)
// face: w 얼굴 폭(볼 · 1 = 기본) · chin 턱 길이 · eyeS 눈 크기 · eyeO 눈 뜬 정도(작을수록 가늘게) · eyeGap 눈 사이
//       eyeTilt 눈꼬리 기울기(+ 올라감) · browT 눈썹 굵기 · browTilt 눈썹 기울기(+ 안쪽이 내려감 = 찌푸림) · browY 눈썹 높이
//       noseW 코 폭 · noseL 코 길이 · mouthW 입 폭 · smile 웃음(0 무표정 · 0.5 살짝 · 1 활짝 이가 보임) · pout 입을 모음
export const DEFAULT_FACE = { w: 1.05, chin: 1, eyeS: 1, eyeO: 0.75, eyeGap: 1, eyeTilt: 0.05, browT: 1.1, browTilt: 0, browY: 0, noseW: 1, noseL: 1, mouthW: 1, smile: 0.2, pout: false };
export const SD_FACES = {
  고재훈: { skin: 0xd09a84, hair: 0x141414, style: 'hood',   face: { w: 1.22, chin: 0.95, eyeS: 0.95, eyeO: 0.38, eyeTilt: 0.02, browT: 1.0, noseW: 1.2, mouthW: 1.05, smile: 0.1 } },          // 둥글고 넓은 얼굴 · 눈 감은 듯 가늘게
  곽무성: { skin: 0xc99272, hair: 0x151210, style: 'medium', face: { w: 1.04, chin: 1.08, eyeS: 0.95, eyeO: 0.45, eyeTilt: 0.06, browT: 1.2, noseW: 1.1, noseL: 1.05, mouthW: 1.15, smile: 0.7 } }, // 갸름 · 웃는 눈 · 미소
  김건우: { skin: 0xcf9a80, hair: 0x231d1a, style: 'buzz',   face: { w: 1.2, chin: 1.0, eyeS: 0.9, eyeO: 0.55, eyeGap: 1.05, browT: 0.9, browY: 0.002, noseW: 1.1, mouthW: 0.95, smile: 0.4 } },   // 둥근 얼굴 · 작은 눈
  김우빈: { skin: 0xdba387, hair: 0x121212, style: 'bangs',  face: { w: 1.08, chin: 1.08, eyeS: 1.0, eyeO: 0.6, eyeTilt: 0.12, browT: 1.25, browTilt: 0.12, noseW: 0.95, noseL: 1.05, mouthW: 0.9, smile: 0 } }, // 날카로운 눈 · 무표정
  김은우: { skin: 0xd69e82, hair: 0x3a2619, style: 'bangs',  face: { w: 1.12, chin: 1.0, eyeS: 1.18, eyeO: 0.95, eyeTilt: 0.02, browT: 1.1, browY: 0.003, noseW: 1.12, mouthW: 0.8, pout: true } },        // 큰 눈 · 입을 모음
  윤희건: { skin: 0xc49680, hair: 0x151515, style: 'short',  face: { w: 1.18, chin: 1.08, eyeS: 1.0, eyeO: 0.7, eyeGap: 1.05, browT: 1.55, browTilt: 0.22, browY: -0.002, noseW: 1.25, mouthW: 0.95, smile: -0.2 } }, // 넓은 얼굴 · 진한 눈썹 찌푸림
  주영광: { skin: 0xc8947c, hair: 0x161616, style: 'short', glasses: 0xc9b98a, face: { w: 1.22, chin: 1.0, eyeS: 0.95, eyeO: 0.35, eyeTilt: 0.04, browT: 1.1, noseW: 1.2, mouthW: 1.3, smile: 1 } }, // 넓은 얼굴 · 활짝 웃음 · 안경
  김광현: { skin: 0xd9a07f, hair: 0x121212, style: 'bangs', glasses: 0xb8b8b8, face: { w: 1.06, chin: 1.1, eyeS: 0.95, eyeO: 0.6, eyeTilt: 0.06, browT: 1.3, browTilt: 0.05, noseW: 1.05, noseL: 1.05, mouthW: 0.95, smile: 0 } }, // 갸름 · 안경 · 무표정
  문찬주: { skin: 0xdcb196, hair: 0x141414, style: 'short',  face: { w: 1.25, chin: 0.95, eyeS: 0.9, eyeO: 0.35, eyeTilt: 0.03, browT: 1.0, noseW: 1.15, mouthW: 1.1, smile: 0.6 } },         // 통통하고 둥근 얼굴 · 웃는 눈
  이준영: { skin: 0xc89a82, hair: 0x131313, style: 'bangs', glasses: 0xa8a8a8, face: { w: 1.0, chin: 1.12, eyeS: 0.95, eyeO: 0.55, eyeTilt: 0.05, browT: 1.05, noseW: 0.95, noseL: 1.08, mouthW: 0.9, smile: 0.1 } }, // 길고 갸름 · 안경
  정유찬: { skin: 0xc0907a, hair: 0x121212, style: 'medium', glasses: 0x3a3a3a, face: { w: 1.08, chin: 1.05, eyeS: 0.95, eyeO: 0.6, browT: 1.15, noseW: 1.05, mouthW: 1.0, smile: 0.3 } }, // 검은 안경 · 살짝 미소
  // 사진 없는 SD 선수 (임의로 정한 기본 얼굴)
  정서현: { skin: 0xe0aa8a, hair: 0x141414, style: 'short',  face: {} },
  우종건: { skin: 0xdba68a, hair: 0x161616, style: 'short',  face: { w: 1.12, eyeO: 0.6, smile: 0.4 } },
};

// ===================== 얼굴 만들기 =====================
const col = hex => new THREE.Color(hex);               // sRGB 색 → 렌더용 선형 색 (몸 피부 재질과 똑같이 맞음)
/**
 * 얼굴 모양 — 머리 뼈 기준 좌표. def = SD_FACES의 한 줄.
 * 반환: { skin: 피부 조각(얼굴형 · 코 — 몸 피부 재질로 그림), parts: 눈 · 눈썹 · 입(정점 색 color — vertexColors 재질로 그림) }
 */
export function buildFaceGeometry(def) {
  const X = FACE_FX, f = { ...DEFAULT_FACE, ...(def.face || {}) };
  const skin = col(def.skin ?? X.defaultSkin), hair = col(def.hair ?? 0x141414);
  const lip = skin.clone().lerp(col(X.lipTint), X.lipMix);
  const pieces = [], skinP = [];
  const put = (g, c) => (c === skin ? skinP : pieces).push([g, c]); // 피부 조각은 몸 피부 재질로 따로 그림 (색이 몸과 똑같게)
  const ell = (r, sx, sy, sz, seg = 10, rings = 8) => { const g = new THREE.SphereGeometry(r, seg, rings); g.scale(sx, sy, sz); return g; };
  const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.rotateZ(rz); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); return g; };

  // 머리 전체(두개골 + 볼 · 턱)를 매끄럽게 이은 면 하나 — 기본 머리 대신 씀(SD 선수는 main.js 몸 모양에서 기본 두개골 · 턱 · 코를 뺌)
  const cheek = [0, 0.064 - 0.012 * (f.chin - 1), 0.03, 0.0735 * f.w, 0.066 * f.chin, 0.0805];
  const ELL = [X.skull, cheek];
  const C0 = [0, 0.1, 0.01], K = X.blend;   // 머리 안쪽 기준점 · 두 면을 잇는 부드러움(m)
  const rayHit = ([cx, cy, cz, rx, ry, rz], d) => { // 기준점에서 d 방향으로 타원체 면까지 거리
    const ox = (C0[0] - cx) / rx, oy = (C0[1] - cy) / ry, oz = (C0[2] - cz) / rz, dx = d[0] / rx, dy = d[1] / ry, dz = d[2] / rz;
    const A = dx * dx + dy * dy + dz * dz, B = 2 * (ox * dx + oy * dy + oz * dz), Cc = ox * ox + oy * oy + oz * oz - 1;
    return (-B + Math.sqrt(Math.max(0, B * B - 4 * A * Cc))) / (2 * A);
  };
  const radius = d => { const a = rayHit(ELL[0], d), b = rayHit(ELL[1], d), m = Math.max(a, b); return m + K * Math.log(Math.exp((a - m) / K) + Math.exp((b - m) / K)); };
  {
    const g = new THREE.SphereGeometry(1, 40, 30), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const d = [P.getX(i), P.getY(i), P.getZ(i)], r = radius(d); P.setXYZ(i, C0[0] + d[0] * r, C0[1] + d[1] * r, C0[2] + d[2] * r); }
    g.computeVertexNormals();
    put(g, skin);
  }
  const zs = (x, y) => { // 얼굴 앞면 높이 (x, y에서 면의 z)
    let lo = 0, hi = 0.16;
    for (let k = 0; k < 24; k++) { const z = (lo + hi) / 2, v = [x - C0[0], y - C0[1], z - C0[2]], L = Math.hypot(...v); if (L <= radius(v.map(t => t / L))) lo = z; else hi = z; }
    return lo;
  };
  const turn = x => Math.asin(Math.max(-0.9, Math.min(0.9, x / (X.skull[3] * f.w)))) * 0.85; // 얼굴 옆쪽일수록 옆을 보게 돌림

  // 눈: 흰자 + 눈동자 + 윗눈꺼풀 선 (가늘수록 위아래로 납작)
  for (const sd of [-1, 1]) {
    const ex = sd * X.eyeX * f.eyeGap, ey = X.eyeY, ez = zs(ex, ey), ry = turn(ex), rz = sd * f.eyeTilt;
    const r = X.eyeR * f.eyeS, o = f.eyeO;
    put(at(ell(r, 1.35, 0.95 * o, 0.42), ex, ey, ez - 0.0012, 0, ry, rz), col(X.white));
    put(at(ell(X.irisR * f.eyeS, 1, Math.min(1, o * 1.15), 0.5), ex - sd * 0.0005, ey - 0.0004, ez + 0.0026, 0, ry, rz), col(X.iris));
    put(at(new THREE.BoxGeometry(r * 2.85, 0.0026 + (1 - o) * 0.0012, 0.004), ex, ey + r * 0.92 * o, ez + 0.0012, 0, ry, rz), col(X.dark));
    // 눈썹 (머리색): 굵기 · 기울기(+ = 안쪽이 내려가 찌푸린 얼굴)
    const bx = sd * X.browX * f.eyeGap, by = X.browY + f.browY, bz = zs(bx, by);
    put(at(new THREE.BoxGeometry(X.browL, 0.0052 * f.browT, 0.006), bx, by, bz + 0.0015, -0.15, turn(bx), sd * f.browTilt), hair);
  }

  // 코: 콧대 · 코끝 · 콧볼
  const nTip = X.noseY - 0.006 * (f.noseL - 1);
  put(at(new THREE.CapsuleGeometry(0.0055 * f.noseW, 0.02 * f.noseL, 3, 8), 0, nTip + 0.014 * f.noseL, zs(0, nTip + 0.014) + 0.0028, -0.3), skin);
  put(at(ell(0.0095 * f.noseW, 1, 0.9, 0.95, 12, 9), 0, nTip, zs(0, nTip) + 0.0075), skin);
  for (const sd of [-1, 1]) put(at(ell(0.0066, 1.1, 0.85, 0.9), sd * 0.0098 * f.noseW, nTip - 0.0035, zs(sd * 0.0108, nTip) + 0.003), skin);
  for (const sd of [-1, 1]) put(at(ell(0.0028, 1.3, 0.6, 0.6), sd * 0.0062 * f.noseW, nTip - 0.0098, zs(sd * 0.006, nTip - 0.01) + 0.0055), col(X.dark)); // 콧구멍

  // 입
  const mw = X.mouthW * f.mouthW, my = X.mouthY, mz = zs(0, my);
  if (f.pout) {
    const g = new THREE.TorusGeometry(0.0062, 0.0036, 6, 14); g.scale(1, 0.85, 0.9);
    put(at(g, 0, my, mz + 0.004), lip);
    put(at(ell(0.004, 1, 0.8, 0.4), 0, my, mz + 0.0035), col(X.mouthIn));
  } else if (f.smile >= 0.8) {
    // 활짝 웃음: 아래로 둥근 입 속 + 윗니 + 입술 테두리
    const g = new THREE.CircleGeometry(mw / 2, 16, Math.PI, Math.PI); g.scale(1, 0.62, 1);
    put(at(g, 0, my + 0.004, mz + 0.0032), col(X.mouthIn));
    const t = new THREE.CircleGeometry(mw / 2 * 0.86, 14, Math.PI, Math.PI); t.scale(1, 0.26, 1);
    put(at(t, 0, my + 0.0038, mz + 0.0036), col(X.teeth));
    const rim = new THREE.TorusGeometry(mw / 2, 0.0022, 4, 16, Math.PI); rim.rotateZ(Math.PI); rim.scale(1, 0.62, 1);
    put(at(rim, 0, my + 0.004, mz + 0.0028), lip);
    put(at(new THREE.CapsuleGeometry(0.0022, mw * 0.9, 3, 6), 0, my + 0.0045, mz + 0.0028, 0, 0, Math.PI / 2), lip);
  } else {
    // 다문 입: 입술 선이 웃음만큼 휨 (− = 입꼬리가 내려감)
    const s = f.smile, th = 0.35 + Math.abs(s) * 0.75, R = mw / 2 / Math.sin(th);
    const line = new THREE.TorusGeometry(R, 0.0016, 4, 14, th * 2);
    line.rotateZ(s >= 0 ? -Math.PI / 2 - th : Math.PI / 2 - th);
    const cy = s >= 0 ? my + R : my - R; // 휜 선의 가운데가 입 높이에 오게
    put(at(line, 0, cy, mz + 0.0034), col(X.dark));
    // 입술 (윗입술 얇게 · 아랫입술 조금 두껍게) — 입 선 모양을 따라 살짝 휨
    const up = new THREE.TorusGeometry(R, 0.0032, 5, 14, th * 2); up.rotateZ(s >= 0 ? -Math.PI / 2 - th : Math.PI / 2 - th); up.scale(1, 1, 0.55);
    put(at(up, 0, cy + 0.0034, mz + 0.0012), lip);
    const lo = new THREE.TorusGeometry(R, 0.0042, 5, 14, th * 2); lo.rotateZ(s >= 0 ? -Math.PI / 2 - th : Math.PI / 2 - th); lo.scale(1, 1, 0.55);
    put(at(lo, 0, cy - 0.0042, mz + 0.0012), lip);
  }
  return { skin: merge(skinP), parts: merge(pieces) };
}
/** 여러 조각을 정점 색이 있는 모양 하나로 합침 */
function merge(pieces) {
  const pos = [], nor = [], colr = [], idx = [];
  for (const [g0, c] of pieces) {
    const g = g0.index ? g0 : g0; const P = g.attributes.position, N = g.attributes.normal, base = pos.length / 3;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); colr.push(c.r, c.g, c.b); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) idx.push(base + i);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}
