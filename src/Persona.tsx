import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { firstLine, imgUrl, keyOf, type Board, type Card } from './lib'
import { n0, type Task } from './Stats'
import './persona.css'

const MIN = 5, PAGE = 2000 // ตั้งฉายาเมื่อมีครบ 5 งาน / 1 หน้า A4 คิด 2,000 ตัวอักษร
const pct = (a: number, b: number) => (b ? Math.floor(a / b * 100) : 0)
/** ต่อคำไทยกับชื่อส่วนงาน ชื่ออังกฤษเว้นวรรคให้ */
const join = (a: string, name: string, b = '') => a + (/^[\x21-\x7e]/.test(name) ? ' ' : '') + name + (b && /[\x21-\x7e]$/.test(name) ? ' ' : '') + b
const isBug = (t: Task) => /^\s*bug\b|บั๊ก|บัค/i.test(t.title)
function count<T>(list: T[], key: (x: T) => string | undefined) {
  const m = new Map<string, number>()
  for (const x of list) { const k = key(x); if (k) m.set(k, (m.get(k) ?? 0) + 1) }
  return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'th'))
}

/** ทุกตัวเลขและฉายาคิดจากการ์ดของคนนี้ (ไม่รวมงานย่อย) */
export function read(tasks: Task[], boards: Board[], notes: Map<string, number>) {
  const n = tasks.length, done = tasks.filter(t => t.status === 'done'), hand = tasks.filter(t => t.status === 'todo' || t.status === 'doing').length, bugs = tasks.filter(isBug)
  const areas = count(tasks, t => t.area.trim()), sides = count(tasks, t => boards.find(b => b.id === t.board_id)?.groups.find(g => g.id === t.group_id)?.name)
  const top = areas[0], share = top ? top.n / n : 0, closed = done.length / n
  const lead = bugs.length / n >= 0.3 ? 'มือปราบบั๊ก' : closed >= 0.9 ? 'นักปิดจ๊อบ' : closed >= 0.6 ? 'ตัวตึง' : hand / n >= 0.5 ? 'นักสะสมงาน' : 'คนขยัน'
  return {
    n, done: done.length, open: n - done.length, areas, sides, top, bugs: bugs.length, loose: bugs.filter(t => t.status !== 'done').length,
    title: top && share >= 0.25 ? join(`${lead}สาย`, top.name) : `${lead}สายทำได้ทุกเรื่อง`,
    pics: tasks.reduce((a, t) => a + +!!t.before_img + +!!t.after_img, 0), shown: done.filter(t => t.after_img).length,
    chars: tasks.reduce((a, t) => a + (notes.get(t.id) ?? 0), 0),
  }
}
type Facts = ReturnType<typeof read>

/** ใส่คลาส in เมื่อเลื่อนมาเห็นครั้งแรก ภาพจะขยับเข้าที่ตอนนั้น */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null), [seen, set] = useState(false)
  useEffect(() => { const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { set(true); io.disconnect() } }, { threshold: 0.25 }); if (ref.current) io.observe(ref.current); return () => io.disconnect() }, [])
  return [ref, seen] as const
}
function Tile({ kind, title, big, unit, note, children }: { kind: string; title: string; big?: number; unit?: string; note: string; children: ReactNode }) {
  const [ref, seen] = useSeen<HTMLElement>()
  return <section ref={ref} className={`tile ${kind}${seen ? ' in' : ''}`}><div className="tile-t"><h3>{title}</h3>{big !== undefined && <p className="tile-n">{n0(big)} <small>{unit}</small></p>}<p>{note}</p></div>{children}</section>
}

/** ตาแบบเดียวกับตัวละคร ตาขาววงรีชิดกัน ตาดำมีรอยบาก look = ทิศที่มอง */
const Eyes = ({ x, y, s = 1, look = 0 }: { x: number; y: number; s?: number; look?: number }) => <g transform={`translate(${x} ${y}) scale(${s})`}>{[-7.5, 7.5].map(d => <g key={d}><ellipse cx={d} rx="7.5" ry="9.5" fill="#fff" /><rect x={d - 3 + look * 2.6} y="-5" width="6" height="10" rx="3" fill="#1B2A41" /><circle cx={d - 1.2 + look * 2.6} cy="-3" r="1.7" fill="#fff" /></g>)}</g>

function Podium({ f }: { f: Facts }) {
  const three = f.areas.slice(0, 3), H = 150
  return <ol className="podium">{three.map((a, i) => <li key={a.name} style={{ order: [2, 1, 3][i], '--h': `${Math.max(26, a.n / three[0].n * H)}px` } as CSSProperties}>
    {i === 0 && <svg className="crown" viewBox="0 0 48 34" aria-hidden="true"><path d="M3 8l10 9L24 2l11 15 10-9-4 24H7z" fill="#F47451" /><circle cx="24" cy="23" r="3.5" fill="#fff" /></svg>}
    <b>{n0(a.n)} งาน</b><i aria-hidden="true">{i + 1}</i><span>{a.name}</span></li>)}</ol>
}

function Seesaw({ f }: { f: Facts }) {
  const [a, b] = f.sides, tilt = Math.min(15, (a.n / (a.n + b.n) - 0.5) * 52), size = (v: number) => 24 + 20 * Math.sqrt(v / a.n), ra = size(a.n), rb = size(b.n)
  const body = (x: number, r: number, fill: string, happy: boolean) => <g><rect x={x - r} y={92 - r * 1.75} width={r * 2} height={r * 1.75} rx={r * 0.62} fill={fill} /><Eyes x={x} y={92 - r * 1.14} s={r / 30} look={happy ? 0.7 : 0.9 * (x > 160 ? -1 : 1)} /><path d={happy ? `M${x - r * 0.3} ${92 - r * 0.6}q${r * 0.3} ${r * 0.36} ${r * 0.6} 0` : `M${x - r * 0.24} ${92 - r * 0.44}q${r * 0.24} ${-r * 0.28} ${r * 0.48} 0`} fill="none" stroke="#1B2A41" strokeWidth="3.4" strokeLinecap="round" /></g>
  return <div className="seesaw"><svg viewBox="0 0 320 168" aria-hidden="true"><path d="M160 98l30 62h-60z" fill="#194987" /><rect x="96" y="158" width="128" height="8" rx="4" fill="#0F3260" />
    <g className="plank" style={{ '--tilt': `${-tilt}deg` } as CSSProperties}><rect x="18" y="92" width="284" height="11" rx="5.5" fill="#A86C48" />{body(66, ra, '#005FB8', true)}{body(254, rb, '#F47451', a.n === b.n)}</g></svg>
    <dl>{[a, b].map(x => <div key={x.name}><dt>{x.name}</dt><dd>{n0(x.n)} งาน</dd></div>)}</dl></div>
}

const Bug = ({ x, y, r, i }: { x: number; y: number; r: number; i: number }) => <g transform={`translate(${x} ${y}) rotate(${r})`}><g className="bug" style={{ animationDelay: `${-(i % 7) * 0.31}s` }}><path d="M-11-5l22 0M-12 1h24M-10 7h20" stroke="#0F3260" strokeWidth="2" strokeLinecap="round" /><ellipse rx="8" ry="10" fill={['#F47451', '#775BA7', '#FFC457'][i % 3]} /><path d="M0-6V10" stroke="#0F3260" strokeWidth="1.6" /><path d="M-6.4-6a7 6 0 0 1 12.8 0z" fill="#0F3260" /><circle cx="-2.6" cy="-8" r="2.2" fill="#fff" /><circle cx="2.6" cy="-8" r="2.2" fill="#fff" /></g></g>
function Jar({ f }: { f: Facts }) {
  const inside = Math.min(20, f.bugs - f.loose), out = Math.min(3, f.loose), rnd = (i: number) => { const v = Math.sin(i * 78.233 + 4.1) * 43758.5453; return v - Math.floor(v) }
  return <svg className="jar" viewBox="0 0 200 180" aria-hidden="true"><rect x="8" y="170" width="184" height="7" rx="3.5" fill="#2F6B4E" /><rect x="42" y="36" width="116" height="136" rx="22" fill="#DDF5EA" /><rect x="54" y="20" width="92" height="20" rx="6" fill="#A86C48" /><rect x="54" y="20" width="92" height="9" rx="4.5" fill="#C98A5E" />
    {Array.from({ length: inside }, (_, i) => <Bug key={i} i={i} x={63 + (i % 4) * 25 + (rnd(i) - 0.5) * 6} y={156 - Math.floor(i / 4) * 24 + (rnd(i + 40) - 0.5) * 5} r={(rnd(i + 90) - 0.5) * 130} />)}
    {Array.from({ length: out }, (_, i) => <Bug key={`o${i}`} i={i + 1} x={[178, 22, 178][i]} y={[158, 158, 130][i]} r={[60, -60, 20][i]} />)}<path d="M54 62v72" stroke="#fff" strokeWidth="6" strokeLinecap="round" /></svg>
}

const Printer = ({ tired }: { tired: boolean }) => <svg className="printer" viewBox="0 0 240 180" aria-hidden="true"><path d="M74 14h92v46H74z" fill="#fff" /><path d="M86 26h52M86 36h66" stroke="#C9D6E6" strokeWidth="4" strokeLinecap="round" /><rect x="34" y="48" width="172" height="76" rx="16" fill="#194987" /><rect x="34" y="92" width="172" height="32" rx="14" fill="#0F3260" /><circle cx="186" cy="66" r="5" fill="#FFC457" />
  <Eyes x={120} y={72} s={1.15} look={-0.4} />{tired && <path d="M106 53l-11 4M134 53l11 4" stroke="#0B1F3D" strokeWidth="4" strokeLinecap="round" />}
  <g className="paper"><path d="M66 104h108v64q-9 8-18 0t-18 0-18 0-18 0-18 0-18 0z" fill="#fff" />{[118, 130, 142, 154].map((y, i) => <path key={y} d={`M80 ${y}h${[80, 64, 76, 42][i]}`} stroke="#C9D6E6" strokeWidth="4" strokeLinecap="round" />)}</g><rect x="56" y="98" width="128" height="8" rx="4" fill="#0B1F3D" />{tired && <path className="sweat" d="M158 60q7 9 0 13t-7-4q1-5 7-9z" fill="#C4E2FF" />}</svg>

/** นิสัย 4 ข้อ ใบหน้าของเจ้าตัวเลื่อนไปตามเปอร์เซ็นต์จริง */
function Traits({ f, face }: { f: Facts; face: ReactNode }) {
  const list: [string, string, string, number][] = [
    ['ดองไว้ก่อน', 'ปิดให้จบ', 'ปิดงานแล้ว', pct(f.done, f.n)],
    ['เชื่อใจกันนะ', 'มีรูปยืนยัน', 'งานเสร็จที่มีภาพ', pct(f.shown, f.done)],
    ['ทำทุกเรื่อง', 'ปักหลักเรื่องเดียว', f.top ? join('งานเรื่อง', f.top.name) : 'งานเรื่องเดียว', pct(f.top?.n ?? 0, f.n)],
    ['สร้างของใหม่', 'ไล่แก้บั๊ก', 'งานแก้บั๊ก', pct(f.bugs, f.n)]]
  return <ul className="traits">{list.map(([l, r, name, v]) => <li key={name}><p><span>{l}</span><b>{name} {v}%</b><span>{r}</span></p><div className="rail" aria-hidden="true"><i style={{ '--v': v / 100 } as CSSProperties}>{face}</i></div></li>)}</ul>
}

export function Persona({ tasks, boards, notes, finished, face }: { tasks: Task[]; boards: Board[]; notes: Map<string, number>; finished: Map<string, number>; face: ReactNode }) {
  const [ref, seen] = useSeen<HTMLElement>()
  if (tasks.length < MIN) return <section className="title-card none"><div><p className="kick">ฉายาในบอร์ด</p><h2>ยังไม่มีฉายา</h2><p>มีครบ {MIN} งานเมื่อไร จะตั้งให้ทันที</p></div></section>
  const f = read(tasks, boards, notes), [a, b] = f.sides, pages = Math.round(f.chars / PAGE), lead = f.areas[1] ? Math.floor(f.areas[0].n / f.areas[1].n) : 0
  const works = tasks.filter(t => t.status === 'done' && t.after_img).sort((x, y) => (finished.get(y.id) ?? 0) - (finished.get(x.id) ?? 0)).slice(0, 4)
  return <>
    <section ref={ref} className={`title-card${seen ? ' in' : ''}`}>
      <div><p className="kick">ฉายาในบอร์ด</p><h2>{f.title}</h2><p>{!f.open ? `งานเข้ามา ${n0(f.n)} งาน ไม่มีงานไหนหนีรอด` : f.done / f.n >= 0.8 ? `งานเข้ามา ${n0(f.n)} งาน หนีรอดอยู่แค่ ${n0(f.open)} งาน` : `งานเข้ามา ${n0(f.n)} งาน ปิดไปแล้ว ${n0(f.done)} งาน ที่เหลือยังลุ้นอยู่`}</p></div>
      <Traits f={f} face={face} />
    </section>
    <div className="tiles">
      {f.top && <Tile kind="t-area" title={join('ติด', f.top.name, 'หนักมาก')} note={lead >= 2 ? `เยอะกว่าอันดับ 2 เกิน ${n0(lead)} เท่า` : 'อันดับ 2 หายใจรดต้นคออยู่'}><Podium f={f} /></Tile>}
      {b && <Tile kind="t-side" title={a.n === b.n ? 'เป็นกลางสุด ๆ' : join('ใจเอียงไปทาง', a.name)} note={a.n === b.n ? 'ไม่มีฝั่งไหนน้อยใจ' : join('', b.name, 'อย่าเพิ่งน้อยใจ')}><Seesaw f={f} /></Tile>}
      <Tile kind="t-bug" title={!f.bugs ? 'ยังไม่เจอบั๊ก' : f.loose ? 'เจอบั๊กมา' : 'จับบั๊กได้'} big={f.bugs || undefined} unit="ตัว" note={!f.bugs ? 'หรือว่ามันซ่อนเก่ง' : f.loose ? `ยังวิ่งอยู่นอกขวด ${n0(f.loose)} ตัว` : 'อยู่ในขวดครบทุกตัว'}><Jar f={f} /></Tile>
      <Tile kind="t-pic" title={f.pics ? 'มีภาพหลักฐาน' : 'ยังไม่มีภาพหลักฐาน'} big={f.pics || undefined} unit="ภาพ" note={f.pics ? 'ใครไม่เชื่อ กดดูได้เลย' : 'ขอให้เชื่อใจกันไปก่อน'}>
        {!works.length ? <ul className="snaps blank" aria-hidden="true">{[-1, 0, 1, 0].map((look, i) => <li key={i}><span><svg viewBox="0 0 60 60"><rect width="60" height="60" rx="3" fill="#E3DBF0" /><Eyes x={30} y={28} look={look} /></svg></span></li>)}</ul> : <ul className="snaps">{works.map(t => { const bd = boards.find(x => x.id === t.board_id); return bd && <li key={t.id}><a href={`#/b/${bd.slug}/${t.num}`} title={firstLine(t.title)}><img src={imgUrl(t.after_img!)} alt={firstLine(t.title)} loading="lazy" /><span>{keyOf(bd, t as Card)}</span></a></li> })}</ul>}</Tile>
      <Tile kind="t-note" title={pages ? 'โน้ตในงานยาว' : 'โน้ตไม่ถึง 1 หน้า A4'} big={pages || undefined} unit="หน้า A4" note={pages ? `รวม ${n0(f.chars)} ตัวอักษร เครื่องพิมพ์ขอลาพัก` : 'พูดน้อย ทำเลย'}><Printer tired={pages > 0} /></Tile>
    </div>
  </>
}
