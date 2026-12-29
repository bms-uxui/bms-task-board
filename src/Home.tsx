import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { BusyHero } from './figure/BusyHero'
import { readLook } from './figure/look'
import { BoardForm } from './Account'
import { Lozenge } from './bits'
import { byPos, errText, firstLine, keyOf, sb, type Board, type Card } from './lib'

type Mine = Board & { role: 'owner' | 'editor' }
type Task = Pick<Card, 'id' | 'board_id' | 'num' | 'title' | 'status' | 'position'>
type Data = { name: string; boards: Mine[]; tasks: Task[]; done: number }

/** หน้าแรก: โปรไฟล์ของคนที่เข้าสู่ระบบ ตัวละครยุ่งตามงานที่ต้องทำกับกำลังทำ นับแบบเดียวกับหัวคอลัมน์บนบอร์ด (ไม่รวมงานย่อย) */
export function Home({ session }: { session: Session }) {
  const uid = session.user.id, saved = session.user.user_metadata ?? {}
  const [d, setD] = useState<Data | null>(null), [adding, setAdding] = useState(false), [err, setErr] = useState('')
  const load = useCallback(async () => {
    const m = await sb.from('kb_members').select('role, display_name, kb_boards(id,slug,name,description,groups,qa_name,key_prefix)').eq('user_id', uid).order('created_at')
    if (m.error) return setErr(errText(m.error))
    const rows = m.data as unknown as { role: Mine['role']; display_name: string; kb_boards: Board }[], own = rows.filter(r => r.role === 'owner').map(r => r.kb_boards.id)
    // การ์ดยังไม่มีช่องผู้รับผิดชอบ งานจึงเป็นของเจ้าของบอร์ด
    const [t, n] = await Promise.all([
      sb.from('kb_cards').select('id,board_id,num,title,status,position').in('board_id', own).is('parent_id', null).neq('status', 'done'),
      sb.from('kb_cards').select('id', { count: 'exact', head: true }).in('board_id', own).is('parent_id', null).eq('status', 'done'),
    ])
    const bad = t.error ?? n.error; if (bad) return setErr(errText(bad))
    setErr(''); setD({ name: rows[0]?.display_name ?? '', boards: rows.map(r => ({ ...r.kb_boards, role: r.role })).sort((x, y) => x.name.localeCompare(y.name, 'th')), tasks: t.data as Task[], done: n.count ?? 0 })
  }, [uid])
  useEffect(() => { document.title = 'BMS Task Board'; load() }, [load])
  // ย้ายการ์ดจากที่ไหนก็ตาม ตัวละครเปลี่ยนท่าตาม
  useEffect(() => {
    let wait = 0; const soon = () => { clearTimeout(wait); wait = window.setTimeout(load, 400) }, wake = () => { if (document.visibilityState === 'visible') soon() }
    const ch = sb.channel(`home-${uid}`).on('postgres_changes', { event: '*', schema: 'public', table: 'kb_cards' }, soon).subscribe()
    document.addEventListener('visibilitychange', wake)
    return () => { clearTimeout(wait); sb.removeChannel(ch); document.removeEventListener('visibilitychange', wake) }
  }, [uid, load])

  const boards = d?.boards ?? [], of = (s: Card['status']) => (d?.tasks ?? []).filter(t => t.status === s).sort((a, b) => byPos(a as Card, b as Card))
  const doing = of('doing'), todo = of('todo'), hand = [...doing, ...todo], check = of('review').length + of('qa').length
  return <>
    <header className="topnav"><div className="logo"><span className="logo-mark" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none"><path d="M8 1.5 14.5 8 8 14.5 1.5 8z" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /><path d="M8 5.5v5M5.5 8h5" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg></span>BMS Task Board</div>
      <span className="nav-sp" /><button type="button" className="btn link" onClick={() => sb.auth.signOut({ scope: 'local' })}>ออกจากระบบ</button></header>
    <main className="home staff">
      <BusyHero count={d ? hand.length : null} name={d?.name || (session.user.email ?? '')} position={typeof saved.position === 'string' ? saved.position : ''} look={readLook(saved.look)}
        onSave={async v => { const { error } = await sb.auth.updateUser({ data: v }); if (error) throw error }} />
      {err && <p className="err" role="alert">{err}</p>}
      {!d && !err && <p className="loading">กำลังโหลด</p>}
      {d && <>
        <dl className="sum">{([['กำลังทำ', doing.length, 'blue'], ['ต้องทำ', todo.length, 'grey'], ['รอตรวจ', check, 'purple'], ['เสร็จแล้ว', d.done, 'green']] as const).map(([n, v, c]) => <div key={n}><dt><i className={`dot-${c}`} />{n}</dt><dd>{v.toLocaleString('th-TH')} <small>งาน</small></dd></div>)}</dl>
        <div className="two">
          <section className="box2"><h2>งานในมือ</h2>
            {hand.length ? <ul className="hand">{hand.map(t => { const b = boards.find(x => x.id === t.board_id); return b && <li key={t.id}><a href={`#/b/${b.slug}/${t.num}`}><span className="ht">{firstLine(t.title)}</span><span className="hm"><span className="key">{keyOf(b, t as Card)}</span>{boards.length > 1 && <span>{b.name}</span>}</span><Lozenge board={b} s={t.status} /></a></li> })}</ul>
              : <p className="none">ไม่มีงานค้าง งานในช่องต้องทำและกำลังทำจะขึ้นที่นี่</p>}</section>
          <section className="box2"><h2>บอร์ดของฉัน</h2>
            {boards.length ? <ul className="hand">{boards.map(b => <li key={b.id}><a href={`#/b/${b.slug}`}><span className="ht">{b.name}</span><span className="hm">{b.role === 'owner' ? 'เจ้าของบอร์ด' : 'แก้ไขได้'}</span></a></li>)}</ul>
              : <p className="none">บอร์ดจะขึ้นที่นี่เมื่อเจ้าของบอร์ดส่งลิงก์เชิญมาให้ และคุณกดเข้าร่วม</p>}
            {boards.some(b => b.role === 'owner') && <button type="button" className="btn subtle" onClick={() => setAdding(true)}>สร้างบอร์ด</button>}</section>
        </div></>}
      {adding && <BoardForm onClose={() => setAdding(false)} onSave={async v => {
        const { data, error } = await sb.rpc('kb_create_board', { p_name: v.name, p_description: v.description, p_groups: v.groups })
        if (error) throw error
        if (v.qa_name) { const r = await sb.from('kb_boards').update({ qa_name: v.qa_name }).eq('slug', data); if (r.error) throw r.error }
        location.hash = `/b/${data}`
      }} />}
    </main>
  </>
}
