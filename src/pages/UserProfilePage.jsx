import { useState, useEffect, useRef } from 'react'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { User, Users, Mail, Building2, Shield, Key, Bell, BellOff, Trash2, AlertTriangle, Sun, Moon, Monitor, EyeOff, Briefcase, Palette, Camera, MapPin, Download, Table, FileText, Package, Database, CreditCard, TrendingUp, DollarSign, Lock } from 'lucide-react'
import {
  exportBurndownCSV,
  exportExpensesCSV,
  exportSavingsCSV,
  exportScenariosCSV,
  exportTransactionsCSV,
  exportIncomeCSV,
  exportCreditCardsCSV,
  exportInvestmentsCSV,
  exportAllData,
  exportSummaryJSON,
  exportFullBackupJSON,
} from '../utils/export'
import { Link } from 'react-router-dom'
import { validateAvatarFile, validateEmail } from '../utils/validation'
import { useAuth } from '../hooks/useAuth'
import { useNotificationsContext } from '../context/NotificationsContext'
import { useTheme } from '../context/ThemeContext'
import { useHiddenMode } from '../context/HiddenModeContext'
import { PROFILE_COLORS } from '../components/profile/ProfileBubble'
import MfaSetup from '../components/auth/MfaSetup'
import AlertSettings from '../components/notifications/AlertSettings'
import PropertyLocationSettings from '../components/settings/PropertyLocationSettings'
import JobsPanel from '../components/finances/JobsPanel'

import { useToast } from '../context/ToastContext'
import { API_BASE, authHeaders, safeJson } from '../utils/apiClient'
import { compressImage } from '../utils/imageUtils'

const COLOR_KEYS = Object.keys(PROFILE_COLORS)

const SNOOZE_OPTIONS = [
  { label: '1 hour', ms: 60 * 60 * 1000 },
  { label: '1 day', ms: 24 * 60 * 60 * 1000 },
  { label: '1 week', ms: 7 * 24 * 60 * 60 * 1000 },
]

const NAV_GROUPS = [
  {
    label: 'ACCOUNT',
    items: [
      { id: 'profile', label: 'Profile', icon: User },
      { id: 'account', label: 'Security', icon: Shield },
      { id: 'appearance', label: 'Appearance', icon: Palette },
      { id: 'notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    label: 'HOUSEHOLD',
    items: [
      { id: 'properties', label: 'Properties', icon: MapPin },
      { id: 'jobs', label: 'Job History', icon: Briefcase },
      { id: 'people', label: 'People', icon: Users },
      { id: 'data', label: 'Data', icon: Download },
    ],
  },
]

const NAV_ITEMS = NAV_GROUPS.flatMap(g => g.items)

export default function UserProfilePage({ user: userProp, updateProfile, jobs = [], onJobsChange, people = [], allTransactions = [], transactionOverrides = {}, properties = [], onPropertiesChange, exportData }) {
  useDocumentTitle('Settings')
  const { user: authUser, logout, deleteAccount, forgotPassword } = useAuth()
  const user = userProp || authUser
  const [activeSection, setActiveSection] = useState('profile')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteError, setDeleteError] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const { preferences, onPreferencesChange, updatePreferences, updateThreshold, snooze, unsnooze } = useNotificationsContext()
  const { theme, setTheme } = useTheme()
  const { hidden, toggleHidden } = useHiddenMode()
  const [mfaEnabled, setMfaEnabled] = useState(user?.mfaEnabled || false)
  const [passwordResetSent, setPasswordResetSent] = useState(false)
  const [passwordResetLoading, setPasswordResetLoading] = useState(false)
  const isMuted = preferences.mutedUntil && new Date(preferences.mutedUntil) > new Date()

  // Profile state
  const [firstName, setFirstName] = useState(user?.firstName || '')
  const [lastName, setLastName] = useState(user?.lastName || '')
  const [selectedColor, setSelectedColor] = useState(user?.profileColor || 'blue')
  const [avatarDataUrl, setAvatarDataUrl] = useState(user?.avatarDataUrl || null)
  const [org, setOrg] = useState(null)
  const [orgName, setOrgName] = useState('')
  const [orgNameSaving, setOrgNameSaving] = useState(false)
  const [orgNameError, setOrgNameError] = useState(null)
  const [orgNameSuccess, setOrgNameSuccess] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState(null)
  const [profileSuccess, setProfileSuccess] = useState(false)
  const toast = useToast()
  const fileInputRef = useRef(null)
  const isScrollingProgrammatically = useRef(false)
  const scrollTimeoutRef = useRef(null)

  // Household / People state
  const [invites, setInvites] = useState([])
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteSending, setInviteSending] = useState(false)
  const [inviteError, setInviteError] = useState(null)
  const [copied, setCopied] = useState(false)
  const [regenerating, setRegenerating] = useState(false)

  useEffect(() => {
    function handleScroll() {
      if (isScrollingProgrammatically.current) return
      const ids = NAV_ITEMS
        .filter(item => (item.id !== 'jobs' || onJobsChange) && (item.id !== 'properties' || onPropertiesChange) && (item.id !== 'people' || user?.orgId))
        .map(item => item.id)
      let active = ids[0]
      for (const id of ids) {
        const el = document.getElementById(`section-${id}`)
        if (!el) continue
        const { top } = el.getBoundingClientRect()
        if (top <= 120) active = id
      }
      setActiveSection(active)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      clearTimeout(scrollTimeoutRef.current)
    }
  }, [onJobsChange, onPropertiesChange, user?.orgId])

  useEffect(() => {
    if (!user?.orgId) return
    fetch(`${API_BASE}/api/org`, { headers: authHeaders() })
      .then(async r => {
        if (!r.ok) return null
        const text = await r.text()
        try { return JSON.parse(text) } catch { return null }
      })
      .then(data => { if (data) { setOrg(data); setOrgName(data.name || '') } })
      .catch(err => console.warn('Failed to fetch org details:', err.message))
  }, [user?.orgId])

  // Fetch pending invites (owner only)
  useEffect(() => {
    if (user?.orgRole !== 'owner' || !user?.orgId) return
    fetch(`${API_BASE}/api/org/invites`, { headers: authHeaders() })
      .then(async r => r.ok ? safeJson(r) : null)
      .then(data => { if (data) setInvites(data.invites || []) })
      .catch(() => {})
  }, [user?.orgRole, user?.orgId])

  function fetchInvites() {
    if (user?.orgRole !== 'owner') return
    fetch(`${API_BASE}/api/org/invites`, { headers: authHeaders() })
      .then(async r => r.ok ? safeJson(r) : null)
      .then(data => { if (data) setInvites(data.invites || []) })
      .catch(() => {})
  }

  function handleCopyCode() {
    if (org?.joinCode) {
      navigator.clipboard.writeText(org.joinCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      toast.success('Copied!', 'Join code copied to clipboard.')
    }
  }

  async function handleRegenerateCode() {
    setRegenerating(true)
    try {
      const res = await fetch(`${API_BASE}/api/org/regenerate-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
      })
      if (!res.ok) {
        const errData = await safeJson(res).catch(() => ({}))
        throw new Error(errData.error || 'Failed to regenerate code')
      }
      const data = await safeJson(res)
      setOrg(prev => ({ ...prev, joinCode: data.joinCode }))
    } catch (e) {
      toast.error('Error', e.message)
    }
    setRegenerating(false)
  }

  async function handleSendInvite(e) {
    e.preventDefault()
    setInviteError(null)
    const emailErr = validateEmail(inviteEmail)
    if (emailErr) { setInviteError(emailErr); return }
    setInviteSending(true)
    try {
      const res = await fetch(`${API_BASE}/api/org/invites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ email: inviteEmail.trim() }),
      })
      const data = await safeJson(res)
      if (!res.ok) throw new Error(data.error || 'Failed to send invite')
      setInviteEmail('')
      toast.success('Invite sent!', `Invitation sent to ${inviteEmail.trim()}`)
      fetchInvites()
    } catch (e) {
      setInviteError(e.message)
    }
    setInviteSending(false)
  }

  async function handleRemoveMember(userId) {
    try {
      const res = await fetch(`${API_BASE}/api/org/members/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      })
      const data = await safeJson(res)
      if (!res.ok) throw new Error(data.error || 'Failed to remove member')
      setOrg(prev => ({ ...prev, members: prev.members.filter(m => m.userId !== userId) }))
      toast.success('Removed', 'Member has been removed from the household.')
    } catch (e) {
      toast.error('Error', e.message)
    }
  }

  async function handleRevokeInvite(inviteId) {
    try {
      const res = await fetch(`${API_BASE}/api/org/invites/${inviteId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      })
      if (!res.ok) {
        const data = await safeJson(res)
        throw new Error(data.error || 'Failed to revoke')
      }
      setInvites(prev => prev.filter(inv => inv.inviteId !== inviteId))
      toast.success('Revoked', 'Invite has been revoked.')
    } catch (e) {
      toast.error('Error', e.message)
    }
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setProfileError(null)
    const fileErr = validateAvatarFile(file)
    if (fileErr) {
      setProfileError(fileErr)
      return
    }
    try {
      const compressed = await compressImage(file)
      setAvatarDataUrl(compressed)
    } catch {
      setProfileError('Failed to process image. Please try a different file.')
    }
  }

  async function handleProfileSave() {
    if (!updateProfile) return
    setProfileSaving(true)
    setProfileError(null)
    setProfileSuccess(false)
    const result = await updateProfile({ profileColor: selectedColor, avatarDataUrl, firstName: firstName.trim() || null, lastName: lastName.trim() || null })
    setProfileSaving(false)
    if (result?.ok === false) {
      setProfileError(result.error || 'Failed to save profile')
    } else {
      setProfileSuccess(true)
      setTimeout(() => setProfileSuccess(false), 3000)
    }
  }

  async function handleOrgNameSave() {
    const trimmed = orgName.trim()
    if (!trimmed) { setOrgNameError('Organization name is required'); return }
    setOrgNameSaving(true)
    setOrgNameError(null)
    setOrgNameSuccess(false)
    try {
      const res = await fetch(`${API_BASE}/api/org`, {
        method: 'PATCH',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      })
      const data = await res.json()
      if (!res.ok) {
        setOrgNameError(data.error || 'Failed to update organization name')
      } else {
        setOrg(prev => ({ ...prev, name: data.name }))
        setOrgNameSuccess(true)
        setTimeout(() => setOrgNameSuccess(false), 3000)
      }
    } catch {
      setOrgNameError('Failed to update organization name')
    } finally {
      setOrgNameSaving(false)
    }
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p style={{ color: 'var(--text-muted)' }}>Loading...</p>
      </div>
    )
  }

  const initials = firstName ? firstName[0].toUpperCase() : user?.email ? user.email[0].toUpperCase() : '?'
  const ringColor = PROFILE_COLORS[selectedColor]
  const isOwner = user?.orgRole === 'owner'
  const pendingInvites = invites.filter(inv => inv.status === 'pending' && !inv.expired)

  const sectionRefs = {}

  return (
    <div className="min-h-screen py-6 sm:py-10" style={{ background: 'var(--bg-page)' }}>
      <div className="max-w-5xl mx-auto px-4">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar nav */}
          <nav className="lg:w-56 flex-shrink-0">
            <div className="lg:sticky lg:top-16">
              <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0">
                {NAV_GROUPS.map(group => {
                  const visibleItems = group.items.filter(item =>
                    (item.id !== 'jobs' || onJobsChange) &&
                    (item.id !== 'properties' || onPropertiesChange) &&
                    (item.id !== 'people' || user?.orgId)
                  )
                  if (visibleItems.length === 0) return null
                  return (
                    <div key={group.label}>
                      <div
                        className="hidden lg:block text-[10px] font-semibold uppercase tracking-wider px-3 pt-4 pb-1.5"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {group.label}
                      </div>
                      <ul className="flex lg:flex-col gap-1">
                        {visibleItems.map(item => {
                          const Icon = item.icon
                          const isActive = activeSection === item.id
                          return (
                            <li key={item.id}>
                              <button
                                onClick={() => {
                                  setActiveSection(item.id)
                                  isScrollingProgrammatically.current = true
                                  document.getElementById(`section-${item.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                                  clearTimeout(scrollTimeoutRef.current)
                                  scrollTimeoutRef.current = setTimeout(() => {
                                    isScrollingProgrammatically.current = false
                                  }, 1000)
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap"
                                style={isActive
                                  ? { background: 'var(--bg-card)', color: 'var(--text-primary)', boxShadow: '0 1px 2px 0 rgba(0,0,0,0.05)', borderLeft: '2px solid var(--accent-blue, #3b82f6)' }
                                  : { color: 'var(--text-muted)', borderLeft: '2px solid transparent' }
                                }
                              >
                                <Icon className="w-4 h-4 flex-shrink-0" />
                                {item.label}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )
                })}
              </div>
            </div>
          </nav>

          {/* Main content */}
          <div className="flex-1 min-w-0 space-y-14">

            {/* ── Profile ── */}
            <section id="section-profile">
              <h2 className="text-xl font-semibold pt-2 pb-2 mb-6" style={{ color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle, #d1d5db)' }}>
                Profile
              </h2>

              <div className="flex flex-col sm:flex-row gap-6">
                {/* Avatar column */}
                <div className="flex flex-col items-center gap-3 sm:w-48 flex-shrink-0">
                  <div
                    style={{
                      width: 96,
                      height: 96,
                      borderRadius: '50%',
                      border: `3px solid ${ringColor}`,
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: ringColor + '22',
                      flexShrink: 0,
                    }}
                  >
                    {avatarDataUrl ? (
                      <img src={avatarDataUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span style={{ fontSize: 36, fontWeight: 700, color: ringColor }}>{initials}</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs px-3 py-1.5 rounded-md border transition-colors font-medium"
                      style={{ borderColor: 'var(--border-default, #d1d5db)', color: 'var(--text-secondary)', background: 'var(--bg-input, #fff)' }}
                    >
                      <Camera className="w-3 h-3 inline mr-1" />
                      {avatarDataUrl ? 'Change' : 'Upload'}
                    </button>
                    {avatarDataUrl && (
                      <button
                        onClick={() => setAvatarDataUrl(null)}
                        className="text-xs px-3 py-1.5 rounded-md border transition-colors"
                        style={{ borderColor: 'var(--border-default, #d1d5db)', color: '#ef4444' }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                </div>

                {/* Info column */}
                <div className="flex-1 space-y-4">
                  {/* First / Last Name */}
                  <div className="flex gap-3">
                    <div className="flex-1">
                      <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-muted)' }}>First name</label>
                      <input
                        type="text"
                        value={firstName}
                        onChange={e => setFirstName(e.target.value)}
                        placeholder="First name"
                        maxLength={50}
                        className="w-full px-3 py-2 rounded-md text-sm"
                        style={{ color: 'var(--text-primary)', background: 'var(--bg-input, #f3f4f6)', border: '1px solid var(--border-subtle, #e5e7eb)' }}
                      />
                    </div>
                    <div className="flex-1">
                      <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-muted)' }}>Last name</label>
                      <input
                        type="text"
                        value={lastName}
                        onChange={e => setLastName(e.target.value)}
                        placeholder="Last name"
                        maxLength={50}
                        className="w-full px-3 py-2 rounded-md text-sm"
                        style={{ color: 'var(--text-primary)', background: 'var(--bg-input, #f3f4f6)', border: '1px solid var(--border-subtle, #e5e7eb)' }}
                      />
                    </div>
                  </div>

                  {/* Email (locked) */}
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-muted)' }}>Email</label>
                    <div className="relative">
                      <input
                        type="email"
                        value={user.email}
                        disabled
                        className="w-full px-3 py-2 pr-9 rounded-md text-sm cursor-not-allowed opacity-60"
                        style={{ color: 'var(--text-primary)', background: 'var(--bg-input, #f3f4f6)', border: '1px solid var(--border-subtle, #e5e7eb)' }}
                      />
                      <Lock size={14} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                    </div>
                  </div>

                  {/* Organization */}
                  {(org || user.organizationId) && (
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-muted)' }}>Organization</label>
                      {user.orgRole === 'owner' ? (
                        <div className="flex gap-2 items-start">
                          <div className="flex-1">
                            <input
                              type="text"
                              value={orgName}
                              onChange={e => setOrgName(e.target.value)}
                              placeholder="Organization name"
                              maxLength={100}
                              className="w-full px-3 py-2 rounded-md text-sm"
                              style={{ color: 'var(--text-primary)', background: 'var(--bg-input, #f3f4f6)', border: '1px solid var(--border-subtle, #e5e7eb)' }}
                            />
                          </div>
                          <button
                            onClick={handleOrgNameSave}
                            disabled={orgNameSaving || orgName.trim() === (org?.name || '')}
                            className="px-3 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-40"
                            style={{ background: 'var(--accent)', color: '#fff' }}
                          >
                            {orgNameSaving ? 'Saving…' : 'Save'}
                          </button>
                          <span
                            className="text-[11px] font-semibold px-2 py-2.5 rounded-full capitalize"
                            style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6' }}
                          >
                            {user.orgRole}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between px-3 py-2 rounded-md text-sm" style={{ background: 'var(--bg-input, #f3f4f6)', border: '1px solid var(--border-subtle, #e5e7eb)' }}>
                          <span style={{ color: 'var(--text-primary)' }}>{org?.name || user.organizationName || user.organizationId}</span>
                          {user.orgRole && (
                            <span
                              className="text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize"
                              style={{ background: 'rgba(156,163,175,0.15)', color: '#9ca3af' }}
                            >
                              {user.orgRole}
                            </span>
                          )}
                        </div>
                      )}
                      {orgNameError && <p className="text-xs mt-1" style={{ color: 'var(--danger, #ef4444)' }}>{orgNameError}</p>}
                      {orgNameSuccess && <p className="text-xs mt-1" style={{ color: 'var(--success, #22c55e)' }}>Organization name updated</p>}
                    </div>
                  )}

                  {/* Outline color */}
                  <div>
                    <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-muted)' }}>Profile color</label>
                    <div className="flex gap-2.5">
                      {COLOR_KEYS.map(key => {
                        const hex = PROFILE_COLORS[key]
                        const isSelected = selectedColor === key
                        return (
                          <button
                            key={key}
                            onClick={() => setSelectedColor(key)}
                            title={key}
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              background: hex,
                              border: isSelected ? '2px solid var(--text-primary, #111)' : '2px solid transparent',
                              outline: isSelected ? `2px solid ${hex}` : 'none',
                              outlineOffset: 1,
                              cursor: 'pointer',
                              transition: 'transform 0.1s',
                              transform: isSelected ? 'scale(1.15)' : 'scale(1)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {isSelected && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Profile save */}
                  {profileError && (
                    <div className="text-xs px-3 py-2 rounded-md" style={{ background: 'rgba(248,113,113,0.1)', color: '#ef4444' }}>
                      {profileError}
                    </div>
                  )}
                  {profileSuccess && (
                    <div className="text-xs px-3 py-2 rounded-md" style={{ background: 'rgba(16,185,129,0.1)', color: '#10b981' }}>
                      Profile updated successfully.
                    </div>
                  )}
                  {updateProfile && (
                    <div className="pt-2" style={{ borderTop: '1px solid var(--border-subtle, #e5e7eb)' }}>
                      <button
                        onClick={handleProfileSave}
                        disabled={profileSaving}
                        className="px-4 py-2 rounded-md text-sm font-medium text-white transition-opacity"
                        style={{
                          background: '#2da44e',
                          opacity: profileSaving ? 0.6 : 1,
                          cursor: profileSaving ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {profileSaving ? 'Saving...' : 'Update profile'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* ── Security ── */}
            <section id="section-account">
              <h2 className="text-xl font-semibold pt-2 pb-2 mb-6" style={{ color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle, #d1d5db)' }}>
                Security
              </h2>

              <div className="space-y-4">
                <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid var(--border-subtle, #e5e7eb)' }}>
                  <div>
                    <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Password</div>
                    <div className="text-sm" style={{ color: 'var(--text-muted)' }}>Update your account password</div>
                  </div>
                  <button
                    onClick={async () => {
                      if (!user?.email || passwordResetLoading) return
                      setPasswordResetLoading(true)
                      const result = await forgotPassword(user.email)
                      setPasswordResetLoading(false)
                      if (result) setPasswordResetSent(true)
                    }}
                    disabled={passwordResetLoading || passwordResetSent}
                    className="px-3 py-1.5 text-sm rounded-md border font-medium transition-colors"
                    style={{
                      borderColor: 'var(--border-default, #d1d5db)',
                      color: passwordResetSent ? 'var(--accent-emerald, #10b981)' : 'var(--text-secondary)',
                      opacity: passwordResetLoading ? 0.6 : 1,
                    }}
                  >
                    {passwordResetLoading ? 'Sending...' : passwordResetSent ? 'Reset email sent' : 'Reset password'}
                  </button>
                </div>

                <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid var(--border-subtle, #e5e7eb)' }}>
                  <div>
                    <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Two-factor authentication</div>
                    <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                      {user.mfaEnabled ? (
                        <span className="inline-flex items-center gap-1" style={{ color: 'var(--accent-emerald)' }}>
                          <Shield className="w-3 h-3" /> Enabled
                        </span>
                      ) : 'Not enabled'}
                    </div>
                  </div>
                  <div className="flex-shrink-0">
                    <MfaSetup mfaEnabled={mfaEnabled} onMfaChange={setMfaEnabled} />
                  </div>
                </div>

                <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid var(--border-subtle, #e5e7eb)' }}>
                  <div>
                    <div className="text-sm font-medium flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <EyeOff className="w-4 h-4" /> Hidden mode
                    </div>
                    <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                      Blur financial numbers for screen sharing
                    </div>
                  </div>
                  <button
                    onClick={toggleHidden}
                    className="relative w-10 h-5 rounded-full transition-colors flex-shrink-0"
                    style={{ background: hidden ? '#10b981' : '#d1d5db' }}
                  >
                    <span
                      className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform shadow-sm"
                      style={{ left: hidden ? 22 : 2 }}
                    />
                  </button>
                </div>

                {hidden && (
                  <p className="text-xs" style={{ color: 'var(--accent-emerald)' }}>
                    Hidden mode is active — all financial figures are blurred.
                  </p>
                )}
              </div>
            </section>

            {/* ── Appearance ── */}
            <section id="section-appearance">
              <h2 className="text-xl font-semibold pt-2 pb-2 mb-6" style={{ color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle, #d1d5db)' }}>
                Appearance
              </h2>

              <div>
                <label className="block text-sm font-medium mb-3" style={{ color: 'var(--text-secondary)' }}>Theme preference</label>
                <div className="flex gap-3">
                  {[
                    { value: 'light', label: 'Light', Icon: Sun },
                    { value: 'dark', label: 'Dark', Icon: Moon },
                    { value: 'system', label: 'System', Icon: Monitor },
                  ].map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => setTheme(opt.value)}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-md border transition-colors"
                      style={theme === opt.value
                        ? { borderColor: 'var(--accent-blue, #3b82f6)', background: 'rgba(59,130,246,0.08)', color: 'var(--accent-blue)' }
                        : { borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }
                      }
                    >
                      <opt.Icon className="w-4 h-4" />
                      <span className="text-sm font-medium">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* ── Notifications ── */}
            <section id="section-notifications">
              <h2 className="text-xl font-semibold pt-2 pb-2 mb-6" style={{ color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle, #d1d5db)' }}>
                Notifications
              </h2>

              <div className="space-y-5">
                <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid var(--border-subtle, #e5e7eb)' }}>
                  <div>
                    <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Enable notifications</div>
                    <div className="text-sm" style={{ color: 'var(--text-muted)' }}>Receive alerts about runway, benefits, and balance milestones</div>
                  </div>
                  <button
                    onClick={() => updatePreferences({ enabled: !preferences.enabled })}
                    className="relative w-10 h-5 rounded-full transition-colors flex-shrink-0"
                    style={{ background: preferences.enabled ? '#10b981' : '#d1d5db' }}
                  >
                    <span
                      className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform shadow-sm"
                      style={{ left: preferences.enabled ? 22 : 2 }}
                    />
                  </button>
                </div>

                {preferences.enabled && (
                  <>
                    {/* Thresholds */}
                    <div>
                      <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--text-primary)' }}>Alert thresholds</h3>
                      <div className="space-y-3">
                        {[
                          { label: 'Critical runway', unit: 'months', key: 'runwayCritical', min: 1, max: 12, fallback: 3 },
                          { label: 'Warning runway', unit: 'months', key: 'runwayWarning', min: 1, max: 24, fallback: 6 },
                          { label: 'Benefit expiry warning', unit: 'days', key: 'benefitEndDays', min: 7, max: 90, fallback: 30 },
                        ].map(t => (
                          <div key={t.key} className="flex items-center justify-between py-2" style={{ borderBottom: '1px solid var(--border-subtle, #e5e7eb)' }}>
                            <div>
                              <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{t.label}</span>
                              <span className="text-xs ml-1" style={{ color: 'var(--text-muted)' }}>({t.unit})</span>
                            </div>
                            <input
                              type="number"
                              min={t.min}
                              max={t.max}
                              value={preferences.thresholds[t.key]}
                              onChange={e => updateThreshold(t.key, Number(e.target.value) || t.fallback)}
                              className="w-16 text-sm text-right px-2 py-1 rounded-md border focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              style={{ borderColor: 'var(--border-default)', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Snooze */}
                    <div>
                      <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--text-primary)' }}>Snooze</h3>
                      {isMuted ? (
                        <div className="flex items-center gap-3 px-4 py-3 rounded-md border" style={{ borderColor: 'var(--border-default)', background: 'var(--bg-hover)' }}>
                          <BellOff className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
                          <span className="text-sm flex-1" style={{ color: 'var(--text-secondary)' }}>
                            Muted until {new Date(preferences.mutedUntil).toLocaleString()}
                          </span>
                          <button
                            onClick={unsnooze}
                            className="text-sm px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                          >
                            Unmute
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          {SNOOZE_OPTIONS.map(opt => (
                            <button
                              key={opt.label}
                              onClick={() => snooze(opt.ms)}
                              className="text-sm px-3 py-1.5 rounded-md border transition-colors"
                              style={{ borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Push alerts */}
                    <div>
                      <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--text-primary)' }}>Push alerts & spending limits</h3>
                      <AlertSettings
                        preferences={preferences}
                        onPreferencesChange={onPreferencesChange}
                      />
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* ── Household section divider ── */}
            {(onPropertiesChange || onJobsChange || exportData) && (
              <div className="flex items-center gap-3 pt-4">
                <div className="flex-1 h-px" style={{ background: 'var(--border-subtle, #e5e7eb)' }} />
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Household</span>
                <div className="flex-1 h-px" style={{ background: 'var(--border-subtle, #e5e7eb)' }} />
              </div>
            )}

            {/* ── Properties ── */}
            {onPropertiesChange && (
              <section id="section-properties">
                <h2 className="text-xl font-semibold pb-2 mb-6" style={{ color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle, #d1d5db)' }}>
                  Property Locations
                </h2>
                <PropertyLocationSettings properties={properties} onChange={onPropertiesChange} />
              </section>
            )}

            {/* ── Job History ── */}
            {onJobsChange && (
              <section id="section-jobs">
                <h2 className="text-xl font-semibold pt-2 pb-2 mb-6" style={{ color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle, #d1d5db)' }}>
                  Job History
                </h2>
                <JobsPanel
                  jobs={jobs}
                  onChange={onJobsChange}
                  people={people}
                  allTransactions={allTransactions}
                  transactionOverrides={transactionOverrides}
                />
              </section>
            )}

            {/* ── People (Household) ── */}
            {user?.orgId && org && (
              <section id="section-people">
                <h2 className="text-xl font-semibold pt-2 pb-2 mb-6" style={{ color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle, #d1d5db)' }}>
                  People ({org.members?.length || 0})
                </h2>

                <div className="space-y-6">
                  {/* Members list */}
                  <div className="space-y-2">
                    {(org.members || []).map(m => (
                      <div
                        key={m.userId}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg"
                        style={{ background: 'var(--bg-input)' }}
                      >
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                          style={{ background: m.role === 'owner' ? 'var(--accent-blue)' : 'var(--accent-purple, #8b5cf6)' }}
                        >
                          {(m.email || m.userId).charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                            {m.email || m.userId}
                            {m.userId === user?.userId && (
                              <span className="text-xs ml-1.5" style={{ color: 'var(--text-muted)' }}>(you)</span>
                            )}
                          </div>
                        </div>
                        <span
                          className="text-[10px] uppercase tracking-wide font-semibold px-2 py-0.5 rounded"
                          style={{
                            background: m.role === 'owner' ? 'rgba(59,130,246,0.1)' : 'rgba(139,92,246,0.1)',
                            color: m.role === 'owner' ? 'var(--accent-blue)' : 'var(--accent-purple, #8b5cf6)',
                          }}
                        >
                          {m.role}
                        </span>
                        {isOwner && m.userId !== user?.userId && m.role !== 'owner' && (
                          <button
                            onClick={() => handleRemoveMember(m.userId)}
                            className="text-[10px] uppercase tracking-wide font-medium px-1.5 py-0.5 rounded hover:opacity-80"
                            style={{ background: 'rgba(248,113,113,0.1)', color: 'var(--accent-red)' }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Join Code (owner only) */}
                  {isOwner && org.joinCode && (
                    <div>
                      <div className="text-xs font-medium uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-muted)' }}>
                        Join Code
                      </div>
                      <div className="flex items-center gap-2">
                        <code
                          className="text-lg font-mono tracking-[0.3em] px-3 py-1.5 rounded-lg border"
                          style={{ background: 'var(--bg-input)', borderColor: 'var(--border-default)', color: 'var(--text-primary)' }}
                        >
                          {org.joinCode}
                        </code>
                        <button
                          onClick={handleCopyCode}
                          className="text-xs px-2.5 py-1.5 rounded-lg border transition-colors"
                          style={{ borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
                        >
                          {copied ? 'Copied!' : 'Copy'}
                        </button>
                        <button
                          onClick={handleRegenerateCode}
                          disabled={regenerating}
                          className="text-xs px-2.5 py-1.5 rounded-lg border transition-colors"
                          style={{ borderColor: 'var(--border-default)', color: 'var(--text-muted)', opacity: regenerating ? 0.5 : 1 }}
                        >
                          {regenerating ? '...' : 'Regenerate'}
                        </button>
                      </div>
                      <p className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
                        Share this code with household members so they can join
                      </p>
                    </div>
                  )}

                  {/* Invite Members (owner only) */}
                  {isOwner && (
                    <div>
                      <div className="text-xs font-medium uppercase tracking-wide mb-2" style={{ color: 'var(--text-muted)' }}>
                        Invite Members
                      </div>
                      <form onSubmit={handleSendInvite} className="flex gap-2 mb-3">
                        <input
                          type="email"
                          value={inviteEmail}
                          onChange={e => setInviteEmail(e.target.value)}
                          placeholder="Enter email address"
                          required
                          className="flex-1 rounded-lg border px-3 py-2 text-sm outline-none"
                          style={{ background: 'var(--bg-input)', borderColor: 'var(--border-default)', color: 'var(--text-primary)' }}
                        />
                        <button
                          type="submit"
                          disabled={inviteSending}
                          className="px-3 py-2 text-xs rounded-lg font-medium whitespace-nowrap"
                          style={{ background: 'var(--accent-blue)', color: '#fff', opacity: inviteSending ? 0.6 : 1 }}
                        >
                          {inviteSending ? 'Sending...' : 'Send Invite'}
                        </button>
                      </form>

                      {inviteError && (
                        <p className="text-xs rounded-lg px-3 py-2 mb-3"
                          style={{ background: 'rgba(248,113,113,0.1)', color: 'var(--accent-red)', border: '1px solid rgba(248,113,113,0.2)' }}
                        >
                          {inviteError}
                        </p>
                      )}

                      <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
                        Invited users will receive an email with a link to sign up. They must set up phone-based 2FA during registration.
                      </p>

                      {/* Pending Invites */}
                      {pendingInvites.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                            Pending Invites ({pendingInvites.length})
                          </div>
                          {pendingInvites.map(inv => (
                            <div
                              key={inv.inviteId}
                              className="flex items-center gap-3 px-3 py-2 rounded-lg"
                              style={{ background: 'var(--bg-input)' }}
                            >
                              <div
                                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                                style={{ background: 'var(--accent-amber, #f59e0b)' }}
                              >
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                                  <polyline points="22,6 12,13 2,6" />
                                </svg>
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>{inv.email}</div>
                                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  Expires {new Date(inv.expiresAt).toLocaleDateString()}
                                </div>
                              </div>
                              <button
                                onClick={() => handleRevokeInvite(inv.inviteId)}
                                className="text-[10px] uppercase tracking-wide font-medium px-1.5 py-0.5 rounded hover:opacity-80"
                                style={{ background: 'rgba(248,113,113,0.1)', color: 'var(--accent-red)' }}
                              >
                                Revoke
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* ── Data ── */}
            {exportData && (
              <section id="section-data">
                <h2 className="text-xl font-semibold pt-2 pb-2 mb-6" style={{ color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle, #d1d5db)' }}>
                  Data Management
                </h2>
                <div className="space-y-3">
                  <p className="text-sm mb-4" style={{ color: 'var(--text-muted)' }}>
                    Export your financial data in various formats for offline use or analysis.
                  </p>
                  {[
                    { label: 'Burndown Timeline CSV', icon: Table, onClick: () => exportBurndownCSV(exportData.burndown), disabled: !exportData.burndown?.timeline?.length },
                    { label: 'Expenses CSV', icon: Table, onClick: () => exportExpensesCSV(exportData.expenses), disabled: !exportData.expenses?.length },
                    { label: 'Savings Accounts CSV', icon: Table, onClick: () => exportSavingsCSV(exportData.savingsAccounts), disabled: !exportData.savingsAccounts?.length },
                    { label: 'Scenarios CSV', icon: Table, onClick: () => exportScenariosCSV(exportData.scenarios, exportData.scenarioResults), disabled: !exportData.scenarios?.length },
                    { label: 'Credit Cards CSV', icon: CreditCard, onClick: () => exportCreditCardsCSV(exportData.creditCards), disabled: !exportData.creditCards?.length },
                    { label: 'Income Sources CSV', icon: DollarSign, onClick: () => exportIncomeCSV(exportData.monthlyIncome), disabled: !exportData.monthlyIncome?.length },
                    { label: 'Investments CSV', icon: TrendingUp, onClick: () => exportInvestmentsCSV(exportData.investments), disabled: !exportData.investments?.length },
                    { label: 'Transactions CSV', icon: Table, onClick: () => exportTransactionsCSV(exportData.transactions), disabled: !exportData.transactions?.length },
                  ].map(({ label, icon: Icon, onClick, disabled }) => (
                    <div key={label} className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid var(--border-subtle, #e5e7eb)' }}>
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                        <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{label}</span>
                      </div>
                      <button
                        onClick={() => { try { onClick() } catch (e) { alert(`Export failed: ${e.message}`) } }}
                        disabled={disabled}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md border font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ borderColor: 'var(--border-default, #d1d5db)', color: 'var(--text-secondary)', background: 'var(--bg-input, #fff)' }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export
                      </button>
                    </div>
                  ))}
                  <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid var(--border-subtle, #e5e7eb)' }}>
                    <div className="flex items-center gap-2.5">
                      <Package className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                      <div>
                        <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>Export All (CSV Bundle)</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Downloads all datasets as a ZIP archive</div>
                      </div>
                    </div>
                    <button
                      onClick={() => { try { exportAllData(exportData) } catch (e) { alert(`Export failed: ${e.message}`) } }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md border font-medium transition-colors"
                      style={{ borderColor: 'var(--border-default, #d1d5db)', color: 'var(--text-secondary)', background: 'var(--bg-input, #fff)' }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export
                    </button>
                  </div>
                  <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid var(--border-subtle, #e5e7eb)' }}>
                    <div className="flex items-center gap-2.5">
                      <FileText className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                      <div>
                        <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>Summary JSON</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Full financial snapshot as structured JSON</div>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        try {
                          exportSummaryJSON({
                            ...exportData,
                            monthlyExpenses: exportData.burndown?.current?.effectiveExpenses,
                            monthlyIncome: exportData.burndown?.current?.monthlyBenefits,
                            runwayMonths: exportData.burndown?.current?.totalRunwayMonths,
                            runoutDate: exportData.burndown?.current?.runoutDate,
                          })
                        } catch (e) { alert(`Export failed: ${e.message}`) }
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md border font-medium transition-colors"
                      style={{ borderColor: 'var(--border-default, #d1d5db)', color: 'var(--text-secondary)', background: 'var(--bg-input, #fff)' }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export
                    </button>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-2.5">
                      <Database className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                      <div>
                        <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>Full Data Backup</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Complete application state as JSON backup</div>
                      </div>
                    </div>
                    <button
                      onClick={() => { try { exportFullBackupJSON(exportData) } catch (e) { alert(`Export failed: ${e.message}`) } }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md border font-medium transition-colors"
                      style={{ borderColor: 'var(--border-default, #d1d5db)', color: 'var(--text-secondary)', background: 'var(--bg-input, #fff)' }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Privacy link */}
            <section>
              <div className="pt-4" style={{ borderTop: '1px solid var(--border-subtle, #e5e7eb)' }}>
                <Link
                  to="/privacy"
                  className="text-sm hover:underline"
                  style={{ color: 'var(--accent-blue)' }}
                >
                  Privacy Policy
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
