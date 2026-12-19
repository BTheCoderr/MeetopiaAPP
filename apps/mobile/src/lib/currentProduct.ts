import { api } from './api'
import type { BlockRecord, ConnectionMessage, ConnectionSummary, NotificationItem } from '../types/currentProduct'
import type { ChemistryPassport, ChemistryPassportStatus } from '../types/chemistryPassport'
import type { EncoreChoice, EncoreView } from '../types/encore'

export const currentProduct = {
  passport: {
    get: () => api<ChemistryPassportStatus>('/api/chemistry/passport'),
    save: (passport: ChemistryPassport) => api<ChemistryPassportStatus>('/api/chemistry/passport', { method: 'PUT', body: JSON.stringify(passport) }),
  },
  connections: {
    creation: {
      get: (id: string) => api<{ creation: { themeId: string; activity: string; setting: string } | null; labels: { theme: string; activity: string; setting: string } | null }>(`/api/connections/${encodeURIComponent(id)}/creation`),
      remove: (id: string) => api<{ creation: null; labels: null }>(`/api/connections/${encodeURIComponent(id)}/creation`, { method: 'DELETE' }),
    },
    encore: {
      get: (id: string) => api<EncoreView>(`/api/connections/${encodeURIComponent(id)}/encore`),
      share: (id: string, choice: EncoreChoice) => api<EncoreView>(`/api/connections/${encodeURIComponent(id)}/encore`, { method: 'PUT', body: JSON.stringify({ choice, share: true }) }),
      withdraw: (id: string) => api<EncoreView>(`/api/connections/${encodeURIComponent(id)}/encore`, { method: 'DELETE' }),
    },
    list: () => api<{ connections: ConnectionSummary[] }>('/api/connections'),
    get: (connectionId: string) => api<{ connection: ConnectionSummary }>(`/api/connections/${encodeURIComponent(connectionId)}`),
    saveMutualVibe: (connectionProof: string) =>
      api<{ connection: ConnectionSummary }>('/api/connections', {
        method: 'POST',
        body: JSON.stringify({ connectionProof }),
      }),
    messages: (connectionId: string) =>
      api<{ messages: ConnectionMessage[]; newlyReadIds?: string[] }>(`/api/connections/${encodeURIComponent(connectionId)}/messages`),
    sendMessage: (connectionId: string, content: string) =>
      api<{ message: ConnectionMessage }>(`/api/connections/${encodeURIComponent(connectionId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      }),
    callProof: (connectionId: string) =>
      api<{ proof: string; person: { id: string; username: string | null; displayName: string | null } }>(`/api/connections/${encodeURIComponent(connectionId)}/call-proof`, { method: 'POST' }),
  },
  notifications: {
    list: () => api<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),
    markRead: (ids: string[]) => api<{ success: boolean; readAt: string }>('/api/notifications', { method: 'PATCH', body: JSON.stringify({ ids }) }),
    markAllRead: () => api<{ success: boolean; readAt: string }>('/api/notifications', { method: 'PATCH', body: JSON.stringify({ all: true }) }),
  },
  presence: {
    touch: () => api<{ lastSeenAt: string }>('/api/presence/heartbeat', { method: 'POST' }),
  },
  blocks: {
    list: () => api<{ blocks: BlockRecord[] }>('/api/blocks'),
    block: (blockedUserId: string) => api('/api/blocks', { method: 'POST', body: JSON.stringify({ blockedUserId }) }),
    unblock: (blockedUserId: string) => api('/api/blocks', { method: 'DELETE', body: JSON.stringify({ blockedUserId }) }),
  },
  reports: {
    create: (reportedUserId: string, reason: string, details?: string) =>
      api('/api/reports', { method: 'POST', body: JSON.stringify({ reportedUserId, reason, details }) }),
  },
}
