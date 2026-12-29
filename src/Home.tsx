import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Figure } from './figure/engine'
import { BusyHero, MOOD } from './figure/BusyHero'
import { readLook, type Look } from './figure/look'
import { BoardForm } from './Account'
import { ShareProfile } from './ShareProfile'
import { CLAUDE, ClaudeMark, Lozenge } from './bits'
import { Persona, nickname, type Extra } from './Persona'
import { lastDone, type Done, type Task } from './Stats'
import { byPos, errText, firstLine, keyOf, sb, type Board, type Card } from './lib'

type Seat = { user_id: string; board_id: string; role: 'owner' | 'editor'; display_name: string; kb_boards: Board }
type Row = { user_id: string; name: string; position: string; look: unknown }
type Data = { seats: Seat[]; rows: Row[]; tasks: Task[]; done: Done[] }

/** อ่านครบทุกแถว เซิร์ฟเวอร์ให้ครั้งละไม่เกิน 1,000 */
async function every<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const out: T[] = []
  for (;;) { const { data, error } = await page(out.length, out.length + 999); if (error) throw error; const l = data as T[]; out.push(...l); if (l.length < 1000) return out }
}

export const Top = ({ children }: { children?: ReactNode }) => <header className="topnav"><a className="logo" href="#/"><span className="logo-mark" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none"><path d="M8 1.5 14.5 8 8 14.5 1.5 8z" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /><path d="M8 5.5v5M5.5 8h5" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg></span>BMS Task Board</a><span className="nav-sp" />{children}</header>

/** หน้าโปรไฟล์ ของตัวเอง (หน้าแรก) หรือของเพื่อนร่วมบอร์ด ตัวละครยุ่งตามงานที่ต้องทำกับกำลังทำ นับแบบเดียวกับหัวคอลัมน์บนบอร์ด (ไม่รวมงานย่อย) */
export function Home({ session, id }: { session: Session; id: string }) {
  const uid = session.user.id, mine = id === uid
  const [d, setD] = useState<Data | null>(null), [open, setOpen] = useState<'board' | 'share' | null>(null), [err, setErr] = useState('')
  const [fig, setFig] = useState<Figure | null>(null), [pics, setPics] = useState<Record<string, string>>({}), drawn = useRef(new Map<string, string>()), extra = useRef<Extra | null>(null)
  const load = useCallback(async () => {
    try {
      const [m, p, tasks, done] = await Promise.all([
        sb.from('kb_members').select('user_id, board_id, role, display_name, kb_boards(id,slug,name,description,groups,qa_name,key_prefix)').order('created_at'),
        sb.from('kb_profiles').select('user_id, name, position, look'),
        every<Task>((a, b) => sb.from('kb_cards').select('id,board_id,num,title,status,position,assignee,group_id,area,before_img,after_img').is('parent_id', null).order('id').range(a, b)),
        sb.from('kb_activity').select('card_id, at').eq('kind', 'status').eq('to_val', 'done').order('at', { ascending: false }).limit(1000),
      ])
      const bad = m.error ?? p.error ?? done.error; if (bad) throw bad
      // ใช้แค่ความยาวโน้ตกับว่างานไหนมีงานย่อย อ่านครั้งเดียวตอนเปิดหน้า ไม่โหลดซ้ำทุกครั้งที่การ์ดขยับ
      if (!extra.current) {
        const all = await every<{ id: string; note: string; parent_id: string | null }>((a, b) => sb.from('kb_cards').select('id,note,parent_id').order('id').range(a, b))
        extra.current = { notes: new Map(all.map(c => [c.id, c.note.length])), split: new Set(all.flatMap(c => c.parent_id ?? [])) }
      }
      setErr(''); setD({ seats: m.data as unknown as Seat[], rows: p.data as Row[], tasks, done: done.data as Done[] })
    } catch (e) { setErr(errText(e)) }
  }, [])
  useEffect(() => { document.title = 'BMS Task Board'; load() }, [load])
  // ย้ายการ์ดจากที่ไหนก็ตาม ตัวละครเปลี่ยนท่าตาม
  useEffect(() => {
    let wait = 0; const soon = () => { clearTimeout(wait); wait = window.setTimeout(load, 400) }, wake = () => { if (document.visibilityState === 'visible') soon() }
    const ch = sb.channel(`home-${uid}`).on('postgres_changes', { event: '*', schema: 'public', table: 'kb_cards' }, soon).subscribe()
    document.addEventListener('visibilitychange', wake)
    return () => { clearTimeout(wait); sb.removeChannel(ch); document.removeEventListener('visibilitychange', wake) }
  }, [uid, load])

  const seats = d?.seats ?? [], owner = new Map(seats.filter(s => s.role === 'owner').map(s => [s.board_id, s.user_id]))
  const tasksOf = (u: string) => (d?.tasks ?? []).filter(t => (t.assignee ?? owner.get(t.board_id)) === u), inHand = (t: Task) => t.status === 'todo' || t.status === 'doing'
  const person = (u: string) => { const r = d?.rows.find(x => x.user_id === u); return { id: u, name: r?.name || (seats.find(s => s.user_id === u)?.display_name ?? ''), position: r?.position ?? '', look: readLook(r?.look), hand: tasksOf(u).filter(inHand).length } }
  const who = person(id), team = [...new Set(seats.map(s => s.user_id))].filter(u => u !== id).map(person).sort((a, b) => a.name.localeCompare(b.name, 'th'))
  // การ์ดที่ไม่ได้เลือกผู้รับผิดชอบเป็นงานของเจ้าของบอร์ด (ดู tasksOf)
  const my = tasksOf(id), finished = lastDone(d?.done ?? []), of = (s: Card['status']) => my.filter(t => t.status === s).sort((a, b) => byPos(a as Card, b as Card)), hand = [...of('doing'), ...of('todo')]
  const boards = seats.filter(s => s.user_id === id).map(s => ({ ...s.kb_boards, role: s.role })).sort((a, b) => a.name.localeCompare(b.name, 'th'))
  // รูปเพื่อนร่วมทีมวาดด้วยตัวละครตัวเดียวกับข้างบน หน้าตาเดิมหยิบรูปเดิม
  const faces = JSON.stringify([who, ...team].map(p => [p.id, { ...p.look, body: 0 }]))
  useEffect(() => {
    if (!fig) return
    const list = (JSON.parse(faces) as [string, Look][]).map(([key, look]) => ({ key, look, id: JSON.stringify(look) })), miss = list.filter(x => !drawn.current.has(x.id))
    if (miss.length) { const out = fig.portraits(miss); miss.forEach(x => drawn.current.set(x.id, out[x.key])) }
    setPics(Object.fromEntries(list.map(x => [x.key, drawn.current.get(x.id)!])))
  }, [fig, faces])

  if (d && !mine && !who.name) return <><Top /><main className="gate"><div className="panel"><h1>ไม่พบโปรไฟล์นี้</h1><p className="hint">คนนี้อาจออกจากบอร์ดไปแล้ว หรือคุณไม่ได้อยู่บอร์ดเดียวกัน</p><a className="btn subtle" href="#/">ไปโปรไฟล์ของฉัน</a></div></main></>
  return <>
    <Top>{mine ? <button type="button" className="btn link" onClick={() => sb.auth.signOut({ scope: 'local' })}>ออกจากระบบ</button> : <a className="btn link" href="#/">โปรไฟล์ของฉัน</a>}</Top>
    <main className="home staff">
      <BusyHero count={d ? who.hand : null} name={who.name || (d && mine ? session.user.email ?? '' : '')} position={who.position} look={who.look} art={id === CLAUDE ? <ClaudeMark /> : undefined} onReady={setFig} onShare={mine && who.name ? () => setOpen('share') : undefined}
        onSave={mine ? async v => { const { error } = await sb.rpc('kb_save_profile', { p_name: v.name, p_position: v.position, p_look: v.look }); if (error) throw error; await load() } : undefined} />
      {err && <p className="err" role="alert">{err}</p>}
      {!d && !err && <p className="loading">กำลังโหลด</p>}
      {d && <>
        {!boards.length ? <section className="box2 first"><h2>เริ่มจากบอร์ดแรก</h2><p>สร้างบอร์ดของตัวเอง หรือเปิดลิงก์เชิญที่เพื่อนส่งมาเพื่อเข้าร่วมบอร์ดของเขา</p>{mine && <button type="button" className="btn" onClick={() => setOpen('board')}>สร้างบอร์ด</button>}</section> : <>
          <Persona tasks={my} boards={boards} extra={extra.current!} finished={finished} face={id === CLAUDE ? <ClaudeMark /> : pics[id] ? <img src={pics[id]} alt="" /> : who.name[0]} />
          <div className="two">
            <section className="box2"><h2>งานในมือ</h2>
              {hand.length ? <ul className="hand">{hand.map(t => { const b = seats.find(s => s.board_id === t.board_id)?.kb_boards; return b && <li key={t.id}><a href={`#/b/${b.slug}/${t.num}`}><span className="ht">{firstLine(t.title)}</span><span className="hm"><span className="key">{keyOf(b, t as Card)}</span>{boards.length > 1 && <span>{b.name}</span>}</span><Lozenge board={b} s={t.status} /></a></li> })}</ul>
                : <p className="none">ไม่มีงานค้าง งานในช่องต้องทำและกำลังทำจะขึ้นที่นี่</p>}</section>
            <section className="box2"><h2>{mine ? 'บอร์ดของฉัน' : 'บอร์ดที่อยู่ด้วยกัน'}</h2>
              <ul className="hand">{boards.map(b => <li key={b.id}><a href={`#/b/${b.slug}`}><span className="ht">{b.name}</span><span className="hm">{b.role === 'owner' ? 'เจ้าของบอร์ด' : 'แก้ไขได้'}</span></a></li>)}</ul>
              {mine && <button type="button" className="btn subtle" onClick={() => setOpen('board')}>สร้างบอร์ด</button>}</section>
          </div>
          {team.length > 0 && <section className="box2"><h2>ทีม</h2><ul className="team">{team.map(p => <li key={p.id}><a href={`#/p/${p.id}`}><span className={p.id === CLAUDE ? 'face bot' : 'face'} data-level={Math.min(3, p.hand)}>{p.id === CLAUDE ? <ClaudeMark /> : pics[p.id] ? <img src={pics[p.id]} alt="" width={72} height={72} /> : p.name[0]}</span><span className="tm"><b>{p.name}</b>{p.position && <span>{p.position}</span>}<span>{p.hand ? `${p.hand} งานในมือ` : 'ไม่มีงานค้าง'}</span></span></a></li>)}</ul></section>}
        </>}
      </>}
      {open === 'share' && <ShareProfile badge={{ name: who.name, position: who.position, look: who.look, count: who.hand, mood: MOOD[Math.min(3, who.hand)], title: nickname(my, extra.current!) }} onClose={() => setOpen(null)} />}
      {open === 'board' && <BoardForm onClose={() => setOpen(null)} onSave={async v => {
        const { data, error } = await sb.rpc('kb_create_board', { p_name: v.name, p_description: v.description, p_groups: v.groups })
        if (error) throw error
        if (v.qa_name) { const r = await sb.from('kb_boards').update({ qa_name: v.qa_name }).eq('slug', data); if (r.error) throw r.error }
        location.hash = `/b/${data}`
      }} />}
    </main>
  </>
}
