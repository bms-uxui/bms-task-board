import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { LZ, firstLine, keyOf, statuses, type Activity, type Board, type Card, type Status } from './lib'

export const TypeIcon = ({ board, card }: { board: Board; card: Card }) => board.groups.findIndex(g => g.id === card.group_id) % 2 === 1
  ? <svg className="tico" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="3" fill="var(--ico-story)" /><path d="M5.5 4h5v8L8 10.2 5.5 12z" fill="#fff" /></svg>
  : <svg className="tico" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="3" fill="var(--ico-task)" /><path d="m4.5 8.2 2.3 2.3 4.7-4.9" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
export const CommentIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
export const PairIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="8" height="14" rx="1.5" /><rect x="13" y="5" width="8" height="14" rx="1.5" /></svg>
export const CloseIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
export const Lozenge = ({ board, s }: { board: Board; s: string | null }) => <span className={`lz lz-${LZ[s as Status] ?? 'grey'}`}>{statuses(board).find(x => x.id === s)?.name ?? (s === 'qa' ? 'ตรวจสอบ' : s ?? '-')}</span>
export const Avatar = ({ name, lg }: { name: string; lg?: boolean }) => <span className={lg ? 'av txt lg' : 'av txt'} aria-hidden="true">{(name.match(/[ก-ฮA-Za-z0-9]/)?.[0] ?? '?').toUpperCase()}</span>

export function Overlay({ className, label, onClose, children }: { className: string; label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  // Layout effect: the dialog must be open before its content measures itself (title height).
  useLayoutEffect(() => { const d = ref.current!; if (!d.open) d.showModal() }, [])
  // Blur first so a field still being typed in is saved before the overlay goes away.
  const close = () => { (document.activeElement as HTMLElement | null)?.blur(); onClose() }
  return <dialog ref={ref} className={className} aria-label={label} onCancel={e => { if (e.target !== ref.current) return; e.preventDefault(); close() }} onMouseDown={e => { if (e.target === ref.current) close() }}>{children}</dialog>
}

const FIELD: Record<string, string> = { title: 'ชื่องาน', note: 'รายละเอียด', group_id: 'ฝั่ง', area: 'ส่วน', before_img: 'ภาพก่อนแก้', after_img: 'ภาพหลังแก้' }
export function Verb({ a, board, cards }: { a: Activity; board: Board; cards: Card[] }) {
  const f = a.field ?? '', name = FIELD[f] ?? 'งาน'
  if (a.kind === 'status') return <>ย้ายสถานะ <Lozenge board={board} s={a.from_val} /> → <Lozenge board={board} s={a.to_val} /></>
  if (a.kind === 'nest') { const p = cards.find(c => c.id === a.to_val); return a.to_val ? <>ย้ายไปเป็นงานย่อยของ <span className="key">{p ? keyOf(board, p) : 'งานที่ลบไปแล้ว'}</span></> : <>เอาออกจากงานแม่ เป็นงานหลัก</> }
  if (a.kind === 'comment') return <>แสดงความคิดเห็น</>
  if (a.kind === 'create') return <>สร้างงาน</>
  if (a.kind === 'delete') return <>ลบงาน</>
  if (f === 'before_img' || f === 'after_img') return <>{a.to_val ? (a.from_val ? 'เปลี่ยน' : 'อัปโหลด') + name : `เอา${name}ออก`}</>
  const g = (v: string | null) => board.groups.find(x => x.id === v)?.name ?? 'ไม่ระบุ'
  if (f === 'group_id') return <>เปลี่ยนฝั่ง {g(a.from_val)} → {g(a.to_val)}</>
  if (f === 'area') return <>เปลี่ยนส่วน {a.from_val ?? 'ไม่มี'} → {a.to_val ?? 'ไม่มี'}</>
  if (f === 'assignee') return <>เปลี่ยนผู้รับผิดชอบ {a.from_val ?? 'เจ้าของบอร์ด'} → {a.to_val ?? 'เจ้าของบอร์ด'}</>
  return <>แก้{name}</>
}
export const Diff = ({ a }: { a: Activity }) => a.kind === 'edit' && (a.field === 'title' || a.field === 'note')
  ? <div className="diff">{a.from_val && <span className="old">{a.from_val}</span>}{a.to_val ? <span className="new">{a.to_val}</span> : <span className="old">(ว่าง)</span>}</div> : null
export const cardLabel = (b: Board, c: Card) => `${keyOf(b, c)}  ${firstLine(c.title)}`
