export type EdgeRoute = 'checking' | 'edge' | 'legacy' | 'unavailable'
export async function selectEdgeRoute(enabled: boolean, probe: () => Promise<number>): Promise<EdgeRoute> {
  if (!enabled) return 'legacy'
  try {
    const status = await probe()
    if (status === 200) return 'edge'
    if (status === 401 || status === 403 || status === 404) return 'legacy'
    return 'unavailable'
  } catch { return 'unavailable' }
}
