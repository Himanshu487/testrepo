import React, { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, ArrowUpRight, Bell, BriefcaseBusiness, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, Clock3, FileText, Gift, HeartHandshake, LayoutDashboard, Menu, Plane, Search, Settings, ShieldCheck, Sparkles, Users, UsersRound, WalletCards, X } from './icons.jsx'
import './styles.css'

const sections = [
  { label: 'Workspace', items: [['overview', 'Overview', LayoutDashboard], ['requests', 'My requests', FileText], ['attendance', 'Attendance', Clock3], ['leave', 'Leave & holidays', CalendarDays]] },
  { label: 'Grow & connect', items: [['performance', 'Goals & performance', Activity], ['rewards', 'Rewards & recognition', Gift], ['community', 'Community & CSR', HeartHandshake]] },
  { label: 'Services', items: [['travel', 'Travel & expenses', Plane], ['documents', 'Documents & letters', ShieldCheck], ['policies', 'Company policies', ShieldCheck], ['support', 'Employee support', CircleHelp], ['organization', 'Organisation chart', Users]] }
]
const labels = { ...Object.fromEntries(sections.flatMap(s => s.items.map(([id, name]) => [id, name]))), policies: 'Company policies', 'policy-admin': 'Policy management', team: 'My team' }
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'https://testrepo-4cl6.onrender.com').replace(/\/$/, '')
const apiUrl = path => `${API_BASE_URL}/api${path}`

async function api(path, token, options = {}) {
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}`, ...options.headers }
  })
  const data = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error || 'The request could not be completed.')
  return data
}

function GlobalEmployeeSearch({ auth }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [focused, setFocused] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(false)
  useEffect(() => {
    const value = query.trim()
    if (value.length < 2) { setResults([]); setLoading(false); return }
    setResults([])
    setLoading(true)
    let alive = true
    const timer = window.setTimeout(() => {
      setLoading(true); setError('')
      api(`/admin/employees/search?q=${encodeURIComponent(value)}`, auth.token)
        .then(items => { if (alive) setResults(items) })
        .catch(reason => { if (alive) setError(reason.message) })
        .finally(() => { if (alive) setLoading(false) })
    }, 220)
    return () => { alive = false; window.clearTimeout(timer) }
  }, [auth.token, query])
  async function openProfile(employee) {
    setFocused(false); setProfileLoading(true); setError('')
    try { setProfile(await api(`/admin/employees/${employee._id}/activity`, auth.token)) }
    catch (reason) { setError(reason.message) }
    finally { setProfileLoading(false) }
  }
  async function downloadDocument(item) {
    const response = await fetch(apiUrl(`/documents/${item._id}/download`), { headers: { Authorization: `Bearer ${auth.token}` } })
    if (!response.ok) { const result = await response.json().catch(() => null); throw new Error(result?.error || 'Document download failed.') }
    const blob = await response.blob(), url = URL.createObjectURL(blob), link = document.createElement('a')
    link.href = url; link.download = item.fileName || 'document'; link.click(); URL.revokeObjectURL(url)
  }
  return <div className="global-employee-search"><div className="global-employee-input"><Search size={16}/><input aria-label="Search all employees" placeholder="Search employees by name…" value={query} onFocus={() => setFocused(true)} onChange={event => setQuery(event.target.value)}/>{loading && <span className="search-loading">Searching</span>}</div>{focused && query.trim().length >= 2 && <div className="employee-search-results">{error && <p className="auth-error">{error}</p>}{!loading && !error && results.length === 0 && <p className="empty-state">No employees found.</p>}{results.map(employee => <button type="button" key={employee._id} onMouseDown={event => event.preventDefault()} onClick={() => openProfile(employee)}><div className="avatar">{initials(`${employee.firstName} ${employee.lastName}`)}</div><span><strong>{employee.firstName} {employee.lastName}</strong><small>{employee.email} · {employee.employeeCode} · {employee.department || 'General'}</small></span><ChevronRight size={15}/></button>)}</div>}{profileLoading && <div className="employee-profile-backdrop"><div className="employee-profile-panel"><p className="empty-state">Loading employee profile…</p></div></div>}{profile && <div className="employee-profile-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setProfile(null) }}><section className="employee-profile-panel"><div className="employee-profile-toolbar"><div><p className="eyebrow">EMPLOYEE PROFILE</p><h1>{profile.employee.firstName} {profile.employee.lastName}</h1></div><button className="icon-button" aria-label="Close profile" onClick={() => setProfile(null)}><X size={18}/></button></div><EmployeeActivity activity={profile} runAction={() => {}} busy={false} downloadDocument={item => downloadDocument(item).catch(reason => window.alert(reason.message))} readOnly/><EmployeeActivityMore activity={profile}/></section></div>}</div>
}

function App() {
  const [auth, setAuth] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [active, setActive] = useState('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileMenu, setProfileMenu] = useState(false)
  const [dashboard, setDashboard] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifications, setNotifications] = useState({ items: [], unreadCount: 0 })
  const [toast, setToast] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('tia-session')
    if (!token) { setAuthReady(true); return }
    api('/auth/me', token).then(data => setAuth({ token, user: data.user })).catch(() => localStorage.removeItem('tia-session')).finally(() => setAuthReady(true))
  }, [])
  useEffect(() => {
    if (!auth) return
    api('/dashboard', auth.token).then(setDashboard).catch(error => notify(error.message))
  }, [auth, refreshKey])
  useEffect(() => {
    if (!auth || !notificationsOpen) return
    api('/notifications', auth.token).then(setNotifications).catch(error => notify(error.message))
  }, [auth, notificationsOpen, refreshKey])

  function notify(message) {
    setToast(message)
    window.clearTimeout(window.toastTimer)
    window.toastTimer = window.setTimeout(() => setToast(''), 3200)
  }
  const refresh = useCallback(() => setRefreshKey(value => value + 1), [])
  async function markNotification(item) {
    try {
      if (!item.readAt) {
        await api(`/notifications/${item._id}/read`, auth.token, { method: 'PATCH' })
        setNotifications(value => ({ items: value.items.map(current => current._id === item._id ? { ...current, readAt: new Date() } : current), unreadCount: Math.max(0, value.unreadCount - 1) }))
      }
      if (item.resourcePath && (labels[item.resourcePath.slice(1)] || ['profile', 'approvals'].includes(item.resourcePath.slice(1)))) setActive(item.resourcePath.slice(1))
    } catch (error) { notify(error.message) }
  }
  async function markAllNotifications() {
    try { await api('/notifications/read-all', auth.token, { method: 'POST' }); setNotifications(value => ({ items: value.items.map(item => ({ ...item, readAt: new Date() })), unreadCount: 0 })) }
    catch (error) { notify(error.message) }
  }
  function onAuth(data) { localStorage.setItem('tia-session', data.token); setAuth({ token: data.token, user: data.user }) }
  async function signOut() {
    try { await api('/auth/logout', auth.token, { method: 'POST' }) } catch { /* clear local session even if offline */ }
    localStorage.removeItem('tia-session'); setAuth(null); setDashboard(null)
  }
  async function acknowledge(policies) {
    try {
      for (const policy of policies) await api(`/policies/${policy._id}/acknowledge`, auth.token, { method: 'POST' })
      refresh(); notify('Your policy acknowledgements were saved.')
    } catch (error) { notify(error.message) }
  }

  if (!authReady) return <div className="auth-loading">Loading your workspace…</div>
  if (!auth) return <AuthScreen onAuth={onAuth} />
  const role = auth.user.role === 'HR_ADMIN' ? 'HR Administrator' : auth.user.role === 'MANAGER' ? 'Reporting Manager' : 'Employee'
  const title = labels[active] || ({ profile: 'Profile & settings', approvals: 'Approvals', admin: auth.user.role === 'HR_ADMIN' ? 'HR administration' : 'Admin overview' }[active] || 'Overview')

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
      <div className="brand"><img className="tangentia-logo" src="https://test-tangentia-new.pantheonsite.io/wp-content/uploads/2026/02/Tangentia-Logo-2026-Black-scaled.png" alt="Tangentia"/><button className="mobile-close" onClick={() => setMenuOpen(false)}><X size={18}/></button></div>
      <div className="workspace-switch"><div className="company-logo">T</div><div><strong>TiA People</strong><span>{role} workspace</span></div><ChevronDown size={16}/></div>
      <nav>{sections.map(section => <div className="nav-section" key={section.label}><div className="section-label">{section.label}</div>{section.items.map(([id, label, Icon]) => <button key={id} className={`nav-item ${active === id ? 'active' : ''}`} onClick={() => { setActive(id); setMenuOpen(false) }}><Icon size={18}/><span>{label}</span>{id === 'requests' && dashboard?.requests?.length > 0 && <em>{dashboard.requests.length}</em>}</button>)}</div>)}
        {role !== 'Employee' && <div className="nav-section"><div className="section-label">Management</div><button className={`nav-item ${active === 'admin' ? 'active' : ''}`} onClick={() => setActive('admin')}><LayoutDashboard size={18}/><span>{auth.user.role === 'HR_ADMIN' ? 'HR administration' : 'Admin overview'}</span></button><button className={`nav-item ${active === 'approvals' ? 'active' : ''}`} onClick={() => setActive('approvals')}><CheckCircle2 size={18}/><span>Approvals</span></button></div>}
        {auth.user.role === 'HR_ADMIN' && <div className="nav-section"><div className="section-label">Company setup</div><button className={`nav-item ${active === 'policy-admin' ? 'active' : ''}`} onClick={() => { setActive('policy-admin'); setMenuOpen(false) }}><ShieldCheck size={18}/><span>Policy management</span></button></div>}
        {auth.user.role === 'MANAGER' && <div className="nav-section"><div className="section-label">Team</div><button className={`nav-item ${active === 'team' ? 'active' : ''}`} onClick={() => { setActive('team'); setMenuOpen(false) }}><UsersRound size={18}/><span>My team</span></button></div>}
      </nav>
      <div className="sidebar-bottom"><button className={`nav-item ${active === 'profile' ? 'active' : ''}`} onClick={() => setActive('profile')}><Settings size={18}/><span>Profile & settings</span></button><button className="help-card" onClick={() => setActive('support')}><div className="help-icon"><CircleHelp size={17}/></div><div><strong>Need some help?</strong><span>Open employee support</span></div><ArrowUpRight size={16}/></button></div>
    </aside>
    {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)}/>}
    <main className="main-content">
      <header className="topbar"><button className="menu-button" onClick={() => setMenuOpen(true)}><Menu size={22}/></button><div className="breadcrumb"><span>Workspace</span><ChevronRight size={15}/><strong>{title}</strong></div><div className="top-actions">{['HR_ADMIN', 'MANAGER'].includes(auth.user.role) && <GlobalEmployeeSearch auth={auth}/> }{searchOpen && <input className="global-search" placeholder="Filter this page…" value={searchText} onChange={event => setSearchText(event.target.value)}/>}<label className="role-switcher"><UsersRound size={14}/><span>{role}</span></label><button className="icon-button" aria-label="Filter this page" title="Filter this page" onClick={() => setSearchOpen(value => !value)}><Search size={19}/></button><button className="icon-button notification" aria-label="Notifications" onClick={() => setNotificationsOpen(value => !value)}><Bell size={19}/>{notifications.unreadCount > 0 && <i/>}</button>{notificationsOpen && <div className="notification-menu"><div className="notification-heading"><strong>Notifications</strong><button onClick={markAllNotifications}>Mark all read</button></div>{notifications.items.length ? notifications.items.map(item => <button className={`notification-item ${item.readAt ? '' : 'unread'}`} key={item._id} onClick={() => markNotification(item)}><strong>{item.title}</strong><span>{item.message}</span><small>{new Date(item.createdAt).toLocaleString()}</small></button>) : <p className="empty-state">You’re all caught up.</p>}</div>}<button className="profile-button" onClick={() => setProfileMenu(value => !value)}><div className="avatar">{initials(auth.user.name)}</div><div className="profile-copy"><strong>{auth.user.name}</strong><span>{role}</span></div><ChevronDown size={15}/></button>{profileMenu && <div className="profile-menu"><strong>{auth.user.name}</strong><span>{auth.user.email}</span><hr/><button onClick={() => { setActive('profile'); setProfileMenu(false) }}>Profile & settings</button><button onClick={signOut}>Sign out</button></div>}</div></header>
      <div className="page-content">
        {active === 'overview' ? <Overview dashboard={dashboard} token={auth.token} user={auth.user} notify={notify} refresh={refresh} navigate={setActive}/> : <WorkspacePage key={active} active={active} title={title} role={role} auth={auth} notify={notify} refresh={refresh} query={searchText}/>}
      </div>
    </main>
    {!!dashboard?.pendingPolicies?.length && <PolicyGate policies={dashboard.pendingPolicies} token={auth.token} onComplete={acknowledge}/>}
    {toast && <div className="toast"><div className="toast-check">✓</div>{toast}</div>}
  </div>
}

function initials(name = '') { return name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase() }

function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const signup = mode === 'signup'
  async function submit(event) {
    event.preventDefault(); setError('')
    if (!form.email.trim().toLowerCase().endsWith('@tangentia.com')) { setError('Use your @tangentia.com work email.'); return }
    setBusy(true)
    try {
      const response = await fetch(apiUrl(`/auth/${mode}`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to continue.')
      onAuth(data)
    } catch (error) { setError(error.message || 'Could not reach the server.') } finally { setBusy(false) }
  }
  return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><img className="tangentia-logo" src="https://test-tangentia-new.pantheonsite.io/wp-content/uploads/2026/02/Tangentia-Logo-2026-Black-scaled.png" alt="Tangentia"/></div><p className="eyebrow">EMPLOYEE WORKSPACE</p><h1>{signup ? 'Create your account' : 'Welcome back'}</h1><p className="auth-subtitle">{signup ? 'Set up your employee workspace.' : 'Sign in to access your people workspace.'}</p><div className="auth-tabs"><button className={!signup ? 'selected' : ''} onClick={() => { setMode('login'); setError('') }}>Sign in</button><button className={signup ? 'selected' : ''} onClick={() => { setMode('signup'); setError('') }}>Create account</button></div><form onSubmit={submit} className="auth-form">{signup && <div className="auth-name-fields"><label>First name<input required autoComplete="given-name" value={form.firstName} onChange={e => setForm({ ...form, firstName: e.target.value })}/></label><label>Last name<input required autoComplete="family-name" value={form.lastName} onChange={e => setForm({ ...form, lastName: e.target.value })}/></label></div>}<label>Email address<input type="email" required autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/></label><label>Password<input type="password" required minLength={signup ? 8 : undefined} autoComplete={signup ? 'new-password' : 'current-password'} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}/>{signup && <small>Use at least 8 characters.</small>}</label>{error && <div className="auth-error" role="alert">{error}</div>}<button className="primary-button auth-submit" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'} <ArrowUpRight size={16}/></button></form><p className="auth-footnote">Your account is securely stored with TiA People.</p></section></main>
}

function Overview({ dashboard, token, user, notify, refresh, navigate }) {
  const [clockBusy, setClockBusy] = useState(false)
  const attendance = dashboard?.attendance
  const clocked = Boolean(attendance?.clockIn && !attendance?.clockOut)
  async function clock() {
    setClockBusy(true)
    try { await api('/attendance/clock', token, { method: 'POST', body: JSON.stringify({ action: clocked ? 'clock-out' : 'clock-in', workMode: attendance?.workMode || 'OFFICE' }) }); refresh(); notify(clocked ? 'Clocked out.' : 'Clocked in.') }
    catch (error) { notify(error.message) } finally { setClockBusy(false) }
  }
  const totalLeave = dashboard?.balances?.reduce((sum, row) => sum + Math.max(0, row.allocatedDays - row.usedDays), 0) || 0
  const statRows = [
    ['Attendance', `${dashboard?.presentDays || 0} days`, 'logged this month', Clock3, 'orange'],
    ['Leave available', `${totalLeave} days`, 'across your leave plans', CalendarDays, 'blue'],
    ['Reward points', `${dashboard?.wallet?.currentBalance || 0}`, 'ready to redeem', Gift, 'purple'],
    ['Impact score', `${dashboard?.impactHours || 0} hrs`, 'volunteer hours logged', HeartHandshake, 'green']
  ]
  return <>
    <section className="welcome-row"><div><p className="eyebrow">{new Intl.DateTimeFormat(undefined, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).format(new Date()).toUpperCase()}</p><h1>Good day, {user.name.split(' ')[0]} <span>✦</span></h1><p className="subheading">Your workspace updates as you make requests and record activity.</p></div><button className="primary-button" onClick={() => navigate('leave')}><Sparkles size={17}/> New request</button></section>
    {dashboard?.pendingPolicies?.length ? <section className="policy-banner"><div className="policy-symbol"><ShieldCheck size={22}/></div><div><strong>Policies need your acknowledgement</strong><p>{dashboard.pendingPolicies.length} mandatory policy item(s) are waiting for your review.</p></div><button onClick={() => document.querySelector('.gate-backdrop')?.scrollIntoView()}>Review policies <ArrowUpRight size={15}/></button></section> : <section className="policy-banner"><div className="policy-symbol"><ShieldCheck size={22}/></div><div><strong>Policy acknowledgements are up to date</strong><p>Your sign-offs are saved with their policy versions and timestamps.</p></div><button onClick={() => navigate('documents')}>Open documents <ArrowUpRight size={15}/></button></section>}
    <section className="stat-grid">{statRows.map(([label, value, note, Icon, accent]) => <div className="stat-card" key={label}><div className={`stat-icon ${accent}`}><Icon size={19}/></div><span>{label}</span><strong>{dashboard ? value : '…'}</strong><small>{note}</small><div className={`stat-line ${accent}`}/></div>)}</section>
    <section className="dashboard-grid"><div className="card attendance-card"><div className="card-heading"><div><p className="eyebrow">TODAY’S ATTENDANCE</p><h2>Your day at a glance</h2></div><span className="status-pill"><i/>{clocked ? 'Clocked in' : attendance?.clockOut ? 'Clocked out' : 'Not started'}</span></div><div className="attendance-main"><div className="time-ring"><div><strong>{attendance?.clockIn ? new Date(attendance.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}</strong><span>{attendance?.clockIn ? 'START' : 'READY'}</span></div></div><div className="attendance-details"><div><span>Clock in</span><strong>{attendance?.clockIn ? new Date(attendance.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not started'}</strong></div><div><span>Work mode</span><strong>{attendance?.workMode || 'Office'}</strong></div><div><span>Expected hours</span><strong>8h 30m</strong></div></div></div><div className="card-footer"><span><Clock3 size={15}/> Attendance is saved to your account</span><button className={clocked ? 'outline-button' : 'primary-button small'} disabled={clockBusy} onClick={clock}>{clockBusy ? 'Saving…' : clocked ? 'Clock out' : 'Clock in'} <ArrowUpRight size={15}/></button></div></div><div className="card week-card"><div className="card-heading"><div><p className="eyebrow">LEAVE BALANCE</p><h2>Your leave plans</h2></div><button className="more-button" onClick={() => navigate('leave')}>View details <ArrowUpRight size={15}/></button></div><div className="balance-list">{(dashboard?.balances || []).map(item => <div className="balance-row" key={item.leaveType}><span>{leaveName(item.leaveType)}</span><strong>{Math.max(0, item.allocatedDays - item.usedDays)} / {item.allocatedDays} days</strong></div>)}</div></div></section>
    <section className="lower-grid"><div className="card requests-card"><div className="card-heading"><div><p className="eyebrow">ACTIVITY CENTRE</p><h2>Recent requests</h2></div><button className="more-button" onClick={() => navigate('requests')}>See all <ArrowUpRight size={15}/></button></div><RequestRows items={dashboard?.requests || []}/></div><div className="card activity-card"><div className="card-heading"><div><p className="eyebrow">QUICK ACCESS</p><h2>Open a workspace</h2></div></div><div className="quick-link-list vertical"><button onClick={() => navigate('organization')}><Users size={19}/> Organisation chart <ArrowUpRight size={16}/></button><button onClick={() => navigate('rewards')}><WalletCards size={19}/> Rewards wallet <ArrowUpRight size={16}/></button><button onClick={() => navigate('documents')}><BriefcaseBusiness size={19}/> My documents <ArrowUpRight size={16}/></button></div></div></section>
  </>
}

function leaveName(type) { return ({ PL: 'Paid leave', CL: 'Casual leave', SL: 'Sick leave', LOP: 'Unpaid leave' })[type] || type }

function RequestRows({ items }) {
  if (!items?.length) return <p className="empty-state">No requests yet. Your submitted requests will appear here.</p>
  return <div className="request-list">{items.slice(0, 6).map(item => <div className="request-row" key={item.id}><div className="request-icon orange"><FileText size={17}/></div><div className="request-info"><strong>{item.title}</strong><span>{item.type} · {new Date(item.date).toLocaleDateString()}</span></div><span className={`request-status ${(item.status || 'pending').toLowerCase()}`}>{item.status}</span></div>)}</div>
}

function PolicyGate({ policies, onComplete, token }) {
  const [checked, setChecked] = useState([])
  const [busy, setBusy] = useState(false)
  const pending = policies.filter(item => !item.acknowledged)
  async function submit() { setBusy(true); await onComplete(pending.filter(item => checked.includes(item._id))); setBusy(false) }
  return <div className="gate-backdrop"><section className="policy-gate"><div className="gate-brand"><img className="tangentia-logo" src="https://test-tangentia-new.pantheonsite.io/wp-content/uploads/2026/02/Tangentia-Logo-2026-Black-scaled.png" alt="Tangentia"/></div><div className="gate-icon"><ShieldCheck size={27}/></div><p className="eyebrow">POLICY ACKNOWLEDGEMENT</p><h1>Review company policies</h1><p className="gate-copy">Select each mandatory policy to confirm you have reviewed it. Your sign-off is stored with the current policy version.</p><div className="policy-checklist">{pending.map(policy => <label key={policy._id} className={checked.includes(policy._id) ? 'checked' : ''}><input type="checkbox" checked={checked.includes(policy._id)} onChange={() => setChecked(value => value.includes(policy._id) ? value.filter(id => id !== policy._id) : [...value, policy._id])}/><span><strong>{policy.title}</strong><small>Version {policy.version} · Effective {policy.effectiveDate ? new Date(policy.effectiveDate).toLocaleDateString() : 'current'}</small></span><CheckCircle2 size={18}/>{policy.fileName && <button type="button" className="outline-button" onClick={event => { event.preventDefault(); event.stopPropagation(); downloadPolicyFile(token, policy).catch(error => window.alert(error.message)) }}>Download</button>}</label>)}</div><button className="primary-button gate-button" disabled={checked.length !== pending.length || busy} onClick={submit}>{busy ? 'Saving…' : 'Acknowledge & continue'} <ArrowUpRight size={16}/></button></section></div>
}

const formFields = {
  leave: [['leaveType', 'Leave type', 'select', [['PL', 'Paid leave'], ['CL', 'Casual leave'], ['SL', 'Sick leave'], ['LOP', 'Unpaid leave']]], ['startDate', 'Start date', 'date'], ['endDate', 'End date', 'date'], ['reason', 'Reason', 'textarea']],
  attendance: [['workDate', 'Date to correct', 'date'], ['reason', 'What needs correcting?', 'textarea']],
  performance: [['title', 'Goal title', 'text'], ['description', 'Description', 'textarea'], ['targetMetric', 'How will you measure it?', 'text'], ['weightagePercent', 'Weight (%)', 'number']],
  rewards: [['action', 'Action', 'hidden', 'recognize'], ['email', 'Colleague email', 'email'], ['title', 'Recognition title', 'text'], ['citation', 'Why are you recognizing them?', 'textarea']],
  travel: [['destination', 'Destination', 'text'], ['startDate', 'Start date', 'date'], ['endDate', 'End date', 'date'], ['purpose', 'Business purpose', 'textarea'], ['advanceRequested', 'Advance requested (₹)', 'number']],
  'travel-expense': [['action', 'Action', 'hidden', 'expense'], ['totalAmount', 'Total expense (₹)', 'number'], ['currency', 'Currency', 'select', [['INR', 'INR'], ['USD', 'USD'], ['EUR', 'EUR']]]],
  documents: [['documentType', 'Document or letter', 'select', [['Employment verification letter', 'Employment verification letter'], ['Experience letter', 'Experience letter'], ['Payslip copy', 'Payslip copy'], ['Other', 'Other']]]],
  upload: [['category', 'Document category', 'select', [['KYC', 'Identity / KYC'], ['PAYSLIP', 'Payslip'], ['TAX', 'Tax document'], ['CONTRACT', 'Contract'], ['LETTER', 'Letter']]], ['file', 'Choose a file (PDF, PNG, JPG, TXT; max 3 MB)', 'file']],
  support: [['action', 'Action', 'hidden', 'donate'], ['campaignId', 'Campaign', 'hidden'], ['amount', 'Pledge amount (₹)', 'number'], ['paymentMethod', 'Payment method', 'select', [['ONE_TIME', 'One-time pledge'], ['PAYROLL_DEDUCTION', 'Payroll deduction']]]]
}

function WorkspacePage({ active, title, role, auth, notify, refresh, query }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [profile, setProfile] = useState(null)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [employeeActivity, setEmployeeActivity] = useState(null)
  const [profileForm, setProfileForm] = useState({})
  const [showFilter, setShowFilter] = useState(false)
  const [localQuery, setLocalQuery] = useState('')

  useEffect(() => {
    let alive = true
    const endpoint = active === 'profile' ? '/me' : active === 'approvals' ? '/approvals' : active === 'team' ? '/manager/team' : active === 'policies' ? '/policies' : active === 'policy-admin' ? '/admin/policies' : active === 'admin' ? '/admin/summary' : active === 'organization' ? '/organization/tree' : `/workspace/${active}`
    const load = active === 'admin' && auth.user.role === 'HR_ADMIN'
      ? Promise.all([api(endpoint, auth.token), api('/admin/employees', auth.token)]).then(([summary, employees]) => ({ ...summary, employees }))
      : api(endpoint, auth.token)
    load.then(result => { if (!alive) return; setData(result); setError(''); if (active === 'profile') { setProfile(result); setProfileForm({ phone: result.phone || '', branch: result.branch || '', workMode: result.workMode || 'OFFICE' }) } }).catch(reason => { if (alive) setError(reason.message) })
    return () => { alive = false }
  }, [active, auth.token, auth.user.role, refresh])

  useEffect(() => {
    if (active !== 'admin' || auth.user.role !== 'HR_ADMIN' || !selectedEmployeeId) { setEmployeeActivity(null); return }
    let alive = true
    api(`/admin/employees/${selectedEmployeeId}/activity`, auth.token).then(result => { if (alive) { setEmployeeActivity(result); setError('') } }).catch(reason => { if (alive) setError(reason.message) })
    return () => { alive = false }
  }, [active, auth.token, auth.user.role, selectedEmployeeId, refresh])

  async function saveAction(url, body, success) {
    setBusy(true); setError('')
    try { await api(url, auth.token, { method: 'POST', body: JSON.stringify(body) }); setDialog(null); refresh(); notify(success) }
    catch (reason) { setError(reason.message) } finally { setBusy(false) }
  }
  async function submitDialog(body) {
    if (active === 'leave') return saveAction('/leave', body, 'Leave request sent for approval.')
    if (active === 'attendance') return saveAction('/attendance/regularize', body, 'Attendance correction sent for approval.')
    if (active === 'travel' && body.action === 'expense') return saveAction('/workspace/travel', body, 'Expense report submitted.')
    if (active === 'requests') return saveAction(body.requestType === 'travel' ? '/workspace/travel' : body.requestType === 'letter' ? '/workspace/documents' : '/leave', body.requestType === 'travel' ? body : body.requestType === 'letter' ? { documentType: body.documentType } : body, 'Request submitted.')
    return saveAction(`/workspace/${active}`, body, active === 'travel' ? 'Travel request submitted.' : active === 'documents' ? 'Document request submitted.' : active === 'performance' ? 'Goal saved.' : active === 'rewards' ? 'Recognition sent.' : 'Your request was submitted.')
  }
  async function runAction(path, body, success, method = 'POST') {
    setBusy(true); setError('')
    try { await api(path, auth.token, { method, body: JSON.stringify(body) }); refresh(); notify(success) }
    catch (reason) { setError(reason.message) } finally { setBusy(false) }
  }
  async function downloadDocument(item) {
    try {
      const response = await fetch(apiUrl(`/documents/${item._id}/download`), { headers: { Authorization: `Bearer ${auth.token}` } })
      if (!response.ok) { const data = await response.json().catch(() => null); throw new Error(data?.error || 'Download failed.') }
      const blob = await response.blob(), url = URL.createObjectURL(blob), link = document.createElement('a')
      link.href = url; link.download = item.fileName || 'document'; link.click(); URL.revokeObjectURL(url)
    } catch (reason) { setError(reason.message) }
  }
  async function downloadPolicy(item) {
    try {
      const response = await fetch(apiUrl(`/policies/${item._id}/download`), { headers: { Authorization: `Bearer ${auth.token}` } })
      if (!response.ok) { const result = await response.json().catch(() => null); throw new Error(result?.error || 'Policy download failed.') }
      const blob = await response.blob(), url = URL.createObjectURL(blob), link = document.createElement('a')
      link.href = url; link.download = item.fileName || 'policy-document'; link.click(); URL.revokeObjectURL(url)
    } catch (reason) { setError(reason.message); notify(reason.message) }
  }
  async function clock(action) {
    try { await api('/attendance/clock', auth.token, { method: 'POST', body: JSON.stringify({ action, workMode: profile?.workMode || 'OFFICE' }) }); refresh(); notify(action === 'clock-in' ? 'Clocked in.' : 'Clocked out.') }
    catch (reason) { setError(reason.message) }
  }
  async function saveProfile(event) {
    event.preventDefault(); setBusy(true); setError('')
    try { const updated = await api('/me', auth.token, { method: 'PATCH', body: JSON.stringify(profileForm) }); setProfile(updated); notify('Profile saved.') }
    catch (reason) { setError(reason.message) } finally { setBusy(false) }
  }
  const filterQuery = `${query} ${localQuery}`.trim().toLowerCase()
  const filtered = Array.isArray(data) ? data.filter(item => JSON.stringify(item).toLowerCase().includes(filterQuery)) : data
  const heading = {
    requests: ['UNIFIED REQUESTS', 'Track your leave, travel and document requests.'], attendance: ['ATTENDANCE', 'Clock in and out, request a correction, and review your recorded work days.'], leave: ['LEAVE MANAGEMENT', 'Review your balances and submit leave for approval.'],
    performance: ['GOALS & PERFORMANCE', 'Create and track your personal goals.'], rewards: ['REWARDS & RECOGNITION', 'See your points, redeem rewards and recognize a colleague.'], community: ['COMMUNITY & CSR', 'Join an initiative and record your volunteer hours.'],
    travel: ['TRAVEL & EXPENSES', 'Submit and track business travel requests.'], documents: ['DOCUMENT VAULT', 'Request official letters and track document requests.'], support: ['EMPLOYEE SUPPORT', 'See active support campaigns and make a pledge.']
  }[active] || ['TIΑ PEOPLE', 'Your workspace data is stored with your account.']
  const createLabel = { requests: 'New request', attendance: 'Request correction', leave: 'Request leave', performance: 'Add a goal', rewards: 'Recognize a colleague', travel: 'Request travel', documents: 'Request a document' }[active]

  if (active === 'admin') return <section className="module-page"><PageHero title={title} intro="Workforce, employee records, and HR activity in one place."/>{role === 'Employee' ? <p className="auth-error">HR administrator access is required.</p> : data && <><div className="module-metrics">{[['Active headcount', data.headcount], ['Present today', data.presentToday], ['Pending approvals', data.pendingApprovals], ['Policy compliance', `${data.policyCompliance}%`], ['Departments', data.departments]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong><small>Live MongoDB totals</small></div>)}</div>{auth.user.role === 'HR_ADMIN' && <><div className="card module-table"><div className="card-heading"><div><p className="eyebrow">EMPLOYEE DIRECTORY</p><h2>Employee activity</h2></div><span>{data.employees?.length || 0} employee accounts</span></div><input className="table-filter" aria-label="Filter employee directory" placeholder="Search name, email, department, or employee ID" value={localQuery} onChange={event => setLocalQuery(event.target.value)}/><div className="module-rows">{(data.employees || []).filter(person => JSON.stringify(person).toLowerCase().includes(`${query} ${localQuery}`.trim().toLowerCase())).map(person => <button type="button" className={`module-row directory-row ${selectedEmployeeId === person._id ? 'selected' : ''}`} key={person._id} onClick={() => setSelectedEmployeeId(person._id)}><div><strong>{person.firstName} {person.lastName} · {person.employeeCode}</strong><span>{person.account?.email || person.email} · {person.designation || 'Employee'} · {person.department || 'General'}</span></div><span className="table-status">{person.lifecycleStatus}</span><span className="directory-meta">{person.presentToday ? 'Present today' : 'Not clocked in'}</span><span className="directory-meta">{person.pendingLeave} leave · {person.pendingDocuments} documents pending</span></button>)}{!data.employees?.length && <p className="empty-state">No employee accounts are available yet.</p>}</div></div>{employeeActivity && <><EmployeeActivity activity={employeeActivity} runAction={runAction} busy={busy} downloadDocument={downloadDocument}/><EmployeeActivityMore activity={employeeActivity}/></>}</>}</>}</section>

  if (active === 'profile') return <section className="module-page"><PageHero title={title} intro="Manage your employee profile and work preferences."/><section className="card settings-card">{profile && <><div className="profile-summary"><div className="avatar large">{initials(`${profile.firstName} ${profile.lastName}`)}</div><div><h2>{profile.firstName} {profile.lastName}</h2><p>{profile.email} · {profile.employeeCode}</p><p>{profile.designation || 'Employee'} · {profile.department || 'General'}</p></div></div><form className="auth-form profile-form" onSubmit={saveProfile}><label>Phone number<input value={profileForm.phone} onChange={e => setProfileForm({ ...profileForm, phone: e.target.value })}/></label><label>Office location<input value={profileForm.branch} onChange={e => setProfileForm({ ...profileForm, branch: e.target.value })}/></label><label>Work mode<select value={profileForm.workMode} onChange={e => setProfileForm({ ...profileForm, workMode: e.target.value })}><option value="OFFICE">Office</option><option value="REMOTE">Remote</option><option value="HYBRID">Hybrid</option></select></label><button className="primary-button" disabled={busy}>Save settings</button></form></>}</section>{error && <p className="auth-error">{error}</p>}</section>

  if (active === 'organization') return <section className="module-page"><PageHero title={title} intro="People in your organization who have created TiA People accounts."/>{error ? <p className="auth-error">{error}</p> : data ? <OrganizationNode node={data}/> : <p className="empty-state">Loading organization…</p>}</section>

  if (active === 'policy-admin') return <section className="module-page"><PageHero title={title} intro="Publish, update, and retire policies shown in employee portals."/>{role !== 'HR Administrator' ? <p className="auth-error">HR administrator access is required.</p> : <PolicyManagement policies={data || []} token={auth.token} refresh={refresh} notify={notify}/>}</section>
  if (active === 'policies') return <section className="module-page"><PageHero title={title} intro="Current company policies and their supporting documents."/>{error ? <p className="auth-error">{error}</p> : <PolicyLibrary policies={data || []} token={auth.token}/>}</section>
  if (active === 'team') return <section className="module-page"><PageHero title={title} intro="Your reporting team, today’s attendance, and approved leave."/>{role !== 'Reporting Manager' ? <p className="auth-error">Manager access is required.</p> : <ManagerTeam data={data} query={query} error={error}/>}</section>

  if (active === 'approvals') return <section className="module-page"><PageHero title={title} intro="Review team leave, employee goals, and other submitted requests."/>{role === 'Employee' ? <p className="empty-state">Manager or HR administrator access is required.</p> : <div className="card module-table"><div className="module-rows">{(data || []).map(item => <div className="module-row" key={item._id}><div><strong>{item.employee?.firstName} {item.employee?.lastName} · {({ attendance: 'Attendance correction', document: 'Document review', travel: 'Travel request', expense: 'Expense report', community: 'Volunteer hours', goal: 'Employee goal', leave: leaveName(item.leaveType) })[item.kind]}</strong><span>{item.kind === 'attendance' ? `${item.reason} · ${item.attendanceLog?.workDate ? new Date(item.attendanceLog.workDate).toLocaleDateString() : ''}` : item.kind === 'leave' ? `${item.totalDays} working day(s) · ${item.reason} · ${new Date(item.startDate).toLocaleDateString()} – ${new Date(item.endDate).toLocaleDateString()}` : item.kind === 'travel' ? `${item.destination} · ${item.purpose} · ${new Date(item.startDate).toLocaleDateString()} – ${new Date(item.endDate).toLocaleDateString()}` : item.kind === 'expense' ? `${item.currency} ${Number(item.totalAmount).toLocaleString()} · Submitted ${new Date(item.createdAt).toLocaleDateString()}` : item.kind === 'community' ? `${item.initiative?.title || 'Initiative'} · ${item.hoursLogged || 0} volunteer hours` : item.kind === 'goal' ? `${item.title} · ${item.description || item.targetMetric || 'Goal'} · ${item.weightagePercent || 0}% weight` : `${item.fileName || item.documentType || item.category} · ${item.employee?.email || ''}`}</span></div>{item.kind === 'document' && item.fileName && <button className="outline-button" onClick={() => downloadDocument(item)}>Download</button>}<button className="outline-button" disabled={busy} onClick={() => runAction(`/approvals/${item._id}`, { action: 'reject' }, item.kind === 'goal' ? 'Goal returned for changes.' : 'Request rejected.', 'PATCH')}>{item.kind === 'goal' ? 'Request changes' : 'Reject'}</button><button className="primary-button small" disabled={busy} onClick={() => runAction(`/approvals/${item._id}`, { action: 'approve' }, ['document', 'community'].includes(item.kind) ? 'Item verified.' : item.kind === 'goal' ? 'Goal approved.' : 'Request approved.', 'PATCH')}>{['document', 'community'].includes(item.kind) ? 'Verify' : 'Approve'}</button></div>)}{data?.length === 0 && <p className="empty-state">There are no pending approvals.</p>}</div></div>}</section>

  const attendance = active === 'attendance'
  const rows = active === 'requests' ? filtered : Array.isArray(filtered) ? filtered : null
  return <section className="module-page"><PageHero title={title} kicker={heading[0]} intro={heading[1]} action={active === 'travel' ? <div className="button-row"><button className="primary-button" onClick={() => setDialog('travel')}>Request travel</button><button className="outline-button" onClick={() => setDialog('travel-expense')}>Submit expenses</button></div> : active === 'documents' ? <div className="button-row"><button className="primary-button" onClick={() => setDialog('documents')}>Request a document</button><button className="outline-button" onClick={() => setDialog('upload')}>Upload a file</button></div> : createLabel && <button className="primary-button" onClick={() => { setError(''); setDialog(active === 'requests' ? 'requests' : active) }}><Sparkles size={16}/>{createLabel}</button>}/>
    {error && <div className="auth-error page-error">{error}</div>}
    {attendance && <div className="card attendance-actions"><strong>Today's attendance</strong><p>{data?.[0]?.clockIn ? `Clocked in at ${new Date(data[0].clockIn).toLocaleTimeString()}` : 'You have not clocked in today.'}{data?.[0]?.clockOut ? ` · Clocked out at ${new Date(data[0].clockOut).toLocaleTimeString()}` : ''}</p><div className="button-row"><button className="primary-button" disabled={busy || Boolean(data?.[0]?.clockIn)} onClick={() => clock('clock-in')}>Clock in</button><button className="outline-button" disabled={busy || !data?.[0]?.clockIn || Boolean(data[0]?.clockOut)} onClick={() => clock('clock-out')}>Clock out</button></div></div>}
    {active === 'leave' && <div className="balance-grid">{(data?.balances || []).map(item => <div className="card balance-tile" key={item.leaveType}><span>{leaveName(item.leaveType)}</span><strong>{Math.max(0, item.allocatedDays - item.usedDays)} days</strong><small>{item.usedDays} used of {item.allocatedDays}</small></div>)}</div>}
    {active === 'performance' && <div className="module-metrics"><div><span>Goals saved</span><strong>{rows?.length || 0}</strong><small>Personal goals</small></div><div><span>Weight assigned</span><strong>{(rows || []).reduce((n, x) => n + (x.weightagePercent || 0), 0)}%</strong><small>Across your goals</small></div><div><span>Year</span><strong>{new Date().getFullYear()}</strong><small>Current goal cycle</small></div></div>}
    {active === 'rewards' && data && <div className="card reward-wallet"><div><span>Available points</span><strong>{data.wallet?.currentBalance || 0}</strong></div><span>Earned {data.wallet?.lifetimeEarned || 0} · Redeemed {data.wallet?.lifetimeRedeemed || 0}</span></div>}
    <div className="module-layout"><div className="card module-table"><div className="card-heading"><div><p className="eyebrow">{active === 'approvals' ? 'APPROVAL QUEUE' : 'YOUR WORKFLOW'}</p><h2>{active === 'leave' ? 'Your leave requests' : active === 'attendance' ? 'Attendance history' : active === 'rewards' ? 'Available rewards' : active === 'community' ? 'Published initiatives' : active === 'support' ? 'Active campaigns' : active === 'documents' ? 'Your document vault' : active === 'policies' ? 'Published policies' : 'Recent activity'}</h2></div><button className="more-button" onClick={() => setShowFilter(value => !value)}><Search size={14}/> {showFilter ? 'Hide filter' : 'Filter'}</button></div>{showFilter && <input className="table-filter" placeholder="Filter listed items…" value={localQuery} onChange={event => setLocalQuery(event.target.value)}/>}<div className="module-rows">{renderRows({ active, data: filtered, runAction, setDialog, setError, busy, auth, profile, clock, downloadDocument, downloadPolicy })}</div></div>
      <div className="card audit-card"><p className="eyebrow">ACCOUNT WORKSPACE</p><h2>Your activity is saved</h2><div className="audit-item"><CheckCircle2 size={17}/><span><strong>Signed in securely</strong><small>Requests belong to {auth.user.email}</small></span></div><div className="audit-item"><ShieldCheck size={17}/><span><strong>MongoDB persistence</strong><small>Changes are stored in your account records</small></span></div><div className="audit-item"><Users size={17}/><span><strong>Access role</strong><small>{role}</small></span></div></div></div>
    {dialog && <ActionDialog module={dialog} busy={busy} onClose={() => setDialog(null)} onSubmit={submitDialog} data={data}/>}
  </section>
}

async function downloadPolicyFile(token, policy) {
  const response = await fetch(apiUrl(`/policies/${policy._id}/download`), { headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) { const result = await response.json().catch(() => null); throw new Error(result?.error || 'Policy download failed.') }
  const blob = await response.blob(), url = URL.createObjectURL(blob), link = document.createElement('a')
  link.href = url; link.download = policy.fileName || 'policy-document'; link.click(); URL.revokeObjectURL(url)
}

function PolicyLibrary({ policies, token }) {
  const [error, setError] = useState('')
  return <div className="card module-table"><div className="module-rows">{policies.length ? policies.map(policy => <div className="module-row" key={policy._id}><div><strong>{policy.title} · v{policy.version}</strong><span>{policy.isMandatory ? 'Mandatory acknowledgement' : 'Company policy'} · Effective {policy.effectiveDate ? new Date(policy.effectiveDate).toLocaleDateString() : 'now'}{policy.acknowledged ? ' · Acknowledged' : ' · Acknowledgement required'}</span></div>{policy.fileName && <button className="outline-button" onClick={() => downloadPolicyFile(token, policy).catch(reason => setError(reason.message))}>Download</button>}</div>) : <p className="empty-state">No current policies have been published.</p>}</div>{error && <p className="auth-error">{error}</p>}</div>
}

function PolicyManagement({ policies, token, refresh, notify }) {
  const [form, setForm] = useState({ title: '', version: '', effectiveDate: new Date().toISOString().slice(0, 10), isMandatory: true })
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function publish(event) {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const body = { ...form }
      if (file) {
        if (file.size > 3 * 1024 * 1024) throw new Error('Policy documents must be 3 MB or smaller.')
        const reader = new FileReader()
        const dataUrl = await new Promise((resolve, reject) => { reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file) })
        body.fileName = file.name; body.mimeType = file.type || 'application/octet-stream'; body.fileData = String(dataUrl).split(',')[1]
      }
      await api('/admin/policies', token, { method: 'POST', body: JSON.stringify(body) })
      setForm({ title: '', version: '', effectiveDate: new Date().toISOString().slice(0, 10), isMandatory: true }); setFile(null); refresh(); notify('Policy published to employee portals.')
    } catch (reason) { setError(reason.message || 'Policy could not be published.') } finally { setBusy(false) }
  }
  async function toggle(policy) {
    setBusy(true); setError('')
    try { await api(`/admin/policies/${policy._id}`, token, { method: 'PATCH', body: JSON.stringify({ action: policy.isActive ? 'remove' : 'restore' }) }); refresh(); notify(policy.isActive ? 'Policy removed from employee portals.' : 'Policy restored to employee portals.') }
    catch (reason) { setError(reason.message) } finally { setBusy(false) }
  }
  return <><form className="card policy-form" onSubmit={publish}><h2>Publish a policy</h2><div className="policy-form-grid"><label>Policy name<input required maxLength="140" value={form.title} onChange={event => setForm({ ...form, title: event.target.value })}/></label><label>Version<input required maxLength="40" value={form.version} onChange={event => setForm({ ...form, version: event.target.value })}/></label><label>Effective date<input type="date" required value={form.effectiveDate} onChange={event => setForm({ ...form, effectiveDate: event.target.value })}/></label><label className="policy-file">Policy document (PDF, PNG, JPG, TXT; max 3 MB)<input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" onChange={event => setFile(event.target.files?.[0] || null)}/></label></div><label className="policy-mandatory"><input type="checkbox" checked={form.isMandatory} onChange={event => setForm({ ...form, isMandatory: event.target.checked })}/> Require employee acknowledgement</label>{error && <p className="auth-error">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? 'Publishing…' : 'Publish to all employee portals'}</button></form><div className="card module-table"><div className="card-heading"><div><p className="eyebrow">POLICY LIBRARY</p><h2>Published and removed policies</h2></div><span>{policies.length} policies</span></div><div className="module-rows">{policies.map(policy => <div className="module-row" key={policy._id}><div><strong>{policy.title} · v{policy.version}</strong><span>{policy.isActive ? 'Visible in employee portals' : 'Removed'}{policy.fileName ? ` · ${policy.fileName}` : ''} · Effective {policy.effectiveDate ? new Date(policy.effectiveDate).toLocaleDateString() : '—'}</span></div>{policy.fileName && <button className="outline-button" onClick={() => downloadPolicyFile(token, policy).catch(reason => setError(reason.message))}>Download</button>}<button className={policy.isActive ? 'outline-button' : 'primary-button small'} disabled={busy} onClick={() => toggle(policy)}>{policy.isActive ? 'Remove' : 'Restore'}</button></div>)}{!policies.length && <p className="empty-state">No policies have been created yet.</p>}</div></div></>
}

function ManagerTeam({ data, query, error }) {
  const [filter, setFilter] = useState('')
  if (error) return <p className="auth-error">{error}</p>
  if (!data) return <p className="empty-state">Loading team…</p>
  const text = `${query} ${filter}`.trim().toLowerCase()
  const onLeaveIds = new Set((data.onLeaveToday || []).map(item => String(item.employee?._id)))
  const employees = (data.employees || []).filter(person => JSON.stringify(person).toLowerCase().includes(text))
  return <><div className="module-metrics"><div><span>Team members</span><strong>{data.employees?.length || 0}</strong><small>Employees assigned to you</small></div><div><span>On leave today</span><strong>{data.onLeaveToday?.length || 0}</strong><small>Approved leave requests</small></div></div><div className="card module-table"><div className="card-heading"><div><p className="eyebrow">DIRECT REPORTS</p><h2>Team directory</h2></div></div><input className="table-filter" placeholder="Search name, email, department, or employee ID" value={filter} onChange={event => setFilter(event.target.value)}/><div className="module-rows">{employees.map(person => { const leave = (data.onLeaveToday || []).find(item => String(item.employee?._id) === String(person._id)); return <div className="module-row" key={person._id}><div><strong>{person.firstName} {person.lastName} · {person.employeeCode}</strong><span>{person.email} · {person.designation || 'Employee'} · {person.department || 'General'}</span></div><span className={`table-status ${leave ? 'pending' : person.presentToday ? 'approved' : ''}`}>{leave ? `On leave · ${leave.leaveType}` : person.presentToday ? 'Present' : 'Not clocked in'}</span></div> })}{!employees.length && <p className="empty-state">No employees match this search.</p>}</div></div>{data.onLeaveToday?.length > 0 && <div className="card module-table"><div className="card-heading"><div><p className="eyebrow">APPROVED LEAVE</p><h2>Employees on leave today</h2></div></div><div className="module-rows">{data.onLeaveToday.map(item => <div className="module-row" key={item._id}><div><strong>{item.employee?.firstName} {item.employee?.lastName} · {item.leaveType}</strong><span>{new Date(item.startDate).toLocaleDateString()} – {new Date(item.endDate).toLocaleDateString()} · {item.reason}</span></div><span className="table-status approved">On leave</span></div>)}</div></div>}</>
}

function EmployeeActivity({ activity, runAction, busy, downloadDocument, readOnly = false }) {
  const { employee, account } = activity
  const section = (heading, rows, render) => <div className="card admin-activity-card"><div className="card-heading"><div><p className="eyebrow">EMPLOYEE RECORD</p><h2>{heading}</h2></div><span>{rows.length} records</span></div><div className="module-rows">{rows.length ? rows.map(render) : <p className="empty-state">No records yet.</p>}</div></div>
  const row = (id, title, detail, status) => <div className="module-row" key={id}><div><strong>{title}</strong><span>{detail}</span></div>{status && <span className="table-status">{status}</span>}</div>
  return <section className="employee-activity"><div className="card employee-record-heading"><div className="avatar large">{initials(`${employee.firstName} ${employee.lastName}`)}</div><div><p className="eyebrow">EMPLOYEE PROFILE</p><h2>{employee.firstName} {employee.lastName}</h2><p>{account?.email || employee.email} · {employee.employeeCode} · {employee.lifecycleStatus}</p><p>{employee.designation || 'Employee'} · {employee.department || 'General'} · {employee.branch || 'No office location'}</p></div></div><div className="admin-activity-grid">
    {section('Leave balances', activity.leaveBalances, item => row(item._id, leaveName(item.leaveType), `${Math.max(0, item.allocatedDays - item.usedDays)} available of ${item.allocatedDays} days · ${item.fiscalYear}`, `${item.usedDays} used`))}
    {section('Leave requests', activity.leaveRequests, item => row(item._id, `${leaveName(item.leaveType)} · ${item.totalDays} working day(s)`, `${new Date(item.startDate).toLocaleDateString()} – ${new Date(item.endDate).toLocaleDateString()} · ${item.reason || 'No reason supplied'}`, item.status))}
    {section('Attendance history', activity.attendance, item => row(item._id, new Date(item.workDate).toLocaleDateString(), `Clock in ${item.clockIn ? new Date(item.clockIn).toLocaleTimeString() : '—'} · Clock out ${item.clockOut ? new Date(item.clockOut).toLocaleTimeString() : '—'} · ${item.workMode || 'Work mode not set'}`, item.status))}
    {section('Documents', activity.documents, item => <div className="module-row" key={item._id}><div><strong>{item.fileName || item.documentType || item.category}</strong><span>{item.category} · {new Date(item.createdAt).toLocaleDateString()}{item.rejectionReason ? ` · ${item.rejectionReason}` : ''}</span></div><span className="table-status">{item.verificationStatus}</span>{item.fileName && <button className="outline-button" onClick={() => downloadDocument(item)}>Download</button>}{!readOnly && item.verificationStatus === 'PENDING' && <><button className="outline-button" disabled={busy} onClick={() => runAction(`/approvals/${item._id}`, { action: 'reject' }, 'Document rejected.', 'PATCH')}>Reject</button><button className="primary-button small" disabled={busy} onClick={() => runAction(`/approvals/${item._id}`, { action: 'approve' }, 'Document verified.', 'PATCH')}>Verify</button></>}</div>)}
    {section('Travel requests', activity.travelRequests, item => row(item._id, `${item.destination} · ${item.purpose}`, `${new Date(item.startDate).toLocaleDateString()} – ${new Date(item.endDate).toLocaleDateString()} · Advance requested ${Number(item.advanceRequested || 0).toLocaleString()}`, item.status))}
    {section('Expense reports', activity.expenses, item => row(item._id, `${item.currency} ${Number(item.totalAmount).toLocaleString()}`, `Submitted ${new Date(item.createdAt).toLocaleDateString()}`, item.status))}
    {section('Goals & performance', activity.goals, item => row(item._id, item.title, `${item.description || item.targetMetric || 'Goal'} · ${item.currentProgress || 0}% complete`, item.managerApprovalStatus))}
    {section('Policy acknowledgements', activity.policies, item => row(item._id, item.policy?.title || 'Policy', `Version ${item.policyVersion || item.policy?.version || '—'} · Signed ${new Date(item.signedAt).toLocaleDateString()}`, 'Acknowledged'))}
  </div></section>
}

function PageHero({ title, kicker, intro, action }) { return <div className="module-hero"><div><p className="eyebrow">TIΑ PEOPLE WORKSPACE</p><h1>{title}</h1><p>{intro}</p></div>{action}</div> }

function EmployeeActivityMore({ activity }) {
  const sections = [
    ['Community activity', activity.participations, item => `${item.initiative?.title || 'Initiative'} · ${item.hoursLogged || 0} volunteer hours · ${item.verificationStatus}`],
    ['Rewards & recognition', activity.wallet ? [activity.wallet] : [], item => `${item.currentBalance || 0} points · ${item.lifetimeEarned || 0} earned · ${item.lifetimeRedeemed || 0} redeemed`],
    ['Recognition history', activity.recognitions, item => `${item.sender?.firstName || 'Employee'} recognized ${item.recipient?.firstName || 'employee'} · ${item.pointsAwarded || 0} points · ${item.citation || ''}`],
    ['Support pledges', activity.donations, item => `${item.campaign?.title || 'Campaign'} · ${Number(item.pledgeAmount || 0).toLocaleString()} · ${item.deductionStatus}`],
    ['Account activity', activity.auditEntries, item => `${item.action} · ${item.resourceType || 'Account'} · ${new Date(item.createdAt).toLocaleString()}`]
  ]
  return <div className="admin-activity-grid">{sections.map(([title, rows, detail]) => <div className="card admin-activity-card" key={title}><div className="card-heading"><div><p className="eyebrow">EMPLOYEE RECORD</p><h2>{title}</h2></div><span>{rows.length} records</span></div><div className="module-rows">{rows.length ? rows.map(item => <div className="module-row" key={item._id}><div><strong>{title === 'Community activity' ? item.initiative?.title || 'Initiative' : title === 'Rewards & recognition' ? 'Reward wallet' : title === 'Recognition history' ? item.award?.title || 'Recognition' : title === 'Support pledges' ? item.campaign?.title || 'Support campaign' : item.action}</strong><span>{detail(item)}</span></div></div>) : <p className="empty-state">No records yet.</p>}</div></div>)}</div>
}

function renderRows({ active, data, runAction, setDialog, busy, downloadDocument, downloadPolicy }) {
  if (active === 'organization') return null
  if (active === 'policies' && Array.isArray(data)) return data.length ? data.map(item => <div className="module-row" key={item._id}><div><strong>{item.title} · v{item.version}</strong><span>{item.isMandatory ? 'Mandatory acknowledgement' : 'Company policy'} · Effective {item.effectiveDate ? new Date(item.effectiveDate).toLocaleDateString() : 'now'}</span></div>{item.fileName && <button className="outline-button" onClick={() => downloadPolicy(item)}>Download document</button>}</div>) : <p className="empty-state">No current policies have been published.</p>
  if (active === 'performance' && Array.isArray(data)) return data.map(item => <div className="module-row" key={item._id}><div><strong>{item.title}</strong><span>{item.description || item.targetMetric || 'Goal'} · {item.currentProgress || 0}% complete · {item.weightagePercent || 0}% weight · {String(item.managerApprovalStatus || 'PENDING').replaceAll('_', ' ')}</span></div><button className="outline-button" disabled={busy || item.managerApprovalStatus !== 'APPROVED'} onClick={() => { const currentProgress = Number(window.prompt('Set goal progress from 0 to 100:', item.currentProgress || 0)); if (Number.isFinite(currentProgress)) runAction(`/workspace/performance/${item._id}`, { currentProgress }, 'Goal progress updated.', 'PATCH') }}>Update progress</button></div>)
  if (active === 'requests' && Array.isArray(data)) return data.map(item => <div className="module-row" key={item.id}><div><strong>{item.title}</strong><span>{item.type} · {new Date(item.date).toLocaleDateString()} {item.reason ? `· ${item.reason}` : ''}</span></div><span className={`table-status ${String(item.status).toLowerCase()}`}>{item.status}</span>{item.type === 'Leave application' && item.status === 'PENDING' && <button className="outline-button" disabled={busy} onClick={() => runAction(`/requests/${item.id}/cancel`, {}, 'Request cancelled.', 'PATCH')}>Cancel</button>}</div>)
  if (active === 'documents' && Array.isArray(data)) return data.length ? data.map(item => <div className="module-row" key={item._id}><div><strong>{item.fileName || item.documentType || item.category}</strong><span>{item.fileName ? `${item.category} · Uploaded` : 'Letter request'} · {item.verificationStatus}</span></div><span className={`table-status ${String(item.verificationStatus).toLowerCase()}`}>{item.verificationStatus}</span>{item.fileName && <button className="outline-button" onClick={() => downloadDocument(item)}>Download</button>}</div>) : <p className="empty-state">No documents or requests yet.</p>
  if (active === 'rewards' && data?.catalog) return data.catalog.map(item => <div className="module-row" key={item._id}><div><strong>{item.itemName}</strong><span>{item.pointCost} points · {item.stockQuantity} in stock</span></div><button className="primary-button small" disabled={busy || item.stockQuantity < 1} onClick={() => runAction('/workspace/rewards', { action: 'redeem', catalogId: item._id }, 'Reward redeemed.')}>Redeem</button></div>)
  if (active === 'rewards' && Array.isArray(data)) return data.map(item => <div className="module-row" key={item._id}><div><strong>{item.award?.title || 'Recognition'}</strong><span>{item.citation || 'Colleague recognition'} · {item.pointsAwarded} points</span></div></div>)
  if (active === 'community' && data?.initiatives) return data.initiatives.map(item => {
    const joined = data.participations.find(join => String(join.initiative) === String(item._id))
    return <div className="module-row" key={item._id}><div><strong>{item.title}</strong><span>{item.description} · {item.category} · {joined?.hoursLogged || 0} volunteer hours</span></div>{joined ? <button className="outline-button" onClick={() => { const hours = Number(window.prompt('How many volunteer hours would you like to log?')); if (hours) runAction('/workspace/community', { action: 'hours', participationId: joined._id, hours }, 'Volunteer hours submitted for review.') }}>Log hours</button> : <button className="primary-button small" disabled={busy} onClick={() => runAction('/workspace/community', { action: 'join', initiativeId: item._id }, 'You joined this initiative.')}>Join</button>}</div>
  })
  if (active === 'travel' && data?.travelRequests) {
    const rows = [
      ...data.travelRequests.map(item => ({ id: item._id, title: `${item.destination} · ${item.purpose}`, detail: `${new Date(item.startDate).toLocaleDateString()} – ${new Date(item.endDate).toLocaleDateString()}`, status: item.status })),
      ...data.expenses.map(item => ({ id: item._id, title: 'Expense report', detail: `${item.currency} ${Number(item.totalAmount).toLocaleString()}`, status: item.status }))
    ]
    return rows.length ? rows.map(item => <div className="module-row" key={item.id}><div><strong>{item.title}</strong><span>{item.detail}</span></div><span className={`table-status ${String(item.status).toLowerCase()}`}>{item.status}</span></div>) : <p className="empty-state">No travel or expense requests yet.</p>
  }
  const list = active === 'support' ? data : active === 'requests' ? data : active === 'leave' ? data?.requests : data
  if (active === 'support' && Array.isArray(list)) return list.map(item => <div className="module-row" key={item._id}><div><strong>{item.title}</strong><span>{item.description} · ₹{Number(item.raisedAmount || 0).toLocaleString()} pledged of ₹{Number(item.targetAmount || 0).toLocaleString()}</span></div><button className="primary-button small" onClick={() => setDialog({ module: 'support', campaignId: item._id })}>Pledge</button></div>)
  if (!Array.isArray(list) || !list.length) return <p className="empty-state">Nothing here yet. Use the action above to get started.</p>
  return list.map(item => {
    const title = item.title || item.destination || item.documentType || item.employeeCode || item.leaveType || 'Activity'
    const detail = item.reason || item.purpose || item.description || item.category || item.status || (item.workDate && new Date(item.workDate).toLocaleDateString()) || ''
    const status = item.status || item.verificationStatus || item.managerApprovalStatus || (item.clockOut ? 'COMPLETE' : item.clockIn ? 'CLOCKED IN' : '')
    return <div className="module-row" key={item._id || item.id}><div><strong>{title}</strong><span>{detail}{item.totalDays ? ` · ${item.totalDays} working days` : ''}{item.startDate ? ` · ${new Date(item.startDate).toLocaleDateString()}` : ''}</span></div>{status && <span className={`table-status ${String(status).toLowerCase()}`}>{status}</span>}</div>
  })
}

function ActionDialog({ module: config, busy, onClose, onSubmit, data }) {
  const module = typeof config === 'string' ? config : config.module
  const [values, setValues] = useState(module === 'support' ? { action: 'donate', campaignId: config.campaignId, paymentMethod: 'ONE_TIME' } : {})
  const [file, setFile] = useState(null)
  const fields = module === 'requests' ? [['requestType', 'Request type', 'select', [['leave', 'Leave'], ['travel', 'Travel'], ['letter', 'Letter or document']]] , ...formFields.leave.slice(1)] : formFields[module] || []
  const current = values.requestType === 'travel' ? [...formFields.travel] : values.requestType === 'letter' ? formFields.documents : fields
  const submit = async event => {
    event.preventDefault()
    const hiddenAction = current.find(field => field[2] === 'hidden' && field[0] === 'action')?.[3]
    const body = { ...values, ...(hiddenAction ? { action: values.action || hiddenAction } : {}) }
    if (module === 'upload') {
      if (!file) return
      if (file.size > 3 * 1024 * 1024) { window.alert('Choose a file that is 3 MB or smaller.'); return }
      const reader = new FileReader()
      const dataUrl = await new Promise((resolve, reject) => { reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file) })
      body.fileName = file.name; body.mimeType = file.type || 'application/octet-stream'; body.fileData = String(dataUrl).split(',')[1]
    }
    onSubmit(body)
  }
  return <div className="action-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="action-dialog"><button className="dialog-close" onClick={onClose}><X size={18}/></button><p className="eyebrow">TIΑ PEOPLE</p><h2>{module === 'support' ? 'Make a pledge' : module === 'upload' ? 'Upload a document' : module === 'requests' ? 'Create a request' : ({ leave: 'Request leave', performance: 'Add a goal', rewards: 'Recognize a colleague', travel: 'Request business travel', 'travel-expense': 'Submit expense report', documents: 'Request a document' })[module]}</h2><form className="auth-form" onSubmit={submit}>{current.map(([name, label, type, options]) => {
    if (type === 'hidden') return <input key={name} type="hidden" value={values[name] || options || ''}/>
    if (type === 'file') return <label key={name}>{label}<input type="file" required accept=".pdf,.png,.jpg,.jpeg,.txt" onChange={event => setFile(event.target.files?.[0] || null)}/></label>
    if (type === 'select') return <label key={name}>{label}<select required value={values[name] || ''} onChange={e => setValues({ ...values, [name]: e.target.value })}><option value="" disabled>Select…</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
    if (type === 'textarea') return <label key={name}>{label}<textarea required value={values[name] || ''} rows="3" onChange={e => setValues({ ...values, [name]: e.target.value })}/></label>
    return <label key={name}>{label}<input required type={type} min={type === 'number' ? 0 : undefined} value={values[name] || ''} onChange={e => setValues({ ...values, [name]: e.target.value })}/></label>
  })}<div className="button-row"><button type="button" className="outline-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Submit'}</button></div></form></section></div>
}

function OrganizationNode({ node }) { return <div className="org-tree"><div className="org-node"><strong>{node.name}</strong><span>{node.title}</span></div>{node.children?.map(child => <OrganizationNode key={child.name} node={child}/>)}</div> }

createRoot(document.getElementById('root')).render(<App />)
