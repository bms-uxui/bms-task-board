import { createClient } from '@supabase/supabase-js'

export const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY, {
  auth: { storageKey: 'bms-task-board', detectSessionInUrl: false },
})

export type Status = 'todo' | 'doing' | 'review' | 'qa' | 'done'
export const LZ: Record<Status, string> = { todo: 'grey', doing: 'blue', review: 'purple', qa: 'yellow', done: 'green' }
export type Group = { id: string; name: string }
export type Board = { id: string; slug: string; name: string; description: string; groups: Group[]; qa_name: string | null; key_prefix: string }
export type Card = {
  /** null = ยังไม่ได้เลือก งานเป็นของเจ้าของบอร์ด (คนที่ดูผ่านลิงก์ได้ null เสมอ) */
  assignee: string | null
  id: string; board_id: string; num: number; parent_id: string | null; title: string; group_id: string | null; area: string; status: Status
  position: number; note: string; from_label: string; before_img: string | null; after_img: string | null; updated_at: string
}
export type Member = { user_id: string; role: 'owner' | 'editor'; display_name: string }
export type Comment = { id: string; card_id: string; author: string | null; author_name: string; body: string; created_at: string; edited_at: string | null }
export type Activity = {
  id: string; card_id: string; kind: 'create' | 'status' | 'nest' | 'edit' | 'comment' | 'delete'; field: string | null
  from_val: string | null; to_val: string | null; title: string; by_user: string | null; by_name: string; at: string
}
export type Patch = Partial<Pick<Card, 'title' | 'note' | 'group_id' | 'area' | 'status' | 'parent_id' | 'position' | 'assignee' | 'before_img' | 'after_img'>>

export const statuses = (b: Board, cards: Card[] = []): { id: Status; name: string }[] => [
  { id: 'todo', name: 'ต้องทำ' }, { id: 'doing', name: 'กำลังทำ' }, { id: 'review', name: 'รอรีวิว' },
  ...(b.qa_name || cards.some(c => c.status === 'qa') ? [{ id: 'qa' as const, name: b.qa_name ?? 'ตรวจสอบ' }] : []),
  { id: 'done', name: 'เสร็จแล้ว' },
]
export const keyOf = (b: Board, c: Card) => `${b.key_prefix}-${c.num}`
export const firstLine = (t: string) => t.split('\n')[0]
export const byPos = (a: Card, b: Card) => a.position - b.position || a.id.localeCompare(b.id)
export const endPos = (list: Card[]) => (list.length ? Math.max(...list.map(c => c.position)) + 1 : 0)
export function isAncestor(cards: Card[], a: string, b: string) {
  const up = new Map(cards.map(c => [c.id, c.parent_id]))
  for (let p = up.get(b), n = 0; p && n < 60; p = up.get(p), n++) if (p === a) return true
  return false
}
export const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } },
}
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
export function fmtTime(iso: string) {
  const d = new Date(iso), now = new Date(), diff = now.getTime() - d.getTime()
  if (diff < 60e3) return 'เมื่อสักครู่'
  if (diff < 3600e3) return `${Math.floor(diff / 60e3)} นาทีที่แล้ว`
  const clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} น.`
  if (d.toDateString() === now.toDateString()) return `วันนี้ ${clock}`
  const y = new Date(now); y.setDate(now.getDate() - 1)
  return d.toDateString() === y.toDateString() ? `เมื่อวาน ${clock}` : `${d.getDate()} ${MONTHS[d.getMonth()]} ${clock}`
}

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
  if (/parent_cycle/.test(m)) return 'ย้ายไม่ได้ เพราะจะกลายเป็นงานย่อยของตัวเอง'
  if (/assignee_not_member/.test(m)) return 'คนนี้ไม่ได้อยู่ในบอร์ดแล้ว เลือกผู้รับผิดชอบคนอื่น'
  if (/name_required/.test(m)) return 'ใส่ชื่อก่อน'
  if (/too_many_boards/.test(m)) return 'บัญชีนี้มีบอร์ดครบ 30 บอร์ดแล้ว ลบบอร์ดที่ไม่ใช้ก่อนสร้างใหม่'
  if (/rate limit/i.test(m)) return 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่'
  if (/fetch|network/i.test(m)) return 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'
  return m || 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง'
}
