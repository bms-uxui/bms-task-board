import { useEffect, useRef } from 'react'
import svg from './mountain.html?raw'
import { LZ, type Card, type Status } from './lib'

// Climber on the mountain trail, ported from the original board.
const MARKUP = { __html: svg }
const TRAIL = 'M300 162 C352 160 422 156 426 144 C430 132 336 132 322 120 C310 108 418 110 422 96 C426 84 386 84 382 74 C379 64 414 62 418 52 C421 46 424 40 426 32'
const { pts, len } = (() => {
  const n = TRAIL.match(/-?\d+(\.\d+)?/g)!.map(Number), pts: [number, number, number][] = []
  let x = n[0], y = n[1], acc = 0
  for (let i = 2; i + 5 < n.length; i += 6) {
    const [x1, y1, x2, y2, x3, y3] = n.slice(i, i + 6)
    for (let k = pts.length ? 1 : 0; k <= 40; k++) {
      const t = k / 40, u = 1 - t, last = pts[pts.length - 1]
      const px = u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, py = u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3
      if (last) acc += Math.hypot(px - last[0], py - last[1])
      pts.push([px, py, acc])
    }
    x = x3; y = y3
  }
  return { pts, len: acc }
})()
function trailAt(f: number) {
  const d = Math.max(0, Math.min(1, f)) * len
  let i = 1; while (i < pts.length - 1 && pts[i][2] < d) i++
  const a = pts[i - 1], b = pts[i], t = b[2] > a[2] ? (d - a[2]) / (b[2] - a[2]) : 0
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, b[0] - a[0], b[1] - a[1]]
}
const pine = (x: number, y: number, h: number) => { const w = h * 0.42; return `<path d="M${x} ${y - h} L${x - w} ${y - h * 0.3} H${x + w}Z M${x} ${y - h * 0.72} L${x - w * 1.25} ${y} H${x + w * 1.25}Z" fill="var(--pine)"/><path d="M${x} ${y - h} L${x + w} ${y - h * 0.3} H${x}Z M${x} ${y - h * 0.72} L${x + w * 1.25} ${y} H${x}Z" fill="var(--pine-sh)"/>` }
const PINES = [[150, 160, 18], [166, 162, 13], [236, 166, 16], [470, 166, 19], [488, 168, 14], [552, 166, 17], [572, 168, 12]].map(p => pine(p[0], p[1], p[2])).join('')
function flag(m: number, f: number) {
  const big = m === 1, [x, y] = big ? [426, 32] : trailAt(m), hit = f >= m - 1e-6, h = big ? 24 : 15, w = big ? 15 : 10
  const c = big ? 'var(--lz-green)' : hit ? 'var(--blue)' : 'var(--ink-3)', right = m !== 0.5
  return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - h}" stroke="var(--ink-2)" stroke-width="1.4" stroke-linecap="round"/><path d="M${x} ${y - h}l${w} ${w * 0.38}-${w} ${w * 0.38}z" fill="${hit || big ? c : 'var(--halo)'}" stroke="${c}" stroke-width="1.3" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="1.8" fill="var(--ink-2)"/><text class="lbl" x="${right ? x + w + 4 : x - 4}" y="${y - h + w * 0.55}" text-anchor="${right ? 'start' : 'end'}">${m * 100}%</text>`
}
export function Climb({ scope, all, filtered, cols }: { scope: Card[]; all: Card[]; filtered: boolean; cols: { id: Status; name: string }[] }) {
  const box = useRef<HTMLDivElement>(null), shown = useRef(0)
  const done = scope.filter(c => c.status === 'done').length, pct = scope.length ? done / scope.length : 0
  const allDone = all.filter(c => c.status === 'done').length
  useEffect(() => {
    const $ = (s: string) => box.current!.querySelector<SVGElement>(s)!
    ;['#clTrail', '#clDoneHalo', '#clDone'].forEach(s => $(s).setAttribute('d', TRAIL)); $('#clPines').innerHTML = PINES
    const draw = (f: number) => {
      const [x, y, dx, dy] = trailAt(f), lean = Math.max(-18, Math.min(18, (Math.atan2(dy, Math.abs(dx) || 1e-6) * 180) / Math.PI * 0.45))
      $('#climber').setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`)
      $('#hiker').setAttribute('transform', `scale(${dx < 0 ? -1.35 : 1.35},1.35) rotate(${lean.toFixed(1)})`)
      for (const s of ['#clDone', '#clDoneHalo']) { $(s).setAttribute('stroke-dasharray', `${(f * 1000).toFixed(1)} 1000`); $(s).style.opacity = f > 0.002 ? '' : '0' }
      $('#clFlags').innerHTML = [0.25, 0.5, 0.75, 1].map(m => flag(m, f)).join('')
    }
    const from = shown.current, t0 = performance.now(); let raf = 0
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { shown.current = pct; draw(pct); return }
    const step = (t: number) => { const k = Math.max(0, Math.min(1, (t - t0) / 900)); shown.current = from + (pct - from) * (1 - Math.pow(1 - k, 3)); draw(shown.current); if (k < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [pct])
  return (
    <section className="climb" aria-label="ความคืบหน้า">
      <div className="climb-info"><span className="climb-eyebrow">ความคืบหน้า</span>
        <div className="climb-pct"><b>{Math.round(pct * 100)}%</b><span>{scope.length ? `เสร็จ ${done} จาก ${scope.length} งาน${filtered ? ' ตามตัวกรอง' : ''}` : 'ยังไม่มีงานในตัวกรองนี้'}</span></div>
        <span className="climb-all">{filtered ? `ทั้งบอร์ด ${all.length ? Math.round((allDone / all.length) * 100) : 0}% (${allDone}/${all.length})` : pct >= 1 && scope.length ? 'ถึงยอดเขาแล้ว' : ''}</span>
        <div className="camps">{cols.map(s => <span key={s.id} className={`lz lz-${LZ[s.id]}`}>{s.name} {scope.filter(c => c.status === s.id).length}</span>)}</div></div>
      <div className="climb-svg" ref={box} dangerouslySetInnerHTML={MARKUP} />
    </section>
  )
}
