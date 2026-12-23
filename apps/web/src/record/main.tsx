import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../style.css'
import './record.css'
import { RecordingScreen } from './RecordingScreen'
import { PRACTICE_SCRIPT, SCRIPT } from './script'
import type { Session } from './session'
import { StartScreen } from './StartScreen'
import { deleteSession, loadSessions } from './store'

const practice = new URLSearchParams(location.search).has('practice')

function RecordApp() {
  const [session, setSession] = useState<Session | null>(null)
  const [saved, setSaved] = useState<Session[]>([])

  useEffect(() => {
    if (session) return
    let current = true
    loadSessions().then(
      (sessions) => {
        if (current) setSaved(sessions.sort((a, b) => b.consent.at.localeCompare(a.consent.at)))
      },
      (error: unknown) => {
        console.error(error)
      },
    )
    return () => {
      current = false
    }
  }, [session])

  return (
    <main className="record">
      <header>
        <h1>Handcast recorder</h1>
      </header>
      {session ? (
        <RecordingScreen
          session={session}
          script={session.practice ? PRACTICE_SCRIPT : SCRIPT}
          onExit={() => { setSession(null) }}
        />
      ) : (
        <StartScreen
          practice={practice}
          saved={saved}
          onStart={setSession}
          onDelete={({ sessionId }) => {
            deleteSession(sessionId).then(
              () => { setSaved((all) => all.filter((item) => item.sessionId !== sessionId)) },
              (error: unknown) => { console.error(error) },
            )
          }}
        />
      )}
    </main>
  )
}

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root')
createRoot(root).render(
  <StrictMode>
    <RecordApp />
  </StrictMode>,
)
