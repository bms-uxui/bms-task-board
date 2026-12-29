import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BEARD, COLOR, GLASSES, HAIR_SETS, SEX, SKIN, type Hair, type Look } from './look'
import type { Shot } from './engine'

/** หมวดของทรงที่ใส่อยู่ */
export const hairSet = (k: Look) => Math.max(0, HAIR_SETS.findIndex(s => s[1].some(h => h[0] === k.hair[k.sex])))
/** รูปตัวอย่าง วาดจากหน้าตาปัจจุบัน เปลี่ยนแค่ช่องที่กำลังเลือก ทรงผมวาดเฉพาะหมวดที่เปิดอยู่ */
export const shotList = (k: Look, tab: number): Shot[] => [
  ...HAIR_SETS[tab][1].map(([id]) => ({ key: `hair-${id}`, face: false, look: { ...k, body: 0, glasses: 'none' as const, hair: { ...k.hair, [k.sex]: id }, beard: { m: 'none' as const, f: 'none' as const } } })),
  ...GLASSES.map(([id]) => ({ key: `glasses-${id}`, face: true, look: { ...k, body: 0, glasses: id, beard: { m: 'none' as const, f: 'none' as const } } })),
  ...BEARD.map(([id]) => ({ key: `beard-${id}`, face: true, look: { ...k, body: 0, glasses: 'none' as const, beard: { ...k.beard, [k.sex]: id } } })),
]

function Pick<T extends string>({ name, title, list, value, onPick, face, tabs }: { name: string; title: string; list: readonly (readonly [T, string])[]; value: T; onPick: (v: T) => void; face: (id: T, label: string) => ReactNode; tabs?: ReactNode }) {
  return <div className={`wd-set wd-${name}`} role="radiogroup" aria-label={title}><b aria-hidden="true">{title}</b>{tabs}<div>
    {list.map(([id, label]) => <label key={id} title={name === 'color' || name === 'skin' ? label : undefined}><input type="radio" name={`wd-${name}`} checked={value === id} onChange={() => onPick(id)} />{face(id, label)}</label>)}
  </div></div>
}

/** แปลงจากรูปถ่าย: อ่านในเครื่องล้วน ๆ ตัวอ่านก้อนใหญ่ โหลดเมื่อกดครั้งแรก */
function FromPhoto({ look, onChange }: { look: Look; onChange: (l: Look) => void }) {
  const [busy, setBusy] = useState(false), [face, setFace] = useState(''), [err, setErr] = useState(''), file = useRef<HTMLInputElement>(null), now = useRef(look), live = useRef(true); now.current = look
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  const read = async (f?: File) => {
    if (!f || busy) return
    setBusy(true); setErr(''); let why = 'โหลดตัวอ่านรูปไม่สำเร็จ ลองอีกครั้ง'
    try {
      const { lookFromPhoto, warm } = await import('./photo'); await warm(); why = 'เปิดรูปนี้ไม่ได้ ลองรูปแบบ JPG หรือ PNG'
      await new Promise(r => setTimeout(r, 60)) // ให้คำว่ากำลังดูรูปขึ้นก่อน การอ่านกินเครื่องราวหนึ่งวินาที
      const r = await lookFromPhoto(f, now.current); if (!live.current) return
      if (!r) setErr('ไม่เจอใบหน้าในรูปนี้ ลองรูปหน้าตรงที่เห็นชัด'); else { setFace(r.face); onChange(r.look) }
    } catch { if (live.current) setErr(why) } finally { if (live.current) setBusy(false) }
  }
  return <div className="wd-photo">
    {face && <img src={face} alt="ใบหน้าจากรูปที่เลือก" width={56} height={56} />}
    <button type="button" className="btn subtle" disabled={busy} onClick={() => file.current?.click()}>{busy ? 'กำลังดูรูป' : face ? 'เปลี่ยนรูป' : 'แปลงจากรูปถ่าย'}</button>
    <input ref={file} type="file" accept="image/*" hidden aria-label="เลือกรูปถ่าย" onChange={e => { read(e.target.files?.[0]); e.target.value = '' }} />
    <p role="status" className={err ? 'err' : undefined}>{err || (face ? 'เลือกเพศ แล้วปรับส่วนที่ยังไม่เหมือน' : 'รูปอยู่ในเครื่องนี้ ไม่ถูกส่งไปไหน')}</p>
  </div>
}

export function Wardrobe({ look, who, onWho, named, pics, tab, onTab, busy, err, onChange, onSave, onCancel }: { look: Look; who: { name: string; position: string }; onWho: (v: { name: string; position: string }) => void; named: boolean; pics: Record<string, string>; tab: number; onTab: (i: number) => void; busy: boolean; err: string; onChange: (l: Look) => void; onSave: () => void; onCancel: () => void }) {
  const set = (p: Partial<Look>) => onChange({ ...look, ...p }), s = look.sex
  const tile = (group: string) => (id: string, label: string) => <span className="wd-tile">{pics[`${group}-${id}`] ? <img src={pics[`${group}-${id}`]} alt="" width={56} height={56} /> : <i />}{label}</span>
  const dot = (id: string, label: string) => <span className="wd-dot" style={{ background: id }}><em>{label}</em></span>
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => { form.current?.querySelector<HTMLInputElement>(':checked')?.focus({ preventScroll: true }) }, [])
  return (
    <form ref={form} className="wd" aria-label="แก้ไขโปรไฟล์" onSubmit={e => { e.preventDefault(); onSave() }} onKeyDown={e => { if (e.key === 'Escape') onCancel() }}>
      <div className="wd-list">
        {named && <label className="wd-job"><b>ชื่อ</b><input value={who.name} maxLength={60} autoComplete="off" onChange={e => onWho({ ...who, name: e.target.value })} /></label>}
        <label className="wd-job"><b>ตำแหน่ง</b><input value={who.position} maxLength={80} placeholder="เช่น นักออกแบบ UX/UI" onChange={e => onWho({ ...who, position: e.target.value })} /></label>
        <FromPhoto look={look} onChange={onChange} />
        <Pick name="sex" title="เพศ" list={SEX} value={s} onPick={sex => set({ sex })} face={(_, label) => <span>{label}</span>} />
        <div className="wd-set wd-body"><b aria-hidden="true">รูปร่าง</b><div><span aria-hidden="true">ผอม</span>
          <input type="range" aria-label="รูปร่าง" aria-valuetext={look.body < -0.25 ? 'ผอม' : look.body > 0.25 ? 'อ้วน' : 'ปานกลาง'} min={-100} max={100} step={5} value={Math.round(look.body * 100)} onChange={e => set({ body: Number(e.target.value) / 100 })} />
          <span aria-hidden="true">อ้วน</span></div></div>
        <Pick name="skin" title="สีผิว" list={SKIN} value={look.skin as typeof SKIN[number][0]} onPick={skin => set({ skin })} face={dot} />
        <Pick name="hair" title="ทรงผม" list={HAIR_SETS[tab][1] as readonly (readonly [Hair, string])[]} value={look.hair[s]} onPick={v => set({ hair: { ...look.hair, [s]: v } })} face={tile('hair')}
          tabs={<span className="wd-tabs" role="group" aria-label="หมวดทรงผม">{HAIR_SETS.map(([label], i) => <button key={label} type="button" aria-pressed={i === tab} onClick={() => onTab(i)}>{label}</button>)}</span>} />
        <Pick name="color" title="สีผม" list={COLOR} value={look.color as typeof COLOR[number][0]} onPick={color => set({ color })} face={dot} />
        <Pick name="glasses" title="แว่นตา" list={GLASSES} value={look.glasses} onPick={glasses => set({ glasses })} face={tile('glasses')} />
        <Pick name="beard" title="หนวดเครา" list={BEARD} value={look.beard[s]} onPick={v => set({ beard: { ...look.beard, [s]: v } })} face={tile('beard')} />
      </div>
      <div className="wd-foot">{err && <p className="err" role="alert">{err}</p>}
        <button type="button" className="btn subtle" onClick={onCancel}>ยกเลิก</button><button className="btn" disabled={busy}>{busy ? 'กำลังบันทึก' : 'บันทึก'}</button></div>
    </form>
  )
}
