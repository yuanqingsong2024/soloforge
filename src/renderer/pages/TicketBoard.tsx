import { useEffect, useState } from 'react'
import { DndContext, DragEndEvent, DragOverlay, DragStartEvent, closestCorners } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { SortableTicketCard } from '../components/SortableTicketCard'
import { apiFetch } from '../lib/api'
import { TicketCard } from '../components/TicketCard'
import { PageHeader } from '../components/ui/PageHeader'
import { LoadingState } from '../components/ui/LoadingState'
import { Dialog } from '../components/ui/Dialog'
import { Button } from '../components/ui'
import { useToast } from '../components/ui/Toast'
import { ThemeInput } from '../components/ui/FormFields'

const getStatuses = (t: (key: string) => string) => [
  { id: 'INBOX', label: t('tickets:status.inbox'), color: 'bg-[hsl(var(--muted))]' },
  { id: 'SPEC', label: t('tickets:status.spec'), color: 'bg-[hsl(var(--info)/0.1)]' },
  { id: 'DEV', label: t('tickets:status.dev'), color: 'bg-[hsl(var(--warning)/0.1)]' },
  { id: 'TEST', label: t('tickets:status.test'), color: 'bg-[hsl(var(--primary)/0.1)]' },
  { id: 'DELIVERY', label: t('tickets:status.delivery'), color: 'bg-[hsl(var(--success)/0.1)]' },
  { id: 'DONE', label: t('tickets:status.done'), color: 'bg-[hsl(var(--muted))]' }
]
interface Ticket {
  id: string
  title: string
  status: string
  priority: string
  assigneeAgentId?: string
  assignee?: { name: string }
  createdAt: string
}
export function TicketBoard() {
  const { t } = useTranslation(['tickets', 'common', 'ticket-board'])
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const { error: showError } = useToast()
  
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [newTicketTitle, setNewTicketTitle] = useState('')
  const [creating, setCreating] = useState(false)
  
  const STATUSES = getStatuses(t)
  useEffect(() => {
    void (async () => {
      await fetchTickets()
    })()
  }, [])
  const fetchTickets = async () => {
    try {
      const data = await apiFetch<Ticket[]>('/api/tickets')
      setTickets(data)
    } catch (err) {
      console.error('Failed to fetch tickets:', err)
    } finally {
      setLoading(false)
    }
  }
  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string)
  }
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)
    if (!over) return
    const ticketId = active.id as string
    const newStatus = over.id as string
    const ticket = tickets.find(t => t.id === ticketId)
    if (ticket?.status === newStatus) return
    setTickets(prev =>
      prev.map(t => (t.id === ticketId ? { ...t, status: newStatus } : t))
    )
    try {
      await apiFetch(`/api/tickets/${ticketId}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus })
      })
    } catch (err) {
      if (ticket) {
        setTickets(prev =>
          prev.map(t => (t.id === ticketId ? ticket : t))
        )
        showError(t('ticket-board:updateFailedTitle'), t('ticket-board:updateFailedMessage'))
      }
    }
  }
  const handleOpenCreateDialog = () => {
    setNewTicketTitle('')
    setCreateDialogOpen(true)
  }
  const handleCloseCreateDialog = () => {
    setCreateDialogOpen(false)
    setNewTicketTitle('')
  }
  const handleCreateTicket = async () => {
    if (!newTicketTitle.trim()) return
    setCreating(true)
    try {
      const newTicket = await apiFetch<Ticket>('/api/tickets', {
        method: 'POST',
        body: JSON.stringify({
          title: newTicketTitle.trim(),
          source: 'manual',
          status: 'INBOX',
          priority: 'MEDIUM',
          customerMeta: '{}'
        })
      })
      setTickets(prev => [...prev, newTicket])
      handleCloseCreateDialog()
    } catch (err) {
      showError(t('ticket-board:createFailedTitle'), t('ticket-board:createFailedMessage'))
    } finally {
      setCreating(false)
    }
  }
  const ticketsByStatus = STATUSES.reduce((acc, status) => {
    acc[status.id] = tickets.filter(t => t.status === status.id)
    return acc
  }, {} as Record<string, Ticket[]>)
  const activeTicket = activeId ? tickets.find(t => t.id === activeId) : null
  if (loading) {
    return <LoadingState message={t('common:loading')} />
  }
  return (
    <div className="h-full flex flex-col">
      <PageHeader
        title={t('tickets:board.title')}
        description={t('tickets:board.description')}
        actions={
          <button
            onClick={handleOpenCreateDialog}
            className="px-4 py-2 bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] rounded-md hover:opacity-90 transition-opacity font-medium text-sm shadow-sm"
          >
            {t('tickets:board.createTicket')}
          </button>
        }
      />
      <DndContext
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex-1 overflow-x-auto">
          <div className="grid grid-cols-6 gap-4 min-w-max pb-6">
            {STATUSES.map(status => (
              <SortableContext
                key={status.id}
                id={status.id}
                items={ticketsByStatus[status.id]?.map(t => t.id) || []}
                strategy={verticalListSortingStrategy}
              >
                <div className={`${status.color} rounded-md p-4 min-h-[500px] w-64 border border-[hsl(var(--border))]`}>
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="font-semibold text-[hsl(var(--foreground))]">{status.label}</h2>
                    <span className="text-sm text-[hsl(var(--muted-foreground))] font-mono">
                      {ticketsByStatus[status.id]?.length || 0}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {ticketsByStatus[status.id]?.map(ticket => (
                      <SortableTicketCard
                        key={ticket.id}
                        ticket={ticket}
                        onClick={() => navigate(`/tickets/${ticket.id}`)}
                      />
                    ))}
                  </div>
                </div>
              </SortableContext>
            ))}
          </div>
        </div>
        <DragOverlay>
          {activeTicket ? <TicketCard ticket={activeTicket} isDragging /> : null}
        </DragOverlay>
      </DndContext>
      <Dialog
        open={createDialogOpen}
        onClose={handleCloseCreateDialog}
        title={t('tickets:board.createTicket')}
        description={t('ticket-board:dialogDescription')}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={handleCloseCreateDialog} disabled={creating}>
              {t('ticket-board:cancel')}
            </Button>
            <Button onClick={handleCreateTicket} disabled={!newTicketTitle.trim() || creating} loading={creating}>
              {t('ticket-board:createTicket')}
            </Button>
          </>
        }
      >
        <div className="py-4">
          <ThemeInput
            value={newTicketTitle}
            onChange={e => setNewTicketTitle(e.target.value)}
            placeholder={t('ticket-board:titlePlaceholder')}
            onKeyDown={e => {
              if (e.key === 'Enter' && newTicketTitle.trim()) {
                void handleCreateTicket()
              }
            }}
            autoFocus
          />
        </div>
      </Dialog>
    </div>
  )
}
