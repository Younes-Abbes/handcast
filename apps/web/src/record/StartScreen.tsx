import { useState } from 'react'
import { download } from './download'
import { CONSENT_VERSION, isPersonId, newId, type Session } from './session'

interface Props {
  practice: boolean
  saved: readonly Session[]
  onStart: (session: Session) => void
  onDelete: (session: Session) => void
}

export function StartScreen({ practice, saved, onStart, onDelete }: Props) {
  const [agreed, setAgreed] = useState(false)
  const [light, setLight] = useState('')
  const [existingId, setExistingId] = useState('')
  const [deleting, setDeleting] = useState('')
  const id = existingId.trim().toLowerCase()
  const idProblem = id !== '' && !isPersonId(id)

  const start = () => {
    onStart({
      format: 1,
      sessionId: newId('s'),
      personId: id || newId('p'),
      practice,
      consent: { version: CONSENT_VERSION, at: new Date().toISOString() },
      light,
      video: { width: 0, height: 0 },
      takes: [],
    })
  }

  return (
    <>
      <section className="card">
        <h2>Record hand signs</h2>
        {practice && <p role="note">Practice run: one short take of each sign.</p>}
        <p>
          You’ll make eight hand signs, then move normally for five minutes. It takes about 15
          minutes, and you can stop at any time.
        </p>
        <ul>
          <li>
            <strong>Saved:</strong> the position of 21 points on each hand, the time, the lighting
            you pick below, and a random ID.
          </li>
          <li>
            <strong>Never saved:</strong> video, pictures, sound or your name.
          </li>
          <li>
            <strong>Used for:</strong> teaching and testing Handcast’s sign recognition. The trained
            model and overall scores may be published. Your recording will not be.
          </li>
          <li>
            <strong>Changing your mind:</strong> give your ID to the person who invited you. They
            will delete your recording and leave it out of future training.
          </li>
        </ul>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            start()
          }}
        >
          <label className="field">
            Lighting in this room
            <select required value={light} onChange={(event) => { setLight(event.target.value) }}>
              <option value="" disabled>
                Choose one
              </option>
              <option value="daylight">Daylight</option>
              <option value="lamp">Lamp or ceiling light</option>
              <option value="dim">Dim</option>
              <option value="backlit">Bright window or lamp behind me</option>
            </select>
          </label>
          <label className="field">
            Recorded before? Enter your ID (optional)
            <input
              value={existingId}
              placeholder="p-1a2b3c4d"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={idProblem}
              onChange={(event) => { setExistingId(event.target.value) }}
            />
          </label>
          {idProblem && <p role="alert">An ID looks like p-1a2b3c4d. Leave this empty if it’s your first time.</p>}
          <label className="check">
            <input type="checkbox" required checked={agreed} onChange={(event) => { setAgreed(event.target.checked) }} />
            I’m 18 or older and I agree to this recording.
          </label>
          <button type="submit" disabled={!agreed || !light || idProblem}>
            Turn on camera
          </button>
        </form>
      </section>

      {saved.length > 0 && (
        <section className="card">
          <h2>Saved on this device</h2>
          <ul className="saved">
            {saved.map((session) => (
              <li key={session.sessionId}>
                <span>
                  <strong className="id">{session.personId}</strong>{' '}
                  <span className="note">
                    {new Date(session.consent.at).toLocaleString()}, {session.takes.length} takes
                    {session.practice && ', practice'}
                  </span>
                </span>
                <span className="actions">
                  <button className="quiet" onClick={() => { onStart(session) }}>
                    Continue
                  </button>
                  <button className="quiet" onClick={() => { download(session) }}>
                    Download
                  </button>
                  <button
                    className="quiet"
                    onBlur={() => { setDeleting('') }}
                    onClick={() => {
                      if (deleting === session.sessionId) onDelete(session)
                      else setDeleting(session.sessionId)
                    }}
                  >
                    {deleting === session.sessionId ? 'Really delete?' : 'Delete'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
