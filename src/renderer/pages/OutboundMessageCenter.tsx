import { useEffect, useState } from 'react'
import { formatDateTime } from '../lib/i18n-formatters'
import { apiFetch } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { LoadingState } from '../components/ui/LoadingState'
import { EmptyState } from '../components/ui/EmptyState'
import { StatusBadge } from '../components/ui/StatusBadge'
import { useTranslation } from 'react-i18next'
import { translateEnum } from '../lib/i18n-helpers'
import { getToneByStatus } from '../lib/status-badge'
import { useToast } from '../components/ui/Toast'

interface OutboundMessage {
  id: string
  ticketId?: string
  artifactId?: string
  channel: string
  to: string
  toMasked?: string
  subject?: string
  body: string
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'SENDING' | 'SENT' | 'FAILED' | 'CANCELED'
  traceId: string
  approvalId?: string
  templateId?: string
  providerMessageId?: string
  lastError?: string
  attempts: number
  nextRetryAt?: string
  createdAt: string
  lastSentAt?: string
}

export function OutboundMessageCenter() {
  const { t } = useTranslation(['common', 'outbound-message-center'])
  const { success, error: toastError, info } = useToast()
  const [messages, setMessages] = useState<OutboundMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'all' | OutboundMessage['status']>('all')
  const [channelFilter, setChannelFilter] = useState('all')

  useEffect(() => {
    void (async () => {
      await fetchMessages()
      setLoading(false)
    })()
  }, [])

  const fetchMessages = async () => {
    const params = new URLSearchParams()
    if (statusFilter !== 'all') params.set('status', statusFilter)
    if (channelFilter !== 'all') params.set('channel', channelFilter)
    const query = params.toString() ? `?${params.toString()}` : ''
    const data = await apiFetch<OutboundMessage[]>(`/api/outbound-messages${query}`)
    setMessages(data)
  }

  useEffect(() => {
    void fetchMessages()
  }, [statusFilter, channelFilter])

  const handleSend = async (messageId: string) => {
    const data = await apiFetch<{ status?: string; message?: string; approvalId?: string }>(`/api/outbound-messages/${messageId}/send`, {
      method: 'POST'
    })

    if (data.status === 'blocked_allowlist') {
      toastError(t('outbound-message-center:sendBlocked'), data.message)
    } else if (data.status === 'pending_approval') {
      info(t('outbound-message-center:sendPendingApproval', { approvalId: data.approvalId }))
    } else if (data.status === 'sent') {
      success(t('outbound-message-center:sendSuccess'))
    }

    await fetchMessages()
  }

  const handleRetry = async (messageId: string) => {
    const data = await apiFetch<{ status?: string; message?: string }>(`/api/outbound-messages/${messageId}/retry`, {
      method: 'POST'
    })

    if (data.status === 'sent') {
      success(t('outbound-message-center:retrySuccess'))
    } else {
      toastError(t('outbound-message-center:retryNotExecuted'), data.message)
    }

    await fetchMessages()
  }

  const grouped = {
    DRAFT: messages.filter(message => message.status === 'DRAFT'),
    PENDING_APPROVAL: messages.filter(message => message.status === 'PENDING_APPROVAL'),
    SENDING: messages.filter(message => message.status === 'SENDING'),
    SENT: messages.filter(message => message.status === 'SENT'),
    FAILED: messages.filter(message => message.status === 'FAILED'),
    CANCELED: messages.filter(message => message.status === 'CANCELED')
  }

  const sections: Array<{
    key: keyof typeof grouped
    title: string
    empty: string
    allowSend?: boolean
    allowRetry?: boolean
  }> = [
    { key: 'DRAFT', title: t('outbound-message-center:sections.draftTitle', { count: grouped.DRAFT.length }), empty: t('outbound-message-center:sections.draftEmpty'), allowSend: true },
    { key: 'PENDING_APPROVAL', title: t('outbound-message-center:sections.pendingApprovalTitle', { count: grouped.PENDING_APPROVAL.length }), empty: t('outbound-message-center:sections.pendingApprovalEmpty') },
    { key: 'SENDING', title: t('outbound-message-center:sections.sendingTitle', { count: grouped.SENDING.length }), empty: t('outbound-message-center:sections.sendingEmpty') },
    { key: 'SENT', title: t('outbound-message-center:sections.sentTitle', { count: grouped.SENT.length }), empty: t('outbound-message-center:sections.sentEmpty') },
    { key: 'FAILED', title: t('outbound-message-center:sections.failedTitle', { count: grouped.FAILED.length }), empty: t('outbound-message-center:sections.failedEmpty'), allowRetry: true },
    { key: 'CANCELED', title: t('outbound-message-center:sections.canceledTitle', { count: grouped.CANCELED.length }), empty: t('outbound-message-center:sections.canceledEmpty') }
  ] as const

  const channels = Array.from(new Set(messages.map(item => item.channel)))

  if (loading) {
    return <LoadingState message={t('outbound-message-center:loading')} />
  }

  return (
    <div>
      <PageHeader
        title={t('outbound-message-center:pageTitle')}
        description={t('outbound-message-center:pageDescription')}
      />

      <SectionCard className="mb-6" testId="outbound-message-filters">
        <div className="flex gap-2 flex-wrap items-center">
          {(['all', 'DRAFT', 'PENDING_APPROVAL', 'SENDING', 'SENT', 'FAILED', 'CANCELED'] as const).map(status => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1 text-xs rounded-md ${statusFilter === status ? 'bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]' : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]'}`}
            >
              {status === 'all' ? t('outbound-message-center:filterAll') : translateEnum(t, 'outboundMessageStatusMap', status)}
            </button>
          ))}

          <select
            value={channelFilter}
            onChange={e => setChannelFilter(e.target.value)}
            className="px-3 py-1 text-xs rounded-md bg-[hsl(var(--background))] text-[hsl(var(--foreground))] border border-[hsl(var(--border))]"
          >
            <option value="all">{t('outbound-message-center:allChannels')}</option>
            {channels.map(channel => <option key={channel} value={channel}>{channel}</option>)}
          </select>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {sections.map(section => {
          const messagesInSection = grouped[section.key]
          return (
            <SectionCard key={section.key} title={section.title} testId={`outbound-message-section-${section.key}`}>
              <div className="space-y-3">
                {messagesInSection.map(message => (
                  <MessageCard
                    key={message.id}
                    message={message}
                    onSend={section.allowSend ? handleSend : undefined}
                    onRetry={section.allowRetry ? handleRetry : undefined}
                  />
                ))}
                {messagesInSection.length === 0 && <EmptyState message={section.empty} />}
              </div>
            </SectionCard>
          )
        })}
      </div>
    </div>
  )
}

function MessageCard({
  message,
  onSend,
  onRetry
}: {
  message: OutboundMessage
  onSend?: (id: string) => void
  onRetry?: (id: string) => void
}) {
  const { t } = useTranslation(['common', 'outbound-message-center'])
  return (
    <div data-testid={`message-card-${message.id}`} className="p-3 border border-[hsl(var(--border))] rounded-md">
      <div className="flex justify-between items-start mb-2 gap-2">
        <div>
          <p className="text-sm font-medium text-[hsl(var(--foreground))]">
            {message.subject || t('outbound-message-center:noSubject')}
          </p>
          <p className="text-xs text-[hsl(var(--muted-foreground))]">
            {message.channel} / {message.toMasked || message.to}
          </p>
        </div>
        <StatusBadge label={translateEnum(t, 'outboundMessageStatusMap', message.status)} tone={getToneByStatus(message.status, { APPROVED: 'success', SENT: 'success', FAILED: 'danger', CANCELED: 'danger', SENDING: 'info', PENDING_APPROVAL: 'warning' })} />
      </div>

      <p className="text-sm text-[hsl(var(--foreground))] whitespace-pre-wrap mb-2">{message.body}</p>

      <div className="text-xs text-[hsl(var(--muted-foreground))] space-y-1">
        <p>trace_id: {message.traceId}</p>
        <p>{t('outbound-message-center:createdAt', { time: formatDateTime(message.createdAt) })}</p>
        {message.lastSentAt && <p>{t('outbound-message-center:sentAt', { time: formatDateTime(message.lastSentAt) })}</p>}
        <p>{t('outbound-message-center:attempts', { count: message.attempts })}</p>
        {message.nextRetryAt && <p>{t('outbound-message-center:nextRetry', { time: formatDateTime(message.nextRetryAt) })}</p>}
        {message.approvalId && <p>approval_id: {message.approvalId}</p>}
        {message.providerMessageId && <p>provider_message_id: {message.providerMessageId}</p>}
        {message.lastError && <p className="text-[hsl(var(--destructive))]">{t('outbound-message-center:error', { message: message.lastError })}</p>}
      </div>

      <div className="flex gap-2 mt-3">
        {onSend && message.status === 'DRAFT' && (
          <button
            onClick={() => onSend(message.id)}
            className="px-3 py-1 text-xs rounded-md bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]"
          >
            {t('outbound-message-center:sendButton')}
          </button>
        )}
        {onRetry && message.status === 'FAILED' && (
          <button
            onClick={() => onRetry(message.id)}
            className="px-3 py-1 text-xs rounded-md bg-[hsl(var(--warning))] text-[hsl(var(--warning-foreground))]"
          >
            {t('outbound-message-center:retryButton')}
          </button>
        )}
      </div>
    </div>
  )
}
