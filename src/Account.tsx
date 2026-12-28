import { useEffect, useState, type FormEvent } from 'react'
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

export function Login({ back, session }: { back?: string; session: Session | null }) {
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { if (session) go(back ? `/b/${back}` : '/') }, [session, back])
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget)
    setBusy(true); setErr('')
    const { error } = await sb.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: String(f.get('password')) })
    setBusy(false); if (error) setErr(errText(error))
  }
  return (
    <main className="gate"><form className="panel" onSubmit={submit}>
      <h1>เข้าสู่ระบบ</h1>
      <p className="hint">สำหรับคนที่แก้ไขบอร์ดได้ ถ้าต้องการดูอย่างเดียว เปิดจากลิงก์ของบอร์ดได้เลย</p>
      <Credentials isNew={false} />
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? 'กำลังเข้าสู่ระบบ' : 'เข้าสู่ระบบ'}</button>
      {back && <button type="button" className="btn subtle" onClick={() => go(`/b/${back}`)}>กลับไปที่บอร์ด</button>}
    </form></main>
  )
}

export function Invite({ token, session }: { token: string; session: Session | null }) {
  const [info, setInfo] = useState<{ board_name: string } | null | undefined>(undefined)
  const [isNew, setIsNew] = useState(true)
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
      {!session && <div className="seg" role="group" aria-label="บัญชี">
        <button type="button" aria-pressed={isNew} onClick={() => setIsNew(true)}>สร้างบัญชี</button>
        <button type="button" aria-pressed={!isNew} onClick={() => setIsNew(false)}>มีบัญชีแล้ว</button>
      </div>}
      {session && <p className="hint">เข้าสู่ระบบอยู่ด้วย {session.user.email}</p>}
      <label>ชื่อที่ให้ทีมเห็น<input name="name" required maxLength={60} autoComplete="name" /></label>
      {!session && <Credentials isNew={isNew} />}
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? 'กำลังเข้าร่วม' : 'เข้าร่วมบอร์ด'}</button>
    </form></main>
  )
}

export function Home({ session }: { session: Session }) {
  const [boards, setBoards] = useState<(Board & { role: string })[] | null>(null)
  const [adding, setAdding] = useState(false); const [err, setErr] = useState('')
  useEffect(() => {
    sb.from('kb_members').select('role, kb_boards(id,slug,name,description,groups,qa_name,key_prefix)').eq('user_id', session.user.id).then(({ data, error }) => {
      if (error) return setErr(errText(error))
      setBoards((data as unknown as { role: string; kb_boards: Board }[]).map(r => ({ ...r.kb_boards, role: r.role })).sort((a, b) => a.name.localeCompare(b.name, 'th')))
    })
  }, [session.user.id])
  return (
    <main className="home">
      <header><div><h1>บอร์ดของฉัน</h1><p className="sub">{session.user.email}</p></div>
        <div className="bar"><button className="btn subtle" onClick={() => sb.auth.signOut({ scope: 'local' })}>ออกจากระบบ</button>
          {boards?.some(b => b.role === 'owner') && <button className="btn" onClick={() => setAdding(true)}>สร้างบอร์ด</button>}</div></header>
      {err && <p className="err" role="alert">{err}</p>}
      {!boards && !err && <p className="loading">กำลังโหลด</p>}
      {boards?.length === 0 && <div className="panel"><h2>ยังไม่มีบอร์ด</h2><p className="hint">บอร์ดจะขึ้นที่นี่เมื่อเจ้าของบอร์ดส่งลิงก์เชิญมาให้ และคุณกดเข้าร่วม</p></div>}
      <ul className="boards">{boards?.map(b => <li key={b.id}><a href={`#/b/${b.slug}`}><b>{b.name}</b>
        {b.description && <span>{b.description}</span>}<small>{b.role === 'owner' ? 'เจ้าของบอร์ด' : 'แก้ไขได้'}</small></a></li>)}</ul>
      {adding && <BoardForm onClose={() => setAdding(false)} onSave={async v => {
        const { data, error } = await sb.rpc('kb_create_board', { p_name: v.name, p_description: v.description, p_groups: v.groups })
        if (error) throw error
        if (v.qa_name) { const r = await sb.from('kb_boards').update({ qa_name: v.qa_name }).eq('slug', data); if (r.error) throw r.error }
        go(`/b/${data}`)
      }} />}
    </main>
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
