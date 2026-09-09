import { useEffect, useState } from 'react'
import { formatDateTime } from '../lib/i18n-formatters'
import { useTranslation } from 'react-i18next'
import { apiFetch, ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { LoadingState, Button } from '../components/ui'
import { EmptyState } from '../components/ui/EmptyState'
import { StatusBadge } from '../components/ui/StatusBadge'
import { FormError, FormField, FormHint, FormLabel, ThemeCheckbox, ThemeInput, ThemeNumberInput, ThemeTextarea } from '../components/ui/FormFields'
import { readWorkspaceId } from '../lib/storage'

interface NotificationPolicy {
  id: string
  workspaceId: string
  name: string
  description?: string | null
  enabled: boolean
  eventFilters: unknown
  targetFilters: unknown
  deliveryTargets: unknown
  quietHours?: unknown | null
  cooldownSeconds: number
  dedupeWindowSeconds: number
  messageTemplate: string
  createdAt: string
  updatedAt: string
}

interface PolicyTestResponse {
  matched: boolean
  renderedMessage?: string
  reason?: string
}

interface PolicyFormData {
  name: string
  description: string
  enabled: boolean
  eventFilters: string
  targetFilters: string
  deliveryTargets: string
  quietHours: string
  cooldownSeconds: number
  dedupeWindowSeconds: number
  messageTemplate: string
}

interface FormSectionProps {
  formData: PolicyFormData
  setFormData: React.Dispatch<React.SetStateAction<PolicyFormData>>
  jsonFieldErrors?: Record<string, string>
}

function PolicyBasicFields({ formData, setFormData }: FormSectionProps) {
  const { t } = useTranslation('notification-policies')
  return (
    <>
      <FormField>
        <FormLabel>{t('notification-policies:form.name')}</FormLabel>
        <ThemeInput
          type="text"
          value={formData.name}
          onChange={e => setFormData({ ...formData, name: e.target.value })}
          required
        />
      </FormField>

      <FormField>
        <FormLabel>{t('notification-policies:form.description')}</FormLabel>
        <ThemeTextarea
          value={formData.description}
          onChange={e => setFormData({ ...formData, description: e.target.value })}
          rows={2}
        />
      </FormField>

      <div className="flex items-center gap-2 text-[hsl(var(--foreground))]">
        <ThemeCheckbox
          checked={formData.enabled}
          onChange={e => setFormData({ ...formData, enabled: e.target.checked })}
        />
        <label className="text-sm font-medium text-[hsl(var(--foreground))]">{t('notification-policies:form.enabled')}</label>
      </div>
    </>
  )
}

function PolicyJsonFields({ formData, setFormData, jsonFieldErrors }: FormSectionProps) {
  const { t } = useTranslation('notification-policies')
  return (
    <>
      <FormField>
        <FormLabel>{t('notification-policies:form.eventFilters')}</FormLabel>
        <FormHint>{t('notification-policies:form.eventFiltersHint', { example: `{"sourceType": "DEPLOYMENT", "severity": "CRITICAL"}` })}</FormHint>
        <ThemeTextarea
          value={formData.eventFilters}
          onChange={e => setFormData({ ...formData, eventFilters: e.target.value })}
          rows={4}
          required
        />
        {jsonFieldErrors?.eventFilters && <FormError>{jsonFieldErrors.eventFilters}</FormError>}
      </FormField>

      <FormField>
        <FormLabel>{t('notification-policies:form.targetFilters')}</FormLabel>
        <FormHint>{t('notification-policies:form.targetFiltersHint', { example: `{"targetId": "prod-*"}` })}</FormHint>
        <ThemeTextarea
          value={formData.targetFilters}
          onChange={e => setFormData({ ...formData, targetFilters: e.target.value })}
          rows={4}
          required
        />
        {jsonFieldErrors?.targetFilters && <FormError>{jsonFieldErrors.targetFilters}</FormError>}
      </FormField>

      <FormField>
        <FormLabel>{t('notification-policies:form.deliveryTargets')}</FormLabel>
        <FormHint>{t('notification-policies:form.deliveryTargetsHint', { example: `{"channels": ["email"], "recipients": ["admin@example.com"]}` })}</FormHint>
        <ThemeTextarea
          value={formData.deliveryTargets}
          onChange={e => setFormData({ ...formData, deliveryTargets: e.target.value })}
          rows={4}
          required
        />
        {jsonFieldErrors?.deliveryTargets && <FormError>{jsonFieldErrors.deliveryTargets}</FormError>}
      </FormField>

      <FormField>
        <FormLabel>{t('notification-policies:form.quietHours')}</FormLabel>
        <FormHint>{t('notification-policies:form.quietHoursHint', { example: `{"start": "22:00", "end": "08:00", "timezone": "Asia/Shanghai"}` })}</FormHint>
        <ThemeTextarea
          value={formData.quietHours}
          onChange={e => setFormData({ ...formData, quietHours: e.target.value })}
          rows={3}
        />
        {jsonFieldErrors?.quietHours && <FormError>{jsonFieldErrors.quietHours}</FormError>}
      </FormField>
    </>
  )
}

function PolicyTimingFields({ formData, setFormData }: FormSectionProps) {
  const { t } = useTranslation('notification-policies')
  return (
    <div className="grid grid-cols-2 gap-4">
      <FormField>
        <FormLabel>{t('notification-policies:form.cooldownSeconds')}</FormLabel>
        <ThemeNumberInput
          value={formData.cooldownSeconds}
          onChange={e => setFormData({ ...formData, cooldownSeconds: parseInt(e.target.value) })}
          min={0}
          required
        />
      </FormField>

      <FormField>
        <FormLabel>{t('notification-policies:form.dedupeWindowSeconds')}</FormLabel>
        <ThemeNumberInput
          value={formData.dedupeWindowSeconds}
          onChange={e => setFormData({ ...formData, dedupeWindowSeconds: parseInt(e.target.value) })}
          min={0}
          required
        />
      </FormField>
    </div>
  )
}

interface PolicyTemplateAndActionsProps extends FormSectionProps {
  editingPolicy: NotificationPolicy | null
  onCancel: () => void
  isSubmitting: boolean
}

function PolicyTemplateAndActions({ formData, setFormData, editingPolicy, onCancel, isSubmitting }: PolicyTemplateAndActionsProps) {
  const { t } = useTranslation('notification-policies')
  return (
    <>
      <FormField>
        <FormLabel>{t('notification-policies:form.messageTemplate')}</FormLabel>
        <FormHint>{t('notification-policies:form.messageTemplateHint', { variables: `{{title}}, {{summary}}, {{severity}}` })}</FormHint>
        <ThemeTextarea
          value={formData.messageTemplate}
          onChange={e => setFormData({ ...formData, messageTemplate: e.target.value })}
          rows={6}
          required
        />
      </FormField>

      <div className="flex gap-3 pt-4">
        <Button type="submit" loading={isSubmitting}>
          {editingPolicy ? t('notification-policies:form.save') : t('notification-policies:form.create')}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
          {t('notification-policies:form.cancel')}
        </Button>
      </div>
    </>
  )
}

export function NotificationPoliciesPage() {
  const [loading, setLoading] = useState(true)
  const [policies, setPolicies] = useState<NotificationPolicy[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingPolicy, setEditingPolicy] = useState<NotificationPolicy | null>(null)
  const [testResult, setTestResult] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { t } = useTranslation('notification-policies')

  const [formData, setFormData] = useState<PolicyFormData>({
    name: '',
    description: '',
    enabled: true,
    eventFilters: '{}',
    targetFilters: '{}',
    deliveryTargets: '{}',
    quietHours: '',
    cooldownSeconds: 300,
    dedupeWindowSeconds: 900,
    messageTemplate: ''
  })

  const workspaceId = readWorkspaceId()

  const parseJsonField = (value: string, label: string, optional = false) => {
    if (optional && value.trim() === '') {
      return null
    }

    try {
      return JSON.parse(value)
    } catch {
      throw new Error(t('notification-policies:errors.invalidJson', { label }))
    }
  }

  const getErrorMessage = (error: unknown) => {
    if (error instanceof Error) return error.message
    return t('notification-policies:errors.unknown')
  }

  const getJsonFieldErrors = () => {
    const errors: Record<string, string> = {}
    const fields = [
      { key: 'eventFilters', label: t('notification-policies:fieldLabels.eventFilters'), value: formData.eventFilters, optional: false },
      { key: 'targetFilters', label: t('notification-policies:fieldLabels.targetFilters'), value: formData.targetFilters, optional: false },
      { key: 'deliveryTargets', label: t('notification-policies:fieldLabels.deliveryTargets'), value: formData.deliveryTargets, optional: false },
      { key: 'quietHours', label: t('notification-policies:fieldLabels.quietHours'), value: formData.quietHours, optional: true }
    ]

    for (const field of fields) {
      try {
        parseJsonField(field.value, field.label, field.optional)
      } catch (error) {
        errors[field.key] = error instanceof Error ? error.message : t('notification-policies:errors.formatError', { label: field.label })
      }
    }

    return errors
  }

  const jsonFieldErrors = getJsonFieldErrors()

  const renderJsonBlock = (label: string, value: unknown) => (
    <div>
      <div className="font-medium text-[hsl(var(--foreground))]">{label}</div>
      <pre className="mt-1 overflow-x-auto rounded-md border border-[hsl(var(--border)_/_0.8)] bg-[hsl(var(--muted)_/_0.5)] p-2">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  )

  const renderPolicyCard = (policy: NotificationPolicy) => (
    <div key={policy.id} className="rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] p-4 shadow-sm">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h3 className="font-semibold text-[hsl(var(--foreground))]">{policy.name}</h3>
            <StatusBadge label={policy.enabled ? t('notification-policies:status.enabled') : t('notification-policies:status.disabled')} tone={policy.enabled ? 'success' : 'muted'} className="px-2.5 py-1" />
          </div>
          {policy.description && (
            <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">{policy.description}</p>
          )}
          <div className="mt-2 space-y-1 text-xs text-[hsl(var(--muted-foreground))]">
            <div>{t('notification-policies:card.metaLine', { cooldown: policy.cooldownSeconds, dedupe: policy.dedupeWindowSeconds })}</div>
            <div>{t('notification-policies:card.createdAt', { time: formatDateTime(policy.createdAt) })}</div>
          </div>
        </div>

        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => handleTest(policy.id)}>
            {t('notification-policies:actions.test')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handleToggleEnabled(policy)}>
            {policy.enabled ? t('notification-policies:actions.disable') : t('notification-policies:actions.enable')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handleEdit(policy)}>
            {t('notification-policies:actions.edit')}
          </Button>
        </div>
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-sm text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]">
          {t('notification-policies:card.viewDetails')}
        </summary>
        <div className="mt-2 space-y-2 text-xs">
          {renderJsonBlock(t('notification-policies:details.eventFilters'), policy.eventFilters)}
          {renderJsonBlock(t('notification-policies:details.targetFilters'), policy.targetFilters)}
          {renderJsonBlock(t('notification-policies:details.deliveryTargets'), policy.deliveryTargets)}
          {policy.quietHours != null && renderJsonBlock(t('notification-policies:details.quietHours'), policy.quietHours)}
          <div>
            <div className="font-medium text-[hsl(var(--foreground))]">{t('notification-policies:details.messageTemplate')}</div>
            <pre className="mt-1 overflow-x-auto rounded-md border border-[hsl(var(--border)_/_0.8)] bg-[hsl(var(--muted)_/_0.5)] p-2 whitespace-pre-wrap">
              {policy.messageTemplate}
            </pre>
          </div>
        </div>
      </details>
    </div>
  )

  useEffect(() => {
    void (async () => {
      await fetchPolicies()
      setLoading(false)
    })()
  }, [])

  const fetchPolicies = async () => {
    const json = await apiFetch<ApiResponse<NotificationPolicy[]>>(`/api/notification-policies?workspaceId=${workspaceId}`)
    if (json.success && json.data) {
      setPolicies(json.data)
    }
  }

  const handleCreate = () => {
    setFormError(null)
    setPageError(null)
    setEditingPolicy(null)
    setFormData({
      name: '',
      description: '',
      enabled: true,
      eventFilters: '{}',
      targetFilters: '{}',
      deliveryTargets: '{}',
      quietHours: '',
      cooldownSeconds: 300,
      dedupeWindowSeconds: 900,
      messageTemplate: ''
    })
    setShowForm(true)
    setTestResult(null)
  }

  const handleEdit = (policy: NotificationPolicy) => {
    setFormError(null)
    setPageError(null)
    setEditingPolicy(policy)
    setFormData({
      name: policy.name,
      description: policy.description || '',
      enabled: policy.enabled,
      eventFilters: JSON.stringify(policy.eventFilters, null, 2),
      targetFilters: JSON.stringify(policy.targetFilters, null, 2),
      deliveryTargets: JSON.stringify(policy.deliveryTargets, null, 2),
      quietHours: policy.quietHours ? JSON.stringify(policy.quietHours, null, 2) : '',
      cooldownSeconds: policy.cooldownSeconds,
      dedupeWindowSeconds: policy.dedupeWindowSeconds,
      messageTemplate: policy.messageTemplate
    })
    setShowForm(true)
    setTestResult(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isSubmitting) return

    setFormError(null)
    setPageError(null)

    if (Object.keys(jsonFieldErrors).length > 0) {
      setFormError(t('notification-policies:errors.fixJsonFirst'))
      return
    }

    setIsSubmitting(true)

    try {
      const payload = {
        workspaceId,
        name: formData.name,
        description: formData.description || null,
        enabled: formData.enabled,
        eventFilters: parseJsonField(formData.eventFilters, t('notification-policies:fieldLabels.eventFilters')),
        targetFilters: parseJsonField(formData.targetFilters, t('notification-policies:fieldLabels.targetFilters')),
        deliveryTargets: parseJsonField(formData.deliveryTargets, t('notification-policies:fieldLabels.deliveryTargets')),
        quietHours: parseJsonField(formData.quietHours, t('notification-policies:fieldLabels.quietHours'), true),
        cooldownSeconds: formData.cooldownSeconds,
        dedupeWindowSeconds: formData.dedupeWindowSeconds,
        messageTemplate: formData.messageTemplate
      }

      const url = editingPolicy
        ? `/api/notification-policies/${editingPolicy.id}`
        : '/api/notification-policies'

      const method = editingPolicy ? 'PUT' : 'POST'

      const json = await apiFetch<ApiResponse<NotificationPolicy>>(url, {
        method,
        body: JSON.stringify(payload)
      })

      if (!json.success) {
        setFormError(t('notification-policies:errors.saveFailed', { error: json.error }))
        return
      }

      await fetchPolicies()
      setShowForm(false)
      setEditingPolicy(null)
      setFormError(null)
    } catch (err: unknown) {
      setFormError(t('notification-policies:errors.submitFailed', { error: getErrorMessage(err) }))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleTest = async (policyId: string) => {
    const sampleEvent = {
      workspaceId,
      sourceType: 'DEPLOYMENT',
      sourceId: 'test-deployment-id',
      eventType: 'DEPLOYMENT_FAILED',
      severity: 'CRITICAL',
      title: t('notification-policies:test.sampleTitle'),
      summary: t('notification-policies:test.sampleSummary'),
      payload: { test: true }
    }

    try {
      const json = await apiFetch<ApiResponse<PolicyTestResponse>>(`/api/notification-policies/${policyId}/test`, {
        method: 'POST',
        body: JSON.stringify({ event: sampleEvent })
      })

      if (!json.success) {
        setTestResult(t('notification-policies:test.failed', { error: json.error }))
        return
      }

      if (json.data?.matched) {
        setTestResult(t('notification-policies:test.matched', { message: json.data?.renderedMessage ?? '' }))
      } else {
        setTestResult(t('notification-policies:test.notMatched', { reason: json.data?.reason || t('notification-policies:errors.unknown') }))
      }
    } catch (err: unknown) {
      setTestResult(t('notification-policies:test.failed', { error: getErrorMessage(err) }))
    }
  }

  const handleToggleEnabled = async (policy: NotificationPolicy) => {
    setPageError(null)

    try {
      const json = await apiFetch<ApiResponse<NotificationPolicy>>(`/api/notification-policies/${policy.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...policy,
          enabled: !policy.enabled
        })
      })

      if (!json.success || !json.data) {
        setPageError(t('notification-policies:errors.toggleFailed', { error: json.error ?? t('notification-policies:errors.unknown') }))
        return
      }

      await fetchPolicies()
    } catch (err: unknown) {
      setPageError(t('notification-policies:errors.toggleFailed', { error: getErrorMessage(err) }))
    }
  }

  const handleCancelForm = () => {
    setShowForm(false)
    setEditingPolicy(null)
    setTestResult(null)
    setFormError(null)
  }

  if (loading) {
    return (
      <div className="p-8">
        <PageHeader title={t('notification-policies:title')} description={t('notification-policies:descriptionShort')} />
        <LoadingState message={t('notification-policies:loading')} />
      </div>
    )
  }

  return (
    <div className="p-8">
      <PageHeader
        title={t('notification-policies:title')}
        description={t('notification-policies:description')}
        actions={
          <button
            onClick={handleCreate}
            className="px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] hover:opacity-90 transition-colors"
          >
            {t('notification-policies:actions.createPolicy')}
          </button>
        }
      />

      {pageError && (
        <div className="mt-4 rounded-lg border border-[hsl(var(--destructive)_/_0.25)] bg-[hsl(var(--destructive)_/_0.08)] px-4 py-3 text-sm text-[hsl(var(--destructive))]">
          {pageError}
        </div>
      )}

      {showForm && (
        <SectionCard title={editingPolicy ? t('notification-policies:form.titleEdit') : t('notification-policies:form.titleCreate')} className="mt-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-[hsl(var(--destructive)_/_0.25)] bg-[hsl(var(--destructive)_/_0.08)] px-4 py-3 text-sm text-[hsl(var(--destructive))]">
                {formError}
              </div>
            )}
            <PolicyBasicFields formData={formData} setFormData={setFormData} />
            <PolicyJsonFields formData={formData} setFormData={setFormData} jsonFieldErrors={jsonFieldErrors} />
            <PolicyTimingFields formData={formData} setFormData={setFormData} />
            <PolicyTemplateAndActions
              formData={formData}
              setFormData={setFormData}
              editingPolicy={editingPolicy}
              onCancel={handleCancelForm}
              isSubmitting={isSubmitting}
            />
          </form>

          {testResult && (
            <div className="mt-4 rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--muted)_/_0.5)] p-4">
              <pre className="text-sm whitespace-pre-wrap">{testResult}</pre>
            </div>
          )}
        </SectionCard>
      )}

      <SectionCard title={t('notification-policies:listTitle')} className="mt-6">
        {policies.length === 0 ? (
          <EmptyState message={t('notification-policies:empty')} className="py-8" />
        ) : (
          <div className="space-y-4">
            {policies.map(policy => renderPolicyCard(policy))}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
