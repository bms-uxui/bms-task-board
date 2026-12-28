import { useEffect, useRef, type ReactNode } from 'react'

// Native <dialog>: focus trap, Escape and inert background come for free.
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal() }, [])
  return (
    <dialog ref={ref} className={wide ? 'sheet wide' : 'sheet'} aria-label={title}
      onCancel={e => { if (e.target !== ref.current) return; e.preventDefault(); onClose() }}
      onMouseDown={e => { if (e.target === ref.current) onClose() }}>
      <div className="sheet-in"><h2>{title}</h2>{children}</div>
    </dialog>
  )
}

export function Confirm({ title, text, action, onYes, onNo }: { title: string; text: string; action: string; onYes: () => void; onNo: () => void }) {
  return (
    <Dialog title={title} onClose={onNo}>
      <p className="hint">{text}</p>
      <div className="actions">
        <button type="button" className="btn subtle" onClick={onNo}>ยกเลิก</button>
        <button type="button" className="btn danger" onClick={onYes}>{action}</button>
      </div>
    </Dialog>
  )
}
