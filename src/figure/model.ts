import * as THREE from 'three'
import type { Look } from './look'
import { dressBody, dressHead, type Kit } from './person'
import { chunk, loft, oct, rng, slab, turn, type P3 } from './shapes'

/** ขนาดแก้ว */
export const CUP = 1.5
/** ระดับพื้นห้อง */
export const FLOOR = -3.2
export const BODY_Y = -0.06, LEAN = -0.42
export const MOUSE = [0.46, 0.29] as const
const C = { skin: '#ffc6b5', hair: '#6b4636', shirt: '#194987', piping: '#ffffff', red: '#ff4b4b', pants: '#343f63', chair: '#775ba7', desk: '#c98a5e', deskLeg: '#a86c48', drawer: '#ba7c55', laptop: '#eef1f8', dark: '#3c3c3c', key: '#a7aec2', mouse: '#cfd6e6' }

/** สีแบนล้วน ไม่มีแสงเงา ของที่เป็นกล่อง (two) มีสองสี: ด้านบนสีจริง ด้านข้างเข้มกว่านิดเดียว ให้ยังดูเป็นก้อน */
function flat(p: THREE.MeshBasicMaterialParameters, two: boolean) {
  const m = new THREE.MeshBasicMaterial(p); if (!two) return m
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTop;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 face = normal;
      #ifdef USE_INSTANCING
        face = mat3(instanceMatrix) * face;
      #endif
      vTop = normalize(mat3(modelMatrix) * face).y;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTop;').replace('#include <color_fragment>', `#include <color_fragment>
      float edge = fwidth(vTop) * 0.7 + 0.002; diffuseColor.rgb *= mix(vec3(0.80, 0.80, 0.86), vec3(1.0), smoothstep(0.6 - edge, 0.6 + edge, vTop));`)
  }
  m.customProgramCacheKey = () => 'two'
  return m
}

// คูณกับสีผิว: จมูกกับปาก, แขนกับมือ, เปลือกตา
const RED = new THREE.Color('#e8484c'), WARM = new THREE.Color('#ff9f80'), HSL = { h: 0, s: 0, l: 0 }
const NOSE = new THREE.Color(0.88, 0.56, 0.5), LIMB = new THREE.Color(0.95, 0.88, 0.87), LID = new THREE.Color(0.86, 0.72, 0.7)
export function build(first: Look) {
  const root = new THREE.Group()
  const mats: THREE.Material[] = []
  const mat = (color: string, o: THREE.MeshBasicMaterialParameters = {}, two = true) => { const m = flat({ color, ...o }, two); mats.push(m); return m }
  const plain = (color: string) => mat(color, {}, false)
  const M = { skin: plain(C.skin), limb: plain(C.skin), hair: plain(C.hair), fade: plain(C.hair), shirt: plain(C.shirt), piping: plain(C.piping), red: plain(C.red), pants: plain(C.pants), chair: plain(C.chair), desk: mat(C.desk), laptop: mat(C.laptop), dark: plain(C.dark), key: plain(C.key), mouse: plain(C.mouse), white: plain('#ffffff'), frame: plain('#222222'), lid: plain(C.skin), nose: plain(C.skin), mouth: plain(C.skin), eye: plain('#ffffff'), ink: plain('#3c3c3c'), gape: plain('#6d2a3a'), tongue: plain('#ff7f8e') }
  const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o }
  const box = (p: THREE.Object3D, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r?: number) =>
    add(p, chunk(x1 - x0, y1 - y0, z1 - z0, r), m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  const group = (p: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g }

  // โต๊ะเข้ามุม: ปีกหน้าอยู่ระหว่างกล้องกับตัวคน ซ้ายเป็นตู้ลิ้นชัก ขวาเป็นขา
  const s = new THREE.Shape(), rim = ([[-4.62, 1.77], [3.82, 1.77], [3.82, -1.62], [-0.22, -1.62], [-0.22, 0.7], [-4.62, 0.7]] as const).map(p => new THREE.Vector2(p[0], p[1]))
  rim.forEach((c, i) => { const a = rim[(i + 5) % 6].clone().sub(c).setLength(0.3).add(c), b = rim[(i + 1) % 6].clone().sub(c).setLength(0.3).add(c); if (i) s.lineTo(a.x, a.y); else s.moveTo(a.x, a.y); s.quadraticCurveTo(c.x, c.y, b.x, b.y) })
  const dg = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 5, curveSegments: 8 }); dg.rotateX(Math.PI / 2)
  add(root, dg, M.desk, 0, -0.1, 0)
  const under = mat(C.deskLeg), front = mat(C.drawer)
  box(root, under, -4.5, -2.95, -3.2, -0.24, 0.7, 1.68, 0.03)
  for (let i = 0; i < 3; i++) {
    const y1 = -0.34 - i * 0.78
    box(root, front, -4.42, -3.03, y1 - 0.7, y1, 1.62, 1.74, 0.03); box(root, M.white, -3.98, -3.47, y1 - 0.27, y1 - 0.16, 1.72, 1.83)
  }
  for (const [x, z] of [[3.6, 1.58], [3.6, -1.45], [0, -1.45]]) box(root, under, x - 0.13, x + 0.13, -3.2, -0.24, z - 0.13, z + 0.13, 0.03)
  box(root, under, -2.95, 3.6, -0.52, -0.24, 1.5, 1.62, 0.02)

  // เก้าอี้
  const chair = group(root, -1.45, -0.9, -0.25)
  box(chair, M.chair, -0.85, 0.85, -0.2, 0.16, -0.72, 0.72)
  // เสากับฐานล้อยืนบนพื้น ไม่เอนตามพนัก
  const stand = group(root, -1.45, FLOOR, -0.25); box(stand, M.chair, -0.16, 0.16, 0.1, 2.2, -0.16, 0.16, 0.04)
  for (let i = 0; i < 5; i++) { const g = group(stand); g.rotation.y = i * Math.PI * 0.4 + 0.3; box(g, M.chair, 0, 0.92, 0.14, 0.28, -0.09, 0.09, 0.03); add(g, new THREE.CylinderGeometry(0.1, 0.1, 0.1, 12), M.chair, 0.84, 0.1, 0).rotation.x = Math.PI / 2 }
  const back = group(chair, -0.78, 0, 0)
  box(back, M.chair, -0.3, -0.12, 0, 1.25, -0.16, 0.16, 0.04)
  const bg = loft([oct(0.14, 0.17, 0.62), oct(0.45, 0.17, 0.78), oct(1.4, 0.16, 0.76), oct(1.76, 0.15, 0.56)], 0.9); bg.rotateZ(Math.PI / 2 + 0.07)
  add(back, bg, M.chair, -0.2, 1.05, 0)

  // ลำตัว: หันออกหากล้องเล็กน้อย หัวหันไปทางจอ
  const body = group(root, -1.35, BODY_Y, -0.2), trunk = group(body); trunk.rotation.y = -0.62
  const head = group(body, 0.1, 2.32, 0.02), legs = group(root)

  // แขน
  // รูปทรงเดียวสองท่า: ท่าพิมพ์กับท่ากำหูแก้ว สลับด้วย morph
  const pose = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => { a.morphAttributes.position = [b.attributes.position]; a.morphAttributes.normal = [b.attributes.normal]; return a }
  const arm = (side: 1 | -1) => {
    const grips: THREE.Mesh[] = []
    const upper = group(root), fore = group(root), hand = group(root)
    add(hand, loft([oct(-0.08, 0.14, 0.17, 0, 0, 0.5), oct(0.14, 0.17, 0.23, 0.02, 0, 0.45), oct(0.44, 0.14, 0.31, 0, 0, 0.4)], 0.7), M.limb)
    // เรียงจากฝั่ง +z: มือขวาเริ่มที่นิ้วก้อย มือซ้ายเริ่มที่นิ้วชี้
    const fingers = [0.235, 0.08, -0.08, -0.235].map((z, i) => {
      const f = group(hand, 0.4, 0.02, z), l = [0.84, 1, 1.05, 0.94][side > 0 ? i : 3 - i]
      if (side > 0) add(f, loft([turn(-0.08, 0, 0, 0.1, 0.074), turn(0.17 * l, -0.005, -14, 0.097, 0.074), turn(0.34 * l, -0.09, -36, 0.09, 0.072), turn(0.45 * l, -0.2, -52, 0.082, 0.074)], 0.95), M.limb)
      else grips.push(add(f, pose(
        loft([turn(-0.08, 0, 0, 0.1, 0.074), turn(0.1 * l, 0, -6, 0.098, 0.074), turn(0.2 * l, -0.005, -18, 0.095, 0.074), turn(0.33 * l, -0.07, -58, 0.088, 0.072), turn(0.38 * l, -0.27, -84, 0.08, 0.074)], 0.95),
        loft([turn(-0.08, 0, 0, 0.1, 0.074), turn(0.1, -0.03, -20, 0.098, 0.074), turn(0.21 * l, -0.12, -65, 0.092, 0.074), turn(0.215 * l, -0.27, -115, 0.086, 0.072), turn(0.1, -0.35, -165, 0.08, 0.074)], 0.95)), M.limb))
      if (side > 0) f.rotation.x = [0.3, 0.1, 0, -0.06][i]
      return f
    })
    const th = group(hand, 0.12, -0.04, -side * 0.2), thumb = (yaw: number) => loft([turn(0, 0, 0, 0.09, 0.09), turn(0.2, -0.03, -25, 0.08, 0.08), turn(0.32, -0.13, -50, 0.074, 0.074)], 0.95).rotateY(yaw)
    if (side > 0) add(th, thumb(0.7), M.limb); else grips.push(add(th, pose(thumb(-0.7), thumb(-0.15)), M.limb))
    return { upper, fore, hand, fingers, grips, shoulder: new THREE.Vector3(), side }
  }
  const right = arm(1), left = arm(-1)

  // แต่งตัว: สร้างเฉพาะส่วนที่เปลี่ยนตามหน้าตาใหม่ โต๊ะกับของบนโต๊ะไม่แตะ
  const kit: Kit = { M, add, box, group }, live = {} as ReturnType<typeof dressHead>
  /** สีผิว ผม และส่วนที่ตามมา ใช้ร่วมกันทั้งตัวใหญ่และรูปตัวอย่าง */
  const tint = (k: Look) => {
    M.hair.color.set(k.color); M.skin.color.set(k.skin); M.fade.color.set(k.color).lerp(M.skin.color, 0.3); M.limb.color.set(k.skin).multiply(LIMB); M.lid.color.set(k.skin).multiply(LID); M.nose.color.set(k.skin); if (M.nose.color.getHSL(HSL).l > 0.3) M.nose.color.multiply(NOSE); else M.nose.color.lerp(WARM, 0.32); M.mouth.color.copy(k.sex === 'f' ? RED : M.nose.color)
  }
  const dress = (k: Look) => {
    tint(k); dressBody(kit, { trunk, legs, arms: [right, left] }, k); Object.assign(live, dressHead(kit, head, k))
    const s = (k.sex === 'f' ? 0.9 : 1) * (1 + 0.05 * k.body); right.hand.scale.setScalar(1.08 * s); left.hand.scale.setScalar(0.98 * (k.sex === 'f' ? 0.94 : 1))
  }
  dress(first)

  // เมาส์: โค้งสูงด้านหลัง มีร่องแบ่งปุ่มกับลูกกลิ้ง ตำแหน่งตามมือขวาเสมอ
  const mouse = group(root), top = (x: number, z: number) => { // ความสูงผิวเมาส์ ณ จุด x,z (-1..1)
    const q = Math.max(0, 1 - Math.pow(Math.abs(x), 2.6) - Math.pow(Math.abs(z), 2.6)); return 0.22 * Math.pow(q, 0.5) * (1 - 0.18 * x) }
  const mg = new THREE.SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), mp = mg.attributes.position
  for (let i = 0; i < mp.count; i++) {
    const a = Math.atan2(mp.getZ(i), mp.getX(i)), rr = Math.pow(1 - mp.getY(i), 0.6), e = Math.pow(Math.pow(Math.abs(Math.cos(a)), 2.6) + Math.pow(Math.abs(Math.sin(a)), 2.6), -1 / 2.6)
    const x = Math.cos(a) * rr * e, z = Math.sin(a) * rr * e; mp.setXYZ(i, x * MOUSE[0], top(x, z) + 0.02, z * MOUSE[1])
  }
  mg.computeVertexNormals(); add(mouse, mg, M.mouse)
  // ร่องแบ่งปุ่มเส้นเดียวพาดขวาง
  add(mouse, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-0.95, -0.7, -0.3, 0, 0.3, 0.7, 0.95].map(z => new THREE.Vector3(0.22 * MOUSE[0], top(0.22, z) + 0.022, z * MOUSE[1]))), 24, 0.012, 5), plain('#98a2bd'))

  // โน้ตบุ๊ก: ตัวเครื่องบางมุมมน แป้นพิมพ์จม แผ่นสัมผัส บานพับ และช่องเสียบด้านข้าง
  const lap = group(root, 1.3, 0, 0.1); lap.rotation.y = -0.28
  add(lap, slab(1.3, 1.9, 0.13, 0.2, 0.05), M.laptop, 0, 0.03, 0)
  for (const x of [-0.5, 0.5]) for (const z of [-0.75, 0.75]) add(lap, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), M.dark, x, 0.02, z)
  add(lap, slab(0.64, 1.6, 0.02, 0.1, 0.006), M.dark, 0.2, 0.148, 0)
  add(lap, slab(0.36, 0.66, 0.018, 0.09, 0.006), plain('#d4daea'), -0.38, 0.148, 0)
  const kb: [number, number, number][] = []
  for (let row = 0; row < 2; row++) for (let i = 0; i < 7; i++) kb.push([0.41 - row * 0.2, -0.63 + i * 0.21, 1])
  for (const [z, w] of [[-0.57, 1.5], [0, 3.4], [0.57, 1.5]]) kb.push([0.01, z, w])
  const keys = new THREE.InstancedMesh(chunk(0.16, 0.05, 0.17), M.key, kb.length), km = new THREE.Matrix4()
  kb.forEach(([x, z, w], i) => keys.setMatrixAt(i, km.makeScale(1, 1, w * 1.03).setPosition(x, 0.178, z))); lap.add(keys)
  const hinge = add(lap, new THREE.CylinderGeometry(0.045, 0.045, 1.5, 14), M.dark, 0.625, 0.13, 0); hinge.rotation.x = Math.PI / 2
  const lid = group(lap, 0.64, 0.13, 0); lid.rotation.z = LEAN
  const upright = (g: THREE.BufferGeometry) => g.rotateZ(-Math.PI / 2)
  add(lid, upright(slab(1.32, 1.9, 0.1, 0.22, 0.045)), M.laptop, 0, 0.7, 0)
  add(lid, upright(slab(1.2, 1.78, 0.014, 0.16, 0.004)), M.dark, -0.012, 0.7, 0)
  const screen = new THREE.MeshBasicMaterial({ color: '#cfe4ff' }); mats.push(screen)
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.1), screen); scr.rotation.y = -Math.PI / 2; scr.position.set(-0.016, 0.72, 0); lid.add(scr)
  const logo = plain('#b9c2d8') // เครื่องหมายบนฝา: สามคอลัมน์ของบอร์ด
  for (const [z, h] of [[0.13, 0.3], [0, 0.2], [-0.13, 0.25]]) box(lid, logo, 0.085, 0.115, 0.88 - h, 0.88, z - 0.045, z + 0.045, 0.008)
  const r = rng(7), notes = Array.from({ length: 9 }, (_, i) => {
    const n = group(lid, 0.1, [1.16, 0.52, 1.12, 0.3, 0.84, 0.28, 1.2, 0.62, 0.32][i], [0.66, 0.62, -0.5, 0.24, 0.42, -0.2, 0.1, -0.52, -0.66][i]); n.rotation.x = (r() - 0.5) * 0.7
    box(n, plain(['#ffc457', '#f47451', '#56bb89', '#3467d5'][i % 4]), 0, 0.03, -0.16, 0.16, -0.16, 0.16, 0.01); return n
  })

  // แก้วกาแฟกับกระถางต้นไม้
  const coffee = plain('#5a3826'), cup = (x: number, z: number, color: string) => {
    const g = group(root, x, 0, z), mm = mat(color); g.scale.setScalar(CUP)
    add(g, new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.165, 0.035], [0.188, 0.46], [0.182, 0.505], [0.162, 0.505], [0.155, 0.47], [0.15, 0.4]].map(p => new THREE.Vector2(p[0], p[1])), 32), mm); add(g, new THREE.CylinderGeometry(0.156, 0.156, 0.01, 28), coffee, 0, 0.47, 0)
    const ear = add(g, new THREE.TorusGeometry(0.125, 0.04, 12, 28), mm, -0.195, 0.25, 0); ear.scale.y = 1.3; return g
  }
  // ใบแรกอยู่ฝั่งมือซ้าย เพราะมือขวาไม่ปล่อยเมาส์ ใบที่สองโผล่ตอนเริ่มยุ่ง
  const mug = cup(0.85, -1.35, '#ffc457'), mug2 = cup(-2.62, 1.2, '#ffc457')
  const plant = group(root, 3.42, 0, 1.25), leaves = group(plant, 0, 0.42, 0), lm = [plain('#56bb89'), plain('#3f9a6d')]
  add(plant, loftUp([oct(0, 0.2, 0.2, 0, 0, 0.3), oct(0.44, 0.27, 0.27, 0, 0, 0.3)]), mat('#ffffff'))
  for (let i = 0; i < 9; i++) { const lf = group(leaves); lf.rotation.set(0, i * 2.4, 0); const g = loft([oct(0, 0.04, 0.06), oct(0.45, 0.06, 0.17), oct(0.8, 0.035, 0.06)], 0.9); const m = add(lf, g, lm[i % 2]); m.rotation.z = 0.75 + (i % 3) * 0.28; m.scale.setScalar(0.85 + (i % 4) * 0.12) }

  return { root, chair, back, body, trunk, head, live, dress, tint, kit, right, left, mouse, lap, lid, screen, notes, mug, mug2, plant, leaves, mats, mat }
}
function loftUp(r: P3[][]) { const g = loft(r); g.rotateZ(Math.PI / 2); return g }
export type Model = ReturnType<typeof build>
