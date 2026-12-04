// APEX FOOTBALL — 사진 → 3D 얼굴 데이터 만들기 (시험용 · 게임과 분리)
// MediaPipe Face Landmarker(Apache-2.0)가 찾은 얼굴 점 478개 → 기본 얼굴 그물(canonical face, 468점)과 맞춰
// ① 고개 각도를 바로잡은 그 사람 얼굴 모양 ② 사진을 그대로 쓰는 텍스처 좌표(UV)를 만든다.
// 결과 데이터는 facehead.js가 three.js 메시로 만든다. (원본 사진은 읽기만 함)

// ===================== 설정값 =====================
export const BUILD = {
  cheekW: 0.150,   // 게임 머리에서 양쪽 광대(점 234~454) 사이 거리(m) — 지금 게임 얼굴 폭과 비슷하게
  eyeY: 0.133,     // 머리 뼈 기준 두 눈 가운데 높이(m) (faces.js FACE_FX.eyeY와 같음)
  skullY: 0.125,   // 두개골 중심 높이(m) (게임 몸 모양과 같음)
  skullRX: 0.0948, skullRY: 0.1154, // 두개골 좌우 · 위아래 반지름(m) (게임과 같음) — 앞뒤는 얼굴 가장자리에 맞춰 계산
  texSize: 1024,   // 얼굴 텍스처 크기(px)
  margin: 0.12,    // 텍스처를 자를 때 얼굴 둘레 여유(비율)
  fadeRing: 3,     // 얼굴 가장자리에서 피부색으로 섞이는 폭(그물 몇 칸)
  skinLift: 1.08,  // 사진에서 뽑은 피부색 밝기 배율
  hairMin: 22,     // 머리색 최소 밝기(0~255) — 사진이 어두우면 새까맣게 보여서
};
// 얼굴 윤곽(가장자리) 점 번호 — MediaPipe FACE_OVAL
export const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

/** 4×4 대칭 행렬 고유벡터 (야코비) — 최대 고유값의 벡터 */
function maxEigen4(A) {
  const a = A.map(r => r.slice()), V = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) off += a[p][q] * a[p][q];
    if (off < 1e-18) break;
    for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) {
      if (Math.abs(a[p][q]) < 1e-15) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 4; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 4; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 4; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  let best = 0; for (let i = 1; i < 4; i++) if (a[i][i] > a[best][best]) best = i;
  return [V[0][best], V[1][best], V[2][best], V[3][best]];
}
/** 닮음 변환(회전 + 크기 + 이동)으로 P를 C에 맞춤 (Horn 사원수 방법) → 맞춘 점들 */
function alignSimilarity(P, C) {
  const n = P.length, mp = [0, 0, 0], mc = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mp[k] += P[i][k] / n; mc[k] += C[i][k] / n; }
  const p = P.map(v => v.map((x, k) => x - mp[k])), c = C.map(v => v.map((x, k) => x - mc[k]));
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) S[a][b] += p[i][a] * c[i][b];
  const [Sxx, Sxy, Sxz] = S[0], [Syx, Syy, Syz] = S[1], [Szx, Szy, Szz] = S[2];
  const N = [[Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx], [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz], [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy], [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz]];
  const [w, x, y, z] = maxEigen4(N);
  const R = [[w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z]];
  const rot = v => [R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2], R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2], R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]];
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { const r = rot(p[i]); num += r[0] * c[i][0] + r[1] * c[i][1] + r[2] * c[i][2]; den += p[i][0] ** 2 + p[i][1] ** 2 + p[i][2] ** 2; }
  const s = num / den;
  return { pts: p.map(v => rot(v).map((t, k) => t * s + mc[k])), R, s };
}

/**
 * 얼굴 데이터 만들기
 * @param lm 얼굴 점 [x,y,z] (MediaPipe 정규화 좌표, 478개) · img 원본 사진(HTMLImageElement) · canon 기본 얼굴 {v,f}
 * @returns { data(JSON으로 저장), canvas(텍스처) }
 */
export function buildFaceData(lm, img, canon, opts = {}) {
  const B = { ...BUILD, ...opts }, W = img.naturalWidth, H = img.naturalHeight, n = 468;
  // ① 사진 좌표 → 3D (오른쪽 +x · 위 +y · 카메라 쪽 +z), 기본 얼굴(cm)과 닮음 변환으로 맞춤 = 고개 각도를 바로잡은 그 사람 얼굴 모양
  const P = lm.slice(0, n).map(([x, y, z]) => [x * W, -y * H, -z * W]); // 사진 왼쪽 = 그 사람 오른쪽 = 기본 얼굴의 −x (게임도 몸 오른쪽 = −x)
  const { pts: A } = alignSimilarity(P, canon.v);
  // ② 게임 머리 크기 · 자리로: 광대 폭 맞추고, 두 눈 가운데를 eyeY 높이에
  const cheek = Math.hypot(A[234][0] - A[454][0], A[234][1] - A[454][1], A[234][2] - A[454][2]);
  const k = B.cheekW / cheek;
  const eye = [0, 1, 2].map(j => (A[33][j] + A[133][j] + A[263][j] + A[362][j]) / 4);
  let G = A.map(v => [(v[0] - eye[0]) * k, (v[1] - eye[1]) * k + B.eyeY, (v[2] - eye[2]) * k]);
  // ③ 두개골(타원체) 앞뒤를 얼굴 가장자리에 맞춤: z = cz + rz·√(1 − (x/rx)² − ((y−cy)/ry)²) 를 최소제곱으로 (cz, rz)
  const rx = B.skullRX, ry = B.skullRY, cy = B.skullY;
  const ring = OVAL.map(i => G[i]);
  let s11 = 0, s12 = 0, s22 = 0, t1 = 0, t2 = 0;
  for (const [x, y, z] of ring) { const q = Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - ((y - cy) / ry) ** 2)); s11 += 1; s12 += q; s22 += q * q; t1 += z; t2 += z * q; }
  const det = s11 * s22 - s12 * s12, cz0 = (t1 * s22 - t2 * s12) / det, rz0 = (s11 * t2 - s12 * t1) / det;
  // 얼굴이 머리 앞면에 오도록: 두개골 중심을 z=0 근처에 두고 얼굴 전체를 앞뒤로 옮김
  const shiftZ = -cz0; G = G.map(([x, y, z]) => [x, y, z + shiftZ]);
  const rz = Math.max(0.085, rz0);
  const surf = (x, y) => rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - ((y - cy) / ry) ** 2));
  // ④ 가장자리 점은 두개골 면에 붙이고, 안쪽 점이 두개골 뒤로 숨지 않게
  const ovalSet = new Set(OVAL);
  G = G.map(([x, y, z], i) => { const sz = surf(x, y); return ovalSet.has(i) ? [x, y, sz] : [x, y, Math.max(z, sz + 0.0015)]; });
  // ⑤ 가장자리에서 안쪽으로 그물 몇 칸인지 → 피부색으로 섞는 정도(fade 0 = 가장자리 · 1 = 사진)
  const adj = Array.from({ length: n }, () => new Set());
  for (const [a, b, c] of canon.f) { adj[a].add(b).add(c); adj[b].add(a).add(c); adj[c].add(a).add(b); }
  const dist = new Array(n).fill(99), qu = [...OVAL];
  for (const i of OVAL) dist[i] = 0;
  while (qu.length) { const i = qu.shift(); for (const j of adj[i]) if (dist[j] > dist[i] + 1) { dist[j] = dist[i] + 1; qu.push(j); } }
  const fade = dist.map(d => Math.min(1, d / B.fadeRing));
  // ⑥ 텍스처: 얼굴 둘레를 정사각형으로 잘라 texSize로 (UV = 사진 속 얼굴 점 위치)
  const px = lm.slice(0, n).map(([x, y]) => [x * W, y * H]);
  let x0 = Math.min(...px.map(p => p[0])), x1 = Math.max(...px.map(p => p[0])), y0 = Math.min(...px.map(p => p[1])), y1 = Math.max(...px.map(p => p[1]));
  const side = Math.max(x1 - x0, y1 - y0) * (1 + B.margin * 2), cxp = (x0 + x1) / 2, cyp = (y0 + y1) / 2, sx = cxp - side / 2, sy = cyp - side / 2;
  const cv = document.createElement('canvas'); cv.width = cv.height = B.texSize;
  const g = cv.getContext('2d'); g.drawImage(img, sx, sy, side, side, 0, 0, B.texSize, B.texSize);
  const uv = px.map(([x, y]) => [(x - sx) / side, 1 - (y - sy) / side]);
  // ⑦ 피부색: 양 볼(점 50 · 280 근처) 평균 · 머리색: 이마 위 머리카락
  const sample = (pts, r) => { let R = 0, Gc = 0, Bc = 0, c = 0; for (const [x, y] of pts) { const d = g.getImageData(Math.round((x - sx) / side * B.texSize) - r, Math.round((y - sy) / side * B.texSize) - r, r * 2, r * 2).data; for (let i = 0; i < d.length; i += 4) { R += d[i]; Gc += d[i + 1]; Bc += d[i + 2]; c++; } } return [R / c, Gc / c, Bc / c]; };
  const hex = ([r, gg, b], m = 1) => '#' + [r, gg, b].map(v => Math.max(0, Math.min(255, Math.round(v * m))).toString(16).padStart(2, '0')).join('');
  const skin = sample([px[50], px[280], px[205], px[425], px[93], px[323], px[132], px[361]], 9); // 볼 + 얼굴 가장자리 (두개골 · 목과 이어지는 색)
  // 머리색: 이마 위 머리카락 영역에서 가장 어두운 1/3 평균 (벽 · 빛 반사 섞임 방지)
  const fh = y1 - y0, hx0 = px[10][0] - fh * 0.25, hx1 = px[10][0] + fh * 0.25, hy0 = px[10][1] - fh * 0.22, hy1 = px[10][1] - fh * 0.04;
  const hairPix = [];
  for (let yy = hy0; yy < hy1; yy += fh * 0.02) for (let xx = hx0; xx < hx1; xx += fh * 0.02) {
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const d = g.getImageData(Math.round((xx - sx) / side * B.texSize), Math.round((yy - sy) / side * B.texSize), 1, 1).data; hairPix.push([d[0], d[1], d[2]]);
  }
  hairPix.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
  const dk = hairPix.slice(0, Math.max(1, Math.floor(hairPix.length / 3)));
  const hair = (dk.length ? [0, 1, 2].map(j => dk.reduce((s, p) => s + p[j], 0) / dk.length) : [20, 20, 20]).map(v => Math.max(v, B.hairMin)); // 너무 새까맣지 않게
  const r4 = v => Math.round(v * 10000) / 10000;
  return {
    canvas: cv,
    data: {
      v: 1, note: '사진 기반 얼굴 (tools/face_lab/facebuild.js) — 좌표는 게임 머리 뼈 기준(m)',
      verts: G.flat().map(r4), uv: uv.flat().map(r4), fade: fade.map(r4),
      skull: { cy, rx, ry, rz: r4(rz) },
      skin: hex(skin, B.skinLift), hair: hex(hair),
      hairline: { front: r4(G[10][1]), side: r4((G[127][1] + G[356][1]) / 2), ear: [r4(G[234][1]), r4(G[454][1])], earX: [r4(G[234][0]), r4(G[454][0])] },
      chinY: r4(G[152][1]),
    },
  };
}
