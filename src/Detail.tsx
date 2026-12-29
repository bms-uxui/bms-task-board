import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react'
import { LZ, byPos, errText, firstLine, fmtTime, imgUrl, isAncestor, keyOf, statuses, uploadProof, type Activity, type Board, type Card, type Comment, type Member, type Patch, type Status } from './lib'
import { Avatar, CloseIcon, Diff, Lozenge, Overlay, TypeIcon, Verb } from './bits'

export type Draft = Pick<Card, 'title' | 'note' | 'group_id' | 'area' | 'status' | 'parent_id' | 'assignee'>
type Tab = 'all' | 'comments' | 'history'
type Slot = 'before_img' | 'after_img'
const SLOTS: [Slot, string][] = [['before_img', 'ภาพก่อนแก้'], ['after_img', 'ภาพหลังแก้']]

// Local text while typing, saved on blur, follows live changes when not focused.
function useField(value: string, commit: (v: string) => void) {
  const [v, setV] = useState(value); const on = useRef(false)
  useEffect(() => { if (!on.current) setV(value) }, [value])
  return { value: v, onFocus: () => { on.current = true }, onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV(e.target.value), onBlur: () => { on.current = false; const t = v.trim(); if (t !== value) commit(t); else setV(value) } }
}

export function Detail(p: {
  board: Board; people: Member[]; cards: Card[]; card: Card | null; preset: Draft; areas: string[]; canEdit: boolean; uid: string | null; me: string; startTab: Tab
  comments: Comment[]; activity: Activity[]
  onClose: () => void; onOpen: (id: string) => void; onSave: (patch: Patch) => Promise<void>; onCreate: (d: Draft) => Promise<void>; onDelete: () => Promise<void>
  onNewChild: () => void; onCompare: () => void; onZoom: (src: string) => void
  onComment: (body: string) => Promise<void>; onEditComment: (id: string, body: string) => Promise<void>; onDeleteComment: (id: string) => Promise<void>
}) {
  const { board, cards, card, canEdit } = p
  const [draft, setDraft] = useState<Draft>(p.preset); const [err, setErr] = useState(''); const [busy, setBusy] = useState(''); const [arm, setArm] = useState(false)
  const cur = card ?? draft, owner = p.people.find(m => m.role === 'owner')?.user_id ?? ''
  const run = async (what: string, f: () => Promise<unknown>) => { setBusy(what); setErr(''); try { await f() } catch (e) { setErr(errText(e)) } finally { setBusy('') } }
  const set = (patch: Patch) => { if (card) run('', () => p.onSave(patch)); else setDraft(d => ({ ...d, ...patch } as Draft)) }
  const title = useField(cur.title, v => { if (v || !card) set({ title: v }) }), note = useField(cur.note, v => set({ note: v })), area = useField(cur.area, v => set({ area: v }))
  const tRef = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null), slot = useRef<Slot>('before_img')
  useLayoutEffect(() => { const t = tRef.current!; t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px` }, [title.value])
  useEffect(() => { if (!card) tRef.current?.focus() }, [card])
  const kids = card ? cards.filter(c => c.parent_id === card.id).sort(byPos) : [], done = kids.filter(k => k.status === 'done').length
  const parent = cards.find(c => c.id === cur.parent_id), cols = statuses(board, cards), order = cols.map(s => s.id)
  const parents = cards.filter(x => x.id !== card?.id && !x.parent_id && (x.status !== 'done' || x.id === cur.parent_id) && !(card && isAncestor(cards, card.id, x.id)))
  if (parent && !parents.includes(parent)) parents.push(parent)
  parents.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || byPos(a, b))
  return (
    <Overlay className="blanket" label={card ? keyOf(board, card) : 'งานใหม่'} onClose={p.onClose}><div className="modal">
      <div className="m-top"><div className="m-crumb">
        {parent && <><TypeIcon board={board} card={parent} /><button type="button" title={firstLine(parent.title)} onClick={() => p.onOpen(parent.id)}>{keyOf(board, parent)}</button><span aria-hidden="true">/</span></>}
        {card ? <><TypeIcon board={board} card={card} /><span className="cur">{keyOf(board, card)}</span></> : <span className="cur">งานใหม่</span>}</div>
        <button type="button" className="icon-btn x-btn" aria-label="ปิด" onClick={p.onClose}><CloseIcon /></button></div>
      <div className="m-body"><div className="m-main">
        <textarea ref={tRef} className="d-title" rows={1} maxLength={1000} placeholder="ชื่องาน" aria-label="ชื่องาน" disabled={!canEdit} {...title}
          onBlur={() => { title.onBlur(); if (card && !title.value.trim()) tRef.current!.value = card.title }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur() } }} />
        <div className="sec"><div className="sec-h"><h3>รายละเอียด</h3></div>
          <textarea className="d-note" maxLength={8000} aria-label="รายละเอียด" disabled={!canEdit} placeholder={canEdit ? 'เพิ่มรายละเอียด เช่น ไฟล์ที่แก้ หรือสิ่งที่ต้องตรวจ' : 'ไม่มีรายละเอียด'} {...note} /></div>
        {card && (kids.length > 0 || canEdit) && <div className="sec"><div className="sec-h"><h3>งานย่อย</h3>{kids.length > 0 && <span className="n">เสร็จ {done} จาก {kids.length}</span>}
          {canEdit && <button type="button" className="mini" onClick={p.onNewChild}>+ สร้างงานย่อย</button>}</div>
          {kids.length > 0 && <><div className="kbar"><i style={{ width: `${(done / kids.length) * 100}%` }} /></div>
            <ul className="child-list">{kids.map(k => <li key={k.id}><button type="button" className="child-row" onClick={() => p.onOpen(k.id)}><TypeIcon board={board} card={k} /><span className="key">{keyOf(board, k)}</span><span className="kt">{firstLine(k.title)}</span><Lozenge board={board} s={k.status} /></button></li>)}</ul></>}</div>}
        {card && (canEdit || card.before_img || card.after_img) && <div className="sec"><div className="sec-h"><h3>หลักฐานก่อน/หลังแก้</h3>{card.before_img && card.after_img && <button type="button" className="btn subtle" onClick={p.onCompare}>เทียบก่อน/หลัง</button>}</div>
          <div className="slots">{SLOTS.map(([k, n]) => <div className="slot" key={k}><div className="head"><span>{n}</span>{canEdit && <span>
            <button type="button" className="mini" disabled={!!busy} onClick={() => { slot.current = k; file.current!.value = ''; file.current!.click() }}>{busy === k ? 'กำลังอัปโหลด' : card[k] ? 'เปลี่ยน' : 'อัปโหลด'}</button>
            {card[k] && <button type="button" className="mini del" disabled={!!busy} onClick={() => run(k, () => p.onSave({ [k]: null }))}>เอาออก</button>}</span>}</div>
            <div className={card[k] ? 'pic has' : 'pic'}>{card[k] ? <button type="button" aria-label={`ดู${n}เต็มจอ`} onClick={() => p.onZoom(imgUrl(card[k]!))}><img src={imgUrl(card[k]!)} alt={n} /></button> : 'ยังไม่มีภาพ'}</div></div>)}</div>
          <input ref={file} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0], k = slot.current; if (f) run(k, async () => p.onSave({ [k]: await uploadProof(board.id, f) })) }} /></div>}
        {err && <p className="err" role="alert">{err}</p>}
        {card && (canEdit ? <Feed {...p} card={card} /> : <p className="side-note">ความคิดเห็นและประวัติเห็นเฉพาะสมาชิกของบอร์ด</p>)}
      </div>
      <aside className="m-side">
        <select className={`status-sel lz-${LZ[cur.status]}`} aria-label="สถานะ" disabled={!canEdit} value={cur.status} onChange={e => set({ status: e.target.value as Status })}>{cols.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <div className="details"><h3>ข้อมูลงาน</h3>
          {p.people.length > 0 && <label className="drow"><span>ผู้รับผิดชอบ</span><select value={cur.assignee ?? owner} onChange={e => set({ assignee: e.target.value === owner ? null : e.target.value })}>{p.people.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>}
          {board.groups.length > 0 && <label className="drow"><span>ฝั่ง</span><select disabled={!canEdit} value={cur.group_id ?? ''} onChange={e => set({ group_id: e.target.value || null })}>{!cur.group_id && <option value="">ไม่ระบุ</option>}{board.groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
          <label className="drow"><span>ส่วน</span><input list="areaList" maxLength={80} placeholder="ไม่มี" disabled={!canEdit} {...area} /></label><datalist id="areaList">{p.areas.map(a => <option key={a} value={a} />)}</datalist>
          <label className="drow"><span>งานแม่</span><select disabled={!canEdit} value={cur.parent_id ?? ''} onChange={e => set({ parent_id: e.target.value || null })}><option value="">ไม่มี (งานหลัก)</option>{parents.map(x => <option key={x.id} value={x.id}>{keyOf(board, x)} {firstLine(x.title).slice(0, 60)}</option>)}</select></label>
          {card?.from_label && <div className="drow"><span>ที่มา</span><div className="ro">{card.from_label}</div></div>}</div>
        <div className="side-foot">{!card ? <><button type="button" className="btn" disabled={!!busy} onClick={() => { if (!title.value.trim()) { setErr('ใส่ชื่องานก่อนกดสร้าง'); tRef.current?.focus(); return } run('new', () => p.onCreate({ ...draft, title: title.value.trim(), note: note.value.trim(), area: area.value.trim() })) }}>สร้าง</button><button type="button" className="btn link" onClick={p.onClose}>ยกเลิก</button></>
          : !canEdit ? <span className="side-note">ดูได้อย่างเดียว</span>
          : arm ? <><button type="button" className="btn danger" disabled={!!busy} onClick={() => run('del', p.onDelete)}>ยืนยันลบงานนี้</button><button type="button" className="btn link" onClick={() => setArm(false)}>ไม่ลบ</button></>
          : <><button type="button" className="btn subtle" onClick={() => setArm(true)}>ลบงาน</button><span className="side-note">แก้แล้วบันทึกเองทันที</span></>}</div>
      </aside></div></div></Overlay>
  )
}

function Feed({ board, cards, card, uid, me, startTab, comments, activity, onComment, onEditComment, onDeleteComment }: Parameters<typeof Detail>[0] & { card: Card }) {
  const [tab, setTab] = useState<Tab>(startTab); const [text, setText] = useState(''); const [focus, setFocus] = useState(false)
  const [edit, setEdit] = useState<{ id: string; body: string } | null>(null); const [del, setDel] = useState<string | null>(null); const [err, setErr] = useState('')
  const mine = comments.filter(c => c.card_id === card.id)
  const items = [...(tab !== 'history' ? mine.map(c => ({ at: c.created_at, c, a: null })) : []), ...(tab !== 'comments' ? activity.filter(a => a.card_id === card.id && a.kind !== 'comment').map(a => ({ at: a.at, a, c: null })) : [])].sort((x, y) => Date.parse(y.at) - Date.parse(x.at))
  const run = async (f: () => Promise<void>) => { setErr(''); try { await f(); return true } catch (e) { setErr(errText(e)); return false } }
  const send = async () => { const t = text.trim(); if (!t) return; setText(''); if (!(await run(() => onComment(t)))) setText(t) }
  return (
    <div className="sec"><div className="sec-h"><h3>กิจกรรม</h3></div>
      <div className="tabs" role="tablist" aria-label="แสดงกิจกรรม">{([['all', 'ทั้งหมด'], ['comments', mine.length ? `ความคิดเห็น (${mine.length})` : 'ความคิดเห็น'], ['history', 'ประวัติ']] as [Tab, string][]).map(([k, n]) => <button key={k} type="button" className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
      {tab !== 'history' && <div className="composer"><Avatar id={uid} name={me} lg /><div className="box">
        <textarea placeholder="เพิ่มความคิดเห็น" aria-label="เพิ่มความคิดเห็น" maxLength={4000} value={text} onChange={e => setText(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() } }} />
        {(focus || text.trim()) && <div className="acts"><button type="button" className="btn" onClick={send}>บันทึก</button><button type="button" className="btn link" onClick={() => setText('')}>ยกเลิก</button><span className="side-note">กด Ctrl หรือ ⌘ + Enter เพื่อบันทึก</span></div>}</div></div>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="act-list">{!items.length && <p className="side-note">{tab === 'comments' ? 'ยังไม่มีความคิดเห็น' : tab === 'history' ? 'ยังไม่มีประวัติการเปลี่ยนแปลง' : 'ยังไม่มีกิจกรรม'}</p>}
        {items.map(({ a, c }) => a ? <div className="hi" key={a.id}><Avatar id={a.by_user} name={a.by_name} lg /><div className="hi-b"><div><span className="who">{a.by_name || 'ไม่ทราบชื่อ'}</span> <Verb a={a} board={board} cards={cards} /></div><span className="when">{fmtTime(a.at)}</span><Diff a={a} /></div></div>
          : <div className="cm" key={c!.id}><Avatar id={c!.author} name={c!.author_name} lg /><div className="cm-b"><div className="cm-h"><span className="who">{c!.author_name || 'ไม่ทราบชื่อ'}</span><span className="when">{fmtTime(c!.created_at)}{c!.edited_at ? ' (แก้ไขแล้ว)' : ''}</span></div>
            {edit?.id === c!.id ? <><textarea aria-label="แก้ความคิดเห็น" autoFocus value={edit.body} onChange={e => setEdit({ id: c!.id, body: e.target.value })} /><div className="acts"><button type="button" className="btn" onClick={async () => { const t = edit.body.trim(); if (t && (await run(() => onEditComment(c!.id, t)))) setEdit(null) }}>บันทึก</button><button type="button" className="btn link" onClick={() => setEdit(null)}>ยกเลิก</button></div></>
              : <><div className="cm-t">{c!.body}</div>{c!.author === uid && (del === c!.id
                ? <div className="cm-a"><span className="when">ลบความคิดเห็นนี้?</span><button type="button" className="yes" onClick={() => run(() => onDeleteComment(c!.id))}>ลบ</button><button type="button" onClick={() => setDel(null)}>ไม่ลบ</button></div>
                : <div className="cm-a"><button type="button" onClick={() => setEdit({ id: c!.id, body: c!.body })}>แก้ไข</button><button type="button" onClick={() => setDel(c!.id)}>ลบ</button></div>)}</>}</div></div>)}</div></div>
  )
}
