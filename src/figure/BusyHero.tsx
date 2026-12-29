import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Figure } from './engine'
import { LOOK, type Look } from './look'
import { Wardrobe, hairSet, shotList } from './Wardrobe'
import './hero.css'

export const MOOD = ['ว่างอยู่ พักก่อนได้', 'ทำไปเรื่อย ๆ สบาย ๆ', 'เริ่มเร่งมือแล้ว', 'งานล้นมือแล้ว']

export type Profile = { look: Look; name: string; position: string }
/** หัวหน้าโปรไฟล์: ชื่อ ตำแหน่ง จำนวนงานในมือ กับตัวละครที่ยุ่งตามจำนวนนั้น */
export function BusyHero({ count: known, name, position, look: saved = LOOK, art, onSave, onShare, onReady }: { count: number | null; name: string; position: string; look?: Look; /** รูปแทนตัวละคร ตัวละครยังโหลดแต่ซ่อนและไม่ขยับ เพราะใช้วาดรูปเพื่อนร่วมทีม */ art?: ReactNode; onSave?: (v: Profile) => Promise<void>; onShare?: () => void; onReady?: (f: Figure | null) => void }) {
  const count = known ?? 0, ready = known !== null
  const [draft, setDraft] = useState<Look | null>(null), [who, setWho] = useState({ name, position }) // draft มีค่า = กำลังแก้โปรไฟล์
  const [pics, setPics] = useState<Record<string, string>>({}), [tab, setTab] = useState(0), [up, setUp] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const editing = draft !== null, look = draft ?? saved
  const host = useRef<HTMLDivElement>(null), fig = useRef<Figure | null>(null), opener = useRef<HTMLButtonElement>(null)
  const now = useRef({ count, look, editing }); now.current = { count, look, editing }
  useEffect(() => {
    if (!ready) return
    let off = false
    // three.js ก้อนใหญ่ โหลดแยกหลังหน้าแรกขึ้นแล้ว
    import('./engine').then(({ createFigure }) => {
      if (off || !host.current) return
      fig.current = createFigure(host.current, {
        count: now.current.count, look: now.current.look, still: !!art || matchMedia('(prefers-reduced-motion: reduce)').matches,
        // จอกว้าง: ตัวอยู่ขวา โต๊ะยาวไปใต้ข้อความ จอแคบ: ข้อความอยู่บน ตัวอยู่ล่าง ตอนแต่งตัว: จอกว้างเห็นเต็มตัว จอแคบเห็นครึ่งตัว
        frame: (w, h) => {
          const wide = w > 640
          if (now.current.editing) { const full = h > 420, size = full ? Math.min(w * 1.5, h * 0.69) : Math.min(w * 1.12, h * 1.35); return { size, left: w / 2 - size * 0.4, top: full ? (h - size * 1.285) / 2 - size * 0.045 : -size * 0.02 } }
          const size = wide ? h * 0.95 : Math.min(w, h - 168); return { size, left: wide ? w - size * Math.min(1.26, 0.72 + w / h * 0.2) : (w - size) * 0.6, top: h - size }
        },
      })
      setUp(true); onReady?.(fig.current)
      if (import.meta.env.DEV) (window as unknown as { fig: Figure }).fig = fig.current
    }).catch(() => { /* เครื่องไม่รองรับ WebGL: เหลือข้อความกับพื้นหลัง */ })
    return () => { off = true; fig.current?.dispose(); fig.current = null; setUp(false); onReady?.(null) }
  }, [ready]) // eslint-disable-line
  useEffect(() => { fig.current?.setCount(count) }, [count])
  const key = JSON.stringify(look), first = useRef(key)
  useEffect(() => { if (first.current !== key) fig.current?.setLook(now.current.look); first.current = key }, [key])
  useEffect(() => { fig.current?.setEdit(editing) }, [editing])
  // รูปตัวอย่างไม่ขึ้นกับรูปร่าง ลากแถบอ้วนผอมจึงไม่ต้องวาดใหม่ รูปที่เคยวาดแล้วหยิบของเดิม
  const picKey = JSON.stringify({ ...look, body: 0 }), drawn = useRef(new Map<string, string>())
  useEffect(() => {
    if (!editing) { drawn.current.clear(); return } if (!fig.current) return
    // ทรงผมกับหนวดของอีกเพศไม่มีผลกับรูป ไม่นับเป็นคนละแบบ
    const list = shotList(now.current.look, tab).map(s => ({ ...s, id: JSON.stringify([s.key, s.look.sex, s.look.skin, s.look.color, s.look.hair[s.look.sex]]) })), miss = list.filter(s => !drawn.current.has(s.id))
    if (miss.length) { const out = fig.current.shots(miss); miss.forEach(s => drawn.current.set(s.id, out[s.key])) }
    setPics(Object.fromEntries(list.map(s => [s.key, drawn.current.get(s.id)!])))
  }, [editing, picKey, tab])

  const close = () => { setDraft(null); setErr(''); requestAnimationFrame(() => opener.current?.focus()) }
  const save = async () => {
    if (!draft) return
    if (!who.name.trim()) return setErr('ใส่ชื่อก่อนบันทึก')
    setBusy(true); setErr('')
    try { await onSave?.({ look: draft, name: who.name.trim(), position: who.position.trim() }); close() } catch { setErr('บันทึกไม่สำเร็จ ลองกดบันทึกอีกครั้ง') } finally { setBusy(false) }
  }
  const lv = editing ? 1 : Math.min(3, count)
  return (
    <section className={editing ? 'busy busy-edit' : 'busy'} data-level={lv}>
      {art && <div className="busy-art">{art}</div>}
      <div className="busy-fig" ref={host} style={art ? { visibility: 'hidden' } : undefined} role="img" aria-label={editing ? 'ตัวอย่างตัวละคร' : `ตัวละครของ ${name} ${MOOD[lv]}`} />
      {!editing && <div className="busy-txt"><h1>{name}</h1>{position && <p>{position}</p>}{ready && <><h2><b>{count}</b> งานในมือ</h2><p className="busy-mood" key={lv}>{MOOD[lv]}</p></>}</div>}
      {!editing && (onSave || onShare) && <div className="busy-btns">{up && onSave && <button ref={opener} type="button" className="busy-open" onClick={() => { setDraft(saved); setWho({ name, position }); setTab(hairSet(saved)) }}>แก้ไขโปรไฟล์</button>}{ready && onShare && <button type="button" className="busy-open" onClick={onShare}>แชร์โปรไฟล์</button>}</div>}
      {editing && <Wardrobe look={look} who={who} onWho={setWho} pics={pics} tab={tab} onTab={setTab} busy={busy} err={err} onChange={l => { setDraft(l); if (l.sex !== look.sex) setTab(hairSet(l)) }} onSave={save} onCancel={close} />}
    </section>
  )
}
