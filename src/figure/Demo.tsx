import { useState } from 'react'
import { BusyHero } from './BusyHero'
import { LOOK } from './look'

/** หน้าลองเล่น เปิดได้เฉพาะตอนพัฒนา: #/figure */
export function Demo() {
  const [n, setN] = useState(Number(new URLSearchParams(location.search).get('n') ?? 1)), [v, setV] = useState({ look: LOOK, name: 'ชื่อพนักงาน', position: 'นักออกแบบ UX/UI' })
  return <main className="home" style={{ maxWidth: 1080 }}><BusyHero count={n} name={v.name} position={v.position} look={v.look} onSave={async x => setV(x)} />
    <div className="seg" role="group" aria-label="จำนวนงาน">{[0, 1, 2, 3, 5].map(i => <button key={i} aria-pressed={n === i} onClick={() => setN(i)}>{i} งาน</button>)}</div></main>
}
