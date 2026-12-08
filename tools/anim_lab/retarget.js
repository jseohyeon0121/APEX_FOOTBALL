// 합치기(리타겟) 도구 — 브라우저 모듈. 원본 파일은 이 코드로만 읽고, 결과 glb만 저장소에 들어감.
// - Mixamo(mixamorig, cm) 동작 → Quaternius(UE 뼈 이름, m) 뼈대로 옮김: 기본 자세(둘 다 T자 · +z 정면)에서 '월드 회전 변화량'을 그대로 옮기는 방식
// - Quaternius UAL 동작도 같은 방법(뼈 이름 같음)으로 다시 뽑음 → 몸 비율 차이(골반 높이) 자동 보정
// - 좌우대칭(미러): 옮긴 결과의 월드 회전을 x축 거울로 뒤집고 _l ↔ _r을 바꿈 (오른발 슛 → 왼발 슛)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// ===== 설정값 =====
export const PACK = {
  fps: 30,                 // 동작 샘플링 (초당 프레임)
  quatEps: 1e-4,           // 이 값보다 안 움직이는 뼈는 트랙을 뺌 (파일 크기)
  posEps: 1e-4,
  stanceBand: 0.035,
  travelWin: 0.5,          // 제자리로 만들 때 이동 경로로 보는 이동 평균 길이(초)
  contactY: 0.16,          // 차는 순간: 발끝 높이가 이 값(m) 아래이고 앞으로 움직이는 프레임 중 가장 빠를 때 (공 지름 0.22m)       // 자연 속도 계산: 발이 가장 낮은 높이 + 이 값(m) 안이면 땅을 딛고 있다고 봄
  // 몸 부위(유니폼 색칠) 경계 — 기본 자세(T자) 높이 · 팔 거리 기준(m)
  region: { shirtLow: 0.93, shortsLow: 0.60, sockTop: 0.49, bootTop: 0.13, sleeve: 0.36 },
};
// 부위 번호 (COLOR_0.r × 10 으로 저장)
export const REGION = { skin: 0, shirt: 1, shorts: 2, socks: 3, boots: 4, hands: 5 };

// Mixamo → UE(Quaternius) 뼈 이름
const MX = { Hips: 'pelvis', Spine: 'spine_01', Spine1: 'spine_02', Spine2: 'spine_03', Neck: 'neck_01', Head: 'Head' };
for (const [S, s] of [['Left', 'l'], ['Right', 'r']]) {
  Object.assign(MX, { [S + 'Shoulder']: 'clavicle_' + s, [S + 'Arm']: 'upperarm_' + s, [S + 'ForeArm']: 'lowerarm_' + s, [S + 'Hand']: 'hand_' + s,
    [S + 'UpLeg']: 'thigh_' + s, [S + 'Leg']: 'calf_' + s, [S + 'Foot']: 'foot_' + s, [S + 'ToeBase']: 'ball_' + s });
  for (const [F, f] of [['Thumb', 'thumb'], ['Index', 'index'], ['Middle', 'middle'], ['Ring', 'ring'], ['Pinky', 'pinky']])
    for (let i = 1; i <= 3; i++) MX[`${S}Hand${F}${i}`] = `${f}_0${i}_${s}`;
}
const oppName = n => n.endsWith('_l') ? n.slice(0, -2) + '_r' : n.endsWith('_r') ? n.slice(0, -2) + '_l' : n;
const mirQ = q => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);

const gltfLoader = new GLTFLoader(), fbxLoader = new FBXLoader();
export const loadGltf = url => gltfLoader.loadAsync(url);
export async function loadFbx(url) { const o = await fbxLoader.loadAsync(url); return { scene: o, animations: o.animations.filter(a => a.tracks.length) }; }

// 뼈대 정보: 이름 · 부모 · 기본 자세(로컬 · 월드)
function rigInfo(root, nameOf = n => n) {
  root.updateMatrixWorld(true);
  const bones = []; root.traverse(o => { if (o.isBone) bones.push(o); });
  const byName = {}, info = [];
  for (const b of bones) {
    const n = nameOf(b.name); if (!n) continue;
    const d = { name: n, obj: b, parent: b.parent?.isBone ? nameOf(b.parent.name) : null,
      lq: b.quaternion.clone(), lp: b.position.clone(), wq: new THREE.Quaternion(), wp: new THREE.Vector3(), depth: 0 };
    b.getWorldQuaternion(d.wq); b.getWorldPosition(d.wp);
    let p = b.parent; while (p?.isBone) { d.depth++; p = p.parent; }
    byName[n] = d; info.push(d);
  }
  info.sort((a, b) => a.depth - b.depth);
  // 맨 위 뼈의 부모(Armature 등) 월드 변환
  const top = info[0].obj.parent; const pw = new THREE.Matrix4(); if (top) pw.copy(top.matrixWorld);
  return { list: info, byName, parentWorld: pw, parentWorldQ: new THREE.Quaternion().setFromRotationMatrix(pw) };
}

/** 대상 뼈대(Quaternius) 정보 — 캐릭터 gltf에서 */
export function targetRig(charGltf) { return rigInfo(charGltf.scene); }

/**
 * 동작 하나를 대상 뼈대로 옮김.
 * src: { scene, clip, kind: 'mixamo' | 'ue' }
 * 반환: { frames: [{ wq: {bone: Quaternion}, pelvis: Vector3(월드) }], dur }
 */
export function sampleRetarget(tgt, src, opts = {}) {
  const fps = opts.fps || PACK.fps;
  const nameOf = src.kind === 'mixamo' ? n => MX[n.replace(/^mixamorig:?/, '')] || null : n => (tgt.byName[n] ? n : null);
  const S = rigInfo(src.scene, nameOf); // 샘플링 전 = 기본 자세
  const mixer = new THREE.AnimationMixer(src.scene);
  const act = mixer.clipAction(src.clip); act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true; act.play();
  const dur = src.clip.duration, n = Math.max(2, Math.round(dur * fps) + 1);
  const k = tgt.byName.pelvis.wp.y / S.byName.pelvis.wp.y; // 골반 높이 비율 (단위 cm → m 포함)
  const frames = [];
  const tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    mixer.setTime(Math.min(dur, i / fps)); src.scene.updateMatrixWorld(true);
    const wq = {};
    for (const t of tgt.list) {
      const s = S.byName[t.name];
      const pW = t.parent ? wq[t.parent] : tgt.parentWorldQ;
      if (s && !/_leaf_|^root$/.test(t.name)) {
        s.obj.getWorldQuaternion(tmpQ);
        wq[t.name] = tmpQ.clone().multiply(s.wq.clone().invert()).multiply(t.wq);
      } else wq[t.name] = pW.clone().multiply(t.lq);
    }
    S.byName.pelvis.obj.getWorldPosition(tmpP);
    const pelvis = t0(tgt).clone().add(tmpP.clone().sub(S.byName.pelvis.wp).multiplyScalar(k));
    frames.push({ wq, pelvis });
  }
  mixer.stopAllAction(); mixer.uncacheRoot(src.scene);
  return { frames, dur: (n - 1) / fps, fps };
}
const t0 = tgt => tgt.byName.pelvis.wp;

/** 좌우대칭 */
export function mirrorFrames(res) {
  return { ...res, frames: res.frames.map(f => {
    const wq = {}; for (const n in f.wq) wq[n] = mirQ(f.wq[oppName(n)]);
    return { wq, pelvis: new THREE.Vector3(-f.pelvis.x, f.pelvis.y, f.pelvis.z) };
  }) };
}

/** 앞으로 나가는 움직임(루트 모션)을 빼고 제자리로: 골반 xz에서 이동 평균(PACK.travelWin초)을 뺌 → 몸 흔들림만 남음.
 * 반환: 평균 이동 속도(m/s) · 프레임별 이동 경로(travel: [x, z], 게임이 나중에 쓸 수 있게) · 남은 흔들림 최대(m) */
export function removeTravel(res) {
  const F = res.frames, n = F.length, h = Math.max(1, Math.round(PACK.travelWin * res.fps / 2));
  const xs = F.map(f => f.pelvis.x), zs = F.map(f => f.pelvis.z), x0 = xs[0], z0 = zs[0];
  const avg = (a, i) => { let s = 0, c = 0; for (let k = i - h; k <= i + h; k++) { s += a[Math.min(n - 1, Math.max(0, k))]; c++; } return s / c; };
  const tr = []; let resid = 0;
  for (let i = 0; i < n; i++) tr.push([avg(xs, i) - x0, avg(zs, i) - z0]);
  for (let i = 0; i < n; i++) { F[i].pelvis.x -= tr[i][0]; F[i].pelvis.z -= tr[i][1]; resid = Math.max(resid, Math.hypot(F[i].pelvis.x - x0, F[i].pelvis.z - z0)); }
  return { travelSpeed: Math.hypot(xs[n - 1] - x0, zs[n - 1] - z0) / res.dur, residual: resid, travel: tr.map(([x, z]) => [+x.toFixed(3), +z.toFixed(3)]) };
}

/** 차는 발 찾기: 발끝(ball_l/r)이 가장 빨리 움직이는 쪽 */
export function kickFootOf(tgt, res) {
  let best = { l: 0, r: 0 }, prev = null;
  for (const f of res.frames) { const P = bonePositions(tgt, f);
    if (prev) for (const s of ['l', 'r']) best[s] = Math.max(best[s], P['ball_' + s].distanceTo(prev['ball_' + s]) * res.fps);
    prev = P; }
  return best.l > best.r ? 'l' : 'r';
}

/** 프레임별 월드 뼈 위치 (분석용) — 대상 뼈대의 기본 길이로 */
export function bonePositions(tgt, f) {
  const P = {}, W = {};
  for (const t of tgt.list) {
    const wq = f.wq[t.name];
    if (t.name === 'pelvis') P[t.name] = f.pelvis.clone();
    else if (!t.parent) P[t.name] = t.wp.clone();
    else P[t.name] = t.lp.clone().applyQuaternion(f.wq[t.parent]).add(P[t.parent]).add(new THREE.Vector3()); // 부모 월드 회전 × 로컬 위치 (부모 크기 1 가정)
    W[t.name] = wq;
  }
  return P;
}

/** 분석: 발 높이 · 자연 속도(제자리 동작에서 딛는 발이 뒤로 가는 속도) · 차는 순간 */
export function analyze(tgt, res, kickFoot = null) {
  const pos = res.frames.map(f => bonePositions(tgt, f));
  const footY = pos.map(P => Math.min(P.ball_l.y, P.ball_r.y, P.foot_l.y, P.foot_r.y));
  const minFoot = Math.min(...footY);
  // 자연 속도
  let sum = 0, cnt = 0;
  for (let i = 1; i < pos.length; i++) for (const s of ['l', 'r']) {
    const y = Math.min(pos[i]['ball_' + s].y, pos[i]['foot_' + s].y);
    if (y > minFoot + PACK.stanceBand) continue;
    const v = (pos[i]['foot_' + s].z - pos[i - 1]['foot_' + s].z) * res.fps;
    if (v < 0) { sum += -v; cnt++; }
  }
  const out = { minFoot: +minFoot.toFixed(3), naturalSpeed: cnt ? +(sum / cnt).toFixed(2) : 0 };
  if (kickFoot) {
    let best = -1, bi = 0; const bn = 'ball_' + kickFoot;
    for (let i = 1; i < pos.length; i++) {
      const d = pos[i][bn].clone().sub(pos[i - 1][bn]), v = d.length() * res.fps;
      if (v > best && pos[i][bn].y < PACK.contactY && d.z > 0) { best = v; bi = i; }
    }
    const P = pos[bi][bn], pel = res.frames[bi].pelvis;
    out.contactT = +(bi / res.fps).toFixed(3); out.footSpeed = +best.toFixed(2);
    out.contactFoot = [+(P.x).toFixed(3), +(P.y).toFixed(3), +(P.z).toFixed(3)]; // 몸 기준(제자리) 발끝 위치
    out.contactPelvis = [+pel.x.toFixed(3), +pel.z.toFixed(3)];
  }
  return out;
}

/** 프레임 → AnimationClip (로컬 회전 + 골반 위치) */
export function toClip(tgt, res, name) {
  const F = res.frames, n = F.length, times = new Float32Array(n);
  for (let i = 0; i < n; i++) times[i] = i / res.fps;
  const tracks = [];
  const rootInv = new THREE.Matrix4().copy(tgt.byName.pelvis.obj.parent.matrixWorld).invert();
  for (const t of tgt.list) {
    if (t.name === 'root' || /_leaf_/.test(t.name)) continue;
    const v = new Float32Array(n * 4); let prev = null, moved = false;
    for (let i = 0; i < n; i++) {
      const pW = t.parent ? F[i].wq[t.parent] : tgt.parentWorldQ;
      const q = pW.clone().invert().multiply(F[i].wq[t.name]).normalize();
      if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      if (q.angleTo(t.lq) > PACK.quatEps) moved = true;
      q.toArray(v, i * 4); prev = q;
    }
    if (moved) tracks.push(new THREE.QuaternionKeyframeTrack(t.name + '.quaternion', times, v));
  }
  const pv = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) F[i].pelvis.clone().applyMatrix4(rootInv).toArray(pv, i * 3);
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
  return new THREE.AnimationClip(name, res.dur, tracks);
}

/** 동작 파일용 뼈대(메시 없음) */
export function bareArmature(tgt) {
  const arm = new THREE.Object3D(); arm.name = 'Armature';
  const made = {};
  for (const t of tgt.list) {
    const b = new THREE.Bone(); b.name = t.name; b.position.copy(t.lp); b.quaternion.copy(t.lq);
    (t.parent ? made[t.parent] : arm).add(b); made[t.name] = b;
  }
  return arm;
}

export function exportGlb(obj, animations = []) {
  return new Promise((res, rej) => new GLTFExporter().parse(obj, res, rej, { binary: true, animations, onlyVisible: false }));
}

// ===== 사람 모델 정리 =====
/** 몸 부위 번호를 정점마다 계산 (기본 자세 위치 + 가장 큰 영향 뼈) → COLOR_0.r = 번호 / 10 · COLOR_0.g = 1이면 머리(Head 뼈) — SD 얼굴을 붙일 때 숨김 */
export function paintRegions(mesh) {
  const R = PACK.region, g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const bones = mesh.skeleton.bones, col = new Float32Array(pos.count * 3), v = new THREE.Vector3();
  const count = {};
  mesh.updateMatrixWorld(true);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld);
    let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } }
    const bn = bones[bi].name, y = v.y, ax = Math.abs(v.x);
    let r = REGION.skin;
    if (/^(spine_|clavicle_)/.test(bn)) r = REGION.shirt;
    else if (bn === 'pelvis') r = y >= R.shirtLow ? REGION.shirt : REGION.shorts;
    else if (/^thigh_/.test(bn)) r = y >= R.shortsLow ? REGION.shorts : REGION.skin;
    else if (/^calf_/.test(bn)) r = y < R.bootTop ? REGION.boots : y < R.sockTop ? REGION.socks : REGION.skin;
    else if (/^(foot_|ball_)/.test(bn)) r = REGION.boots;
    else if (/^upperarm_/.test(bn)) r = ax < R.sleeve ? REGION.shirt : REGION.skin;
    else if (/^(hand_|thumb_|index_|middle_|ring_|pinky_)/.test(bn)) r = REGION.hands;
    col[i * 3] = r / 10; col[i * 3 + 1] = bn === 'Head' ? 1 : 0; count[r] = (count[r] || 0) + 1;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return count;
}
export function stripAttrs(g, keep) { for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k); }
