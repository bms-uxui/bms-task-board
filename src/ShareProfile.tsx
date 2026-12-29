import { useCallback, useEffect, useState } from 'react'
import { BusyHero } from './figure/BusyHero'
import { readLook } from './figure/look'
import { Confirm, Dialog } from './Dialog'
import { Top } from './Home'
import { Sum } from './Stats'
import { errText, sb } from './lib'

/** กล่องแชร์: เปิดลิงก์ คัดลอก หรือปิดลิงก์ของโปรไฟล์ตัวเอง */
export function ShareProfile({ onClose }: { onClose: () => void }) {
  const [key, setKey] = useState<string | null | undefined>(undefined), [copied, setCopied] = useState(false), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const call = useCallback(async (on: boolean | null) => {
    setBusy(true); setErr(''); setCopied(false)
    const { data, error } = await sb.rpc('kb_share_profile', { p_on: on }); setBusy(false)
    if (error) setErr(errText(error)); else setKey(data as string | null)
  }, [])
  useEffect(() => { call(null) }, [call])
  const link = `${location.origin}${location.pathname}#/s/${key}`
  return <Dialog title="แชร์โปรไฟล์" onClose={onClose}>
    <p className="hint">ใครมีลิงก์ก็เปิดดูได้โดยไม่ต้องเข้าสู่ระบบ เห็นชื่อ ตำแหน่ง ตัวละคร และจำนวนงาน แต่ไม่เห็นชื่องานและบอร์ด</p>
    {key && <label>ลิงก์โปรไฟล์<input readOnly value={link} onFocus={e => e.target.select()} /></label>}
    {err && <p className="err" role="alert">{err}</p>}
    <div className="actions">{key ? <><button type="button" className="btn subtle" disabled={busy} onClick={() => setAsk(true)}>ปิดลิงก์</button>
      <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true) } catch { setErr('คัดลอกไม่ได้ เลือกข้อความในช่องแล้วคัดลอกเอง') } }}>{copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</button></>
      : <><button type="button" className="btn subtle" onClick={onClose}>ยกเลิก</button><button type="button" className="btn" disabled={busy || key === undefined} onClick={() => call(true)}>สร้างลิงก์</button></>}</div>
    {ask && <Confirm title="ปิดลิงก์นี้ไหม" text="คนที่ได้ลิงก์ไปแล้วจะเปิดดูไม่ได้อีก ถ้าแชร์ใหม่จะได้ลิงก์ใหม่" action="ปิดลิงก์" onNo={() => setAsk(false)} onYes={() => { setAsk(false); call(false) }} />}
  </Dialog>
}

type View = { name: string; position: string; look: unknown; doing: number; todo: number; checking: number; done: number }
/** โปรไฟล์ที่เปิดจากลิงก์แชร์ ดูได้โดยไม่ต้องเข้าสู่ระบบ อัปเดตทุก 30 วินาทีเหมือนบอร์ดที่เปิดจากลิงก์ */
export function SharedProfile({ token }: { token: string }) {
  const [v, setV] = useState<View | null | undefined>(undefined), [err, setErr] = useState('')
  const load = useCallback(async () => {
    const { data, error } = await sb.rpc('kb_view_profile', { p_share: token })
    if (error && error.code !== '22P02') return setErr(errText(error)) // 22P02 = ลิงก์ขาดหรือพิมพ์ผิด นับเป็นไม่พบ
    setErr(''); setV(error ? null : data as View | null)
  }, [token])
  useEffect(() => {
    load(); const wake = () => { if (document.visibilityState === 'visible') load() }, t = setInterval(wake, 30000); document.addEventListener('visibilitychange', wake)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', wake) }
  }, [load])
  useEffect(() => { document.title = v ? v.name : 'BMS Task Board' }, [v])
  if (v === null) return <main className="gate"><div className="panel"><h1>เปิดโปรไฟล์นี้ไม่ได้</h1><p className="hint">ลิงก์อาจถูกปิดแล้ว หรือคัดลอกมาไม่ครบ ขอลิงก์ใหม่จากคนที่ส่งมา</p></div></main>
  return <><Top /><main className="home staff">
    {v && <BusyHero count={v.doing + v.todo} name={v.name} position={v.position} look={readLook(v.look)} />}
    {err ? <p className="err" role="alert">{err}</p> : !v && <p className="loading">กำลังโหลด</p>}
    {v && <Sum {...v} />}
  </main></>
}
