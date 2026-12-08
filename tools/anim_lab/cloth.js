// 옷 입히기 — 맨몸 위에 상의 · 반바지 · 양말 · 축구화를 '따로 만든 메시'로 덧입힘 (build.html이 부름).
// - 옷 = 몸 표면을 바깥으로 띄운 면(근육 모양은 매끈하게 지움) + 밑단 · 소매 끝 · 칼라 · 양말 띠(경계에서 이어 붙인 띠)
//        + 코드로 만든 축구화(발등 · 뒤꿈치 · 밑창 · 스터드). 모두 몸과 같은 뼈대에 붙음(스키닝) → 달리기 · 차기 때 같이 움직임
// - 옷에 가려진 맨몸은 지움(옷 끝 구멍에서 hideMargin 안쪽은 남김) → 몸이 옷을 뚫고 나올 곳이 줄고 삼각형도 줄어듦
// - 결과: 몸 1개 + 'kit' 메시 1개(옷 전부 = 그리기 1번). 색은 정점 색 R(부위 번호 PART)로 게임이 칠함
import * as THREE from 'three';

// ===== 설정값 (기본 자세 T자 · 키 1.81m 모델 기준, 단위 m) =====
export const CLOTH = {
  weldEps: 1e-4,          // 같은 자리 정점 합치기 (UV 이음매 때문에 갈라진 정점)
  hideMargin: 0.03,       // 가린 몸 지우기: 옷 끝(목 · 소매 · 밑단 · 무릎)에서 이 거리 안쪽 몸은 남김
  minClear: 0.006,        // 옷은 어디서든 몸 표면에서 최소 이만큼 밖
  layerClear: 0.010,      // 겹치는 옷 사이 최소 간격 (상의 밑단 ↔ 반바지)
  // --- 상의 ---
  shirtCut: 0.93,         // 몸통 경계(허리). 여기서 밑단 띠가 아래로 늘어짐
  hem: { len: 0.085, flare: 0.012, follow: 0.7, followZ: [-0.02, 0.07], wSmooth: 4 }, // 밑단: 길이(→ 밑단 높이 약 0.845m, 가랑이 0.78m) · 바깥으로 벌어짐 · 허벅지를 따라가는 정도(0~1, 앞쪽만: z가 followZ 사이에서 0 → 1) · 뼈 가중치를 둘레 방향으로 고르게 하는 횟수
  shirtGap: [0.012, 0.026], // 몸에서 떨어진 거리: 가슴(1.30m 위) → 허리(헐렁)
  sleeveX: 0.36,          // 소매 끝 (몸 가운데 → 팔 쪽 거리, 팔꿈치 0.46)
  sleeveGap: [0.012, 0.022], // 어깨 → 소매 끝
  cuff: { len: 0.022, flare: 0.016 }, // 소매 끝이 팔에서 떨어져 벌어짐
  collar: { len: 0.018, inward: 0.006, clear: 0.003 }, // 칼라 띠: 높이 · 목 쪽으로 붙는 정도 · 목과 최소 간격
  vneck: { bottom: 1.43, top: 1.56, half: 0.075 }, // V넥: 가장 아래 높이 · V 선이 끝나는 높이 · top에서 반폭
  // --- 반바지 ---
  shortsTop: 1.0, shortsHem: 0.645, // 허리(상의 속) · 끝(허벅지 중간, 가랑이 0.78 ~ 무릎 0.54)
  shortsGap: [0.010, 0.020], // 허리 → 끝
  shortsCuff: { len: 0.02, flare: 0.016 }, // 끝이 넓게 벌어짐
  shortsHidden: 0.03,     // 상의 밑단 끝 → +이만큼 사이에서 반바지가 점점 바로 위 상의와 같은 뼈를 따라감 → 달릴 때 상의 밖으로 덜 나옴
  // --- 양말 ---
  sockTop: 0.47, sockLow: 0.05, sockGap: 0.004, // 무릎(0.54) 아래까지 · 발 쪽 끝은 축구화 속
  sockBand: { h: 0.035, d: 0.009 }, // 위쪽 접힌 띠: 높이 · 두께
  // --- 축구화 ---
  boot: {
    slices: 16, ring: 16, round: 2.5,   // 앞뒤 단면 수 · 단면 둘레 점 수 · 단면 모양(클수록 네모)
    side: 0.010, top: 0.008,            // 발보다 옆 · 위로 큰 정도
    collar: 0.10, collarZ: -0.035,     // 발목 쪽(이 z보다 뒤) 신발 높이
    heelZ: -0.075,                      // 이 z보다 뒤 = 뒤꿈치(색 따로)
    toeR: 0.018, heelR: 0.014,          // 앞코 · 뒤꿈치 둥글게
    soleH: 0.014, soleOut: 0.003, soleW: 0.92, // 밑창 두께 · 바깥으로 나온 정도 · 위 폭 대비
    studR: 0.0065, studH: 0.006, studSeg: 6, // 스터드 반지름 · 높이(밑창 아래로) · 둘레 점 수
    studs: [[0.60, 0.56], [0.74, 0.60], [0.88, 0.50], [0.08, 0.50], [0.22, 0.52]], // [발 길이 비율(뒤 0 → 앞 1), 옆 비율] × 좌우
    ballBlend: 0.02,                    // 발가락 관절(ball) 앞뒤 이만큼에서 발 → 발가락 뼈로 넘어감
  },
  // --- 끝 마감 (밑단 · 소매 · 칼라 · 반바지 · 양말 띠) ---
  finish: {
    r: 0.0022,            // 끝이 안쪽으로 둥글게 말린 반지름 → 천 두께로 보이는 양 = 2r (예전: 두께 없는 한 장)
    turn: 0.012,          // 말린 뒤 안쪽으로 접혀 들어간 길이 (안에서 보이는 접힌 단)
    range: 0.02,          // 정점 색 G가 끝 1 → 이 거리에서 0 (셰이더 박음질 줄 위치 계산)
    stitchW: 0.0012,      // 박음질 줄 양옆 정점 간격(줄이 번지지 않게)
    hemStitch: 0.009, shortsStitch: 0.007, // 끝에서 박음질 줄까지: 상의 밑단 · 반바지 끝
    sockR: 0.0018,        // 양말 띠 아래 끝 말림 반지름
    rollSteps: 2,         // 말린 끝 단면 점 수 (90° · 180°)
  },
  hull: { y0: 0.90, y1: 1.46, step: 0.02, maxX: 0.24, fullTop: 1.30, fadeTop: 1.44 }, // 상의 몸통: 이 높이 사이는 단면 볼록 껍질까지 띄움 (1.30 아래 전부 · 1.44 위 없음)
  smooth: { shirt: 40, shorts: 30, socks: 6 }, // 근육 모양 지우기 (매끈하게 반복 횟수)
  shrink: 0.5, gapKeep: 0.9, // 매끈하게 할 때 안쪽으로 당기는 세기 · 몸과의 간격을 처음 정한 값의 이 비율까지는 지킴
  // 주름 양 (정점 색 B, 셰이더가 주름 텍스처 세기로 씀)
  wrinkle: { shirt: 0.45, shirtWaist: 1.0, sleeve: 0.6, collar: 0, cuff: 0.15, shorts: 0.6, socks: 0.25, band: 0.15, boot: 0.12, heel: 0.05, sole: 0 },
  number: { cx: 0, cy: 1.335, w: 0.24, h: 0.24 }, // 등번호 자리(등 쪽 · 기본 자세)
};
// 옷 부위 번호 (정점 색 R × 10) — 게임 · 시험 페이지가 부위마다 색을 정함
export const PART = { shirt: 0, collar: 1, shorts: 2, socks: 3, sockBand: 4, boot: 5, heel: 6, sole: 7, stud: 8, cuff: 9 };
export const PART_COUNT = 10;
// 둘레 무늬 종류 (uv.y, uv.x = 둘레 방향 길이 m) — 등번호 uv(0~1)와 겹치지 않는 음수
export const EDGE_CODE = { rib: -2, stitch: -3 };

const V3 = THREE.Vector3;
const sm01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ----- 몸 정보: 이 모델은 묶은 자세 = 기본 자세 (정점 위치 = 월드 위치, 확인함) -----
function bodyInfo(body) {
  const g = body.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const bones = body.skeleton.bones, N = pos.count, eps = CLOTH.weldEps;
  const weld = new Int32Array(N), keyMap = new Map(), WP = [], WW = [], WB = [];
  for (let i = 0; i < N; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = Math.round(x / eps) + ',' + Math.round(y / eps) + ',' + Math.round(z / eps);
    let w = keyMap.get(k);
    if (w === undefined) {
      w = WP.length; keyMap.set(k, w); WP.push(new V3(x, y, z));
      const ws = []; for (let c = 0; c < 4; c++) { const wt = sw.getComponent(i, c); if (wt > 1e-4) ws.push([si.getComponent(i, c), wt]); }
      WW.push(normW(ws)); let bi = 0, bw = -1; for (const [b, wt] of ws) if (wt > bw) { bw = wt; bi = b; } WB.push(bones[bi].name);
    }
    weld[i] = w;
  }
  const idx = g.index.array, faces = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]];
    faces.push(a !== b && b !== c && a !== c ? [a, b, c] : null);
  }
  const good = faces.filter(Boolean);
  const boneIndex = {}, bonePos = {}; bones.forEach((b, i) => { boneIndex[b.name] = i; bonePos[b.name] = b.getWorldPosition(new V3()); });
  return { N, weld, WP, WN: vertexNormals(WP, good), WW, WB, faces, good, boneIndex, bonePos, nb: neighbors(WP.length, good) };
}
function vertexNormals(P, F) {
  const n = P.map(() => new V3()), e1 = new V3(), e2 = new V3(), c = new V3();
  for (const [a, b, d] of F) { e1.subVectors(P[b], P[a]); e2.subVectors(P[d], P[a]); c.crossVectors(e1, e2); n[a].add(c); n[b].add(c); n[d].add(c); }
  for (const v of n) v.lengthSq() > 0 ? v.normalize() : v.set(0, 1, 0); return n;
}
function neighbors(n, F) {
  const nb = Array.from({ length: n }, () => new Set());
  for (const [a, b, c] of F) { nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  return nb.map(s => [...s]);
}
// 뼈 가중치 [[뼈 번호, 가중치], …] — 4개까지 · 합 1
function normW(ws) {
  ws = ws.filter(x => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const s = ws.reduce((a, x) => a + x[1], 0) || 1; return ws.map(([b, w]) => [b, w / s]);
}
function mixW(a, b, t) {
  if (t <= 0) return a; const m = new Map();
  for (const [k, w] of a) m.set(k, (m.get(k) || 0) + w * (1 - t));
  for (const [k, w] of b) m.set(k, (m.get(k) || 0) + w * t);
  return normW([...m]);
}

// 가까운 점 찾기 (격자)
class Grid {
  constructor(P, cell = 0.025) { this.P = P; this.c = cell; this.m = new Map(); P.forEach((p, i) => { const k = this.key(p); (this.m.get(k) || this.m.set(k, []).get(k)).push(i); }); }
  key(p) { return Math.floor(p.x / this.c) + ',' + Math.floor(p.y / this.c) + ',' + Math.floor(p.z / this.c); }
  nearest(p, maxR = 0.08, skip) {
    const cx = Math.floor(p.x / this.c), cy = Math.floor(p.y / this.c), cz = Math.floor(p.z / this.c), R = Math.ceil(maxR / this.c);
    let best = -1, bd = maxR * maxR;
    for (let r = 0; r <= R; r++) {
      for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy), Math.abs(z - cz)) !== r) continue;
        const L = this.m.get(x + ',' + y + ',' + z); if (!L) continue;
        for (const i of L) { if (skip && skip(i)) continue; const d = this.P[i].distanceToSquared(p); if (d < bd) { bd = d; best = i; } }
      }
      if (best >= 0 && Math.sqrt(bd) < r * this.c) break; // 이 고리 안에서 찾은 게 다음 고리보다 가까움
    }
    return best;
  }
}
// 점들을 표면(점 + 법선) 밖으로 최소 clear만큼 밀어냄 (가장 가까운 점 기준)
function pushOut(P, list, grid, N, clear) {
  let moved = 0;
  for (const i of list) {
    const j = grid.nearest(P[i], 0.08); if (j < 0) continue;
    const c = typeof clear === 'function' ? clear(i) : clear, d = P[i].clone().sub(grid.P[j]).dot(N[j]);
    if (d < c) { P[i].addScaledVector(N[j], c - d); moved++; }
  }
  return moved;
}

// ----- 몸통 가로 단면의 볼록 껍질 (헐렁한 상의는 허리 · 등의 오목한 곳을 따라 들어가지 않음) -----
function hull2(pts) { // [[x, z]] → 볼록 껍질 (반시계)
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (pts.length < 3) return pts;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function hullR(h, cx, cz, dx, dz) { // 중심에서 (dx, dz) 방향으로 껍질까지 거리
  let best = 0;
  for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], ex = b[0] - a[0], ez = b[1] - a[1];
    const den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
    const t = ((a[0] - cx) * ez - (a[1] - cz) * ex) / den, u = ((a[0] - cx) * dz - (a[1] - cz) * dx) / den;
    if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t); }
  return best;
}
function torsoHulls(B) {
  const H = CLOTH.hull, out = [];
  for (let y = H.y0; y <= H.y1 + 1e-6; y += H.step) {
    const pts = []; B.WP.forEach((p, w) => { if (Math.abs(p.y - y) < H.step * 0.75 && Math.abs(p.x) < H.maxX && !/^(upperarm_|lowerarm_|hand_)/.test(B.WB[w])) pts.push([p.x, p.z]); });
    const h = hull2(pts); let cx = 0, cz = 0; for (const [x, z] of h) { cx += x; cz += z; } out.push({ y, h, cx: cx / h.length, cz: cz / h.length });
  }
  return out;
}
// 몸통 정점을 '단면 껍질 + 간격'까지 밖으로 (안쪽으로는 안 당김) — 높이에 따라 세기 w
function hullProject(S, isArm, hulls) {
  const H = CLOTH.hull;
  S.P.forEach((p, i) => {
    if (isArm[i] || p.y < H.y0 || p.y > H.y1) return;
    const w = sm01(H.fadeTop, H.fullTop, p.y); if (w <= 0) return;
    const f = (p.y - H.y0) / H.step, a = hulls[Math.min(hulls.length - 1, Math.floor(f))], b = hulls[Math.min(hulls.length - 1, Math.floor(f) + 1)], t = f - Math.floor(f);
    const cx = lerp(a.cx, b.cx, t), cz = lerp(a.cz, b.cz, t), dx = p.x - cx, dz = p.z - cz, r = Math.hypot(dx, dz); if (r < 1e-6) return;
    const R = lerp(hullR(a.h, a.cx, a.cz, dx / r, dz / r), hullR(b.h, b.cx, b.cz, dx / r, dz / r), t) + S.gap[i];
    if (R > r) { const k = 1 + (R / r - 1) * w; p.x = cx + dx * k; p.z = cz + dz * k; }
  });
}

// ----- 옷 표면 (몸 표면에서 고른 부분을 복사) -----
class Surf {
  constructor() { this.P = []; this.W = []; this.part = []; this.wr = []; this.edge = []; this.F = []; this.G = []; this.inset = []; this.uv = []; }
  add(p, w, part, wr, edge = 0) { this.P.push(p); this.W.push(w); this.part.push(part); this.wr.push(wr); this.edge.push(edge); return this.P.length - 1; }
  face(a, b, c, g = 'both') { this.F.push([a, b, c]); this.G.push(g); }
}
function surfFromBody(B, sel, part) {
  const S = new Surf(), local = new Map(); S.src = [];
  for (const f of B.good) {
    if (!sel[f[0]] || !sel[f[1]] || !sel[f[2]]) continue;
    S.face(...f.map(w => { let l = local.get(w); if (l === undefined) { l = S.add(B.WP[w].clone(), B.WW[w], part, 0); S.src.push(w); local.set(w, l); } return l; }));
  }
  return S;
}
// 경계 고리: 면이 한쪽에만 있는 모서리를 이어 붙임 (방향 = 면의 감는 방향)
function boundaryLoops(n, F) {
  const cnt = new Map(), key = (a, b) => a < b ? a * 1e6 + b : b * 1e6 + a;
  for (const [a, b, c] of F) for (const [u, v] of [[a, b], [b, c], [c, a]]) cnt.set(key(u, v), (cnt.get(key(u, v)) || 0) + 1);
  const next = new Map();
  for (const [a, b, c] of F) for (const [u, v] of [[a, b], [b, c], [c, a]]) if (cnt.get(key(u, v)) === 1) next.set(u, v);
  const seen = new Set(), loops = [];
  for (const s of next.keys()) {
    if (seen.has(s)) continue; const L = []; let u = s;
    while (u !== undefined && !seen.has(u)) { seen.add(u); L.push(u); u = next.get(u); }
    if (L.length >= 4 && u === s) loops.push(L);
  }
  return loops;
}
const centroid = (S, L) => L.reduce((a, i) => a.add(S.P[i]), new V3()).multiplyScalar(1 / L.length);

// 매끈하게 (Taubin: 줄어들지 않는 매끈하게) — 경계 점은 경계 이웃끼리만
function taubin(S, iters, steps = [0.5, -0.53]) {
  const n = S.P.length, nb = neighbors(S.P.length, S.F), bset = new Set(boundaryLoops(S.P.length, S.F).flat());
  const nbr = nb.map((L, i) => bset.has(i) ? L.filter(j => bset.has(j)) : L);
  for (let it = 0; it < iters; it++) for (const f of steps) {
    const np = S.P.map(p => p.clone());
    for (let i = 0; i < n; i++) { const L = nbr[i]; if (!L.length) continue;
      const a = new V3(); for (const j of L) a.add(S.P[j]); a.multiplyScalar(1 / L.length); np[i].addScaledVector(a.sub(S.P[i]), f); }
    S.P = np;
  }
}

// 경계 고리에서 띠를 이어 붙임 — prof = [[경계 바깥 방향 거리, 법선 방향 거리], …] 줄마다
// tdir(p) = 바깥 방향을 직접 줄 때(아래 · 팔 방향). 없으면 표면을 따라 바깥으로
function extrude(S, loop, o) {
  const N = vertexNormals(S.P, S.F), n = loop.length;
  const inner = new Map(); // 경계 점 → 붙은 면 중심
  for (const [a, b, c] of (o.faces || S.F)) { const m = S.P[a].clone().add(S.P[b]).add(S.P[c]).multiplyScalar(1 / 3); for (const v of [a, b, c]) (inner.get(v) || inner.set(v, []).get(v)).push(m); }
  let T = loop.map(i => {
    let t = o.tdir ? o.tdir(S.P[i]) : (inner.get(i) || []).reduce((a, m) => a.add(S.P[i].clone().sub(m)), new V3());
    t = t.clone().addScaledVector(N[i], -t.dot(N[i])); return t.normalize();
  });
  let NN = loop.map((i, k) => N[i].clone().addScaledVector(T[k], -N[i].dot(T[k])).normalize());
  const sm = A => A.map((v, k) => v.clone().add(A[(k + 1) % n]).add(A[(k + n - 1) % n]).normalize());
  T = sm(sm(T)); NN = sm(sm(NN));
  // 둘레 방향 길이(m) — 골지 · 박음질 무늬용. 이음매에서 무늬가 끊기지 않게 마지막 칸에 첫 점 복사본(u = 둘레 전체)
  const seam = !!o.code, U = [0];
  for (let k = 1; k <= n; k++) U.push(U[k - 1] + S.P[loop[k % n]].distanceTo(S.P[loop[k - 1]]));
  const cols = seam ? n + 1 : n, K = k => k % n;
  const mk = (q, w, r, k) => { const v = S.add(q, w, o.part, typeof o.wr === 'function' ? o.wr(r.s) : o.wr, r.g ?? 0); S.inset[v] = r.inset ?? 0; if (seam) S.uv[v] = [U[k], o.code]; return v; };
  let prev;
  if (o.dup) prev = Array.from({ length: cols }, (_, k) => mk(S.P[loop[K(k)]].clone(), S.W[loop[K(k)]], { s: 0, g: o.prof[0].g0 ?? 0 }, k));
  else prev = Array.from({ length: cols }, (_, k) => loop[K(k)]);
  const rows = [];
  o.prof.forEach((r, ri) => {
    r = Array.isArray(r) ? { dt: r[0], dn: r[1] } : r; r.s = (ri + 1) / o.prof.length;
    const row = [];
    for (let k = 0; k < n; k++) {
      const i = loop[k], q = S.P[i].clone().addScaledVector(T[k], r.dt).addScaledVector(NN[k], r.dn);
      row.push(mk(q, o.weights ? o.weights(i, r.s, q) : S.W[i], r, k));
    }
    if (seam) row.push(mk(S.P[row[0]].clone(), S.W[row[0]], r, n));
    for (let k = 0; k < cols - (seam ? 1 : 0); k++) { const k2 = seam ? k + 1 : (k + 1) % n; S.face(prev[k2], prev[k], row[k], o.group); S.face(prev[k2], row[k], row[k2], o.group); }
    rows.push(row); prev = row;
  });
  const flat = rows.flat(); flat.rows = rows; return flat;
}
// 띠 단면 만들기 (마감): 바깥 면 → 끝에서 안쪽으로 둥글게 말려(두께 2r) → 안쪽으로 turn만큼 접혀 들어감
//   at(t) = 띠 시작에서 t(m) 갔을 때 바깥쪽으로 벌어진 양 · stitch = 끝에서 박음질 줄까지(없으면 0)
//   g(정점 색 G) = 1 − 끝까지 거리 / range (끝 · 접힌 안쪽 = 1, 셰이더가 박음질 줄 위치로 씀) · inset = 바깥 면보다 안쪽으로 들어간 양
function finishProf(len, at, { stitch = 0, r = CLOTH.finish.r, turn = CLOTH.finish.turn, steps = CLOTH.finish.rollSteps } = {}) {
  const F = CLOTH.finish, ds = new Set([len * 0.5, len - F.range, len]);
  if (stitch) for (const e of [-F.stitchW, 0, F.stitchW]) ds.add(len - stitch + e);
  const out = [...ds].filter(t => t > 0.0015 && t <= len + 1e-9).sort((a, b) => a - b)
    .filter((t, i, A) => i === 0 || t - A[i - 1] > 0.0009 || t === len)
    .map(t => ({ dt: t, dn: at(t), g: Math.max(0, 1 - (len - t) / F.range), inset: 0 }));
  const e = at(len);
  for (let j = 1; j <= steps; j++) { const th = Math.PI * j / steps; out.push({ dt: len + r * Math.sin(th), dn: e - r + r * Math.cos(th), g: 1, inset: r * (1 - Math.cos(th)) }); }
  if (turn > 0) out.push({ dt: len - turn, dn: at(Math.max(0, len - turn)) - 2 * r, g: 1, inset: 2 * r });
  return out;
}

// ===== 축구화 (코드로 만든 모양: 발 단면을 따라 감싼 위 + 밑창 + 스터드) =====
function buildBoot(B, side, S) {
  const C = CLOTH.boot, sg = side === 'l' ? 1 : -1, fb = B.boneIndex['foot_' + side], bb = B.boneIndex['ball_' + side];
  // 발 + 발목 아래 다리(양말이 신발 속으로 들어가는 곳)를 감쌈
  const pts = []; B.WP.forEach((p, w) => { const n = B.WB[w]; if (n === 'foot_' + side || n === 'ball_' + side || (n === 'calf_' + side && p.y < C.collar)) pts.push(new V3(p.x * sg, p.y, p.z)); });
  let z0 = 1e9, z1 = -1e9, gy = 1e9; for (const p of pts) { z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); gy = Math.min(gy, p.y); }
  const NS = C.slices, dz = (z1 - z0) / NS; let sl = [];
  for (let s = 0; s < NS; s++) {
    const z = z0 + dz * (s + 0.5); let xa = 1e9, xb = -1e9, yt = -1e9;
    for (const p of pts) if (Math.abs(p.z - z) < dz * 0.8) { xa = Math.min(xa, p.x); xb = Math.max(xb, p.x); if (p.y < C.collar) yt = Math.max(yt, p.y); }
    sl.push({ z, xa, xb, yt });
  }
  for (let it = 0; it < 2; it++) sl = sl.map((s, i) => { const a = sl[Math.max(0, i - 1)], c = sl[Math.min(NS - 1, i + 1)];
    return { z: s.z, xa: (a.xa + 2 * s.xa + c.xa) / 4, xb: (a.xb + 2 * s.xb + c.xb) / 4, yt: Math.max(s.yt, (a.yt + 2 * s.yt + c.yt) / 4) }; });
  const ballZ = B.bonePos['ball_' + side].z;
  const yb = gy + C.soleH * 0.5;            // 위(발등)의 아래 끝 — 밑창 속으로 겹침
  const st = sl.map(s => ({ z: s.z, cx: (s.xa + s.xb) / 2, a: (s.xb - s.xa) / 2 + C.side, yt: Math.max(s.yt + C.top, s.z < C.collarZ ? C.collar : 0), sc: 1 }));
  // 앞코 · 뒤꿈치 둥글게: 끝 단면을 줄이며 앞뒤로 더 둠
  const capK = [0.45, 0.8, 0.97];
  const toe = capK.map(f => { const e = st[NS - 1]; return { ...e, z: e.z + dz * 0.5 + C.toeR * Math.sin(f * Math.PI / 2), sc: Math.cos(f * Math.PI / 2) }; });
  const heel = capK.map(f => { const e = st[0]; return { ...e, z: e.z - dz * 0.5 - C.heelR * Math.sin(f * Math.PI / 2), sc: Math.cos(f * Math.PI / 2) }; }).reverse();
  const stations = [...heel, ...st, ...toe];
  const sp = (c, e) => Math.sign(c) * Math.abs(c) ** (2 / e);
  const W = z => { const t = sm01(ballZ - C.ballBlend, ballZ + C.ballBlend, z); return normW([[fb, 1 - t], [bb, t]]); };
  const out = (x, y, z) => new V3(x * sg, y, z);
  const base = S.F.length, wrOf = part => part === PART.heel ? CLOTH.wrinkle.heel : part === PART.boot ? CLOTH.wrinkle.boot : 0;
  // 단면 고리 (위: 둥근 네모 / 밑창: 납작한 네모)
  const upperRing = (s, part) => { const R = []; const hh = (s.yt - yb) / 2 * s.sc, ym = yb + hh;
    for (let j = 0; j < C.ring; j++) { const t = (j / C.ring) * Math.PI * 2; R.push(S.add(out(s.cx + s.a * s.sc * sp(Math.cos(t), C.round), ym + hh * sp(Math.sin(t), C.round), s.z), W(s.z), part, wrOf(part))); } return R; };
  const soleRing = s => { const ab = (s.a * C.soleW + C.soleOut) * Math.max(s.sc, 0.25) ** 0.6, h = C.soleH, r = Math.min(0.003, ab * 0.4);
    return [[-ab, gy + r], [-ab + r, gy], [ab - r, gy], [ab, gy + r], [ab, gy + h - r], [ab - r, gy + h], [-ab + r, gy + h], [-ab, gy + h - r]]
      .map(([x, y]) => S.add(out(s.cx + x, y, s.z), W(s.z), PART.sole, 0)); };
  const loft = (rings, links) => {
    for (let i = 1; i < rings.length; i++) { if (!links[i]) continue; const A = rings[i - 1], Bv = rings[i], m = A.length;
      for (let j = 0; j < m; j++) { const j2 = (j + 1) % m; S.face(A[j], A[j2], Bv[j2]); S.face(A[j], Bv[j2], Bv[j]); } }
    const cap = (R, rev) => { const c = R.reduce((a, i) => a.add(S.P[i]), new V3()).multiplyScalar(1 / R.length);
      const ci = S.add(c, S.W[R[0]], S.part[R[0]], S.wr[R[0]]); for (let j = 0; j < R.length; j++) { const j2 = (j + 1) % R.length; rev ? S.face(ci, R[j2], R[j]) : S.face(ci, R[j], R[j2]); } };
    cap(rings[0], true); cap(rings[rings.length - 1], false); // 감는 방향: 앞(+z) · 아래(-y)를 바깥으로 (왼발 기준, 오른발은 나중에 뒤집음)
  };
  // 위: 뒤꿈치(heelZ 뒤)와 발등을 색이 또렷하게 나뉘게 경계 단면을 두 번 둠
  const UR = [], UL = []; let prevPart = null;
  for (const s of stations) {
    const part = s.z < C.heelZ ? PART.heel : PART.boot;
    if (prevPart !== null && part !== prevPart) { UR.push(upperRing(s, prevPart)); UL.push(true); UR.push(upperRing(s, part)); UL.push(false); }
    else { UR.push(upperRing(s, part)); UL.push(prevPart !== null); }
    prevPart = part;
  }
  loft(UR, UL);
  loft(stations.map(soleRing), stations.map((_, i) => i > 0));
  // 스터드 (밑창 아래로 살짝 — 잔디에 박히는 느낌)
  const len = (st[NS - 1].z - st[0].z), z0s = st[0].z;
  for (const [fz, fx] of C.studs) for (const sgx of [-1, 1]) {
    const z = z0s + len * fz, s = st.reduce((a, b) => Math.abs(b.z - z) < Math.abs(a.z - z) ? b : a), x = s.cx + sgx * s.a * C.soleW * fx;
    const top = [], bot = [];
    for (let j = 0; j < C.studSeg; j++) { const t = j / C.studSeg * Math.PI * 2;
      top.push(S.add(out(x + Math.cos(t) * C.studR, gy + 0.001, z + Math.sin(t) * C.studR), W(z), PART.stud, 0));
      bot.push(S.add(out(x + Math.cos(t) * C.studR * 0.7, gy - C.studH, z + Math.sin(t) * C.studR * 0.7), W(z), PART.stud, 0)); }
    loft([top, bot], [false, true]);
  }
  // 오른발은 x 거울이라 감는 방향이 뒤집힘 → 되돌림
  if (sg < 0) for (let i = base; i < S.F.length; i++) { const f = S.F[i]; [f[1], f[2]] = [f[2], f[1]]; }
}
// ===== 전체 =====
/** 몸(body)에서 옷을 만들고 몸의 가린 곳을 지움. 돌려줌: { kit(SkinnedMesh), report } */
export function buildKit(body) {
  const C = CLOTH, B = bodyInfo(body), nW = B.WP.length, P = B.WP, bn = B.WB;
  const bodyGrid = new Grid(P);
  const sel = f => { const s = new Uint8Array(nW); for (let w = 0; w < nW; w++) s[w] = f(bn[w], P[w]) ? 1 : 0; return s; };
  const torso = n => /^(spine_|clavicle_)/.test(n), hip = n => n === 'pelvis' || /^thigh_/.test(n);
  const inV = p => p.z > 0 && p.y > C.vneck.bottom + (Math.abs(p.x) / C.vneck.half) * (C.vneck.top - C.vneck.bottom);
  const shirtSel = sel((n, p) => torso(n) || (hip(n) && p.y >= C.shirtCut) || (/^upperarm_/.test(n) && Math.abs(p.x) < C.sleeveX));
  const shortsSel = sel((n, p) => hip(n) && p.y < C.shortsTop && p.y >= C.shortsHem);
  const sockSel = sel((n, p) => (/^calf_/.test(n) && p.y < C.sockTop) || (/^foot_/.test(n) && p.y > C.sockLow));
  const bootSel = sel((n, p) => /^(foot_|ball_)/.test(n) || (/^calf_/.test(n) && p.y < C.boot.collar));
  const report = { loops: {}, tris: {}, verts: {} };

  // --- 반바지 ---
  const SH = surfFromBody(B, shortsSel, PART.shorts);
  {
    const loops = boundaryLoops(SH.P.length, SH.F);
    const hems = loops.filter(L => centroid(SH, L).y < 0.8); report.loops.shorts = loops.map(L => +centroid(SH, L).y.toFixed(2));
    for (const L of hems) for (const i of L) SH.P[i].y = C.shortsHem;
    SH.gap = []; SH.P.forEach((p, i) => { const n = B.WN[SH.src[i]]; SH.gap[i] = lerp(C.shortsGap[0], C.shortsGap[1], sm01(0.85, C.shortsHem, p.y)); p.addScaledVector(n, SH.gap[i]); SH.wr[i] = C.wrinkle.shorts; });
    smoothPush(SH, C.smooth.shorts, bodyGrid, B.WN, C.minClear);
    const sc = C.shortsCuff;
    for (const L of hems) extrude(SH, L, { tdir: () => new V3(0, -1, 0), part: PART.shorts, wr: C.wrinkle.shorts, code: EDGE_CODE.stitch,
      prof: finishProf(sc.len, t => sc.flare * (t / sc.len) ** 1.5, { stitch: C.finish.shortsStitch }) });
  }
  const shortsN = vertexNormals(SH.P, SH.F), shortsGrid = new Grid(SH.P);

  // --- 상의 ---
  const ST = surfFromBody(B, shirtSel, PART.shirt);
  let neckL, hemL, sleeves;
  {
    const loops = boundaryLoops(ST.P.length, ST.F), typ = L => { const c = centroid(ST, L); return Math.abs(c.x) > 0.25 ? 'sleeve' : c.y > 1.4 ? 'neck' : c.y < 1.05 ? 'hem' : 'other'; };
    report.loops.shirt = loops.map(typ);
    neckL = loops.find(L => typ(L) === 'neck'); hemL = loops.find(L => typ(L) === 'hem'); sleeves = loops.filter(L => typ(L) === 'sleeve');
    for (const L of sleeves) for (const i of L) ST.P[i].x = Math.sign(ST.P[i].x) * C.sleeveX;
    for (const i of hemL) ST.P[i].y = C.shirtCut;
    ST.gap = []; ST.P.forEach((p, i) => {
      const n = B.WN[ST.src[i]], arm = /^upperarm_/.test(bn[ST.src[i]]) || Math.abs(p.x) > 0.21;
      const gap = arm ? lerp(C.sleeveGap[0], C.sleeveGap[1], sm01(0.2, C.sleeveX, Math.abs(p.x))) : lerp(C.shirtGap[0], C.shirtGap[1], sm01(1.30, C.shirtCut, p.y));
      p.addScaledVector(n, gap); ST.gap[i] = gap;
      ST.wr[i] = arm ? C.wrinkle.sleeve : lerp(C.wrinkle.shirt, C.wrinkle.shirtWaist, sm01(1.25, C.shirtCut, p.y));
    });
    smoothPush(ST, C.smooth.shirt, bodyGrid, B.WN, C.minClear);
    const isArm = ST.P.map((p, i) => /^upperarm_/.test(bn[ST.src[i]]) || Math.abs(B.WP[ST.src[i]].x) > 0.2);
    hullProject(ST, isArm, torsoHulls(B)); taubin(ST, 3);
    for (let k = 0; k < 2; k++) pushOut(ST.P, ST.P.map((_, i) => i), bodyGrid, B.WN, C.minClear);
  }
  // V넥: 앞가슴 V 자리 면 = '라운드 전용'(V넥일 땐 안 그림)
  const roundOnly = new Set();
  ST.F.forEach((f, i) => { if (f.some(v => inV(B.WP[ST.src[v]]))) { ST.G[i] = 'round'; roundOnly.add(i); } });
  let vFaces = ST.F.filter((f, i) => !roundOnly.has(i));
  let vNeck = boundaryLoops(ST.P.length, vFaces).find(L => { const c = centroid(ST, L); return Math.abs(c.x) < 0.25 && c.y > 1.35; });
  // V 테두리가 정점을 따라 계단처럼 깎이지 않게: 앞쪽 V 부분 점을 V 직선 위로 옮김 (xy 평면에서 수직으로).
  // 옮긴 점은 V넥 전용 복사본 → 라운드 칼라 모양은 그대로 (그 점을 쓰는 면도 V넥용 복사 면 / 라운드 전용으로 나눔)
  if (vNeck) {
    const b = C.vneck.bottom, k = (C.vneck.top - b) / C.vneck.half, kk = 1 + k * k, dup = new Map();
    for (const i of vNeck) { const p = ST.P[i]; if (p.z <= 0 || Math.abs(p.x) > C.vneck.half * 1.05) continue;
      const t = Math.max(0, (Math.abs(p.x) + (p.y - b) * k) / kk), q = new V3(Math.sign(p.x) * t, b + k * t, p.z);
      dup.set(i, ST.add(q, ST.W[i], ST.part[i], ST.wr[i])); ST.src.push(ST.src[i]); }
    const nF = ST.F.length;
    for (let fi = 0; fi < nF; fi++) { const f = ST.F[fi]; if (roundOnly.has(fi) || !f.some(v => dup.has(v))) continue;
      ST.G[fi] = 'round'; ST.face(...f.map(v => dup.get(v) ?? v), 'v'); }
    vFaces = ST.F.filter((f, i) => ST.G[i] !== 'round'); vNeck = vNeck.map(v => dup.get(v) ?? v);
  }
  // 밑단 (허리 → 아래로 늘어짐 · 반바지 밖 · 아래쪽은 허벅지를 조금 따라감)
  const hemRows = extrude(ST, hemL, { tdir: () => new V3(0, -1, 0), part: PART.shirt, wr: C.wrinkle.shirtWaist, code: EDGE_CODE.stitch,
    prof: finishProf(C.hem.len, t => C.hem.flare * (t / C.hem.len) ** 1.45, { stitch: C.finish.hemStitch }),
    weights: (i, s, q) => { const j = bodyGrid.nearest(q, 0.1); return j < 0 ? ST.W[i] : mixW(ST.W[i], B.WW[j], s * C.hem.follow * sm01(C.hem.followZ[0], C.hem.followZ[1], q.z)); } });
  // 밑단 가중치를 둘레 방향으로 고르게 (이웃 점끼리 뼈가 갑자기 바뀌면 달릴 때 밑단 끝이 들쭉날쭉해짐)
  { const n = hemL.length;
    for (const R of hemRows.rows) { for (let it = 0; it < C.hem.wSmooth; it++) {
      const W0 = R.slice(0, n).map(i => ST.W[i]);
      R.slice(0, n).forEach((i, k) => { ST.W[i] = mixW(mixW(W0[(k + n - 1) % n], W0[(k + 1) % n], 0.5), W0[k], 0.5); });
    } ST.W[R[n]] = ST.W[R[0]]; } }
  // 접힌 안쪽 겹(inset)은 그만큼 덜 밀어냄 → 두께 유지
  for (let k = 0; k < 3; k++) { pushOut(ST.P, hemRows, shortsGrid, shortsN, i => C.layerClear - ST.inset[i]); pushOut(ST.P, hemRows, bodyGrid, B.WN, i => C.minClear + C.layerClear - ST.inset[i]); }
  for (const R of hemRows.rows) ST.P[R[hemL.length]].copy(ST.P[R[0]]);
  // 반바지 윗부분(상의 속)은 상의 · 밑단보다 layerClear 안쪽으로 (상의를 밀면 울퉁불퉁해져서 반바지를 당김)
  {
    const stN = vertexNormals(ST.P, ST.F), stG = new Grid(ST.P), fold = i => ST.inset[i] > 0, hemBottom = C.shirtCut - C.hem.len;
    let moved = 0;
    for (const p of SH.P) { if (p.y < hemBottom + 0.005) continue; const j = stG.nearest(p, 0.08, fold); if (j < 0) continue; // 접힌 안쪽 겹은 기준에서 뺌
      const d = p.clone().sub(ST.P[j]).dot(stN[j]); if (d > -C.layerClear) { p.addScaledVector(stN[j], -C.layerClear - d); moved++; } }
    report.shortsPulledIn = moved;
    // 상의 속 반바지: 바로 위 상의와 같은 뼈 가중치를 따라가게 (밑단 끝 → +shortsHidden에서 전부) → 두 겹이 같이 움직임
    SH.P.forEach((p, i) => { const t = sm01(hemBottom, hemBottom + C.shortsHidden, p.y); if (t <= 0) return;
      const j = stG.nearest(p, 0.1, fold); if (j >= 0) SH.W[i] = mixW(SH.W[i], ST.W[j], t); });
  }
  // 소매 끝 = 골지 끝동 띠(PART.cuff, 팔에서 떨어져 벌어짐 · 끝은 안쪽으로 말림)
  for (const L of sleeves) extrude(ST, L, { tdir: p => new V3(Math.sign(p.x), 0, 0), part: PART.cuff, dup: true, wr: C.wrinkle.cuff, code: EDGE_CODE.rib,
    prof: finishProf(C.cuff.len, t => C.cuff.flare * (t / C.cuff.len) ** 1.5) });
  // 칼라 (라운드 / V넥 따로 — 띠 색 = PART.collar)
  // 골지 띠 · 위 끝은 목 쪽으로 둥글게 말려 안으로 접힘
  const collarProf = finishProf(C.collar.len, t => -C.collar.inward * t / C.collar.len, { turn: C.collar.len * 0.6 });
  const cR = extrude(ST, neckL, { part: PART.collar, dup: true, wr: C.wrinkle.collar, prof: collarProf, group: 'round', code: EDGE_CODE.rib });
  const cV = vNeck ? extrude(ST, vNeck, { part: PART.collar, dup: true, wr: C.wrinkle.collar, prof: collarProf, group: 'v', faces: vFaces, code: EDGE_CODE.rib }) : [];
  const fr2 = 2 * C.finish.r; // 목에 가장 가까운 안쪽 겹이 collar.clear
  for (let k = 0; k < 3; k++) pushOut(ST.P, [...cR, ...cV], bodyGrid, B.WN, i => C.collar.clear + fr2 - ST.inset[i]);
  for (const R of [...(cR.rows || []), ...(cV.rows || [])]) ST.P[R[R.length - 1]].copy(ST.P[R[0]]);

  // --- 양말 ---
  const SK = surfFromBody(B, sockSel, PART.socks);
  {
    const loops = boundaryLoops(SK.P.length, SK.F), tops = loops.filter(L => centroid(SK, L).y > 0.3);
    report.loops.socks = loops.map(L => +centroid(SK, L).y.toFixed(2));
    for (const L of tops) for (const i of L) SK.P[i].y = C.sockTop;
    SK.gap = []; SK.P.forEach((p, i) => { p.addScaledVector(B.WN[SK.src[i]], C.sockGap); SK.gap[i] = C.sockGap; SK.wr[i] = C.wrinkle.socks; });
    smoothPush(SK, C.smooth.socks, bodyGrid, B.WN, C.sockGap * 0.6);
    const bd = C.sockBand;
    for (const L of tops) {
      // 위로 3mm → 바깥으로 접혀 → 아래로 h 내려옴 → 아래 끝은 양말 쪽으로 둥글게 말림
      const sr = C.finish.sockR, roll = [1, 2, 3].map(j => { const th = Math.PI * j / 3; return { dt: -bd.h - sr * Math.sin(th), dn: bd.d * 0.9 - sr + sr * Math.cos(th), g: 1, inset: sr * (1 - Math.cos(th)) }; });
      const rows = extrude(SK, L, { tdir: () => new V3(0, 1, 0), part: PART.sockBand, dup: true, wr: C.wrinkle.band, code: EDGE_CODE.rib,
        prof: [{ dt: 0.003, dn: 0.004 }, { dt: 0.0015, dn: bd.d * 0.75 }, { dt: 0, dn: bd.d }, { dt: -bd.h * 0.5, dn: bd.d }, { dt: -bd.h, dn: bd.d * 0.9 }, ...roll],
        weights: (i, s, q) => { const j = bodyGrid.nearest(q, 0.1); return j < 0 ? SK.W[i] : B.WW[j]; } });
      const skN = vertexNormals(SK.P, SK.F), skG = new Grid(SK.P.slice(0, SK.src.length));
      pushOut(SK.P, rows, skG, skN, i => Math.max(0.002, 0.004 - SK.inset[i]));
      for (const R of rows.rows) SK.P[R[R.length - 1]].copy(SK.P[R[0]]);
    }
  }

  // --- 축구화 ---
  const BT = new Surf();
  for (const s of ['l', 'r']) buildBoot(B, s, BT);

  // ===== 몸: 가린 곳 지우기 =====
  const covered = new Uint8Array(nW);
  for (let w = 0; w < nW; w++) covered[w] = (shirtSel[w] && !inV(P[w])) || shortsSel[w] || sockSel[w] || bootSel[w] || (hip(bn[w]) && P[w].y >= C.shortsHem && P[w].y < C.shortsTop) ? 1 : 0;
  // 옷 끝(가리지 않은 곳)에서 몸 표면을 따라 잰 거리
  const dist = new Float32Array(nW).fill(Infinity), heap = [];
  const push = (d, v) => { heap.push([d, v]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i;
    if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  for (let w = 0; w < nW; w++) if (!covered[w]) { dist[w] = 0; push(0, w); }
  while (heap.length) { const [d, v] = pop(); if (d > dist[v] || d > C.hideMargin * 2) continue;
    for (const u of B.nb[v]) { const nd = d + P[v].distanceTo(P[u]); if (nd < dist[u]) { dist[u] = nd; push(nd, u); } } }
  const g = body.geometry, idx = g.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    const ws = [idx[t], idx[t + 1], idx[t + 2]].map(i => B.weld[i]);
    if (ws.every(w => covered[w] && dist[w] > C.hideMargin)) continue;
    keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  report.tris.bodyBefore = idx.length / 3; report.tris.body = keep.length / 3;
  g.setIndex(keep);
  // 몸 정점 색: R = 0 피부 / 0.5 손(키퍼 장갑) · G = 1 머리 뼈(SD 얼굴 때 숨김) · B = 1 옷 속(뚫림 검사용)
  const col = new Float32Array(B.N * 3);
  for (let i = 0; i < B.N; i++) { const w = B.weld[i], n = bn[w];
    col[i * 3] = /^(hand_|thumb_|index_|middle_|ring_|pinky_)/.test(n) ? 0.5 : 0; col[i * 3 + 1] = n === 'Head' ? 1 : 0; col[i * 3 + 2] = covered[w] ? 1 : 0; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));

  // ===== 옷 합치기 → kit 메시 1개 =====
  const all = [SH, ST, SK, BT], A = { P: [], W: [], part: [], wr: [], edge: [], uv: [] }, groups = { round: [], both: [], v: [] };
  for (const S of all) {
    const o = A.P.length; A.P.push(...S.P); A.W.push(...S.W); A.part.push(...S.part); A.wr.push(...S.wr); A.edge.push(...S.edge);
    for (let i = 0; i < S.P.length; i++) A.uv.push(S.uv[i]);
    S.F.forEach((f, i) => groups[S.G[i]].push(f[0] + o, f[1] + o, f[2] + o));
  }
  // 쓰지 않는 정점(띠의 첫 줄 등) 없음 — dup 정점은 띠 면이 씀
  const n = A.P.length, pos = new Float32Array(n * 3), sIdx = new Uint16Array(n * 4), sW = new Float32Array(n * 4), colr = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const NB = C.number;
  for (let i = 0; i < n; i++) {
    const p = A.P[i]; pos.set([p.x, p.y, p.z], i * 3);
    A.W[i].forEach(([b, w], k) => { sIdx[i * 4 + k] = b; sW[i * 4 + k] = w; });
    colr.set([A.part[i] / 10, A.edge[i], A.wr[i]], i * 3);
    // 등번호 자리 (상의 등 쪽만, 나머지는 범위 밖)
    const back = A.part[i] === PART.shirt && p.z < -0.02;
    uv.set(A.uv[i] ? A.uv[i] : back ? [(NB.cx - p.x) / NB.w + 0.5, (p.y - NB.cy) / NB.h + 0.5] : [-9, -9], i * 2); // 띠 = [둘레 길이, 무늬 종류]
  }
  const kg = new THREE.BufferGeometry();
  kg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  kg.setAttribute('skinIndex', new THREE.BufferAttribute(sIdx, 4));
  kg.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4));
  kg.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  kg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // 순서: [라운드 전용 | 공통 | V넥 전용] → 라운드 = 앞 두 묶음, V넥 = 뒤 두 묶음 (그리기 범위만 바꿈)
  kg.setIndex([...groups.round, ...groups.both, ...groups.v]);
  kg.computeVertexNormals();
  const kit = new THREE.SkinnedMesh(kg, new THREE.MeshStandardMaterial({ name: 'cloth', vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
  kit.name = 'kit';
  kit.userData.apex = { round: groups.round.length, both: groups.both.length, v: groups.v.length, parts: PART, edgeCode: EDGE_CODE };
  const triOf = S => S.F.length;
  Object.assign(report.tris, { shorts: triOf(SH), shirt: triOf(ST), socks: triOf(SK), boots: triOf(BT), kitRound: (groups.round.length + groups.both.length) / 3, kitV: (groups.both.length + groups.v.length) / 3 });
  report.verts = { kit: n, body: B.N };
  return { kit, report };
}
// 매끈하게 + 몸 밖으로 밀기를 번갈아
// 천처럼: 매번 안쪽으로 당기며 매끈하게(근육 골은 다리처럼 건너감) → 몸에서 그 자리 간격(S.gap × keep)보다 가까워지면 밀어냄
//         = 볼록한 곳은 정해진 간격, 오목한 곳(근육 사이 · 겨드랑이)은 덮고 지나감. 끝에 살짝 Taubin으로 울퉁불퉁 정리
function smoothPush(S, iters, grid, N, minClear) {
  const L = S.P.map((_, i) => i), keep = CLOTH.gapKeep;
  for (let k = 0; k < iters; k++) { taubin(S, 1, [CLOTH.shrink]); pushOut(S.P, L, grid, N, i => Math.max(minClear, S.gap[i] * keep)); }
  taubin(S, 2); for (let k = 0; k < 2; k++) pushOut(S.P, L, grid, N, minClear);
}
