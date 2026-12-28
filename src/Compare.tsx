import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { imgUrl, type Card } from './lib'

type Mode = 'slide' | 'side' | 'flip'
const MODES: [Mode, string][] = [['slide', 'เลื่อนเทียบ'], ['side', 'คู่กัน'], ['flip', 'สลับ']]
const HINT: Record<Mode, string> = {
  slide: 'ลากบนภาพ หรือกดลูกศรซ้ายขวา เพื่อเลื่อนเส้นแบ่ง', side: 'ภาพก่อนแก้อยู่ซ้าย หลังแก้อยู่ขวา', flip: 'แตะภาพหรือกด Space เพื่อสลับก่อนกับหลัง',
}
export function Compare({ card, label, onClose }: { card: Card; label: string; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('slide'); const [pos, setPos] = useState(50); const [after, setAfter] = useState(true)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal() }, [])
  const b = imgUrl(card.before_img!), a = imgUrl(card.after_img!)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setPos(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)))
  }
  return (
    <dialog ref={ref} className="cmp" aria-label="เทียบภาพก่อนและหลังแก้" onCancel={e => { e.preventDefault(); onClose() }}
      onKeyDown={e => {
        if (mode === 'slide' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) setPos(p => Math.max(0, Math.min(100, p + (e.key === 'ArrowLeft' ? -5 : 5))))
        if (mode === 'flip' && e.key === ' ') { e.preventDefault(); setAfter(v => !v) }
      }}>
      <div className="cmp-top"><h3>{label}</h3>
        <div className="seg" role="group" aria-label="วิธีเทียบ">{MODES.map(([m, n]) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{n}</button>)}</div>
        <button type="button" className="cmp-x" aria-label="ปิด" onClick={onClose}>✕</button></div>
      <div className="cmp-stage">
        {mode === 'slide' && <div className="cmp-slide" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); move(e) }} onPointerMove={e => { if (e.buttons) move(e) }}>
          <img src={a} alt="หลังแก้" draggable={false} /><img src={b} alt="ก่อนแก้" className="over" draggable={false} style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
          <i className="cmp-line" style={{ left: `${pos}%` }} /><span className="cmp-tag l">ก่อนแก้</span><span className="cmp-tag r">หลังแก้</span></div>}
        {mode === 'side' && <div className="cmp-side"><figure><figcaption>ก่อนแก้</figcaption><img src={b} alt="ก่อนแก้" /></figure><figure><figcaption>หลังแก้</figcaption><img src={a} alt="หลังแก้" /></figure></div>}
        {mode === 'flip' && <div className="cmp-slide" onClick={() => setAfter(v => !v)}><img src={after ? a : b} alt={after ? 'หลังแก้' : 'ก่อนแก้'} /><span className="cmp-tag l">{after ? 'หลังแก้' : 'ก่อนแก้'}</span></div>}
      </div>
      <p className="cmp-hint">{HINT[mode]}</p>
    </dialog>
  )
}
