import { GIFEncoder, applyPalette, quantize } from 'gifenc'
import { createFigure } from './engine'
import type { Look } from './look'

export type Badge = { name: string; position: string; mood: string; count: number; look: Look; /** ฉายา ไม่มีก็ได้ */ title: string }
const W = 600, TOP = 482, BAND = 118, TICK = 0.07, POOL = 150, MIN = 40, MAX = 64, FACE = '"Google Sans",system-ui,sans-serif'
const BACK = ['#C4E2FF', '#C4E2FF', '#FFC457', '#F47451']

/** เขียนบรรทัดเดียว ย่อตัวอักษรลงถ้ายาวเกิน */
function line(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, weight: number, max: number) {
  g.font = `${weight} ${size}px ${FACE}`; const w = g.measureText(s).width
  if (w > max) g.font = `${weight} ${Math.max(14, Math.floor(size * max / w))}px ${FACE}`
  g.fillText(s, x, y, max); return Math.min(w, max)
}
function card(b: Badge) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W; c.height = TOP + (b.title ? BAND : 0)
  g.fillStyle = BACK[Math.min(3, b.count)]; g.fillRect(0, 0, W, TOP); g.fillStyle = '#0F3260'
  line(g, b.name, 28, 54, 34, 700, W - 56); if (b.position) line(g, b.position, 28, 84, 18, 500, 260)
  const w = line(g, String(b.count), 28, 166, 76, 700, 200); line(g, 'งานในมือ', 38 + w, 166, 24, 600, 120); line(g, b.mood, 28, 198, 18, 600, 260)
  if (b.title) { g.fillStyle = '#194987'; g.fillRect(0, TOP, W, BAND); g.fillStyle = '#C4E2FF'; line(g, 'ฉายาในบอร์ด', 28, TOP + 38, 17, 500, 300); g.fillStyle = '#FFC457'; line(g, b.title, 28, TOP + 88, 42, 700, W - 56) }
  return c
}

/** ทำโปรไฟล์เป็น GIF ที่วนต่อกันเนียน: วาดไว้ยาวกว่าที่ใช้ แล้วเลือกช่วงที่ท่าต้นกับท่าท้ายใกล้กันที่สุด */
export async function profileGif(b: Badge, onStep: (part: number) => void, stop: AbortSignal): Promise<Blob> {
  await Promise.all(['500', '600', '700'].map(w => document.fonts.load(`${w} 32px ${FACE}`, `${b.name}${b.title}งานในมือ0`))).catch(() => { /* ใช้ฟอนต์ของเครื่อง */ })
  const host = document.createElement('div'); host.style.cssText = `position:fixed;left:-9999px;top:0;width:${W}px;height:${TOP}px`; document.body.append(host)
  const fig = createFigure(host, { count: b.count, look: b.look, still: true, frame: () => ({ size: 416, left: 190, top: TOP - 416 }) /* ชื่ออยู่เหนือหัว ไม่ชนผม */ })
  try {
    const back = card(b), H = back.height, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, tiny = document.createElement('canvas'), tg = tiny.getContext('2d', { willReadFrequently: true })!, S = 48
    c.width = W; c.height = H; tiny.width = tiny.height = S
    const shoot = () => { const f = fig.tick(TICK); g.drawImage(back, 0, 0); g.drawImage(f, 0, 0, W, TOP); return g.getImageData(0, 0, W, H).data }
    const rest = async (part: number) => { onStep(part); await new Promise(r => setTimeout(r)); stop.throwIfAborted() }
    // สีชุดเดียวทั้งภาพ เก็บจากหลายท่า จะได้ไม่กะพริบ
    const EVERY = 37 * 4, one = Math.floor(W * H * 4 / EVERY) * 4, sample = new Uint8Array(one * 6)
    for (let k = 0; k < 6; k++) { for (let i = 0; i < 6; i++) fig.tick(TICK); const d = shoot(); for (let o = 0; o < one; o += 4) sample.set(d.subarray(o * 37, o * 37 + 4), k * one + o); await rest((k + 1) / 60) }
    const colors = quantize(sample, 255), pool: Uint8Array[] = [], small: Uint8ClampedArray[] = []
    for (let i = 0; i < POOL; i++) { pool.push(applyPalette(shoot(), colors)); tg.drawImage(c, 0, 0, W, TOP, 0, 0, S, S); small.push(tg.getImageData(0, 0, S, S).data); if (i % 3 === 2) await rest(0.1 + i / POOL * 0.7) }
    const gap = (a: number, z: number) => { let s = 0; const p = small[a], q = small[z]; for (let i = 0; i < p.length; i += 4) s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); return s }
    // เฟรมที่ to ต้องเหมือนเฟรมที่ from และขยับต่อไปทางเดียวกัน
    let best = Infinity, from = 0, to = MIN
    for (let a = 0; a + MIN + 1 < POOL; a++) for (let z = a + MIN; z <= a + MAX && z + 1 < POOL; z++) { const s = gap(a, z) + gap(a + 1, z + 1); if (s < best) { best = s; from = a; to = z } }
    const out = GIFEncoder(), clear = colors.length, table = [...colors, [0, 0, 0]]
    for (let i = from; i < to; i++) {
      const now = pool[i], was = i > from ? pool[i - 1] : null, px = was ? now.map((v, k) => v === was[k] ? clear : v) : now // จุดที่ไม่เปลี่ยนไม่ต้องเก็บซ้ำ ไฟล์จะเล็กลงมาก
      out.writeFrame(px, W, H, { palette: i === from ? table : undefined, delay: TICK * 1000, repeat: 0, transparent: !!was, transparentIndex: clear, dispose: 1 })
      if (i % 4 === 0) await rest(0.8 + (i - from) / (to - from) * 0.2)
    }
    out.finish(); return new Blob([out.bytes() as BlobPart], { type: 'image/gif' })
  } finally { fig.dispose(); host.remove() }
}
