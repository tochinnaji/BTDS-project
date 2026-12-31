import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  IconActivity, IconAlertCircle, IconBell, IconCalendar, IconChartBar, IconCheck, IconChevronDown,
  IconCircleCheck, IconCode, IconCommand, IconCopy, IconEye, IconEyeOff, IconHelpCircle,
  IconArrowRight, IconArrowUpRight, IconKey, IconListDetails, IconLogout, IconMenu2, IconPlus, IconPlayerPause,
  IconPlayerPlay, IconPencil, IconPlugConnected, IconRefresh, IconSearch, IconSend,
  IconSettings, IconShieldCheck, IconTerminal2, IconTrash, IconUsers, IconX,
} from '@tabler/icons-react'
import './App.css'
import './Wdc.css'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:4000/api'
const iconProps = { size: 17, stroke: 1.8, 'aria-hidden': true }
const signatureGuideCode = `import crypto from 'node:crypto'
import express from 'express'

const app = express()

app.post('/webhooks/wdc', express.raw({ type: 'application/json' }), (req, res) => {
  const received = req.get('webhookly-signature')
  const expected = 'sha256=' + crypto
    .createHmac('sha256', process.env.WDC_SIGNING_SECRET)
    .update(req.body)
    .digest('hex')

  const valid = received && Buffer.byteLength(received) === Buffer.byteLength(expected) &&
    crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected))

  if (!valid) return res.status(401).json({ error: 'Invalid signature' })

  const event = JSON.parse(req.body.toString('utf8'))
  console.log(event.type, event.data)
  res.sendStatus(204)
})`

function eventSenderCode(ingestionUrl) {
  return `import crypto from 'node:crypto'

// Run this in your own backend after an order, payment, or stock update succeeds.
await fetch('${ingestionUrl}', {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    authorization: \`Bearer \${process.env.WDC_API_KEY}\`,
    'webhookly-timestamp': new Date().toISOString(),
  },
  body: JSON.stringify({
    eventType: 'order.created',
    idempotencyKey: crypto.randomUUID(),
    payload: { orderId: order.id, total: order.total },
  }),
})`
}

function displayDelivery(row) {
  const status = row.status[0].toUpperCase() + row.status.slice(1)
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(row.created_at)) / 1000))
  const time = seconds < 60 ? 'just now' : seconds < 3600 ? `${Math.floor(seconds / 60)} min ago` : `${Math.floor(seconds / 3600)} hr ago`
  return { ...row, event: row.event_type, endpoint: row.endpoint_name, time, status, code: row.response_status || (status === 'Pending' ? '...' : '-'), color: status === 'Delivered' ? 'green' : status === 'Failed' ? 'red' : 'amber', body: JSON.stringify(row.payload, null, 2), retryAt: row.next_attempt_at ? new Date(row.next_attempt_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null }
}

function App() {
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('wdc_session'))
  const [showPublicAuth, setShowPublicAuth] = useState(() => Boolean(window.location.hash))
  const [publicAuthMode, setPublicAuthMode] = useState('signup')
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(() => !localStorage.getItem('wdc_session'))
  const [view, setView] = useState('deliveries')
  const [deliveries, setDeliveries] = useState([])
  const [endpoints, setEndpoints] = useState([])
  const [events, setEvents] = useState([])
  const [apiKeys, setApiKeys] = useState([])
  const [team, setTeam] = useState(null)
  const [securityAlerts, setSecurityAlerts] = useState([])
  const [workspace, setWorkspace] = useState(null)
  const [workspaces, setWorkspaces] = useState([])
  const activeWorkspaceIdRef = useRef(null)
  const [selected, setSelected] = useState(null)
  const [filter, setFilter] = useState('All')
  const [deliverySearch, setDeliverySearch] = useState('')
  const [deliveryRange, setDeliveryRange] = useState('All time')
  const [isLoadingData, setIsLoadingData] = useState(false)
  const [appId, setAppId] = useState(null)
  const [eventType, setEventType] = useState('order.created')
  const [showEvent, setShowEvent] = useState(false)
  const [showEndpoint, setShowEndpoint] = useState(false)
  const [editingEndpoint, setEditingEndpoint] = useState(null)
  const [endpointPendingDelete, setEndpointPendingDelete] = useState(null)
  const [showKeyForm, setShowKeyForm] = useState(false)
  const [apiKeyName, setApiKeyName] = useState('')
  const [newApiKey, setNewApiKey] = useState('')
  const [showInvite, setShowInvite] = useState(false)
  const [inviteLink, setInviteLink] = useState('')
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false)
  const [endpointForm, setEndpointForm] = useState({ name: '', url: '', signingSecret: '' })
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [showNotifications, setShowNotifications] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [showIntegrationGuide, setShowIntegrationGuide] = useState(false)
  const [guideSection, setGuideSection] = useState('overview')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [showCommandPalette, setShowCommandPalette] = useState(false)
  const [filterReferenceTime] = useState(() => Date.now())
  const [activeAction, setActiveAction] = useState('')

  const filteredDeliveries = useMemo(() => {
    const search = deliverySearch.trim().toLowerCase()
    const rangeStart = deliveryRange === 'Today' ? new Date(new Date(filterReferenceTime).setHours(0, 0, 0, 0)) : deliveryRange === 'Last 7 days' ? new Date(filterReferenceTime - 7 * 24 * 60 * 60 * 1000) : deliveryRange === 'Last 30 days' ? new Date(filterReferenceTime - 30 * 24 * 60 * 60 * 1000) : null
    return deliveries.filter((item) => {
      const matchesStatus = filter === 'All' || item.status === filter
      const matchesSearch = !search || [item.event, item.endpoint, item.id].some((value) => value?.toLowerCase().includes(search))
      const matchesRange = !rangeStart || new Date(item.created_at) >= rangeStart
      return matchesStatus && matchesSearch && matchesRange
    })
  }, [deliveries, deliveryRange, deliverySearch, filter, filterReferenceTime])
  const deliveredCount = deliveries.filter((item) => item.status === 'Delivered').length

  const apiFetch = useCallback(async (path, options = {}) => {
    const headers = new Headers(options.headers)
    if (authToken) headers.set('authorization', `Bearer ${authToken}`)
    return fetch(`${API}${path}`, { ...options, headers })
  }, [authToken])

  const loadData = useCallback(async (preferredWorkspaceId) => {
    setIsLoadingData(true)
    try {
      const appsResponse = await apiFetch('/apps')
      if (appsResponse.status === 401) throw new Error('SESSION_EXPIRED')
      const apps = await appsResponse.json()
      const currentWorkspaceId = preferredWorkspaceId || activeWorkspaceIdRef.current
      const activeWorkspace = apps.find((workspace) => workspace.id === currentWorkspaceId) || apps[0]
      if (!activeWorkspace) throw new Error('No workspace is available for this account.')
      setWorkspace(activeWorkspace)
      setWorkspaces(apps)
      activeWorkspaceIdRef.current = activeWorkspace.id
      setAppId(activeWorkspace.id)
      const [deliveryRows, endpointRows, eventRows, apiKeyRows, teamResult, alertsResult] = await Promise.all([
        apiFetch(`/deliveries?appId=${activeWorkspace.id}`).then((response) => response.json()),
        apiFetch(`/endpoints?appId=${activeWorkspace.id}`).then((response) => response.json()),
        apiFetch(`/events?appId=${activeWorkspace.id}`).then((response) => response.json()),
        apiFetch(`/apps/${activeWorkspace.id}/api-keys`).then((response) => response.json()),
        apiFetch(`/apps/${activeWorkspace.id}/team`).then((response) => response.ok ? response.json() : null),
        apiFetch(`/apps/${activeWorkspace.id}/security-alerts`).then((response) => response.ok ? response.json() : []),
      ])
      const formatted = deliveryRows.map(displayDelivery)
      setDeliveries(formatted)
      setEndpoints(endpointRows)
      setEvents(eventRows)
      setApiKeys(apiKeyRows)
      setTeam(teamResult)
      setSecurityAlerts(alertsResult)
      setSelected((current) => formatted.find((item) => item.id === current?.id) || formatted[0] || null)
    } finally {
      setIsLoadingData(false)
    }
  }, [apiFetch])

  useEffect(() => {
    if (!authToken) return undefined
    apiFetch('/auth/me').then(async (response) => {
      if (!response.ok) throw new Error('SESSION_EXPIRED')
      const result = await response.json()
      setUser(result.user)
      await loadData(localStorage.getItem(`wdc_active_workspace_${result.user.id}`))
    }).catch((loadError) => {
      if (loadError.message === 'SESSION_EXPIRED') { localStorage.removeItem('wdc_session'); setAuthToken(null) } else setError(loadError.message)
    }).finally(() => setAuthReady(true))
    return undefined
  }, [authToken, apiFetch, loadData])
  useEffect(() => {
    if (!notice) return undefined
    const timeoutId = window.setTimeout(() => setNotice(''), 3500)
    return () => window.clearTimeout(timeoutId)
  }, [notice])
  useEffect(() => {
    if (!mobileMenuOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [mobileMenuOpen])
  useEffect(() => {
    const onKeyDown = (event) => {
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      if (event.key === 'Escape') setShowCommandPalette(false)
      if (event.key === '/' && !isTyping) { event.preventDefault(); setShowCommandPalette(true) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  async function authenticate(mode, form) {
    const response = await fetch(`${API}/auth/${mode}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Unable to authenticate.')
    if (form.inviteToken) {
      const inviteResponse = await fetch(`${API}/invitations/accept`, { method: 'POST', headers: { authorization: `Bearer ${result.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ token: form.inviteToken }) })
      const inviteResult = await inviteResponse.json()
      if (!inviteResponse.ok) throw new Error(inviteResult.error || 'Unable to accept the invitation.')
    }
    localStorage.setItem('wdc_session', result.token); setUser(result.user); setAuthToken(result.token)
  }

  async function logout() {
    try { await apiFetch('/auth/logout', { method: 'POST' }) } finally {
      localStorage.removeItem('wdc_session'); setAuthToken(null); setUser(null); setWorkspace(null); setDeliveries([]); setEndpoints([]); setEvents([]); setApiKeys([])
    }
  }

  async function sendEvent() {
    if (!appId) return setError('The TKC Foods demo is not ready yet.')
    setError('')
    setNotice('')
    setActiveAction('event')
    try {
      const response = await apiFetch('/events', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ appId, eventType, payload: { order_id: `TKC-${Date.now().toString().slice(-4)}`, total: 9200 }, idempotencyKey: crypto.randomUUID() }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to send event.')
      await loadData()
      setShowEvent(false)
      setNotice(result.deliveries.some((delivery) => delivery.status === 'pending') ? `${eventType} is queued for retry.` : `${eventType} was delivered.`)
    } catch (sendError) {
      setError(sendError.message)
    } finally {
      setActiveAction('')
    }
  }

  async function addEndpoint(event) {
    event.preventDefault()
    if (!appId) return
    setError(''); setNotice('')
    setActiveAction('endpoint')
    try {
      const response = await apiFetch('/endpoints', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ appId, ...endpointForm }),
      })
      if (!response.ok) throw new Error((await response.json()).error || 'Unable to add endpoint.')
      await loadData(); setShowEndpoint(false); setEndpointForm({ name: '', url: '', signingSecret: '' }); setNotice('Endpoint added successfully.')
    } catch (endpointError) {
      setError(endpointError.message)
    } finally {
      setActiveAction('')
    }
  }

  async function toggleEndpoint(endpoint) {
    setError(''); setNotice('')
    const response = await apiFetch(`/endpoints/${endpoint.id}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ isActive: !endpoint.is_active }),
    })
    if (!response.ok) return setError((await response.json()).error || 'Unable to update endpoint.')
    await loadData()
    setNotice(`${endpoint.name} ${endpoint.is_active ? 'paused' : 'activated'}.`)
  }

  async function createFailureDemo() {
    const response = await apiFetch(`/apps/${appId}/test-endpoints/failure`, { method: 'POST' })
    const result = await response.json()
    if (!response.ok) return setError(result.error || 'Unable to create failure demo.')
    await loadData()
    setNotice(result.created ? 'Failure demo endpoint created. Send an event to test retries.' : 'Failure demo endpoint is active.')
  }

  function openEditEndpoint(endpoint) {
    setEndpointForm({ name: endpoint.name, url: endpoint.url, signingSecret: '' })
    setEditingEndpoint(endpoint)
    setShowEndpoint(true)
  }

  async function updateEndpoint(event) {
    event.preventDefault()
    if (!editingEndpoint) return
    const body = { name: endpointForm.name, url: endpointForm.url }
    if (endpointForm.signingSecret) body.signingSecret = endpointForm.signingSecret
    setActiveAction('endpoint')
    try {
      const response = await apiFetch(`/endpoints/${editingEndpoint.id}`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      })
      if (!response.ok) throw new Error((await response.json()).error || 'Unable to update endpoint.')
      await loadData(); setShowEndpoint(false); setEditingEndpoint(null); setEndpointForm({ name: '', url: '', signingSecret: '' }); setNotice('Endpoint updated.')
    } catch (endpointError) {
      setError(endpointError.message)
    } finally {
      setActiveAction('')
    }
  }

  async function deleteEndpoint(endpoint) {
    setEndpointPendingDelete(endpoint)
  }

  async function confirmDeleteEndpoint() {
    if (!endpointPendingDelete) return
    const endpoint = endpointPendingDelete
    setEndpointPendingDelete(null)
    const response = await apiFetch(`/endpoints/${endpoint.id}`, { method: 'DELETE' })
    if (!response.ok) return setError((await response.json()).error || 'Unable to remove endpoint.')
    await loadData(); setNotice(`${endpoint.name} was removed.`)
  }

  async function createApiKey(event) {
    event.preventDefault()
    setActiveAction('api-key')
    try {
      const response = await apiFetch(`/apps/${appId}/api-keys`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: apiKeyName }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to create API key.')
      setShowKeyForm(false); setApiKeyName(''); setNewApiKey(result.apiKey)
      await loadData()
    } catch (keyError) {
      setError(keyError.message)
    } finally {
      setActiveAction('')
    }
  }

  async function revokeApiKey(key) {
    const response = await apiFetch(`/api-keys/${key.id}/revoke`, { method: 'POST' })
    if (!response.ok) return setError((await response.json()).error || 'Unable to revoke API key.')
    await loadData(); setNotice(`${key.name} was revoked.`)
  }

  async function rotateApiKey(key) {
    const response = await apiFetch(`/api-keys/${key.id}/rotate`, { method: 'POST' })
    const result = await response.json()
    if (!response.ok) return setError(result.error || 'Unable to rotate API key.')
    setNewApiKey(result.apiKey)
    await loadData()
    setNotice('Replacement key created. Update your app, then revoke the old key.')
  }

  async function createInvite(form) {
    const response = await apiFetch(`/apps/${appId}/invitations`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Unable to create invitation.')
    setShowInvite(false)
    if (result.emailed) setNotice('Invitation email sent.')
    else setInviteLink(result.inviteUrl || `${window.location.origin}/#invite=${result.inviteToken}`)
    await loadData()
  }

  async function updateMemberRole(member, role) {
    const response = await apiFetch(`/apps/${appId}/members/${member.user_id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role }) })
    const result = await response.json()
    if (!response.ok) return setError(result.error || 'Unable to update the staff role.')
    await loadData(); setNotice(`${member.name} is now a ${role}.`)
  }

  async function removeMember(member) {
    if (!window.confirm(`Remove ${member.name}'s access to this workspace?`)) return
    const response = await apiFetch(`/apps/${appId}/members/${member.user_id}`, { method: 'DELETE' })
    if (!response.ok) return setError((await response.json()).error || 'Unable to remove staff access.')
    await loadData(); setNotice(`${member.name}'s access was removed.`)
  }

  async function createWorkspace(form) {
    const slug = form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `workspace-${globalThis.crypto.randomUUID().slice(0, 8)}`
    const response = await apiFetch('/apps', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: form.name, slug }) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Unable to create workspace.')
    localStorage.setItem(`wdc_active_workspace_${user.id}`, result.id)
    activeWorkspaceIdRef.current = result.id; setView('deliveries'); await loadData(result.id); setNotice(`${result.name} workspace created. Your test receiver is ready.`)
  }

  async function selectWorkspace(nextWorkspace) {
    setWorkspaceMenuOpen(false)
    setMobileMenuOpen(false)
    localStorage.setItem(`wdc_active_workspace_${user.id}`, nextWorkspace.id)
    activeWorkspaceIdRef.current = nextWorkspace.id
    await loadData(nextWorkspace.id)
    setNotice(`Switched to ${nextWorkspace.name}.`)
  }

  async function retry(delivery = selected) {
    if (!delivery) return
    const response = await apiFetch(`/deliveries/${delivery.id}/retry`, { method: 'POST' })
    const result = await response.json()
    if (!response.ok) return setError(result.error || 'Unable to retry delivery.')
    await loadData(); setNotice(result.status === 'pending' ? 'Retry attempted. WDC scheduled the next retry.' : 'Delivery retried.')
  }

  async function loadDeliveryAttempts(deliveryId) {
    const response = await apiFetch(`/deliveries/${deliveryId}/attempts`)
    if (!response.ok) throw new Error('Unable to load delivery attempts.')
    return response.json()
  }

  async function saveWorkspace(name) {
    const response = await apiFetch(`/apps/${appId}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) })
    if (!response.ok) return setError((await response.json()).error || 'Unable to update workspace.')
    await loadData(); setNotice('Workspace name updated.')
  }

  async function updateAccount(form) {
    const response = await apiFetch('/auth/me', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Unable to update your account.')
    setUser(result.user)
    setNotice('Account details updated.')
  }

  async function deleteWorkspace() {
    if (!workspace || !window.confirm(`Delete ${workspace.name}? This permanently removes its endpoints, API keys, events, deliveries, invitations, and logs.`)) return
    const deletedWorkspace = workspace
    const response = await apiFetch(`/apps/${deletedWorkspace.id}`, { method: 'DELETE' })
    if (!response.ok) return setError((await response.json()).error || 'Unable to delete workspace.')
    const remaining = workspaces.filter((item) => item.id !== deletedWorkspace.id)
    localStorage.removeItem(`wdc_active_workspace_${user.id}`)
    setWorkspaces(remaining)
    setSelected(null)
    if (remaining[0]) {
      localStorage.setItem(`wdc_active_workspace_${user.id}`, remaining[0].id)
      setView('deliveries')
      await loadData(remaining[0].id)
    } else {
      setWorkspace(null); activeWorkspaceIdRef.current = null; setAppId(null); setDeliveries([]); setEndpoints([]); setEvents([]); setApiKeys([]); setTeam(null); setSecurityAlerts([]); setView('new-workspace')
    }
    setNotice(`${deletedWorkspace.name} workspace deleted.`)
  }

  const navItems = [
    ['deliveries', 'Deliveries', IconActivity], ['events', 'Events', IconListDetails], ['endpoints', 'Endpoints', IconPlugConnected], ['api-keys', 'API Keys', IconKey], ['verify', 'Verify', IconShieldCheck], ['security', 'Security', IconAlertCircle], ['team', 'Team', IconUsers], ['logs', 'Logs', IconTerminal2],
  ]

  if (!authReady) return <LoadingScreen />
  if (!user) return showPublicAuth ? <AuthScreen onAuthenticate={authenticate} initialMode={window.location.hash.includes('reset=') ? 'reset-confirm' : publicAuthMode} onBack={() => setShowPublicAuth(false)} /> : <LandingPage onGetStarted={() => { setPublicAuthMode('signup'); setShowPublicAuth(true) }} onSignIn={() => { setPublicAuthMode('login'); setShowPublicAuth(true) }} />

  return <main className="app-shell">
    <button className={`mobile-nav-backdrop ${mobileMenuOpen ? 'is-open' : ''}`} onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation" aria-hidden={!mobileMenuOpen} tabIndex={mobileMenuOpen ? 0 : -1} />
    <aside className={`sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
      <div className="drawer-header"><div className="brand"><span className="brand-mark webhookly-mark">W</span><span>webhookly</span></div><button className="drawer-close-button" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation" title="Close navigation"><IconPlus {...iconProps} /></button></div>
      <div className="workspace-switcher"><button className="workspace" onClick={() => setWorkspaceMenuOpen((open) => !open)} aria-expanded={workspaceMenuOpen} aria-haspopup="menu"><span className="workspace-dot" />{workspace?.name || 'Workspace'} <IconChevronDown {...iconProps} /></button>{workspaceMenuOpen && <div className="workspace-menu" role="menu">{workspaces.map((item) => <button key={item.id} className={item.id === appId ? 'workspace-choice active' : 'workspace-choice'} onClick={() => selectWorkspace(item)} role="menuitem">{item.name}{item.id === appId && <IconCheck {...iconProps} />}</button>)}<button className="workspace-create" onClick={() => { setWorkspaceMenuOpen(false); setView('new-workspace'); setMobileMenuOpen(false) }} role="menuitem"><IconPlus {...iconProps} /> Create new workspace</button></div>}</div>
      <nav aria-label="Main navigation">{navItems.map(([id, label, Icon]) => <button key={id} className={`nav-item ${view === id ? 'active' : ''}`} onClick={() => { setView(id); setMobileMenuOpen(false) }} aria-label={label} title={label}><Icon {...iconProps} /><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom"><button className={`nav-item ${view === 'account' ? 'active' : ''}`} onClick={() => { setView('account'); setMobileMenuOpen(false) }} aria-label="Account" title="Account"><IconUsers {...iconProps} /><span>Account</span></button><button className={`nav-item ${view === 'settings' ? 'active' : ''}`} onClick={() => { setView('settings'); setMobileMenuOpen(false) }} aria-label="Settings" title="Settings"><IconSettings {...iconProps} /><span>Settings</span></button><div className="user"><div className="avatar">{user.name.slice(0, 2).toUpperCase()}</div><div><strong>{user.name}</strong><small>Owner</small></div><button className="logout-button" onClick={logout} aria-label="Sign out" title="Sign out"><IconLogout {...iconProps} /></button></div></div>
    </aside>

    <section className="content">
      <header className="topbar"><div className="topbar-left"><button className={`mobile-menu-button ${mobileMenuOpen ? 'is-open' : ''}`} onClick={() => setMobileMenuOpen((open) => !open)} aria-label={mobileMenuOpen ? 'Close navigation' : 'Open navigation'} title={mobileMenuOpen ? 'Close navigation' : 'Navigation'} aria-expanded={mobileMenuOpen}><span className="menu-glyph"><IconMenu2 {...iconProps} /><IconPlus {...iconProps} /></span></button><div className="crumb">Workspace <b>/</b><strong>{view[0].toUpperCase() + view.slice(1)}</strong></div></div><div className="top-actions"><button className="command-trigger" onClick={() => setShowCommandPalette(true)} aria-label="Open quick actions" title="Quick actions"><IconCommand {...iconProps} /><span>Quick actions</span><kbd>/</kbd></button><button className="icon-button top-action" aria-label="Notifications" title="Notifications" onClick={() => { setShowNotifications((visible) => !visible); setShowHelp(false) }}><IconBell {...iconProps} /></button><button className="icon-button top-action" aria-label="Help" title="Help" onClick={() => { setShowHelp((visible) => !visible); setShowNotifications(false) }}><IconHelpCircle {...iconProps} /></button><TopPopover type={showNotifications ? 'notifications' : showHelp ? 'help' : null} deliveries={deliveries} onClose={() => { setShowNotifications(false); setShowHelp(false) }} onOpenGuide={(section) => { setGuideSection(section); setShowHelp(false); setShowIntegrationGuide(true) }} /></div></header>
      {notice && <div className="toast"><IconCircleCheck {...iconProps} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification"><IconX {...iconProps} /></button></div>}
      {error && <div className="toast error-toast"><IconAlertCircle {...iconProps} />{error}<button onClick={() => setError('')} aria-label="Dismiss error"><IconX {...iconProps} /></button></div>}
      {view === 'deliveries' && <DeliveriesView workspace={workspace} endpointCount={endpoints.filter((endpoint) => endpoint.is_active).length} deliveries={filteredDeliveries} allDeliveries={deliveries} selected={selected} setSelected={setSelected} filter={filter} setFilter={setFilter} search={deliverySearch} setSearch={setDeliverySearch} range={deliveryRange} setRange={setDeliveryRange} deliveredCount={deliveredCount} isLoading={isLoadingData} apiKeyCount={apiKeys.filter((key) => !key.revoked_at).length} onSend={() => setShowEvent(true)} onRetry={retry} />}
      {view === 'endpoints' && <EndpointsView endpoints={endpoints} onAdd={() => { setEditingEndpoint(null); setEndpointForm({ name: '', url: '', signingSecret: '' }); setShowEndpoint(true) }} onToggle={toggleEndpoint} onEdit={openEditEndpoint} onDelete={deleteEndpoint} onCreateFailure={createFailureDemo} />}
      {view === 'api-keys' && <ApiKeysView apiKeys={apiKeys} onCreate={() => setShowKeyForm(true)} onRevoke={revokeApiKey} onRotate={rotateApiKey} />}
      {view === 'verify' && <SignatureGuideView />}
      {view === 'security' && <SecurityView alerts={securityAlerts} />}
      {view === 'team' && <TeamView team={team} onInvite={() => setShowInvite(true)} onUpdateRole={updateMemberRole} onRemoveMember={removeMember} />}
      {view === 'events' && <EventsView events={events} onSend={() => setShowEvent(true)} />}
      {view === 'logs' && <LogsView deliveries={deliveries} />}
      {view === 'settings' && <SettingsView key={workspace?.id} workspace={workspace} endpointCount={endpoints.length} onSave={saveWorkspace} onDelete={deleteWorkspace} />}
      {view === 'account' && <AccountView user={user} workspace={workspace} onSave={updateAccount} onLogout={logout} />}
      {view === 'new-workspace' && <NewWorkspaceView onCreate={createWorkspace} onCancel={() => setView('deliveries')} />}
    </section>

    {view === 'deliveries' && <DeliveryDetail key={selected?.id || 'empty'} selected={selected} onRetry={retry} onLoadAttempts={loadDeliveryAttempts} />}
    {showEvent && <EventModal eventType={eventType} setEventType={setEventType} submitting={activeAction === 'event'} onClose={() => setShowEvent(false)} onSend={sendEvent} />}
    {showEndpoint && <EndpointModal form={endpointForm} setForm={setEndpointForm} editing={editingEndpoint} submitting={activeAction === 'endpoint'} onClose={() => { setShowEndpoint(false); setEditingEndpoint(null) }} onSubmit={editingEndpoint ? updateEndpoint : addEndpoint} />}
    {showKeyForm && <ApiKeyModal name={apiKeyName} setName={setApiKeyName} submitting={activeAction === 'api-key'} onClose={() => setShowKeyForm(false)} onSubmit={createApiKey} />}
    {newApiKey && <NewApiKeyModal apiKey={newApiKey} onClose={() => setNewApiKey('')} />}
    {showInvite && <InviteModal onClose={() => setShowInvite(false)} onSubmit={createInvite} />}
    {inviteLink && <InviteLinkModal inviteLink={inviteLink} onClose={() => setInviteLink('')} />}
    {endpointPendingDelete && <DeleteEndpointModal endpoint={endpointPendingDelete} onCancel={() => setEndpointPendingDelete(null)} onConfirm={confirmDeleteEndpoint} />}
    {showIntegrationGuide && <IntegrationGuideModal section={guideSection} workspace={workspace} apiKeyCount={apiKeys.filter((key) => !key.revoked_at).length} endpointCount={endpoints.filter((endpoint) => endpoint.is_active).length} eventCount={events.length} ingestionUrl={`${API}/ingest/events`} onClose={() => setShowIntegrationGuide(false)} onNavigate={setGuideSection} />}
    {showCommandPalette && <CommandPalette onClose={() => setShowCommandPalette(false)} onAction={(action) => { setShowCommandPalette(false); if (action === 'event') setShowEvent(true); if (action === 'endpoint') { setEditingEndpoint(null); setEndpointForm({ name: '', url: '', signingSecret: '' }); setShowEndpoint(true) } if (action === 'key') setShowKeyForm(true); if (action === 'guide') { setGuideSection('setup'); setShowIntegrationGuide(true) } if (action === 'deliveries') setView('deliveries') }} />}
  </main>
}

function ChasingSquares() {
  return <span className="chasing-squares" aria-label="Processing"><i /><i /><i /></span>
}

function LoadingScreen() {
  return <main className="auth-page"><section className="webhookly-loader" aria-label="Loading Webhookly"><div className="dot-grid-wave">{Array.from({ length: 9 }, (_, index) => <i key={index} style={{ '--dot-delay': `${index * 70}ms` }} />)}</div><div className="loading-wordmark"><span>webhookly</span><b>.</b><b>.</b><b>.</b></div></section></main>
}

function LandingPage({ onGetStarted, onSignIn }) {
  const [mobileLandingMenuOpen, setMobileLandingMenuOpen] = useState(false)
  const closeLandingMenu = () => setMobileLandingMenuOpen(false)
  useEffect(() => {
    const revealItems = document.querySelectorAll('.landing-reveal')
    if (!('IntersectionObserver' in window)) {
      revealItems.forEach((item) => item.classList.add('is-visible'))
      return undefined
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.14, rootMargin: '0px 0px -7% 0px' })
    revealItems.forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [])
  return <main className="landing-page">
    <header className={`landing-nav ${mobileLandingMenuOpen ? 'menu-open' : ''}`}><a className="landing-brand" href="#top" aria-label="Webhookly home" onClick={closeLandingMenu}><span className="brand-mark webhookly-mark">W</span><strong>webhookly</strong></a><nav className="landing-links" aria-label="Marketing navigation"><a href="#product">Product</a><a href="#security">Security</a><a href="#changelog">Changelog</a><a href="#docs">Docs</a><a href="#contact">Contact</a></nav><div className="landing-actions"><button className="landing-login" onClick={onSignIn}>Sign in <kbd>L</kbd></button><button className="landing-demo" onClick={onGetStarted}>Create workspace</button><button className="landing-menu-button" type="button" aria-label="Open menu" aria-expanded={mobileLandingMenuOpen} onClick={() => setMobileLandingMenuOpen((open) => !open)}><span /><span /><span /></button></div>{mobileLandingMenuOpen && <nav className="landing-mobile-links" aria-label="Mobile marketing navigation"><a href="#product" onClick={closeLandingMenu}>Product</a><a href="#security" onClick={closeLandingMenu}>Security</a><a href="#changelog" onClick={closeLandingMenu}>Changelog</a><a href="#docs" onClick={closeLandingMenu}>Docs</a><a href="#contact" onClick={closeLandingMenu}>Contact</a><button type="button" onClick={() => { closeLandingMenu(); onSignIn() }}>Sign in to Webhookly</button></nav>}</header>
    <section className="landing-hero landing-reveal" id="top"><div className="hero-copy"><p className="landing-kicker">EVENT DELIVERY FOR SERIOUS SYSTEMS</p><h1>Ship events that<br /><em>never get lost.</em></h1><p>Webhookly receives the important moments in your product, signs them, retries failures, and shows your team exactly what happened.</p><div className="hero-actions"><button className="landing-primary" onClick={onGetStarted}>Get started <IconArrowUpRight {...iconProps} /></button><button className="landing-secondary" onClick={onSignIn}>Sign in to Webhookly <IconArrowRight {...iconProps} /></button></div></div><ProductPreview /></section>
    <section className="trust-strip landing-reveal"><span>Trusted by teams building with</span><strong>TKC Foods</strong><strong>IRMS</strong><strong>Fintech operations</strong><strong>Developer tools</strong></section>
    <section className="landing-intro landing-reveal" id="product"><p className="landing-kicker">ONE RELIABLE DELIVERY LAYER</p><h2>Webhookly <span>finds</span> the events that matter, <span>routes</span> them safely, and gives your team <span>proof</span> they arrived.</h2><div className="intro-grid"><LandingStep number="01" title="Know when something happens" body="Your backend sends a small event after an order, payment, stock update, or other business action succeeds." visual="signal" /><LandingStep number="02" title="Understand what went wrong" body="See delivery attempts, responses, retries, and the exact endpoint that needs attention." visual="timeline" /><LandingStep number="03" title="Fix problems with confidence" body="Signed requests, idempotency, and clear logs help your team recover without guessing." visual="code" /></div></section>
    <section className="quote-panel landing-reveal"><p>“Every important event has a clear path from our backend to the teams and systems that need to act on it. Webhookly gives us the confidence to ship without wondering what happened next.”</p><div className="quote-person"><span className="quote-avatar webhookly-mark">W</span><span><strong>Webhookly teams</strong><small>Operations and engineering</small></span></div></section>
    <section className="feature-row feature-reveal landing-reveal"><div className="feature-copy"><p className="landing-kicker">01 / DELIVERY VISIBILITY</p><h2>Learn about failures before your customers do.</h2><p>Webhookly continuously monitors your destinations and notices when behavior changes, before errors escalate or users report issues.</p><div className="feature-list"><span>Delivery status</span><span>Endpoint health</span><span>Automatic retries</span><span>Response history</span></div></div><DeliveryPreview /></section>
    <section className="feature-row feature-row-reverse feature-reveal landing-reveal"><div className="feature-copy"><p className="landing-kicker">02 / SIGNED BY DEFAULT</p><h2>Events your receivers can trust.</h2><p>Every delivery can be verified with an HMAC signature. Keep the secret on your backend and reject anything that was not sent by Webhookly.</p><div className="feature-list"><span>HMAC signatures</span><span>Replay protection</span><span>API key rotation</span><span>Private destinations</span></div></div><CodePreview /></section>
    <section className="security-panel landing-reveal" id="security"><div><p className="landing-kicker">SECURITY</p><h2>Secure by design.<br /><span>Safe by default.</span></h2><button className="text-link" onClick={onGetStarted}>Explore Webhookly <IconArrowRight {...iconProps} /></button></div><div className="security-item"><span className="security-icon">✓</span><strong>Signed requests</strong><p>Verify every incoming delivery before your system trusts it.</p></div><div className="security-item"><span className="security-icon">↻</span><strong>Controlled retries</strong><p>Recover from temporary outages without duplicating work.</p></div></section>
    <section className="latest-section landing-reveal" id="changelog"><div className="latest-heading"><div><p className="landing-kicker">CHANGELOG</p><h2>The latest</h2></div><button className="text-link" onClick={onGetStarted}>Open the app <IconArrowUpRight {...iconProps} /></button></div><div className="latest-grid"><article><small>NOW</small><h3>Workspace-based event delivery</h3><p>Create separate workspaces for every company, project, or environment.</p></article><article><small>RECENT</small><h3>Clearer retry history</h3><p>See every attempt, response, and next retry time in one place.</p></article><article id="docs"><small>BUILT IN</small><h3>Integration guidance</h3><p>Use the built-in guide to create keys, add destinations, and send your first event.</p></article></div></section>
    <section className="landing-cta landing-reveal" id="contact"><p className="landing-kicker">READY WHEN YOUR SYSTEM IS</p><h2>Give every event<br /><em>a dependable next step.</em></h2><button className="landing-primary" onClick={onGetStarted}>Create your workspace <IconArrowUpRight {...iconProps} /></button></section>
    <footer className="landing-footer landing-reveal"><div className="landing-footer-top"><span className="landing-brand"><span className="brand-mark webhookly-mark">W</span><strong>webhookly</strong></span><span className="status-pill"><i />All systems operational</span></div><div className="footer-columns"><div><strong>Product</strong><a href="#product">Overview</a><a href="#security">Security</a><a href="#changelog">Changelog</a></div><div><strong>Resources</strong><a href="#docs">Documentation</a><a href="#contact">Get started</a></div><div><strong>Company</strong><a href="#contact">Contact</a><a href="#security">Trust center</a></div><div><strong>Legal</strong><a href="#contact">Privacy policy</a><a href="#contact">Terms of service</a></div></div></footer>
  </main>
}

function ProductPreview() {
  return <div className="product-preview"><div className="preview-sidebar"><span className="preview-logo webhookly-mark">W</span><i /><i /><i /><i /><i /><i /></div><div className="preview-main"><div className="preview-toolbar"><span>Deliveries</span><span className="preview-avatar" /><span className="preview-avatar muted" /></div><div className="preview-content"><div className="preview-detail"><span className="preview-tag">DELIVERY #120</span><h3>order.created</h3><p>Order event delivered successfully</p><div className="preview-facts"><span>Endpoint <b>TKC order API</b></span><span>Status <b className="preview-green">Delivered</b></span><span>Attempts <b>1</b></span></div></div><div className="preview-timeline"><span className="preview-status">Delivered · 2 min ago</span><div className="timeline-line"><i /><p><strong>Webhookly sent the event</strong><small>POST /webhooks/orders · 200 OK</small></p></div><div className="timeline-line faded"><i /><p><strong>Signature verified</strong><small>HMAC-SHA256 · receiver accepted</small></p></div><pre>{`{\n  "event": "order.created",\n  "delivery": "del_8f42",\n  "status": "delivered"\n}`}</pre></div></div></div></div>
}

function LandingStep({ number, title, body, visual }) {
  const visuals = {
    signal: <><div className="step-topline"><span className="step-event-dot" />event.received<span className="step-time">just now</span></div><div className="step-event-card"><strong>order.created</strong><small>POST /ingest/events</small></div><div className="step-state step-state-success">Accepted by Webhookly</div></>,
    timeline: <><div className="step-topline"><span>delivery.attempts</span><span className="step-count">2 attempts</span></div><div className="step-attempt"><i className="step-status-success" /><span>Attempt 1</span><strong>200 OK</strong></div><div className="step-attempt"><i className="step-status-retry" /><span>Attempt 2</span><strong>retrying</strong></div><div className="step-state step-state-warning">Next retry in 28s</div></>,
    code: <><div className="step-topline"><span>receiver.security</span><span className="step-lock">HMAC</span></div><div className="step-code-line"><b>signature</b><span>sha256=7a91...c4f2</span></div><div className="step-code-line"><b>timestamp</b><span>within 5 minutes</span></div><div className="step-state step-state-success">Signature verified</div></>
  }
  return <article className="landing-step"><div className={`step-visual step-${visual}`}>{visuals[visual]}</div><small className="step-number">{number}</small><h3>{title}</h3><p>{body}</p></article>
}

function DeliveryPreview() {
  return <div className="delivery-preview"><div className="mini-sidebar"><i /><i /><i /><i /></div><div className="delivery-board"><div className="mini-top"><span>Inbox</span><small>UNDER INVESTIGATION</small></div><div className="delivery-columns"><div><small>UNDER INVESTIGATION</small><article><b>Users unable to export invoices</b><span>High · 1,521 events</span></article><article><b>Payments failing in Brazil</b><span>Low · 340 events</span></article></div><div><small>ACTIVE</small><article><b>order.created</b><span className="preview-green">Delivered · 2,122</span></article><article><b>Stock level changed</b><span>Medium · 870 events</span></article></div></div></div></div>
}

function CodePreview() {
  return <div className="code-preview"><div className="code-top"><span>server/events.js</span><span>•••</span></div><pre><code><span><b>const</b> signature = <em>verify</em>(request)</span>{'\n\n'}<span><b>if</b> (!signature.valid) {'{'}</span>{'\n  '}<span><mark>return</mark> response.status(401)</span>{'\n}'}{'\n\n'}<span><b>await</b> handleEvent(request.body)</span>{'\n'}<span className="code-comment">// Webhookly delivery verified</span></code></pre></div>
}

function AuthScreen({ onAuthenticate, initialMode = 'signup', onBack }) {
  const hashParams = new URLSearchParams(window.location.hash.slice(1))
  const inviteToken = hashParams.get('invite') || ''
  const emailedResetToken = hashParams.get('reset') || ''
  const [mode, setMode] = useState(emailedResetToken ? 'reset-confirm' : initialMode)
  const [form, setForm] = useState({ name: '', email: '', password: '', inviteToken })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [resetToken, setResetToken] = useState(emailedResetToken)
  const [showPassword, setShowPassword] = useState(false)
  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value })
  async function submit(event) {
    event.preventDefault(); setError(''); setSubmitting(true)
    try {
      if (mode === 'reset-request') {
        const response = await fetch(`${API}/auth/password-reset/request`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: form.email }) })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Unable to prepare a reset link.')
        if (result.resetToken) { setResetToken(result.resetToken); setMode('reset-confirm') } else setMode('reset-sent')
      } else if (mode === 'reset-confirm') {
        const response = await fetch(`${API}/auth/password-reset/confirm`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: resetToken, password: form.password }) })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Unable to reset password.')
        window.history.replaceState(null, '', window.location.pathname)
        setMode('login'); setForm({ ...form, password: '' }); setResetToken('')
      } else await onAuthenticate(mode, form)
    } catch (authError) { setError(authError.message) } finally { setSubmitting(false) }
  }
  const isSignup = mode === 'signup'
  const isReset = mode.startsWith('reset')
  const title = mode === 'reset-sent' ? 'Check your inbox.' : mode === 'reset-request' ? 'Reset your password.' : mode === 'reset-confirm' ? 'Choose a new password.' : isSignup ? 'Start sending reliable webhooks.' : 'Sign in to Webhookly.'
  const description = mode === 'reset-sent' ? 'If that email belongs to a Webhookly account, a secure reset link is on its way.' : mode === 'reset-request' ? 'Enter your email and we will prepare a secure reset link.' : mode === 'reset-confirm' ? 'Create a new password with at least 8 characters.' : isSignup ? 'Deliver every important event with signed requests, clear delivery logs, and automatic retries when systems are unavailable.' : 'Step back into your command center for reliable, secure event delivery.'
  const showForm = mode !== 'reset-sent'
  const passwordStrength = form.password.length >= 12 ? 'strong' : form.password.length >= 8 ? 'good' : form.password.length > 0 ? 'short' : 'empty'
  return <main className="auth-page"><div className="auth-layout"><aside className="auth-showcase" aria-label="Webhookly overview"><p className="auth-showcase-kicker">WEBHOOK DELIVERY</p><h2>Keep every important event moving.</h2><p>Connect your backend to a dependable delivery layer with signed requests, retries, and a clear record of what happened.</p><div className="auth-showcase-list"><span><IconCircleCheck {...iconProps} /> Signed by default</span><span><IconCircleCheck {...iconProps} /> Automatic retries</span><span><IconCircleCheck {...iconProps} /> Clear delivery history</span></div><div className="auth-showcase-note"><span className="showcase-pulse" /> Ready for your next event</div></aside><section className="auth-panel"><button className="auth-back" type="button" onClick={onBack}>← Back to Webhookly</button><div className="auth-brand"><span className="brand-mark webhookly-mark">W</span><strong>webhookly</strong></div><p className="eyebrow">{isReset ? 'ACCOUNT RECOVERY' : isSignup ? 'CREATE YOUR WORKSPACE' : 'WELCOME BACK'}</p><h1>{title}</h1><p className="auth-copy">{description}</p>{inviteToken && !isReset && <p className="invite-banner">You have been invited to join a Webhookly workspace. Create an account or sign in with the invited email.</p>}{showForm && <form onSubmit={submit} className={error ? 'auth-form form-has-error' : 'auth-form'}>{isSignup && <label htmlFor="auth-name">Full name<input id="auth-name" required value={form.name} onChange={update('name')} placeholder="e.g. Amara Okafor" autoComplete="name" /></label>}{mode !== 'reset-confirm' && <label htmlFor="auth-email">Email address<input id="auth-email" required type="email" value={form.email} onChange={update('email')} placeholder="you@example.com" autoComplete="email" /></label>}{mode !== 'reset-request' && <label htmlFor="auth-password">Password<span className="password-input"><input id="auth-password" required type={showPassword ? 'text' : 'password'} minLength="8" value={form.password} onChange={update('password')} placeholder="At least 8 characters" autoComplete={isSignup || mode === 'reset-confirm' ? 'new-password' : 'current-password'} aria-describedby={isSignup || mode === 'reset-confirm' ? 'password-hint' : undefined} /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} title={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <IconEyeOff {...iconProps} /> : <IconEye {...iconProps} />}</button></span>{(isSignup || mode === 'reset-confirm') && <span id="password-hint" className="password-guidance"><span className={`password-meter ${passwordStrength}`}><i /><i /><i /></span><small>{passwordStrength === 'strong' ? 'Strong password' : passwordStrength === 'good' ? 'Good password' : 'Use at least 8 characters'}</small></span>}</label>}{mode === 'reset-confirm' && !resetToken && <p className="auth-error" role="alert"><IconAlertCircle {...iconProps} />This reset link is missing or invalid. Request a new one.</p>}{error && <p className="auth-error" role="alert"><IconAlertCircle {...iconProps} />{error}</p>}<button className="primary-button wide" disabled={submitting || (mode === 'reset-confirm' && !resetToken)} type="submit">{submitting ? <><ChasingSquares /> Please wait...</> : mode === 'reset-request' ? 'Send reset link' : mode === 'reset-confirm' ? 'Update password' : isSignup ? 'Create account' : 'Sign in'}</button></form>}{mode === 'login' && <button type="button" className="auth-switch" onClick={() => { setMode('reset-request'); setError('') }}>Forgot your password?</button>}<div className="auth-switches">{isReset ? <button type="button" className="auth-switch" onClick={() => { setMode('login'); setError('') }}>Back to sign in</button> : <button type="button" className="auth-switch" onClick={() => { setMode(isSignup ? 'login' : 'signup'); setError('') }}>{isSignup ? 'Already have an account? Sign in' : 'New to Webhookly? Create an account'}</button>}</div></section></div></main>
}

function DeliveryStatus({ item }) {
  const label = item.status === 'Pending' && item.retryAt ? `Retrying at ${item.retryAt}` : item.status
  return <span className={`status ${item.color}`}><i />{label}</span>
}

function DeliveryTrend({ deliveries }) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - (6 - index))
    return date
  })
  const values = days.map((day) => deliveries.filter((item) => new Date(item.created_at) >= day && new Date(item.created_at) < new Date(day.getTime() + 24 * 60 * 60 * 1000)).length)
  const maximum = Math.max(...values, 1)
  return <section className="delivery-trend" aria-label="Delivery volume over the last seven days"><div><p className="eyebrow">LAST 7 DAYS</p><strong>Delivery volume</strong></div><div className="trend-bars">{values.map((value, index) => <div className="trend-bar" key={days[index].toISOString()} title={`${value} deliveries`}><span style={{ height: `${Math.max(10, value / maximum * 100)}%` }} /><small>{days[index].toLocaleDateString([], { weekday: 'narrow' })}</small></div>)}</div></section>
}

function OnboardingStrip({ apiKeyCount, endpointCount, deliveries, onSend }) {
  const steps = [apiKeyCount > 0, endpointCount > 0, deliveries.length > 0]
  if (steps.every(Boolean)) return null
  return <section className="onboarding-strip"><div><p className="eyebrow">WORKSPACE SETUP</p><strong>Finish your first delivery flow</strong><span>{steps.filter(Boolean).length}/3 complete</span></div><ol>{['Create an API key', 'Add a destination', 'Send an event'].map((label, index) => <li className={steps[index] ? 'complete' : ''} key={label}>{steps[index] ? <IconCheck {...iconProps} /> : <span>{index + 1}</span>}{label}</li>)}</ol><button className="secondary-button" onClick={onSend}>Send test event</button></section>
}

function DeliveriesView({ workspace, endpointCount, deliveries, allDeliveries, selected, setSelected, filter, setFilter, search, setSearch, range, setRange, deliveredCount, isLoading, apiKeyCount, onSend, onRetry }) {
  const attentionCount = allDeliveries.filter((item) => item.status !== 'Delivered').length
  const successRate = allDeliveries.length ? `${Math.round(deliveredCount / allDeliveries.length * 100)}%` : '-'
  return <>
    <div className="page-head"><div><p className="eyebrow">ACTIVITY</p><h1>Deliveries</h1><p className="subhead">Every event your apps have sent, in one reliable place.</p></div><button className="primary-button" onClick={onSend}><IconSend {...iconProps} /> Send test event</button></div>
    <section className="stats"><div><span className="stat-label">DELIVERED TODAY</span><strong>{deliveredCount}</strong><small className="positive">Live workspace data</small></div><div><span className="stat-label">SUCCESS RATE</span><strong>{successRate}</strong><small className="positive">For {workspace?.name || 'this workspace'}</small></div><div><span className="stat-label">ACTIVE ENDPOINTS</span><strong>{endpointCount}</strong><small className="positive">Ready to receive events</small></div><div><span className="stat-label">REQUIRES ATTENTION</span><strong className="attention">{attentionCount}</strong><small className="neutral">Failed or retrying deliveries</small></div></section>
    <OnboardingStrip apiKeyCount={apiKeyCount} endpointCount={endpointCount} deliveries={allDeliveries} onSend={onSend} />
    <section className="delivery-insights"><DeliveryTrend deliveries={allDeliveries} /><div className="delivery-insight-copy"><IconChartBar {...iconProps} /><div><strong>Reliability at a glance</strong><span>{attentionCount ? `${attentionCount} ${attentionCount === 1 ? 'delivery needs' : 'deliveries need'} attention.` : 'All recent deliveries are healthy.'}</span></div></div></section>
    <section className="delivery-section"><div className="section-toolbar"><div className="tabs">{['All', 'Delivered', 'Failed', 'Pending'].map((item) => <button key={item} className={filter === item ? 'tab active-tab' : 'tab'} onClick={() => setFilter(item)}>{item}</button>)}</div><div className="table-actions"><label className="search-field"><IconSearch {...iconProps} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search event or endpoint" aria-label="Search deliveries" /></label><label className="date-filter"><IconCalendar {...iconProps} /><select value={range} onChange={(event) => setRange(event.target.value)} aria-label="Delivery date range"><option>All time</option><option>Today</option><option>Last 7 days</option><option>Last 30 days</option></select></label><button className="refresh-button" onClick={() => window.location.reload()}><IconRefresh {...iconProps} /> Refresh</button></div></div><div className="table-wrap">{isLoading ? <DeliverySkeleton /> : <><table><thead><tr><th>EVENT</th><th>ENDPOINT</th><th>TIME</th><th>STATUS</th><th>RESPONSE</th></tr></thead><tbody>{deliveries.map((item) => <tr key={item.id} className={selected?.id === item.id ? 'selected-row' : ''} onClick={() => setSelected(item)}><td><strong>{item.event}</strong><small>{item.id.slice(0, 12)}</small></td><td>{item.endpoint}</td><td>{item.time}</td><td><DeliveryStatus item={item} /></td><td className="response-cell"><code>{item.code}</code>{item.status !== 'Delivered' && <button className="inline-retry" onClick={(event) => { event.stopPropagation(); onRetry(item) }} aria-label={`Retry ${item.event}`} title="Retry now"><IconRefresh {...iconProps} /></button>}</td></tr>)}</tbody></table><div className="delivery-mobile-list">{deliveries.map((item) => <button className={`delivery-card ${selected?.id === item.id ? 'selected-row' : ''}`} key={item.id} onClick={() => setSelected(item)}><div><strong>{item.event}</strong><small>{item.endpoint}</small></div><DeliveryStatus item={item} /><div className="delivery-card-meta"><span>{item.time}</span><code>{item.code}</code></div></button>)}</div>{!deliveries.length && <div className="empty-state"><IconActivity size={24} stroke={1.5} /><strong>{search || range !== 'All time' || filter !== 'All' ? 'No matching deliveries' : 'No deliveries yet'}</strong><span>{search || range !== 'All time' || filter !== 'All' ? 'Try clearing a filter or search term.' : 'Send a test event to create your first webhook delivery.'}</span></div>}</>}</div></section>
  </>
}

function DeliverySkeleton() {
  return <div className="delivery-skeleton" aria-label="Loading deliveries"><span /><span /><span /><span /><span /></div>
}

function EndpointsView({ endpoints, onAdd, onToggle, onEdit, onDelete, onCreateFailure }) {
  return <section className="endpoints-view"><div className="page-head"><div><p className="eyebrow">DESTINATIONS</p><h1>Endpoints</h1><p className="subhead">Choose where Webhookly should send your events.</p></div><button className="primary-button" onClick={onAdd}><IconPlus {...iconProps} /> Add endpoint</button></div><div className="test-mode-bar"><div><strong>Retry test mode</strong><span>Add a receiver that always returns 503 so you can inspect pending retries.</span></div><button className="test-mode-button" onClick={onCreateFailure}><IconAlertCircle {...iconProps} /> Add failing receiver</button></div><div className="endpoint-list">{endpoints.map((endpoint) => <article className="endpoint-row" key={endpoint.id}><div className="endpoint-icon"><IconSend {...iconProps} /></div><div className="endpoint-main"><div className="endpoint-name"><strong>{endpoint.name}</strong><span className={endpoint.is_active ? 'endpoint-live' : 'endpoint-paused'}>{endpoint.is_active ? 'Active' : 'Paused'}</span></div><code>{endpoint.url}</code><small>{endpoint.delivery_count} deliveries {endpoint.failed_count ? `- ${endpoint.failed_count} failed` : ''}</small></div><div className="endpoint-controls"><button className="icon-button endpoint-action" onClick={() => onEdit(endpoint)} aria-label={`Edit ${endpoint.name}`} title="Edit endpoint"><IconPencil {...iconProps} /></button><button className="icon-button endpoint-action" onClick={() => onToggle(endpoint)} aria-label={`${endpoint.is_active ? 'Pause' : 'Activate'} ${endpoint.name}`} title={endpoint.is_active ? 'Pause endpoint' : 'Activate endpoint'}>{endpoint.is_active ? <IconPlayerPause {...iconProps} /> : <IconPlayerPlay {...iconProps} />}</button><button className="icon-button endpoint-action delete-endpoint" onClick={() => onDelete(endpoint)} aria-label={`Remove ${endpoint.name}`} title="Remove endpoint"><IconTrash {...iconProps} /></button></div></article>)}</div>{!endpoints.length && <div className="blank-endpoints"><IconSend size={34} stroke={1.4} /><h2>Connect your first endpoint</h2><p>Add a URL where Webhookly can send events from this workspace.</p><button className="primary-button" onClick={onAdd}><IconPlus {...iconProps} /> Add endpoint</button></div>}</section>
}

function ApiKeysView({ apiKeys, onCreate, onRevoke, onRotate }) {
  return <section className="resource-view"><div className="page-head"><div><p className="eyebrow">AUTHENTICATION</p><h1>API Keys</h1><p className="subhead">Use a key to let your app securely send events into Webhookly.</p></div><button className="primary-button" onClick={onCreate}><IconPlus {...iconProps} /> Create API key</button></div><div className="ingestion-note"><IconShieldCheck {...iconProps} /><span>External events require a Bearer key, a timestamp no older than 5 minutes, and an idempotency key. Each key is limited to 60 events per minute.</span></div><div className="api-key-list">{apiKeys.map((key) => <article className="api-key-row" key={key.id}><span className="api-key-icon"><IconKey {...iconProps} /></span><div><strong>{key.name}</strong><code>{key.key_prefix}...</code><small>{key.rotation_started_at ? 'Replacement created. Revoke this key after your app is updated.' : key.last_used_at ? `Last used ${new Date(key.last_used_at).toLocaleString()}` : 'Never used'}</small></div>{key.revoked_at ? <span className="endpoint-paused">Revoked</span> : <div className="key-actions"><button className="rotate-button" onClick={() => onRotate(key)}>Rotate</button><button className="revoke-button" onClick={() => onRevoke(key)}>Revoke</button></div>}</article>)}</div>{!apiKeys.length && <EmptyResource icon={IconKey} title="No API keys yet" body="Create a key to let your app securely send events into Webhookly." action={onCreate} label="Create API key" />}</section>
}

function TeamView({ team, onInvite, onUpdateRole, onRemoveMember }) {
  if (!team) return <section className="resource-view"><div className="empty-state">Loading team...</div></section>
  const canManage = ['owner', 'admin'].includes(team.role)
  const isOwner = team.role === 'owner'
  return <section className="resource-view"><div className="page-head"><div><p className="eyebrow">WORKSPACE ACCESS</p><h1>Team</h1><p className="subhead">Invite people and choose the access they need.</p></div>{canManage && <button className="primary-button" onClick={onInvite}><IconPlus {...iconProps} /> Invite member</button>}</div><div className="team-list">{team.members.map((member) => <article className="team-row" key={member.id}><span className="member-avatar">{member.name.slice(0, 2).toUpperCase()}</span><div><strong>{member.name}</strong><small>{member.email}</small></div>{isOwner && member.role !== 'owner' ? <div className="member-actions"><select value={member.role} onChange={(event) => onUpdateRole(member, event.target.value)} aria-label={`Role for ${member.name}`}><option value="admin">Admin</option><option value="developer">Developer</option><option value="viewer">Viewer</option></select><button className="icon-button delete-endpoint" onClick={() => onRemoveMember(member)} aria-label={`Remove access for ${member.name}`} title="Remove access"><IconTrash {...iconProps} /></button></div> : <span className={`role-badge ${member.role}`}>{member.role}</span>}</article>)}</div>{canManage && <><div className="team-section-label">PENDING INVITATIONS</div><div className="team-list">{team.invitations.length ? team.invitations.map((invite) => <article className="team-row" key={invite.id}><span className="member-avatar pending">?</span><div><strong>{invite.email}</strong><small>Expires {new Date(invite.expires_at).toLocaleDateString()}</small></div><span className={`role-badge ${invite.role}`}>{invite.role}</span></article>) : <p className="team-empty">No pending invitations.</p>}</div></>}</section>
}

function SecurityView({ alerts }) {
  return <section className="resource-view"><div className="page-head"><div><p className="eyebrow">SECURITY CENTER</p><h1>Security alerts</h1><p className="subhead">Review key activity and suspicious requests for this workspace.</p></div></div><div className="security-list">{alerts.map((alert) => <article className="security-row" key={alert.id}><span className="security-icon"><IconAlertCircle {...iconProps} /></span><div><strong>{alert.title}</strong><p>{alert.detail}</p><small>{new Date(alert.created_at).toLocaleString()}</small></div></article>)}</div>{!alerts.length && <EmptyResource icon={IconShieldCheck} title="No security alerts" body="WDC will record rate-limit, replay, revoked-key, rotation, and team-access activity here." />}</section>
}

function SignatureGuideView() {
  const [copied, setCopied] = useState(false)
  async function copyCode() { await navigator.clipboard.writeText(signatureGuideCode); setCopied(true); window.setTimeout(() => setCopied(false), 2000) }
  return <section className="resource-view guide-view"><div className="page-head"><div><p className="eyebrow">SECURITY GUIDE</p><h1>Verify signatures</h1><p className="subhead">Confirm that each webhook request truly came from WDC before using its data.</p></div></div><div className="guide-content"><section className="guide-step"><span>1</span><div><h2>Keep the signing secret private</h2><p>Use the signing secret from your endpoint in the receiving app’s environment variables as <code>WDC_SIGNING_SECRET</code>.</p></div></section><section className="guide-step"><span>2</span><div><h2>Verify the raw request body</h2><p>Use this Express route before any JSON parser. The signature is made from the exact bytes WDC sent.</p></div></section><div className="code-toolbar"><strong>Node.js and Express</strong><button className="icon-button" onClick={copyCode} aria-label={copied ? 'Code copied' : 'Copy signature verification code'} title={copied ? 'Copied' : 'Copy code'}><IconCopy {...iconProps} /></button></div><pre className="guide-code"><code>{signatureGuideCode}</code></pre><section className="guide-step"><span>3</span><div><h2>Respond quickly</h2><p>Return a <code>2xx</code> response after accepting the event. WDC treats errors and timeouts as failed deliveries and retries them automatically.</p></div></section></div></section>
}

function EventsView({ events, onSend }) {
  return <section className="resource-view"><div className="page-head"><div><p className="eyebrow">EVENT STREAM</p><h1>Events</h1><p className="subhead">Every important change sent from this workspace's app.</p></div><button className="primary-button" onClick={onSend}><IconSend {...iconProps} /> Send test event</button></div><div className="event-list">{events.map((event) => <article className="event-row" key={event.id}><div className="event-icon"><IconActivity {...iconProps} /></div><div className="event-main"><strong>{event.event_type}</strong><code>{event.id}</code><pre>{JSON.stringify(event.payload, null, 2)}</pre></div><div className="event-delivery"><span>{event.delivered_count}/{event.delivery_count}</span><small>delivered</small></div></article>)}</div>{!events.length && <EmptyResource icon={IconListDetails} title="No events yet" body="Events appear here when your app tells Webhookly that something happened." action={onSend} label="Send test event" />}</section>
}

function LogsView({ deliveries }) {
  return <section className="resource-view"><div className="page-head"><div><p className="eyebrow">REQUEST HISTORY</p><h1>Logs</h1><p className="subhead">Technical records for every delivery attempt made by Webhookly.</p></div></div><div className="logs-list">{deliveries.map((delivery) => <article className="log-row" key={delivery.id}><span className={`log-marker ${delivery.color}`}><IconTerminal2 {...iconProps} /></span><div><strong>{delivery.event}</strong><p>POST <code>{delivery.endpoint_url}</code></p></div><div className="log-response"><span className={`status ${delivery.color}`}><i />{delivery.status}</span><code>{delivery.code}</code></div></article>)}</div>{!deliveries.length && <EmptyResource icon={IconTerminal2} title="No request logs yet" body="Webhookly will record the endpoint response for every delivery attempt." />}</section>
}

function SettingsView({ workspace, endpointCount, onSave, onDelete }) {
  const [name, setName] = useState(workspace?.name || '')
  if (!workspace) return <section className="resource-view"><div className="empty-state">Loading workspace settings.</div></section>
  return <section className="resource-view settings-view"><div className="page-head"><div><p className="eyebrow">WORKSPACE</p><h1>Settings</h1><p className="subhead">Manage your Webhookly workspace and integration details.</p></div></div><form className="settings-section" onSubmit={(event) => { event.preventDefault(); onSave(name) }}><div><h2>Workspace details</h2><p>Change the name shown across your dashboard.</p></div><label>Workspace name<input value={name} onChange={(event) => setName(event.target.value)} required /></label><button className="primary-button" type="submit"><IconCheck {...iconProps} /> Save changes</button></form><section className="settings-section integration-summary"><div><h2>Integration summary</h2><p>Your workspace includes a test receiver so you can confirm delivery. Add your own endpoint before using it in production.</p></div><div className="settings-facts"><span><IconPlugConnected {...iconProps} /> {endpointCount} active endpoint{endpointCount === 1 ? '' : 's'}</span><span><IconShieldCheck {...iconProps} /> Signed webhook requests</span><span><IconCode {...iconProps} /> PostgreSQL connected</span></div></section><section className="settings-section danger-zone"><div><h2>Delete workspace</h2><p>Permanently remove this workspace and everything inside it. This cannot be undone.</p></div><button className="delete-workspace-button" type="button" onClick={onDelete}><IconTrash {...iconProps} /> Delete workspace</button></section></section>
}

function AccountView({ user, workspace, onSave, onLogout }) {
  const [form, setForm] = useState({ name: user.name, email: user.email })
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value })
  async function submit(event) {
    event.preventDefault(); setError(''); setSaving(true)
    try { await onSave({ name: form.name, email: form.email }); setEditing(false) } catch (saveError) { setError(saveError.message) } finally { setSaving(false) }
  }
  return <section className="resource-view account-view"><div className="page-head"><div><p className="eyebrow">PERSONAL ACCOUNT</p><h1>Account</h1><p className="subhead">Manage your Webhookly profile, email, and session.</p></div></div><section className="account-card"><div className="account-identity"><div className="account-avatar">{form.name.slice(0, 2).toUpperCase()}</div><div><h2>{form.name}</h2><p>{form.email}</p></div>{!editing && <button className="account-edit-button" type="button" onClick={() => { setError(''); setEditing(true) }} aria-label="Edit account details" title="Edit account details"><IconPencil {...iconProps} /></button>}</div>{editing && <form className="account-form" onSubmit={submit}><label>Full name<input required value={form.name} onChange={update('name')} autoComplete="name" /></label><label>Email address<input required type="email" value={form.email} onChange={update('email')} autoComplete="email" /></label>{error && <p className="auth-error"><IconAlertCircle {...iconProps} />{error}</p>}<div className="account-form-actions"><button className="primary-button" type="submit" disabled={saving}><IconCheck {...iconProps} /> {saving ? 'Saving changes...' : 'Save account details'}</button><button className="secondary-button" type="button" onClick={() => { setForm({ name: user.name, email: user.email }); setError(''); setEditing(false) }}>Cancel</button></div></form>}<div className="account-facts"><span><strong>Role</strong><small>Owner</small></span><span><strong>Workspace</strong><small>{workspace?.name || 'Loading workspace'}</small></span><span><strong>Access</strong><small>Full workspace access</small></span></div><div className="account-actions"><button className="logout-account-button" type="button" onClick={onLogout}><IconLogout {...iconProps} /> Sign out</button></div></section></section>
}

function NewWorkspaceView({ onCreate, onCancel }) { const [name, setName] = useState(''); const [error, setError] = useState(''); const [submitting, setSubmitting] = useState(false); return <section className="resource-view new-workspace-view"><div className="page-head"><div><p className="eyebrow">NEW WORKSPACE</p><h1>Register your company</h1><p className="subhead">Give each company its own apps, endpoints, API keys, deliveries, and staff.</p></div></div><form className="settings-section" onSubmit={async (event) => { event.preventDefault(); setError(''); setSubmitting(true); try { await onCreate({ name }) } catch (workspaceError) { setError(workspaceError.message) } finally { setSubmitting(false) } }}><div><h2>Company details</h2><p>Use the name your team will recognize in the workspace switcher.</p></div><label>Company or workspace name<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Acme Payments" /></label>{error && <p className="auth-error new-workspace-error"><IconAlertCircle {...iconProps} />{error}</p>}<div className="workspace-page-actions"><button className="primary-button" disabled={submitting} type="submit"><IconPlus {...iconProps} /> {submitting ? 'Creating workspace...' : 'Create workspace'}</button><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button></div></form></section> }

function EmptyResource({ icon: Icon, title, body, action, label }) { return <div className="resource-empty"><Icon size={33} stroke={1.4} /><h2>{title}</h2><p>{body}</p>{action && <button className="primary-button" onClick={action}><IconPlus {...iconProps} /> {label}</button>}</div> }

function DeleteEndpointModal({ endpoint, onCancel, onConfirm }) {
  return <div className="modal-backdrop delete-modal-backdrop" onMouseDown={onCancel} role="presentation"><section className="delete-modal" onMouseDown={(event) => event.stopPropagation()} role="alertdialog" aria-modal="true" aria-labelledby="delete-endpoint-title" aria-describedby="delete-endpoint-description"><div className="delete-modal-icon"><IconAlertCircle {...iconProps} /></div><p className="eyebrow delete-eyebrow">CONFIRM DELETION</p><h2 id="delete-endpoint-title">Delete this endpoint?</h2><p id="delete-endpoint-description">You are about to remove <strong>{endpoint.name}</strong>. Past delivery logs will be kept, but Webhookly will stop sending new events here.</p><div className="delete-modal-actions"><button className="secondary-button" onClick={onCancel}>Cancel</button><button className="danger-confirm-button" onClick={onConfirm}><IconTrash {...iconProps} /> Confirm</button></div></section></div>
}

function TopPopover({ type, deliveries, onClose, onOpenGuide }) {
  if (!type) return null
  if (type === 'help') return <div className="top-popover help-popover"><button className="popover-close" onClick={onClose} aria-label="Close help"><IconX {...iconProps} /></button><strong>Learn Webhookly</strong><p>Choose a guide to see how a real app connects to WDC.</p><button className="help-link" onClick={() => onOpenGuide('setup')}>Set up your first integration</button><button className="help-link" onClick={() => onOpenGuide('overview')}>How WDC works</button><button className="help-link" onClick={() => onOpenGuide('keys')}>How to create API keys</button><button className="help-link" onClick={() => onOpenGuide('send')}>Get the small event code</button><button className="help-link" onClick={() => onOpenGuide('endpoints')}>Choose delivery destinations</button></div>
  return <div className="top-popover"><div className="popover-heading"><strong>Notifications</strong><button className="popover-close" onClick={onClose} aria-label="Close notifications"><IconX {...iconProps} /></button></div>{deliveries.length ? deliveries.slice(0, 3).map((delivery) => <div className="notification-row" key={delivery.id}><span className={`status ${delivery.color}`}><i />{delivery.status}</span><div><strong>{delivery.event}</strong><small>{delivery.time}</small></div></div>) : <p className="popover-empty">No delivery updates yet.</p>}</div>
}

function IntegrationGuideModal({ section, workspace, apiKeyCount, endpointCount, eventCount, ingestionUrl, onClose, onNavigate }) {
  const [copied, setCopied] = useState(false)
  const code = eventSenderCode(ingestionUrl)
  async function copyCode() {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }
  const content = {
    setup: <><h2>Set up {workspace?.name || 'your workspace'}</h2><p>Complete these steps in order. Webhookly will securely receive an event, then deliver it to the destinations you choose.</p><ol className="setup-checklist"><li className="complete"><IconCheck {...iconProps} /><span><strong>Workspace ready</strong><small>{workspace?.name || 'Your workspace'} is selected.</small></span></li><li className={apiKeyCount ? 'complete' : ''}>{apiKeyCount ? <IconCheck {...iconProps} /> : <span className="setup-step-number">2</span>}<span><strong>Create an API key</strong><small>{apiKeyCount ? `${apiKeyCount} active key${apiKeyCount === 1 ? '' : 's'} ready for your backend.` : 'Open API Keys and create a key for your company backend.'}</small></span></li><li className={endpointCount ? 'complete' : ''}>{endpointCount ? <IconCheck {...iconProps} /> : <span className="setup-step-number">3</span>}<span><strong>Add a delivery destination</strong><small>{endpointCount ? `${endpointCount} active destination${endpointCount === 1 ? '' : 's'} will receive events.` : 'Open Endpoints and add the receiving backend URL.'}</small></span></li><li className={eventCount ? 'complete' : ''}>{eventCount ? <IconCheck {...iconProps} /> : <span className="setup-step-number">4</span>}<span><strong>Send an event</strong><small>{eventCount ? `${eventCount} event${eventCount === 1 ? '' : 's'} recorded in this workspace.` : 'Copy the server-side event code, then send a real or test event.'}</small></span></li><li className={eventCount && endpointCount ? 'complete' : ''}>{eventCount && endpointCount ? <IconCheck {...iconProps} /> : <span className="setup-step-number">5</span>}<span><strong>Inspect delivery results</strong><small>Use Deliveries and Logs to confirm the receiving system accepted the event.</small></span></li></ol><p className="guide-callout">Keep API keys and signing secrets on your backend only. Never put them in browser React or JavaScript files.</p></>,
    overview: <><h2>How Webhookly works</h2><p>Your company keeps doing its normal work: creating orders, payments, or stock updates. After one of those actions succeeds, its backend sends Webhookly a small event message.</p><ol><li>Your app sends an event with its API key.</li><li>Webhookly records it and sends it to every active destination you chose.</li><li>Webhookly signs each delivery, retries failures, and shows the result in Deliveries and Logs.</li></ol><p className="guide-callout">Once your app sends an event, the delivery work happens automatically in Webhookly.</p></>,
    keys: <><h2>How to create API keys</h2><p>API keys identify your company when its backend sends an event. They must stay private, like a password.</p><ol><li>Open <strong>API Keys</strong> from the sidebar.</li><li>Select <strong>Create API key</strong> and give it a clear name, such as “IRMS production”.</li><li>Copy it once and place it in your company backend’s <code>.env</code> file as <code>WDC_API_KEY</code>.</li><li>Use the key only on the server, never inside browser React code.</li></ol></>,
    send: <><h2>Get the small event code</h2><p>Put this in your own backend route after the business action has already succeeded. For example, send it after you save an order to your company database.</p><div className="code-toolbar"><strong>Node.js example</strong><button className="icon-button" onClick={copyCode} aria-label={copied ? 'Code copied' : 'Copy event code'} title={copied ? 'Copied' : 'Copy code'}>{copied ? <IconCheck {...iconProps} /> : <IconCopy {...iconProps} />}</button></div><pre className="guide-code"><code>{code}</code></pre><p className="guide-callout">This is the company’s only integration work. Webhookly handles delivery, signing, retries, and logs after receiving the event.</p></>,
    endpoints: <><h2>Choose delivery destinations</h2><p>A destination is the URL that should receive the update from Webhookly. It can belong to your warehouse tool, accounting system, email service, or another app your company owns.</p><ol><li>Open <strong>Endpoints</strong> from the sidebar.</li><li>Select <strong>Add endpoint</strong> and enter the receiving URL.</li><li>Create a private signing secret and store the same secret in the receiving app.</li><li>Use the <strong>Verify</strong> page to check Webhookly signatures before trusting incoming data.</li></ol><p>Your workspace starts with a Webhookly test receiver so you can test right away. Keep real company endpoints separate from the test receiver.</p></>,
  }
  return <div className="modal-backdrop" onMouseDown={onClose}><section className="modal integration-guide" onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" onClick={onClose} aria-label="Close"><IconX {...iconProps} /></button><p className="eyebrow">WEBHOOKLY GUIDE</p><div className="guide-tabs"><button className={section === 'setup' ? 'active' : ''} onClick={() => onNavigate('setup')}>Setup</button><button className={section === 'overview' ? 'active' : ''} onClick={() => onNavigate('overview')}>How it works</button><button className={section === 'keys' ? 'active' : ''} onClick={() => onNavigate('keys')}>API keys</button><button className={section === 'send' ? 'active' : ''} onClick={() => onNavigate('send')}>Send events</button><button className={section === 'endpoints' ? 'active' : ''} onClick={() => onNavigate('endpoints')}>Destinations</button></div><div className="integration-guide-content">{content[section]}</div></section></div>
}

function DeliveryDetail({ selected, onRetry, onLoadAttempts }) {
  const [tab, setTab] = useState('Payload')
  const [copied, setCopied] = useState(false)
  const [attemptHistory, setAttemptHistory] = useState(null)
  useEffect(() => {
    if (!selected) return undefined
    let active = true
    onLoadAttempts(selected.id).then((attempts) => { if (active) setAttemptHistory(attempts) }).catch(() => { if (active) setAttemptHistory([]) })
    return () => { active = false }
  }, [onLoadAttempts, selected])
  if (!selected) return <aside className="detail-panel"><div className="empty-state">Select a delivery to inspect it.</div></aside>
  const responseMessage = selected.status === 'Delivered' ? 'Delivered successfully' : selected.status === 'Pending' && selected.retryAt ? `Retry scheduled for ${selected.retryAt}` : 'Delivery attempt failed'
  const attempts = attemptHistory?.length ? attemptHistory : [{ attempt_number: Math.max(1, selected.attempts || 1), status: selected.status.toLowerCase(), response_status: selected.response_status, response_body: responseMessage }]
  const copyPayload = async () => { await navigator.clipboard.writeText(selected.body); setCopied(true) }
  return <aside className="detail-panel"><div className="detail-heading"><div><p className="eyebrow">DELIVERY DETAIL</p><h2>{selected.event}</h2></div><DeliveryStatus item={selected} /></div><div className="detail-block"><span>Endpoint</span><strong>{selected.endpoint}</strong><code>{selected.endpoint_url}</code></div><div className="detail-tabs">{['Payload', 'Headers', 'Response', 'Attempts'].map((item) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}</button>)}</div>{tab === 'Payload' && <><div className="payload-title"><span>PAYLOAD</span><button onClick={copyPayload} aria-label="Copy payload" title="Copy payload">{copied ? <IconCheck {...iconProps} /> : <IconCopy {...iconProps} />}</button></div><pre>{selected.body}</pre></>}{tab === 'Headers' && <div className="detail-code"><strong>webhookly-event</strong><code>{selected.event}</code><strong>webhookly-signature</strong><code>sha256=protected-signature</code><small>Webhookly signs every outgoing request with this endpoint’s private secret.</small></div>}{tab === 'Response' && <div className="detail-code"><strong>{selected.code} {selected.status === 'Delivered' ? 'OK' : 'Response'}</strong><code>{responseMessage}</code><small>{selected.status === 'Pending' ? 'The receiver did not accept this attempt yet.' : 'Latest response stored for this delivery.'}</small></div>}{tab === 'Attempts' && <ol className="attempt-timeline">{attempts.map((attempt) => <li key={attempt.attempt_number} className={attempt.status === 'delivered' ? 'green' : attempt.status === 'failed' ? 'red' : 'amber'}><span>{attempt.attempt_number}</span><div><strong>Attempt {attempt.attempt_number}{attempt.response_status ? ` · ${attempt.response_status}` : ''}</strong><small>{attempt.response_body || (attempt.status === 'pending' ? 'Retry scheduled after this attempt.' : 'No response body returned.')}</small></div></li>)}</ol>}{selected.status !== 'Delivered' && <div className="detail-footer"><button className="retry-button" onClick={onRetry}><IconRefresh {...iconProps} /> {selected.status === 'Pending' ? 'Retry now' : 'Retry delivery'}</button></div>}</aside>
}

function CommandPalette({ onClose, onAction }) {
  const actions = [
    ['event', 'Send test event', IconSend], ['endpoint', 'Add endpoint', IconPlugConnected], ['key', 'Create API key', IconKey], ['guide', 'Open setup guide', IconHelpCircle], ['deliveries', 'View deliveries', IconActivity],
  ]
  return <div className="modal-backdrop command-backdrop" onMouseDown={onClose}><section className="command-palette" onMouseDown={(event) => event.stopPropagation()}><div className="command-heading"><IconSearch {...iconProps} /><span>Quick actions</span><kbd>Esc</kbd></div>{actions.map(([id, label, Icon]) => <button key={id} onClick={() => onAction(id)}><Icon {...iconProps} /><span>{label}</span><IconChevronDown {...iconProps} /></button>)}</section></div>
}

function EventModal({ eventType, setEventType, submitting, onClose, onSend }) { return <div className="modal-backdrop" onMouseDown={submitting ? undefined : onClose}><div className="modal" onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" onClick={onClose} disabled={submitting} aria-label="Close"><IconX {...iconProps} /></button><p className="eyebrow">TEST EVENT</p><h2>Send a sample event</h2><p>Webhookly will deliver this event to your active endpoints.</p><label>Event type<select disabled={submitting} value={eventType} onChange={(event) => setEventType(event.target.value)}><option>order.created</option><option>stock.low</option><option>payment.succeeded</option></select></label><button className="primary-button wide" disabled={submitting} onClick={onSend}>{submitting ? <><ChasingSquares /> Sending event...</> : <><IconSend {...iconProps} /> Send event</>}</button></div></div> }

function EndpointModal({ form, setForm, editing, submitting, onClose, onSubmit }) { const update = (key) => (event) => setForm({ ...form, [key]: event.target.value }); return <div className="modal-backdrop" onMouseDown={submitting ? undefined : onClose}><form className="modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={onSubmit}><button type="button" className="modal-close" onClick={onClose} disabled={submitting} aria-label="Close"><IconX {...iconProps} /></button><p className="eyebrow">{editing ? 'EDIT ENDPOINT' : 'NEW ENDPOINT'}</p><h2>{editing ? 'Update destination' : 'Add a destination'}</h2><p>Webhookly signs every request before sending it to this URL.</p><label>Endpoint name<input disabled={submitting} required value={form.name} onChange={update('name')} placeholder="e.g. Warehouse alerts" /></label><label>Webhook URL<input disabled={submitting} required type="url" value={form.url} onChange={update('url')} placeholder="https://example.com/webhooks/orders" /></label><label>Signing secret<input disabled={submitting} required={!editing} type="password" value={form.signingSecret} onChange={update('signingSecret')} placeholder={editing ? 'Leave blank to keep the current secret' : 'Create a private secret'} /></label><button className="primary-button wide" disabled={submitting} type="submit">{submitting ? <><ChasingSquares /> {editing ? 'Saving endpoint...' : 'Adding endpoint...'}</> : <>{editing ? <IconCheck {...iconProps} /> : <IconPlus {...iconProps} />}{editing ? ' Save endpoint' : ' Add endpoint'}</>}</button></form></div> }

function ApiKeyModal({ name, setName, submitting, onClose, onSubmit }) { return <div className="modal-backdrop" onMouseDown={submitting ? undefined : onClose}><form className="modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={onSubmit}><button type="button" className="modal-close" onClick={onClose} disabled={submitting} aria-label="Close"><IconX {...iconProps} /></button><p className="eyebrow">NEW API KEY</p><h2>Name this key</h2><p>Use a descriptive name so you know which system uses it.</p><label>Key name<input disabled={submitting} required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. TKC Foods production" /></label><button className="primary-button wide" disabled={submitting} type="submit">{submitting ? <><ChasingSquares /> Creating key...</> : <><IconKey {...iconProps} /> Create key</>}</button></form></div> }

function NewApiKeyModal({ apiKey, onClose }) { const [copied, setCopied] = useState(false); async function copyKey() { await navigator.clipboard.writeText(apiKey); setCopied(true) } return <div className="modal-backdrop" onMouseDown={onClose}><div className="modal" onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" onClick={onClose} aria-label="Close"><IconX {...iconProps} /></button><p className="eyebrow">COPY THIS NOW</p><h2>Your API key is ready</h2><p>This is the only time WDC will show the full key.</p><code className="new-api-key">{apiKey}</code><button className="primary-button wide" onClick={copyKey}>{copied ? <IconCheck {...iconProps} /> : <IconCopy {...iconProps} />} {copied ? 'API key copied' : 'Copy API key'}</button></div></div> }

function InviteModal({ onClose, onSubmit }) { const [email, setEmail] = useState(''); const [role, setRole] = useState('developer'); const [error, setError] = useState(''); return <div className="modal-backdrop" onMouseDown={onClose}><form className="modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={async (event) => { event.preventDefault(); try { await onSubmit({ email, role }) } catch (inviteError) { setError(inviteError.message) } }}><button type="button" className="modal-close" onClick={onClose} aria-label="Close"><IconX {...iconProps} /></button><p className="eyebrow">INVITE MEMBER</p><h2>Give someone access</h2><p>They will use the invitation link with this email address.</p><label>Email address<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="staff@company.com" /></label><label>Role<select value={role} onChange={(event) => setRole(event.target.value)}><option value="admin">Admin</option><option value="developer">Developer</option><option value="viewer">Viewer</option></select></label>{error && <p className="auth-error"><IconAlertCircle {...iconProps} />{error}</p>}<button className="primary-button wide" type="submit"><IconUsers {...iconProps} /> Create invitation</button></form></div> }

function InviteLinkModal({ inviteLink, onClose }) { const [copied, setCopied] = useState(false); async function copyLink() { await navigator.clipboard.writeText(inviteLink); setCopied(true) } return <div className="modal-backdrop" onMouseDown={onClose}><div className="modal" onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" onClick={onClose} aria-label="Close"><IconX {...iconProps} /></button><p className="eyebrow">INVITATION READY</p><h2>Share this link securely</h2><p>The invitation expires in 7 days and works only for the invited email address.</p><code className="new-api-key">{inviteLink}</code><button className="primary-button wide" onClick={copyLink}>{copied ? <IconCheck {...iconProps} /> : <IconCopy {...iconProps} />} {copied ? 'Link copied' : 'Copy invitation link'}</button></div></div> }

export default App
