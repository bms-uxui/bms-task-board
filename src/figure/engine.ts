import * as THREE from 'three'
import { LOOK, type Look } from './look'
import { BODY_Y, CUP, LEAN, build } from './model'
import { ARM, FORE, dressHead } from './person'
import { chunk, damp, rng, sstep } from './shapes'

/** จำนวนโปรเจกต์ → ระดับความยุ่ง: 0 ว่าง, 1 สบาย, 2 เริ่มเร่ง, 3 ขึ้นไปคือยุ่งสุด */
export const levelOf = (count: number) => Math.min(3, Math.max(0, Math.floor(count)))
export type Frame = { size: number; left: number; top: number }
/** รูปตัวอย่าง: key ใช้อ้างกลับ face = ซูมใบหน้า */
export type Shot = { key: string; look: Look; face: boolean }
export type Figure = { setCount: (n: number) => void; setLook: (l: Look) => void; setEdit: (on: boolean) => void; shots: (list: Shot[]) => Record<string, string>; portraits: (list: { key: string; look: Look }[]) => Record<string, string>; /** เดินภาพทีละช่วงเวลาแล้วคืนผืนภาพ ใช้ตอนทำ GIF */ tick: (sec: number) => HTMLCanvasElement; dispose: () => void; debug: (level: number, act: string, seconds: number) => void }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0)
const X = V(), Y = V(), Z = V(), V1 = V(), BAS = new THREE.Matrix4(), OBJ = new THREE.Object3D(), COL = new THREE.Color()
/** หันแกน +X ของวัตถุไปทาง dir โดยให้แกน +Y ใกล้ up ที่สุด */
function aim(o: THREE.Object3D, dir: THREE.Vector3, up: THREE.Vector3) {
  X.copy(dir).normalize(); Z.crossVectors(X, up); if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); Z.normalize(); Y.crossVectors(Z, X)
  o.quaternion.setFromRotationMatrix(BAS.makeBasis(X, Y, Z))
}

function paper() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 168
  const g = c.getContext('2d')!, bar = (color: string, x: number, y: number, w: number, h: number, r: number) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill() }
  bar('#fff', 0, 0, 128, 168, 16); bar('#3467d5', 20, 22, 50, 16, 8); [88, 72, 88, 48].forEach((w, i) => bar('#cfd8ea', 20, 56 + i * 24, w, 12, 6))
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

/** กระดาษขยำ: ก้อนกลมบุบ ๆ */
function crumple() { const g = new THREE.IcosahedronGeometry(0.17, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { V1.fromBufferAttribute(p, i); const n = V1.clone().multiplyScalar(26); V1.multiplyScalar(1 + 0.09 * Math.sin(n.x + 1) * Math.sin(n.y * 1.2) + 0.07 * Math.sin(n.z * 1.1 + 2)); p.setXYZ(i, V1.x, V1.y, V1.z) } g.computeVertexNormals(); return g }

//            x     z     จำนวนแผ่นที่ระดับ 0..3   ความโยก
const STACKS = [[-3.3, 1.2, [0, 2, 7, 15], 1], [-4.2, 1.15, [0, 0, 4, 11], -1], [1.75, -1.25, [0, 0, 10, 23], 1], [2.95, 0.3, [1, 2, 6, 14], -1], [0.75, -1.3, [0, 0, 0, 17], -1]] as const
// มือขวากำเมาส์ตลอด: ข้อมืออยู่หลังเมาส์ REACH สูง HOLD หันตาม GRIP
const REACH = 0.76, HOLD = 0.36, GRIP = [1, 0.12, 0.16] as [number, number, number], GRIP_UP = [0, 1, 0.1] as [number, number, number], MOUSE_AT = [-0.42, 1.2] as const
// ก้นแก้วเทียบกับข้อมือซ้ายตอนกำหู: ไปทางปลายนิ้ว ออกทางฝ่ามือ และต่ำลง
const TYPE = [0.02, 0.5, -0.1] as const, EAR = [0.52, -0.74, -0.375] as const, EAR_YAW = 1.25
// เลนส์แคบจากไกล = เส้นขนานเกือบไม่ลู่ ฉากอ่านเป็นภาพแบน ขนาดบนจอเท่าเลนส์ 35 องศาเดิม
const LENS = 9, AWAY = Math.tan(17.5 * Math.PI / 180) / Math.tan(LENS / 2 * Math.PI / 180)
/** หัวหันออกมาหาคนดู เกือบตรง แบบภาพคนในสไตล์แบน */
const TURN = 0.94
const SHEET = 0.104, FLY = 26, DROPS = 12, PUFFS = 12, BUBBLES = 7, BALLS = 9

export function createFigure(host: HTMLElement, opts: { count: number; look?: Look; frame: (w: number, h: number) => Frame; still?: boolean }): Figure {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.appendChild(renderer.domElement)
  let worn = opts.look ?? LOOK
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(LENS, 1, 12, 60)
  const f = build(opts.look ?? LOOK), R = rng(3); scene.add(f.root)

  // ของที่มีหลายชิ้นใช้ InstancedMesh ชุดเดียวต่อชนิด
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; f.root.add(o); return o }
  const tint = ['#ffffff', '#eef3fb', '#ffffff', '#3467d5', '#ffffff', '#eef3fb', '#ffc457', '#ffffff', '#ff7a7a', '#eef3fb', '#ffffff', '#56bb89']
  const total = STACKS.reduce((a, s) => a + s[2][3], 0), stack = inst(chunk(0.62, SHEET * 0.92, 0.84), f.mat('#ffffff'), total)
  const jit = Array.from({ length: total }, (_, i) => { stack.setColorAt(i, COL.set(tint[Math.floor(R() * tint.length)])); return [R() - 0.5, R() - 0.5, R() - 0.5, 0.86 + R() * 0.26] })
  const pg = new THREE.PlaneGeometry(0.56, 0.74, 1, 6), pp = pg.attributes.position
  for (let i = 0; i < pp.count; i++) pp.setZ(i, Math.pow(pp.getY(i) / 0.37, 2) * 0.09)
  pg.computeVertexNormals()
  const tex = paper(), fly = inst(pg, f.mat('#ffffff', { map: tex, side: THREE.DoubleSide, alphaTest: 0.5 }, false), FLY)
  const fl = Array.from({ length: FLY }, (_, i) => ({ a: R() * 6.283, r: 1.5 + R() * 1.5, y: 0.5 + R() * 3.2, w: (0.7 + R() * 0.6) * (i % 5 ? 1 : -1), p: R() * 6.283, s: 1 + R() * 0.45, k: 0 }))
  const drop = inst(new THREE.LatheGeometry(new THREE.SplineCurve([[0, -0.085], [0.06, -0.06], [0.08, 0], [0.05, 0.075], [0.018, 0.135], [0, 0.16]].map(p => new THREE.Vector2(p[0], p[1]))).getPoints(18), 18).rotateZ(-Math.PI / 2), f.mat('#3467d5', {}, false), DROPS)
  const bead = inst(new THREE.SphereGeometry(0.05, 10, 8), f.mat('#3467d5', {}, false), 4)
  const dr = Array.from({ length: DROPS }, () => ({ t: 9, p: V(), v: V() }))
  const puff = inst(new THREE.SphereGeometry(0.19, 18, 14), f.mat('#ffc2bf', {}, false), PUFFS)
  const steam = inst(new THREE.SphereGeometry(0.075, 16, 12), f.mat('#ffffff', {}, false), 4)
  const drip = inst(new THREE.SphereGeometry(0.055, 14, 10), f.mat('#6b4430', {}, false), 5), ball = inst(crumple(), f.mat('#ffffff'), BALLS)
  const bl = Array.from({ length: BALLS }, (_, i) => [[-2.95, 1.6], [2.3, 1.45], [-1.9, 1.6], [2.9, 1.6], [0.6, 1.6], [-3.75, 1.65], [1.6, 1.55], [-4.45, 1.65], [3.65, 0.6]][i])
  const bub = inst(chunk(0.46, 0.46, 0.2, 0.099), f.mat('#ffffff', {}, false), BUBBLES), bar = inst(chunk(0.085, 0.19, 0.06), f.mat('#ff4b4b', {}, false), BUBBLES), dot = inst(chunk(0.085, 0.085, 0.06), f.mat('#ff4b4b', {}, false), BUBBLES)
  const put = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, s: number, rx = 0, ry = 0, rz = 0, sy = s) => { OBJ.position.set(x, y, z); OBJ.rotation.set(rx, ry, rz); OBJ.scale.set(s, sy, s); OBJ.updateMatrix(); m.setMatrixAt(i, OBJ.matrix) }

  // สถานะ
  let L = levelOf(opts.count), target = L, t = 0, act = 'work', actT = 0, startle = 9, jolt = 0, burst = 0, px = 0, py = 0, tx = 0, ty = 0, count = opts.count, edit = false, face = 0, pop = 0, turnNo = 0, flung = false, wet = 0
  const ph = { type: 0, nod: 0, wob: 0, fly: 0, mouse: 0, prev: 0 }, m = (a: readonly number[]) => { const i = Math.min(2, Math.floor(L)); return a[i] + (a[i + 1] - a[i]) * (L - i) }
  const hands = ([[f.right, 1], [f.left, -1]] as const).map(([arm, side]) => ({ arm, side, pos: V(0, 0.4, side * 0.4), dir: V(1, 0, 0), up: V(0, 1, 0), pole: V(0, -1, 0), tp: V(), td: V(), tu: V(), tpole: V() }))
  const S = V(), D = V(), E = V(), W = V(), Hd = V(), mugAt = V(), mugHome = f.mug.position.clone(), REL = new THREE.Matrix4(), HM = new THREE.Matrix4(), ONE = V(1, 1, 1)
  { const yaw = Math.atan2(GRIP[2], GRIP[0]); aim(OBJ, V(...GRIP), V(...GRIP_UP)); HM.compose(V(-Math.cos(yaw) * REACH, HOLD, -Math.sin(yaw) * REACH), OBJ.quaternion, ONE); REL.copy(HM).invert().multiply(BAS.makeRotationY(-yaw)) }
  const CUPREL = new THREE.Matrix4().makeBasis(V(0, -1, 0), V(0, 0, 1), V(-1, 0, 0)).setPosition(...EAR), cupQ = new THREE.Quaternion(), cupP = V(), homeQ = new THREE.Quaternion().setFromAxisAngle(UP, EAR_YAW - Math.PI / 2)
  const wristAt = [MOUSE_AT[0] - REACH, MOUSE_AT[1] - REACH * GRIP[2]] as const
  const want = (h: (typeof hands)[number], p: [number, number, number], d: [number, number, number], u: [number, number, number], pole: [number, number, number]) => { h.tp.set(...p); h.td.set(...d); h.tu.set(...u); h.tpole.set(...pole) }

  function step(dt: number) {
    t += dt; L = damp(L, target, 2.4, dt); if (Math.abs(L - target) < 0.004) L = target
    const k = Math.round(L), hot = Math.max(0, L - 2), mid = Math.max(0, Math.min(1, L - 1)), rest = Math.max(0, 1 - L), sin = Math.sin
    ph.type += dt * m([0, 2.1, 5.2, 5.4]) * 6.283; ph.nod += dt * m([0.18, 0.62, 1.5, 3.1]) * 6.283; ph.wob += dt * m([0.12, 0.2, 0.9, 2.6]) * 6.283; ph.fly += dt * m([0.1, 0.2, 0.55, 1.75]); ph.mouse += dt * m([0, 0.32, 1.1, 2]) * 6.283
    actT += dt; startle += dt; burst = damp(burst, 0, 1.6, dt); jolt = damp(jolt, 0, 9, dt); px = damp(px, tx, 5, dt); py = damp(py, ty, 5, dt)
    face = damp(face, edit ? 1 : 0, 5, dt); pop = damp(pop, 0, 7, dt); if (edit) { act = 'work'; actT = 0 }
    const span: Record<string, number> = { work: [5, 6.5, 4, 3.8][k], sip: 5, wipe: k === 3 ? 1.9 : 2.8, grab: 2 }
    if (actT > span[act]) { act = act === 'work' && k > 0 ? ['', 'sip', 'wipe', turnNo++ % 2 ? 'grab' : 'wipe'][k] : 'work'; actT = 0; flung = false }
    if ((act === 'sip' && k !== 1) || (act === 'wipe' && k < 2) || (act === 'grab' && k !== 3)) { act = 'work'; actT = 0 }
    const u = actT / span[act],
      // ปาดเหงื่อ: ยกแขน แตะหน้าผาก ปาดจากขวาไปซ้าย สะบัดทิ้ง แล้ววางมือ
      isWipe = act === 'wipe', wUp = isWipe ? sstep(0, 0.24, u) : 0, wGo = isWipe ? sstep(0.27, 0.57, u) : 0, wOff = isWipe ? sstep(0.57, 0.7, u) : 0, wEnd = isWipe ? sstep(0.8, 1, u) : 0, touch = wUp * (1 - wOff),
      hop = startle < 0.75 ? sin(startle / 0.75 * Math.PI) : 0, grab = act === 'grab' ? sstep(0, 0.12, u) - sstep(0.88, 1, u) : 0

    // ตัวและหัว
    const isSip = act === 'sip', sip = isSip ? sstep(0.19, 0.42, u) - sstep(0.68, 0.88, u) : 0, drink = isSip ? sstep(0.36, 0.47, u) - sstep(0.62, 0.73, u) : 0, gripped = isSip ? sstep(0.14, 0.185, u) - sstep(0.885, 0.92, u) : 0, breathe = sin(t * 1.6) * 0.012
    f.body.rotation.z = m([0.3, 0.07, -0.05, -0.12]) + breathe + sin(ph.wob) * m([0.015, 0.012, 0.02, 0.05]) + sip * 0.05 + touch * 0.05 + wOff * (1 - wEnd) * 0.08 + grab * -0.1 + hop * 0.12
    f.body.rotation.x = sin(ph.wob * 0.7 + 1) * m([0, 0.012, 0.03, 0.09]); f.body.rotation.y = sin(ph.wob * 0.53) * m([0, 0.01, 0.05, 0.13])
    f.body.position.y = BODY_Y + hop * 0.34 + jolt * 0.05 + sin(pop * Math.PI) * 0.07
    const glance = act === 'work' ? Math.pow(Math.max(0, sin(t * 1.7)), 6) * mid * (1 - hot * 0.4) : 0
    f.head.rotation.z = m([0.1, -0.05, -0.1, -0.12]) + sin(ph.nod) * m([0.015, 0.045, 0.05, 0.1]) + sip * 0.06 + drink * 0.2 + touch * 0.03 + wOff * (1 - wEnd) * 0.16 - grab * 0.24 + py * 0.16 - f.body.rotation.z * 0.6 + hop * 0.15
    f.head.rotation.y = sin(ph.nod * 0.5) * m([0.03, 0.035, 0.07, 0.16]) - glance * 0.75 - px * 0.34 + grab * sin(t * 26) * 0.26 - face * 0.2 - TURN * (1 - touch * 0.5 - sip * 0.4) - touch * (0.2 + wGo * 0.3)
    f.head.rotation.x = sin(ph.nod * 0.37 + 2) * m([0.02, 0.05, 0.05, 0.13]) + sin(t * 31) * 0.02 * hot - touch * 0.14
    f.live.tails.forEach((g, i) => { g.rotation.z = -f.head.rotation.z * 0.6 + sin(ph.nod - 0.9 - i * 0.4) * m([0.04, 0.07, 0.14, 0.4]); g.rotation.x = sin(ph.nod * 0.5 - 0.8) * m([0.03, 0.05, 0.12, 0.35]) })
    f.live.tufts.forEach((g, i) => { const s = sstep(1.2 + i * 0.3, 1.8 + i * 0.35, L); g.visible = s > 0.01; g.scale.setScalar(Math.max(s, 0.001)); g.rotation.x = sin(ph.nod * 1.3 + i * 2) * 0.3 * m([0, 0, 0.4, 1.2]) })
    f.chair.rotation.z = m([0.1, 0.02, 0, 0]) + sin(ph.wob * 1.1) * 0.035 * hot; f.back.rotation.z = m([0.14, 0.03, 0, 0])
    f.root.updateMatrixWorld(true); f.head.getWorldPosition(Hd)

    // สีหน้า: ว่างตาปรือยิ้ม สบายยิ้ม เริ่มเร่งคิ้วตก ยุ่งสุดตาเบิกปากค้าง กะพริบตาเป็นช่วง มองจอ หรือมองตามเมาส์ของผู้ใช้
    const { eyes, smile, gape } = f.live.face, bt = t % m([4.2, 3.4, 2.4, 1.7]), blink = bt < 0.17 ? sin(bt / 0.17 * Math.PI) : 0, shut = Math.max(blink, drink, touch), see = Math.min(1, (Math.abs(px) + Math.abs(py)) * 1.6), dart = hot * sin(t * 7) * Math.sin(t * 2.3)
    for (const e of eyes) {
      e.line.visible = shut > 0.85; e.open.visible = !e.line.visible; e.shut(Math.max(m([0.46, 0, 0, 0]) * (1 - hop), shut)); e.open.scale.setScalar(m([1, 1, 1, 1.12]))
      // ตาดำค้างไปทางจอ ในวงตาขาวเสมอ
      e.pupil.position.set(0.006, THREE.MathUtils.lerp(m([-0.03, -0.012, -0.02, 0]), py * 0.05, see), THREE.MathUtils.lerp(-0.034 + glance * 0.05, -px * 0.05, see) + dart * 0.03); e.pupil.scale.set(1, m([1, 1, 0.92, 0.62]), m([1, 1, 0.92, 0.72]))
      const worry = sstep(1.2, 1.9, L); e.brow.visible = worry > 0.01; e.brow.scale.set(1, worry, worry); e.brow.position.y = e.y + m([0, 0, 0, 0.03]) + hop * 0.05; e.brow.rotation.x = e.s * m([0, 0, 0.24, 0.4])
    }
    const gasp = Math.max(sstep(0.35, 0.8, hot) * (0.75 + 0.25 * Math.abs(sin(t * 7))), hop) * (1 - sip); gape.visible = gasp > 0.08; gape.scale.set(1, Math.max(0.01, gasp), 0.75 + 0.25 * gasp); smile.visible = !gape.visible && drink < 0.3; smile.scale.y = m([1.1, 1, -0.5, -0.5])

    // เป้าหมายของมือ
    const amp = m([0, 0.05, 0.15, 0.72]), hit = (o: number) => Math.pow(Math.abs(sin(ph.type * 0.5 + o)), hot > 0.4 ? 1.4 : 1)
    const pause = k === 1 ? sstep(-0.5, 0.1, sin(t * 0.9)) : 1, ll = hit(Math.PI / 2)
    for (const h of hands) {
      const s = h.side
      if (startle < 0.75 && s < 0) want(h, [Hd.x + 0.75, Hd.y + 0.55, Hd.z - 0.95], [0.25, 1, -0.15], [-1, 0.2, 0], [0.1, -0.6, -1])
      else if (s > 0) { // ขวา: ลากเมาส์ ยิ่งยุ่งยิ่งลากแรง ยุ่งสุดมีเคาะเมาส์กับโต๊ะเป็นช่วง ๆ
        const bang = hot * sstep(0.45, 0.6, sin(t * 0.95 + 1)), drag = 1 - bang
        want(h, [wristAt[0] + sin(ph.mouse) * m([0, 0.12, 0.17, 0.23]) * drag, HOLD + bang * Math.abs(sin(t * 12)) * 0.3 + hop * 0.22, wristAt[1] + sin(ph.mouse * 2 + 0.6) * m([0, 0.06, 0.1, 0.15]) * drag], GRIP, GRIP_UP, [-1, -0.5, 0.25])
      }
      else if (act === 'grab') want(h, [Hd.x + 0.86, Hd.y + 0.02, Hd.z - 0.3], [-0.14, 1, 0.22], [1, 0.1, -0.15], [0.5, -0.5, -1])
      else if (isSip) { // แก้วเป็นตัวนำทาง: หาตำแหน่งแก้วก่อน แล้วย้อนหาข้อมือที่กำหูอยู่พอดี
        const g = sstep(0, 0.15, u) - sstep(0.91, 1, u), a = THREE.MathUtils.lerp(EAR_YAW, -0.15, sip), th = drink * 0.55 + sip * 0.08, ca = Math.cos(a), sa = sin(a), ct = Math.cos(th), st = sin(th)
        X.set(ca * ct, st, -sa * ct); Y.set(-sa, 0, -ca); Z.crossVectors(X, Y); const dir: [number, number, number] = [X.x, X.y, X.z], ear: [number, number, number] = [Y.x, Y.y, Y.z]
        f.head.localToWorld(W.set(0.52, 0.2, 0.02)).addScaledVector(Z, -0.5 * CUP).addScaledVector(X, 0.2 * CUP + (1 - drink) * 0.22) // ก้นแก้วตอนขอบแตะปาก
        mugAt.copy(mugHome).lerp(W, sip); mugAt.y += sin(sip * Math.PI) * 0.12; mugAt.x += sin(sip * Math.PI) * 0.18
        W.copy(mugAt).addScaledVector(X, -EAR[0]).addScaledVector(Y, -EAR[1]).addScaledVector(Z, -EAR[2])
        const mix = THREE.MathUtils.lerp, away = sin(g * Math.PI)
        want(h, [mix(TYPE[0], W.x, g) - away * 0.34, mix(TYPE[1], W.y, g) + away * 0.2, mix(TYPE[2], W.z, g)], [mix(1, dir[0], g), dir[1] * g, mix(0.08, dir[2], g)], [ear[0] * g, 1 - g, ear[2] * g], [0.3, -0.9, -0.5])
      }
      else if (isWipe) { // หลังมือแนบหน้าผากตามการเอียงของหัว ฝ่ามือหันออก นิ้วชี้ไปทางขวา
        const mix = THREE.MathUtils.lerp, on = wUp * (1 - wOff), back = wUp * (1 - wEnd)
        f.head.localToWorld(W.set(0.77, 0.93 - wGo * 0.02, -0.02 - wGo * 0.6)); X.set(-0.1, 0.02 + wGo * 0.12, 1).transformDirection(f.head.matrixWorld); Y.set(-1, 0.1, 0).transformDirection(f.head.matrixWorld)
        // จุดสะบัด: ข้างลำตัวด้านซ้าย ต่ำกว่าคาง ปลายนิ้วเหวี่ยงลง
        const snap = sin(sstep(0.6, 0.76, u) * Math.PI), fx = Hd.x + 1.0, fy = Hd.y - 0.35 - snap * 0.15, fz = Hd.z - 1.0
        const q = [mix(TYPE[0], mix(fx, W.x, on / Math.max(back, 0.001)), back), mix(TYPE[1], mix(fy, W.y, on / Math.max(back, 0.001)), back), mix(TYPE[2], mix(fz, W.z, on / Math.max(back, 0.001)), back)] as [number, number, number], w = Math.min(1, on / Math.max(back, 0.001))
        const dir = [mix(1, mix(0.75, X.x, w), back), mix(-0.04, mix(0.35 - snap * 1.1, X.y, w), back), mix(0.08, mix(-0.55, X.z, w), back)] as [number, number, number], up = [mix(0, mix(0.1, Y.x, w), back), mix(1, mix(1, Y.y, w), back), mix(0, mix(0.1, Y.z, w), back)] as [number, number, number]
        want(h, q, dir, up, [0.6, -0.25 + touch * 0.5, -1])
        if (!flung && u > 0.66) { flung = true; for (let i = 0; i < 6; i++) { const d = dr[i]; d.t = 0; d.p.copy(h.pos).addScaledVector(h.dir, 0.9); d.v.set(1.2 + R() * 1.6, 0.6 + R() * 1.6, -0.6 - R() * 1.4) } }
      }
      else if (rest > 0.5) want(h, [-0.05, 0.44, -0.12], [1, 0, 0.12], [0, 1, 0], [-1, -0.6, -0.8])
      else { const up = ll * amp * pause; want(h, [TYPE[0] + sin(ph.type * 0.21) * m([0, 0.06, 0.08, 0.12]), TYPE[1] + up, TYPE[2] + sin(ph.type * 0.13) * m([0, 0.1, 0.14, 0.3])], [1, -0.04 + up * 0.8, 0.08], [0, 1, 0], [-0.4, -0.5, -0.9]) }
    }
    const low = ll; if (hot > 0.4 && act === 'work' && low < 0.12 && ph.prev >= 0.12) jolt = 1; ph.prev = low
    const jy = Math.max(0, jolt) * 0.09 * hot + burst * 0.05

    // แก้ว: สบายมีไอ ยุ่งสุดล้มและหก
    const tip = sstep(2.35, 2.8, L), shake = mid * (1 - tip)
    f.mug2.position.y = jy * (1 - tip) + tip * 0.27 + Math.abs(sin(t * 22 + 1)) * 0.018 * shake; f.mug2.rotation.z = sin(t * 24 + 1) * 0.05 * shake + tip * 1.5; f.mug2.scale.setScalar(Math.max(0.001, CUP * sstep(1.3, 1.7, L)))

    const follow = (h: (typeof hands)[number], sp: number) => {
      h.pos.lerp(h.tp, 1 - Math.exp(-sp * dt)); h.dir.lerp(h.td, 1 - Math.exp(-sp * dt)); h.up.lerp(h.tu, 1 - Math.exp(-sp * dt)); h.pole.lerp(h.tpole, 1 - Math.exp(-sp * 0.7 * dt))
      f.trunk.localToWorld(S.copy(h.arm.shoulder)); if (h.side < 0) S.y += touch * 0.2; D.subVectors(h.pos, S)
      // เอื้อมเกินแขน: ยืดได้นิดเดียวเฉพาะตอนปาด ไม่งั้นมือตกมาบังตา
      const st = h.side < 0 ? 1 + touch * Math.min(0.16, Math.max(0, D.length() / (ARM + FORE - 0.05) - 1)) : 1, A = ARM * st, B = FORE * st, len = Math.min(D.length(), A + B - 0.02); D.normalize(); h.arm.upper.scale.x = h.arm.fore.scale.x = st
      const c = Math.min(1, Math.max(-1, (A * A + len * len - B * B) / (2 * A * len))); E.copy(h.pole).addScaledVector(D, -h.pole.dot(D)).normalize()
      W.copy(S).addScaledVector(D, len); E.multiplyScalar(A * Math.sqrt(1 - c * c)).addScaledVector(D, A * c).add(S)
      const a = h.arm; a.upper.position.copy(S); aim(a.upper, D.subVectors(E, S), UP); a.fore.position.copy(E); aim(a.fore, D.subVectors(W, E), h.up); a.hand.position.copy(W); aim(a.hand, h.dir, h.up)
      if (h.side > 0) { // นิ้วชี้กับนิ้วกลางผลัดกันคลิก นิ้วอื่นกำอยู่กับที่
        const c = m([0, 0.12, 0.24, 0.42]); a.fingers[3].rotation.z = damp(a.fingers[3].rotation.z, Math.pow(Math.max(0, sin(ph.type * 0.6)), 2) * c, 26, dt); a.fingers[2].rotation.z = damp(a.fingers[2].rotation.z, Math.pow(Math.max(0, sin(ph.type * 0.23 + 2)), 6) * c * 0.8, 26, dt)
        f.mouse.position.setFromMatrixPosition(HM.compose(W, a.hand.quaternion, ONE).multiply(REL)); f.mouse.quaternion.setFromRotationMatrix(HM); f.mouse.position.y = Math.max(0, f.mouse.position.y); return
      }
      const open = startle < 0.75 || act === 'grab', curl = open ? 0.35 : isWipe ? 0.12 : 0, still = 1 - gripped
      a.fingers.forEach((g, i) => { g.rotation.z = damp(g.rotation.z, curl + (curl ? 0 : sin(ph.type * (0.5 + i * 0.07) + i * 1.9) * m([0.03, 0.17, 0.26, 0.4]) * still), 20, dt); g.rotation.y = damp(g.rotation.y, (open ? 0.28 : 0.03) * (i - 1.5), 14, dt) })
    }
    for (const h of hands) follow(h, (isSip || isWipe) && h.side < 0 ? 14 + 40 * sstep(0, 0.1, u) : m([4, 9, 18, 40]))
    // แก้วใบแรก: กำแล้วติดไปกับมือ วางแล้วกลับที่เดิมพอดี
    f.left.grips.forEach(g => { g.morphTargetInfluences![0] = gripped - wUp * (1 - wEnd) * 0.45 }); HM.compose(f.left.hand.position, f.left.hand.quaternion, ONE).multiply(CUPREL); cupP.setFromMatrixPosition(HM); cupQ.setFromRotationMatrix(HM)
    f.mug.position.copy(mugHome).lerp(cupP, gripped); f.mug.quaternion.copy(homeQ).slerp(cupQ, gripped); f.mug.position.y += (jy + Math.abs(sin(t * 22)) * 0.018 * shake) * (1 - gripped); f.mug.scale.setScalar(Math.max(0.001, CUP * (1 - sstep(2.05, 2.3, L))))

    // โน้ตบุ๊กและของบนโต๊ะ
    f.lap.position.y = jy * 1.1; f.lap.rotation.z = -jolt * 0.035 * hot; f.lid.rotation.z = LEAN + sin(t * 19) * 0.012 * mid + jolt * 0.09 * hot
    f.notes.forEach((n, i) => { const s = sstep(i < 3 ? 1.3 + i * 0.2 : 2.1 + i * 0.09, i < 3 ? 1.6 + i * 0.2 : 2.35 + i * 0.09, L); n.visible = s > 0.01; n.scale.setScalar(Math.max(0.001, s)); n.rotation.z = -Math.abs(sin(t * (3 + i) + i)) * 0.3 * hot })
    f.plant.position.y = jy; f.plant.rotation.z = -tip * 0.16 + sin(t * 20) * 0.03 * hot; f.leaves.rotation.z = sin(t * 0.9) * 0.05 + sin(ph.wob * 1.6) * m([0, 0, 0.05, 0.2]); f.leaves.rotation.x = sin(t * 0.7) * 0.05
    let n = 0
    STACKS.forEach(([sx, sz, c, dirn], si) => {
      const cnt = m(c), sway = m([0, 0, 0.05, 0.24])
      for (let i = 0; i < c[3]; i++, n++) {
        const on = Math.min(1, Math.max(0, cnt - i)), q = i * SHEET, j = jit[n], bend = Math.pow(q, 1.6) * sway * sin(ph.wob * 0.8 + si * 1.7 + q * 0.6), mess = m([0.2, 0.25, 0.9, 1.5]), jump = jy * (0.4 + q * 1.4) + burst * q * (0.5 + j[0])
        put(stack, n, sx + j[0] * 0.13 * mess + bend * dirn, SHEET / 2 + q + jump + (1 - on) * 0.7, sz + j[1] * 0.1 * mess, on * j[3], 0, j[2] * 0.6 * mess, -bend * 0.22 * dirn, on)
      }
    })
    const active = m([0, 0, 6, FLY])
    fl.forEach((p, i) => { p.k = damp(p.k, i < active - 0.5 ? 1 : 0, 3, dt); const a = p.a + ph.fly * p.w, r = p.r * (1 + burst * 0.5); put(fly, i, 0.1 + Math.cos(a) * r * 1.12, p.y + sin(a * 1.7 + p.p) * 0.35 + burst * 0.6 + (1 - p.k) * -0.5, -2.05 + sin(a) * r * 0.4, p.k * p.s, a * 1.9 + p.p, a * 1.3, a * 0.8 + p.p) })
    bl.forEach(([x, z], i) => { const s = sstep(i < 2 ? 1.4 + i * 0.3 : 2.1 + i * 0.08, i < 2 ? 1.7 + i * 0.3 : 2.4 + i * 0.08, L); put(ball, i, x, 0.13 + jy * (1.5 + (i % 3)), z, s, i + jy * 4, i * 2, i) })
    // เหงื่อ ควัน ไอ และแจ้งเตือน
    const every = L < 1.6 ? 1e9 : m([9, 9, 1.1, 0.13]); dr.forEach((d, i) => {
      d.t += dt; if (d.t > 0.95 && every < 9 && R() < dt / every / DROPS * 3) { d.t = 0; d.p.set(Hd.x + (R() - 0.5) * 0.9, Hd.y + 1.0, Hd.z + 0.5); d.v.set((R() - 0.6) * 3.2, 1.7 + R() * 1.6, 0.4 + R()) }
      if (d.t < 0.95) { d.v.y -= 6.5 * dt; d.p.addScaledVector(d.v, dt) } put(drop, i, d.p.x, d.p.y, d.p.z, d.t < 0.95 ? sin(Math.min(1, d.t / 0.95) * Math.PI) * 1.05 + 0.05 : 0, 0, 0, Math.atan2(-d.v.y, -d.v.x))
    })
    // เม็ดเหงื่อผุดบนหน้าผาก ค่อย ๆ ไหล แล้วหายไปเมื่อโดนปาด
    wet = isWipe && u > 0.3 ? 0 : damp(wet, sstep(1.5, 1.9, L), 0.9, dt)
    for (let i = 0; i < 4; i++) { const [bx, by, bz] = [[0.43, 0.74, 0.36], [0.2, 0.6, 0.44], [0.43, 0.72, -0.37], [0.36, 0.36, 0.41]][i], c = (t * 0.16 + i * 0.29) % 1; f.head.localToWorld(W.set(bx, by - c * 0.16, bz)); put(bead, i, W.x, W.y, W.z, wet * (0.7 + (i % 3) * 0.2) * (1 - sstep(0.85, 1, c)) * sstep(0, 0.12, c), 0, 0, 0, wet * 1.35 * (1 - sstep(0.85, 1, c)) * sstep(0, 0.12, c)) }
    for (let i = 0; i < PUFFS; i++) { const c = (t * 0.42 + i / PUFFS) % 1; put(puff, i, 1.75 + sin(i * 2.3 + c * 3) * 0.32 + c * 0.5, 1.3 + c * 1.9, 0.1 + Math.cos(i * 1.7) * 0.4, sin(c * Math.PI) * (0.7 + (i % 3) * 0.35) * sstep(2.3, 2.9, L), c * 2, i) }
    for (let i = 0; i < 4; i++) { const c = (t * 0.26 + i / 4) % 1; put(steam, i, mugHome.x + sin(c * 5 + i) * 0.07, 0.8 + c * 0.75, mugHome.z, sin(c * Math.PI) * (1 - sstep(1.2, 1.8, L)) * (1 - sstep(0, 0.06, sip))) }
    for (let i = 0; i < 5; i++) { const c = (t * 0.55 + i / 5) % 1; put(drip, i, -3.05 + i * 0.12, 0.02 - c * c * 2.6, 1.93, tip * (c < 0.1 ? c * 10 : 1), 0, 0, 0, tip * (1 + c * 1.4)) }
    const bn = m([0, 0, 2, BUBBLES]); for (let i = 0; i < BUBBLES; i++) {
      const c = (t * m([0.2, 0.2, 0.3, 0.5]) + i * 0.618) % 1, s = (i < bn - 0.4 ? 1 : 0) * sstep(0, 0.12, c) * (1 - sstep(0.82, 1, c)) * (1 + 0.25 * sin(Math.min(1, c / 0.2) * Math.PI)), x = 1.85 + ((i * 0.77) % 1 - 0.3) * 1.35, y = 1.7 + c * 1.9, z = 0.55 + (i % 3) * 0.2, rz = sin(t * 5 + i) * 0.14
      put(bub, i, x, y, z, s, 0, 0.3, rz); const ox = Math.sin(0.3) * 0.09 * s, oz = Math.cos(0.3) * 0.09 * s; put(bar, i, x + ox - sin(rz) * 0.05 * s, y + 0.05 * s, z + oz, s, 0, 0.3, rz); put(dot, i, x + ox + sin(rz) * 0.12 * s, y - 0.12 * s, z + oz, s, 0, 0.3, rz)
    }
    for (const o of [stack, fly, drop, bead, puff, steam, drip, ball, bub, bar, dot]) o.instanceMatrix.needsUpdate = true
    f.screen.color.set(hot > 0.5 && sin(t * 9) > 0 ? '#ffb3a8' : '#cfe4ff')
    const sh = 0.035 * hot * (0.4 + jolt)
    cam.position.set(4.1 + px * 0.7 + sin(t * 37) * sh, 1.75 - py * 0.5 + sin(t * 43) * sh, 8.6); W.set(-0.06 + px * 0.08, 1.42, 0); cam.position.sub(W).multiplyScalar(AWAY).add(W); cam.lookAt(W)
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return
    renderer.setSize(w, h); const q = opts.frame(w, h); cam.aspect = 1; cam.setViewOffset(q.size, q.size, -q.left, -q.top, w, h); cam.updateProjectionMatrix(); draw()
  }
  const draw = () => renderer.render(scene, cam)

  // รูปตัวอย่างในหน้าปรับแต่ง: วาดหัวทีละแบบที่มุมจอ คัดลอกออกมา แล้ววาดฉากจริงทับในเฟรมเดียวกัน
  const studio = new THREE.Scene(), bust = new THREE.Group(), lens = new THREE.PerspectiveCamera(24, 1, 0.5, 20); studio.add(bust)
  function shots(list: Shot[]) {
    const out: Record<string, string> = {}, px2 = 160, s = px2 / renderer.getPixelRatio(), c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = px2
    for (const { key: id, look, face: near } of list) {
      dressHead(f.kit, bust, look); bust.scale.setScalar(1); bust.rotation.y = near ? 0 : /^(pony|low|braid)$/.test(look.hair[look.sex]) ? -0.3 : -0.55
      const h = look.hair[look.sex], [ey, ez, ay, zoom] = near ? [0, 0, 0, 0] : ({ pony: [1.3, 5.9, 0.6, 1.2], low: [1.3, 5.9, 0.36, 1.1], braid: [1.3, 5.9, 0.3, 1.02], bun: [1.3, 5.2, 0.78, 1.2], space: [1.3, 5.2, 0.72, 1.2], half: [1.3, 5.2, 0.5, 0.96], quiff: [1.3, 5.2, 0.82, 1.14], spiky: [1.3, 5.2, 0.78, 1.14], mohawk: [1.3, 5.2, 0.82, 1.1], afro: [1.3, 5.2, 0.82, 1.08], long: [1.3, 5.2, 0.36, 1.02], hime: [1.3, 5.2, 0.32, 1], wavy: [1.3, 5.2, 0.32, 1], lob: [1.3, 5.2, 0.5, 1.12], mullet: [1.3, 5.2, 0.46, 1.1], dread: [1.3, 5.2, 0.38, 1.04] } as Partial<Record<typeof h, number[]>>)[h] ?? [1.3, 5.2, 0.6, 1.2]
      if (near) { lens.position.set(4.1, 0.95, 2.5); lens.lookAt(0.16, 0.47, 0); lens.zoom = 1.45 } else { lens.position.set(ez > 5.5 ? 0.9 : 2.7, ey, ez); lens.lookAt(-0.08, ay, 0); lens.zoom = zoom }
      lens.updateProjectionMatrix(); renderer.setViewport(0, 0, s, s); renderer.render(studio, lens)
      g.clearRect(0, 0, px2, px2); g.drawImage(renderer.domElement, 0, renderer.domElement.height - px2, px2, px2, 0, 0, px2, px2); out[id] = c.toDataURL('image/png')
    }
    renderer.setViewport(0, 0, host.clientWidth, host.clientHeight); draw(); return out
  }
  /** รูปคนครึ่งตัวของเพื่อนร่วมทีม สีผิวกับผมใช้ร่วมกับตัวใหญ่ จึงต้องคืนสีของตัวใหญ่ก่อนวาดฉากจริง */
  function portraits(list: { key: string; look: Look }[]) {
    const out: Record<string, string> = {}, n = 216, s = n / renderer.getPixelRatio(), c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = n; g.scale(n / 100, n / 100)
    for (const { key, look } of list) {
      f.tint(look); dressHead(f.kit, bust, look); bust.scale.setScalar(1); bust.rotation.y = 0; const skin = `#${(f.kit.M.limb as THREE.MeshBasicMaterial).color.getHexString()}`
      lens.position.set(4.6, 0.75, 2.2); lens.lookAt(0, 0.4, 0); lens.zoom = 0.84; lens.updateProjectionMatrix(); renderer.setViewport(0, 0, s, s); renderer.render(studio, lens)
      g.clearRect(0, 0, 100, 100); g.fillStyle = skin; g.fillRect(44, 62, 12, 26)
      g.fillStyle = '#194987'; g.beginPath(); g.roundRect(22, 82, 56, 40, 14); g.fill(); g.fillStyle = skin; g.beginPath(); g.ellipse(50, 82, 8, 4.5, 0, 0, Math.PI * 2); g.fill()
      g.drawImage(renderer.domElement, 0, renderer.domElement.height - n, n, n, 0, 0, 100, 100); out[key] = c.toDataURL('image/png')
    }
    f.tint(worn); renderer.setViewport(0, 0, host.clientWidth, host.clientHeight); draw(); return out
  }
  let last = 0; const loop = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; step(dt); draw() }
  const settle = (sec: number) => { for (let i = 0; i < sec * 60; i++) step(1 / 60); draw() }
  let seen = true; const run = () => renderer.setAnimationLoop(seen && !document.hidden && !opts.still ? loop : null)
  const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; run() }), ro = new ResizeObserver(resize); io.observe(host); ro.observe(host); document.addEventListener('visibilitychange', run)
  const move = (e: PointerEvent) => { const r = host.getBoundingClientRect(); tx = THREE.MathUtils.clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); ty = THREE.MathUtils.clamp(1 - (e.clientY - r.top) / r.height * 2, -1, 1) }
  const leave = () => { tx = ty = 0 }, poke = () => { if (opts.still) return; startle = 0; burst = 1; act = 'work'; actT = 0 }
  window.addEventListener('pointermove', move, { passive: true }); document.documentElement.addEventListener('pointerleave', leave); host.addEventListener('click', poke)
  resize(); settle(opts.still ? 2 : 1.2); run()
  return {
    setCount(n) { count = n; if (!edit) target = levelOf(n); if (opts.still) settle(4) },
    setLook(l) { worn = l; f.dress(l); if (edit) pop = Math.max(pop, 0.9); if (opts.still) settle(0.1) },
    setEdit(on) { edit = on; target = on ? 1 : levelOf(count); resize(); if (opts.still) settle(4) },
    shots, portraits,
    tick(sec) { tx = ty = 0; const n = Math.max(1, Math.round(sec * 60)); for (let i = 0; i < n; i++) step(sec / n); draw(); return renderer.domElement },
    debug(level, a, sec) { renderer.setAnimationLoop(null); L = target = level; act = 'work'; actT = 0; settle(1.5); act = a; actT = 0; settle(sec) },
    dispose() {
      renderer.setAnimationLoop(null); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', run); window.removeEventListener('pointermove', move); document.documentElement.removeEventListener('pointerleave', leave); host.removeEventListener('click', poke)
      for (const r of [scene, studio]) r.traverse(o => { const g = (o as THREE.Mesh).geometry; g?.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose() }); f.mats.forEach(x => x.dispose()); tex.dispose(); renderer.dispose(); renderer.domElement.remove()
    },
  }
}
