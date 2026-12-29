import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Session } from '@supabase/supabase-js'
import { sb } from './lib'
import { Invite, Login } from './Account'
import { Home } from './Home'
import { SharedProfile } from './ShareProfile'
import { BoardPage } from './BoardPage'
import { Demo } from './figure/Demo'
import './board.css'
import './extra.css'

const read = () => location.hash.replace(/^#\/?/, '').split('/')

function App() {
  const [route, setRoute] = useState(read)
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => { window.removeEventListener('hashchange', on); data.subscription.unsubscribe() }
  }, [])
  if (session === undefined) return <p className="loading">กำลังโหลด</p>
  const [page, arg, num] = route
  const uid = session?.user.id ?? null
  if (page === 'b' && arg) return <BoardPage key={[arg, uid, num].join()} slug={arg} uid={uid} open={Number(num) || null} />
  if (page === 'invite' && arg) return <Invite token={arg} session={session} />
  if (page === 's' && arg) return <SharedProfile key={arg} token={arg} />
  if (import.meta.env.DEV && page === 'figure') return <Demo />
  if (page === 'login') return <Login back={arg} session={session} />
  const who = (page === 'p' && arg) || uid
  return session && who ? <Home key={who} session={session} id={who} /> : <Login session={session} />
}
createRoot(document.getElementById('root')!).render(<App />)
