import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Session } from '@supabase/supabase-js'
import { sb } from './lib'
import { Home, Invite, Login } from './Account'
import { BoardPage } from './BoardPage'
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
  const [page, arg] = route
  const uid = session?.user.id ?? null
  if (page === 'b' && arg) return <BoardPage key={arg + uid} slug={arg} uid={uid} />
  if (page === 'invite' && arg) return <Invite token={arg} session={session} />
  if (page === 'login') return <Login back={arg} session={session} />
  return session ? <Home session={session} /> : <Login session={session} />
}
createRoot(document.getElementById('root')!).render(<App />)
