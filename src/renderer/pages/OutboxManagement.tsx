import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDateTime } from '../lib/i18n-formatters'
import { apiFetch, ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { LoadingState } from '../components/ui/LoadingState'
import { EmptyState } from '../components/ui/EmptyState'
import { StatusBadge } from '../components/ui/StatusBadge'
import { getToneByStatus } from '../lib/status-badge'
import { useToast } from '../components/ui/Toast'

interface OutboxEvent {
  id: string
  kind: string
  status: string
  attempts: number
  nextRetryAt?: string
  lastError?: string
  createdAt: string
  updatedAt: string
}

export function OutboxManagement() {
  const { t } = useTranslation(['common', 'outbox-management'])
  const { success, error: toastError } = useToast()
  const [events, setEvents] = useState<OutboxEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>('all')

  useEffect(() => {
    void fetchEvents()
  }, [])

  const fetchEvents = async (status?: string) => {
    try {
      const url = status && status !== 'all'
        ? `/api/outbox?status=${status}`
        : '/api/outbox'
      const result = await apiFetch<ApiResponse<OutboxEvent[]>>(url)

      if (!result.success || !result.data) {
        console.error('Failed to fetch outbox events:', result.error)
        setEvents([])
      } else {
        setEvents(Array.isArray(result.data) ? result.data : [])
      }
    } catch (error) {
      console.error('Failed to fetch outbox events:', error)
      setEvents([])
    } finally {
      setLoading(false)
    }
  }

  const handleRetry = async (eventId: string) => {
    try {
      await apiFetch(`/api/outbox/${eventId}/retry`, {
        method: 'POST'
      })
      success(t('outbox-management:retrySubmitted'))
      await fetchEvents(statusFilter === 'all' ? undefined : statusFilter)
    } catch (error) {
      console.error('Failed to retry event:', error)
      toastError(t('outbox-management:retryFailed'))
    }
  }

  const handleRetryDue = async () => {
    if (!confirm(t('outbox-management:confirmBulkRetry'))) return
    try {
      const result = await apiFetch<ApiResponse<{ retried?: number; processed?: number }>>('/api/outbox/retry-due', {
        method: 'POST'
      })

      if (!result.success) {
        throw new Error(result.error)
      }

      const retriedCount = result.data?.retried ?? result.data?.processed ?? 0
      success(t('outbox-management:retriedCount', { count: retriedCount }))
      await fetchEvents(statusFilter === 'all' ? undefined : statusFilter)
    } catch (error) {
      console.error('Failed to retry due events:', error)
      toastError(t('outbox-management:bulkRetryFailed'), error instanceof Error ? error.message : undefined)
    }
  }

  const handleFilterChange = (status: string) => {
    setStatusFilter(status)
    void fetchEvents(status === 'all' ? undefined : status)
  }

  if (loading) {
    return (
      <div className="p-6">
        <PageHeader title={t('outbox-management:pageTitle')} />
        <LoadingState message={t('outbox-management:loading')} />
      </div>
    )
  }

  return (
    <div className="p-6">
      <PageHeader title={t('outbox-management:pageTitle')} />
      
      <div className="mb-6 flex gap-4 items-center">
        <select
          value={statusFilter}
          onChange={e => handleFilterChange(e.target.value)}
          className="px-3 py-2 text-sm rounded-md bg-[hsl(var(--background))] text-[hsl(var(--foreground))] border border-[hsl(var(--border))]"
        >
          <option value="all">{t('outbox-management:filterAll')}</option>
          <option value="PENDING">PENDING</option>
          <option value="SENDING">SENDING</option>
          <option value="SUCCEEDED">SUCCEEDED</option>
          <option value="FAILED">FAILED</option>
        </select>

        <button
          onClick={handleRetryDue}
          className="px-4 py-2 bg-[hsl(var(--warning))] text-[hsl(var(--warning-foreground))] rounded-md hover:opacity-90"
        >
          {t('outbox-management:bulkRetryButton')}
        </button>
      </div>

      <SectionCard title={t('outbox-management:eventListTitle', { count: events.length })}>
        <div className="space-y-3">
          {events.map(event => (
            <div key={event.id} className="p-4 border border-[hsl(var(--border))] rounded-md">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <span className="font-semibold text-sm text-[hsl(var(--foreground))]">{event.kind}</span>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                    {t('outbox-management:createdAt', { time: formatDateTime(event.createdAt) })}
                  </p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    {t('outbox-management:attempts', { count: event.attempts })}
                  </p>
                  {event.nextRetryAt && (
                    <p className="text-xs text-[hsl(var(--muted-foreground))]">
                      {t('outbox-management:nextRetry', { time: formatDateTime(event.nextRetryAt) })}
                    </p>
                  )}
                </div>
                <StatusBadge label={event.status} tone={getToneByStatus(event.status, { SENDING: 'info', SUCCEEDED: 'success', FAILED: 'danger' })} />
              </div>

              {event.lastError && (
                <div className="mt-2 rounded-md bg-[hsl(var(--muted))] p-2 text-xs border border-[hsl(var(--border))]">
                  <p className="font-medium text-[hsl(var(--destructive))]">{t('outbox-management:errorLabel')}</p>
                  <p className="text-[hsl(var(--muted-foreground))] mt-1">{event.lastError}</p>
                </div>
              )}

              {event.status === 'FAILED' && (
                <button
                  onClick={() => handleRetry(event.id)}
                  className="mt-2 px-3 py-1 text-xs bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] rounded-md hover:opacity-90"
                >
                  {t('outbox-management:retryButton')}
                </button>
              )}
            </div>
          ))}

          {events.length === 0 && (
            <EmptyState message={t('outbox-management:empty')} />
          )}
        </div>
      </SectionCard>
    </div>
  )
}
