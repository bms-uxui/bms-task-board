import { useCallback, useEffect, useRef, useState } from 'react'
import { BusyHero } from './figure/BusyHero'
import type { Badge } from './figure/gif'
import { readLook } from './figure/look'
import { Confirm, Dialog } from './Dialog'
import { Top } from './Home'
import { Sum } from './Stats'
import { errText, sb } from './lib'

/** ทำ GIF ทันทีที่เปิด แล้วให้บันทึกหรือส่งต่อ */
function GifPane({ badge }: { badge: Badge }) {
  const [part, setPart] = useState(0), [file, setFile] = useState<File | null>(null), [url, setUrl] = useState(''), [err, setErr] = useState(''), [turn, setTurn] = useState(0), who = useRef(badge)
  useEffect(() => {
    const stop = new AbortController(); let made = ''
    setErr(''); setPart(0)
    import('./figure/gif').then(m => m.profileGif(who.current, setPart, stop.signal)).then(b => {
      if (stop.signal.aborted) return
      made = URL.createObjectURL(b); setFile(new File([b], `${who.current.name.replace(/[\\/:*?"<>|]/g, '')}.gif`, { type: 'image/gif' })); setUrl(made)
    }).catch(() => { if (!stop.signal.aborted) setErr('ทำ GIF ไม่สำเร็จ ลองอีกครั้ง') })
    return () => { stop.abort(); if (made) URL.revokeObjectURL(made) }
  }, [turn])
  // มือถือมีหน้าต่างแชร์ของเครื่อง ส่งเข้าแชตได้เลย
  const send = !!file && matchMedia('(pointer:coarse)').matches && !!navigator.canShare?.({ files: [file] }), save = file && <a className={send ? 'btn subtle' : 'btn'} href={url} download={file.name}>บันทึก GIF</a>
  return <>
    <div className="gif" style={{ aspectRatio: badge.title ? '1' : '600/482' }}>{url ? <img src={url} alt={`GIF โปรไฟล์ของ ${badge.name}`} /> : !err && <p role="status">กำลังทำ GIF<b>{Math.round(part * 100)}%</b><progress value={part} max={1} aria-label="ทำ GIF" /></p>}</div>
    <p className="hint">ในภาพมีชื่อ ตำแหน่ง ตัวละคร จำนวนงาน{badge.title && ' และฉายา'} ไม่มีชื่องานและบอร์ด</p>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="actions">{err ? <button type="button" className="btn" onClick={() => setTurn(n => n + 1)}>ลองอีกครั้ง</button> : save || <button type="button" className="btn" disabled>บันทึก GIF</button>}
      {send && <button type="button" className="btn" onClick={() => navigator.share({ files: [file!] }).catch(e => { if ((e as Error).name !== 'AbortError') setErr('แชร์ไม่สำเร็จ บันทึก GIF แล้วส่งเองได้') })}>แชร์ GIF</button>}</div>
  </>
}

/** เปิดลิงก์ คัดลอก หรือปิดลิงก์ของโปรไฟล์ตัวเอง */
function LinkPane() {
  const [key, setKey] = useState<string | null | undefined>(undefined), [copied, setCopied] = useState(false), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const call = useCallback(async (on: boolean | null) => {
    setBusy(true); setErr(''); setCopied(false)
    const { data, error } = await sb.rpc('kb_share_profile', { p_on: on }); setBusy(false)
    if (error) setErr(errText(error)); else setKey(data as string | null)
  }, [])
  useEffect(() => { call(null) }, [call])
  const link = `${location.origin}${location.pathname}#/s/${key}`
  return <>
    <p className="hint">ใครมีลิงก์ก็เปิดดูได้โดยไม่ต้องเข้าสู่ระบบ เห็นชื่อ ตำแหน่ง ตัวละคร และจำนวนงาน แต่ไม่เห็นชื่องานและบอร์ด</p>
    {key && <label>ลิงก์โปรไฟล์<input readOnly value={link} onFocus={e => e.target.select()} /></label>}
    {err && <p className="err" role="alert">{err}</p>}
    <div className="actions">{key ? <><button type="button" className="btn subtle" disabled={busy} onClick={() => setAsk(true)}>ปิดลิงก์</button>
      <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true) } catch { setErr('คัดลอกไม่ได้ เลือกข้อความในช่องแล้วคัดลอกเอง') } }}>{copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</button></>
      : <button type="button" className="btn" disabled={busy || key === undefined} onClick={() => call(true)}>สร้างลิงก์</button>}</div>
    {ask && <Confirm title="ปิดลิงก์นี้ไหม" text="คนที่ได้ลิงก์ไปแล้วจะเปิดดูไม่ได้อีก ถ้าแชร์ใหม่จะได้ลิงก์ใหม่" action="ปิดลิงก์" onNo={() => setAsk(false)} onYes={() => { setAsk(false); call(false) }} />}
  </>
}

/** กล่องแชร์โปรไฟล์: ส่งเป็น GIF หรือส่งเป็นลิงก์ */
export function ShareProfile({ badge, onClose }: { badge: Badge; onClose: () => void }) {
  const [gif, setGif] = useState(true)
  return <Dialog title="แชร์โปรไฟล์" onClose={onClose}>
    <div className="seg" role="group" aria-label="แชร์แบบไหน"><button type="button" aria-pressed={gif} onClick={() => setGif(true)}>GIF</button><button type="button" aria-pressed={!gif} onClick={() => setGif(false)}>ลิงก์</button></div>
    <div hidden={!gif} className="pane"><GifPane badge={badge} /></div>{!gif && <div className="pane"><LinkPane /></div>}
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
