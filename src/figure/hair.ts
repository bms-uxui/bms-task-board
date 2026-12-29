import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Hair } from './look'
import type { Kit } from './person'
import { chunk, loft, oct, plate, rng, type P3 } from './shapes'

/** ear เห็นหู, top ความสูงที่ปอยผมชี้งอก (0 = ไม่มีปอย), side ความหนาผมข้างขมับ ใช้วางขาแว่น, burn มีจอนให้เคราต่อขึ้นไปหา, tails ส่วนที่แกว่งตามหัว */
export type Fit = { ear: boolean; top: number; side: number; burn: boolean; tails: THREE.Group[] }
type Six = [number, number, number, number, number, number, number?]

// วงตัดแปดเหลี่ยมตามแกน บอกเป็นขอบเขต: X คือหน้า-หลัง, Y คือบน-ล่าง, Z คือซ้าย-ขวา
const mid = (a: number, b: number) => (a + b) / 2, half = (a: number, b: number) => (b - a) / 2
const rx = (x: number, y0: number, y1: number, z0: number, z1: number, c = 0.35): P3[] => oct(x, half(y0, y1), half(z0, z1), mid(y0, y1), mid(z0, z1), c)
const ry = (y: number, x0: number, x1: number, z0: number, z1: number, c = 0.35): P3[] => oct(0, half(x0, x1), half(z0, z1), mid(x0, x1), mid(z0, z1), c).map(([, a, b]) => [a, y, b])
const rz = (z: number, x0: number, x1: number, y0: number, y1: number, c = 0.35): P3[] => oct(0, half(x0, x1), half(y0, y1), mid(x0, x1), mid(y0, y1), c).map(([, a, b]) => [a, b, z])

/** รวมทุกชิ้นของก้อนเดียวกันเป็น mesh เดียว */
function pile({ add }: Kit, m: THREE.Material) {
  const g: THREE.BufferGeometry[] = [], q = new THREE.Matrix4(), e = new THREE.Euler(), up = new THREE.Vector3(1, 0, 0), to = new THREE.Vector3(), rot = new THREE.Quaternion()
  const keep = (x: THREE.BufferGeometry) => { const n = x.index ? x.toNonIndexed() : x; if (n !== x) x.dispose(); n.deleteAttribute('uv'); g.push(n) }
  const p = {
    box: (...[x0, x1, y0, y1, z0, z1, r]: Six) => { const big = x1 - x0 > 0.8 && z1 - z0 > 0.8 && y1 > 1.05, b = chunk(x1 - x0, y1 - y0, z1 - z0, big ? 0.22 : r, 0.2); b.translate(mid(x0, x1), mid(y0, y1), mid(z0, z1)); keep(b) },
    both: (...[x0, x1, y0, y1, z0, z1, r]: Six) => { p.box(x0, x1, y0, y1, z0, z1, r); p.box(x0, x1, y0, y1, -z1, -z0, r) },
    loft: (...r: P3[][]) => keep(loft(r)),
    lump: (x: number, y: number, z: number, s: number, a = 0, b = 0, c = 0, sy = s) => { const o = new THREE.SphereGeometry(s * 0.6, 14, 10); o.scale(1, sy / s, 1); o.applyMatrix4(q.makeRotationFromEuler(e.set(a, b, c)).setPosition(x, y, z)); keep(o) },
    /** ช่อผมปลายแหลมจากโคนไปตามทิศ */
    spike: (x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, w: number, d = w) => { const o = loft([oct(-0.1, w, d), oct(len * 0.4, w * 0.78, d * 0.78), oct(len * 0.92, w * 0.26, d * 0.26)], 0.9); o.applyMatrix4(q.makeRotationFromQuaternion(rot.setFromUnitVectors(up, to.set(dx, dy, dz).normalize())).setPosition(x, y, z)); keep(o) },
    done: (o: THREE.Object3D) => { if (g.length) add(o, mergeGeometries(g), m); g.forEach(x => x.dispose()) },
  }
  return p
}

export function dressHair(kit: Kit, head: THREE.Group, hair: Hair): Fit {
  const { M, add, box, group } = kit, h = pile(kit, M.hair), f = pile(kit, M.fade), r = rng(11), fit: Fit = { ear: true, top: 1.36, side: 0.06, burn: true, tails: [] }
  // ชิ้นพื้นฐานที่หลายทรงใช้ร่วมกัน
  const faded = (y = 1) => { f.box(-0.475, -0.12, 0.18, y, -0.46, 0.46, 0.04); f.both(-0.2, 0.12, 0.62, y, 0.36, 0.458, 0.02); f.box(-0.47, 0.44, 0.84, 1.08, -0.462, 0.462, 0.05) }
  const nape = (y = 0.2) => { h.box(-0.6, -0.16, y, 1.2, -0.485, 0.485, 0.06); h.both(-0.28, 0.16, 0.62, 1.08, 0.36, 0.49, 0.03) }
  const tied = (top = 1.3) => { h.box(-0.54, 0.55, 0.87, top, -0.49, 0.49); h.box(-0.6, -0.16, 0.26, 1.2, -0.48, 0.48, 0.07); h.both(-0.24, 0.3, 0.7, 1.06, 0.36, 0.487, 0.03); h.both(0.18, 0.3, 0.42, 0.9, 0.38, 0.478, 0.02) }
  const curtain = (low: number) => { for (const s of [1, -1]) h.loft(...([[0, 0.3, 0.55, 1.14, 1.36], [0.2, 0.28, 0.62, 1.0, 1.41], [0.4, 0.24, 0.62, low + 0.16, 1.36], [0.56, 0.2, 0.55, low, 1.18]] as const).map(([z, a, b, c, d]) => rz(z * s, a, b, c, d))) }
  const plait = (g: THREE.Group, n: number, s: number, step: number) => { const p = pile(kit, M.hair); for (let i = 0; i < n; i++) { const k = s * (1 - i / n * 0.35); p.lump(0, -0.06 - i * step, 0, k, 0.2, Math.PI / 4, i % 2 ? 0.32 : -0.32, k * 0.82) } p.spike(0, -0.06 - n * step, 0, 0, -1, 0, s * 0.9, s * 0.4); p.done(g); box(g, M.red, -s * 0.34, s * 0.34, -0.02 - (n - 0.1) * step, 0.05 - (n - 0.1) * step, -s * 0.34, s * 0.34, 0.02) }
  /** จุดห้อยที่แกว่งได้ base คือองศาเอียงค้างไว้ */
  const hang = (x: number, y: number, z: number, bx = 0, bz = 0) => { const o = group(head, x, y, z), g = group(o); o.rotation.set(bx, 0, bz); fit.tails.push(g); return g }

  switch (hair) {
    case 'short':
      fit.top = 1.4; fit.side = 0.085
      h.box(-0.62, -0.08, 0.16, 1.2, -0.5, 0.5, 0.18); h.box(-0.56, 0.5, 0.9, 1.34, -0.5, 0.5, 0.2); h.both(-0.2, 0.2, 0.56, 1.1, 0.34, 0.505, 0.08)
      h.box(0.2, 0.64, 0.86, 1.28, 0.06, 0.52, 0.17); h.box(0.1, 0.67, 0.93, 1.43, -0.32, 0.24, 0.19); h.box(0.16, 0.65, 0.8, 1.3, -0.54, -0.12, 0.18); break
    case 'side': // แสกฝั่งขวา ก้อนใหญ่ปัดไปซ้าย
      fit.top = 1.44; nape(); h.loft(rz(0.2, -0.52, 0.5, 0.98, 1.38), rz(0.36, -0.53, 0.53, 0.95, 1.34), rz(0.5, -0.48, 0.46, 0.96, 1.18))
      h.loft(rz(0.21, -0.5, 0.56, 1.0, 1.4), rz(0, -0.54, 0.66, 0.98, 1.47), rz(-0.3, -0.54, 0.67, 0.88, 1.42), rz(-0.5, -0.5, 0.6, 0.76, 1.26), rz(-0.55, -0.4, 0.5, 0.78, 1.14)); break
    case 'curtain': fit.top = 1.38; nape(); h.box(-0.54, 0.42, 0.95, 1.36, -0.5, 0.5, 0.1); curtain(0.62); break
    case 'quiff':
      fit.top = 0; faded(); h.box(-0.54, 0.4, 0.92, 1.26, -0.46, 0.46); h.box(-0.1, 0.66, 0.96, 1.42, -0.48, 0.3, 0.2); h.box(0.14, 0.74, 1.02, 1.52, -0.54, 0.02, 0.22); break
    case 'under': // ข้างไถ บนยาวปัดไปข้างเดียว
      fit.top = 0; faded(); h.loft(rz(0.47, -0.42, 0.46, 1.02, 1.2), rz(0.26, -0.52, 0.6, 0.97, 1.42), rz(-0.1, -0.54, 0.68, 0.92, 1.5), rz(-0.42, -0.52, 0.68, 0.7, 1.38), rz(-0.6, -0.42, 0.6, 0.5, 1.08), rz(-0.64, -0.2, 0.5, 0.42, 0.72)); break
    case 'spiky': {
      fit.top = 0; nape(); h.box(-0.52, 0.55, 0.9, 1.24, -0.495, 0.495)
      for (const [i, x] of [-0.4, -0.05, 0.3].entries()) for (const z of i % 2 ? [-0.36, -0.02, 0.32] : [-0.42, -0.14, 0.16, 0.42]) h.spike(x, 1.12, z, x * 0.5, 1, z * 0.95 + (r() - 0.5) * 0.2, 0.34 + r() * 0.08, 0.2)
      for (const z of [-0.36, -0.08, 0.2, 0.42]) h.spike(0.46, 1.04, z, 0.55, -0.8, (r() - 0.5) * 0.5, 0.26, 0.15); break
    }
    case 'buzz': fit.top = 0; fit.side = 0.05; h.box(-0.47, 0.465, 0.8, 1.13, -0.465, 0.465, 0.07); h.box(-0.475, -0.12, 0.18, 1, -0.46, 0.46, 0.04); h.both(-0.2, 0.1, 0.66, 0.95, 0.36, 0.458, 0.02); break
    case 'mohawk':
      fit.top = 0; fit.side = 0.05; faded(0.98)
      h.box(0.02, 0.56, 0.84, 1.5, -0.17, 0.17, 0.16); h.box(-0.4, 0.3, 0.9, 1.64, -0.17, 0.17, 0.16); h.box(-0.62, -0.1, 0.5, 1.46, -0.17, 0.17, 0.16); break
    case 'curly': {
      fit.top = 0; h.box(-0.52, 0.45, 0.9, 1.3, -0.46, 0.46, 0.08); h.box(-0.55, -0.18, 0.22, 1.1, -0.46, 0.46, 0.08)
      const lump = (x: number, y: number, z: number, s: number) => h.lump(x + (r() - 0.5) * 0.06, y + (r() - 0.5) * 0.06, z, s, r() * 1.5, r() * 1.5, r() * 1.5)
      for (const x of [-0.46, -0.16, 0.14, 0.44]) for (const z of [-0.38, 0, 0.38]) lump(x, 1.32 - Math.abs(x) * 0.12 - Math.abs(z) * 0.2, z, 0.36)
      for (const z of [-0.4, -0.14, 0.14, 0.4]) { lump(0.53, 1.04, z, 0.26); lump(-0.6, 0.92, z, 0.34); lump(-0.56, 0.56, z, 0.32); lump(-0.5, 0.26, z * 0.9, 0.26) }
      for (const s of [1, -1]) { lump(-0.4, 0.98, s * 0.48, 0.32); lump(-0.08, 1.0, s * 0.48, 0.3); lump(0.24, 1.02, s * 0.46, 0.28); lump(-0.38, 0.62, s * 0.46, 0.3); lump(-0.3, 0.84, s * 0.48, 0.26) }
      break
    }
    case 'afro': {
      fit.ear = false; fit.top = 0; h.box(-0.62, 0.42, 0.86, 1.5, -0.56, 0.56, 0.24); h.box(-0.68, -0.14, 0.2, 1.3, -0.56, 0.56, 0.2)
      for (let i = 0; i < 96; i++) { // กระจายก้อนหยิกบนทรงกลม เว้นใบหน้า
        const y = 1 - (i + 0.5) / 96 * 1.72, a = i * 2.39996, q = Math.sqrt(1 - y * y), px = -0.12 + Math.cos(a) * q * 0.72, py = 0.98 + y * 0.74, pz = Math.sin(a) * q * 0.72
        if (px > 0.1 && py < 0.92) continue; h.lump(px, py, pz, 0.27 + r() * 0.07, r() * 1.5, r() * 1.5, r() * 1.5)
      }
      break
    }
    case 'thin': // กลางหัวล้าน เหลือรอบข้างกับไม่กี่เส้นข้างบน
      fit.top = 0; fit.side = 0.05; add(head, plate(-0.39, 0.505, 0.4, 1.2, -0.432, 0.432, 0.28, 0.1), M.skin); h.box(-0.52, -0.24, 0.2, 0.86, -0.49, 0.49, 0.07); h.both(-0.42, 0.1, 0.5, 0.86, 0.36, 0.49, 0.05)
      for (const x of [-0.2, -0.02, 0.16]) h.loft(rz(0.47, x - 0.035, x + 0.035, 0.82, 0.92), rz(0.43, x - 0.035, x + 0.035, 1.06, 1.12), rz(0.28, x - 0.03, x + 0.04, 1.19, 1.245), rz(-0.15, x - 0.01, x + 0.05, 1.2, 1.25), rz(-0.4, x + 0.03, x + 0.06, 1.08, 1.13)); break
    case 'bald': fit.top = 0; fit.side = 0.02; fit.burn = false; add(head, plate(-0.39, 0.505, 0.4, 1.2, -0.432, 0.432, 0.28, 0.1), M.skin); break

    case 'bowl': // ขอบตรงเสมอกันรอบหัว
      h.loft(ry(0.76, -0.56, 0.6, -0.55, 0.55, 0.3), ry(0.83, -0.62, 0.635, -0.58, 0.58, 0.32), ry(1.12, -0.6, 0.6, -0.56, 0.56, 0.4), ry(1.34, -0.46, 0.44, -0.43, 0.43, 0.5)); h.box(-0.5, -0.16, 0.16, 0.8, -0.45, 0.45, 0.05); fit.top = 1.4; break
    case 'bob':
      fit.ear = false; h.box(-0.56, 0.56, 0.94, 1.36, -0.53, 0.53, 0.09); h.box(0.4, 0.585, 0.76, 1.1, -0.51, 0.51, 0.03); h.box(-0.66, -0.16, -0.06, 1.24, -0.54, 0.54, 0.07)
      h.both(-0.4, 0.2, 0.02, 1.1, 0.4, 0.56, 0.05); h.both(0.14, 0.42, 0.2, 1.06, 0.4, 0.545, 0.04); break
    case 'lob': // ยาวประบ่า แสกข้าง ปลายงอนออก
      fit.ear = false; h.box(-0.56, 0.5, 0.96, 1.36, -0.53, 0.53, 0.1)
      h.loft(rz(0.24, 0.24, 0.56, 1.08, 1.36), rz(-0.02, 0.26, 0.62, 1.0, 1.4), rz(-0.36, 0.2, 0.61, 0.8, 1.32), rz(-0.57, 0.1, 0.5, 0.6, 1.14)); h.loft(rz(0.22, 0.24, 0.56, 1.06, 1.35), rz(0.42, 0.2, 0.58, 0.86, 1.32), rz(0.57, 0.1, 0.48, 0.62, 1.12))
      h.loft(ry(1.22, -0.58, -0.1, -0.5, 0.5), ry(0.7, -0.7, -0.14, -0.56, 0.56), ry(0, -0.66, -0.2, -0.55, 0.55), ry(-0.24, -0.72, -0.24, -0.6, 0.6), ry(-0.36, -0.88, -0.42, -0.64, 0.64))
      for (const s of [1, -1]) h.loft(...([[1.1, -0.3, 0.3, 0.4, 0.55], [0.5, -0.36, 0.26, 0.41, 0.58], [0, -0.4, 0.14, 0.42, 0.57], [-0.2, -0.44, 0.1, 0.44, 0.61], [-0.32, -0.5, 0.04, 0.5, 0.7]] as const).map(([y, a, b, c, d]) => ry(y, a, b, Math.min(s * c, s * d), Math.max(s * c, s * d)))); break
    case 'long':
      fit.ear = false; h.box(-0.56, 0.54, 0.96, 1.36, -0.53, 0.53, 0.09); h.box(0.38, 0.575, 0.84, 1.16, -0.52, 0.06, 0.03); h.box(0.36, 0.56, 0.93, 1.16, 0.02, 0.52, 0.03)
      h.box(-0.7, -0.2, -0.95, 1.24, -0.52, 0.52, 0.07); h.both(-0.42, 0.14, -0.4, 1.1, 0.4, 0.56, 0.05); h.both(0.08, 0.36, 0.34, 1.06, 0.4, 0.545, 0.04); break
    case 'hime': // หน้าม้าตรง ปอยข้างแก้มตัดเสมอคาง
      fit.ear = false; h.box(-0.56, 0.56, 0.94, 1.37, -0.54, 0.54, 0.1); h.box(0.42, 0.6, 0.7, 1.12, -0.42, 0.42, 0.03); h.both(0.16, 0.56, 0.06, 1.1, 0.4, 0.57, 0.03)
      h.box(-0.72, -0.2, -1.08, 1.24, -0.53, 0.53, 0.05); h.both(-0.44, 0.2, -0.42, 1.1, 0.4, 0.555, 0.04); break
    case 'wavy': { // ลอนใหญ่ แสกกลาง
      fit.ear = false; fit.top = 1.4; h.box(-0.56, 0.42, 0.95, 1.4, -0.54, 0.54, 0.13); curtain(0.56)
      const w = [[1.16, 0], [0.86, 0.09], [0.56, 0], [0.26, 0.11], [-0.04, 0.01], [-0.34, 0.12], [-0.64, 0.02], [-0.92, 0.08], [-1.08, -0.08]]
      h.loft(...w.map(([y, k]) => ry(y, -0.68 - k, -0.18, -0.54 - k, 0.54 + k)))
      for (const s of [1, -1]) h.loft(...w.slice(0, 6).map(([y, k], i) => { const a = 0.4 + (i > 3 ? 0.06 : 0), b = 0.56 + k * 0.9; return ry(y, -0.44, 0.24 + k * 0.7 - i * 0.05, Math.min(s * a, s * b), Math.max(s * a, s * b)) })); break
    }
    case 'mullet': // บนสั้น หลังยาวเป็นช่อ
      fit.top = 1.4; h.box(-0.56, 0.56, 0.94, 1.36, -0.505, 0.505, 0.1); h.both(-0.3, 0.14, 0.58, 1.1, 0.36, 0.5, 0.03); h.box(-0.64, -0.16, 0.1, 1.22, -0.5, 0.5, 0.07)
      for (const [z, l] of [[-0.36, 0.42], [-0.08, 0.5], [0.2, 0.4], [0.42, 0.46]]) h.spike(0.45, 1.08, z, 0.42, -1, -0.25, l, 0.15, 0.17)
      for (const [x, z, l] of [[-0.5, -0.42, 0.62], [-0.56, -0.2, 0.78], [-0.58, 0.04, 0.72], [-0.56, 0.24, 0.82], [-0.5, 0.42, 0.62], [-0.3, 0.44, 0.44], [-0.3, -0.44, 0.44]]) h.spike(x, 0.22, z, -0.34, -1, z * 0.5, l, 0.17); break
    case 'dread':
      fit.ear = false; fit.top = 0; h.box(-0.56, 0.52, 0.94, 1.34, -0.52, 0.52, 0.13); h.box(-0.6, -0.2, 0.3, 1.2, -0.48, 0.48, 0.08)
      for (let i = 0; i < 27; i++) { // ห้อยรอบหัว ข้างหน้าสั้น ข้างหลังยาว
        const a = -2.5 + i / 26 * 5, x = -0.08 - Math.cos(a) * 0.52, z = Math.sin(a) * 0.55, back = Math.cos(a) > 0.1, end = back ? -0.5 - r() * 0.34 : x > 0.2 ? 0.5 + r() * 0.12 : -0.02 - r() * 0.2, d = 0.066, k = (y: number, o: number) => ry(y, x - d + o - (back ? 0.08 : 0), x + d + o - (back ? 0.08 : 0), z * (1 + o) - d, z * (1 + o) + d, 0.5)
        h.loft(ry(1.2, x * 0.84 - d, x * 0.84 + d, z * 0.84 - d, z * 0.84 + d, 0.5), k(0.94, 0.02), k(mid(0.94, end), 0.05 * (i % 2 ? 1 : -1)), k(end + 0.05, 0), k(end, 0))
      }
      for (let i = 0; i < 5; i++) h.loft(rx(0.56, 1.02, 1.14, -0.44 + i * 0.2, -0.32 + i * 0.2, 0.5), rx(0.2, 1.26, 1.39, -0.46 + i * 0.2, -0.34 + i * 0.2, 0.5), rx(-0.4, 1.24, 1.37, -0.46 + i * 0.2, -0.34 + i * 0.2, 0.5)); break

    case 'pony': case 'low': {
      tied(); const hi = hair === 'pony', g = hang(-0.5, hi ? 1.02 : 0.4, hi ? 0.52 : 0.5, hi ? -0.5 : -0.32, 0), p = pile(kit, M.hair); fit.top = 1.3
      box(head, M.red, -0.62, -0.38, hi ? 0.92 : 0.3, hi ? 1.14 : 0.52, 0.42, 0.6, 0.05)
      p.loft(...([[0.12, 0.1, 0.13, -0.04], [-0.16, 0.2, 0.23, -0.2], [-0.7, 0.2, 0.22, -0.2], [hi ? -1.1 : -1.2, 0.13, 0.14, -0.12]] as const).map(([y, a, b, x]) => ry(y, x - a, x + a, -b, b, 0.5))); p.done(g); break
    }
    case 'twin':
      tied(); fit.top = 1.3; for (const s of [1, -1]) {
        const g = hang(-0.16, 1.02, s * 0.54, -s * 0.42), p = pile(kit, M.hair); box(head, M.red, -0.27, -0.05, 0.92, 1.12, Math.min(s * 0.46, s * 0.58), Math.max(s * 0.46, s * 0.58), 0.03)
        p.loft(...([[0.12, 0.1, 0.05], [-0.12, 0.2, 0.16], [-0.6, 0.21, 0.15], [-1.02, 0.14, 0.08]] as const).map(([y, a, o]) => ry(y, -a, a, s * o - a * 0.9, s * o + a * 0.9, 0.5))); p.done(g)
      } break
    case 'braid': tied(); fit.top = 1.3; plait(hang(-0.46, 0.44, 0.5, -0.3, 0), 6, 0.32, 0.215); break
    case 'pigbraid': tied(); fit.top = 1.3; for (const s of [1, -1]) plait(hang(-0.2, 0.34, s * 0.55, -s * 0.5), 4, 0.24, 0.165); break
    case 'bun': { tied(); fit.top = 1.3; box(head, M.red, -0.5, -0.2, 1.24, 1.36, -0.15, 0.15, 0.04); h.lump(-0.38, 1.55, 0, 0.5, 0, 0, 0.35); break }
    case 'space': tied(); fit.top = 1.3; for (const s of [1, -1]) { const b = box(head, M.red, -0.2, 0.02, 1.2, 1.32, s * 0.36 - 0.11, s * 0.36 + 0.11, 0.03); b.rotation.x = s * 0.3; h.lump(-0.09, 1.44, s * 0.42, 0.38, s * 0.35, 0.3, 0.1) } break
    case 'half': { // มัดครึ่งหัว ข้างล่างปล่อยยาว
      fit.ear = false; fit.top = 1.3; h.box(-0.56, 0.54, 0.95, 1.32, -0.53, 0.53, 0.1); h.box(0.4, 0.565, 0.9, 1.1, -0.5, 0.5, 0.03); h.box(-0.7, -0.2, -0.82, 1.2, -0.52, 0.52, 0.07); h.both(-0.42, 0.14, -0.36, 1.08, 0.4, 0.555, 0.05); h.both(0.08, 0.34, 0.44, 1.04, 0.4, 0.54, 0.04)
box(head, M.red, -0.48, -0.22, 1.27, 1.38, -0.14, 0.14, 0.03); h.lump(-0.36, 1.52, 0, 0.4, 0, 0, 0.35); break
    }
  }
  h.done(head); f.done(head); return fit
}
