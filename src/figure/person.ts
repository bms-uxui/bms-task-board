import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dressHair } from './hair'
import type { Look } from './look'
import { leaf, loft, oct, plate, round, type P3 } from './shapes'

export const ARM = 0.95, FORE = 0.95
type Mats = Record<'skin' | 'limb' | 'hair' | 'fade' | 'shirt' | 'piping' | 'red' | 'pants' | 'frame' | 'eye' | 'ink' | 'lid' | 'nose' | 'mouth' | 'gape' | 'tongue', THREE.Material>
export type Kit = {
  M: Mats
  add: (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number) => THREE.Mesh
  box: (p: THREE.Object3D, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r?: number) => THREE.Mesh
  group: (p: THREE.Object3D, x?: number, y?: number, z?: number) => THREE.Group
}
export const soft = (g: THREE.BufferGeometry) => toCreasedNormals(g, 0.95)
export const empty = (o: THREE.Object3D) => { o.traverse(c => { if (c !== o) (c as THREE.Mesh).geometry?.dispose() }); o.clear() }

/** ลำตัว แขน และขา ตามเพศกับความอ้วนผอม */
export function dressBody({ M, add, box }: Kit, p: { trunk: THREE.Group; legs: THREE.Group; arms: { upper: THREE.Group; fore: THREE.Group; shoulder: THREE.Vector3; side: number }[] }, look: Look) {
  const F = look.sex === 'f' ? 1 : 0, fat = Math.max(0, look.body), thin = Math.max(0, -look.body)
  //            สูง    ลึก    กว้าง  ยื่นหน้า | หญิง              | อ้วนเพิ่ม         | ผอมลด      | มุมตัด
  const R = ([[-0.62, 0.34, 0.5, 0, 0.35, 0.52, 0, 0.16, 0.2, 0.04, 0.05, 0.08, 0.4], [0, 0.35, 0.52, 0, 0.35, 0.5, 0, 0.34, 0.34, 0.14, 0.06, 0.09, 0.4],
    [0.42, 0.35, 0.52, 0, 0.32, 0.46, 0, 0.38, 0.36, 0.18, 0.06, 0.09, 0.4], [0.85, 0.35, 0.53, 0, 0.32, 0.45, 0, 0.28, 0.28, 0.12, 0.06, 0.09, 0.4],
    [1.42, 0.36, 0.56, 0, 0.34, 0.5, 0.02, 0.13, 0.15, 0.04, 0.06, 0.08, 0.45], [1.8, 0.34, 0.54, 0, 0.32, 0.48, 0, 0.05, 0.08, 0, 0.04, 0.06, 0.5], [1.99, 0.24, 0.38, 0, 0.23, 0.35, 0, 0.03, 0.04, 0, 0.02, 0.03, 0.6]] as const)
    .map(([y, a, b, o, fa, fb, fo, da, db, d, ta, tb, c]) => ({ y, x: (F ? fa : a) + da * fat - ta * thin, z: (F ? fb : b) + db * fat - tb * thin, o: (F ? fo : o) + d * fat, c: c + (0.55 - c) * fat * 0.8 }))
  const front = (y: number) => { const i = Math.max(0, R.findIndex(r => r.y >= y) - 1), A = R[i], B = R[i + 1], t = (y - A.y) / (B.y - A.y); return A.x + A.o + (B.x + B.o - A.x - A.o) * t }
  const up = (rings: P3[][]) => { const g = loft(rings); g.rotateZ(Math.PI / 2); return soft(g) }
  empty(p.trunk)
  add(p.trunk, up(R.map(r => oct(r.y, r.x, r.z, -r.o, 0, r.c))), M.shirt)
  const n = 0.19 - 0.02 * F + 0.05 * fat - 0.02 * thin, k = n / 0.2, sh = R[5], top = R[6]
  add(p.trunk, up([oct(1.8, n, n, 0, 0, 0.5), oct(2.5, n * 0.95, n * 0.95, -0.05, 0, 0.5)]), M.skin)
  // ปกพับแนบคอ: แต่ละข้างเริ่มชิดกันใต้คอ ปลายแหลมลงบนอก แล้วอ้อมบ่าไปบรรจบด้านหลัง
  const wz = top.z / 0.4, wx = top.x / 0.26
  for (const z of [1, -1]) {
    const v = (a: P3[]) => a.map(q => new THREE.Vector3(q[0], q[1], q[2] * z))
    const { cloth, edge } = leaf(
      v([[0.25 * k, 2.03, 0.025], [0.225 * k, 2.08, 0.13 * k], [0.12 * k, 2.15, 0.225 * k], [-0.03, 2.2, 0.25 * k], [-0.18 * k, 2.24, 0.18 * k], [-0.25 * k, 2.255, 0]]),
      v([[front(1.8) + 0.055, 1.8, 0.17 * wz], [front(1.88) + 0.045, 1.88, 0.3 * wz], [0.2 * wx, 1.985, 0.4 * wz], [-0.02, 2.045, 0.41 * wz], [-0.22 * wx, 2.06, 0.28 * wz], [-0.31 * wx, 2.075, 0]]), 0.035)
    add(p.trunk, soft(cloth), M.shirt); add(p.trunk, edge, M.piping)
  }
  add(p.trunk, up([1.28, 1.42, 1.6, 1.84].map(y => oct(y, 0.035, 0.1, -front(y) - 0.005, 0, 0.2))), M.shirt)
  for (const y of [1.7, 1.5]) { const b = add(p.trunk, new THREE.CylinderGeometry(0.042, 0.042, 0.03, 14), M.piping, front(y) + 0.045, y, 0); b.rotation.z = Math.PI / 2 }

  // แขนเป็นแท่งมนผอม แขนเสื้อกว้างกว่านิดเดียว คาดเส้นขาวกับแดง
  const a = 1 - 0.08 * F + 0.3 * fat - 0.12 * thin
  for (const { upper, fore, shoulder, side } of p.arms) {
    empty(upper); empty(fore); shoulder.set(0, 1.7, side * (sh.z - 0.03))
    const o = (x: number, r: number) => oct(x, r * a, r * a, 0, 0, 0.6)
    add(upper, loft([o(-0.06, 0.2), o(0.2, 0.215), o(0.58, 0.225)]), M.shirt)
    for (const [x, m] of [[0.36, M.piping], [0.46, M.red]] as const) add(upper, loft([o(x, 0.232), o(x + 0.055, 0.233)], 0), m)
    add(upper, loft([o(0.45, 0.145), o(ARM, 0.14)], 1), M.limb); add(fore, loft([o(0, 0.14), o(FORE, 0.125)], 1), M.limb)
  }
  empty(p.legs)
  const t = 1 - 0.07 * F + 0.24 * fat - 0.15 * thin
  for (const [z, dx] of [[0.2, 0], [-0.42, 0.42]] as const) {
    add(p.legs, loft([oct(-1.5, 0.22 * t, 0.27 * t, -0.62, z), oct(-0.1 + dx, 0.2 * t, 0.25 * t, -0.64, z + 0.28)]), M.pants)
    const shin = loft([oct(0, 0.27 * t, 0.27 * t), oct(1.2, 0.23 * t, 0.23 * t, 0.06), oct(2.6, 0.2, 0.2, 0.2)]); shin.rotateZ(-Math.PI / 2)
    add(p.legs, shin, M.pants, -0.05 + dx, -0.46, z + 0.28)
    box(p.legs, M.piping, -0.12 + dx, 0.6 + dx, -3.2, -2.9, z + 0.04, z + 0.52, 0.08) // รองเท้า
  }
}

/** หัว ผม แว่น หนวดเครา ใช้ทั้งกับตัวจริงและรูปตัวอย่างในหน้าปรับแต่ง */
export function dressHead(kit: Kit, head: THREE.Group, look: Look) {
  const { M, add, box, group } = kit; empty(head)
  const F = look.sex === 'f' ? 1 : 0, fat = Math.max(0, look.body), thin = Math.max(0, -look.body), hair = look.hair[look.sex], beard = look.beard[look.sex]
  const jaw = 0.43 - 0.02 * F - 0.03 * thin, front = 0.5 + 0.02 * fat
  /** ก้อนหน้าแบนมุมมน */
  const P = (m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, top: number, low = top) => add(head, plate(x0, x1, y0, y1, z0, z1, top, low), m)
  /** แผ่นแบนบนใบหน้า หันไปทาง +X */
  const decal = (p: THREE.Object3D, m: THREE.Material, s: THREE.Shape | [number, number], x = 0, y = 0, z = 0) => add(p, (Array.isArray(s) ? new THREE.CircleGeometry(1, 40).scale(s[0], s[1], 1) : new THREE.ShapeGeometry(s, 12)).rotateY(Math.PI / 2), m, x, y, z)
  /** เส้นหนาเท่ากันทั้งเส้น ปลายมน จุดบอกเป็น [z, y] */
  const stroke = (p: THREE.Object3D, m: THREE.Material, r: number, pts: [number, number][], x = 0, y = 0, z = 0) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(0, b, a))), g = group(p, x, y, z); add(g, new THREE.TubeGeometry(c, 24, r, 8), m)
    for (const q of [c.getPoint(0), c.getPoint(1)]) add(g, new THREE.SphereGeometry(r, 10, 8), m, q.x, q.y, q.z); return g
  }
  head.scale.setScalar(F ? 1.24 : 1.3)
  P(M.skin, -0.38, front, 0, 1.0, -jaw, jaw, 0.3, 0.24)
  if (fat > 0.08) P(M.skin, -0.3, front, -0.08 * fat, 0.42, -jaw - 0.12 * fat, jaw + 0.12 * fat, 0.2, 0.2) // แก้มกับคาง

  const fit = dressHair(kit, head, hair)
  if (fit.ear) for (const s of [1, -1]) add(head, new THREE.SphereGeometry(0.155, 24, 16), M.skin, -0.02, 0.42, s * (jaw + 0.09))
  // ผมชี้: กระจุกเดียวแตกออกจากกลางหัว แท่งปลายมนยาวไม่เท่ากัน โผล่ตอนเริ่มยุ่ง
  const tufts = !fit.top ? [] : ([[0.1, 0.06, 0.24], [0.16, 0.62, 0.17], [0.05, -0.5, 0.2], [-0.24, -0.95, 0.13]] as const)
    .map(([z, tilt, len]) => { const base = group(head, -0.02, fit.top - 0.08, z), g = group(base); base.rotation.x = tilt; box(g, M.hair, -0.06, 0.06, -0.06, 0.08 + len, -0.055, 0.055, 0.054); g.visible = false; return g })

  // ใบหน้าเป็นแผ่นแบนซ้อนกัน: ตาขาววงรีสองวงชิดกัน ตาดำแท่งมนมีรอยบากบนซ้าย จมูกหยดน้ำทับตรงกลาง ปากเส้นเดียวเบี้ยวข้าง
  const EY = 0.51, RY = 0.2, RZ = 0.178, N = 24
  const eyes = [1, -1].map(s => {
    const g = group(head, front + 0.012, EY, s * 0.168), open = group(g); decal(open, M.eye, [RZ, RY])
    const pupil = group(open, 0.006); decal(pupil, M.ink, round(0.13, 0.226, 0.065)); decal(pupil, M.eye, [0.046, 0.046], 0.004, 0.064, 0.048)
    // เปลือกตา: ส่วนบนของวงรีเหนือเส้นตัด เลื่อนเส้นลงมาคือหลับตา
    const lg = new THREE.PlaneGeometry(1, 1, N, 1).rotateY(Math.PI / 2), lp = lg.attributes.position as THREE.BufferAttribute; add(open, lg, M.lid, 0.014).frustumCulled = false
    const shut = (v: number) => { const cut = RY * (1 - 2 * v); for (let i = 0; i <= N; i++) { const z = (i / N * 2 - 1) * RZ * 1.03, top = RY * 1.03 * Math.sqrt(Math.max(0, 1 - (i / N * 2 - 1) ** 2)), low = Math.max(-top, Math.min(top, cut)); lp.setXYZ(i, 0, top, -z); lp.setXYZ(i + N + 1, 0, low, -z) } lp.needsUpdate = true }
    shut(0); g.visible = look.glasses !== 'sun' // แว่นกันแดดบังตามิด
    const line = stroke(g, M.ink, 0.017, [[-0.115, 0.01], [-0.06, -0.035], [0, -0.05], [0.06, -0.035], [0.115, 0.01]], 0.01); line.visible = false
    const b = group(head, front + 0.02, 0.79, s * 0.18); box(b, M.hair, -0.02, 0.02, -0.024, 0.024, -0.1, 0.1, 0.02); b.visible = false // คิ้วโผล่เฉพาะตอนกังวล
    return { s, open, line, pupil, shut, brow: b, y: b.position.y }
  })
  add(head, new THREE.LatheGeometry(new THREE.SplineCurve([[0, -0.105], [0.043, -0.088], [0.057, -0.045], [0.043, 0.005], [0.02, 0.07], [0, 0.115]].map(p => new THREE.Vector2(p[0], p[1]))).getPoints(24), 24).scale(0.8, 1, 1), M.nose, front + 0.035, 0.37, 0)
  const mx = front + (beard === 'full' ? 0.085 : 0.012), lips = group(head, mx, beard === 'stache' ? 0.13 : 0.16, -0.03), smile = stroke(lips, M.mouth, 0.0155, [[0.085, -0.005], [0.03, -0.022], [-0.04, -0.008], [-0.095, 0.04]])
  const gape = group(lips, 0.004, -0.01, 0.03); decal(gape, M.gape, [0.1, 0.1]); decal(gape, M.tongue, [0.062, 0.04], 0.004, -0.05); gape.visible = false

  if (look.glasses !== 'none') {
    // กรอบเส้นบางวงใหญ่กว่าตา ขาแว่นไปหาหู
    const fx = front + 0.045, sun = look.glasses === 'sun', w = sun ? 0.39 : 0.39, h = sun ? 0.31 : 0.37
    for (const s of [1, -1]) {
      const z = s * 0.205
      if (look.glasses === 'round') add(head, new THREE.TorusGeometry(0.2, 0.0135, 8, 48).rotateY(Math.PI / 2), M.frame, fx, EY, z)
      else if (sun) add(head, plate(-0.02, 0.02, -h / 2, h / 2, -w / 2, w / 2, 0.06, 0.13, 0.01), M.frame, fx, EY + 0.01, z)
      else { const r = round(w, h, 0.07), hole = round(w - 0.05, h - 0.05, 0.048); r.holes.push(hole); add(head, new THREE.ExtrudeGeometry(r, { depth: 0.02, bevelEnabled: false, curveSegments: 10 }).rotateY(Math.PI / 2), M.frame, fx - 0.01, EY, z) }
      const z0 = 0.4, z1 = jaw + fit.side + 0.02, x1 = -0.06, len = Math.hypot(fx - x1, z1 - z0), leg = box(head, M.frame, -len / 2, len / 2, -0.014, 0.014, -0.012, 0.012)
      leg.position.set((fx + x1) / 2, 0.55, s * (z0 + z1) / 2); leg.rotation.y = s * Math.atan2(z1 - z0, fx - x1)
    }
    if (sun) box(head, M.frame, fx - 0.012, fx + 0.012, 0.59, 0.625, -0.1, 0.1, 0.012)
  }
  if (beard !== 'none') {
    const z = jaw + 0.035 + 0.12 * fat, y = -0.08 * fat
    if (beard !== 'full') for (const s of [1, -1]) { const b = add(head, plate(-0.03, 0.03, -0.042, 0.042, -0.095, 0.095, 0.04, 0.04, 0.012), M.hair, front + 0.02, 0.232, s * 0.075); b.rotation.x = s * 0.3 }
    if (beard === 'goatee') P(M.hair, 0.3, front + 0.05, y - 0.07, 0.085, -0.15, 0.15, 0.06, 0.1)
    if (beard === 'full') { // ก้อนเดียวคลุมครึ่งล่างของหน้า ขอบบนตรงใต้ตา ต่อจอนขึ้นไปหาผม
      P(M.hair, -0.2, front + 0.06, y - 0.12, 0.33, -z, z, 0.05, 0.2)
      if (fit.burn) for (const s of [1, -1]) P(M.hair, -0.2, 0.26, 0.2, 0.9, Math.min(s * 0.3, s * z), Math.max(s * 0.3, s * z), 0.05)
    }
  }
  return { tufts, tails: fit.tails, face: { eyes, smile, gape } }
}
