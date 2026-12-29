import { FaceLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision'
import loader from '../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url'
import binary from '../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'
import faceModel from './face_landmarker.task?url'
import hairModel from './hair_segmenter.tflite?url'

/** อ่านรูปในเบราว์เซอร์ล้วน ๆ ไม่มีการส่งรูปหรือค่าที่วัดได้ออกไปไหน */
type Pt = { x: number; y: number }
type Lab = [number, number, number]
const H = 300, CW = 900, CH = 1050, TOP = 380 // ทุกรูปถูกหมุน ย่อ และครอปให้หน้าสูงเท่ากัน

let tools: Promise<[FaceLandmarker, ImageSegmenter]> | null = null
export function warm() {
  const files = { wasmLoaderPath: loader, wasmBinaryPath: binary }
  return tools ??= Promise.all([
    FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: faceModel, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 3, minFaceDetectionConfidence: 0.4 }),
    ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: hairModel, delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false }),
  ]).catch(e => { tools = null; throw e })
}

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!] as const }
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0 }
export function lab(r: number, g: number, b: number): Lab {
  const l = (c: number) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92 }, f = (t: number) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116
  const R = l(r), G = l(g), B = l(b), x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

export type Measure = ReturnType<typeof features>
/** คืน null เมื่อหาใบหน้าไม่เจอ */
export async function measure(img: ImageBitmap): Promise<{ m: Measure; face: HTMLCanvasElement } | null> {
  const [finder, hair] = await warm(), W = img.width, T = img.height, side = Math.min(W, T)
  // ทั้งรูปก่อน ถ้าหน้าเล็กเกินไปค่อยไล่ดูทีละส่วน
  const areas = [[0, 0, W, T], [(W - side) / 2, 0, side, side], [W * 0.2, 0, W * 0.6, T * 0.5], [0, 0, W * 0.55, T * 0.6], [W * 0.45, 0, W * 0.55, T * 0.6], [W * 0.25, T * 0.2, W * 0.5, T * 0.5]]
  let pts: Pt[] | null = null
  for (const [x, y, w, h] of areas) {
    const k = Math.min(1, 1024 / Math.max(w, h)) * (Math.max(w, h) < 512 ? 512 / Math.max(w, h) : 1), [c, g] = canvas(Math.round(w * k), Math.round(h * k)); g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height)
    const found = finder.detect(c).faceLandmarks.map(f => f.map(p => ({ x: x + p.x * w, y: y + p.y * h }))).sort((a, b) => dist(b[10], b[152]) - dist(a[10], a[152]))
    if (found.length) { pts = found[0]; break }
  }
  if (!pts) return null
  const a = Math.atan2(pts[263].y - pts[33].y, pts[263].x - pts[33].x), k = H / dist(pts[10], pts[152]), mid = { x: (pts[234].x + pts[454].x) / 2, y: (pts[10].y + pts[152].y) / 2 }
  const [c, g] = canvas(CW, CH); g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, CW, CH); g.imageSmoothingQuality = 'high'
  g.translate(CW / 2, TOP + H / 2); g.rotate(-a); g.scale(k, k); g.translate(-mid.x, -mid.y); g.drawImage(img, 0, 0); g.resetTransform()
  const again = finder.detect(c).faceLandmarks[0], co = Math.cos(-a), si = Math.sin(-a)
  const p = again ? again.map(q => ({ x: q.x * CW, y: q.y * CH })) : pts.map(q => { const x = (q.x - mid.x) * k, y = (q.y - mid.y) * k; return { x: CW / 2 + x * co - y * si, y: TOP + H / 2 + x * si + y * co } })
  const seg = hair.segment(c), masks = seg.confidenceMasks!, hm = masks[masks.length - 1], mw = hm.width, mh = hm.height, raw = hm.getAsFloat32Array().slice(); seg.close()
  const isHair = (x: number, y: number) => x >= 0 && y >= 0 && x < CW && y < CH && raw[Math.floor(y / CH * mh) * mw + Math.floor(x / CW * mw)] > 0.5
  // รูปอาจตัดก่อนถึงผม พื้นที่นอกรูปไม่นับ
  const inside = (x: number, y: number) => { const u = (x - CW / 2) / k, v = (y - TOP - H / 2) / k, X = mid.x + u * Math.cos(a) - v * Math.sin(a), Y = mid.y + u * Math.sin(a) + v * Math.cos(a); return X >= 1 && Y >= 1 && X < W - 1 && Y < T - 1 }
  const [out, og] = canvas(160, 160); og.drawImage(c, CW / 2 - 260, TOP - 130, 520, 520, 0, 0, 160, 160)
  return { m: features(g.getImageData(0, 0, CW, CH).data, p, (x, y) => isHair(x, y) && inside(x, y)), face: out }
}

function features(d: Uint8ClampedArray, p: Pt[], hair: (x: number, y: number) => boolean) {
  const at = (x: number, y: number) => (Math.min(CH - 1, Math.max(0, Math.round(y))) * CW + Math.min(CW - 1, Math.max(0, Math.round(x)))) * 4
  const L = new Float32Array(CW * CH); for (let i = 0; i < L.length; i++) L[i] = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])[0]
  const lum = (x: number, y: number) => L[at(x, y) / 4]
  const patch = (q: Pt, r: number) => { const v: Lab[] = []; for (let y = -r; y <= r; y += 2) for (let x = -r; x <= r; x += 2) { const i = at(q.x + x, q.y + y); v.push(lab(d[i], d[i + 1], d[i + 2])) } return v }
  const med = (v: Lab[]): Lab => [median(v.map(c => c[0])), median(v.map(c => c[1])), median(v.map(c => c[2]))]
  const between = (a: Pt, b: Pt, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  const W = dist(p[234], p[454]), cx = (p[234].x + p[454].x) / 2, y0 = p[10].y, y1 = p[152].y, F = y1 - y0
  // ครึ่งที่สว่างกว่าของแก้มสองข้าง กันเงาจากแสงด้านเดียว
  const cheeks = [med(patch(p[50], 14)), med(patch(p[280], 14))].sort((a, b) => b[0] - a[0]), skin = cheeks[0]

  // ผม
  const hv: Lab[] = [], rows: Record<string, [number, number]> = {}
  let area = 0, top = y0, low = 0
  for (let y = 0; y < CH; y += 3) { let n = 0; for (let x = 0; x < CW; x += 3) if (hair(x, y)) { n++; if (y < y0 + F * 0.45) { const i = at(x, y); hv.push(lab(d[i], d[i + 1], d[i + 2])) } } area += n * 9; if (n * 3 > W * 0.12) { if (y < top) top = y; low = y } }
  const sideAt = (y: number): [number, number] => { let l = 0, r = 0; const half = W * (y > p[61].y ? 0.36 : 0.47); for (let x = 0; x < CW; x += 3) if (hair(x, y)) { if (x < cx - half) l += 3; else if (x > cx + half) r += 3 } return [l / W, r / W] }
  for (const [n, y] of [['brow', p[9].y], ['ear', p[234].y], ['mouth', p[61].y], ['chin', y1], ['neck', y1 + F * 0.3], ['chest', y1 + F * 0.6]] as const) rows[n] = sideAt(y)
  const span = (y: number) => { let a = 1e9, b = -1; for (let x = 0; x < CW; x += 3) if (hair(x, y)) { a = Math.min(a, x); b = Math.max(b, x) } return b < 0 ? 0 : (b - a) / W }
  const crown = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map(t => span(y0 - F * t))
  // ความหยิก: ทิศของเส้นผมในช่องเล็ก ๆ เรียงไปทางเดียวกันแค่ไหน (1 = ตรง)
  const coh: number[] = []
  for (let y = 30; y < Math.min(CH - 30, y1); y += 22) for (let x = 30; x < CW - 30; x += 22) {
    let ok = true; for (const [u, v] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) if (!hair(x + u, y + v)) ok = false
    if (!ok) continue; let xx = 0, yy = 0, xy = 0
    for (let v = -10; v <= 10; v++) for (let u = -10; u <= 10; u++) { const gx = lum(x + u + 1, y + v) - lum(x + u - 1, y + v), gy = lum(x + u, y + v + 1) - lum(x + u, y + v - 1); xx += gx * gx; yy += gy * gy; xy += gx * gy }
    if (xx + yy > 200) coh.push(Math.hypot(xx - yy, 2 * xy) / (xx + yy))
  }
  // หนวดเครา: มืดกว่าแก้มแค่ไหน และตัวแยกผมนับเป็นผมหรือไม่
  const chroma = (c: Lab) => Math.hypot(c[1], c[2])
  const zone = (list: Pt[], r: number) => { const c = med(list.flatMap(q => patch(q, r))); return { lab: c, dark: skin[0] - c[0], pale: chroma(skin) - chroma(c) } }
  const beard = {
    lip: zone([between(p[2], p[0], 0.62), between(p[2], p[37], 0.7), between(p[2], p[267], 0.7), between(p[2], p[39], 0.75), between(p[2], p[269], 0.75)], 4),
    chin: zone([p[200], p[199], p[175], between(p[199], p[171], 0.8), between(p[199], p[396], 0.8)], 8), soul: zone([p[18], p[200]], 5),
    jaw: zone([between(p[172], p[61], 0.25), between(p[397], p[291], 0.25), between(p[136], p[61], 0.25), between(p[365], p[291], 0.25), between(p[58], p[61], 0.25), between(p[288], p[291], 0.25)], 8),
  }
  // แว่น: ดูขอบกรอบที่ดั้งจมูก ใต้ตา และขมับ
  const D = dist(p[468], p[473])
  const step = (x0: number, x1: number, ya: number, yb: number) => { const r: number[] = []; for (let y = ya; y <= yb; y++) { let s = 0, n = 0; for (let x = x0; x <= x1; x++) { s += lum(x, y); n++ } r.push(s / n) } let best = 0; for (let i = 4; i < r.length; i++) best = Math.max(best, Math.abs(r[i] - r[i - 4])); return best }
  const nose = step(p[168].x - D * 0.07, p[168].x + D * 0.07, p[9].y, p[195].y)
  const under = [468, 473].map((i, s) => step(p[i].x - D * 0.12, p[i].x + D * 0.12, p[s ? 374 : 145].y + F * 0.035, p[s ? 374 : 145].y + F * 0.24))
  const temple = [[33, 234, -1], [263, 454, 1]].map(([e, f]) => { const a = p[e], b = p[f], x0 = Math.min(a.x, b.x) + Math.abs(a.x - b.x) * 0.3, x1 = Math.min(a.x, b.x) + Math.abs(a.x - b.x) * 0.75; return step(x0, x1, a.y - F * 0.14, a.y + F * 0.14) })
  const eyes = [468, 473].map(i => { const v = patch(p[i], Math.round(D * 0.17)).map(c => c[0]).sort((a, b) => a - b); return { mid: v[v.length >> 1], hi: v[Math.floor(v.length * 0.92)] } })
  // แนวขอบล่างของเลนส์: วัดความโค้ง กลมประมาณ 1.2 เหลี่ยมใกล้ 0
  const rim = [468, 473].map((i, s) => {
    const base = p[s ? 374 : 145].y + F * 0.03
    const find = (dx: number) => { let by = 0, bv = 0; for (let y = base; y < base + F * 0.22; y++) { let g = 0; for (let x = -3; x <= 3; x++) g += Math.abs(lum(p[i].x + dx * D + x, y - 3) - lum(p[i].x + dx * D + x, y)); if (g > bv) { bv = g; by = y } } return by }
    const mid = median([-0.08, -0.04, 0, 0.04, 0.08].map(find)); return median([-0.32, -0.29, -0.26, -0.23, 0.23, 0.26, 0.29, 0.32].map(dx => (mid - find(dx)) / D / (dx * dx)))
  })
  return { skin, wide: W / F, jawWide: dist(p[172], p[397]) / W, cheekWide: dist(p[132], p[361]) / W, area: area / (W * F), top: (y0 - top) / F, low: (low - y1) / F, hairLab: med(hv), rows, crown, coh: median(coh), cohN: coh.length, beard, nose, under, temple, eyes, rim }
}
