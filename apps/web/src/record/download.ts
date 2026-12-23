import { fileName, type Session } from './session'

export function download(session: Session) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(session)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName(session)
  link.click()
  // Give the browser time to start reading the file.
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 60_000)
}
