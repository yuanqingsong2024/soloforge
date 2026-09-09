import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiFetch } from '../lib/api'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionCard } from '../components/ui/SectionCard'
import { EmptyState, Button } from '../components/ui'
import { ThemeInput, ThemeSelect, ThemeTextarea } from '../components/ui/FormFields'

interface CommsTarget {
  id: string
  channel: string
  to: string
  displayName: string
  allowlisted: boolean
}

interface ContactTarget {
  id: string
  commsTargetId: string
  isPrimary: boolean
  channel: string
  toMasked: string
  displayName: string
}

interface Contact {
  id: string
  name: string
  company?: string | null
  tags: string[]
  notes: string
  contactTargets: ContactTarget[]
}

export function Contacts() {
  const { t } = useTranslation(['contacts'])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [targets, setTargets] = useState<CommsTarget[]>([])
  const [selectedContactId, setSelectedContactId] = useState('')
  const [bindTargetId, setBindTargetId] = useState('')

  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    void Promise.all([fetchContacts(), fetchTargets()])
  }, [])

  const selectedContact = useMemo(() => contacts.find(item => item.id === selectedContactId), [contacts, selectedContactId])

  const fetchContacts = async () => {
    const data = await apiFetch<Contact[]>('/api/contacts')
    setContacts(data)
  }

  const fetchTargets = async () => {
    const data = await apiFetch<CommsTarget[]>('/api/comms/targets')
    setTargets(data)
  }

  const handleCreate = async () => {
    if (!name.trim()) return
    await apiFetch('/api/contacts', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        company: company.trim() || undefined,
        tags: tagsText.split(',').map(item => item.trim()).filter(Boolean),
        notes
      })
    })
    setName('')
    setCompany('')
    setTagsText('')
    setNotes('')
    await fetchContacts()
  }

  const handleBindTarget = async () => {
    if (!selectedContactId || !bindTargetId) return
    await apiFetch(`/api/contacts/${selectedContactId}/targets`, {
      method: 'POST',
      body: JSON.stringify({
        commsTargetId: bindTargetId,
        isPrimary: true
      })
    })
    setBindTargetId('')
    await fetchContacts()
  }

  return (
    <div>
      <PageHeader title={t('contacts:pageTitle')} description={t('contacts:pageDescription')} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <SectionCard title={t('contacts:sections.createContact')}>
          <div className="space-y-3">
            <ThemeInput value={name} onChange={e => setName(e.target.value)} placeholder={t('contacts:form.namePlaceholder')} />
            <ThemeInput value={company} onChange={e => setCompany(e.target.value)} placeholder={t('contacts:form.companyPlaceholder')} />
            <ThemeInput value={tagsText} onChange={e => setTagsText(e.target.value)} placeholder={t('contacts:form.tagsPlaceholder')} />
            <ThemeTextarea value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('contacts:form.notesPlaceholder')} rows={4} className="resize-y" />
            <Button className="w-full" onClick={handleCreate}>{t('contacts:form.createContact')}</Button>
          </div>
        </SectionCard>

        <SectionCard title={t('contacts:sections.bindTarget')}>
          <div className="space-y-3">
            <ThemeSelect value={selectedContactId} onChange={e => setSelectedContactId(e.target.value)}>
              <option value="">{t('contacts:form.selectContactPlaceholder')}</option>
              {contacts.map(contact => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
            </ThemeSelect>

            <ThemeSelect value={bindTargetId} onChange={e => setBindTargetId(e.target.value)}>
              <option value="">{t('contacts:form.selectTargetPlaceholder')}</option>
              {targets.map(target => (
                <option key={target.id} value={target.id}>{target.displayName} / {target.channel} / {target.allowlisted ? t('contacts:form.allowlisted') : t('contacts:form.notAllowlisted')}</option>
              ))}
            </ThemeSelect>

            <Button variant="secondary" className="w-full" onClick={handleBindTarget}>{t('contacts:form.bindAsPrimary')}</Button>

            <div className="text-xs text-[hsl(var(--muted-foreground))]">{t('contacts:hints.allowlistedOnly')}</div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t('contacts:sections.contactList')}>
        <div className="space-y-3">
          {contacts.map(contact => (
            <div key={contact.id} className="p-3 border border-[hsl(var(--border))] rounded-md">
              <p className="font-medium">{contact.name} {contact.company ? ` / ${contact.company}` : ''}</p>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('contacts:list.tags', { tags: contact.tags.join(', ') || t('contacts:list.none') })}</p>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('contacts:list.notes', { notes: contact.notes || t('contacts:list.none') })}</p>
              <div className="mt-2 space-y-1">
                {contact.contactTargets.map(target => (
                  <p key={target.id} className="text-xs">{target.isPrimary ? t('contacts:list.primary') : t('contacts:list.backup')} / {target.displayName} / {target.channel} / {target.toMasked}</p>
                ))}
              </div>
            </div>
          ))}
          {contacts.length === 0 && <EmptyState message={t('contacts:list.empty')} />}
          {selectedContact && <p className="text-xs text-[hsl(var(--muted-foreground))]">{t('contacts:list.selected', { name: selectedContact.name })}</p>}
        </div>
      </SectionCard>
    </div>
  )
}
