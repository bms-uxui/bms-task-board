import { useState } from 'react'
import { errText, sb, type Board, type Card } from './lib'
import { Dialog } from './Dialog'

type Row = { k: string; num: number; title: string; group: string | null; area: string; status: string; order: number; note: string; from: string; parent?: string | null; before: string | null; after: string | null; before_id?: string | null; after_id?: string | null }
type File_ = { format: string; cards: Row[]; images?: Record<string, string | null> }

// Runs with the signed-in owner's own rights; every change shows up in the board history under their name.
export function ImportCards({ board, cards, onClose, onDone }: { board: Board; cards: Card[]; onClose: () => void; onDone: () => Promise<void> }) {
  const [file, setFile] = useState<File_ | null>(null); const [have, setHave] = useState(0); const [step, setStep] = useState(''); const [err, setErr] = useState(''); const [done, setDone] = useState(false)
  const pick = async (f?: File) => {
    setErr(''); setFile(null); if (!f) return
    try {
      const d = JSON.parse(await f.text()) as File_
      if (d.format !== 'bms-task-board' || !Array.isArray(d.cards) || !d.cards.length || d.cards.some(c => !c.k || !c.title)) throw new Error()
      const { data, error } = await sb.from('kb_cards').select('legacy_key').eq('board_id', board.id).not('legacy_key', 'is', null); if (error) { setErr(errText(error)); return }
      const keys = new Set(data.map(r => r.legacy_key)); setHave(d.cards.filter(c => keys.has(c.k)).length); setFile(d)
    } catch { setErr('ไฟล์นี้ใช้ไม่ได้ เลือกไฟล์งานที่ส่งออกมาจากบอร์ด') }
  }
  const run = async () => {
    setErr('')
    try {
      const imgs = Object.entries(file!.images ?? {}).filter((e): e is [string, string] => !!e[1]), path = new Map<string, string>(); let n = 0
      const put = async ([id, url]: [string, string]) => {
        const blob = await (await fetch(url)).blob(), p = `${board.id}/import-${id.replace(/[^\w-]/g, '_')}.webp`
        const { error } = await sb.storage.from('kb-proof').upload(p, blob, { contentType: blob.type, cacheControl: '31536000' })
        if (error && !/exists|duplicate/i.test(error.message)) throw error
        path.set(id, p); setStep(`กำลังอัปโหลดภาพ ${++n} จาก ${imgs.length}`)
      }
      const queue = [...imgs]; await Promise.all(Array.from({ length: 5 }, async () => { for (let x = queue.pop(); x; x = queue.pop()) await put(x) }))
      setStep('กำลังนำเข้างาน')
      const row = (c: Row) => ({ board_id: board.id, legacy_key: c.k, num: c.num, title: c.title, group_id: c.group, area: c.area, status: c.status, position: c.order, note: c.note, from_label: c.from, before_img: path.get(c.before_id ?? '') ?? c.before, after_img: path.get(c.after_id ?? '') ?? c.after })
      const save = async (rows: object[]) => { const { data, error } = await sb.from('kb_cards').upsert(rows, { onConflict: 'board_id,legacy_key' }).select('id,legacy_key'); if (error) throw error; return data }
      const ids = new Map((await save(file!.cards.map(row))).map(r => [r.legacy_key as string, r.id as string]))
      const kids = file!.cards.filter(c => c.parent && ids.has(c.parent)); if (kids.length) await save(kids.map(c => ({ ...row(c), parent_id: ids.get(c.parent!) })))
      await onDone(); setDone(true)
    } catch (e) { setErr(`นำเข้าไม่สำเร็จ ${errText(e)}`) } finally { setStep('') }
  }
  const total = file?.cards.length ?? 0, pics = Object.values(file?.images ?? {}).filter(Boolean).length
  return (
    <Dialog title="นำเข้างานจากไฟล์" onClose={() => { if (!step) onClose() }}>
      {done ? <p>นำเข้าแล้ว {total} งาน{pics ? ` พร้อมภาพ ${pics} ภาพ` : ''}</p> : <>
        <label>ไฟล์งาน<input type="file" accept=".json,application/json" disabled={!!step} onChange={e => pick(e.target.files?.[0])} /></label>
        {file && <p className="hint">{[total > have && `เพิ่มงานใหม่ ${total - have} งาน`, have && `แทนที่งานเดิม ${have} งานด้วยข้อมูลในไฟล์`].filter(Boolean).join(' และ')}{pics ? ` พร้อมภาพ ${pics} ภาพ` : ''}{cards.length > have ? ` งานอื่นอีก ${cards.length - have} งานไม่เปลี่ยน` : ''}</p>}</>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="actions">{done ? <button type="button" className="btn" onClick={onClose}>ดูบอร์ด</button> : <><button type="button" className="btn subtle" disabled={!!step} onClick={onClose}>ยกเลิก</button><button type="button" className="btn" disabled={!file || !!step} onClick={run}>{step || (file ? `นำเข้า ${total} งาน` : 'นำเข้า')}</button></>}</div>
    </Dialog>
  )
}
