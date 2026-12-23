import { useEffect, useRef, useState } from 'react'
import { explainError } from './cameraError'
import { Engine, type Stats } from './engine'

type Status = 'idle' | 'loading' | 'live' | 'error'

const NO_STATS: Stats = { hands: 0, casts: 0, trackingFps: 0, inferenceMs: 0 }

function hint({ hands, casts }: Stats) {
  if (casts > 0) return 'Casting fire'
  if (hands > 0) return 'Point your palm up and spread your fingers'
  return 'Show a hand to the camera'
}

export function App() {
  const video = useRef<HTMLVideoElement>(null)
  const points = useRef<HTMLCanvasElement>(null)
  const effects = useRef<HTMLCanvasElement>(null)
  const engine = useRef<Engine | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [stats, setStats] = useState(NO_STATS)
  const [showPoints, setShowPoints] = useState(true)

  const stop = () => {
    engine.current?.stop()
    engine.current = null
    setStats(NO_STATS)
  }

  useEffect(
    () => () => {
      engine.current?.stop()
    },
    [],
  )

  const start = async () => {
    if (!video.current || !points.current || !effects.current) return
    stop()
    const current = new Engine({
      video: video.current,
      points: points.current,
      effects: effects.current,
    })
    engine.current = current
    current.showPoints = showPoints
    current.onStats = setStats
    const fail = (reason: unknown) => {
      if (engine.current !== current) return
      console.error(reason)
      stop()
      setError(explainError(reason))
      setStatus('error')
    }
    current.onFailure = fail
    setStatus('loading')
    try {
      await current.start()
      if (engine.current === current) setStatus('live')
    } catch (reason) {
      fail(reason)
    }
  }

  return (
    <main data-status={status} data-hands={stats.hands} data-casts={stats.casts}>
      <header>
        <h1>Handcast</h1>
        {status === 'live' && (
          <div className="controls">
            <label>
              <input
                type="checkbox"
                checked={showPoints}
                onChange={(event) => {
                  setShowPoints(event.target.checked)
                  if (engine.current) engine.current.showPoints = event.target.checked
                }}
              />
              Hand points
            </label>
            <button
              className="quiet"
              onClick={() => {
                stop()
                setStatus('idle')
              }}
            >
              Stop camera
            </button>
          </div>
        )}
      </header>

      <div className="stage">
        <div className="mirror" hidden={status !== 'live'}>
          <video ref={video} playsInline muted />
          <canvas ref={effects} />
          <canvas ref={points} />
        </div>
        {status !== 'live' && (
          <div className="intro">
            <h2>Set your hand on fire</h2>
            <p>Raise an open palm to your camera and hold it there.</p>
            {status === 'error' && <p role="alert">{error}</p>}
            <button onClick={() => void start()} disabled={status === 'loading'}>
              {status === 'loading' ? 'Starting…' : status === 'error' ? 'Try again' : 'Turn on camera'}
            </button>
            <p className="note">
              {status === 'loading'
                ? 'The first start downloads about 20 MB.'
                : 'Your video never leaves this device.'}
            </p>
          </div>
        )}
      </div>

      {status === 'live' && (
        <footer>
          <span role="status">{hint(stats)}</span>
          <span className="numbers">
            {stats.trackingFps} tracked frames/s, {stats.inferenceMs} ms each
          </span>
        </footer>
      )}
    </main>
  )
}
