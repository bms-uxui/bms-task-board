import { useCallback, useEffect, useState } from 'react'
import { sb, errText, type Board, type Member } from './lib'
import { Confirm, Dialog } from './Dialog'

export function Members({ board, uid, onClose }: { board: Board; uid: string; onClose: () => void }) {
  const [list, setList] = useState<Member[] | null>(null)
  const [link, setLink] = useState(''); const [copied, setCopied] = useState(false); const [err, setErr] = useState('')
  const [out, setOut] = useState<Member | null>(null)
  const load = useCallback(async () => {
    const { data, error } = await sb.from('kb_members').select('user_id,role,display_name').eq('board_id', board.id).order('created_at')
    if (error) setErr(errText(error)); else setList(data as Member[])
  }, [board.id])
  useEffect(() => { load() }, [load])
  const invite = async () => {
    setErr(''); setCopied(false)
    const { data, error } = await sb.rpc('kb_create_invite', { p_board: board.id })
    if (error) return setErr(errText(error))
    setLink(`${location.origin}${location.pathname}#/invite/${data}`)
  }
  return (
    <Dialog title="สมาชิก" onClose={onClose}>
      <ul className="people">{list?.map(m => <li key={m.user_id}><span><b>{m.display_name}</b><small>{m.role === 'owner' ? 'เจ้าของบอร์ด' : 'แก้ไขได้'}</small></span>
        {m.user_id !== uid && <button type="button" className="mini del" onClick={() => setOut(m)}>เอาออก</button>}</li>)}</ul>
      {link ? <div className="stack"><label>ลิงก์เชิญ<input readOnly value={link} onFocus={e => e.target.select()} /><small>ใช้ได้ 1 คน ภายใน 7 วัน</small></label>
        <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true) } catch { setErr('คัดลอกไม่ได้ เลือกข้อความในช่องแล้วคัดลอกเอง') } }}>{copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</button></div>
        : <button type="button" className="btn" onClick={invite}>สร้างลิงก์เชิญ</button>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="actions"><button type="button" className="btn subtle" onClick={onClose}>ปิด</button></div>
      {out && <Confirm title={`เอา ${out.display_name} ออกไหม`} text="จะแก้ไขบอร์ดนี้ไม่ได้อีก แต่ยังดูผ่านลิงก์ได้" action="เอาออก" onNo={() => setOut(null)} onYes={async () => {
        const { error } = await sb.from('kb_members').delete().eq('board_id', board.id).eq('user_id', out.user_id)
        setOut(null); if (error) setErr(errText(error)); else load()
      }} />}
    </Dialog>
  )
}
