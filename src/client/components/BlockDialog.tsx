import { useState } from 'react'
import type { Card } from '../../shared/types/index'

interface BlockDialogProps {
  card: Card
  cards: Card[]
  onConfirm: (blockingCardId: string) => void
  onCancel: () => void
}

export function BlockDialog({ card, cards, onConfirm, onCancel }: BlockDialogProps) {
  const options = cards.filter((c) => c.id !== card.id)
  const [blockingCardId, setBlockingCardId] = useState(options[0]?.id ?? '')

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Bloqueado por</h2>
        <p className="muted">
          “{card.title}” está bloqueado por:
        </p>
        {options.length === 0 ? (
          <p className="muted">Nenhum outro cartão disponível para bloquear este cartão.</p>
        ) : (
          <select value={blockingCardId} onChange={(e) => setBlockingCardId(e.target.value)}>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        )}
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
          <button
            className="btn btn-primary"
            disabled={!blockingCardId}
            onClick={() => blockingCardId && onConfirm(blockingCardId)}
          >
            Bloquear
          </button>
        </div>
      </div>
    </div>
  )
}
