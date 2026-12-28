import { useRef, useState, type FormEvent } from 'react'
import { STATUS, imgUrl, uploadProof, errText, type Board, type Card, type Status } from './lib'
import { Confirm, Dialog } from './Dialog'

export type Draft = Pick<Card, 'title' | 'group_id' | 'area' | 'status' | 'note' | 'before_img' | 'after_img'>
type Slot = 'before_img' | 'after_img'
const SLOTS: [Slot, string][] = [['before_img', 'ภาพก่อนแก้'], ['after_img', 'ภาพหลังแก้']]

export function CardSheet({ board, card, areas, canEdit, startGroup, onClose, onSave, onDelete, onCompare }: {
  board: Board; card: Card | null; areas: string[]; canEdit: boolean; startGroup: string | null
  onClose: () => void; onSave: (d: Draft) => Promise<void>; onDelete: () => Promise<void>; onCompare: () => void
}) {
  const [d, setD] = useState<Draft>(card ?? { title: '', group_id: startGroup ?? board.groups[0]?.id ?? null, area: '', status: 'todo', note: '', before_img: null, after_img: null })
  const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [asking, setAsking] = useState(false)
  const file = useRef<HTMLInputElement>(null); const slot = useRef<Slot>('before_img')
  const set = (p: Partial<Draft>) => setD(x => ({ ...x, ...p }))
  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label); setErr('')
    try { await f() } catch (e) { setErr(errText(e)) } finally { setBusy('') }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); if (d.title.trim()) run('save', () => onSave({ ...d, title: d.title.trim(), area: d.area.trim(), note: d.note.trim() })) }
  return (
    <Dialog title={!card ? 'เพิ่มงาน' : canEdit ? 'แก้ไขงาน' : 'รายละเอียดงาน'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>งาน<textarea required maxLength={1000} readOnly={!canEdit} value={d.title} onChange={e => set({ title: e.target.value })} /></label>
        <div className="row2">
          {board.groups.length > 0 && <label>กลุ่ม<select disabled={!canEdit} value={d.group_id ?? ''} onChange={e => set({ group_id: e.target.value || null })}>
            <option value="">ไม่ระบุ</option>{board.groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
          <label>สถานะ<select disabled={!canEdit} value={d.status} onChange={e => set({ status: e.target.value as Status })}>{STATUS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        </div>
        <label>ส่วน<input list="areas" readOnly={!canEdit} maxLength={80} placeholder={canEdit ? 'เช่น วาดภาพ, หัตถการ' : ''} value={d.area} onChange={e => set({ area: e.target.value })} /></label>
        <datalist id="areas">{areas.map(a => <option key={a} value={a} />)}</datalist>
        <label>หมายเหตุ<textarea readOnly={!canEdit} maxLength={8000} rows={4} value={d.note} onChange={e => set({ note: e.target.value })} /></label>
        <div className="row2 keep">{SLOTS.map(([k, name]) => <div className="slot" key={k}>
          <div className="slot-head"><span>{name}</span>{canEdit && <span>
            <button type="button" className="mini" disabled={!!busy} onClick={() => { slot.current = k; file.current!.value = ''; file.current!.click() }}>{busy === k ? 'กำลังอัปโหลด' : d[k] ? 'เปลี่ยน' : 'อัปโหลด'}</button>
            {d[k] && <button type="button" className="mini del" disabled={!!busy} onClick={() => set({ [k]: null })}>เอาออก</button>}</span>}</div>
          <div className={d[k] ? 'pic has' : 'pic'}>{d[k] ? <a href={imgUrl(d[k]!)} target="_blank" rel="noreferrer"><img src={imgUrl(d[k]!)} alt={name} /></a> : 'ยังไม่มีภาพ'}</div></div>)}</div>
        <input ref={file} type="file" accept="image/*" hidden onChange={e => {
          const f = e.target.files?.[0], k = slot.current
          if (f) run(k, async () => { const p = await uploadProof(board.id, f); set({ [k]: p }) })
        }} />
        {card?.before_img && card.after_img && <button type="button" className="btn ghost" onClick={onCompare}>เทียบก่อนและหลังแก้</button>}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="actions">
          {card && canEdit && <button type="button" className="btn danger left" disabled={!!busy} onClick={() => setAsking(true)}>ลบ</button>}
          <button type="button" className="btn ghost" onClick={onClose}>{canEdit ? 'ยกเลิก' : 'ปิด'}</button>
          {canEdit && <button className="btn" disabled={!!busy}>{card ? 'บันทึก' : 'เพิ่มงาน'}</button>}
        </div>
      </form>
      {asking && <Confirm title="ลบงานนี้ไหม" text="งานและภาพก่อนหลังจะถูกลบถาวร กู้คืนไม่ได้" action="ลบงาน" onNo={() => setAsking(false)} onYes={() => { setAsking(false); run('del', onDelete) }} />}
    </Dialog>
  )
}
