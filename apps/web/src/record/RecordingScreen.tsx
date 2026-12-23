import { useEffect, useRef, useState } from 'react'
import { explainError } from '../cameraError'
import { Recorder, type Snapshot } from './recorder'
import type { Step } from './script'
import type { Session } from './session'
import { Summary } from './Summary'

interface Props {
  script: readonly Step[]
  session: Session
  onExit: () => void
}

export function RecordingScreen({ script, session, onExit }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const recorder = useRef<Recorder | null>(null)
  const [initial] = useState(session)
  const [state, setState] = useState<Snapshot | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!video.current || !canvas.current) return
    const current = new Recorder(video.current, canvas.current, script, initial)
    recorder.current = current
    const fail = (reason: unknown) => {
      if (recorder.current !== current) return
      console.error(reason)
      current.stop()
      setError(explainError(reason))
    }
    current.onChange = setState
    current.onFailure = fail
    current.start().catch(fail)
    return () => {
      recorder.current = null
      current.stop()
    }
  }, [script, initial])

  const mode = state?.mode ?? 'loading'
  const next = state?.next
  const takes = state?.session.takes.length ?? 0

  if (error) {
    return (
      <section className="card">
        <h2>Recording stopped</h2>
        <p role="alert">{error}</p>
        <p>Every finished take is saved. Go back and choose Continue.</p>
        <button onClick={onExit}>Go back</button>
      </section>
    )
  }

  if (state && mode === 'done') {
    return <Summary script={script} session={state.session} onExit={onExit} />
  }

  return (
    <section className="recording" data-mode={mode} data-sign={next?.step.sign}>
      <div className="stage">
        <div className="mirror" hidden={mode === 'loading'}>
          <video ref={video} playsInline muted />
          <canvas ref={canvas} />
        </div>
        {mode === 'loading' && <p>Starting the camera…</p>}
        {mode !== 'loading' && (
          <div className={mode === 'recording' ? 'signal go' : 'signal'} role="status">
            {mode === 'brief' && 'Press Start or the space bar'}
            {mode === 'ready' && 'Get ready'}
            {mode === 'recording' && `Go! ${state?.secondsLeft ?? ''}`}
          </div>
        )}
      </div>

      {next && mode !== 'loading' && (
        <div className="guide">
          <p className="note">
            Part {next.index + 1} of {script.length}, take {next.done + 1} of {next.step.cues.length}
          </p>
          <h2>{next.step.title}</h2>
          <p>{next.step.how}</p>
          <p className="cue">{next.cue}</p>
          {state?.lost && <p role="alert">The camera lost your hand. Please do that one again.</p>}
          {state?.slow && (
            <p role="alert">Tracking is slow. Close other programs and plug in the charger.</p>
          )}
          {state?.saveFailed && (
            <p role="alert">This browser can’t save. Keep the tab open and download at the end.</p>
          )}
          <div className="actions">
            {mode === 'brief' ? (
              <button autoFocus key={next.index} onClick={() => recorder.current?.begin()}>
                Start
              </button>
            ) : (
              <button onClick={() => recorder.current?.pause()}>Pause</button>
            )}
            <button className="quiet" disabled={!takes} onClick={() => recorder.current?.undo()}>
              Undo last take
            </button>
            <button className="quiet" onClick={onExit}>
              Save and exit
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
