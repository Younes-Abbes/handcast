import { download } from './download'
import type { Step } from './script'
import { summarise, type Session } from './session'

interface Props {
  script: readonly Step[]
  session: Session
  onExit: () => void
}

export function Summary({ script, session, onExit }: Props) {
  return (
    <section className="card" data-mode="done">
      <h2>All done, thank you</h2>
      <p>
        Your ID is <strong className="id">{session.personId}</strong>. Take a photo of it: you need
        it to have your recording deleted, or to record again.
      </p>
      <button onClick={() => { download(session) }}>Download the file</button>
      <table>
        <thead>
          <tr>
            <th>Sign</th>
            <th>Good takes</th>
            <th>Hand lost</th>
          </tr>
        </thead>
        <tbody>
          {summarise(script, session.takes).map(({ sign, title, wanted, usable, failed }) => (
            <tr key={sign}>
              <td>{title}</td>
              <td>
                {usable} of {wanted}
              </td>
              <td>{failed}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="quiet" onClick={onExit}>
        Back to start
      </button>
    </section>
  )
}
