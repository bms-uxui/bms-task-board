import type { Card } from './lib'

export type Task = Pick<Card, 'id' | 'board_id' | 'num' | 'title' | 'status' | 'position' | 'assignee' | 'group_id' | 'area' | 'before_img' | 'after_img'>
export type Done = { card_id: string; at: string }
export const n0 = (n: number) => n.toLocaleString('th-TH')

/** ตัวเลขทุกสถานะ แถบด้านบนคือสัดส่วนของงานทั้งหมด (หน้าที่เปิดจากลิงก์แชร์) */
export function Sum(p: Record<'doing' | 'todo' | 'checking' | 'done', number>) {
  const list = [['กำลังทำ', p.doing, 'doing'], ['ต้องทำ', p.todo, 'todo'], ['รอตรวจ', p.checking, 'check'], ['เสร็จแล้ว', p.done, 'done']] as const, all = p.doing + p.todo + p.checking + p.done
  return <section className="sum" aria-label="งานทั้งหมด">
    {all > 0 && <div className="split" aria-hidden="true">{list.map(([n, v, c]) => v > 0 && <i key={n} style={{ flexGrow: v, background: `var(--s-${c})` }} />)}</div>}
    <dl>{list.map(([n, v, c]) => <div key={n}><dt><i style={{ background: `var(--s-${c})` }} />{n}</dt><dd>{n0(v)} <small>งาน{c === 'done' && all > 0 ? ` คิดเป็น ${Math.floor(v / all * 100)}%` : ''}</small></dd></div>)}</dl>
  </section>
}

/** เวลาที่การ์ดย้ายไปเสร็จแล้วครั้งล่าสุด */
export function lastDone(events: Done[]) {
  const out = new Map<string, number>()
  for (const e of events) out.set(e.card_id, Math.max(out.get(e.card_id) ?? 0, Date.parse(e.at)))
  return out
}
