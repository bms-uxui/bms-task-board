import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { firstLine, imgUrl, keyOf, type Board, type Card } from './lib'
import { n0, type Task } from './Stats'
import './persona.css'

const MIN = 5, PAGE = 2000, LONG = 200 // ตั้งฉายาเมื่อมีครบ 5 งาน / 1 หน้า A4 คิด 2,000 ตัวอักษร / โน้ตยาวคือ 200 ตัวอักษรขึ้นไป
const pct = (a: number, b: number) => (b ? Math.floor(a / b * 100) : 0)
/** ความยาวโน้ตของแต่ละงาน กับงานที่มีงานย่อย */
export type Extra = { notes: Map<string, number>; split: Set<string> }

/** ทุกตัวเลขและฉายาคิดจากการ์ดของคนนี้ (ไม่รวมงานย่อย) ใช้แต่เรื่องที่ทุกบอร์ดมีเหมือนกัน ไม่อ่านชื่องาน ฝั่ง หรือส่วนงาน */
export function read(tasks: Task[], { notes, split }: Extra) {
  const n = tasks.length, of = (s: Task['status']) => tasks.filter(t => t.status === s).length, len = (t: Task) => notes.get(t.id) ?? 0
  const done = of('done'), doing = of('doing'), shown = pct(tasks.filter(t => t.status === 'done' && t.after_img).length, done), long = pct(tasks.filter(t => len(t) >= LONG).length, n), parts = pct(tasks.filter(t => split.has(t.id)).length, n)
  const lead = done / n >= 0.9 ? 'นักปิดจ๊อบ' : done / n >= 0.6 ? 'ตัวตึง' : (doing + of('todo')) / n >= 0.5 ? 'นักสะสมงาน' : 'คนขยัน'
  const style = [{ v: shown, name: 'สายหลักฐานแน่น' }, { v: long, name: 'สายเล่าละเอียด' }, { v: parts, name: 'สายซอยงาน' }].filter(x => x.v >= 50).sort((a, b) => b.v - a.v)[0]
  return {
    n, done, doing, review: of('review'), open: n - done, closed: pct(done, n), shown, long, parts, lead, style: style?.name ?? 'สายลุยเงียบ ๆ',
    pics: tasks.reduce((a, t) => a + +!!t.before_img + +!!t.after_img, 0), chars: tasks.reduce((a, t) => a + len(t), 0),
  }
}
type Facts = ReturnType<typeof read>
export function nickname(tasks: Task[], extra: Extra) { if (tasks.length < MIN) return ''; const f = read(tasks, extra); return f.lead + f.style }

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

/** งาน 1 ชิ้นในทุกภาพ */
const Sheet = ({ x, y, r = 0, s = 1 }: { x: number; y: number; r?: number; s?: number }) => <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><rect x="-8" y="-9" width="16" height="18" rx="3" fill="#fff" /><path d="M-4-3.5h8M-4 .5h8M-4 4.5h4" stroke="#7FA3CC" strokeWidth="1.8" strokeLinecap="round" /></g>

/** งู 1 ปล้องคือ 1 งานที่เสร็จ งานที่เหลือวางรออยู่ข้างหน้า */
const X0 = 34, X1 = 366, Y0 = 24, ROW = 36, TURN = Math.PI * ROW / 2, LINE = X1 - X0, ROWS = 5, FULL = ROWS * LINE + (ROWS - 1) * TURN
const TRACK = `M${X0} ${Y0}` + Array.from({ length: ROWS }, (_, i) => `H${i % 2 ? X0 : X1}` + (i < ROWS - 1 ? `a${ROW / 2} ${ROW / 2} 0 0 ${i % 2 ? 0 : 1} 0 ${ROW}` : '')).join('')
function along(d: number) {
  const row = Math.min(ROWS - 1, Math.floor(d / (LINE + TURN))), rest = d - row * (LINE + TURN), dir = row % 2 ? -1 : 1, y = Y0 + row * ROW
  if (rest <= LINE) return { x: (dir > 0 ? X0 : X1) + dir * rest, y, dir }
  const a = (rest - LINE) / (ROW / 2)
  return { x: (dir > 0 ? X1 : X0) + dir * Math.sin(a) * ROW / 2, y: y + ROW / 2 - Math.cos(a) * ROW / 2, dir: a > Math.PI / 2 ? -dir : dir }
}
const perRing = (f: Facts) => Math.ceil(f.done / 300) || 1
function Snake({ f }: { f: Facts }) {
  const food = Math.min(f.open, 10), rings = Math.ceil(f.done / perRing(f)), ring = Math.min(24, (FULL - 34 - food * 22) / Math.max(1, rings)), len = Math.max(16, rings * ring), h = along(len), low = Math.max(h.y, food ? along(len + 34 + (food - 1) * 22).y : 0) + 28 // งูสั้นใช้แถวเดียว ไม่เหลือที่ว่างข้างใต้
  return <svg className="snake" viewBox={`0 0 400 ${low}`} aria-hidden="true"><mask id="grow" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="196"><path className="grow" d={TRACK} fill="none" stroke="#fff" strokeWidth="26" strokeLinecap="round" strokeDasharray={`${len} ${FULL * 2}`} style={{ '--len': len } as CSSProperties} /></mask>
    {Array.from({ length: food }, (_, i) => { const p = along(len + 34 + i * 22); return <Sheet key={i} x={p.x} y={p.y} r={i % 2 ? 9 : -9} /> })}
    <g mask="url(#grow)" fill="none" strokeWidth="24"><path d={TRACK} stroke="#2F7D59" strokeLinecap="round" /><path d={TRACK} stroke="#56BB89" strokeDasharray={`${ring} ${ring}`} /></g>
    <g transform={`translate(${h.x} ${h.y})`}><g className="head"><path className="tongue" d={`M${h.dir * 16} 6h${h.dir * 12}m0 0l${h.dir * 5}-4m${h.dir * -5} 4l${h.dir * 5} 4`} fill="none" stroke="#D93A2B" strokeWidth="3" strokeLinecap="round" /><rect x="-20" y="-17" width="40" height="34" rx="16" fill="#2F7D59" /><Eyes x={h.dir * 3} y={-3} s={0.95} look={h.dir} /></g></g></svg>
}

/** จำนวนแผ่นที่ลอยอยู่คืองานที่กำลังทำ */
function Juggle({ n }: { n: number }) {
  const show = Math.min(n, 8), hot = n >= 4
  return <svg className="juggle" viewBox="0 0 200 178" aria-hidden="true"><g className="spin" style={{ '--t': `${hot ? 3.2 : 5}s` } as CSSProperties}>{Array.from({ length: show }, (_, i) => { const a = i / show * Math.PI * 2 - Math.PI / 2; return <Sheet key={i} x={100 + Math.cos(a) * 45} y={62 + Math.sin(a) * 45} s={1.5} r={i * 47 % 40 - 20} /> })}</g>
    <path d={n ? 'M66 150Q34 140 40 98M134 150Q166 140 160 98' : 'M66 142Q44 152 46 178M134 142Q156 152 154 178'} fill="none" stroke="#0F3260" strokeWidth="13" strokeLinecap="round" /><rect x="60" y="92" width="80" height="110" rx="34" fill="#194987" /><Eyes x={100} y={122} s={1.25} look={0} />
    {hot && <path d="M86 103l-10 4M114 103l10 4" stroke="#0B1F3D" strokeWidth="4" strokeLinecap="round" />}<path d={hot ? 'M92 150q8-8 16 0' : 'M88 145q12 12 24 0'} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></svg>
}

/** คนที่นั่งบนม้านั่งคืองานที่รอตรวจ */
function Queue({ n }: { n: number }) {
  const show = n > 6 ? 5 : n, start = 160 - (Math.min(n, 6) - 1) * 24
  return <svg className="queue" viewBox="0 0 320 160" aria-hidden="true"><circle cx="36" cy="26" r="20" fill="#fff" /><circle cx="36" cy="26" r="20" fill="none" stroke="#194987" strokeWidth="5" /><path className="hand" d="M36 26V14" stroke="#F47451" strokeWidth="3.5" strokeLinecap="round" /><path d="M36 26l8 5" stroke="#0F3260" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M34 122v38M286 122v38" stroke="#0F3260" strokeWidth="9" /><rect x="12" y="112" width="296" height="13" rx="6.5" fill="#A86C48" />
    {Array.from({ length: show }, (_, i) => { const x = start + i * 48, nap = i % 3 === 1; return <g key={i}><g className="legs" style={{ animationDelay: `${-i * 0.37}s` }}><path d={`M${x - 8} 118v22h-5M${x + 8} 118v22h5`} fill="none" stroke="#0F3260" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g><g transform={nap ? `rotate(9 ${x} 114)` : undefined}><path d={`M${x - 20} 58a6 6 0 0 1 6-6h22l12 12v44a6 6 0 0 1-6 6h-28a6 6 0 0 1-6-6z`} fill="#fff" /><path d={`M${x + 8} 52v8a4 4 0 0 0 4 4h8z`} fill="#8FB4DC" />
      {nap ? <path d={`M${x - 12} 80q5 5 9 0M${x + 3} 80q5 5 9 0`} fill="none" stroke="#1B2A41" strokeWidth="3" strokeLinecap="round" /> : <Eyes x={x} y={80} s={0.85} look={i % 3 ? 0.9 : -0.2} />}<path d={nap ? `M${x - 3} 97h6` : `M${x - 5} 99q5-5 10 0`} fill="none" stroke="#1B2A41" strokeWidth="3" strokeLinecap="round" /></g>{nap && <text className="zz" x={x + 14} y="44">Zz</text>}</g> })}
    {n > 6 && <text className="more" x={start + 5 * 48} y="92" textAnchor="middle">+{n0(n - 5)}</text>}</svg>
}

const Printer = ({ tired }: { tired: boolean }) => <svg className="printer" viewBox="0 0 240 180" aria-hidden="true"><path d="M74 14h92v46H74z" fill="#fff" /><path d="M86 26h52M86 36h66" stroke="#C9D6E6" strokeWidth="4" strokeLinecap="round" /><rect x="34" y="48" width="172" height="76" rx="16" fill="#194987" /><rect x="34" y="92" width="172" height="32" rx="14" fill="#0F3260" /><circle cx="186" cy="66" r="5" fill="#FFC457" />
  <Eyes x={120} y={72} s={1.15} look={-0.4} />{tired && <path d="M106 53l-11 4M134 53l11 4" stroke="#0B1F3D" strokeWidth="4" strokeLinecap="round" />}
  <g className="paper"><path d="M66 104h108v64q-9 8-18 0t-18 0-18 0-18 0-18 0-18 0z" fill="#fff" />{[118, 130, 142, 154].map((y, i) => <path key={y} d={`M80 ${y}h${[80, 64, 76, 42][i]}`} stroke="#C9D6E6" strokeWidth="4" strokeLinecap="round" />)}</g><rect x="56" y="98" width="128" height="8" rx="4" fill="#0B1F3D" />{tired && <path className="sweat" d="M158 60q7 9 0 13t-7-4q1-5 7-9z" fill="#C4E2FF" />}</svg>

/** นิสัย 4 ข้อ ใบหน้าของเจ้าตัวเลื่อนไปตามเปอร์เซ็นต์จริง */
function Traits({ f, face }: { f: Facts; face: ReactNode }) {
  const list: [string, string, string, number][] = [
    ['ดองไว้ก่อน', 'ปิดให้จบ', 'ปิดงานแล้ว', f.closed],
    ['เชื่อใจกันนะ', 'มีรูปยืนยัน', 'งานเสร็จที่มีภาพ', f.shown],
    ['พูดน้อย', 'เล่าละเอียด', 'งานที่โน้ตยาว', f.long],
    ['กินคำโต', 'ซอยเป็นชิ้น', 'งานที่แตกงานย่อย', f.parts]]
  return <ul className="traits">{list.map(([l, r, name, v]) => <li key={name}><p><span>{l}</span><b>{name} {v}%</b><span>{r}</span></p><div className="rail" aria-hidden="true"><i style={{ '--v': v / 100 } as CSSProperties}>{face}</i></div></li>)}</ul>
}

export function Persona({ tasks, boards, extra, finished, face }: { tasks: Task[]; boards: Board[]; extra: Extra; finished: Map<string, number>; face: ReactNode }) {
  const [ref, seen] = useSeen<HTMLElement>()
  if (tasks.length < MIN) return <section className="title-card none"><div><p className="kick">ฉายาในบอร์ด</p><h2>ยังไม่มีฉายา</h2><p>มีครบ {MIN} งานเมื่อไร จะตั้งให้ทันที</p></div></section>
  const f = read(tasks, extra), pages = Math.round(f.chars / PAGE), k = perRing(f)
  const works = tasks.filter(t => t.status === 'done' && t.after_img).sort((x, y) => (finished.get(y.id) ?? 0) - (finished.get(x.id) ?? 0)).slice(0, 4)
  return <>
    <section ref={ref} className={`title-card${seen ? ' in' : ''}`}>
      <div><p className="kick">ฉายาในบอร์ด</p><h2><span>{f.lead}</span><span>{f.style}</span></h2><p>{!f.open ? `งานเข้ามา ${n0(f.n)} งาน ไม่มีงานไหนหนีรอด` : f.done / f.n >= 0.8 ? `งานเข้ามา ${n0(f.n)} งาน หนีรอดอยู่แค่ ${n0(f.open)} งาน` : `งานเข้ามา ${n0(f.n)} งาน ปิดไปแล้ว ${n0(f.done)} งาน ที่เหลือยังลุ้นอยู่`}</p></div>
      <Traits f={f} face={face} />
    </section>
    <div className="tiles">
      <Tile kind="t-done" title="ปิดงานไปแล้ว" big={f.done} unit="งาน" note={!f.done ? 'งูยังไม่ได้กินสักงาน' : `1 ปล้องคือ ${n0(k)} งาน ${f.open ? `เหลือให้กินอีก ${n0(f.open)} งาน` : 'กินเรียบไม่เหลือ'}`}><Snake f={f} /></Tile>
      <Tile kind="t-wait" title={f.review ? 'นั่งรอตรวจอยู่' : 'ไม่มีงานรอตรวจ'} big={f.review || undefined} unit="งาน" note={!f.review ? 'ม้านั่งว่าง เชิญนั่งพักได้' : f.review > 1 ? 'บางงานเริ่มหลับแล้ว' : 'นั่งคนเดียว เหงานิดหน่อย'}><Queue n={f.review} /></Tile>
      <Tile kind="t-hand" title={f.doing ? 'กำลังทำพร้อมกัน' : 'ตอนนี้มือว่าง'} big={f.doing || undefined} unit="งาน" note={!f.doing ? 'มีอะไรให้ช่วย ยื่นมาได้เลย' : f.doing === 1 ? 'ทีละงาน ใจเย็น ๆ' : f.doing < 4 ? 'ยังรับไหวอยู่' : 'มือเริ่มพันกันแล้ว'}><Juggle n={f.doing} /></Tile>
      <Tile kind="t-pic" title={f.pics ? 'มีภาพหลักฐาน' : 'ยังไม่มีภาพหลักฐาน'} big={f.pics || undefined} unit="ภาพ" note={f.pics ? 'ใครไม่เชื่อ กดดูได้เลย' : 'ขอให้เชื่อใจกันไปก่อน'}>
        {!works.length ? <ul className="snaps blank" aria-hidden="true">{[-1, 0, 1, 0].map((look, i) => <li key={i}><span><svg viewBox="0 0 60 60"><rect width="60" height="60" rx="3" fill="#E3DBF0" /><Eyes x={30} y={28} look={look} /></svg></span></li>)}</ul> : <ul className="snaps">{works.map(t => { const bd = boards.find(x => x.id === t.board_id); return bd && <li key={t.id}><a href={`#/b/${bd.slug}/${t.num}`} title={firstLine(t.title)}><img src={imgUrl(t.after_img!)} alt={firstLine(t.title)} loading="lazy" /><span>{keyOf(bd, t as Card)}</span></a></li> })}</ul>}</Tile>
      <Tile kind="t-note" title={pages ? 'โน้ตในงานยาว' : 'โน้ตไม่ถึง 1 หน้า A4'} big={pages || undefined} unit="หน้า A4" note={pages ? `รวม ${n0(f.chars)} ตัวอักษร เครื่องพิมพ์ขอลาพัก` : 'พูดน้อย ทำเลย'}><Printer tired={pages > 0} /></Tile>
    </div>
  </>
}
