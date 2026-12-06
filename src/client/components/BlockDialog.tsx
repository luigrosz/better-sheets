import { useState } from 'react'
import type { Card, CardBlock } from '../../shared/types/index'

interface BlockDialogProps {
  card: Card
  cards: Card[]
  existingBlock?: CardBlock | null
  onConfirm: (input: { blockingCardId: string | null; reason: string | null }) => void
  onCancel: () => void
}

export function BlockDialog({ card, cards, existingBlock, onConfirm, onCancel }: BlockDialogProps) {
  const options = cards.filter((c) => c.id !== card.id && c.columnId !== 'done')
  const [reason, setReason] = useState(existingBlock?.reason ?? '')
  const [blockingCardId, setBlockingCardId] = useState(existingBlock?.blockingCardId ?? '')

  const canConfirm = reason.trim().length > 0 || blockingCardId !== ''

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Bloqueado por</h2>
        <p className="muted">“{card.title}”</p>
        <label>
          Por que foi bloqueado?
          <textarea
            autoFocus
            value={reason}
            placeholder="Ex: Falta automatizar Ethylene / precisa de 64x Nether Star"
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <label>
          Depende de outro cartão? (opcional)
          <select value={blockingCardId} onChange={(e) => setBlockingCardId(e.target.value)}>
            <option value="">Nenhum (só motivo escrito)</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <div className="modal-actions">
          <button className="btn btn-ghost" type="button" onClick={onCancel}>
            Cancelar
          </button>
          <button
            className="btn btn-primary"
            type="button"
            disabled={!canConfirm}
            onClick={() =>
              canConfirm &&
              onConfirm({
                blockingCardId: blockingCardId || null,
                reason: reason.trim() || null,
              })
            }
          >
            Bloquear
          </button>
        </div>
      </div>
    </div>
  )
}
