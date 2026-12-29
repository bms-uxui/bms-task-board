import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { LZ, firstLine, keyOf, statuses, type Activity, type Board, type Card, type Status } from './lib'

export const TypeIcon = ({ board, card }: { board: Board; card: Card }) => board.groups.findIndex(g => g.id === card.group_id) % 2 === 1
  ? <svg className="tico" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="3" fill="var(--ico-story)" /><path d="M5.5 4h5v8L8 10.2 5.5 12z" fill="#fff" /></svg>
  : <svg className="tico" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="3" fill="var(--ico-task)" /><path d="m4.5 8.2 2.3 2.3 4.7-4.9" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
export const CommentIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
export const PairIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="8" height="14" rx="1.5" /><rect x="13" y="5" width="8" height="14" rx="1.5" /></svg>
export const CloseIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
export const Lozenge = ({ board, s }: { board: Board; s: string | null }) => <span className={`lz lz-${LZ[s as Status] ?? 'grey'}`}>{statuses(board).find(x => x.id === s)?.name ?? (s === 'qa' ? 'ตรวจสอบ' : s ?? '-')}</span>
/** บัญชีที่ Claude ใช้ทำงานบนบอร์ด แสดงเป็นรูป Claude ทุกที่ ดูจากรหัสบัญชี ไม่ใช่ชื่อ */
export const CLAUDE = '761cb0f0-539b-443e-be8f-1dd88b1f8bb6'
export const ClaudeMark = () => <svg className="claude" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z" /></svg>
export const Avatar = ({ name, id, lg }: { name: string; id?: string | null; lg?: boolean }) => id === CLAUDE ? <span className={lg ? 'av txt lg bot' : 'av txt bot'} aria-hidden="true"><ClaudeMark /></span> : <span className={lg ? 'av txt lg' : 'av txt'} aria-hidden="true">{(name.match(/[ก-ฮA-Za-z0-9]/)?.[0] ?? '?').toUpperCase()}</span>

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
