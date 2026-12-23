/** Turns a camera or tracking failure into something the visitor can act on. */
export function explainError(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
      return 'Camera access is blocked. Allow it in your browser’s address bar, then try again.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera was found. Plug one in, then try again.'
    case 'NotReadableError':
      return 'Another app is using your camera. Close it, then try again.'
    default:
      return error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.'
  }
}
