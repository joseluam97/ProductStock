import { IconX } from './Icons'

export type ToastState = {
  message: string
  tone: 'info' | 'error'
  undoMovementId?: number
}

interface ToastProps {
  toast: ToastState | null
  onDismiss: () => void
  onUndo: (movementId: number) => void
}

export function Toast({ toast, onDismiss, onUndo }: ToastProps) {
  if (!toast) return null

  return (
    <div className="toast-container" role="status" aria-live="polite">
      <div className={`toast ${toast.tone === 'error' ? 'error' : ''}`}>
        <span>{toast.message}</span>
        <div className="toast-actions">
          {toast.undoMovementId !== undefined && (
            <button
              type="button"
              className="toast-undo"
              onClick={() => {
                const id = toast.undoMovementId
                onDismiss()
                if (id !== undefined) onUndo(id)
              }}
            >
              Deshacer
            </button>
          )}
          <button
            type="button"
            className="toast-close"
            onClick={onDismiss}
            aria-label="Cerrar aviso"
          >
            <IconX />
          </button>
        </div>
      </div>
    </div>
  )
}