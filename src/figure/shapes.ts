import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type P3 = [number, number, number]
/** วงแปดเหลี่ยมในระนาบ YZ ที่ระยะ x: h ครึ่งสูง d ครึ่งลึก c มุมตัด */
export const oct = (x: number, h: number, d: number, y = 0, z = 0, c = 0.32): P3[] => {
  const a = h - Math.min(h, d) * c, b = d - Math.min(h, d) * c
  return [[x, y + h, z - b], [x, y + h, z + b], [x, y + a, z + d], [x, y - a, z + d], [x, y - h, z + b], [x, y - h, z - b], [x, y - a, z - d], [x, y + a, z - d]]
}
/** วงเดียวกันแต่เอียงตามแนวงอ (องศา) ใช้กับนิ้ว */
export const turn = (x: number, y: number, deg: number, h: number, d: number, c = 0.3): P3[] => {
  const s = Math.sin(deg * Math.PI / 180), k = Math.cos(deg * Math.PI / 180)
  return oct(0, h, d, 0, 0, c).map(([, py, pz]) => [x - s * py, y + k * py, pz])
}
/** ต่อวงเป็นท่อนเดียวผิวมนเรียบ วงเหลี่ยมถูกเกลาเป็นโค้ง หัวท้ายเป็นโดม end คือความนูนของโดม (0 แบน 1 ครึ่งวงกลม) จำนวนจุดขึ้นกับจำนวนวง จึงใช้คู่กับ morph ได้ */
export function loft(rings: P3[][], end = 0.35) {
  const E = 3, S = rings.length > 2 ? 4 : 1, D = 4, N = rings[0].length * E, R = rings.map(r => {
    const o: P3[] = [], n = r.length
    for (let i = 0; i < n; i++) for (let k = 0; k < E; k++) { const a = r[i], b = r[(i + 1) % n], c = r[(i + 2) % n], t = k / E, w = [(1 - t) * (1 - t) / 2, (1 + 2 * t - 2 * t * t) / 2, t * t / 2]; o.push([0, 1, 2].map(j => a[j] * w[0] + b[j] * w[1] + c[j] * w[2]) as P3) }
    return o
  })
  const mid = (r: P3[]) => [0, 1, 2].map(j => r.reduce((s, p) => s + p[j], 0) / r.length) as P3, dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const h = R.slice(1).map((r, i) => Math.max(0.02, r.reduce((s, p, k) => s + dist(p, R[i][k]), 0) / N)), rows: P3[][] = []
  // โค้งผ่านทุกวงโดยไม่ล้นเกินค่าของวงข้าง ๆ
  const slope = (r: number, i: number, j: number) => { const d = (k: number) => (R[k + 1][i][j] - R[k][i][j]) / h[k]; if (!r || r === R.length - 1) return d(r ? r - 1 : 0); const a = d(r - 1), b = d(r); return a * b <= 0 ? 0 : 2 * a * b / (a + b) }
  R.forEach((r, q) => { rows.push(r); if (q < R.length - 1) for (let s = 1; s < S; s++) { const t = s / S, t2 = t * t, t3 = t2 * t; rows.push(r.map((p, i) => [0, 1, 2].map(j => (2 * t3 - 3 * t2 + 1) * p[j] + (t3 - 2 * t2 + t) * h[q] * slope(q, i, j) + (3 * t2 - 2 * t3) * R[q + 1][i][j] + (t3 - t2) * h[q] * slope(q + 1, i, j)) as P3)) } })
  const dome = (r: P3[], from: P3[]) => {
    const c = mid(r), n: P3 = [0, 0, 0], far = mid(from)
    r.forEach((a, i) => { const b = r[(i + 1) % N]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]) })
    const l = Math.hypot(...n) || 1, side = (c[0] - far[0]) * n[0] + (c[1] - far[1]) * n[1] + (c[2] - far[2]) * n[2] < 0 ? -1 : 1, out = Math.min(...r.map(p => dist(p, c))) * end * side / l
    return { tip: c.map((v, j) => v + n[j] * out) as P3, rings: Array.from({ length: D - 1 }, (_, i) => { const a = (i + 1) / D * Math.PI / 2, k = Math.cos(a), u = Math.sin(a) * out; return r.map(p => p.map((v, j) => c[j] + (v - c[j]) * k + n[j] * u) as P3) }) }
  }
  const A = dome(R[0], R[1]), B = dome(R[R.length - 1], R[R.length - 2]), all = [...A.rings.reverse(), ...rows, ...B.rings], v = all.flat(2), ix: number[] = [], last = all.length * N
  v.push(...A.tip, ...B.tip)
  for (let q = 0; q < all.length - 1; q++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = q * N; ix.push(a + i, a + N + i, a + N + j, a + i, a + N + j, a + j) }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N, e = last - N; ix.push(last, i, j, last + 1, e + j, e + i) }
  let vol = 0; const at = (i: number, j: number) => v[i * 3 + j]
  for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]]; vol += at(a, 0) * (at(b, 1) * at(c, 2) - at(b, 2) * at(c, 1)) - at(a, 1) * (at(b, 0) * at(c, 2) - at(b, 2) * at(c, 0)) + at(a, 2) * (at(b, 0) * at(c, 1) - at(b, 1) * at(c, 0)) }
  if (vol < 0) for (let i = 0; i < ix.length; i += 3) { const x = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = x }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g
}
/** กล่องมุมมนอ้วน ไม่บอกรัศมี = มนตามด้านที่สั้นที่สุด */
export function chunk(x: number, y: number, z: number, r?: number, cap = 0.14) { const m = Math.min(x, y, z); return new RoundedBoxGeometry(x, y, z, 4, Math.min(m * 0.499, r === undefined ? m * 0.4 : Math.max(r, Math.min(m * 0.36, cap)))) }
/** ท่อนผิวเหลี่ยม ใช้กับแผ่นผ้าบาง */
function facet(rings: P3[][]) {
  const v: number[] = [], tri = (a: P3, b: P3, c: P3) => v.push(...a, ...b, ...c)
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r], B = rings[r + 1], n = A.length
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(A[i], B[i], B[j]); tri(A[i], B[j], A[j]) }
  }
  const cap = (R: P3[], flip: boolean) => { for (let i = 1; i < R.length - 1; i++) flip ? tri(R[0], R[i + 1], R[i]) : tri(R[0], R[i], R[i + 1]) }
  cap(rings[0], false); cap(rings[rings.length - 1], true)
  let vol = 0
  for (let i = 0; i < v.length; i += 9) vol += v[i] * (v[i + 4] * v[i + 8] - v[i + 5] * v[i + 7]) - v[i + 1] * (v[i + 3] * v[i + 8] - v[i + 5] * v[i + 6]) + v[i + 2] * (v[i + 3] * v[i + 7] - v[i + 4] * v[i + 6])
  if (vol < 0) for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) { const t = v[i + 3 + k]; v[i + 3 + k] = v[i + 6 + k]; v[i + 6 + k] = t }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals()
  return g
}
/** ปกเสื้อหนึ่งข้าง: แผ่นผ้าหนา t จากแนวพับ fold ลงไปถึงชาย hem พร้อมเส้นขลิบตามชายและขอบหน้า */
export function leaf(fold: THREE.Vector3[], hem: THREE.Vector3[], t: number) {
  const n = 14, A = new THREE.CatmullRomCurve3(fold), B = new THREE.CatmullRomCurve3(hem), P: THREE.Vector3[] = [], Q: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) { P.push(A.getPoint(i / n)); Q.push(B.getPoint(i / n)) }
  const arr = (v: THREE.Vector3): P3 => [v.x, v.y, v.z], out = new THREE.Vector3(), rim: THREE.Vector3[] = []
  const rings = P.map((p, i) => {
    out.set(p.x + Q[i].x, 0, p.z + Q[i].z).normalize(); out.y = 0.75; out.normalize().multiplyScalar(t)
    const mid = p.clone().lerp(Q[i], 0.4).addScaledVector(out, 0.7), up = (v: THREE.Vector3) => v.clone().add(out); rim.push(Q[i].clone().addScaledVector(out, 0.9))
    if (!i) rim.unshift(p.clone().addScaledVector(out, 0.9))
    return [arr(p), arr(mid), arr(Q[i]), arr(up(Q[i])), arr(up(mid)), arr(up(p))]
  })
  const path = new THREE.CurvePath<THREE.Vector3>(); for (let i = 0; i < rim.length - 1; i++) path.add(new THREE.LineCurve3(rim[i], rim[i + 1]))
  return { cloth: facet(rings), edge: new THREE.TubeGeometry(path, 90, 0.017, 6) }
}
/** สี่เหลี่ยมมนในระนาบ YZ หันหน้าไปทาง +X: กว้าง w (แกน z) สูง h รัศมีมุมบนกับมุมล่าง */
export const round = (w: number, h: number, top: number, low = top) => {
  const a = w / 2, b = h / 2, s = new THREE.Shape()
  s.moveTo(-a + low, -b); s.lineTo(a - low, -b); s.absarc(a - low, -b + low, low, -Math.PI / 2, 0, false); s.lineTo(a, b - top); s.absarc(a - top, b - top, top, 0, Math.PI / 2, false)
  s.lineTo(-a + top, b); s.absarc(-a + top, b - top, top, Math.PI / 2, Math.PI, false); s.lineTo(-a, -b + low); s.absarc(-a + low, -b + low, low, Math.PI, Math.PI * 1.5, false); return s
}
/** ก้อนหน้าแบน: ด้านหน้าเป็นสี่เหลี่ยมมุมมนใหญ่ ขอบหน้าหลังลบมุมนิดเดียว บอกเป็นขอบเขตเหมือนกล่อง */
export function plate(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, top: number, low = top, bevel = 0.06) {
  const g = new THREE.ExtrudeGeometry(round(z1 - z0 - bevel * 2, y1 - y0 - bevel * 2, Math.max(0.01, top - bevel), Math.max(0.01, low - bevel)), { depth: x1 - x0 - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 12 })
  g.rotateY(Math.PI / 2); g.translate(x0 + bevel, (y0 + y1) / 2, (z0 + z1) / 2); return g
}
/** แผ่นมุมมน กว้าง x ลึก z หนา h ฐานอยู่ที่ y = 0 */
export function slab(x: number, z: number, h: number, r: number, bevel: number) {
  const a = x / 2 - bevel, b = z / 2 - bevel, q = r - bevel, s = new THREE.Shape()
  s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.absarc(a - q, -b + q, q, -Math.PI / 2, 0, false); s.lineTo(a, b - q); s.absarc(a - q, b - q, q, 0, Math.PI / 2, false)
  s.lineTo(-a + q, b); s.absarc(-a + q, b - q, q, Math.PI / 2, Math.PI, false); s.lineTo(-a, -b + q); s.absarc(-a + q, -b + q, q, Math.PI, Math.PI * 1.5, false)
  const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10 })
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0); return g
}
export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt))
export const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export function rng(seed: number) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
