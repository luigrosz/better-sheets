import { useMemo, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { COLUMNS, type Card, type CardBlock, type ColumnType } from '../../shared/types/index'
import { useRoom } from '../hooks/useRoom'
import { BlockDialog } from '../components/BlockDialog'
import { DeleteRoomDialog } from '../components/DeleteRoomDialog'
import { MembersPanel } from '../components/MembersPanel'
import { FormattedText } from '../components/FormattedText'

const COLUMN_HINTS: Record<ColumnType, string> = {
  todo: 'Fila de ideias e próximos objetivos',
  doing: 'Foco atual e o que precisa para fechar',
  blocked: 'Travado aguardando item, máquina ou tarefa',
  done: 'Finalizados',
}

function sortCards(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => a.position - b.position)
}

export function RoomPage() {
  const { roomId = '' } = useParams()
  const navigate = useNavigate()
  const { state, loading, error, actions } = useRoom(roomId)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<ColumnType | null>(null)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [blockTarget, setBlockTarget] = useState<Card | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editUrgency, setEditUrgency] = useState<Card['urgency']>(null)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const blocksByCard = useMemo(() => {
    const map = new Map<string, CardBlock>()
    for (const b of state?.blocks ?? []) map.set(b.blockedCardId, b)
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

  const toggleExpand = (cardId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(cardId)) next.delete(cardId)
      else next.add(cardId)
      return next
    })
  }

  const dropOnColumn = (columnId: ColumnType) => {
    setDragOverColumn(null)
    if (!draggingId) return
    const currentId = draggingId
    setDraggingId(null)
    if (columnId === 'blocked') {
      const card = state.cards.find((c) => c.id === currentId)
      if (card) setBlockTarget(card)
      return
    }
    void actions.moveCard(currentId, columnId, null)
  }

  const dropOnCard = (targetCard: Card) => {
    setDragOverColumn(null)
    if (!draggingId || draggingId === targetCard.id) {
      setDraggingId(null)
      return
    }
    const currentId = draggingId
    setDraggingId(null)
    if (targetCard.columnId === 'blocked') {
      const card = state.cards.find((c) => c.id === currentId)
      if (card) setBlockTarget(card)
      return
    }
    void actions.moveCard(currentId, targetCard.columnId, targetCard.id)
  }

  const onDragOverColumn = (columnId: ColumnType) => (e: DragEvent) => {
    if (!canEdit) return
    e.preventDefault()
    if (dragOverColumn !== columnId) setDragOverColumn(columnId)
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
    setEditNotes(card.notes ?? '')
    setEditUrgency(card.urgency)
  }

  const commitEdit = (cardId: string) => {
    const title = editTitle.trim()
    const notes = editNotes.trim() || null
    if (title) void actions.updateCardTitle(cardId, title, editUrgency, notes)
    setEditingId(null)
  }

  const renderQuickMoveButtons = (card: Card) => {
    if (card.columnId === 'todo') {
      return (
        <div className="card-move-actions">
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => void actions.moveCard(card.id, 'doing', null)}>
            Iniciar →
          </button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setBlockTarget(card)}>
            Bloquear
          </button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => void actions.moveCard(card.id, 'done', null)}>
            Concluir ✓
          </button>
        </div>
      )
    }
    if (card.columnId === 'doing') {
      return (
        <div className="card-move-actions">
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => void actions.moveCard(card.id, 'todo', null)}>
            ← A Fazer
          </button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setBlockTarget(card)}>
            Bloquear
          </button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => void actions.moveCard(card.id, 'done', null)}>
            Concluir ✓
          </button>
        </div>
      )
    }
    if (card.columnId === 'blocked') {
      return (
        <div className="card-move-actions">
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => void actions.moveCard(card.id, 'doing', null)}>
            Retomar →
          </button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => void actions.moveCard(card.id, 'done', null)}>
            Concluir ✓
          </button>
        </div>
      )
    }
    return (
      <div className="card-move-actions">
        <button className="btn btn-ghost btn-sm" type="button" onClick={() => void actions.moveCard(card.id, 'todo', null)}>
          Reabrir
        </button>
      </div>
    )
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
              className={`column ${dragOverColumn === column.id ? 'drag-over' : ''}`}
              onDragOver={onDragOverColumn(column.id)}
              onDragLeave={() => setDragOverColumn((prev) => (prev === column.id ? null : prev))}
              onDrop={() => dropOnColumn(column.id)}
            >
              <div className="column-header">
                <h2>{column.name}</h2>
                <span className="badge">{cards.length}</span>
              </div>
              <div className="column-hint">{COLUMN_HINTS[column.id]}</div>

              <div className="column-cards">
                {cards.map((card) => {
                  const block = blocksByCard.get(card.id)
                  const isExpanded = expandedIds.has(card.id)
                  return (
                    <div
                      key={card.id}
                      className={`card card-item ${draggingId === card.id ? 'dragging' : ''}`}
                      draggable={canEdit && editingId !== card.id}
                      onDragStart={() => setDraggingId(card.id)}
                      onDragEnd={() => {
                        setDraggingId(null)
                        setDragOverColumn(null)
                      }}
                      onDragOver={onDragOverCard}
                      onDrop={(e) => {
                        e.stopPropagation()
                        dropOnCard(card)
                      }}
                    >
                      {editingId === card.id ? (
                        <div className="card-edit-form">
                          <input
                            className="card-edit"
                            value={editTitle}
                            placeholder="Título"
                            autoFocus
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEdit(card.id)
                              if (e.key === 'Escape') setEditingId(null)
                            }}
                          />
                          <textarea
                            className="card-notes-input"
                            value={editNotes}
                            placeholder="O que precisa / notas (opcional)"
                            onChange={(e) => setEditNotes(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingId(null)
                            }}
                          />
                          <select
                            className="urgency-select"
                            value={editUrgency ?? ''}
                            aria-label="Urgência"
                            onChange={(e) => setEditUrgency((e.target.value || null) as Card['urgency'])}
                          >
                            <option value="">Sem urgência</option>
                            <option value="low">Baixa</option>
                            <option value="medium">Média</option>
                            <option value="high">Alta</option>
                          </select>
                          <div className="card-actions">
                            <button className="btn btn-primary btn-sm" type="button" onClick={() => commitEdit(card.id)}>
                              Salvar
                            </button>
                            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setEditingId(null)}>
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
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
                          {card.notes && (
                            <div className="card-notes">
                              <FormattedText text={card.notes} />
                            </div>
                          )}
                        </>
                      )}

                      {column.id === 'blocked' && block && (block.reason || block.blockingCardId) && (
                        <div className="blocked-by">
                          {block.reason && <span className="blocked-reason">Motivo: {block.reason}</span>}
                          {block.blockingCardId && (
                            <span>Cartão: {titleById.get(block.blockingCardId) ?? 'Desconhecido'}</span>
                          )}
                        </div>
                      )}

                      {canEdit && editingId !== card.id && (
                        <>
                          <div className="card-actions">
                            <button className="btn btn-ghost btn-sm" type="button" onClick={() => toggleExpand(card.id)}>
                              {isExpanded ? 'Opções ▴' : 'Opções ▾'}
                            </button>
                          </div>
                          {isExpanded && (
                            <>
                              {renderQuickMoveButtons(card)}
                              <div className="card-actions">
                                <button className="btn btn-ghost btn-sm" type="button" onClick={() => beginEdit(card)}>
                                  Editar
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  type="button"
                                  onClick={() => void actions.deleteCard(card.id)}
                                >
                                  Excluir
                                </button>
                              </div>
                            </>
                          )}
                        </>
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
          existingBlock={blocksByCard.get(blockTarget.id) ?? null}
          onConfirm={(input) => {
            void actions.blockCard(blockTarget.id, input)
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
