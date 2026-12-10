export function getSocketUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_SOCKET_URL?.trim()
  if (!configured) return process.env.NODE_ENV === 'development' ? 'http://localhost:3003' : null
  try {
    const url = new URL(configured)
    if (/[*%]/.test(url.hostname) || url.username || url.password ||
      (url.protocol !== 'https:' && !(process.env.NODE_ENV === 'development' && url.protocol === 'http:'))) return null
    return url.origin
  } catch { return null }
}
