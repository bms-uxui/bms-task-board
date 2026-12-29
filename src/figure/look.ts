/** หน้าตาของตัวละคร เก็บไว้กับบัญชีผู้ใช้ ทรงผมกับหนวดเคราจำแยกตามเพศ สลับไปมาแล้วไม่หาย */
export const SEX = [['m', 'ชาย'], ['f', 'หญิง']] as const
export const HAIR_SETS = [
  ['สั้น', [['short', 'สั้น'], ['side', 'แสกข้าง'], ['curtain', 'แสกกลาง'], ['quiff', 'เสยขึ้น'], ['under', 'อันเดอร์คัต'], ['spiky', 'ตั้งแหลม'], ['buzz', 'เกรียน'], ['mohawk', 'โมฮอว์ก'], ['curly', 'หยิก'], ['afro', 'แอฟโฟร'], ['thin', 'ผมบาง'], ['bald', 'โล้น']]],
  ['ยาว', [['bowl', 'กะลา'], ['bob', 'บ๊อบ'], ['lob', 'ประบ่า'], ['long', 'ยาวตรง'], ['hime', 'หน้าม้า'], ['wavy', 'ลอนใหญ่'], ['mullet', 'รากไทร'], ['dread', 'เดรดล็อก']]],
  ['มัด', [['pony', 'หางม้า'], ['low', 'รวบต่ำ'], ['twin', 'แกละ'], ['braid', 'เปีย'], ['pigbraid', 'เปียคู่'], ['bun', 'มวย'], ['space', 'มวยคู่'], ['half', 'มัดครึ่ง']]],
] as const
export const HAIR = HAIR_SETS.flatMap(s => s[1] as readonly (typeof HAIR_SETS)[number][1][number][])
export const GLASSES = [['none', 'ไม่ใส่'], ['round', 'กลม'], ['square', 'เหลี่ยม'], ['sun', 'กันแดด']] as const
export const BEARD = [['none', 'ไม่มี'], ['stache', 'หนวด'], ['goatee', 'เคราคาง'], ['full', 'เต็ม']] as const
export const COLOR = [['#3c3c3c', 'ดำ'], ['#6b4636', 'น้ำตาลเข้ม'], ['#a56848', 'น้ำตาล'], ['#ffb100', 'บลอนด์'], ['#f0692f', 'แดง'], ['#b6bac6', 'เทา'], ['#ff86b5', 'ชมพู'], ['#3f8ff0', 'ฟ้า']] as const
export const SKIN = [['#ffe0d4', 'ขาวมาก'], ['#ffd2c3', 'ขาว'], ['#ffc6b5', 'ขาวเหลือง'], ['#f0a883', 'น้ำผึ้ง'], ['#cf8862', 'สองสี'], ['#a86a4a', 'แทน'], ['#805038', 'คล้ำ'], ['#5c3829', 'เข้มมาก']] as const

type Id<T extends readonly (readonly [string, string])[]> = T[number][0]
export type Sex = Id<typeof SEX>; export type Hair = Id<typeof HAIR>; export type Glasses = Id<typeof GLASSES>; export type Beard = Id<typeof BEARD>
/** body: -1 ผอม, 0 ปกติ, 1 อ้วน */
export type Look = { sex: Sex; body: number; skin: string; color: string; glasses: Glasses; hair: Record<Sex, Hair>; beard: Record<Sex, Beard> }
export const LOOK: Look = { sex: 'm', body: 0, skin: '#ffc6b5', color: '#6b4636', glasses: 'none', hair: { m: 'short', f: 'long' }, beard: { m: 'none', f: 'none' } }

/** ค่าที่อ่านจากบัญชีอาจเก่าหรือไม่ครบ ช่องไหนใช้ไม่ได้ให้กลับเป็นค่าเริ่มต้น */
export function readLook(v: unknown): Look {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Look>
  const pick = <T extends string>(list: readonly (readonly [T, string])[], x: unknown, d: T) => list.find(i => i[0] === x)?.[0] ?? d
  return {
    sex: pick(SEX, o.sex, LOOK.sex), body: typeof o.body === 'number' && o.body >= -1 && o.body <= 1 ? o.body : 0,
    skin: pick(SKIN, o.skin, LOOK.skin as '#ffc6b5'), color: pick(COLOR, o.color, LOOK.color as '#6b4636'), glasses: pick(GLASSES, o.glasses, 'none'),
    hair: { m: pick(HAIR, o.hair?.m, LOOK.hair.m), f: pick(HAIR, o.hair?.f, LOOK.hair.f) },
    beard: { m: pick(BEARD, o.beard?.m, 'none'), f: pick(BEARD, o.beard?.f, 'none') },
  }
}
