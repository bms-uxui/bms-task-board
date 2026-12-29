import { COLOR, SKIN, type Beard, type Glasses, type Hair, type Look, type Sex } from '../look'
import { measure, warm, type Measure } from './measure'
export { warm }

const name = <T extends readonly (readonly [string, string])[]>(list: T, label: T[number][1]) => list.find(i => i[1] === label)![0]

function skinOf([l, , b]: number[]) {
  const ita = Math.atan2(l - 50, b) * 180 / Math.PI // มุมโทนผิวมาตรฐาน ยิ่งมากยิ่งขาว
  return SKIN[[64, 56, 44, 30, 17, 0, -25].findIndex(v => ita > v) === -1 ? 7 : [64, 56, 44, 30, 17, 0, -25].findIndex(v => ita > v)][0]
}
function colorOf([l, a, b]: number[]) {
  const c = Math.hypot(a, b)
  if (b < -8 && c > 12) return name(COLOR, 'ฟ้า')
  if (a > 18 && b < a * 0.45 && l > 32) return name(COLOR, 'ชมพู')
  if (l > 38 && c < 9.5) return name(COLOR, 'เทา')
  if (l > 24 && a > 13 && a > b * (c > 30 ? 0.52 : 0.62)) return name(COLOR, 'แดง')
  if (l > 44) return name(COLOR, 'บลอนด์')
  if (l < 20 ? c < 6 : l < 28 ? c < 4 : c < 3) return name(COLOR, 'ดำ')
  return name(COLOR, l < 24 ? 'น้ำตาลเข้ม' : 'น้ำตาล')
}
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length

/** แปลงค่าที่วัดได้เป็นหน้าตาตัวละคร เพศไม่เดาจากรูป ใช้ค่าที่เลือกไว้ */
export function decide(m: Measure, sex: Sex): Pick<Look, 'skin' | 'color' | 'glasses' | 'body'> & { hair: Hair; beard: Beard } {
  const R = m.rows, both = (k: string) => avg(R[k])
  let hair: Hair = 'short'
  if (m.area < 0.1) hair = 'bald'
  else if (m.top > 0.62 && m.crown[5] < 1.05 && both('neck') < 0.15) hair = 'bun'
  else if (both('neck') > 0.15 || Math.max(...R.neck) > 0.28) hair = 'long'
  else if (m.coh < 0.42 && m.cohN > 14) hair = 'curly'
  else if (both('mouth') > 0.12 && both('chin') > 0.05) hair = 'bob'
  else if (m.area < 0.26 && both('brow') < 0.06) hair = 'buzz'
  else if (sex === 'f' && both('ear') < 0.1) hair = 'pony'

  const B = m.beard, grown = (z: { dark: number; pale: number }) => z.dark > 24 || (z.dark > 8 && z.pale > 9)
  const lip = grown(B.lip), chin = grown(B.chin), jaw = grown(B.jaw) && (B.jaw.dark > 20 || B.jaw.dark > B.lip.dark * 0.55)
  const beard: Beard = chin && jaw ? 'full' : chin ? 'goatee' : lip ? 'stache' : 'none'

  let glasses: Glasses = 'none'
  if (m.nose > 10 && Math.min(...m.under) > 10.5) glasses = avg(m.eyes.map(e => e.mid)) < 15 && avg(m.eyes.map(e => e.hi)) < 40 ? 'sun' : avg(m.rim) > 0.55 ? 'round' : 'square'

  const seen = hair !== 'bald' ? (hair === 'buzz' ? [m.hairLab[0] - 18, m.hairLab[1] * 0.4, m.hairLab[2] * 0.4] : m.hairLab) : beard !== 'none' ? (beard === 'stache' ? B.lip : B.chin).lab : null
  // ความกว้างใบหน้าบอกรูปร่างได้แค่คร่าว ๆ จึงขยับจากกลางไม่มาก
  const s = ((m.jawWide - 0.775) / 0.07 * 0.6 + (m.wide - 0.82) / 0.06 * 0.4) * 0.6, body = Math.abs(s) < 0.15 ? 0 : Math.round(Math.min(0.6, Math.max(-0.5, s)) * 20) / 20
  return { skin: skinOf(m.skin), color: seen ? colorOf(seen) : name(COLOR, 'น้ำตาลเข้ม'), glasses, body, hair, beard }
}

/** อ่านรูปแล้วคืนหน้าตาใหม่กับรูปหน้าที่ครอปไว้เทียบ คืน null เมื่อหาใบหน้าไม่เจอ */
export async function lookFromPhoto(file: Blob, now: Look): Promise<{ look: Look; face: string } | null> {
  const img = await createImageBitmap(file), r = await measure(img).finally(() => img.close())
  if (!r) return null
  const { hair, beard, ...rest } = decide(r.m, now.sex)
  return { look: { ...now, ...rest, hair: { ...now.hair, [now.sex]: hair }, beard: { ...now.beard, [now.sex]: beard } }, face: r.face.toDataURL('image/jpeg', 0.85) }
}
