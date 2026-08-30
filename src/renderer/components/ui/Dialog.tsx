import { useEffect, useRef, type ReactNode } from 'react'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}

export function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open) {
      dialog.showModal()
    } else {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [open, onClose])

  const sizeClasses: Record<string, string> = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl'
  }

  if (!open) return null

  return (
    <dialog
      ref={dialogRef}
      className={`
        backdrop:bg-black/50 backdrop:backdrop-blur-sm
        border border-[hsl(var(--border))]
        rounded-2xl shadow-2xl p-0 m-auto
        ${sizeClasses[size]}
      `}
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-[hsl(var(--foreground))]">{title}</h2>
            {description && (
              <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1">{description}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors p-1"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>
        <div className="text-[hsl(var(--foreground))]">{children}</div>
      </div>
      {footer && (
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-[hsl(var(--border))] bg-[hsl(var(--muted))] rounded-b-2xl">
          {footer}
        </div>
      )}
    </dialog>
  )
}

export interface ConfirmDialogProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  description?: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'default'
  loading?: boolean
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = '确认',
  cancelText = '取消',
  variant = 'default',
  loading = false
}: ConfirmDialogProps) {
  const confirmButtonStyles = {
    danger: 'bg-[hsl(var(--destructive))] hover:bg-[hsl(var(--destructive))/90 text-[hsl(var(--destructive-foreground))]',
    warning: 'bg-[hsl(var(--warning))] hover:opacity-90 text-[hsl(var(--warning-foreground))]',
    default: 'bg-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))/90 text-[hsl(var(--primary-foreground))]'
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <button
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-[hsl(var(--border))] text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] transition-colors disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 ${confirmButtonStyles[variant]}`}
          >
            {loading ? '处理中...' : confirmText}
          </button>
        </>
      }
    >
      <div className="text-center py-4">{description}</div>
    </Dialog>
  )
}
