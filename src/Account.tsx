import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb, errText, type Board, type Group } from './lib'
import { Dialog } from './Dialog'

const go = (h: string) => { location.hash = h }

function Credentials({ isNew }: { isNew: boolean }) {
  return <>
    <label>อีเมล<input name="email" type="email" required autoComplete="email" /></label>
    <label>รหัสผ่าน<input name="password" type="password" required minLength={8} autoComplete={isNew ? 'new-password' : 'current-password'} />
      {isNew && <small>อย่างน้อย 8 ตัวอักษร</small>}</label>
  </>
}

const Seg = ({ isNew, set }: { isNew: boolean; set: (v: boolean) => void }) => <div className="seg" role="group" aria-label="บัญชี">
  <button type="button" aria-pressed={!isNew} onClick={() => set(false)}>มีบัญชีแล้ว</button>
  <button type="button" aria-pressed={isNew} onClick={() => set(true)}>สร้างบัญชี</button>
</div>

/** ใครก็สร้างบัญชีได้ บัญชีใหม่ยังไม่เห็นบอร์ดของใคร จนกว่าจะสร้างเองหรือได้ลิงก์เชิญ */
export function Login({ back, session }: { back?: string; session: Session | null }) {
  const [isNew, setIsNew] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false), making = useRef(false)
  useEffect(() => { if (session && !making.current) go(back ? `/b/${back}` : '/') }, [session, back])
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), cred = { email: String(f.get('email')).trim(), password: String(f.get('password')) }
    setBusy(true); setErr(''); making.current = isNew
    try {
      const { data, error } = isNew ? await sb.auth.signUp(cred) : await sb.auth.signInWithPassword(cred)
      if (error) throw error
      if (isNew) {
        if (!data.session) throw new Error('ส่งลิงก์ยืนยันไปที่อีเมลแล้ว กดลิงก์นั้นก่อน แล้วกลับมาเข้าสู่ระบบ')
        const r = await sb.rpc('kb_save_profile', { p_name: String(f.get('name')).trim(), p_position: '', p_look: null }); if (r.error) throw r.error
        making.current = false; go(back ? `/b/${back}` : '/')
      }
    } catch (x) { making.current = false; setErr(errText(x)); setBusy(false) }
  }
  return (
    <main className="gate"><form className="panel" onSubmit={submit}>
      <h1>BMS Task Board</h1>
      <Seg isNew={isNew} set={v => { setIsNew(v); setErr('') }} />
      {isNew && <label>ชื่อที่ให้ทีมเห็น<input name="name" required maxLength={60} autoComplete="name" /></label>}
      <Credentials isNew={isNew} />
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? (isNew ? 'กำลังสร้างบัญชี' : 'กำลังเข้าสู่ระบบ') : isNew ? 'สร้างบัญชี' : 'เข้าสู่ระบบ'}</button>
      {back && <button type="button" className="btn subtle" onClick={() => go(`/b/${back}`)}>กลับไปที่บอร์ด</button>}
    </form></main>
  )
}

export function Invite({ token, session }: { token: string; session: Session | null }) {
  const [info, setInfo] = useState<{ board_name: string } | null | undefined>(undefined)
  const [isNew, setIsNew] = useState(true), [name, setName] = useState(''), uid = session?.user.id
  // เข้าสู่ระบบอยู่แล้ว: ใส่ชื่อที่ใช้อยู่ให้เลย
  useEffect(() => { if (uid) sb.from('kb_profiles').select('name').eq('user_id', uid).maybeSingle().then(({ data }) => { if (data?.name) setName(v => v || data.name) }) }, [uid])
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => {
    sb.rpc('kb_invite_info', { p_token: token }).then(({ data, error }) => { if (error) setErr(errText(error)); setInfo(data ?? null) })
  }, [token])
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget)
    setBusy(true); setErr('')
    try {
      if (!session) {
        const cred = { email: String(f.get('email')).trim(), password: String(f.get('password')) }
        const { data, error } = isNew ? await sb.auth.signUp(cred) : await sb.auth.signInWithPassword(cred)
        if (error) throw error
        if (!data.session) throw new Error('ยืนยันอีเมลก่อน แล้วเปิดลิงก์เชิญนี้อีกครั้ง')
      }
      const { data: slug, error } = await sb.rpc('kb_accept_invite', { p_token: token, p_name: String(f.get('name')).trim() })
      if (error) throw error
      location.replace(`#/b/${slug}`)
    } catch (x) { setErr(errText(x)); setBusy(false) }
  }
  if (info === undefined) return <p className="loading">กำลังเปิดลิงก์เชิญ</p>
  if (!info) return <main className="gate"><div className="panel">
    <h1>ใช้ลิงก์เชิญนี้ไม่ได้</h1><p className="hint">{err || 'ลิงก์ใช้ไปแล้วหรือหมดอายุ ขอลิงก์ใหม่จากเจ้าของบอร์ด'}</p>
    <button className="btn subtle" onClick={() => go('/')}>ไปหน้าแรก</button></div></main>
  return (
    <main className="gate"><form className="panel" onSubmit={submit}>
      <h1>เข้าร่วมบอร์ด {info.board_name}</h1>
      {!session && <Seg isNew={isNew} set={setIsNew} />}
      {session && <p className="hint">เข้าสู่ระบบอยู่ด้วย {session.user.email}</p>}
      <label>ชื่อที่ให้ทีมเห็น<input name="name" required maxLength={60} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>
      {!session && <Credentials isNew={isNew} />}
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? 'กำลังเข้าร่วม' : 'เข้าร่วมบอร์ด'}</button>
    </form></main>
  )
}

type BoardValues = { name: string; description: string; groups: Group[]; qa_name: string | null }
export function BoardForm({ board, onImport, onClose, onSave }: { board?: Board; onImport?: () => void; onClose: () => void; onSave: (v: BoardValues) => Promise<void> }) {
  const [groups, setGroups] = useState<Group[]>(board?.groups ?? [])
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); setErr('')
    try { await onSave({ name: String(f.get('name')).trim(), description: String(f.get('description')).trim(), groups: groups.map(g => ({ ...g, name: g.name.trim() })).filter(g => g.name), qa_name: String(f.get('qa')).trim() || null }) }
    catch (x) { setErr(errText(x)); setBusy(false) }
  }
  return (
    <Dialog title={board ? 'ตั้งค่าบอร์ด' : 'สร้างบอร์ด'} onClose={onClose}><form className="stack" onSubmit={submit}>
      <label>ชื่อบอร์ด<input name="name" required maxLength={80} defaultValue={board?.name} /></label>
      <label>คำอธิบาย<textarea name="description" maxLength={300} defaultValue={board?.description} /></label>
      <label>ช่องตรวจสอบก่อนเสร็จ<input name="qa" maxLength={40} defaultValue={board?.qa_name ?? ''} placeholder="เช่น หัวหน้าตรวจสอบ" /><small>เว้นว่างไว้ถ้าไม่ต้องการช่องนี้</small></label>
      <fieldset><legend>กลุ่มงาน</legend>
        {groups.map((g, i) => <div className="line" key={g.id}>
          <input aria-label={`ชื่อกลุ่มที่ ${i + 1}`} value={g.name} maxLength={40} onChange={e => setGroups(groups.map(x => x.id === g.id ? { ...x, name: e.target.value } : x))} />
          <button type="button" className="mini del" onClick={() => setGroups(groups.filter(x => x.id !== g.id))}>เอาออก</button></div>)}
        {groups.length < 6 && <button type="button" className="mini" onClick={() => setGroups([...groups, { id: crypto.randomUUID().slice(0, 8), name: '' }])}>เพิ่มกลุ่ม</button>}
      </fieldset>
      {onImport && <button type="button" className="btn subtle" onClick={onImport}>นำเข้างานจากไฟล์</button>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="actions"><button type="button" className="btn subtle" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy}>{board ? 'บันทึก' : 'สร้างบอร์ด'}</button></div>
    </form></Dialog>
  )
}
