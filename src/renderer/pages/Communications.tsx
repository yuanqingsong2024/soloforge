import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiFetch, ApiResponse } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { EmptyState, Button } from '../components/ui'
import { LoadingState } from '../components/ui/LoadingState'
import { ThemeCheckbox, ThemeInput, ThemeSelect, ThemeTextarea } from '../components/ui/FormFields'
import { useToast } from '../components/ui/Toast'

interface ConnectionProfile {
  id: string
  name: string
}

export type CommsProviderType = 'claude-code' | 'webhook'

interface CommsProfile {
  id: string
  name: string
  provider: CommsProviderType
  openclawProfileId?: string
  enabled: boolean
}

interface CommsTarget {
  id: string
  commsProfileId: string
  channel: string
  to: string
  displayName: string
  allowlisted: boolean
  notes?: string
}

export function Communications() {
  const { t } = useTranslation(['communications', 'common'])
  const { success, warning: showWarning, info: showInfo } = useToast()
  const [commsProfiles, setCommsProfiles] = useState<CommsProfile[]>([])
  const [targets, setTargets] = useState<CommsTarget[]>([])
  const [connectionProfiles, setConnectionProfiles] = useState<ConnectionProfile[]>([])
  const [loading, setLoading] = useState(true)

  const [newProfileName, setNewProfileName] = useState('')
  const [newProvider, setNewProvider] = useState<'claude-code' | 'webhook'>('claude-code')
  const [newOpenclawProfileId, setNewOpenclawProfileId] = useState('')

  const [newTargetProfileId, setNewTargetProfileId] = useState('')
  const [newTargetChannel, setNewTargetChannel] = useState('slack')
  const [newTargetTo, setNewTargetTo] = useState('')
  const [newTargetDisplayName, setNewTargetDisplayName] = useState('')
  const [newTargetAllowlisted, setNewTargetAllowlisted] = useState(false)
  const [newTargetNotes, setNewTargetNotes] = useState('')

  const [selectedTargetId, setSelectedTargetId] = useState('')
  const [testMessageBody, setTestMessageBody] = useState(t('communications:form.testMessageBodyPlaceholder'))
  const [statusMessage, setStatusMessage] = useState<string>('')
  const selectedTarget = useMemo(() => {
    return targets.find(target => target.id === selectedTargetId)
  }, [targets, selectedTargetId])

  useEffect(() => {
    void Promise.all([
      fetchCommsProfiles(),
      fetchTargets(),
      fetchConnectionProfiles()
    ]).finally(() => setLoading(false))
  }, [])

  const fetchCommsProfiles = async () => {
    const data = await apiFetch<CommsProfile[]>('/api/comms/profiles')
    setCommsProfiles(data)
  }

  const fetchTargets = async () => {
    const data = await apiFetch<CommsTarget[]>('/api/comms/targets')
    setTargets(data)
  }

  const fetchConnectionProfiles = async () => {
    const data = await apiFetch<ConnectionProfile[]>('/api/profiles')
    setConnectionProfiles(data)
  }

  const handleCreateCommsProfile = async () => {
    if (!newProfileName.trim()) return

    await apiFetch('/api/comms/profiles', {
      method: 'POST',
      body: JSON.stringify({
        name: newProfileName,
        provider: newProvider,
        enabled: true
      })
    })

    setNewProfileName('')
    setNewOpenclawProfileId('')
    await fetchCommsProfiles()
  }

  const handleToggleCommsProfile = async (profile: CommsProfile) => {
    await apiFetch(`/api/comms/profiles/${profile.id}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled: !profile.enabled })
    })

    await fetchCommsProfiles()
  }

  const handleCreateTarget = async () => {
    if (!newTargetProfileId || !newTargetTo.trim() || !newTargetDisplayName.trim()) return

    const result = await apiFetch<ApiResponse<{ status: string; approvalId?: string; message?: string }>>('/api/comms/targets', {
      method: 'POST',
      body: JSON.stringify({
        commsProfileId: newTargetProfileId,
        channel: newTargetChannel,
        to: newTargetTo,
        displayName: newTargetDisplayName,
        allowlisted: newTargetAllowlisted,
        notes: newTargetNotes || undefined
      })
    })

    if (result.success && result.data) {
      if (result.data.status === 'pending_approval') {
        setStatusMessage(t('communications:status.targetCreated', { approvalId: result.data.approvalId }))
      } else if (result.data.status === 'success') {
        setStatusMessage(t('communications:messages.targetCreateSuccess'))
      } else {
        setStatusMessage(result.data.message || t('communications:messages.targetCreateFailed'))
      }
    }

    setNewTargetTo('')
    setNewTargetDisplayName('')
    setNewTargetNotes('')
    setNewTargetAllowlisted(false)
    await fetchTargets()
  }

  const handleRequestAllowlist = async (target: CommsTarget) => {
    if (target.allowlisted) {
      setStatusMessage(t('communications:messages.allowlistExists'))
      return
    }

    const result = await apiFetch<ApiResponse<{ status: string; approvalId?: string; message?: string }>>(`/api/comms/targets/${target.id}/request-allowlist`, {
      method: 'POST'
    })

    if (result.success && result.data) {
      if (result.data.status === 'pending_approval') {
        setStatusMessage(t('communications:status.allowlistSubmitted', { approvalId: result.data.approvalId }))
      } else if (result.data.status === 'success' || result.data.status === 'already_allowlisted') {
        setStatusMessage(t('communications:messages.allowlistUpdated'))
      } else {
        setStatusMessage(result.data.message || t('communications:messages.allowlistSubmitFailed'))
      }
    }

    await fetchTargets()
  }

  const handleSendTestMessage = async () => {
    if (!selectedTarget) return

    const draft = await apiFetch<{ id: string }>('/api/outbound-messages', {
      method: 'POST',
      body: JSON.stringify({
        channel: selectedTarget.channel,
        to: selectedTarget.to,
        subject: t('communications:form.testMessageSubjectPlaceholder'),
        body: testMessageBody,
        status: 'DRAFT'
      })
    })

    const sendResult = await apiFetch<ApiResponse<{ status: string; approvalId?: string; message?: string }>>(`/api/outbound-messages/${draft.id}/send`, {
      method: 'POST'
    })

    if (sendResult.success && sendResult.data) {
      if (sendResult.data.status === 'blocked_allowlist') {
        showWarning(t('communications:messages.intercepted'), sendResult.data.message || t('communications:messages.targetNotAllowed'))
        return
      }

      if (sendResult.data.status === 'pending_approval') {
        showInfo(t('communications:status.approvalSubmitted'), t('communications:status.approvalId', { approvalId: sendResult.data.approvalId }))
        return
      }

      success(t('communications:status.testSent'), t('communications:status.testSentDescription'))
    }
  }

  if (loading) {
    return <LoadingState message="Loading communications..." />
  }

  return (
    <div>
      <PageHeader
        title={t('communications:section.title')}
        description={t('communications:section.description')}
      />

      {statusMessage && (
        <div className="mb-4 rounded-lg border border-[hsl(var(--google-blue)_/_0.12)] bg-[hsl(var(--google-blue)_/_0.08)] px-4 py-3 text-sm text-[hsl(var(--foreground))] shadow-sm">
          {statusMessage}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <SectionCard title={t('communications:section.commsProfiles')} description={t('communications:section.profileDescription')}>
          <div className="space-y-3 mb-4">
            {commsProfiles.map(profile => (
              <div key={profile.id} className="flex items-center justify-between rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] p-3 shadow-sm">
                <div>
                  <p className="font-medium text-[hsl(var(--foreground))]">{profile.name}</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">provider: {profile.provider}</p>
                </div>
                <Button variant={profile.enabled ? 'secondary' : 'secondary'} size="sm" onClick={() => handleToggleCommsProfile(profile)}>
                  {profile.enabled ? t('communications:profile.enabled') : t('communications:profile.disabled')}
                </Button>
              </div>
            ))}
            {commsProfiles.length === 0 && (
              <EmptyState message={t('communications:empty.profiles')} />
            )}
          </div>

          <div className="pt-4 border-t border-[hsl(var(--border))] space-y-3">
            <h3 className="text-sm font-medium text-[hsl(var(--foreground))]">{t('communications:profile.newProfile')}</h3>
            <ThemeInput
              value={newProfileName}
              onChange={e => setNewProfileName(e.target.value)}
              placeholder={t('communications:profile.profileName')}
              fieldSize="lg"
              fieldShape="pill"
            />
            <ThemeSelect
              value={newProvider}
              onChange={e => setNewProvider(e.target.value as CommsProviderType)}
              fieldSize="lg"
              fieldShape="pill"
            >
              <option value="claude-code">claude-code</option>
              <option value="webhook">webhook</option>
            </ThemeSelect>
            <ThemeSelect
              value={newOpenclawProfileId}
              onChange={e => setNewOpenclawProfileId(e.target.value)}
              fieldSize="lg"
              fieldShape="pill"
            >
              <option value="">{t('communications:profile.selectOpenClawProfile')}</option>
              {connectionProfiles.map(profile => (
                <option key={profile.id} value={profile.id}>{profile.name}</option>
              ))}
            </ThemeSelect>
            <Button className="w-full" onClick={handleCreateCommsProfile}>
              {t('communications:form.createProfile')}
            </Button>
          </div>
        </SectionCard>

        <SectionCard title={t('communications:sections.testSection')} description={t('communications:sections.testSectionDescription')}>
          <div className="space-y-3">
            <ThemeSelect
              value={selectedTargetId}
              onChange={e => setSelectedTargetId(e.target.value)}
              fieldSize="lg"
              fieldShape="pill"
            >
              <option value="">{t('communications:form.selectTarget')}</option>
              {targets.map(target => (
                <option key={target.id} value={target.id}>
                  {target.displayName} ({target.channel} / {target.to})
                </option>
              ))}
            </ThemeSelect>
            <ThemeTextarea value={testMessageBody} onChange={e => setTestMessageBody(e.target.value)} fieldSize="lg" fieldShape="soft" rows={6} />
            <Button variant="secondary" className="w-full" onClick={handleSendTestMessage} disabled={!selectedTargetId}>
              {t('communications:form.sendTestMessage')}
            </Button>
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t('communications:sections.commsTargets')} description={t('communications:sections.commsTargetsDescription')}>
        <div className="space-y-3 mb-4">
          {targets.map(target => (
            <div key={target.id} className="flex items-center justify-between rounded-lg border border-[hsl(var(--border)_/_0.82)] bg-[hsl(var(--card))] p-3 shadow-sm">
              <div>
                <p className="font-medium text-[hsl(var(--foreground))]">{target.displayName}</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">{target.channel} / {target.to}</p>
                {target.notes && <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">{t('communications:columns.notes')}：{target.notes}</p>}
              </div>
              <Button variant="secondary" size="sm" onClick={() => handleRequestAllowlist(target)}>
                {target.allowlisted ? t('communications:buttons.allowlisted') : t('communications:buttons.requestAllowlist')}
              </Button>
            </div>
          ))}
          {targets.length === 0 && (
            <EmptyState message={t('communications:empty.targets')} />
          )}
        </div>

        <div className="pt-4 border-t border-[hsl(var(--border))] grid grid-cols-1 md:grid-cols-2 gap-3">
          <ThemeSelect value={newTargetProfileId} onChange={e => setNewTargetProfileId(e.target.value)} fieldSize="lg" fieldShape="pill">
            <option value="">{t('communications:form.selectProfile')}</option>
            {commsProfiles.map(profile => (
              <option key={profile.id} value={profile.id}>{profile.name}</option>
            ))}
          </ThemeSelect>
          <ThemeSelect
            value={newTargetChannel}
            onChange={e => setNewTargetChannel(e.target.value)}
            className="rounded-full px-4 py-2.5 text-sm"
          >
            <option value="slack">slack</option>
            <option value="telegram">telegram</option>
            <option value="discord">discord</option>
            <option value="msteams">msteams</option>
            <option value="signal">signal</option>
            <option value="whatsapp">whatsapp</option>
            <option value="imessage">imessage</option>
          </ThemeSelect>
          <ThemeInput
            value={newTargetTo}
            onChange={e => setNewTargetTo(e.target.value)}
            placeholder={t('communications:form.recipientPlaceholder')}
            className="rounded-full px-4 py-2.5 text-sm"
          />
          <ThemeInput
            value={newTargetDisplayName}
            onChange={e => setNewTargetDisplayName(e.target.value)}
            placeholder={t('communications:form.newTargetDisplayNamePlaceholder')}
            className="rounded-full px-4 py-2.5 text-sm"
          />
          <ThemeInput
            value={newTargetNotes}
            onChange={e => setNewTargetNotes(e.target.value)}
            placeholder={t('communications:form.newTargetNotesPlaceholder')}
            className="rounded-full px-4 py-2.5 text-sm md:col-span-2"
          />
          <label className="md:col-span-2 flex items-center gap-2 text-sm text-[hsl(var(--foreground))]">
            <ThemeCheckbox checked={newTargetAllowlisted} onChange={e => setNewTargetAllowlisted(e.target.checked)} />
            {t('communications:form.allowlistOnCreate')}
          </label>
          <Button className="md:col-span-2" onClick={handleCreateTarget}>
            {t('communications:form.createTarget')}
          </Button>
        </div>
      </SectionCard>
    </div>
  )
}
