import { createClient } from '@supabase/supabase-js'

export const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY, {
  auth: { storageKey: 'bms-task-board', detectSessionInUrl: false },
})

export type Status = 'todo' | 'doing' | 'review' | 'done'
export const STATUS: { id: Status; name: string }[] = [
  { id: 'todo', name: 'ต้องทำ' }, { id: 'doing', name: 'กำลังทำ' },
  { id: 'review', name: 'รอรีวิว' }, { id: 'done', name: 'เสร็จแล้ว' },
]
export type Group = { id: string; name: string }
export type Board = { id: string; slug: string; name: string; description: string; groups: Group[] }
export type Card = {
  id: string; board_id: string; title: string; group_id: string | null; area: string; status: Status
  position: number; note: string; from_label: string; before_img: string | null; after_img: string | null; updated_at: string
}
export type Member = { user_id: string; role: 'owner' | 'editor'; display_name: string }

const BUCKET = 'kb-proof'
// Imported cards point at full URLs; uploads store a path in the bucket.
export const imgUrl = (v: string) => (/^https:\/\//.test(v) ? v : sb.storage.from(BUCKET).getPublicUrl(v).data.publicUrl)

export async function uploadProof(boardId: string, file: File) {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const cv = document.createElement('canvas')
  cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k)
  const g = cv.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height)
  g.drawImage(bmp, 0, 0, cv.width, cv.height)
  const blob = await new Promise<Blob>((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('อ่านภาพไม่ได้'))), 'image/jpeg', 0.86))
  const path = `${boardId}/${crypto.randomUUID()}.jpg`
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw error
  return path
}
export async function removeProof(...paths: (string | null)[]) {
  const own = paths.filter((p): p is string => !!p && !/^https:\/\//.test(p))
  if (own.length) await sb.storage.from(BUCKET).remove(own)
}

export function errText(e: unknown) {
  const m = e instanceof Error ? e.message : (e as { message?: string })?.message ?? ''
  if (/Invalid login credentials/i.test(m)) return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
  if (/already registered/i.test(m)) return 'อีเมลนี้มีบัญชีแล้ว ให้เลือก "มีบัญชีแล้ว" แล้วเข้าสู่ระบบ'
  if (/Password should be/i.test(m)) return 'รหัสผ่านสั้นหรือเดาง่ายเกินไป'
  if (/invite_invalid/.test(m)) return 'ลิงก์เชิญนี้ใช้ไปแล้วหรือหมดอายุ ขอลิงก์ใหม่จากเจ้าของบอร์ด'
  if (/rate limit/i.test(m)) return 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่'
  if (/fetch|network/i.test(m)) return 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'
  return m || 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง'
}
