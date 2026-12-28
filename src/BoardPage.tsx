import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors, type DragEndEvent, type DragOverEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { STATUS, errText, imgUrl, removeProof, sb, type Board, type Card, type Member, type Status } from './lib'
import { CardSheet, type Draft } from './CardSheet'
import { Compare } from './Compare'
import { Members } from './Members'
import { BoardForm } from './Account'

type Cols = Record<Status, string[]>
const byPos = (a: Card, b: Card) => a.position - b.position || a.id.localeCompare(b.id)

function Face({ card, board, onCompare }: { card: Card; board: Board; onCompare?: () => void }) {
  const gi = board.groups.findIndex(g => g.id === card.group_id)
  const both = card.before_img && card.after_img
  return <>
    <div className="t">{card.title}</div>
    <div className="meta">{gi >= 0 && <span className={`tag g${gi % 6}`}>{board.groups[gi].name}</span>}{card.area && <span className="area">{card.area}</span>}{card.from_label && <span className="from">{card.from_label}</span>}</div>
    {(card.before_img || card.after_img) && <div className={both ? 'proof' : 'proof one'}>{([['before_img', 'ก่อน'], ['after_img', 'หลัง']] as const).map(([k, n]) => card[k] &&
      <figure key={k}><img src={imgUrl(card[k]!)} alt={n} loading="lazy" draggable={false} /><figcaption>{n}</figcaption></figure>)}</div>}
    {both && onCompare && <button type="button" className="mini cmp-open" onClick={e => { e.stopPropagation(); onCompare() }} onKeyDown={e => e.stopPropagation()}>เทียบก่อนและหลัง</button>}
  </>
}
function CardItem({ card, board, canEdit, onOpen, onCompare }: { card: Card; board: Board; canEdit: boolean; onOpen: () => void; onCompare: () => void }) {
  const s = useSortable({ id: card.id, disabled: !canEdit })
  return <article ref={s.setNodeRef} data-id={card.id} className={s.isDragging ? 'card dragging' : 'card'} style={{ transform: CSS.Translate.toString(s.transform), transition: s.transition }}
    {...s.attributes} {...s.listeners} role="button" tabIndex={0} aria-roledescription={canEdit ? 'การ์ดที่ลากได้' : undefined} onClick={onOpen}
    onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); onOpen() } else s.listeners?.onKeyDown?.(e) }}>
    <Face card={card} board={board} onCompare={onCompare} /></article>
}
function Column({ id, name, count, ids, children }: { id: Status; name: string; count: number; ids: string[]; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return <section className="col" data-s={id}><div className="col-head"><span className="dot" /><h2>{name}</h2><span className="count">{count}</span></div>
    <SortableContext id={id} items={ids} strategy={verticalListSortingStrategy}><div ref={setNodeRef} className={isOver ? 'list over' : 'list'}>{count ? children : <p className="empty">ไม่มีงาน</p>}</div></SortableContext></section>
}

export function BoardPage({ slug, uid }: { slug: string; uid: string | null }) {
  const [board, setBoard] = useState<Board | null | undefined>(undefined)
  const [cards, setCards] = useState<Card[]>([]); const [role, setRole] = useState<Member['role'] | null>(null)
  const [group, setGroup] = useState<string | null>(null); const [area, setArea] = useState('')
  const [open, setOpen] = useState<string | 'new' | null>(null); const [cmp, setCmp] = useState<string | null>(null)
  const [panel, setPanel] = useState<'members' | 'settings' | null>(null)
  const [drag, setDrag] = useState<{ id: string; cols: Cols } | null>(null)
  const [msg, setMsg] = useState(''); const dragging = useRef(false)
  const canEdit = role !== null

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc('kb_view_board', { p_slug: slug })
    if (error) { setMsg(errText(error)); setBoard(b => b ?? null); return }
    if (dragging.current) return
    setBoard(data?.board ?? null); setCards(data?.cards ?? [])
  }, [slug])
  useEffect(() => { load() }, [load])
  const boardId = board?.id
  useEffect(() => { document.title = board ? board.name : 'BMS Task Board' }, [board])
  useEffect(() => {
    if (!boardId || !uid) return
    sb.from('kb_members').select('role').eq('board_id', boardId).eq('user_id', uid).maybeSingle().then(({ data }) => setRole(data?.role ?? null))
  }, [boardId, uid])
  // Members get live changes; link viewers refresh every 30 s while the tab is visible.
  useEffect(() => {
    if (!boardId) return
    const wake = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', wake)
    if (!canEdit) { const t = setInterval(wake, 30000); return () => { clearInterval(t); document.removeEventListener('visibilitychange', wake) } }
    const ch = sb.channel(`kb-${boardId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kb_cards', filter: `board_id=eq.${boardId}` }, p => {
        if (p.eventType === 'DELETE') setCards(cs => cs.filter(c => c.id !== p.old.id))
        else { const n = p.new as Card; setCards(cs => cs.some(c => c.id === n.id) ? cs.map(c => (c.id === n.id && c.updated_at <= n.updated_at ? n : c)) : [...cs, n]) }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'kb_cards' }, p => setCards(cs => cs.filter(c => c.id !== p.old.id)))
      .subscribe(s => { if (s === 'SUBSCRIBED') load() })
    return () => { sb.removeChannel(ch); document.removeEventListener('visibilitychange', wake) }
  }, [boardId, canEdit, load])
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 6000); return () => clearTimeout(t) }, [msg])

  const byId = useMemo(() => new Map(cards.map(c => [c.id, c])), [cards])
  const areas = useMemo(() => [...new Set(cards.map(c => c.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th')), [cards])
  const base = useMemo(() => {
    const out: Cols = { todo: [], doing: [], review: [], done: [] }
    cards.filter(c => (!group || c.group_id === group) && (!area || c.area === area)).sort(byPos).forEach(c => out[c.status].push(c.id))
    return out
  }, [cards, group, area])
  const cols = drag?.cols ?? base
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }))
  const colOf = (cs: Cols, id: string) => (id in cs ? (id as Status) : STATUS.find(s => cs[s.id].includes(id))?.id)

  const write = async (id: string, patch: Partial<Card>) => {
    const old = byId.get(id)
    setCards(cs => cs.map(c => (c.id === id ? { ...c, ...patch } : c)))
    const { data, error } = await sb.from('kb_cards').update(patch).eq('id', id).select('updated_at').maybeSingle()
    if (error || !data) { if (old) setCards(cs => cs.map(c => (c.id === id ? old : c))); throw error ?? new Error('งานนี้ถูกลบไปแล้ว หรือคุณไม่มีสิทธิ์แก้ไขแล้ว') }
  }
  const onOver = ({ active, over }: DragOverEvent) => setDrag(d => {
    if (!d || !over) return d
    const from = colOf(d.cols, String(active.id)), to = colOf(d.cols, String(over.id))
    if (!from || !to || from === to) return d
    const list = d.cols[to]; let at = list.indexOf(String(over.id))
    if (at < 0) at = list.length
    else if (active.rect.current.translated && active.rect.current.translated.top > over.rect.top + over.rect.height / 2) at++
    return { ...d, cols: { ...d.cols, [from]: d.cols[from].filter(x => x !== active.id), [to]: [...list.slice(0, at), String(active.id), ...list.slice(at)] } }
  })
  const onEnd = ({ active, over }: DragEndEvent) => {
    const d = drag; dragging.current = false; setDrag(null)
    if (!d || !over) return
    const id = String(active.id), to = colOf(d.cols, id), card = byId.get(id)
    if (!to || !card) return
    let list = d.cols[to]; const oi = list.indexOf(String(over.id))
    if (oi >= 0) list = arrayMove(list, list.indexOf(id), oi)
    if (to === card.status && list.join() === base[to].join()) return
    const i = list.indexOf(id), prev = byId.get(list[i - 1]), next = byId.get(list[i + 1])
    const position = prev && next ? (prev.position + next.position) / 2 : prev ? prev.position + 1 : next ? next.position - 1 : 0
    write(id, { status: to, position }).catch(e => setMsg(`ย้ายงานไม่สำเร็จ ${errText(e)}`))
  }
  const endOf = (s: Status) => Math.max(-1, ...cards.filter(c => c.status === s).map(c => c.position)) + 1
  const saveCard = async (d: Draft) => {
    const row = { title: d.title, group_id: d.group_id, area: d.area, status: d.status, note: d.note, before_img: d.before_img, after_img: d.after_img }
    if (open === 'new') {
      const { data, error } = await sb.from('kb_cards').insert({ ...row, board_id: board!.id, position: endOf(d.status) }).select().single()
      if (error) throw error
      setCards(cs => (cs.some(c => c.id === data.id) ? cs : [...cs, data as Card]))
    } else {
      const old = byId.get(open!)
      await write(open!, old && old.status !== d.status ? { ...row, position: endOf(d.status) } : row)
      if (old) await removeProof(old.before_img !== d.before_img ? old.before_img : null, old.after_img !== d.after_img ? old.after_img : null)
    }
    setOpen(null)
  }
  const deleteCard = async () => {
    const c = byId.get(open!)!
    const { error } = await sb.from('kb_cards').delete().eq('id', c.id)
    if (error) throw error
    await removeProof(c.before_img, c.after_img)
    setCards(cs => cs.filter(x => x.id !== c.id)); setOpen(null)
  }

  if (board === undefined) return <p className="loading">กำลังโหลดบอร์ด</p>
  if (!board) return <main className="gate"><div className="panel"><h1>เปิดบอร์ดนี้ไม่ได้</h1><p className="hint">{msg || 'ลิงก์อาจไม่ครบ หรือบอร์ดถูกลบไปแล้ว ขอลิงก์ใหม่จากคนที่ส่งมา'}</p><a className="btn ghost" href="#/">ไปหน้าแรก</a></div></main>
  const done = cards.filter(c => c.status === 'done').length
  const opened = open && open !== 'new' ? byId.get(open) ?? null : null
  const compared = cmp ? byId.get(cmp) : null
  return (
    <main className="wrap">
      <header><div>{uid && <a className="crumb" href="#/">บอร์ดของฉัน</a>}<h1>{board.name}</h1>{board.description && <p className="sub">{board.description}</p>}</div>
        <div className="stats"><span>ทั้งหมด <b>{cards.length}</b></span><span>เสร็จ <b>{done}</b></span><span>เหลือ <b>{cards.length - done}</b></span></div></header>
      <div className="bar">
        {board.groups.length > 0 && <><button className="chip" aria-pressed={!group} onClick={() => setGroup(null)}>ทั้งหมด</button>
          {board.groups.map(g => <button key={g.id} className="chip" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{g.name}</button>)}</>}
        {areas.length > 0 && <select className="chip" aria-label="กรองตามส่วน" value={area} onChange={e => setArea(e.target.value)}><option value="">ทุกส่วน</option>{areas.map(a => <option key={a}>{a}</option>)}</select>}
        <span className="spacer" />
        {role === 'owner' && <><button className="btn ghost" onClick={() => setPanel('settings')}>ตั้งค่า</button><button className="btn ghost" onClick={() => setPanel('members')}>สมาชิก</button></>}
        {canEdit && <button className="btn" onClick={() => setOpen('new')}>เพิ่มงาน</button>}
        {!uid && <a className="btn ghost" href={`#/login/${slug}`}>เข้าสู่ระบบเพื่อแก้ไข</a>}
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={e => { dragging.current = true; setDrag({ id: String(e.active.id), cols: base }) }} onDragOver={onOver} onDragEnd={onEnd} onDragCancel={() => { dragging.current = false; setDrag(null) }}>
        <div className="board">{STATUS.map(s => <Column key={s.id} id={s.id} name={s.name} count={cols[s.id].length} ids={cols[s.id]}>
          {cols[s.id].map(id => { const c = byId.get(id); return c && <CardItem key={id} card={c} board={board} canEdit={canEdit} onOpen={() => setOpen(id)} onCompare={() => setCmp(id)} /> })}</Column>)}</div>
        <DragOverlay>{drag && byId.get(drag.id) && <article className="card lift"><Face card={byId.get(drag.id)!} board={board} /></article>}</DragOverlay>
      </DndContext>
      {msg && <p className="toast" role="alert">{msg}</p>}
      {open && (open === 'new' || opened) && <CardSheet key={open} board={board} card={opened} areas={areas} canEdit={canEdit} startGroup={group} onClose={() => setOpen(null)} onSave={saveCard} onDelete={deleteCard} onCompare={() => { setCmp(open); setOpen(null) }} />}
      {compared?.before_img && compared.after_img && <Compare card={compared} onClose={() => setCmp(null)} />}
      {panel === 'members' && uid && <Members board={board} uid={uid} onClose={() => setPanel(null)} />}
      {panel === 'settings' && <BoardForm board={board} onClose={() => setPanel(null)} onSave={async v => {
        const { error } = await sb.from('kb_boards').update(v).eq('id', board.id)
        if (error) throw error
        setBoard({ ...board, ...v }); setPanel(null)
      }} />}
    </main>
  )
}
