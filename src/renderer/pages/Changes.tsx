import { useEffect, useState } from 'react'
import { formatDateTime } from '../lib/i18n-formatters'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '../lib/api'
import { LoadingState, Button } from '../components/ui'
import { EmptyState } from '../components/ui/EmptyState'
import { StatusBadge } from '../components/ui/StatusBadge'
import { getToneByStatus } from '../lib/status-badge'
import { readWorkspaceId } from '../lib/storage'

interface ChangeRequest {
  id: string
  workspaceId: string
  type: string
  title: string
  description: string
  status: string
  createdBy: string
  createdAt: string
  updatedAt: string
}

export function Changes() {
  const { t } = useTranslation(['changes', 'common'])
  const navigate = useNavigate()
  const [changeRequests, setChangeRequests] = useState<ChangeRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [filterType, setFilterType] = useState<string>('all')

  useEffect(() => {
    void fetchChangeRequests()
  }, [])

  const fetchChangeRequests = async (status?: string, type?: string) => {
    try {
      setLoading(true)
      const workspaceId = readWorkspaceId()
      const params = new URLSearchParams()
      if (status && status !== 'all') params.append('status', status)
      if (type && type !== 'all') params.append('type', type)
      
      const data = await apiFetch<{ data: ChangeRequest[] }>(`/api/workspaces/${workspaceId}/change-requests?${params}`)
      setChangeRequests(data.data || [])
    } catch (error) {
      console.error(t('changes:errors.fetchFailed'), error)
    } finally {
      setLoading(false)
    }
  }

  const handleFilterChange = (status: string, type: string) => {
    setFilterStatus(status)
    setFilterType(type)
    void fetchChangeRequests(status, type)
  }

  const getStatusLabel = (status: string) => t(`changes:status.${status}`, { defaultValue: status })
  const getTypeLabel = (type: string) => t(`changes:type.${type}`, { defaultValue: type })

  const renderChangeRequestCard = (cr: ChangeRequest) => (
    <div key={cr.id} data-testid={`change-request-card-${cr.id}`} className="p-4 hover:bg-[hsl(var(--accent))] transition-colors">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <h3 className="font-medium text-[hsl(var(--foreground))]">
              {cr.title}
            </h3>
            <StatusBadge label={getTypeLabel(cr.type)} tone={getToneByStatus(cr.type, { CONFIG: 'info', TOOLS: 'warning', POLICY: 'success' })} />
            <StatusBadge label={getStatusLabel(cr.status)} tone={getToneByStatus(cr.status, { APPROVED: 'success', APPLIED: 'success', FAILED: 'danger', APPLYING: 'info', PENDING_APPROVAL: 'warning' })} />
          </div>
          <p className="text-sm text-[hsl(var(--muted-foreground))] mb-2">
            {cr.description}
          </p>
          <div className="flex items-center gap-4 text-xs text-[hsl(var(--muted-foreground))]">
            <span>{t('changes:card.createdBy')}: {cr.createdBy}</span>
            <span>{t('changes:card.createdAt')}: {formatDateTime(cr.createdAt)}</span>
          </div>
        </div>
        <Button size="sm" onClick={() => navigate(`/changes/${cr.id}`)}>
          {t('changes:card.viewDetails')}
        </Button>
      </div>
    </div>
  )

  if (loading) {
    return (
      <LoadingState message={t('changes:loading')} />
    )
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[hsl(var(--foreground))]">{t('changes:pageTitle')}</h1>
        <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1">
          {t('changes:pageDescription')}
        </p>
      </div>

      {/* 过滤器 */}
      <div className="mb-6 flex gap-4">
        <div>
          <label className="block text-sm font-medium text-[hsl(var(--foreground))] mb-2">
            {t('changes:filters.status')}
          </label>
          <select
            value={filterStatus}
            onChange={(e) => handleFilterChange(e.target.value, filterType)}
            className="px-3 py-2 border border-[hsl(var(--border))] rounded-md bg-[hsl(var(--background))] text-[hsl(var(--foreground))]"
          >
            <option value="all">{t('changes:filters.all')}</option>
            <option value="DRAFT">{t('changes:status.DRAFT')}</option>
            <option value="PENDING_APPROVAL">{t('changes:status.PENDING_APPROVAL')}</option>
            <option value="APPROVED">{t('changes:status.APPROVED')}</option>
            <option value="APPLYING">{t('changes:status.APPLYING')}</option>
            <option value="APPLIED">{t('changes:status.APPLIED')}</option>
            <option value="FAILED">{t('changes:status.FAILED')}</option>
            <option value="ROLLED_BACK">{t('changes:status.ROLLED_BACK')}</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-[hsl(var(--foreground))] mb-2">
            {t('changes:filters.type')}
          </label>
          <select
            value={filterType}
            onChange={(e) => handleFilterChange(filterStatus, e.target.value)}
            className="px-3 py-2 border border-[hsl(var(--border))] rounded-md bg-[hsl(var(--background))] text-[hsl(var(--foreground))]"
          >
            <option value="all">{t('changes:filters.all')}</option>
            <option value="CONFIG">{t('changes:type.CONFIG')}</option>
            <option value="POLICY">{t('changes:type.POLICY')}</option>
            <option value="TOOLS">{t('changes:type.TOOLS')}</option>
            <option value="COMMS">{t('changes:type.COMMS')}</option>
            <option value="MIXED">{t('changes:type.MIXED')}</option>
          </select>
        </div>
      </div>

      {/* 变更单列表 */}
      <div className="bg-[hsl(var(--card))] rounded-md shadow-sm border border-[hsl(var(--border))]">
        {changeRequests.length === 0 ? (
          <EmptyState message={t('changes:noRecords')} className="m-4" />
        ) : (
          <div className="divide-y divide-[hsl(var(--border))]">
            {changeRequests.map(cr => renderChangeRequestCard(cr))}
          </div>
        )}
      </div>
    </div>
  )
}
