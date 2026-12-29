import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core'
import { byPos, endPos, errText, firstLine, fmtTime, imgUrl, isAncestor, keyOf, removeProof, sb, statuses, store, type Activity, type Board, type Card, type Comment, type Member, type Patch, type Status } from './lib'
import { Avatar, CloseIcon, CommentIcon, Lozenge, Overlay, PairIcon, TypeIcon, Verb, cardLabel } from './bits'
import { Climb } from './Climb'
import { Detail, type Draft } from './Detail'
import { Compare } from './Compare'
import { Members } from './Members'
import { BoardForm } from './Account'
import { ImportCards } from './ImportCards'

type Ctx = { names: Map<string, string>; board: Board; kids: Map<string, Card[]>; notes: Map<string, number>; unread: Set<string>; folded: Set<string>; canEdit: boolean; over: string | null; open: (id: string, tab?: 'comments') => void; fold: (id: string) => void; compare: (id: string) => void; zoom: (src: string) => void }

function Kid({ k, x }: { k: Card; x: Ctx }) {
  const d = useDraggable({ id: k.id, disabled: !x.canEdit })
  return <div ref={d.setNodeRef} {...d.listeners} className={`kid${k.status === 'done' ? ' isdone' : ''}${d.isDragging ? ' dragging' : ''}`} role="button" tabIndex={0} onClick={e => { e.stopPropagation(); x.open(k.id) }} onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); x.open(k.id) } }}>
    <TypeIcon board={x.board} card={k} /><span className="key">{keyOf(x.board, k)}</span><span className="kt">{firstLine(k.title)}</span><Lozenge board={x.board} s={k.status} /></div>
}
function CardView({ c, x }: { c: Card; x: Ctx }) {
  const d = useDraggable({ id: c.id, disabled: !x.canEdit }), o = useDroppable({ id: `card:${c.id}` })
  const kids = x.kids.get(c.id) ?? [], done = kids.filter(k => k.status === 'done').length, open = !x.folded.has(c.id), n = x.notes.get(c.id) ?? 0
  const gi = x.board.groups.findIndex(g => g.id === c.group_id), both = c.before_img && c.after_img
  const stop = (f: () => void) => (e: { stopPropagation: () => void }) => { e.stopPropagation(); f() }
  const thumb = (v: string | null, alt: string, none: string) => v ? <button type="button" aria-label={both ? 'เทียบก่อน/หลัง' : `ดูภาพ${alt}เต็มจอ`} onClick={stop(() => (both ? x.compare(c.id) : x.zoom(imgUrl(v))))}><img src={imgUrl(v)} alt={alt} loading="lazy" draggable={false} /></button> : <div className="ph">{none}</div>
  return <article ref={el => { d.setNodeRef(el); o.setNodeRef(el) }} {...d.listeners} data-id={c.id} tabIndex={0} aria-label={cardLabel(x.board, c)} className={`card${d.isDragging ? ' dragging' : ''}${x.over === c.id ? ' nest-over' : ''}`}
    onClick={() => x.open(c.id)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) x.open(c.id) }}>
    <div className="c-title">{c.title}</div>
    {(c.before_img || c.after_img) && <div className="c-thumbs">{thumb(c.before_img, 'ก่อนแก้', 'ยังไม่มีภาพก่อน')}{thumb(c.after_img, 'หลังแก้', 'ยังไม่มีภาพหลัง')}</div>}
    {(gi >= 0 || c.area || c.from_label) && <div className="labels">{gi >= 0 && <span className={`epic ${gi % 2 ? 'nurse' : 'doctor'}`}>{x.board.groups[gi].name}</span>}{c.area && <span className="label">{c.area}</span>}{c.from_label && <span className="label">{c.from_label}</span>}</div>}
    {kids.length > 0 && <div className="c-kids"><div className="kids-h"><span>งานย่อย เสร็จ {done}/{kids.length}</span><button type="button" onClick={stop(() => x.fold(c.id))}>{open ? 'ซ่อน' : 'แสดง'}</button></div>
      <div className="kbar"><i style={{ width: `${(done / kids.length) * 100}%` }} /></div>{open && kids.map(k => <Kid key={k.id} k={k} x={x} />)}</div>}
    <div className="c-foot"><TypeIcon board={x.board} card={c} /><span className="key">{keyOf(x.board, c)}</span>{x.unread.has(c.id) && <span className="unread" title="มีการเปลี่ยนแปลงใหม่" />}<span className="c-sp" />
      {c.assignee && x.names.has(c.assignee) && <span className="who-is" title={`ผู้รับผิดชอบ ${x.names.get(c.assignee)}`}><Avatar id={c.assignee} name={x.names.get(c.assignee)!} /></span>}
      {both && <button type="button" className="meta-ico proof" title="มีหลักฐานก่อน/หลัง แตะเพื่อเทียบ" aria-label="เทียบก่อน/หลัง" onClick={stop(() => x.compare(c.id))}><PairIcon /></button>}
      {n > 0 && <button type="button" className="meta-ico" aria-label={`ความคิดเห็น ${n} รายการ`} onClick={stop(() => x.open(c.id, 'comments'))}><CommentIcon />{n}</button>}</div>
  </article>
}
function Column({ s, n, over, children }: { s: { id: Status; name: string }; n: number; over: boolean; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: `col:${s.id}` })
  return <section ref={setNodeRef} className={s.id === 'done' ? 'col done-col' : 'col'} data-s={s.id}><div className="col-head"><h2>{s.name}</h2>{s.id === 'done' && <svg className="ck" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 8.5 3.2 3.2L13 5" /></svg>}<span className="count">{n}</span></div>
    <div className={over ? 'list over' : 'list'}>{n ? children : <div className="empty">ไม่มีงาน</div>}</div></section>
}

export function BoardPage({ slug, uid, open }: { slug: string; uid: string | null; open: number | null }) {
  const [board, setBoard] = useState<Board | null | undefined>(undefined); const [cards, setCards] = useState<Card[]>([])
  const [comments, setComments] = useState<Comment[]>([]); const [activity, setActivity] = useState<Activity[]>([])
  const [people, setPeople] = useState<Member[]>([]), me = people.find(m => m.user_id === uid) ?? null // ดูผ่านลิงก์: ว่างเสมอ
  const [group, setGroup] = useState<string | null>(null); const [area, setArea] = useState(''); const [q, setQ] = useState('')
  const [view, setView] = useState<{ id: string | null; tab: 'all' | 'comments'; preset: Partial<Draft> } | null>(null)
  const [cmp, setCmp] = useState<string | null>(null); const [zoom, setZoom] = useState<string | null>(null); const [panel, setPanel] = useState<'members' | 'settings' | 'updates' | 'import' | null>(null)
  const [drag, setDrag] = useState<string | null>(null); const [over, setOver] = useState<string | null>(null); const [msg, setMsg] = useState('')
  const saving = useRef(new Map<string, number>()) // cards with a write in flight: live rows for them may be older than the screen
  const dragging = useRef(false), y = useRef(0), canEdit = me !== null, boardId = board?.id

  // "New since last visit" markers live in this browser only, as on the original board.
  const lk = (k: string) => `kb-${k}-${slug}`
  const [seen, setSeen] = useState(() => { const now = Date.now(); const v = { at: store.get(lk('seen'), now), base: store.get(lk('base'), now), cards: store.get<Record<string, number>>(lk('cards'), {}) }; store.set(lk('seen'), v.at); store.set(lk('base'), v.base); return v })
  const [prev, setPrev] = useState(seen.at); const [folded, setFolded] = useState(() => new Set(store.get<string[]>(lk('fold'), [])))
  useEffect(() => { store.set(lk('seen'), seen.at); store.set(lk('base'), seen.base); store.set(lk('cards'), seen.cards) }, [seen]) // eslint-disable-line
  useEffect(() => { store.set(lk('fold'), [...folded]) }, [folded]) // eslint-disable-line

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc('kb_view_board', { p_slug: slug })
    if (error) { setMsg(errText(error)); setBoard(b => b ?? null); return }
    if (dragging.current || saving.current.size) { setBoard(b => b ?? data?.board ?? null); return }
    setBoard(data?.board ?? null); setCards(data?.cards ?? [])
  }, [slug])
  const loadFeed = useCallback(async (id: string) => {
    const [c, a] = await Promise.all([sb.from('kb_comments').select('*').eq('board_id', id).order('created_at', { ascending: false }).limit(1000), sb.from('kb_activity').select('*').eq('board_id', id).order('at', { ascending: false }).limit(500)])
    if (c.data) setComments(c.data as Comment[]); if (a.data) setActivity(a.data as Activity[])
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => { document.title = board ? board.name : 'BMS Task Board' }, [board])
  const loadPeople = useCallback(async () => { if (!boardId || !uid) return; const { data } = await sb.from('kb_members').select('user_id,role,display_name').eq('board_id', boardId).order('created_at'); if (data) setPeople(data as Member[]) }, [boardId, uid])
  useEffect(() => { loadPeople() }, [loadPeople])
  // Members get live changes; link viewers refresh every 30 s while the tab is visible.
  useEffect(() => {
    if (!boardId) return
    const wake = () => { if (document.visibilityState === 'visible') { load(); if (canEdit) loadFeed(boardId) } }
    document.addEventListener('visibilitychange', wake)
    if (!canEdit) { const t = setInterval(wake, 30000); return () => { clearInterval(t); document.removeEventListener('visibilitychange', wake) } }
    const put = <T extends { id: string }>(set: (f: (l: T[]) => T[]) => void) => (p: { new: unknown }) => { const n = p.new as T; set(l => (l.some(r => r.id === n.id) ? l.map(r => (r.id === n.id ? { ...r, ...n } : r)) : [n, ...l])) }
    const cut = <T extends { id: string }>(set: (f: (l: T[]) => T[]) => void) => (p: { old: unknown }) => { const id = (p.old as T).id; set(l => l.filter(r => r.id !== id)) }
    const ch = sb.channel(`kb-${boardId}`), f = { schema: 'public', filter: `board_id=eq.${boardId}` } as const
    const wire = <T extends { id: string }>(table: string, set: (f: (l: T[]) => T[]) => void) => ch.on('postgres_changes', { event: 'INSERT', table, ...f }, put(set)).on('postgres_changes', { event: 'UPDATE', table, ...f }, put(set)).on('postgres_changes', { event: 'DELETE', schema: 'public', table }, cut(set))
    const putCard = (p: { new: unknown }) => { const n = p.new as Card; if (saving.current.has(n.id)) return; setCards(l => { const o = l.find(c => c.id === n.id); return !o ? [...l, n] : Date.parse(n.updated_at) < Date.parse(o.updated_at) ? l : l.map(c => (c.id === n.id ? n : c)) }) }
    ch.on('postgres_changes', { event: 'INSERT', table: 'kb_cards', ...f }, putCard).on('postgres_changes', { event: 'UPDATE', table: 'kb_cards', ...f }, putCard).on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'kb_cards' }, cut<Card>(setCards))
    wire<Comment>('kb_comments', setComments); wire<Activity>('kb_activity', setActivity)
    ch.subscribe(s => { if (s === 'SUBSCRIBED') { load(); loadFeed(boardId) } })
    return () => { sb.removeChannel(ch); document.removeEventListener('visibilitychange', wake) }
  }, [boardId, canEdit, load, loadFeed])
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 6000); return () => clearTimeout(t) }, [msg])
  useEffect(() => {
    const m = (e: MouseEvent) => { y.current = e.clientY }, t = (e: TouchEvent) => { y.current = e.touches[0]?.clientY ?? y.current }
    addEventListener('mousemove', m, true); addEventListener('touchmove', t, { capture: true, passive: true }); addEventListener('touchstart', t, { capture: true, passive: true })
    return () => { removeEventListener('mousemove', m, true); removeEventListener('touchmove', t, true); removeEventListener('touchstart', t, true) }
  }, [])

  const byId = useMemo(() => new Map(cards.map(c => [c.id, c])), [cards])
  const kids = useMemo(() => { const m = new Map<string, Card[]>(); [...cards].sort(byPos).forEach(c => { if (c.parent_id && byId.has(c.parent_id)) m.set(c.parent_id, [...(m.get(c.parent_id) ?? []), c]) }); return m }, [cards, byId])
  const notes = useMemo(() => { const m = new Map<string, number>(); comments.forEach(c => m.set(c.card_id, (m.get(c.card_id) ?? 0) + 1)); return m }, [comments])
  const areas = useMemo(() => [...new Set(cards.map(c => c.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th')), [cards])
  const unread = useMemo(() => new Set(activity.filter(a => a.by_user !== uid && Date.parse(a.at) > Math.max(seen.base, seen.cards[a.card_id] ?? 0)).map(a => a.card_id)), [activity, seen, uid])
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }))
  // Over a card = nest under it (never in the done column); anywhere else in a column = drop into the column.
  const detect: CollisionDetection = args => {
    const hits = pointerWithin(args), id = String(args.active.id), hit = hits.find(h => String(h.id).startsWith('card:')), t = hit && byId.get(String(hit.id).slice(5))
    if (hit && t && t.id !== id && t.status !== 'done' && !isAncestor(cards, id, t.id)) return [hit]
    // Short columns end above the pointer on a long board, so a column accepts drops anywhere along its width.
    const px = args.pointerCoordinates?.x ?? -1
    const lane = args.droppableContainers.find(d => { const r = args.droppableRects.get(d.id); return String(d.id).startsWith('col:') && r && px >= r.left && px <= r.right })
    return lane ? [{ id: lane.id }] : []
  }

  const openCard = (id: string, tab: 'all' | 'comments' = 'all') => { setPanel(null); setSeen(v => ({ ...v, cards: { ...v.cards, [id]: Date.now() } })); setView({ id, tab, preset: {} }) }
  // ลิงก์ที่ชี้การ์ด (#/b/บอร์ด/เลข): เปิดการ์ดครั้งเดียวเมื่อโหลดเสร็จ แล้วคืนลิงก์เป็นของบอร์ด
  const linked = useRef(open)
  useEffect(() => {
    const c = linked.current && cards.find(x => x.num === linked.current); if (!c) return
    linked.current = null; history.replaceState(null, '', `#/b/${slug}`); openCard(c.id)
  }, [cards]) // eslint-disable-line

  if (board === undefined) return <p className="loading">กำลังโหลดบอร์ด</p>
  if (!board) return <main className="gate"><div className="panel"><h1>เปิดบอร์ดนี้ไม่ได้</h1><p className="hint">{msg || 'ลิงก์อาจไม่ครบ หรือบอร์ดถูกลบไปแล้ว ขอลิงก์ใหม่จากคนที่ส่งมา'}</p><a className="btn subtle" href="#/">ไปหน้าแรก</a></div></main>

  const save = async (id: string, patch: Patch) => {
    const old = byId.get(id)
    const busy = saving.current, left = () => { const n = (busy.get(id) ?? 1) - 1; if (n) busy.set(id, n); else busy.delete(id); return n }
    setCards(cs => cs.map(c => (c.id === id ? { ...c, ...patch } : c))); busy.set(id, (busy.get(id) ?? 0) + 1)
    const { data, error } = await sb.from('kb_cards').update(patch).eq('id', id).select('*').maybeSingle()
    if (!left() && data) setCards(cs => cs.map(c => (c.id === id ? (data as Card) : c)))
    if (error || !data) { if (old) setCards(cs => cs.map(c => (c.id === id ? old : c))); throw error ?? new Error('งานนี้ถูกลบไปแล้ว หรือคุณไม่มีสิทธิ์แก้ไขแล้ว') }
    if (old) await removeProof(...(['before_img', 'after_img'] as const).map(k => (k in patch && patch[k] !== old[k] ? old[k] : null)))
  }
  const placed = (c: { id?: string; status: Status }, patch: Patch): Patch => {
    if ('parent_id' in patch) return { ...patch, position: endPos(cards.filter(x => (patch.parent_id ? x.parent_id === patch.parent_id : !x.parent_id && x.status === c.status) && x.id !== c.id)) }
    if (patch.status) return { ...patch, position: endPos(cards.filter(x => x.status === patch.status && !x.parent_id && x.id !== c.id)) }
    return patch
  }
  const drop = ({ active, over: o }: DragEndEvent) => {
    dragging.current = false; setDrag(null); setOver(null)
    const c = byId.get(String(active.id)); if (!c || !o) return
    const target = String(o.id), fail = (e: unknown) => setMsg(`ย้ายงานไม่สำเร็จ ${errText(e)}`)
    if (target.startsWith('card:')) { const id = target.slice(5); if (c.parent_id !== id) save(c.id, placed(c, { parent_id: id })).catch(fail); return }
    const s = target.slice(4) as Status
    const shown = [...document.querySelectorAll<HTMLElement>(`.col[data-s="${s}"] .list > .card`)].filter(el => el.dataset.id !== c.id)
    const above = shown.filter(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 < y.current })
    const peers = cards.filter(x => x.status === s && !(x.parent_id && byId.has(x.parent_id)) && x.id !== c.id).sort(byPos)
    const p = above.length ? byId.get(above[above.length - 1].dataset.id!) : undefined, n = peers[p ? peers.indexOf(p) + 1 : 0]
    const position = p && n ? (p.position + n.position) / 2 : p ? p.position + 1 : n ? n.position - 1 : 0
    const same = cards.filter(x => x.status === s && !(x.parent_id && byId.has(x.parent_id))).sort(byPos)
    if (c.status === s && !c.parent_id && same[same.indexOf(c) + 1] === n) return
    save(c.id, { status: s, position, ...(c.parent_id ? { parent_id: null } : {}) }).catch(fail)
  }
  const closeCard = () => { if (view?.id) { const id = view.id; setSeen(v => ({ ...v, cards: { ...v.cards, [id]: Date.now() } })) } setView(null) }
  const create = async (d: Draft) => {
    const { data, error } = await sb.from('kb_cards').insert({ ...d, board_id: board.id, position: d.parent_id ? endPos(kids.get(d.parent_id) ?? []) : endPos(cards.filter(c => c.status === d.status && !c.parent_id)) }).select().single()
    if (error) throw error
    setCards(cs => (cs.some(c => c.id === data.id) ? cs : [...cs, data as Card])); openCard(data.id)
  }
  const remove = async (c: Card) => {
    const { error } = await sb.from('kb_cards').delete().eq('id', c.id); if (error) throw error
    setView(null); setCards(cs => cs.filter(x => x.id !== c.id).map(x => (x.parent_id === c.id ? { ...x, parent_id: null } : x))); await removeProof(c.before_img, c.after_img)
  }

  const cols = statuses(board, cards), scope = cards.filter(c => (!group || c.group_id === group) && (!area || c.area === area)), needle = q.trim().toLowerCase()
  const match = (c: Card, n = 0): boolean => !needle || `${c.title}\n${keyOf(board, c)}\n${c.note}`.toLowerCase().includes(needle) || (n < 20 && (kids.get(c.id) ?? []).some(k => match(k, n + 1)))
  const top = scope.filter(c => !(c.parent_id && byId.has(c.parent_id)) && match(c)).sort(byPos), done = cards.filter(c => c.status === 'done').length
  const x: Ctx = { board, names: new Map(people.map(m => [m.user_id, m.display_name])), kids, notes, unread, folded, canEdit, over: over?.startsWith('card:') ? over.slice(5) : null, open: openCard, compare: setCmp, zoom: setZoom, fold: id => setFolded(f => { const n = new Set(f); if (!n.delete(id)) n.add(id); return n }) }
  const fresh = activity.filter(a => a.by_user !== uid && Date.parse(a.at) > seen.at).length
  const viewed = view?.id ? byId.get(view.id) ?? null : null, compared = cmp ? byId.get(cmp) : null
  return <>
    <header className="topnav"><div className="logo"><span className="logo-mark" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none"><path d="M8 1.5 14.5 8 8 14.5 1.5 8z" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /><path d="M8 5.5v5M5.5 8h5" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg></span>{board.name}</div><span className="nav-sp" />
      {me?.role === 'owner' && <><button type="button" className="btn link" onClick={() => setPanel('members')}>สมาชิก</button><button type="button" className="btn link" onClick={() => setPanel('settings')}>ตั้งค่า</button></>}
      {canEdit && <button type="button" className="icon-btn" title="การเปลี่ยนแปลงล่าสุด" aria-label={fresh ? `การเปลี่ยนแปลงล่าสุด ใหม่ ${fresh} รายการ` : 'การเปลี่ยนแปลงล่าสุด'} onClick={() => { if (panel === 'updates') return setPanel(null); setPrev(seen.at); setSeen(v => ({ ...v, at: Date.now() })); setPanel('updates') }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>{fresh > 0 && <span className="nbadge">{fresh > 99 ? '99+' : fresh}</span>}</button>}
      {me ? <a href="#/" title="โปรไฟล์ของฉัน" aria-label="โปรไฟล์ของฉัน"><Avatar id={uid} name={me.display_name} lg /></a> : !uid && <a className="btn subtle" href={`#/login/${slug}`}>เข้าสู่ระบบ</a>}</header>
    <main className="page">
      <div><nav className="crumbs" aria-label="breadcrumb">{uid ? <a href="#/">Projects</a> : <span>Projects</span>}<span aria-hidden="true">/</span><span>{board.name}</span><span aria-hidden="true">/</span><span>Board</span></nav><h1>บอร์ด {board.name}</h1>{board.description && <p className="sub">{board.description}</p>}</div>
      <Climb scope={scope} all={cards} filtered={!!group || !!area} cols={cols} />
      <div className="toolbar"><label className="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg><input type="search" placeholder="ค้นหาบนบอร์ด" aria-label="ค้นหาบนบอร์ด" value={q} onChange={e => setQ(e.target.value)} /></label>
        {board.groups.length > 0 && <><button type="button" className="fbtn" aria-pressed={!group} onClick={() => setGroup(null)}>ทั้งหมด</button>{board.groups.map(g => <button key={g.id} type="button" className="fbtn" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{g.name}</button>)}</>}
        {areas.length > 0 && <select className="fbtn" aria-label="กรองตามส่วน" value={area} onChange={e => setArea(e.target.value)}><option value="">ทุกส่วน</option>{areas.map(a => <option key={a}>{a}</option>)}</select>}
        <span className="tb-sp" /><span className="stats"><span>ทั้งหมด <b>{cards.length}</b></span><span>เสร็จ <b>{done}</b></span><span>เหลือ <b>{cards.length - done}</b></span></span>
        {canEdit && <button type="button" className="btn" onClick={() => setView({ id: null, tab: 'all', preset: {} })}>สร้างงาน</button>}</div>
      <p className="hint">{!canEdit ? 'ดูได้อย่างเดียว' : cards.length ? 'ทุกการย้าย แก้ไข และความคิดเห็นถูกบันทึก คนที่เปิดหน้านี้อยู่เห็นทันที' : 'ยังไม่มีงาน กด "สร้างงาน" เพื่อเพิ่มรายการแรก'}</p>
      <DndContext sensors={sensors} collisionDetection={detect} onDragStart={e => { dragging.current = true; setDrag(String(e.active.id)) }} onDragOver={e => setOver(e.over ? String(e.over.id) : null)} onDragEnd={drop} onDragCancel={() => { dragging.current = false; setDrag(null); setOver(null) }}>
        <div className="board-wrap"><div className="board">{cols.map(s => { const list = top.filter(c => c.status === s.id); return <Column key={s.id} s={s} n={list.length} over={over === `col:${s.id}`}>{list.map(c => <CardView key={c.id} c={c} x={x} />)}</Column> })}</div></div>
        <DragOverlay dropAnimation={null}>{drag && byId.has(drag) && <div className="card lift"><div className="c-title">{firstLine(byId.get(drag)!.title)}</div><div className="c-foot"><TypeIcon board={board} card={byId.get(drag)!} /><span className="key">{keyOf(board, byId.get(drag)!)}</span></div></div>}</DragOverlay>
      </DndContext>
    </main>
    {msg && <p className="toast" role="alert">{msg}</p>}
    {view && (!view.id || viewed) && <Detail key={view.id ?? `new-${view.preset.parent_id ?? ''}`} board={board} people={people} cards={cards} card={viewed} areas={areas} canEdit={canEdit} uid={uid} me={me?.display_name ?? ''} startTab={view.tab} comments={comments} activity={activity}
      preset={{ title: '', note: '', group_id: group ?? board.groups[0]?.id ?? null, area, status: 'todo', parent_id: null, assignee: null, ...view.preset }} onClose={closeCard} onOpen={openCard} onSave={p => save(viewed!.id, placed(viewed!, p))} onCreate={create} onDelete={() => remove(viewed!)}
      onNewChild={() => setView({ id: null, tab: 'all', preset: { parent_id: viewed!.id, group_id: viewed!.group_id, area: viewed!.area, status: viewed!.status === 'done' ? 'todo' : viewed!.status } })} onCompare={() => setCmp(viewed!.id)} onZoom={setZoom}
      onComment={async body => { const { data, error } = await sb.from('kb_comments').insert({ board_id: board.id, card_id: viewed!.id, body }).select().single(); if (error) throw error; setComments(l => (l.some(c => c.id === data.id) ? l : [data as Comment, ...l])) }}
      onEditComment={async (id, body) => { const { data, error } = await sb.from('kb_comments').update({ body }).eq('id', id).select().single(); if (error) throw error; setComments(l => l.map(c => (c.id === id ? (data as Comment) : c))) }}
      onDeleteComment={async id => { const { error } = await sb.from('kb_comments').delete().eq('id', id); if (error) throw error; setComments(l => l.filter(c => c.id !== id)) }} />}
    {compared?.before_img && compared.after_img && <Compare card={compared} label={cardLabel(board, compared)} onClose={() => setCmp(null)} />}
    {zoom && <Overlay className="lightbox" label="ภาพหลักฐาน" onClose={() => setZoom(null)}><img src={zoom} alt="ภาพหลักฐาน" onClick={() => setZoom(null)} /></Overlay>}
    {panel === 'updates' && <aside className="drawer" aria-label="การเปลี่ยนแปลงล่าสุด" onKeyDown={e => { if (e.key === 'Escape') setPanel(null) }}><div className="dr-head"><h2>การเปลี่ยนแปลงล่าสุด</h2><button type="button" className="btn link" onClick={() => { const now = Date.now(); setPrev(now); setSeen(v => ({ ...v, at: now, base: now })) }}>อ่านทั้งหมดแล้ว</button><button type="button" className="icon-btn" aria-label="ปิด" autoFocus onClick={() => setPanel(null)}><CloseIcon /></button></div>
      <div className="dr-list">{!activity.length && <p className="dr-empty">ยังไม่มีการเปลี่ยนแปลง เมื่อมีคนย้ายการ์ด แก้ไข หรือแสดงความคิดเห็น จะขึ้นที่นี่</p>}{[...activity].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 100).map(a => { const c = byId.get(a.card_id); return <button type="button" key={a.id} disabled={!c} className={a.by_user !== uid && Date.parse(a.at) > prev ? 'up new' : 'up'} onClick={() => openCard(a.card_id)}><Avatar id={a.by_user} name={a.by_name} lg /><span className="ub"><span><span className="who">{a.by_name || 'ไม่ทราบชื่อ'}</span> <Verb a={a} board={board} cards={cards} /></span><span className="ucard">{c && <span className="key">{keyOf(board, c)}</span>}{a.title}</span><span className="when">{fmtTime(a.at)}</span></span></button> })}</div></aside>}
    {panel === 'members' && uid && <Members board={board} uid={uid} onClose={() => { setPanel(null); loadPeople() }} />}
    {panel === 'import' && <ImportCards board={board} cards={cards} onClose={() => setPanel(null)} onDone={load} />}
    {panel === 'settings' && <BoardForm board={board} onImport={() => setPanel('import')} onClose={() => setPanel(null)} onSave={async v => { const { error } = await sb.from('kb_boards').update(v).eq('id', board.id); if (error) throw error; setBoard({ ...board, ...v }); setPanel(null) }} />}
  </>
}
