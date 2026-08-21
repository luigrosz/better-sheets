import { useMemo, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { COLUMNS, type Card, type ColumnType } from '../../shared/types/index'
import { useRoom } from '../hooks/useRoom'
import { BlockDialog } from '../components/BlockDialog'
import { DeleteRoomDialog } from '../components/DeleteRoomDialog'
import { MembersPanel } from '../components/MembersPanel'
import { FormattedText } from '../components/FormattedText'

function sortCards(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => a.position - b.position)
}

export function RoomPage() {
  const { roomId = '' } = useParams()
  const navigate = useNavigate()
  const { state, loading, error, actions } = useRoom(roomId)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [blockTarget, setBlockTarget] = useState<Card | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editUrgency, setEditUrgency] = useState<Card['urgency']>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const blocksByCard = useMemo(() => {
    const map = new Map<string, string>()
    for (const b of state?.blocks ?? []) map.set(b.blockedCardId, b.blockingCardId)
    return map
  }, [state])

  const titleById = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of state?.cards ?? []) map.set(c.id, c.title)
    return map
  }, [state])

  const canEdit = state?.role === 'owner' || state?.role === 'editor'

  if (loading) {
    return (
      <div className="loader-wrap">
        <div className="loader" />
      </div>
    )
  }

  if (error || !state) {
    return (
      <div className="page">
        <h1>Sala indisponível</h1>
        <div className="alert alert-error">{error ?? 'Não foi possível carregar a sala.'}</div>
        <Link className="btn btn-ghost" to="/rooms">
          Voltar para as salas
        </Link>
      </div>
    )
  }

  const dropOnColumn = (columnId: ColumnType) => {
    if (!draggingId) return
    if (columnId === 'blocked') {
      const card = state.cards.find((c) => c.id === draggingId)
      if (card) setBlockTarget(card)
      setDraggingId(null)
      return
    }
    void actions.moveCard(draggingId, columnId, null)
    setDraggingId(null)
  }

  const dropOnCard = (targetCard: Card) => {
    if (!draggingId || draggingId === targetCard.id) return
    if (targetCard.columnId === 'blocked') {
      const card = state.cards.find((c) => c.id === draggingId)
      if (card) setBlockTarget(card)
      setDraggingId(null)
      return
    }
    void actions.moveCard(draggingId, targetCard.columnId, targetCard.id)
    setDraggingId(null)
  }

  const onDragOverColumn = (e: DragEvent) => {
    if (canEdit) e.preventDefault()
  }

  const onDragOverCard = (e: DragEvent) => {
    if (canEdit) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const submitNewCard = (columnId: ColumnType) => (e: FormEvent) => {
    e.preventDefault()
    const title = (drafts[columnId] ?? '').trim()
    if (!title) return
    void actions.createCard(title, columnId)
    setDrafts((d) => ({ ...d, [columnId]: '' }))
  }

  const beginEdit = (card: Card) => {
    setEditingId(card.id)
    setEditTitle(card.title)
    setEditUrgency(card.urgency)
  }

  const commitEdit = (cardId: string) => {
    const title = editTitle.trim()
    if (title) void actions.updateCardTitle(cardId, title, editUrgency)
    setEditingId(null)
  }

  const unblock = (cardId: string) => {
    void actions.moveCard(cardId, 'todo', null)
  }

  return (
    <div className="room-page">
      <div className="room-header">
        <h1>{state.room.name}</h1>
        <div className="room-header-actions">
          <Link className="btn btn-ghost" to="/rooms">
            Todas as salas
          </Link>
          {state.role === 'owner' && (
            <button className="btn btn-danger" onClick={() => setShowDeleteDialog(true)}>
              Excluir sala
            </button>
          )}
        </div>
      </div>

      <div className="board">
        {COLUMNS.map((column) => {
          const cards = sortCards(state.cards.filter((c) => c.columnId === column.id))
          return (
            <div
              key={column.id}
              className="column"
              onDragOver={onDragOverColumn}
              onDrop={() => dropOnColumn(column.id)}
            >
              <div className="column-header">
                <h2>{column.name}</h2>
                <span className="badge">{cards.length}</span>
              </div>

              <div className="column-cards">
                {cards.map((card) => {
                  const blockingId = blocksByCard.get(card.id)
                  return (
                    <div
                      key={card.id}
                      className={`card card-item ${draggingId === card.id ? 'dragging' : ''}`}
                      draggable={canEdit}
                      onDragStart={() => setDraggingId(card.id)}
                      onDragEnd={() => setDraggingId(null)}
                      onDragOver={onDragOverCard}
                      onDrop={() => dropOnCard(card)}
                    >
                      {editingId === card.id ? (
                        <div className="card-edit-form">
                          <input
                            className="card-edit"
                            value={editTitle}
                            autoFocus
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEdit(card.id)
                              if (e.key === 'Escape') setEditingId(null)
                            }}
                          />
                          <select
                            className="urgency-select"
                            value={editUrgency ?? ''}
                            aria-label="Urgência"
                            onChange={(e) => setEditUrgency((e.target.value || null) as Card['urgency'])}
                            onBlur={() => commitEdit(card.id)}
                          >
                            <option value="">Sem urgência</option>
                            <option value="low">Baixa</option>
                            <option value="medium">Média</option>
                            <option value="high">Alta</option>
                          </select>
                        </div>
                      ) : (
                        <div className="card-title-row">
                          <div className="card-title" onDoubleClick={() => canEdit && beginEdit(card)}>
                            <FormattedText text={card.title} />
                          </div>
                          {card.urgency && (
                            <span className={`urgency urgency-${card.urgency}`}>
                              {card.urgency === 'low' ? 'Baixa' : card.urgency === 'medium' ? 'Média' : 'Alta'}
                            </span>
                          )}
                        </div>
                      )}

                      {column.id === 'blocked' && blockingId && (
                        <div className="blocked-by">
                          Bloqueado por: {titleById.get(blockingId) ?? 'Desconhecido'}
                          {canEdit && (
                            <button className="btn btn-ghost btn-sm" onClick={() => unblock(card.id)}>
                              Desbloquear
                            </button>
                          )}
                        </div>
                      )}

                      {canEdit && editingId !== card.id && (
                        <div className="card-actions">
                          <button className="btn btn-ghost btn-sm" onClick={() => beginEdit(card)}>
                            Editar
                          </button>
                          <button className="btn btn-ghost btn-sm" onClick={() => void actions.deleteCard(card.id)}>
                            Excluir
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}

                {canEdit && column.id !== 'blocked' && (
                  <form className="new-card" onSubmit={submitNewCard(column.id)}>
                    <input
                      type="text"
                      placeholder="Adicionar um cartão…"
                      value={drafts[column.id] ?? ''}
                      onChange={(e) => setDrafts((d) => ({ ...d, [column.id]: e.target.value }))}
                    />
                  </form>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <MembersPanel
        members={state.members}
        myRole={state.role}
        onInvite={actions.inviteMember}
        onChangeRole={actions.changeMemberRole}
        onRemove={actions.removeMember}
      />

      {blockTarget && (
        <BlockDialog
          card={blockTarget}
          cards={state.cards}
          onConfirm={(blockingCardId) => {
            void actions.blockCard(blockTarget.id, blockingCardId)
            setBlockTarget(null)
          }}
          onCancel={() => setBlockTarget(null)}
        />
      )}

      {showDeleteDialog && (
        <DeleteRoomDialog
          roomName={state.room.name}
          onConfirm={async () => {
            const deleted = await actions.deleteRoom()
            if (deleted) navigate('/rooms', { replace: true })
            return deleted
          }}
          onCancel={() => setShowDeleteDialog(false)}
        />
      )}
    </div>
  )
}
