import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { MemberRole } from '../../shared/types/index'
import { api } from '../api/client'
import { memberRoleLabel } from '../i18n'

interface PendingInvitation {
  id: string
  roomId: string
  roomName: string
  invitedByName: string
  role: MemberRole
  expiresAt: string
  createdAt: string
}

export function PendingInvitationsPage() {
  const navigate = useNavigate()
  const [invitations, setInvitations] = useState<PendingInvitation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionId, setActionId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await api<{ invitations: PendingInvitation[] }>('/api/invitations')
      setInvitations(data.invitations)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar convites.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const accept = async (invitation: PendingInvitation) => {
    setActionId(invitation.id)
    setError(null)
    try {
      await api(`/api/invitations/${invitation.id}/accept`, { method: 'POST' })
      navigate(`/rooms/${invitation.roomId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao aceitar convite.')
      setActionId(null)
      await load()
    }
  }

  const reject = async (invitation: PendingInvitation) => {
    setActionId(invitation.id)
    setError(null)
    try {
      await api(`/api/invitations/${invitation.id}/reject`, { method: 'POST' })
      setInvitations((current) => current.filter((item) => item.id !== invitation.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao recusar convite.')
      await load()
    } finally {
      setActionId(null)
    }
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1>Convites pendentes</h1>
          <p className="muted">Salas para as quais você foi convidado.</p>
        </div>
        {invitations.length > 0 && <span className="badge invitation-count">{invitations.length}</span>}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loader-wrap">
          <div className="loader" />
        </div>
      ) : invitations.length === 0 ? (
        <section className="card empty-state">
          <h2>Nenhum convite pendente</h2>
          <p className="muted">Quando alguém convidar você para uma sala, o convite aparecerá aqui.</p>
        </section>
      ) : (
        <div className="invitation-list">
          {invitations.map((invitation) => {
            const busy = actionId === invitation.id
            return (
              <section className="card invitation-card" key={invitation.id}>
                <div className="invitation-details">
                  <h2>{invitation.roomName}</h2>
                  <p className="muted">Convite de {invitation.invitedByName}</p>
                  <p className="muted">Função: {memberRoleLabel(invitation.role)}</p>
                  <p className="muted">Expira em: {new Date(invitation.expiresAt).toLocaleString()}</p>
                </div>
                <div className="invitation-actions">
                  <button className="btn btn-primary" disabled={busy} onClick={() => void accept(invitation)}>
                    {busy ? 'Processando…' : 'Aceitar'}
                  </button>
                  <button className="btn btn-ghost" disabled={busy} onClick={() => void reject(invitation)}>
                    Recusar
                  </button>
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
