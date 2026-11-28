import { Component, useEffect, useMemo, useRef, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileClock,
  Fingerprint,
  Laptop,
  ListFilter,
  LockKeyhole,
  LogOut,
  Menu,
  MonitorCog,
  MoreHorizontal,
  Package,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Users,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { acknowledgeAllWorkspaceAlerts, acknowledgeWorkspaceAlert, approveRemoteCommand, connectMdmProvider, createManagedWorkspace, createPortalUser, createSamplePortalSession, createWorkApplication, downloadAuditExport, evaluatePwaAccess, exportWorkspaceReport, getAccessPolicy, getApiScope, getAuditIntegrity, getAuditRecords, getBootstrapStatus, getCompliancePolicy, getCurrentPortalUser, getDashboardMetrics, getDevice, getDeviceActivity, getDeviceIdentifiers, getDeviceRemoteCommands, getDevices, getInactiveDevices, getManagedWorkspaces, getMdmIntegrations, getMdmSyncHistory, getPortalSettings, getPortalUsers, getRemoteCommands, getReportHistory, getTrackingPolicy, getWorkApplicationActivity, getWorkApplications, getWorkspaceAlerts, registerWorkspaceScopes, requestDeviceRemediation, setWorkApplicationEnabled, signInPortalUser, signOutPortalUser, submitDeviceDecision, submitDeviceLifecycleAction, submitRemoteCommand, syncMdmProvider, updateAccessPolicy, updateManagedWorkspace, updateMdmSchedule, updatePortalSettings, updatePortalUser, updateTrackingPolicy, updateWorkApplication } from './api'
import type { AccessEvaluationResponse, ApiAuditRecord, ApiDeviceActivityEvent, ApiDeviceRecord, ApiWorkApplication, ApiWorkApplicationActivity, AccessPolicyResponse, ApprovalDecisionOptions, AuditExportFilters, AuditIntegrity, CompliancePolicy, DashboardMetrics, DeviceIdentifiersResponse, InactiveDevice, ManagedWorkspace, MdmIntegrations, MdmProvider, MdmProviderId, MdmSyncHistoryItem, PortalSettings, PortalUser, RemoteCommand, RemoteCommandResponse, ReportExportHistory, ReportFilters, ReportType, TrackingPolicy, WorkspaceAlert, WorkApplicationInput } from './api'

let configuredTimeZoneId = 'UTC'

type ApprovalState = 'Pending' | 'Approved' | 'Rejected' | 'Suspended' | 'Revoked'
type ComplianceState = 'Compliant' | 'Non-compliant' | 'Stale' | 'Unknown'
type Screen = 'dashboard' | 'devices' | 'approvals' | 'approvalReview' | 'compliance' | 'applications' | 'intune' | 'signals' | 'tracking' | 'audit' | 'alerts' | 'reports' | 'settings' | 'identity' | 'scope' | 'access' | 'commands' | 'detail'
type DeviceInventoryFilter = 'all' | 'pending' | 'review' | 'ready' | 'approved' | 'noncompliant' | 'suspended' | 'revoked' | 'retired' | ActivityClass
type DeviceKind = 'Laptop' | 'Phone' | 'Tablet' | 'Desktop'
type DemoWorkspace = 'Engineering' | 'Operations UAE' | 'Field Logistics'
type ActivityClass = 'activeToday' | 'recentlyActive' | 'inactive' | 'dormant' | 'neverUsed' | 'unknown'

class ModuleErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('A module failed to render.', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return <section className="module-render-error" role="alert">
        <h2>This page couldn’t load.</h2>
        <p>Reload the page and try again.</p>
        <button type="button" className="button button-secondary" onClick={() => window.location.reload()}>Reload page</button>
      </section>
    }

    return this.props.children
  }
}

const screenPaths: Record<Screen, string> = {
  dashboard: '/dashboard',
  devices: '/devices',
  approvals: '/approvals',
  approvalReview: '/approvals',
  compliance: '/compliance',
  applications: '/applications',
  intune: '/integrations',
  signals: '/activity',
  tracking: '/tracking',
  audit: '/audit',
  alerts: '/alerts',
  reports: '/reports',
  settings: '/settings',
  identity: '/users',
  scope: '/workspace',
  access: '/access-control',
  commands: '/commands',
  detail: '/devices',
}

function resolveRoute(pathname: string): { screen: Screen; deviceId?: string; path: string } {
  const cleanPath = pathname.replace(/\/+$/, '') || '/'
  if (cleanPath === '/login') return { screen: 'dashboard', path: '/login' }
  if (cleanPath === '/') return { screen: 'dashboard', path: '/dashboard' }
  const approvalMatch = cleanPath.match(/^\/approvals\/([^/]+)$/)
  if (approvalMatch) return { screen: 'approvalReview', deviceId: decodeURIComponent(approvalMatch[1]), path: cleanPath }
  const activityMatch = cleanPath.match(/^\/activity\/([^/]+)$/)
  if (activityMatch) return { screen: 'signals', deviceId: decodeURIComponent(activityMatch[1]), path: cleanPath }
  const deviceMatch = cleanPath.match(/^\/devices\/([^/]+)$/)
  if (deviceMatch) return { screen: 'detail', deviceId: decodeURIComponent(deviceMatch[1]), path: cleanPath }
  const legacyPaths: Record<string, Screen> = {
    '/device-inventory': 'devices',
    '/device-activity': 'signals',
    '/pwa-access': 'access',
    '/remote-commands': 'commands',
    '/mdm-integrations': 'intune',
    '/audit-log': 'audit',
    '/tenant-workspaces': 'scope',
    '/users-roles': 'identity',
    '/application-registry': 'applications',
    '/tracking-policy': 'tracking',
  }
  const screen = (legacyPaths[cleanPath]
    ?? Object.entries(screenPaths).find(([, path]) => path === cleanPath)?.[0]
    ?? 'dashboard') as Screen
  return { screen, path: screenPaths[screen] }
}

function screenPath(screen: Screen, deviceId?: string): string {
  if (screen === 'detail' && deviceId) return `/devices/${encodeURIComponent(deviceId)}`
  if (screen === 'approvalReview' && deviceId) return `/approvals/${encodeURIComponent(deviceId)}`
  if (screen === 'signals' && deviceId) return `/activity/${encodeURIComponent(deviceId)}`
  return screenPaths[screen]
}

type ActivitySignal = {
  label: string
  value: string | null
  occurredAt: string | null
  source: string
  icon: LucideIcon
  note?: string
}

type Device = {
  recordId: string
  id: string
  name: string
  kind: DeviceKind
  hardwareModel: string | null
  ownership: 'Corporate' | 'Personal'
  mdmProvider: string
  maskedLastObservedIp: string | null
  canRunMdmCommand: boolean
  ownerUserId: string
  lifecycleState: ApiDeviceRecord['lifecycleState']
  lastMdmSyncAt: string | null
  owner: string
  email: string
  workspace: string
  approval: ApprovalState
  compliance: ComplianceState
  intuneId: string
  serial: string
  platform: string
  version: string
  enrolled: string
  enrollmentSource: string
  approvalRequestedAt: string | null
  updatedAt: string
  failedSecurityRules: string[]
  failedComplianceRuleIds: string[]
  complianceFixSuggestion: string
  policyVersion: string
  possibleDuplicate: boolean
  signals: ActivitySignal[]
}

type ApprovalConfirmation = {
  deviceId: string
  action: 'Approved' | 'Rejected' | 'Remediation requested' | 'Suspended'
  decidedAt: string
  actor: string
  scope: string
  reason: string
  policyVersion: string
  newState: string
}

type AuditEvent = {
  eventId: string
  correlationId: string
  occurredAt?: string
  date: string
  time: string
  actor: string
  role: string
  action: string
  targetType: string
  targetId: string
  target: string
  outcome: 'Success' | 'SUCCESS' | 'Denied' | 'Review'
  reason: string
  previousHash: string
  entryHash: string
  scope?: string
}

type PersistedDemoDeviceState = {
  approval: ApprovalState
  lifecycleState: ApiDeviceRecord['lifecycleState']
  lastMdmSyncAt: string | null
}

type PersistedDemoState = {
  devices?: Record<string, PersistedDemoDeviceState>
  approvals?: Record<string, ApprovalState>
  audit: AuditEvent[]
}

type PortalNotification = {
  id: string
  alertId?: string
  icon: string
  title: string
  description: string
  screen: Screen
  deviceId?: string
  auditSearch?: string
  status?: WorkspaceAlert['status']
  alertType?: string
  occurredAt?: string
}

const demoProfileEmails: Record<string, string> = {
  'Acme Corporation': 'alex.mercer@acmecorp.com',
  'Northwind Health': 'alex.mercer@northwindhealth.com',
  'Contoso Group': 'alex.mercer@contoso.com',
}

function getDemoProfileEmail(tenant: string): string {
  return demoProfileEmails[tenant] ?? demoProfileEmails['Acme Corporation']
}

function demoStateStorageKey(tenant: string, workspace: DemoWorkspace): string {
  return `gatelogiq-demo-v1:${encodeURIComponent(tenant)}:${encodeURIComponent(workspace)}`
}

function isApprovalState(value: unknown): value is ApprovalState {
  return value === 'Pending' || value === 'Approved' || value === 'Rejected'
    || value === 'Suspended' || value === 'Revoked'
}

function isPersistedDemoDeviceState(value: unknown): value is PersistedDemoDeviceState {
  if (typeof value !== 'object' || value === null) return false
  const device = value as Record<string, unknown>
  return isApprovalState(device.approval)
    && (device.lifecycleState === 'Active' || device.lifecycleState === 'Suspended'
      || device.lifecycleState === 'Retired' || device.lifecycleState === 'WipeIssued')
    && (device.lastMdmSyncAt === null || typeof device.lastMdmSyncAt === 'string')
}

function isAuditEvent(value: unknown): value is AuditEvent {
  if (typeof value !== 'object' || value === null) return false
  const event = value as Record<string, unknown>
  return typeof event.eventId === 'string'
    && typeof event.correlationId === 'string'
    && (event.occurredAt === undefined || typeof event.occurredAt === 'string')
    && typeof event.date === 'string'
    && typeof event.time === 'string'
    && typeof event.actor === 'string'
    && typeof event.role === 'string'
    && typeof event.action === 'string'
    && typeof event.target === 'string'
    && (event.outcome === 'Success' || event.outcome === 'SUCCESS' || event.outcome === 'Denied' || event.outcome === 'Review')
    && typeof event.reason === 'string'
    && (event.scope === undefined || typeof event.scope === 'string')
}

function readPersistedDemoState(storageKey: string): PersistedDemoState | null {
  const serialized = window.localStorage.getItem(storageKey)
  if (!serialized) return null
  const parsed: unknown = JSON.parse(serialized)
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Stored demo data has an invalid format.')
  }
  const value = parsed as Record<string, unknown>
  const storedDevices = value.devices
  const storedApprovals = value.approvals
  if (!Array.isArray(value.audit) || !value.audit.every(isAuditEvent)
    || (storedDevices === undefined && storedApprovals === undefined)) {
    throw new Error('Stored demo data is incomplete or invalid.')
  }
  if (storedDevices !== undefined
    && (typeof storedDevices !== 'object' || storedDevices === null || Array.isArray(storedDevices))) {
    throw new Error('Stored demo device state is invalid.')
  }
  if (storedApprovals !== undefined
    && (typeof storedApprovals !== 'object' || storedApprovals === null || Array.isArray(storedApprovals))) {
    throw new Error('Stored demo approvals are invalid.')
  }
  const devices = Object.create(null) as Record<string, PersistedDemoDeviceState>
  if (storedDevices) {
    for (const [deviceId, device] of Object.entries(storedDevices as Record<string, unknown>)) {
      if (!isPersistedDemoDeviceState(device)) throw new Error('Stored demo device state is invalid.')
      devices[deviceId] = device
    }
  }
  const approvals = Object.create(null) as Record<string, ApprovalState>
  if (storedApprovals) {
    for (const [deviceId, approval] of Object.entries(storedApprovals as Record<string, unknown>)) {
      if (!isApprovalState(approval)) throw new Error('Stored demo approval state is invalid.')
      approvals[deviceId] = approval
    }
  }
  return { devices, approvals, audit: value.audit }
}

function persistDemoState(storageKey: string, devices: Device[], audit: AuditEvent[]): void {
  const persistedDevices = Object.create(null) as Record<string, PersistedDemoDeviceState>
  for (const device of devices) {
    persistedDevices[device.recordId] = {
      approval: device.approval,
      lifecycleState: device.lifecycleState,
      lastMdmSyncAt: device.lastMdmSyncAt,
    }
  }
  window.localStorage.setItem(storageKey, JSON.stringify({ devices: persistedDevices, audit } satisfies PersistedDemoState))
}

function formatRelativeTime(value: string | null): string | null {
  if (!value) return null
  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp)) return null
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'min' : 'mins'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hr' : 'hrs'} ago`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}

function formatInventoryRelativeTime(value: string | null): string | null {
  if (!value) return null
  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp)) return null
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hr' : 'hrs'} ago`
  const days = Math.floor(hours / 24)
  return days === 1 ? 'Yesterday' : `${days} days ago`
}

function formatApprovalWaitTime(value: string | null): string {
  if (!value) return 'Waiting time unavailable'
  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp)) return 'Waiting time unavailable'
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000))
  if (minutes < 1) return 'Requested just now'
  if (minutes < 60) return `Requested ${minutes} ${minutes === 1 ? 'min' : 'mins'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Requested ${hours} ${hours === 1 ? 'hr' : 'hrs'} ago`
  const days = Math.floor(hours / 24)
  return `Requested ${days} ${days === 1 ? 'day' : 'days'} ago`
}

function formatCompactRelativeTime(value: string | null): string | null {
  if (!value) return null
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000))
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function formatFullDateTime(value: string | null | undefined): string {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not recorded'
  const parts = new Intl.DateTimeFormat(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: configuredTimeZoneId,
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')} ${part('dayPeriod').toUpperCase()}`
}

function activitySignalTitle(label: string): string {
  const titles: Record<string, string> = {
    'MDM cloud sync': 'Last synced with MDM',
    'Hardware check-in': 'Last device check-in',
    'PWA authentication': 'Last sign-in to a work app',
    'PWA foreground activity': 'Last used a work app',
    'Protected API request': 'Last data request from an app',
    'Session start': 'Last session started',
    'Explicit logout': 'Last sign-out',
  }
  return titles[label] ?? label
}

function activityClassLabel(activityClass: ActivityClass): string {
  const labels: Record<ActivityClass, string> = {
    activeToday: 'Active today',
    recentlyActive: 'Recently active',
    inactive: 'Inactive',
    dormant: 'Dormant',
    neverUsed: 'Never used',
    unknown: 'Unknown',
  }
  return labels[activityClass]
}

function activityClassFromLabel(label: string): ActivityClass | null {
  const classes: Record<string, ActivityClass> = {
    'Active today': 'activeToday',
    'Recently active': 'recentlyActive',
    Inactive: 'inactive',
    Dormant: 'dormant',
    'Never used': 'neverUsed',
    Unknown: 'unknown',
  }
  return classes[label] ?? null
}

function activitySummary(activityClass: ActivityClass, device: Device): string {
  const latestActivity = latestActivityAt(device)
  const relativeTime = latestActivity ? formatRelativeTime(latestActivity) : null
  if (activityClass === 'activeToday' && relativeTime) return `This device used a work app ${relativeTime}.`
  if (activityClass === 'recentlyActive' && relativeTime) return `Work app activity was last recorded ${relativeTime}.`
  if (activityClass === 'inactive') return 'No work app activity has been recorded in the last 7 days.'
  if (activityClass === 'dormant') return 'No work app activity has been recorded in the last 30 days.'
  if (activityClass === 'neverUsed') return 'No work app activity has been recorded for this device yet.'
  return 'There isn’t enough activity information to tell.'
}

function formatActivityTimestamp(value: string): string {
  const fullDate = formatFullDateTime(value)
  const relative = formatRelativeTime(value)
  return relative ? `${fullDate} (${relative})` : fullDate
}

function activitySignals(device: Device): ActivitySignal[] {
  return device.signals.filter((signal) =>
    signal.label === 'PWA authentication'
      || signal.label === 'PWA foreground activity'
      || signal.label === 'Protected API request'
      || signal.label === 'Session start')
}

function latestActivityAt(device: Device): string | null {
  return activitySignals(device).reduce<string | null>((latest, signal) =>
    signal.occurredAt && (!latest || new Date(signal.occurredAt) > new Date(latest)) ? signal.occurredAt : latest, null)
}

function classifyActivity(device: Device): ActivityClass {
  const signals = activitySignals(device)
  const timestamps = signals
    .map((signal) => signal.occurredAt)
    .filter((value): value is string => value !== null)
  const validTimestamps = timestamps.filter((value) => !Number.isNaN(new Date(value).getTime()))
  if (validTimestamps.length === 0) {
    if (timestamps.length > 0) return 'unknown'
    return signals.every((signal) => signal.source.trim().length > 0) ? 'neverUsed' : 'unknown'
  }

  const ageInDays = Math.max(0, Date.now() - new Date(validTimestamps.reduce((latest, value) =>
    new Date(value) > new Date(latest) ? value : latest)).getTime()) / 86_400_000
  if (ageInDays <= 1) return 'activeToday'
  if (ageInDays <= 7) return 'recentlyActive'
  if (ageInDays <= 30) return 'inactive'
  return 'dormant'
}

function friendlySignalTitle(label: string): string {
  const titles: Record<string, string> = {
    'MDM cloud sync': 'Cloud sync time',
    'Hardware check-in': 'Last hardware check-in',
    'PWA authentication': 'Last app login',
    'PWA foreground activity': 'Last foreground activity',
    'Protected API request': 'Last protected activity',
    'Session start': 'Last session started',
    'Explicit logout': 'Last sign-out',
  }
  return titles[label] ?? label
}

function mapDevice(record: ApiDeviceRecord): Device {
  const signals = record.lastUsedSignals
  const signal = (label: string, at: string | null, source: string, icon: LucideIcon): ActivitySignal => ({
    label,
    value: formatRelativeTime(at),
    occurredAt: at,
    source,
    icon,
    ...(at === null && label === 'Explicit logout' ? { note: 'No logout event recorded' } : {}),
  })
  return {
    recordId: record.id,
    ownerUserId: record.ownerUserId,
    ownership: record.ownership,
    mdmProvider: record.mdmProvider,
    maskedLastObservedIp: record.maskedLastObservedIp,
    canRunMdmCommand: record.mdmProvider === 'Intune'
      || (record.mdmProvider === 'Apple MDM' && ['iOS', 'iPadOS', 'macOS'].includes(record.operatingSystem))
      || (record.mdmProvider === 'Android Enterprise' && record.operatingSystem === 'Android'),
    lifecycleState: record.lifecycleState,
    lastMdmSyncAt: signals.lastMdmCloudSyncAt,
    id: record.displayId,
    name: record.deviceName,
    kind: record.deviceType as DeviceKind,
    hardwareModel: null,
    enrollmentSource: record.enrollmentSource,
    approvalRequestedAt: record.approvalRequestedAt,
    updatedAt: record.updatedAt,
    failedSecurityRules: record.failedSecurityRuleDetails ? record.failedSecurityRuleDetails.split(';').filter(Boolean) : [],
    failedComplianceRuleIds: record.failedComplianceRuleIds ? record.failedComplianceRuleIds.split(';').filter(Boolean) : [],
    complianceFixSuggestion: record.complianceFixSuggestion,
    policyVersion: record.policyVersion,
    possibleDuplicate: record.possibleDuplicate,
    owner: record.ownerDisplayName,
    email: record.ownerEmail,
    workspace: record.workspaceName,
    approval: record.approvalState,
    compliance: record.complianceState === 'NonCompliant' ? 'Non-compliant' : record.complianceState,
    intuneId: record.mdmDeviceId,
    serial: record.maskedSerialNumber,
    platform: record.operatingSystem,
    version: record.operatingSystemVersion,
    enrolled: new Date(record.enrolledAt).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
    signals: [
      signal('MDM cloud sync', signals.lastMdmCloudSyncAt, signals.lastMdmCloudSyncSource, MonitorCog),
      signal('Hardware check-in', signals.lastHardwareDeviceCheckInAt, signals.lastHardwareDeviceCheckInSource, Laptop),
      signal('PWA authentication', signals.lastPwaAuthenticationAt, signals.lastPwaAuthenticationSource, Fingerprint),
      signal('PWA foreground activity', signals.lastPwaForegroundActivityAt, signals.lastPwaForegroundActivitySource, Activity),
      signal('Protected API request', signals.lastProtectedApiRequestAt, signals.lastProtectedApiRequestSource, LockKeyhole),
      signal('Session start', signals.lastSessionStartAt, signals.lastSessionStartSource, ArrowUpRight),
      signal('Explicit logout', signals.lastExplicitLogoutAt, signals.lastExplicitLogoutSource, LogOut),
    ],
  }
}

function mapAuditRecord(record: ApiAuditRecord): AuditEvent {
  const occurredAt = new Date(record.occurredAt)
  return {
    eventId: `EVT-${record.id.slice(0, 6).toUpperCase()}`,
    correlationId: record.correlationId,
    occurredAt: record.occurredAt,
    date: occurredAt.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
    time: occurredAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    actor: record.actorDisplayName,
    role: record.actorRole,
    action: record.action,
    targetType: record.targetType,
    targetId: record.targetId,
    target: record.targetDisplayName,
    outcome: record.outcome === 'Failure' || record.outcome === 'Error' ? 'Review' : record.outcome,
    reason: record.reason,
    previousHash: record.previousHash,
    entryHash: record.entryHash,
  }
}

function createDemoDevices(workspace: DemoWorkspace): Device[] {
  const timestamp = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString()
  const signal = (label: string, minutesAgo: number | null, source: string, icon: LucideIcon, note?: string): ActivitySignal => {
    const occurredAt = minutesAgo === null ? null : timestamp(minutesAgo)
    return {
      label,
      value: formatRelativeTime(occurredAt),
      occurredAt,
      source,
      icon,
      ...(note ? { note } : {}),
    }
  }
  const signals = (times: {
    mdmSync: number
    hardwareCheckIn: number
    authentication: number
    foregroundActivity: number
    protectedApi: number
    sessionStart: number
    explicitLogout: number | null
  }) => [
    signal('MDM cloud sync', times.mdmSync, 'Microsoft Intune', MonitorCog),
    signal('Hardware check-in', times.hardwareCheckIn, 'Device inventory', Laptop),
    signal('PWA authentication', times.authentication, 'Corporate identity provider', Fingerprint),
    signal('PWA foreground activity', times.foregroundActivity, 'GateLogiq Workspace', Activity),
    signal('Protected API request', times.protectedApi, 'Governance API', LockKeyhole),
    signal('Session start', times.sessionStart, 'GateLogiq Workspace', ArrowUpRight),
    signal(
      'Explicit logout',
      times.explicitLogout,
      'Corporate identity provider',
      LogOut,
      times.explicitLogout === null ? 'No logout event recorded' : undefined,
    ),
  ]
  const enrolled = new Date(Date.now() - 150 * 86_400_000).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })

  return [
    {
      recordId: 'demo-device-sarah-ipad',
      id: 'DV-20468',
      name: "Sarah's Corporate iPad Pro",
      kind: 'Tablet',
      hardwareModel: 'iPad Pro 12.9-inch',
      ownership: 'Corporate',
      mdmProvider: 'Apple MDM',
      maskedLastObservedIp: '10.24.•••.•••',
      canRunMdmCommand: true,
      ownerUserId: 'demo-user-sarah',
      lifecycleState: 'Active',
      lastMdmSyncAt: timestamp(10),
      owner: 'Sarah Mansoor',
      email: 'sarah.mansoor@acme.example',
      workspace,
      approval: 'Pending',
      compliance: 'Compliant',
      enrollmentSource: 'Apple automated enrollment',
      approvalRequestedAt: timestamp(68),
      updatedAt: timestamp(10),
      failedSecurityRules: [],
      failedComplianceRuleIds: [],
      complianceFixSuggestion: '',
      policyVersion: 'DG-2026.11',
      possibleDuplicate: true,
      intuneId: 'INT-IPAD-9938',
      serial: 'FVF•••Q6K2',
      platform: 'iPadOS',
      version: '18.1',
      enrolled,
      signals: signals({
        mdmSync: 10,
        hardwareCheckIn: 12,
        authentication: 20,
        foregroundActivity: 4,
        protectedApi: 5,
        sessionStart: 18,
        explicitLogout: null,
      }),
    },
    {
      recordId: 'demo-device-thinkpad',
      id: 'DV-20459',
      name: 'ThinkPad X1 Carbon Gen 11',
      kind: 'Laptop',
      hardwareModel: 'ThinkPad X1 Carbon Gen 11',
      ownership: 'Corporate',
      mdmProvider: 'Intune',
      maskedLastObservedIp: '10.24.•••.•••',
      canRunMdmCommand: true,
      ownerUserId: 'demo-user-riley',
      lifecycleState: 'Active',
      lastMdmSyncAt: timestamp(17),
      owner: 'Riley Patel',
      email: 'riley.patel@acme.example',
      workspace,
      approval: 'Approved',
      compliance: 'Compliant',
      enrollmentSource: 'Intune company enrollment',
      approvalRequestedAt: null,
      updatedAt: timestamp(17),
      failedSecurityRules: [],
      failedComplianceRuleIds: [],
      complianceFixSuggestion: '',
      policyVersion: 'DG-2026.11',
      possibleDuplicate: false,
      intuneId: 'INT-TPAD-7B03',
      serial: 'PF5•••0RK4',
      platform: 'Windows',
      version: '11 Pro 24H2',
      enrolled,
      signals: signals({
        mdmSync: 17,
        hardwareCheckIn: 24,
        authentication: 35,
        foregroundActivity: 8,
        protectedApi: 11,
        sessionStart: 38,
        explicitLogout: 360,
      }),
    },
    {
      recordId: 'demo-device-galaxy-tab',
      id: 'DV-20511',
      name: 'Samsung Galaxy Tab Active4',
      kind: 'Tablet',
      hardwareModel: 'Galaxy Tab Active4',
      ownership: 'Personal',
      mdmProvider: 'Android Enterprise',
      maskedLastObservedIp: '10.24.•••.•••',
      canRunMdmCommand: true,
      ownerUserId: 'demo-user-tariq',
      lifecycleState: 'Active',
      lastMdmSyncAt: timestamp(1590),
      owner: 'Tariq Khalid',
      email: 'tariq.khalid@acme.example',
      workspace,
      approval: 'Pending',
      compliance: 'Non-compliant',
      enrollmentSource: 'Android Enterprise enrollment',
      approvalRequestedAt: timestamp(12240),
      updatedAt: timestamp(1590),
      failedSecurityRules: ['Device encryption is turned off.'],
      failedComplianceRuleIds: ['device-encryption'],
      complianceFixSuggestion: 'Ask the user to turn on device encryption in Settings.',
      policyVersion: 'DG-2026.11',
      possibleDuplicate: false,
      intuneId: 'INT-TAB-4410',
      serial: 'R52•••A4M8',
      platform: 'Android',
      version: '14',
      enrolled,
      signals: signals({
        mdmSync: 1590,
        hardwareCheckIn: 11520,
        authentication: 12240,
        foregroundActivity: 11520,
        protectedApi: 11540,
        sessionStart: 12245,
        explicitLogout: 10080,
      }),
    },
  ]
}

function createDemoAudit(): AuditEvent[] {
  const entries = [
    ['10', 'DEVICE_SYNCED', 'Microsoft Intune', 'Inventory refreshed successfully.'],
    ['24', 'DEVICE_APPROVAL_REQUESTED', "Sarah's Corporate iPad Pro", 'PWA access requested by the assigned user.'],
    ['43', 'COMPLIANCE_CHECK', 'Samsung Galaxy Tab Active4', 'Disk encryption evidence needs attention.'],
    ['96', 'DEVICE_APPROVED', 'ThinkPad X1 Carbon Gen 11', 'Corporate device ownership verified.'],
  ] as const
  return entries.map(([minutesAgo, action, target, reason], index) => {
    const occurredAt = new Date(Date.now() - Number(minutesAgo) * 60_000)
    return {
      eventId: `DEMO-EVT-${String(index + 1).padStart(4, '0')}`,
      correlationId: `DEMO-CORR-${String(index + 1).padStart(4, '0')}`,
      occurredAt: occurredAt.toISOString(),
      date: occurredAt.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
      time: occurredAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      actor: 'GateLogiq Governance',
      role: 'System activity',
      action,
      targetType: 'Sample event',
      targetId: target,
      target,
      outcome: action === 'COMPLIANCE_CHECK' ? 'Review' : 'Success',
      reason,
      previousHash: '',
      entryHash: '',
    }
  })
}

function createDemoAuditEvent(action: string, target: string, reason: string, scope?: string): AuditEvent {
  const occurredAt = new Date()
  const eventId = `DEMO-EVT-${occurredAt.getTime()}`
  return {
    eventId,
    correlationId: `DEMO-CORR-${occurredAt.getTime()}`,
    occurredAt: occurredAt.toISOString(),
    date: occurredAt.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
    time: occurredAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    actor: 'Customer IT Administrator',
    role: 'Demo action',
    action,
    targetType: 'Sample event',
    targetId: target,
    target,
    outcome: 'Success',
    reason: `${reason} (local demo only; not sent to the backend)`,
    previousHash: '',
    entryHash: '',
    ...(scope ? { scope } : {}),
  }
}

function loadDemoWorkspaceData(tenant: string, workspace: DemoWorkspace): { devices: Device[]; audit: AuditEvent[] } {
  const seededDevices = createDemoDevices(workspace)
  const persisted = readPersistedDemoState(demoStateStorageKey(tenant, workspace))
  return {
    devices: persisted
      ? seededDevices.map((device) => {
        const saved = persisted.devices?.[device.recordId]
        if (!saved) return { ...device, approval: persisted.approvals?.[device.recordId] ?? device.approval }
        return {
          ...device,
          approval: saved.approval,
          lifecycleState: saved.lifecycleState,
          lastMdmSyncAt: saved.lastMdmSyncAt,
          signals: device.signals.map((signal) => signal.label === 'MDM cloud sync'
            ? { ...signal, occurredAt: saved.lastMdmSyncAt, value: formatRelativeTime(saved.lastMdmSyncAt) }
            : signal),
        }
      })
      : seededDevices,
    audit: persisted?.audit ?? createDemoAudit(),
  }
}

const demoAuditExportColumns: (keyof AuditEvent)[] = ['eventId', 'date', 'time', 'actor', 'role', 'scope', 'action', 'target', 'outcome', 'reason', 'correlationId']

function downloadDemoAuditExport(events: AuditEvent[], format: 'csv' | 'json') {
  const csvField = (value: string) => {
    const safeValue = /^[\t\r ]*[=+\-@]/.test(value) ? `'${value}` : value
    return `"${safeValue.replace(/"/g, '""')}"`
  }
  const content = format === 'json'
    ? JSON.stringify(events, null, 2)
    : [demoAuditExportColumns.join(','), ...events.map((event) => demoAuditExportColumns.map((column) => csvField(String(event[column] ?? ''))).join(','))].join('\r\n')
  const blob = new Blob([content], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8' })
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = `device_governance_demo_audit.${format}`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

const navSections: { title: string; links: { label: string; screen: Screen; icon: LucideIcon; badge?: 'pending' | 'alerts' }[] }[] = [
  {
    title: 'Overview',
    links: [
      { label: 'Dashboard', screen: 'dashboard', icon: ShieldCheck },
    ],
  },
  {
    title: 'Device governance',
    links: [
      { label: 'Devices', screen: 'devices', icon: Smartphone },
      { label: 'Approvals', screen: 'approvals', icon: CheckCircle2, badge: 'pending' },
      { label: 'Compliance', screen: 'compliance', icon: ShieldAlert },
      { label: 'Tracking', screen: 'tracking', icon: Activity },
      { label: 'Device activity', screen: 'signals', icon: Activity },
    ],
  },
  {
    title: 'Apps & operations',
    links: [
      { label: 'Applications', screen: 'applications', icon: Package },
      { label: 'PWA Access Control', screen: 'access', icon: ShieldCheck },
      { label: 'MDM Integrations', screen: 'intune', icon: RefreshCw },
      { label: 'Remote Commands', screen: 'commands', icon: LockKeyhole },
      { label: 'Audit', screen: 'audit', icon: FileClock },
      { label: 'Alerts', screen: 'alerts', icon: Bell, badge: 'alerts' },
      { label: 'Reports', screen: 'reports', icon: Download },
    ],
  },
  {
    title: 'Administration',
    links: [
      { label: 'Tenant & Workspace', screen: 'scope', icon: Users },
      { label: 'Users & Roles', screen: 'identity', icon: Fingerprint },
      { label: 'Settings', screen: 'settings', icon: MonitorCog },
    ],
  },
]

type StatusTone = 'pending' | 'approved' | 'rejected' | 'compliant' | 'noncompliant' | 'stale' | 'success' | 'denied' | 'review'

const statusHelp: Record<StatusTone, string> = {
  pending: 'Waiting for an administrator to review this request.',
  approved: 'Approved for access; the device must still meet security rules.',
  rejected: 'This access request was declined.',
  compliant: 'The device meets the current security rules.',
  noncompliant: 'The device does not meet one or more security rules.',
  stale: 'The device security information may be out of date.',
  success: 'This action completed successfully.',
  denied: 'Access was blocked by the security check.',
  review: 'This item needs a closer look.',
}

const auditActionNames: Record<string, string> = {
  DEVICE_SYNCED: 'Device list updated',
  DEVICE_APPROVAL_REQUESTED: 'Access request received',
  COMPLIANCE_CHECK: 'Security check',
  DEVICE_APPROVED: 'Device approved',
  DEVICE_REJECTED: 'Device request rejected',
  PWA_ACCESS_ALLOWED: 'App access allowed',
  PWA_ACCESS_BLOCKED: 'App access blocked',
  DEMO_SYNC_REQUESTED: 'Device sync requested',
  DEMO_REMOTE_LOCK: 'Lock action recorded',
  DEMO_REMOTE_RETIRE: 'Device retirement recorded',
  DEMO_REMOTE_WIPE: 'Wipe request recorded',
  AUDIT_EXPORT_GENERATED: 'Activity report exported',
  MDM_SYNC_FAILED: 'Device sync failed',
}

function friendlyAuditAction(action: string) {
  const knownName = auditActionNames[action]
  if (knownName) return knownName
  return action.replace(/_/g, ' ').toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
}

function StatusPill({ children, tone, title }: { children: string; tone: StatusTone; title?: string }) {
  return <span className={`status-pill status-${tone}`} title={title ?? statusHelp[tone]}><span className="status-dot" />{children}</span>
}

function lifecycleHelp(state: string) {
  switch (state) {
    case 'Active': return 'This device is active in the selected workspace.'
    case 'Suspended': return 'This device is temporarily blocked from workspace access.'
    case 'Retired': return 'This device is marked as retired and is no longer active.'
    case 'WipeIssued': return 'A wipe request was recorded; demo mode does not erase a real device.'
    default: return 'Current device status.'
  }
}

function deviceStatusLabel(state: string) {
  if (state === 'Suspended') return 'Access paused'
  if (state === 'WipeIssued') return 'Wipe requested'
  return state
}

function DeviceGlyph({ kind }: { kind: DeviceKind }) {
  const Icon = kind === 'Laptop' ? Laptop : kind === 'Phone' ? Smartphone : kind === 'Tablet' ? Tablet : MonitorCog
  return <span className={`device-glyph glyph-${kind.toLowerCase()}`}><Icon size={18} strokeWidth={1.8} /></span>
}

function LoginPage({
  onSignIn,
  isDevelopment,
  initialError,
}: {
  onSignIn: (email: string, password: string) => Promise<void>
  isDevelopment: boolean
  initialError: string
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(initialError)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => setError(initialError), [initialError])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!email.trim()) {
      setError('Enter your email.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    if (!password) {
      setError('Enter your password.')
      return
    }

    setIsSubmitting(true)
    try {
      await onSignIn(email.trim(), password)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not connect. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return <main className="login-screen" aria-current="page">
    <div className="login-glow login-glow-left" />
    <div className="login-glow login-glow-right" />
    <section className="login-card" aria-labelledby="login-title">
      <div className="login-brand-mark"><ShieldCheck size={25} strokeWidth={1.9} /></div>
      <div className="login-brand-name">GateLogiq <span>DEVICE GOVERNANCE</span></div>
      <div className="login-heading">
        <h1 id="login-title">Welcome to GateLogiq</h1>
        <p>Sign in to view the device governance app.</p>
      </div>
      <form className="login-form" noValidate onSubmit={submit}>
        <label className="login-field"><span>Email</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" autoComplete="username" required /></label>
        <label className="login-field"><span>Password</span><span className="password-input-wrap login-password-wrap"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" required /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
        {error && <p className="login-help-message" role="alert">{error}</p>}
        <button className="login-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
      </form>
      {isDevelopment && <p className="login-sample-hint">Sample login: alex.mercer@acme.io with any password</p>}
    </section>
  </main>
}

function App() {
  const initialRoute = useRef(resolveRoute(window.location.pathname))
  const isDevelopment = import.meta.env.DEV
  const hasLocalSampleSession = isDevelopment && sessionStorage.getItem('gatelogiq.sample-session') === 'signed-in'
  const [isAuthenticated, setIsAuthenticated] = useState(hasLocalSampleSession)
  const [backendStatus, setBackendStatus] = useState<'checking' | 'ready' | 'offline'>(() =>
    hasLocalSampleSession ? 'checking' : 'offline')
  const [backendRetryToken, setBackendRetryToken] = useState(0)
  const [isBuiltInSampleMode, setIsBuiltInSampleMode] = useState(false)
  const [userEmail, setUserEmail] = useState(hasLocalSampleSession ? 'alex.mercer@acme.io' : '')
  const [userDisplayName, setUserDisplayName] = useState(hasLocalSampleSession ? 'Customer IT Administrator' : '')
  const [userId, setUserId] = useState(hasLocalSampleSession ? 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' : '')
  const [userRole, setUserRole] = useState<PortalUser['role']>(hasLocalSampleSession ? 'SystemAdmin' : 'Auditor')
  const [isAuthInitializing, setIsAuthInitializing] = useState(!isDevelopment)
  const [loginError, setLoginError] = useState('')
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [adminMenuOpen, setAdminMenuOpen] = useState(false)
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(true)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [auditSearchRequest, setAuditSearchRequest] = useState({ query: '', version: 0 })
  const [isDemoMode, setIsDemoMode] = useState(false)
  const [demoWorkspace, setDemoWorkspace] = useState<DemoWorkspace>('Engineering')
  const demoWorkspaceRef = useRef<DemoWorkspace>('Engineering')
  demoWorkspaceRef.current = demoWorkspace
  const [demoDataScope, setDemoDataScope] = useState<{ tenant: string; workspace: DemoWorkspace } | null>(null)
  const [screen, setScreen] = useState<Screen>(initialRoute.current.screen)
  const [deviceInventoryFilter, setDeviceInventoryFilter] = useState<DeviceInventoryFilter>('all')
  const [devices, setDevices] = useState<Device[]>([])
  const [dashboardMetrics, setDashboardMetrics] = useState<DashboardMetrics | null>(null)
  const [mdmOverview, setMdmOverview] = useState<MdmIntegrations | null>(null)
  const [mdmOverviewLoading, setMdmOverviewLoading] = useState(false)
  const [audit, setAudit] = useState<AuditEvent[]>([])
  const [workspaceAlerts, setWorkspaceAlerts] = useState<WorkspaceAlert[]>([])
  const [managedWorkspaces, setManagedWorkspaces] = useState<ManagedWorkspace[]>([])
  const [workspacesCanManage, setWorkspacesCanManage] = useState(false)
  const [workspacesLoading, setWorkspacesLoading] = useState(false)
  const [workspacesError, setWorkspacesError] = useState('')
  const [alertsLoading, setAlertsLoading] = useState(false)
  const [alertsError, setAlertsError] = useState('')
  const [selectedDeviceId, setSelectedDeviceId] = useState(initialRoute.current.deviceId ?? '')
  const [approvalRouteDeviceId, setApprovalRouteDeviceId] = useState(initialRoute.current.screen === 'approvalReview' ? initialRoute.current.deviceId ?? '' : '')
  const [reviewDeviceId, setReviewDeviceId] = useState<string | null>(null)
  const [reviewInitialDecision, setReviewInitialDecision] = useState<'Approved' | 'Rejected'>('Approved')
  const [tenant, setTenant] = useState('Acme Corporation')
  const [workspace, setWorkspace] = useState('Production')
  const [adminTimeZone, setAdminTimeZone] = useState('UTC')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [apiError, setApiError] = useState('')
  const [connectionRetryMessage, setConnectionRetryMessage] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)
  const [exportingAudit, setExportingAudit] = useState(false)
  const [remoteCommandDevice, setRemoteCommandDevice] = useState<Device | null>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const notificationMenuRef = useRef<HTMLDivElement>(null)
  const helpButtonRef = useRef<HTMLButtonElement>(null)
  const helpCloseButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (isDevelopment) return
    let cancelled = false
    async function restoreProductionSession() {
      try {
        await getBootstrapStatus()
        const user = await getCurrentPortalUser().catch(() => null)
        if (cancelled) return
        if (!user) return
        setUserEmail(user.email)
        setUserDisplayName(user.displayName)
        setUserId(user.id)
        setUserRole(user.role)
        setIsBuiltInSampleMode(false)
        setIsDemoMode(false)
        setBackendStatus('ready')
        setIsAuthenticated(true)
      } catch (requestError) {
        if (!cancelled) {
          setBackendStatus('offline')
          setLoginError(requestError instanceof Error
            ? `Could not connect to the portal server: ${requestError.message}`
            : 'Could not connect to the portal server.')
        }
      } finally {
        if (!cancelled) setIsAuthInitializing(false)
      }
    }

    void restoreProductionSession()
    return () => { cancelled = true }
  }, [isDevelopment])

  useEffect(() => {
    if (!isAuthenticated || !isDevelopment) return
    let cancelled = false
    setBackendStatus('checking')
    createSamplePortalSession()
      .then((user) => {
        if (cancelled) return
        setUserEmail(user.email)
        setUserDisplayName(user.displayName)
        setUserId(user.id)
        setUserRole(user.role)
        setIsBuiltInSampleMode(false)
        setIsDemoMode(false)
        setBackendStatus('ready')
      })
      .catch(() => {
        if (!cancelled) {
          setBackendStatus('offline')
          showBuiltInSampleData()
        }
      })
    return () => { cancelled = true }
  }, [isAuthenticated, backendRetryToken, isDevelopment])

  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/'
    if (!isAuthenticated && path !== '/login') {
      window.history.replaceState(null, '', '/login')
    } else if (isAuthenticated && path === '/login') {
      window.history.replaceState(null, '', '/dashboard')
      setScreen('dashboard')
    }
  }, [isAuthenticated])

  useEffect(() => {
    const normalizeLocation = () => {
      const route = resolveRoute(window.location.pathname)
      if (route.path !== window.location.pathname || window.location.search || window.location.hash) {
        window.history.replaceState(null, '', route.path)
      }
      setScreen(route.screen)
      setApprovalRouteDeviceId(route.screen === 'approvalReview' ? route.deviceId ?? '' : '')
      if (route.deviceId) setSelectedDeviceId(route.deviceId)
    }
    normalizeLocation()
    window.addEventListener('popstate', normalizeLocation)
    return () => window.removeEventListener('popstate', normalizeLocation)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  useEffect(() => {
    if (!isAuthenticated || backendStatus !== 'ready' || isBuiltInSampleMode) {
      if (isBuiltInSampleMode) setIsLoading(false)
      return
    }
    let cancelled = false
    setIsLoading(true)
    setApiError('')
    setConnectionRetryMessage('')
    if (!isDemoMode) {
      setDevices([])
      setAudit([])
      setDashboardMetrics(null)
    }
    const loadGovernanceData = async () => {
      try {
        const scope = getApiScope(tenant, workspace)
        const [deviceRecords, auditRecords, metrics] = await Promise.all([
          getDevices(scope),
          getAuditRecords(scope),
          getDashboardMetrics(scope),
        ])
        if (cancelled) return
        const mappedDevices = deviceRecords.map(mapDevice)
        setDevices(mappedDevices)
        setAudit(auditRecords.map(mapAuditRecord))
        setDashboardMetrics(metrics)
        setIsDemoMode(false)
        setDemoDataScope(null)
        setSelectedDeviceId((current) => mappedDevices.some((device) => device.recordId === current || device.id === current)
          ? current
          : mappedDevices[0]?.recordId ?? '')
      } catch {
        if (cancelled) return
        setDevices([])
        setAudit([])
        setDashboardMetrics(null)
        setIsDemoMode(false)
        setDemoDataScope(null)
        setBackendStatus('offline')
        showBuiltInSampleData()
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void loadGovernanceData()
    return () => { cancelled = true }
  }, [isAuthenticated, backendStatus, isBuiltInSampleMode, tenant, workspace, reloadToken])

  useEffect(() => {
    if (!isAuthenticated) return
    let cancelled = false
    if (isDemoMode) {
      setWorkspaceAlerts([])
      setAlertsError('')
      setAlertsLoading(false)
      return () => { cancelled = true }
    }
    if (backendStatus !== 'ready' || isBuiltInSampleMode) {
      setWorkspaceAlerts([])
      setAlertsError('')
      setAlertsLoading(false)
      return () => { cancelled = true }
    }
    setWorkspaceAlerts([])
    setAlertsError('')
    setAlertsLoading(true)
    void getWorkspaceAlerts(getApiScope(tenant, workspace))
      .then((response) => {
        if (!cancelled) {
          setWorkspaceAlerts(response.items)
          setHasUnreadNotifications(response.unreadCount > 0)
          setAlertsError('')
        }
      })
      .catch(() => {
        if (!cancelled) setAlertsError("Couldn't load alerts, try again.")
      })
      .finally(() => { if (!cancelled) setAlertsLoading(false) })
    return () => { cancelled = true }
  }, [isAuthenticated, isDemoMode, backendStatus, isBuiltInSampleMode, tenant, workspace, reloadToken])

  useEffect(() => {
    if (!isAuthenticated || isDemoMode || backendStatus !== 'ready' || isBuiltInSampleMode) {
      setManagedWorkspaces([])
      setWorkspacesLoading(false)
      return
    }
    let cancelled = false
    setWorkspacesLoading(true)
    setWorkspacesError('')
    getManagedWorkspaces(getApiScope(tenant, workspace))
      .then((response) => {
        if (cancelled) return
        registerWorkspaceScopes(response.workspaces)
        setManagedWorkspaces(response.workspaces)
        setWorkspacesCanManage(response.canManage)
        const selectable = response.workspaces.find((item) => item.isEnabled)
        if (selectable && !response.workspaces.some((item) => item.name === workspace)) {
          setWorkspace(selectable.name)
        }
      })
      .catch(() => {
        if (!cancelled) setWorkspacesError("Couldn't load workspaces. Try again.")
      })
      .finally(() => {
        if (!cancelled) setWorkspacesLoading(false)
      })
    return () => { cancelled = true }
  }, [isAuthenticated, isDemoMode, backendStatus, isBuiltInSampleMode, tenant, workspace, reloadToken])

  useEffect(() => {
    if (!isAuthenticated || isDemoMode || backendStatus !== 'ready' || isBuiltInSampleMode) return
    let cancelled = false
    getPortalSettings(getApiScope(tenant, workspace))
      .then((settings) => {
        if (cancelled) return
        configuredTimeZoneId = settings.timeZoneId
        setAdminTimeZone(settings.timeZoneId)
      })
      .catch(() => {
        if (!cancelled) setApiError("Couldn't load workspace settings. Dates are shown in UTC.")
      })
    return () => { cancelled = true }
  }, [isAuthenticated, isDemoMode, backendStatus, isBuiltInSampleMode, tenant, workspace, reloadToken])

  useEffect(() => {
    if (!isAuthenticated || backendStatus !== 'ready' || isBuiltInSampleMode) {
      setMdmOverview(null)
      setMdmOverviewLoading(false)
      return
    }
    let cancelled = false
    setMdmOverviewLoading(true)
    void getMdmIntegrations(getApiScope(tenant, workspace))
      .then((overview) => {
        if (!cancelled) setMdmOverview(overview)
      })
      .catch(() => {
        if (!cancelled) setMdmOverview(null)
      })
      .finally(() => {
        if (!cancelled) setMdmOverviewLoading(false)
      })
    return () => { cancelled = true }
  }, [isAuthenticated, backendStatus, isBuiltInSampleMode, tenant, workspace, reloadToken])

  useEffect(() => {
    if (!isAuthenticated || !isDemoMode || isLoading || !demoDataScope
      || demoDataScope.tenant !== tenant || demoDataScope.workspace !== demoWorkspace) return
    try {
      persistDemoState(demoStateStorageKey(tenant, demoWorkspace), devices, audit)
    } catch (storageError) {
      console.error('Unable to save demo data.', storageError)
      setApiError('Local demo changes could not be saved in this browser.')
    }
  }, [isAuthenticated, isDemoMode, isLoading, demoDataScope, tenant, demoWorkspace, devices, audit])

  useEffect(() => {
    if (!profileMenuOpen) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (profileMenuRef.current && event.target instanceof Node && !profileMenuRef.current.contains(event.target)) {
        setProfileMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileMenuOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [profileMenuOpen])

  useEffect(() => {
    if (!isNotificationsOpen) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (notificationMenuRef.current && event.target instanceof Node && !notificationMenuRef.current.contains(event.target)) {
        setIsNotificationsOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [isNotificationsOpen])

  useEffect(() => {
    if (!isHelpOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setIsHelpOpen(false)
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    helpCloseButtonRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      helpButtonRef.current?.focus()
    }
  }, [isHelpOpen])

  useEffect(() => {
    if (!isAuthenticated) return
    const handleGlobalKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchOpen(false)
        setIsNotificationsOpen(false)
      }
    }
    document.addEventListener('keydown', handleGlobalKeys)
    return () => document.removeEventListener('keydown', handleGlobalKeys)
  }, [isAuthenticated])

  const pendingCount = devices.filter((device) => device.approval === 'Pending').length
  const canManageWorkspace = !isBuiltInSampleMode && (userRole === 'SystemAdmin' || userRole === 'WorkspaceAdmin')
  const selectedDevice = devices.find((device) => device.recordId === selectedDeviceId || device.id === selectedDeviceId) ?? devices[0]
  const reviewDevice = devices.find((device) => device.id === reviewDeviceId) ?? null
  const latestDeviceSyncAt = devices.reduce<string | null>((latest, device) => {
    const current = device.lastMdmSyncAt
    return current && (!latest || new Date(current) > new Date(latest)) ? current : latest
  }, null)
  const latestSuccessfulSyncAt = dashboardMetrics?.lastSuccessfulSyncAt ?? audit
    .filter((event) => /sync/i.test(event.action) && /success/i.test(event.outcome) && event.occurredAt)
    .reduce<string | null>((latest, event) =>
      event.occurredAt && (!latest || new Date(event.occurredAt) > new Date(latest)) ? event.occurredAt : latest, null)
  const latestMdmSyncAt = mdmOverview?.lastSuccessfulSyncAt
    ?? (screen === 'intune' ? null : latestSuccessfulSyncAt ?? latestDeviceSyncAt)
  const isMdmSyncFresh = mdmOverview?.deviceDataIsFresh
    ?? (screen === 'intune'
      ? false
      : latestMdmSyncAt !== null && Date.now() - new Date(latestMdmSyncAt).getTime() <= 60 * 60_000)
  const syncStatusClass = isDemoMode && screen !== 'intune'
    ? 'sync-mini-demo'
    : isMdmSyncFresh ? 'sync-mini-current' : ''
  const visibleWorkspace = isDemoMode ? demoWorkspace : workspace
  const screenTitle: Record<Screen, string> = {
    dashboard: 'Dashboard',
    devices: 'Device inventory',
    approvals: 'Approvals',
    approvalReview: 'Review approval',
    compliance: 'Compliance',
    applications: 'Applications',
    intune: 'MDM Integrations',
    signals: 'Device activity',
    tracking: 'Tracking',
    audit: 'Audit log',
    alerts: 'Alerts',
    reports: 'Reports',
    settings: 'Settings',
    identity: 'User and Role Administration',
    scope: 'Tenant and Workspace Management',
    access: 'PWA Access Control',
    commands: 'Remote Command Console',
    detail: 'Device details',
  }
  const searchTerm = searchQuery.trim().toLowerCase()
  const allModuleLinks = navSections.flatMap(({ links }) => links)
  const matchingModules = searchTerm
    ? allModuleLinks.filter(({ label, screen: target }) =>
      `${label} ${screenTitle[target]}`.toLowerCase().includes(searchTerm))
    : []
  const matchingDevices = searchTerm
    ? devices.filter((device) =>
      `${device.name} ${device.owner} ${device.email} ${device.id} ${device.intuneId} ${device.platform} ${device.version} ${device.workspace}`.toLowerCase().includes(searchTerm))
    : []
  const matchingAuditEvents = searchTerm
    ? audit.filter((event) =>
      `${event.actor} ${event.action} ${event.target} ${event.correlationId} ${event.eventId} ${event.reason} ${event.scope ?? ''}`
        .toLowerCase().includes(searchTerm)).slice(0, 5)
    : []
  const computedNotifications: PortalNotification[] = []
  if (isDemoMode) {
    computedNotifications.push({
      id: `demo-offline:${tenant}:${visibleWorkspace}`,
      icon: '⚠️',
      title: 'Demo mode active',
      description: 'Live backend is unavailable; this view uses sample data.',
      screen: 'intune',
    })
  } else if (!isMdmSyncFresh) {
    computedNotifications.push({
      id: `sync-delayed:${tenant}:${workspace}`,
      icon: '⚠️',
      title: 'Intune sync needs attention',
      description: latestMdmSyncAt
        ? `Last device sync was ${formatCompactRelativeTime(latestMdmSyncAt)}.`
        : 'No device synchronization timestamp is available.',
      screen: 'intune',
    })
  }
  devices.filter((device) => device.approval === 'Pending').forEach((device) => {
    computedNotifications.push({
      id: `approval:${device.recordId}`,
      icon: '📱',
      title: 'Approval required',
      description: `${device.name} · ${device.owner} is awaiting a decision.`,
      screen: 'approvals',
      deviceId: device.recordId,
    })
  })
  devices.filter((device) => device.compliance !== 'Compliant').forEach((device) => {
    computedNotifications.push({
      id: `compliance:${device.recordId}`,
      icon: '🛡️',
      title: 'Device security needs review',
      description: `${device.name} is ${device.compliance.toLowerCase()}.`,
      screen: 'compliance',
      deviceId: device.recordId,
    })
  })
  audit.filter((event) => event.outcome === 'Denied' || event.outcome === 'Review').slice(0, 3).forEach((event) => {
    computedNotifications.push({
      id: `audit:${event.eventId}`,
      icon: '🧾',
      title: 'Activity needs review',
      description: `${friendlyAuditAction(event.action)} · ${event.target}`,
      screen: 'audit',
      auditSearch: event.correlationId,
    })
  })
  const workspacePortalAlerts: PortalNotification[] = workspaceAlerts.map((alert) => ({
      id: alert.id,
      alertId: alert.id,
      icon: alert.alertType === 'Approval' ? '📱' : alert.alertType === 'Compliance' ? '🛡️' : alert.alertType === 'Device data' ? '⚠️' : '🧾',
      title: alert.title,
      description: alert.description,
      screen: alert.alertType === 'Approval'
        ? 'approvals'
        : alert.alertType === 'Compliance'
          ? 'compliance'
          : alert.alertType === 'Device data'
            ? 'intune'
            : 'audit',
      ...(alert.targetId ? { deviceId: alert.targetId } : {}),
      ...(alert.alertType === 'Activity' ? { auditSearch: alert.correlationId } : {}),
      status: alert.status,
      alertType: alert.alertType,
      occurredAt: alert.occurredAt,
    }))
  const notifications: PortalNotification[] = isDemoMode
    ? computedNotifications
    : workspacePortalAlerts.filter((alert) => alert.status === 'Active')

  async function openDevice(device: Device) {
    setReviewDeviceId(null)
    setSelectedDeviceId(device.recordId)
    navigate('detail', 'all', device.id)
    if (isDemoMode) {
      setDetailLoading(false)
      return
    }
    setDetailLoading(true)
    try {
      const record = await getDevice(getApiScope(tenant, workspace), device.recordId)
      const detailedDevice = mapDevice(record)
      setDevices((current) => current.map((item) => item.recordId === detailedDevice.recordId ? detailedDevice : item))
      setSelectedDeviceId(detailedDevice.recordId)
      setApiError('')
    } catch (error) {
      setApiError('Could not load this device record. No changes were made.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function applyInventoryLifecycleAction(device: Device, action: 'Suspend' | 'Revoke', reason: string) {
    if (isBuiltInSampleMode) return
    const outcome = action === 'Suspend' ? 'suspended' : 'revoked'
    if (isDemoMode) {
      setDevices((current) => current.map((item) => item.recordId === device.recordId
        ? action === 'Suspend'
          ? { ...item, lifecycleState: 'Suspended' }
          : { ...item, approval: 'Revoked' }
        : item))
      setAudit((current) => [createDemoAuditEvent(
        action === 'Suspend' ? 'DEVICE_SUSPENDED' : 'DEVICE_REVOKED',
        device.name,
        reason,
        `${tenant} / ${demoWorkspace}`,
      ), ...current])
      setNotice(`Demo action: ${device.id} ${outcome} locally. No server-side change was made.`)
      window.setTimeout(() => setNotice(''), 5000)
      return
    }

    await submitDeviceLifecycleAction(getApiScope(tenant, workspace), device.recordId, action, reason)
    setNotice(`${device.id} ${outcome}. Audit event recorded.`)
    window.setTimeout(() => setNotice(''), 5000)
  }

  async function submitDecision(decision: 'Approved' | 'Rejected', justification: string) {
    if (isBuiltInSampleMode || !reviewDevice || !justification.trim()) return
    if (isDemoMode) {
      setDevices((current) => current.map((device) =>
        device.recordId === reviewDevice.recordId ? { ...device, approval: decision } : device))
      setAudit((current) => [createDemoAuditEvent(
        decision === 'Approved' ? 'DEVICE_APPROVED' : 'DEVICE_REJECTED',
        reviewDevice.name,
        justification.trim(),
        `${tenant} / ${demoWorkspace}`,
      ), ...current])
      setReviewDeviceId(null)
      setNotice(`Demo action: ${reviewDevice.name} locally marked ${decision.toLowerCase()}. No server-side decision was made.`)
      window.setTimeout(() => setNotice(''), 5000)
      return
    }
    await submitDeviceDecision(getApiScope(tenant, workspace), reviewDevice.recordId, decision, justification.trim())
    setReviewDeviceId(null)
    setNotice(`${reviewDevice.name} ${decision.toLowerCase()}. Audit event recorded.`)
    setReloadToken((current) => current + 1)
    window.setTimeout(() => setNotice(''), 4200)
  }

  async function submitApprovalReviewDecision(
    device: Device,
    action: ApprovalConfirmation['action'],
    reason: string,
    options: ApprovalDecisionOptions,
  ): Promise<ApprovalConfirmation> {
    if (isBuiltInSampleMode) throw new Error('The built-in sample data is read-only.')
    const trimmedReason = reason.trim()
    if (trimmedReason.length < 12) throw new Error('Please enter a reason with at least 12 characters.')

    let updatedDevice = device
    let newState: string = device.approval
    if (action === 'Suspended') {
      if (isDemoMode) {
        updatedDevice = { ...device, lifecycleState: 'Suspended' }
        setAudit((current) => [createDemoAuditEvent('DEVICE_SUSPENDED', device.name, trimmedReason, `${tenant} / ${demoWorkspace}`), ...current])
      } else {
        updatedDevice = mapDevice(await submitDeviceLifecycleAction(getApiScope(tenant, workspace), device.recordId, 'Suspend', trimmedReason))
      }
      newState = 'Suspended'
    } else if (action === 'Remediation requested') {
      if (isDemoMode) {
        setAudit((current) => [createDemoAuditEvent('DEVICE_REMEDIATION_REQUESTED', device.name, trimmedReason, `${tenant} / ${demoWorkspace}`), ...current])
      } else {
        updatedDevice = mapDevice(await requestDeviceRemediation(getApiScope(tenant, workspace), device.recordId, trimmedReason))
      }
      newState = 'Pending · fix requested'
    } else {
      if (action === 'Approved' && device.compliance === 'Non-compliant'
        && !window.confirm('This device does not meet security rules. Approve anyway?')) {
        throw new Error('Approval cancelled. No decision was saved.')
      }
      if (isDemoMode) {
        updatedDevice = { ...device, approval: action }
        setAudit((current) => [createDemoAuditEvent(
          action === 'Approved' ? 'DEVICE_APPROVED' : 'DEVICE_REJECTED',
          device.name,
          trimmedReason,
          `${tenant} / ${demoWorkspace}`,
        ), ...current])
      } else {
        updatedDevice = mapDevice(await submitDeviceDecision(
          getApiScope(tenant, workspace),
          device.recordId,
          action,
          trimmedReason,
          options,
        ))
      }
      newState = updatedDevice.approval
    }

    setDevices((current) => current.map((item) => item.recordId === device.recordId ? updatedDevice : item))
    const scope = [options.workspaceScope, options.applicationScope].filter(Boolean).join(' · ')
      || `${tenant} / ${isDemoMode ? demoWorkspace : workspace}`
    return {
      deviceId: device.id,
      action,
      decidedAt: isDemoMode ? new Date().toISOString() : updatedDevice.updatedAt,
      actor: userEmail || 'Customer IT Administrator',
      scope,
      reason: trimmedReason,
      policyVersion: device.policyVersion,
      newState,
    }
  }

  async function testPwaAccess(device: Device, requestedAppId: string): Promise<AccessEvaluationResponse> {
    const scope = getApiScope(tenant, workspace)
    const result = await evaluatePwaAccess(scope, {
      deviceId: device.recordId,
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      userId: device.ownerUserId,
      requestedAppId,
      requestedAction: 'pwa.access',
      actorDisplayName: userEmail || 'Portal operator',
    })
    setReloadToken((current) => current + 1)
    return result
  }

  async function runProviderSync(
    providerId: MdmProviderId,
    simulateFailure = false,
  ): Promise<MdmSyncHistoryItem> {
    if (isBuiltInSampleMode) throw new Error('The built-in sample data is read-only.')
    setIsSyncing(true)
    try {
      const result = await syncMdmProvider(getApiScope(tenant, workspace), providerId, simulateFailure)
      setReloadToken((current) => current + 1)
      setNotice(result.outcome === 'Completed'
        ? `${result.providerName} sync completed. ${result.devicesUpdated} device(s) updated.`
        : `${result.providerName} sync failed. ${result.errorMessage}`)
      window.setTimeout(() => setNotice(''), 5000)
      return result
    } finally {
      setIsSyncing(false)
    }
  }

  async function runIntuneSync() {
    if (isBuiltInSampleMode) return
    setApiError('')
    try {
      await runProviderSync('intune')
    } catch {
      setApiError("Couldn't sync device data. Try again.")
    }
  }

  async function exportAudit(format: 'csv' | 'json', filters: AuditExportFilters = {}) {
    setExportingAudit(true)
    setApiError('')
    try {
      if (isDemoMode) {
        downloadDemoAuditExport(audit, format)
        setNotice(`Demo audit ${format.toUpperCase()} export downloaded. Sample records only.`)
        window.setTimeout(() => setNotice(''), 5000)
        return
      }
      await downloadAuditExport(getApiScope(tenant, workspace), format, filters)
      setNotice(`Audit ${format.toUpperCase()} export downloaded. Export event recorded.`)
      setReloadToken((current) => current + 1)
      window.setTimeout(() => setNotice(''), 5000)
    } catch (error) {
      setApiError('We couldn’t download the audit file. No export was completed.')
    } finally {
      setExportingAudit(false)
    }
  }

  function openRemoteCommand(device: Device, initialCommand: RemoteCommand = 'LOCK') {
    void initialCommand
    setRemoteCommandDevice(device)
    navigate('commands')
  }

  function switchDemoWorkspace(next: DemoWorkspace) {
    demoWorkspaceRef.current = next
    setDemoWorkspace(next)
    let demoData: { devices: Device[]; audit: AuditEvent[] }
    if (isBuiltInSampleMode) {
      demoData = { devices: createDemoDevices(next), audit: createDemoAudit() }
    } else {
      try {
        demoData = loadDemoWorkspaceData(tenant, next)
        setApiError('')
      } catch (storageError) {
        console.error('Unable to restore saved demo data.', storageError)
        demoData = { devices: createDemoDevices(next), audit: createDemoAudit() }
        setApiError('Saved demo data could not be restored; the initial sample data is shown.')
      }
    }
    setDevices(demoData.devices)
    setAudit(demoData.audit)
    setDemoDataScope(isBuiltInSampleMode ? null : { tenant, workspace: next })
    setSelectedDeviceId(demoData.devices[0]?.recordId ?? '')
    setReviewDeviceId(null)
    setNotice(`Demo workspace switched to ${next}.`)
    window.setTimeout(() => setNotice(''), 4000)
  }

  function switchTenant(nextTenant: string) {
    setTenant(nextTenant)
    if (!isDemoMode) return
    if (!isBuiltInSampleMode) setUserEmail(getDemoProfileEmail(nextTenant))
    let demoData: { devices: Device[]; audit: AuditEvent[] }
    if (isBuiltInSampleMode) {
      demoData = { devices: createDemoDevices(demoWorkspace), audit: createDemoAudit() }
    } else {
      try {
        demoData = loadDemoWorkspaceData(nextTenant, demoWorkspace)
        setApiError('')
      } catch (storageError) {
        console.error('Unable to restore saved demo data.', storageError)
        demoData = { devices: createDemoDevices(demoWorkspace), audit: createDemoAudit() }
        setApiError('Saved demo data could not be restored; the initial sample data is shown.')
      }
    }
    setDevices(demoData.devices)
    setAudit(demoData.audit)
    setDemoDataScope(isBuiltInSampleMode ? null : { tenant: nextTenant, workspace: demoWorkspace })
    setSelectedDeviceId(demoData.devices[0]?.recordId ?? '')
    setReviewDeviceId(null)
  }

  function resetDemoData() {
    if (!isDemoMode) return
    try {
      window.localStorage.removeItem(demoStateStorageKey(tenant, demoWorkspace))
    } catch (storageError) {
      console.error('Unable to clear saved demo data.', storageError)
      setApiError('Saved demo data could not be cleared in this browser.')
      return
    }
    const sampleDevices = createDemoDevices(demoWorkspace)
    setDevices(sampleDevices)
    setAudit(createDemoAudit())
    setSelectedDeviceId(sampleDevices[0]?.recordId ?? '')
    setReviewDeviceId(null)
    setApiError('')
    setNotice('Demo data has been restored to its initial state.')
    window.setTimeout(() => setNotice(''), 5000)
  }

  function navigate(next: Screen, deviceFilter: DeviceInventoryFilter = 'all', deviceId?: string) {
    if (next === 'devices') setDeviceInventoryFilter(deviceFilter)
    const routeDeviceId = next === 'signals' ? deviceId : deviceId ?? selectedDeviceId
    const nextPath = screenPath(next, routeDeviceId)
    if (next === 'signals' && deviceId) {
      const activityDevice = devices.find((device) => device.id === deviceId || device.recordId === deviceId)
      if (activityDevice) setSelectedDeviceId(activityDevice.recordId)
    }
    if (window.location.pathname !== nextPath || window.location.search || window.location.hash) {
      window.history.pushState(null, '', nextPath)
    }
    setScreen(next)
    setApprovalRouteDeviceId(next === 'approvalReview' ? deviceId ?? '' : '')
    setMobileNavOpen(false)
    setAdminMenuOpen(false)
  }

  function openNotification(notification: PortalNotification) {
    if (notification.deviceId) {
      const device = devices.find((item) => item.recordId === notification.deviceId)
      if (device) {
        setSelectedDeviceId(device.recordId)
        if (notification.screen === 'approvals') {
          navigate('approvalReview', 'all', device.id)
          setIsNotificationsOpen(false)
          return
        }
      }
    }
    if (notification.auditSearch) requestAuditSearch(notification.auditSearch)
    navigate(notification.screen)
    setIsNotificationsOpen(false)
  }

  async function markAllAlertsRead() {
    if (isDemoMode) {
      setHasUnreadNotifications(false)
      return
    }
    try {
      await acknowledgeAllWorkspaceAlerts(getApiScope(tenant, workspace), 'Marked all current alerts as reviewed.')
      setHasUnreadNotifications(false)
      setReloadToken((current) => current + 1)
      setAlertsError('')
    } catch {
      setAlertsError("Couldn't update alerts, try again.")
    }
  }

  async function acknowledgeAlert(notification: PortalNotification) {
    if (isDemoMode || !notification.alertId) {
      setHasUnreadNotifications(false)
      return
    }
    try {
      await acknowledgeWorkspaceAlert(
        getApiScope(tenant, workspace),
        notification.alertId,
        'Reviewed this workspace alert.',
      )
      setReloadToken((current) => current + 1)
      setAlertsError('')
    } catch {
      setAlertsError("Couldn't update alerts, try again.")
    }
  }

  function requestAuditSearch(query: string) {
    setAuditSearchRequest((current) => ({ query, version: current.version + 1 }))
  }

  function signOut() {
    sessionStorage.removeItem('gatelogiq.sample-session')
    setProfileMenuOpen(false)
    setIsNotificationsOpen(false)
    setIsSearchOpen(false)
    setIsAuthenticated(false)
    setBackendStatus('offline')
    setIsBuiltInSampleMode(false)
    setIsDemoMode(false)
    setUserEmail('')
    setUserDisplayName('')
    setUserId('')
    setUserRole('Auditor')
    window.history.replaceState(null, '', '/login')
    setScreen('dashboard')
    void signOutPortalUser().catch((error: unknown) => console.warn('Unable to revoke the portal session.', error))
  }

  async function signIn(email: string, password: string) {
    if (isDevelopment) {
      sessionStorage.setItem('gatelogiq.sample-session', 'signed-in')
      setUserEmail('alex.mercer@acme.io')
      setUserDisplayName('Customer IT Administrator')
      setUserId('dddddddd-dddd-4ddd-8ddd-dddddddddddd')
      setUserRole('SystemAdmin')
      setBackendStatus('checking')
    } else {
      const user = await signInPortalUser(email, password)
      setUserEmail(user.email)
      setUserDisplayName(user.displayName)
      setUserId(user.id)
      setUserRole(user.role)
      setBackendStatus('ready')
      setLoginError('')
    }

    setIsLoading(true)
    setDevices([])
    setAudit([])
    setDashboardMetrics(null)
    setIsBuiltInSampleMode(false)
    setIsDemoMode(false)
    setIsAuthenticated(true)
    window.history.replaceState(null, '', '/dashboard')
    setScreen('dashboard')
  }

  function retryBackend() {
    setIsBuiltInSampleMode(false)
    setIsDemoMode(false)
    setBackendStatus('checking')
    setIsLoading(true)
    setBackendRetryToken((current) => current + 1)
  }

  function showBuiltInSampleData() {
    if (!isDevelopment) {
      setBackendStatus('offline')
      setApiError('Sample data preview is only available in local development.')
      return
    }

    const sampleDevices = createDemoDevices('Engineering')
    setTenant('Acme Corporation')
    setWorkspace('Production')
    setDemoWorkspace('Engineering')
    demoWorkspaceRef.current = 'Engineering'
    setDevices(sampleDevices)
    setAudit(createDemoAudit())
    setDashboardMetrics(null)
    setManagedWorkspaces([])
    setWorkspaceAlerts([])
    setMdmOverview(null)
    setDemoDataScope(null)
    setIsDemoMode(true)
    setIsBuiltInSampleMode(true)
    setIsLoading(false)
    setApiError('')
    setScreen('dashboard')
    window.history.replaceState(null, '', '/dashboard')
  }

  if (isAuthInitializing) return <main className="login-screen"><section className="login-card"><p role="status">Checking your sign-in…</p></section></main>
  if (!isAuthenticated) return <LoginPage onSignIn={signIn} isDevelopment={isDevelopment} initialError={loginError} />
  if (backendStatus === 'offline' && !isBuiltInSampleMode) return <main className="login-screen" aria-current="page">
    <div className="login-glow login-glow-left" />
    <div className="login-glow login-glow-right" />
    <section className="login-card" aria-labelledby="server-status-title">
      <div className="login-brand-mark"><ShieldCheck size={25} strokeWidth={1.9} /></div>
      <div className="login-brand-name">GateLogiq <span>DEVICE GOVERNANCE</span></div>
      <div className="login-heading">
        <h1 id="server-status-title">{isDevelopment ? 'The server is not running.' : 'The portal server is unavailable.'}</h1>
        <p>{isDevelopment ? 'Double-click start.bat, then press Retry.' : 'Please try again shortly or contact the portal administrator.'}</p>
      </div>
      <div className="login-form">
        <button type="button" className="login-submit" onClick={retryBackend}>Retry</button>
        {isDevelopment && <button type="button" className="button button-secondary" onClick={showBuiltInSampleData}>View with built-in sample data</button>}
      </div>
    </section>
  </main>

  return (
    <div className="app-shell app-shell-enter" data-time-zone={adminTimeZone} data-role={userRole}>
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><ShieldCheck size={19} strokeWidth={2.2} /></div>
          <div><span className="brand-name">GateLogiq</span><span className="brand-product">DEVICE GOVERNANCE</span></div>
          <button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)}><X size={18} /></button>
        </div>
        <>
          <div className="tenant-switcher">
            <span className="tenant-avatar">{tenant === 'Northwind Health' ? 'NH' : tenant === 'Contoso Group' ? 'CG' : 'AC'}</span>
            <label className="select-stack"><span>Tenant</span><select value={tenant} onChange={(event) => switchTenant(event.target.value)} aria-label="Tenant">
              {(userRole === 'SystemAdmin' ? ['Acme Corporation', 'Northwind Health', 'Contoso Group'] : [tenant]).map((name) => <option key={name}>{name}</option>)}
            </select></label>
            <ChevronDown size={15} className="select-chevron" />
          </div>
          <div className="workspace-switcher">
            <span className="workspace-label">WORKSPACE</span>
            <label className="workspace-select"><span className="workspace-indicator" /><select value={visibleWorkspace} onChange={(event) => isDemoMode
              ? switchDemoWorkspace(event.target.value as DemoWorkspace)
              : setWorkspace(event.target.value)} aria-label="Workspace">
              {isDemoMode
                ? ['Engineering', 'Operations UAE', 'Field Logistics'].map((name) => <option key={name}>{name}</option>)
                  : (managedWorkspaces.length ? managedWorkspaces : [
                    { id: '', name: 'Production', description: '', isEnabled: true, deviceCount: 0, peopleCount: 0, createdAt: '', updatedAt: '' },
                    { id: '', name: 'Engineering', description: '', isEnabled: true, deviceCount: 0, peopleCount: 0, createdAt: '', updatedAt: '' },
                    { id: '', name: 'Corporate', description: '', isEnabled: true, deviceCount: 0, peopleCount: 0, createdAt: '', updatedAt: '' },
                  ]).filter((item) => item.isEnabled || item.name === workspace).map(({ name }) => <option key={name}>{name}</option>)}
            </select><ChevronDown size={14} /></label>
          </div>
        </>
        <nav className="primary-nav" aria-label="Primary navigation">
          {navSections.map((section) => <div className="nav-group" key={section.title}>
            <div className="nav-heading">{section.title}</div>
            {section.links.filter(({ screen: target }) => target !== 'identity' || userRole === 'SystemAdmin').map(({ label, screen: target, icon: Icon, badge }) => {
              const isActive = target === screen
                || (screen === 'detail' && target === 'devices')
                || (screen === 'approvalReview' && target === 'approvals')
              return <button
                className={`nav-link ${isActive ? 'nav-active' : ''}`}
                key={label}
                onClick={() => navigate(target)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={17} strokeWidth={1.8} />
                  <span>{label}</span>
                  {badge && (badge === 'pending' ? pendingCount : notifications.length) > 0
                    && <span className="nav-badge">{badge === 'pending' ? pendingCount : notifications.length}</span>}
              </button>
            })}
          </div>)}
        </nav>
        <div className="sidebar-bottom">
          <div className={`sync-mini ${syncStatusClass}`} role="status" title={mdmOverviewLoading ? 'Checking the latest shared device-data status.' : isMdmSyncFresh ? 'The latest successful device sync is recent.' : 'The latest successful device sync is more than 60 minutes old.'}>
            <span className="sync-mini-dot" aria-hidden="true" />
            <span>{`Device data: ${mdmOverviewLoading ? 'Checking…' : isMdmSyncFresh ? 'Up to date' : 'Needs update'} (${formatFullDateTime(latestMdmSyncAt)})`}</span>
          </div>
          <div className="profile-menu-wrapper" ref={profileMenuRef}>
            <button type="button" className="profile-row" aria-label="Open user profile details" aria-haspopup="dialog" aria-expanded={profileMenuOpen} aria-controls="profile-details" onClick={() => setProfileMenuOpen((open) => !open)}>
              <span className="profile-avatar">IT</span><span className="profile-copy"><strong title={userDisplayName}>{userDisplayName}</strong><small title={userEmail}>{userEmail}</small><small>{userRole === 'SystemAdmin' ? 'System administrator' : userRole === 'WorkspaceAdmin' ? 'Workspace administrator' : 'Read-only'}</small></span><MoreHorizontal size={18} />
            </button>
            {profileMenuOpen && <div className="profile-popover" id="profile-details" role="dialog" aria-label="User profile details">
              <div className="profile-popover-details"><span className="profile-popover-avatar">IT</span><span className="profile-popover-copy"><strong>{userDisplayName}</strong><small>{userEmail}</small><span className="profile-role-badge">{userRole === 'SystemAdmin' ? 'System administrator' : userRole === 'WorkspaceAdmin' ? 'Workspace administrator' : 'Read-only'}</span></span></div>
            </div>}
          </div>
        </div>
      </aside>
      {mobileNavOpen && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <div className="main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open navigation" title="Open the module menu" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumb"><span>{tenant}</span><span className="scope-workspace">{visibleWorkspace}</span><span className="environment-tag">DEV</span><ChevronRight size={14} /><strong>{screenTitle[screen]}</strong></div>
          <div className="topbar-actions">
            <button className="global-search" type="button" onClick={() => { setSearchQuery(''); setIsSearchOpen(true) }} aria-label="Search devices, users, and modules" title="Search devices, people, modules, and audit activity in this workspace."><Search size={16} /><span>Search anything</span></button>
            <button
              ref={helpButtonRef}
              className="icon-button topbar-help"
              type="button"
              aria-label="Help"
              title="Open the Quick Guide."
              aria-haspopup="dialog"
              aria-expanded={isHelpOpen}
              aria-controls="help-dialog"
              onClick={() => {
                setIsSearchOpen(false)
                setIsNotificationsOpen(false)
                setIsHelpOpen(true)
              }}
            ><CircleHelp size={18} /></button>
            <div className="notification-anchor" ref={notificationMenuRef}>
              <button
                className="icon-button notification-button"
                type="button"
                aria-label="Notifications"
                title="View recent updates for this workspace."
                aria-haspopup="dialog"
                aria-expanded={isNotificationsOpen}
                aria-controls="notification-menu"
                onClick={() => setIsNotificationsOpen((open) => !open)}
              >
                <Bell size={18} />
                {hasUnreadNotifications && notifications.length > 0 && <span />}
              </button>
              {isNotificationsOpen && <section className="notification-menu" id="notification-menu" role="dialog" aria-label="Notifications">
                <header className="notification-menu-header">
                  <h2>Notifications</h2>
                  {canManageWorkspace && <button type="button" onClick={() => void markAllAlertsRead()} disabled={!hasUnreadNotifications || notifications.length === 0}>Mark as read</button>}
                </header>
                <div className="notification-list">
                  {notifications.length === 0
                    ? <p className="notification-empty">You’re all caught up for {tenant} / {visibleWorkspace}.</p>
                    : notifications.map((notification) => <button
                      type="button"
                      className="notification-item notification-action"
                      key={notification.id}
                      onClick={() => openNotification(notification)}
                    >
                      <span className="notification-emoji" aria-hidden="true">{notification.icon}</span>
                      <span><strong>{notification.title}</strong><small>{notification.description}</small></span>
                      <ChevronRight size={16} />
                    </button>)}
                </div>
              </section>}
            </div>
            <div className="topbar-admin">
              <button type="button" className="admin-menu-trigger" aria-haspopup="menu" aria-expanded={adminMenuOpen} onClick={() => setAdminMenuOpen((open) => !open)}>
                <span className="profile-avatar">IT</span><span>Admin</span><ChevronDown size={14} />
              </button>
              {adminMenuOpen && <div className="admin-menu" role="menu" aria-label="Administration">
                <button type="button" role="menuitem" onClick={() => { setAdminMenuOpen(false); signOut() }}><LogOut size={15} /><span>Sign out</span></button>
              </div>}
            </div>
          </div>
        </header>

        <ModuleErrorBoundary key={screen}>
        <main className="page-content">
          {isBuiltInSampleMode
            ? <div className="connection-banner connection-banner-demo" role="status">
              <span className="connection-banner-icon"><MonitorCog size={18} /></span>
              <div><strong>Showing built-in sample data.</strong><span>The server is not running, so changes are not saved.</span></div>
              <button type="button" className="button button-secondary" onClick={retryBackend}>Retry</button>
            </div>
            : screen === 'applications'
            ? null
            : isDemoMode && screen !== 'intune'
            ? <details className="connection-banner connection-banner-demo" aria-label="Sample data status">
              <summary className="connection-demo-summary">
                <span className="connection-banner-icon"><MonitorCog size={18} /></span>
                <span className="connection-demo-copy"><strong>Demo data</strong><small>{connectionRetryMessage ? 'Live connection unavailable · Sample records' : 'Sample records · Actions stay in this browser'}</small></span>
                <span className="connection-demo-toggle">Why am I seeing this?</span><ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div className="connection-banner-details">
                <p>{connectionRetryMessage || 'The live service is unavailable. This workspace uses sample records; changes stay in this browser and no real devices are changed.'}</p>
                <div className="connection-banner-actions">
                  <button className="button button-secondary" title="Try loading live records again." onClick={() => setReloadToken((current) => current + 1)} disabled={isLoading}>Retry connection</button>
                  <button className="button button-secondary" title="Restore the original sample records in this browser." onClick={resetDemoData}>Reset sample data</button>
                </div>
              </div>
            </details>
            : <div className={`connection-banner ${isLoading || mdmOverviewLoading ? '' : isMdmSyncFresh ? 'connection-banner-healthy' : 'connection-banner-stale'}`} role="status">
              <span className="connection-banner-icon">{isMdmSyncFresh ? <ShieldCheck size={18} /> : <AlertTriangle size={18} />}</span>
              <div><strong>{isLoading || mdmOverviewLoading ? 'Checking device data…' : isMdmSyncFresh ? 'Device data is up to date' : 'Device data needs update'}</strong>
                <span>{screen !== 'intune' ? connectionRetryMessage || apiError || (isLoading ? 'Loading the selected tenant and workspace.' : `Last successful sync: ${formatFullDateTime(latestMdmSyncAt)}.`) : `Last successful sync: ${formatFullDateTime(latestMdmSyncAt)}.`}</span>
              </div>
              {!isLoading && !mdmOverviewLoading && !isMdmSyncFresh && mdmOverview?.canManage && <button className="button button-secondary" type="button" onClick={() => void runIntuneSync()} disabled={isSyncing}>
                <RefreshCw size={14} className={isSyncing ? 'sync-spinning' : undefined} />{isSyncing ? 'Syncing…' : 'Sync now'}
              </button>}
            </div>}

          {apiError && screen !== 'applications' && screen !== 'intune' && <div className="friendly-error" role="alert"><AlertTriangle size={17} /><span>{apiError}</span><button type="button" aria-label="Dismiss message" onClick={() => setApiError('')}><X size={15} /></button></div>}
          {isLoading && screen !== 'dashboard' && screen !== 'compliance' && screen !== 'signals' && screen !== 'applications' && screen !== 'intune' && <div className="loading-state" role="status">Loading devices in {visibleWorkspace}…</div>}

          {screen === 'dashboard' && <DashboardPage
            devices={devices}
            audit={audit}
            metrics={dashboardMetrics}
            alertCount={notifications.length}
            tenant={tenant}
            workspace={visibleWorkspace}
            isDemoMode={isDemoMode}
            isBuiltInSampleMode={isBuiltInSampleMode}
            isLoading={isLoading}
            error={apiError}
            isSyncing={isSyncing}
            onNavigate={navigate}
            onRetry={() => setReloadToken((current) => current + 1)}
            onSync={() => void runIntuneSync()}
            onWorkspaceChange={(nextWorkspace) => isDemoMode
              ? switchDemoWorkspace(nextWorkspace as DemoWorkspace)
              : setWorkspace(nextWorkspace)}
          />}
          {screen === 'identity' && <IdentityRolesPage
            email={userEmail}
            tenant={tenant}
            workspace={visibleWorkspace}
            userRole={userRole}
            workspaces={managedWorkspaces}
            currentUserId={userId}
            isReadOnly={isBuiltInSampleMode}
          />}
          {screen === 'scope' && <WorkspaceTenantsPage
            tenant={tenant}
            userRole={userRole}
            workspace={visibleWorkspace}
            workspaces={managedWorkspaces}
            loading={workspacesLoading}
            error={workspacesError}
            canManage={workspacesCanManage}
            isDemoMode={isDemoMode}
            onTenantChange={switchTenant}
            onWorkspaceChange={(next) => isDemoMode ? switchDemoWorkspace(next as DemoWorkspace) : setWorkspace(next)}
            onWorkspacesChange={(next) => {
              registerWorkspaceScopes(next)
              setManagedWorkspaces(next)
            }}
            onRetry={() => setReloadToken((current) => current + 1)}
          />}
          {screen === 'approvals' && <ApprovalsPage devices={devices} workspace={visibleWorkspace} isDemoMode={isDemoMode} canManage={canManageWorkspace} onReview={(device) => navigate('approvalReview', 'all', device.id)} />}
          {screen === 'approvalReview' && !isLoading && <ApprovalReviewPage
            device={devices.find((device) => device.id === approvalRouteDeviceId) ?? null}
            isDemoMode={isDemoMode}
            canManage={canManageWorkspace}
            onBack={() => navigate('approvals')}
            onSubmit={submitApprovalReviewDecision}
          />}
          {screen === 'devices' && <DevicesPage
            devices={devices}
            isDemoMode={isDemoMode}
            canManage={canManageWorkspace}
            initialFilter={deviceInventoryFilter}
            isLoading={isLoading}
            error={apiError}
            syncIsStale={!isMdmSyncFresh}
            onOpenDevice={openDevice}
            onOpenActivity={(device) => navigate('signals', 'all', device.id)}
            onReview={(device, decision) => {
              setReviewInitialDecision(decision)
              setReviewDeviceId(device.id)
            }}
            onLifecycleAction={applyInventoryLifecycleAction}
            onMdmCommand={openRemoteCommand}
            onRetry={() => setReloadToken((current) => current + 1)}
          />}
          {screen === 'intune' && <IntunePage tenant={tenant} workspace={workspace} onSync={runProviderSync} />}
          {screen === 'compliance' && <CompliancePage devices={devices} isDemoMode={isDemoMode} tenant={tenant} workspace={visibleWorkspace} isLoading={isLoading} error={apiError} onOpenDevice={openDevice} onRetry={() => setReloadToken((current) => current + 1)} />}
          {screen === 'applications' && <ApplicationsPage tenant={tenant} workspace={workspace} devices={devices} actorDisplayName={userEmail} isDemoMode={isDemoMode} canManage={canManageWorkspace} />}
          {screen === 'detail' && detailLoading && <div className="loading-state" role="status">Loading device details…</div>}
          {screen === 'detail' && !detailLoading && selectedDevice && <DeviceDetail device={selectedDevice} tenant={tenant} workspace={workspace} canManage={canManageWorkspace} onBack={() => navigate('devices')} onOpenActivity={(device) => navigate('signals', 'all', device.id)} onRemoteCommand={openRemoteCommand} />}
          {screen === 'detail' && !detailLoading && !selectedDevice && <div className="executive-empty detail-empty" role="status">
            <p>This device isn’t available in the selected workspace.</p>
            <button type="button" className="button button-secondary" onClick={() => navigate('devices')}>Back to Devices</button>
          </div>}
          {screen === 'audit' && <AuditPage events={audit} isDemoMode={isDemoMode} scope={getApiScope(tenant, workspace)} onExport={exportAudit} exporting={exportingAudit} initialSearch={auditSearchRequest.query} searchRequestVersion={auditSearchRequest.version} />}
          {screen === 'access' && <PwaAccessPage devices={devices} tenant={tenant} workspace={workspace} selectedDeviceId={selectedDeviceId} onSelectDevice={setSelectedDeviceId} onEvaluate={testPwaAccess} onNavigate={navigate} />}
          {screen === 'signals' && <SignalsPage
            devices={devices}
            selectedDeviceId={selectedDeviceId}
            tenant={tenant}
            workspace={workspace}
            audit={audit}
            isDemoMode={isDemoMode}
            isLoading={isLoading}
            error={apiError}
            onSelectDevice={(deviceId) => {
              const device = devices.find((item) => item.id === deviceId)
              if (!device) return
              setSelectedDeviceId(device.recordId)
              navigate('signals', 'all', device.id)
            }}
            onRetry={() => setReloadToken((current) => current + 1)}
          />}
          {screen === 'tracking' && <TrackingPolicyPage devices={devices} tenant={tenant} workspace={visibleWorkspace} isDemoMode={isDemoMode} />}
          {screen === 'commands' && <RemoteCommandsPage
            devices={devices}
            tenant={tenant}
            workspace={workspace}
            canManage={mdmOverview?.canManage ?? false}
            initialDevice={remoteCommandDevice}
            onClosePanel={() => setRemoteCommandDevice(null)}
            onChanged={() => setReloadToken((current) => current + 1)}
            devicesLoading={isLoading}
            devicesError={apiError}
            onRetry={() => setReloadToken((current) => current + 1)}
          />}
          {screen === 'alerts' && <AlertsPage alerts={isDemoMode ? computedNotifications : workspacePortalAlerts} hasUnread={hasUnreadNotifications} canManage={canManageWorkspace} isLoading={alertsLoading} error={alertsError} onMarkRead={markAllAlertsRead} onAcknowledge={acknowledgeAlert} onOpen={openNotification} onRetry={() => setReloadToken((current) => current + 1)} />}
          {screen === 'reports' && <ReportsPage isDemoMode={isDemoMode} canExport={userRole !== 'Auditor'} scope={getApiScope(tenant, workspace)} />}
          {screen === 'settings' && <SettingsPage
            onNavigate={navigate}
            tenant={tenant}
            workspace={visibleWorkspace}
            onTimeZoneChange={(value) => {
              configuredTimeZoneId = value
              setAdminTimeZone(value)
            }}
          />}
        </main>
        </ModuleErrorBoundary>
        <footer className="page-footer"><span>GateLogiq Device Governance</span><span>Company: {tenant} <i /> Workspace: {visibleWorkspace}</span></footer>
      </div>

      {isSearchOpen && <div className="modal-backdrop search-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsSearchOpen(false) }}>
        <section className="search-dialog" role="dialog" aria-modal="true" aria-labelledby="global-search-title">
          <header className="search-dialog-header">
            <div><Search size={19} /><h2 id="global-search-title">Search</h2></div>
            <button className="icon-button" type="button" aria-label="Close search" onClick={() => setIsSearchOpen(false)}><X size={18} /></button>
          </header>
          <label className="global-search-input">
            <Search size={18} />
            <input
              autoFocus
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search devices, users, modules, or audit logs..."
              aria-label="Search devices, users, modules, or audit logs"
            />
            <kbd>ESC</kbd>
          </label>
          <div className="global-search-results" aria-live="polite">
            {!searchTerm && <p className="global-search-hint">Search devices, people, modules, or activity in the selected company and workspace.</p>}
            {searchTerm && matchingModules.length === 0 && matchingDevices.length === 0 && matchingAuditEvents.length === 0 && <p className="global-search-hint">No devices, modules, or audit events match “{searchQuery.trim()}”.</p>}
            {matchingModules.length > 0 && <>
              <h3>Modules</h3>
              {matchingModules.map(({ label, screen: target, icon: Icon }) => <button
                type="button"
                className="global-search-result"
                key={target}
                onClick={() => { navigate(target); setIsSearchOpen(false) }}
              >
                <span className="global-search-result-icon"><Icon size={17} /></span>
                <span><strong>{label}</strong><small>{screenTitle[target]}</small></span>
                <ChevronRight size={16} />
              </button>)}
            </>}
            {matchingDevices.length > 0 && <>
              <h3>Devices</h3>
              {matchingDevices.map((device) => <button
                type="button"
                className="global-search-result"
                key={device.recordId}
                onClick={() => { setIsSearchOpen(false); void openDevice(device) }}
              >
                <span className="global-search-result-icon"><DeviceGlyph kind={device.kind} /></span>
                <span><strong>{device.name}</strong><small>{device.owner} · {device.id}</small></span>
                <ChevronRight size={16} />
              </button>)}
            </>}
            {matchingAuditEvents.length > 0 && <>
              <h3>Audit logs</h3>
              {matchingAuditEvents.map((event) => <button
                type="button"
                className="global-search-result"
                key={event.eventId}
                onClick={() => {
                  requestAuditSearch(event.correlationId)
                  navigate('audit')
                  setIsSearchOpen(false)
                }}
              >
                <span className="global-search-result-icon"><FileClock size={17} /></span>
                <span><strong>{friendlyAuditAction(event.action)}</strong><small>{event.target} · {event.actor} · {event.correlationId}</small></span>
                <ChevronRight size={16} />
              </button>)}
            </>}
          </div>
        </section>
      </div>}

      {isHelpOpen && <div
        className="modal-backdrop help-modal-backdrop"
        onMouseDown={(event) => { if (event.target === event.currentTarget) setIsHelpOpen(false) }}
      >
        <section className="help-dialog" id="help-dialog" role="dialog" aria-modal="true" aria-labelledby="help-dialog-title">
          <header className="help-dialog-header">
            <div><CircleHelp size={20} /><h2 id="help-dialog-title">Quick Guide</h2></div>
            <button
              ref={helpCloseButtonRef}
              className="icon-button"
              type="button"
              aria-label="Close help"
              onClick={() => setIsHelpOpen(false)}
            ><X size={18} /></button>
          </header>
          <div className="help-dialog-body">
            <section className="help-dialog-section">
              <h3>Start here</h3>
              <p>Start on Dashboard and follow the four access steps. Each module has a Quick guide. A tenant is a company; a workspace is a team or area within it. Choose both to see the records for that part of the organization.</p>
            </section>
            <section className="help-dialog-section">
              <h3>What the colors mean</h3>
              <ul className="help-status-list">
                <li><span className="help-status-dot help-status-healthy" aria-hidden="true" /><span><strong>Green:</strong> healthy, compliant, or approved.</span></li>
                <li><span className="help-status-dot help-status-review" aria-hidden="true" /><span><strong>Amber:</strong> waiting for review or needs attention.</span></li>
                <li><span className="help-status-dot help-status-action" aria-hidden="true" /><span><strong>Red:</strong> action required, rejected, or not compliant.</span></li>
                <li><span className="help-status-dot help-status-info" aria-hidden="true" /><span><strong>Blue:</strong> information or demo/sample data.</span></li>
              </ul>
            </section>
            <section className="help-dialog-section">
              <h3>Key words</h3>
              <ul>
                <li><strong>MDM:</strong> Mobile device management, the service that reports device information.</li>
                <li><strong>PWA:</strong> A website that can work like an installed app.</li>
                <li><strong>API:</strong> A way for apps and services to exchange information.</li>
                <li><strong>Compliance:</strong> Whether a device follows company security rules.</li>
                <li><strong>Audit log:</strong> A record of who did what and when.</li>
              </ul>
            </section>
            <section className="help-dialog-section">
              <h3>Common tasks</h3>
              <ul>
                <li>In Approvals, review a request, choose Approve or Reject, and enter a reason. The decision appears in Audit log.</li>
                <li>In Device inventory, find a device and open its details. Compliance shows whether it follows company security rules.</li>
                <li>In Applications, check the work apps. Use PWA Access Control to see if a device can open one. In demo mode, Remote Commands never reach real devices.</li>
                <li>Device activity shows recorded dates. Audit log shows recorded actions and can export them.</li>
              </ul>
            </section>
            <section className="help-dialog-section help-dialog-mode">
              <h3>Live service and demo data</h3>
              <p>{isDemoMode
                ? 'Demo data is active. Changes stay in this browser and are not sent to a live service.'
                : isLoading
                  ? 'The portal is connecting to the selected tenant and workspace.'
                  : apiError
                    ? 'Live records could not be loaded. Check the status message at the top of the page.'
                    : 'Your device and activity records are loaded from the connected service.'}</p>
              <p>In demo mode, device sync only updates sample dates; it does not connect to Microsoft Intune.</p>
            </section>
          </div>
        </section>
      </div>}

      {reviewDevice && <ReviewDialog key={`${reviewDevice.recordId}:${reviewInitialDecision}`} device={reviewDevice} isDemoMode={isDemoMode} initialDecision={reviewInitialDecision} onClose={() => setReviewDeviceId(null)} onOpenDevice={openDevice} onSubmit={submitDecision} />}
      {notice && <div className="toast" role="status"><Check size={17} />{notice}<button className="toast-close" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={15} /></button></div>}
    </div>
  )
}

type ModuleGuide = {
  purpose: string
  actions: string[]
  why: string
}

const moduleGuidance: Record<string, ModuleGuide> = {
  Dashboard: {
    purpose: 'Shows how many devices are in this workspace, what needs attention, and the next steps for checking app access.',
    actions: ['Check what needs attention', 'Follow the four steps for app access', 'Open a section to see more details'],
    why: 'Start here to see what needs attention and where to go next.',
  },
  'Device inventory': {
    purpose: 'A searchable list of devices, their owners, request status, security status, and recent activity.',
    actions: ['Find a device or owner', 'Filter by approval or readiness', 'Open a device to see its full record'],
    why: 'A current device list helps people make safe access and support decisions.',
  },
  Approvals: {
    purpose: 'Review requests from devices and decide whether to allow workspace access. Record a reason for each decision.',
    actions: ['Find a request by device or owner', 'Check the device identity and security status', 'Approve or reject with a reason'],
    why: 'A recorded decision makes it clear why a device was allowed or declined.',
  },
  'Pending Approval Queue': {
    purpose: 'Review requests from devices and decide whether to allow workspace access. Record a reason for each decision.',
    actions: ['Find a request by device or owner', 'Check the device identity and security status', 'Approve or reject with a reason'],
    why: 'A recorded decision makes it clear why a device was allowed or declined.',
  },
  Compliance: {
    purpose: 'Checks whether devices meet company security rules. Old device information may also need attention.',
    actions: ['See how many devices pass the checks', 'Open a device that needs attention', 'Review the example security rules'],
    why: 'Use current security information when deciding whether a device can access a work app.',
  },
  Applications: {
    purpose: 'Lists the work apps this portal checks, their web addresses and IDs, and which workspaces may use them.',
    actions: ['See which workspaces can use each app', 'Add an app to this browser’s demo list', 'Check whether a device can open a selected app'],
    why: 'The portal needs to know which app and workspace to check before it can decide access.',
  },
  'MDM Integrations': {
    purpose: 'MDM means mobile device management: a service that sends device information to this portal.',
    actions: ['See when device information was last updated', 'Check the selected company and workspace', 'Refresh live data or update demo timestamps'],
    why: 'Recent device information helps keep the device list accurate.',
  },
  'Device activity': {
    purpose: 'Shows separate records of device check-ins, user sign-ins, work-app use, and service requests.',
    actions: ['Choose a device', 'Check when each activity was recorded and its source', 'A missing date means no record was received; it does not automatically mean a problem'],
    why: 'Different systems record different events; keeping them separate avoids confusing device check-ins with user activity.',
  },
  'Audit log': {
    purpose: 'A history of recorded administrator actions and app-access decisions.',
    actions: ['Find events by person, device, or result', 'See who did what, when, and why', 'Copy a support reference or export the records'],
    why: 'A clear history helps explain what happened and supports follow-up.',
  },
  Alerts: {
    purpose: 'Collects items that may need follow-up, such as a request waiting for approval or a device security issue.',
    actions: ['Open an alert to see its related record', 'Mark alerts as reviewed', 'Start with the items that need attention'],
    why: 'Following up promptly can prevent access and device issues from being missed.',
  },
  Reports: {
    purpose: 'Downloads the device list and recorded activity for the selected company and workspace.',
    actions: ['Download the device list as a spreadsheet', 'Download activity as CSV or JSON', 'Check the selected company and workspace'],
    why: 'Clear records make reviews and handoffs easier.',
  },
  Settings: {
    purpose: 'A starting point for account, company, device-sync, app-access, and activity tools.',
    actions: ['Choose the company and workspace', 'Open a tool from the shortcut cards', 'Check which settings need a connected service'],
    why: 'Keeping common admin tools together makes them easier to find.',
  },
  'User and Role Administration': {
    purpose: 'Shows who is signed in and compares example view-only and administrator responsibilities.',
    actions: ['Review the account and active workspace', 'Compare the example roles', 'Check which sign-in details are only samples'],
    why: 'People should know what their account is expected to do.',
  },
  'Tenant and Workspace Management': {
    purpose: 'A tenant is a company. A workspace is a team or area within that company. Choose both to view the right records.',
    actions: ['Choose a company and workspace', 'Check which workspace is active', 'See whether the displayed records are samples'],
    why: 'Choosing the right company and team helps keep records separate.',
  },
  'PWA Access Control': {
    purpose: 'PWA means progressive web app: a website that can work like an installed app. This check shows whether a device meets the rules to open it.',
    actions: ['Choose a device and work app', 'Check whether the device meets the rules', 'Read why access was allowed or blocked'],
    why: 'The check helps explain whether a device is ready to use a protected work app.',
  },
  'Remote Command Console': {
    purpose: 'Requests a lock, retire, or wipe action for a device and records why it was requested.',
    actions: ['Choose a device and action', 'Confirm the request and give a reason', 'Check the device’s updated status'],
    why: 'A recorded request helps teams respond to lost or at-risk devices. Demo mode never controls a real device.',
  },
}

function PageHeading({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: React.ReactNode }) {
  const guidance = title === 'Applications' || title === 'PWA Access Control' || title === 'MDM Integrations'
    ? undefined
    : moduleGuidance[title]
  return <>
    <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1><p>{description}</p></div><div className="heading-actions">{children}</div></div>
    {guidance && <details className="module-guidance" aria-label={`${title} module guide`}>
      <summary className="module-guidance-summary"><span>Quick guide</span><small>Purpose, actions, and why it matters</small><ChevronDown size={16} /></summary>
      <div className="module-guidance-grid">
        <div className="module-guide-block"><span className="module-guide-label">PURPOSE</span><p>{guidance.purpose}</p></div>
        <div className="module-guide-block"><span className="module-guide-label">WHAT YOU CAN DO</span><ul>{guidance.actions.map((action) => <li key={action}>{action}</li>)}</ul></div>
        <div className="module-guide-block"><span className="module-guide-label">WHY IT MATTERS</span><p>{guidance.why}</p></div>
      </div>
    </details>}
  </>
}

const moduleSummaries: Record<Screen, string> = {
  dashboard: 'See what needs attention and how to check work-app access.',
  devices: 'Find a device and check its owner, request, security, and activity status.',
  approvals: 'Decide whether to allow a device request and record why.',
  approvalReview: 'Review a device request and record a decision.',
  compliance: 'See which devices meet company security rules.',
  applications: 'See the work apps and workspaces listed in this portal.',
  intune: 'Check when device information was last updated.',
  signals: 'Review device check-ins, sign-ins, and work-app activity.',
  tracking: 'Review device activity signals and tracking policy.',
  audit: 'See who did what, when, and why; export the records.',
  alerts: 'Find items that may need follow-up.',
  reports: 'Download the device list and activity records for this workspace.',
  settings: 'Open the admin tools available in this demo.',
  identity: 'See the signed-in account and compare example role responsibilities.',
  scope: 'Choose the company and team whose records are shown.',
  access: 'Check whether a device can open a selected work app.',
  commands: 'Request a device action; demo requests do not control real devices.',
  detail: 'Review a device’s status, activity dates, and identifiers.',
}

function getDeviceApplication(device: Device): string {
  const source = device.signals.find((signal) => signal.label === 'Session start')?.source.trim()
  return source && source !== 'Session service' && source !== 'Corporate identity provider'
    ? source
    : 'GateLogiq Workspace'
}

type ActivityTrendPoint = {
  date: Date
  label: string
  activeDevices: number
  pwaSessions: number
}

function activityBucketStart(date: Date, period: 'daily' | 'weekly'): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  if (period === 'weekly') start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return start
}

function activityBucketKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

function buildActivityTrend(devices: Device[], period: 'daily' | 'weekly'): ActivityTrendPoint[] {
  const today = activityBucketStart(new Date(), period)
  const count = period === 'daily' ? 7 : 8
  const points = Array.from({ length: count }, (_, index) => {
    const date = new Date(today)
    date.setDate(date.getDate() - (count - index - 1) * (period === 'daily' ? 1 : 7))
    return {
      date,
      label: new Intl.DateTimeFormat(undefined, period === 'daily'
        ? { weekday: 'short', day: 'numeric' }
        : { day: 'numeric', month: 'short' }).format(date),
      activeDevices: 0,
      pwaSessions: 0,
    }
  })
  const buckets = new Map(points.map((point) => [activityBucketKey(point.date), point]))
  for (const device of devices) {
    const latestActivity = latestActivityAt(device)
    if (latestActivity) {
      const point = buckets.get(activityBucketKey(activityBucketStart(new Date(latestActivity), period)))
      if (point) point.activeDevices += 1
    }
    const sessionStart = device.signals.find((signal) => signal.label === 'Session start')?.occurredAt
    if (sessionStart && !Number.isNaN(new Date(sessionStart).getTime())) {
      const point = buckets.get(activityBucketKey(activityBucketStart(new Date(sessionStart), period)))
      if (point) point.pwaSessions += 1
    }
  }
  return points
}

function DashboardPage({
  devices,
  audit,
  metrics,
  alertCount,
  tenant,
  workspace,
  isDemoMode,
  isBuiltInSampleMode,
  isLoading,
  error,
  isSyncing,
  onNavigate,
  onRetry,
  onSync,
  onWorkspaceChange,
}: {
  devices: Device[]
  audit: AuditEvent[]
  metrics: DashboardMetrics | null
  alertCount: number
  tenant: string
  workspace: string
  isDemoMode: boolean
  isBuiltInSampleMode: boolean
  isLoading: boolean
  error: string
  isSyncing: boolean
  onNavigate: (screen: Screen, deviceFilter?: DeviceInventoryFilter) => void
  onRetry: () => void
  onSync: () => void
  onWorkspaceChange: (workspace: string) => void
}) {
  const [trendPeriod, setTrendPeriod] = useState<'daily' | 'weekly'>('daily')
  const [applicationFilter, setApplicationFilter] = useState('All applications')
  const applications = [...new Set(devices.map(getDeviceApplication))].sort()
  const filteredTrendDevices = applicationFilter === 'All applications'
    ? devices
    : devices.filter((device) => getDeviceApplication(device) === applicationFilter)
  const trend = buildActivityTrend(filteredTrendDevices, trendPeriod)
  const hasTrendData = trend.some((point) => point.activeDevices > 0 || point.pwaSessions > 0)
  const chartMax = Math.max(1, ...trend.flatMap((point) => [point.activeDevices, point.pwaSessions]))
  const chartPoints = (key: 'activeDevices' | 'pwaSessions') => trend.map((point, index) => {
    const x = trend.length === 1 ? 360 : 42 + (index * 636) / (trend.length - 1)
    const y = 184 - (point[key] / chartMax) * 148
    return `${x},${y}`
  }).join(' ')
  const activityCounts: Record<ActivityClass, number> = metrics
    ? {
      activeToday: metrics.activeToday,
      recentlyActive: metrics.recentlyActive,
      inactive: metrics.inactive,
      dormant: metrics.dormant,
      neverUsed: metrics.neverUsed,
      unknown: metrics.unknown,
    }
    : {
      activeToday: devices.filter((device) => classifyActivity(device) === 'activeToday').length,
      recentlyActive: devices.filter((device) => classifyActivity(device) === 'recentlyActive').length,
      inactive: devices.filter((device) => classifyActivity(device) === 'inactive').length,
      dormant: devices.filter((device) => classifyActivity(device) === 'dormant').length,
      neverUsed: devices.filter((device) => classifyActivity(device) === 'neverUsed').length,
      unknown: devices.filter((device) => classifyActivity(device) === 'unknown').length,
    }
  const pendingCount = metrics?.pendingApproval ?? devices.filter((device) => device.approval === 'Pending').length
  const statusCards: {
    label: string
    count: number
    description: string
    filter: DeviceInventoryFilter
    icon: LucideIcon
    tone?: string
  }[] = [
    { label: 'Total enrolled', count: metrics?.totalEnrolled ?? devices.length, description: 'Every device in this workspace.', filter: 'all', icon: Smartphone },
    { label: 'Pending approval', count: pendingCount, description: 'Waiting for an administrator’s decision.', filter: 'pending', icon: Clock3, tone: 'manager-metric-warning' },
    { label: 'Approved', count: metrics?.approved ?? devices.filter((device) => device.approval === 'Approved').length, description: 'Approved to request work-app access.', filter: 'approved', icon: CheckCircle2 },
    { label: 'Non-compliant', count: metrics?.nonCompliant ?? devices.filter((device) => device.compliance === 'Non-compliant').length, description: 'Needs a security-policy review.', filter: 'noncompliant', icon: ShieldAlert, tone: 'manager-metric-danger' },
    { label: 'Suspended', count: metrics?.suspended ?? devices.filter((device) => device.lifecycleState === 'Suspended' || device.approval === 'Suspended').length, description: 'Temporarily blocked from workspace access.', filter: 'suspended', icon: LockKeyhole, tone: 'manager-metric-warning' },
    { label: 'Revoked', count: metrics?.revoked ?? devices.filter((device) => device.approval === 'Revoked').length, description: 'Access approval has been withdrawn.', filter: 'revoked', icon: X, tone: 'manager-metric-danger' },
    { label: 'Retired', count: metrics?.retired ?? devices.filter((device) => device.lifecycleState === 'Retired').length, description: 'No longer active in this workspace.', filter: 'retired', icon: Package },
  ]
  const activityCards: { label: string; key: ActivityClass; description: string }[] = [
    { label: 'Active today', key: 'activeToday', description: 'Used a work app in the last 24 hours.' },
    { label: 'Recently active', key: 'recentlyActive', description: 'Last used more than a day ago, within 7 days.' },
    { label: 'Inactive', key: 'inactive', description: 'Last used 7 to 30 days ago.' },
    { label: 'Dormant', key: 'dormant', description: 'No use recorded for more than 30 days.' },
    { label: 'Never used', key: 'neverUsed', description: 'No usage events have been recorded.' },
    { label: 'Unknown', key: 'unknown', description: 'Activity timestamps are unavailable.' },
  ]
  const lastSuccessfulSyncAt = metrics?.lastSuccessfulSyncAt ?? audit
    .filter((event) => /sync/i.test(event.action) && /success/i.test(event.outcome) && event.occurredAt)
    .reduce<string | null>((latest, event) =>
      event.occurredAt && (!latest || new Date(event.occurredAt) > new Date(latest)) ? event.occurredAt : latest, null)
  const staleProviderCount = metrics?.staleProviderData ?? devices.filter((device) =>
    !device.lastMdmSyncAt || Date.now() - new Date(device.lastMdmSyncAt).getTime() > 60 * 60_000).length
  const integrationErrorCount = metrics?.integrationErrors ?? audit.filter((event) =>
    /sync|integration/i.test(event.action) && (/failure|error|fail/i.test(event.outcome) || /failed|error/i.test(event.action))).length
  const queueBacklog = metrics?.queueBacklog ?? devices.filter((device) => !device.lastMdmSyncAt).length
  const needsAttention = devices.filter((device) =>
    device.approval === 'Pending' || device.compliance !== 'Compliant')
  const workspaceOptions = isDemoMode
    ? ['Engineering', 'Operations UAE', 'Field Logistics']
    : ['Production', 'Engineering', 'Corporate']
  const hasError = Boolean(error)
  const retryMessage = <button type="button" className="dashboard-retry" onClick={onRetry}>Couldn’t load, try again</button>

  return <>
    <PageHeading eyebrow="GOVERNANCE OVERVIEW" title="Dashboard" description={`Start with devices that need attention in ${tenant} · ${workspace}, then follow the four access steps.`}>
      <button type="button" className="button button-primary" onClick={() => onNavigate('devices')}><Smartphone size={15} /> View devices</button>
    </PageHeading>
    <section className="manager-metric-grid dashboard-status-grid" aria-label="Device status cards">
      {statusCards.map(({ label, count, description, filter, icon: Icon, tone }) => (
        <button
          type="button"
          className="manager-metric"
          key={label}
          title={hasError ? 'Try loading dashboard data again.' : `Filter the device list to ${label.toLowerCase()} devices.`}
          onClick={() => hasError ? onRetry() : onNavigate('devices', filter)}
          disabled={isLoading}
        >
          <span className={`manager-metric-icon ${tone ?? ''}`}><Icon size={18} /></span>
          <span>{label}</span>
          <strong>{isLoading ? <span className="dashboard-inline-skeleton dashboard-inline-value" aria-hidden="true" /> : hasError ? '—' : count}</strong>
          <small>{isLoading
            ? <span className="dashboard-inline-skeleton dashboard-inline-description" aria-hidden="true" />
            : hasError ? 'Couldn’t load, try again' : devices.length === 0 ? 'No devices yet.' : description}</small>
        </button>
      ))}
      <button type="button" className="manager-metric" title="Open alerts for the current workspace." onClick={() => hasError ? onRetry() : onNavigate('alerts')} disabled={isLoading}>
        <span className="manager-metric-icon manager-metric-info"><Bell size={18} /></span>
        <span>Open alerts</span>
        <strong>{isLoading ? <span className="dashboard-inline-skeleton dashboard-inline-value" aria-hidden="true" /> : hasError ? '—' : alertCount}</strong>
        <small>{isLoading
          ? <span className="dashboard-inline-skeleton dashboard-inline-description" aria-hidden="true" />
          : hasError ? 'Couldn’t load, try again' : 'Items that may need a follow-up.'}</small>
      </button>
    </section>

    <section className="dashboard-activity-section" aria-labelledby="dashboard-activity-title">
      <div className="dashboard-section-heading">
        <div><h2 id="dashboard-activity-title">Device activity</h2><p>See how recently devices were used, based on their latest recorded work-app activity.</p></div>
        {hasError && retryMessage}
      </div>
      <div className="dashboard-activity-grid">
        {activityCards.map(({ label, key, description }) => (
          <button type="button" className="dashboard-activity-card" key={key} aria-busy={isLoading} disabled={isLoading || hasError} onClick={() => onNavigate('devices', key)} title={`Show devices classified as ${label.toLowerCase()}.`}>
            <span>{label}</span>
            <strong>{isLoading ? <span className="dashboard-inline-skeleton dashboard-inline-value" aria-hidden="true" /> : hasError ? '—' : activityCounts[key]}</strong>
            <small>{isLoading
              ? <span className="dashboard-inline-skeleton dashboard-inline-description" aria-hidden="true" />
              : hasError ? 'Couldn’t load, try again' : devices.length === 0 ? 'No devices yet.' : description}</small>
          </button>
        ))}
      </div>
    </section>

    <div className="dashboard-panels">
      <section className="panel dashboard-trend-panel" aria-labelledby="activity-trend-title">
        <div className="panel-heading dashboard-panel-heading">
          <div><h2 id="activity-trend-title">Activity trend</h2><p>Recorded active devices and PWA session starts for this workspace.</p></div>
          {hasError && retryMessage}
        </div>
        <div className="dashboard-chart-filters">
          <label><span>Workspace</span><select value={workspace} onChange={(event) => onWorkspaceChange(event.target.value)} aria-label="Filter activity by workspace">
            {workspaceOptions.map((option) => <option key={option}>{option}</option>)}
          </select></label>
          <label><span>Application</span><select value={applicationFilter} onChange={(event) => setApplicationFilter(event.target.value)} aria-label="Filter activity by application">
            <option>All applications</option>
            {applications.map((application) => <option key={application}>{application}</option>)}
          </select></label>
          <div className="dashboard-period-toggle" role="group" aria-label="Activity trend period">
            <button type="button" aria-pressed={trendPeriod === 'daily'} className={trendPeriod === 'daily' ? 'active' : ''} onClick={() => setTrendPeriod('daily')}>Daily</button>
            <button type="button" aria-pressed={trendPeriod === 'weekly'} className={trendPeriod === 'weekly' ? 'active' : ''} onClick={() => setTrendPeriod('weekly')}>Weekly</button>
          </div>
        </div>
        {isLoading
          ? <div className="dashboard-chart-skeleton" role="status" aria-label="Loading activity chart"><span /><span /><span /></div>
          : hasError
            ? <div className="dashboard-widget-empty" role="alert">Couldn’t load, try again.</div>
            : !hasTrendData
              ? <div className="dashboard-widget-empty">No activity data yet. Recorded device activity will appear here.</div>
              : <div className="dashboard-chart">
                <svg viewBox="0 0 720 232" role="img" aria-label={`${trendPeriod === 'daily' ? 'Daily' : 'Weekly'} trend of active devices and PWA sessions`}>
                  <title>Active devices and PWA session starts over time</title>
                  {[0, 1, 2, 3].map((line) => {
                    const y = 184 - (line * 148) / 3
                    return <g key={line}><line x1="42" x2="678" y1={y} y2={y} className="dashboard-chart-gridline" /><text x="30" y={y + 4} textAnchor="end" className="dashboard-chart-axis">{Math.round((chartMax * line) / 3)}</text></g>
                  })}
                  <polyline points={chartPoints('activeDevices')} className="dashboard-chart-line dashboard-chart-active" />
                  <polyline points={chartPoints('pwaSessions')} className="dashboard-chart-line dashboard-chart-sessions" />
                  {trend.map((point, index) => {
                    const x = trend.length === 1 ? 360 : 42 + (index * 636) / (trend.length - 1)
                    return <text key={activityBucketKey(point.date)} x={x} y="211" textAnchor="middle" className="dashboard-chart-axis">{point.label}</text>
                  })}
                </svg>
                <div className="dashboard-chart-legend"><span><i className="dashboard-legend-active" />Active devices</span><span><i className="dashboard-legend-sessions" />PWA sessions</span></div>
              </div>}
      </section>

      <section className="panel dashboard-health-panel" aria-labelledby="mdm-health-title">
        <div className="panel-heading">
          <div><h2 id="mdm-health-title">MDM health</h2><p>Quick view of the device-data connection.</p></div>
          <button type="button" className="button button-secondary" onClick={() => onNavigate('intune')}>View integration</button>
        </div>
        {isLoading
          ? <div className="dashboard-health-skeleton" role="status" aria-label="Loading MDM health"><span /><span /></div>
          : hasError
            ? <div className="dashboard-widget-empty" role="alert">Couldn’t load, try again. <button type="button" className="dashboard-retry" onClick={onRetry}>Retry</button></div>
            : <div className="dashboard-health-grid">
              <article><span>Last successful sync</span><strong>{formatFullDateTime(lastSuccessfulSyncAt)}</strong><small>{lastSuccessfulSyncAt ? 'Time shown in your local timezone.' : 'No successful sync recorded yet.'}</small></article>
              <article><span>Stale provider data</span><strong>{staleProviderCount}</strong><small>Devices not updated in the last hour.</small></article>
              <article><span>Integration errors</span><strong>{integrationErrorCount}</strong><small>Recent sync or provider errors.</small></article>
              <article><span>Queue backlog</span><strong>{queueBacklog}</strong><small>Devices waiting for their first sync.</small></article>
            </div>}
        {!isLoading && !hasError && <div className="dashboard-health-footer">
          <span>{isDemoMode ? 'Sample data only; sync actions are simulated.' : 'Provider activity is simulated in this environment.'}</span>
          {isBuiltInSampleMode
            ? <span className="muted-cell">Read-only sample data</span>
            : <button type="button" className="button button-secondary" onClick={onSync} disabled={isSyncing}><RefreshCw size={14} className={isSyncing ? 'sync-spinning' : undefined} />{isSyncing ? 'Syncing…' : 'Sync now'}</button>}
        </div>}
      </section>
    </div>

    <section className="manager-workflow" aria-label="How device governance works">
      <div className="manager-workflow-heading"><h2>Check work-app access in four steps</h2><p>Follow these steps to see whether a device can open a work app.</p></div>
      <div className="manager-workflow-steps">
        <button type="button" onClick={() => onNavigate('intune')}><span>01</span><strong>Check device updates</strong><small>See when device information was last updated</small><ChevronRight size={15} /></button>
        <button type="button" onClick={() => onNavigate('approvals')}><span>02</span><strong>Review request</strong><small>Approve or reject with a reason</small><ChevronRight size={15} /></button>
        <button type="button" onClick={() => onNavigate('compliance')}><span>03</span><strong>Check device security</strong><small>See whether it meets company rules</small><ChevronRight size={15} /></button>
        <button type="button" onClick={() => onNavigate('access')}><span>04</span><strong>Check app access</strong><small>See why access is allowed or blocked</small><ChevronRight size={15} /></button>
      </div>
    </section>
    <details className="module-catalog" aria-labelledby="module-catalog-title">
      <summary className="module-catalog-summary">
        <div className="module-catalog-heading"><span className="executive-kicker">PORTAL GUIDE</span><h2 id="module-catalog-title">Explore the modules</h2><p>Choose a section to see the records and actions it provides.</p></div>
        <ChevronDown size={18} />
      </summary>
      <div className="module-catalog-grid">
        {navSections.map((section) => <section className="module-catalog-group" key={section.title} aria-label={section.title}>
          <h3>{section.title}</h3>
          <div className="module-catalog-links">
            {section.links.map(({ label, screen, icon: Icon }) => <button type="button" className="module-catalog-link" key={screen} onClick={() => onNavigate(screen)}>
              <span className="module-catalog-icon"><Icon size={16} /></span>
              <span className="module-catalog-copy"><strong>{label}</strong><small>{moduleSummaries[screen]}</small></span>
              <ChevronRight size={15} />
            </button>)}
          </div>
        </section>)}
      </div>
    </details>
    <div className="manager-two-column">
      <section className="panel manager-panel">
        <div className="panel-heading"><div><h2>Needs attention</h2><p>Approval and device security are shown separately.</p></div><button type="button" className="button button-secondary" onClick={() => onNavigate('alerts')}>View alerts</button></div>
        {isLoading
          ? <div className="dashboard-list-skeleton" role="status" aria-label="Loading devices"><span /><span /></div>
          : hasError
            ? <div className="dashboard-widget-empty" role="alert">Couldn’t load devices. {retryMessage}</div>
            : needsAttention.slice(0, 5).map((device) =>
              <div className="manager-list-row dashboard-attention-row" key={device.recordId}>
                <DeviceGlyph kind={device.kind} />
                <span><strong>{device.name}</strong><small>{device.owner} · {device.workspace}</small></span>
                <span className="manager-row-badges"><ApprovalPill state={device.approval} /><CompliancePill state={device.compliance} /></span>
              </div>)}
        {!isLoading && !hasError && needsAttention.length === 0 && <p className="manager-empty">{devices.length === 0 ? 'No devices yet.' : 'No devices need attention right now.'}</p>}
      </section>
      <section className="panel manager-panel">
        <div className="panel-heading"><div><h2>Recent activity</h2><p>Admin actions and app-access decisions for this workspace.</p></div><button type="button" className="button button-secondary" onClick={() => onNavigate('audit')}>Open audit log</button></div>
        {isLoading
          ? <div className="dashboard-list-skeleton" role="status" aria-label="Loading activity"><span /><span /></div>
          : hasError
            ? <div className="dashboard-widget-empty" role="alert">Couldn’t load activity. {retryMessage}</div>
            : audit.slice(0, 5).map((event) => <div className="manager-audit-row" key={event.eventId}>
              <span className="manager-audit-dot" /><span><strong>{friendlyAuditAction(event.action)}</strong><small>{event.target} · {event.actor}</small></span>
              <time dateTime={event.occurredAt}>{formatFullDateTime(event.occurredAt) === 'Not recorded' ? `${event.date}, ${event.time}` : formatFullDateTime(event.occurredAt)}</time>
            </div>)}
        {!isLoading && !hasError && audit.length === 0 && <p className="manager-empty">{devices.length === 0 ? 'No devices yet.' : 'No activity recorded yet.'}</p>}
      </section>
    </div>
  </>
}

function ApplicationsPage({
  tenant,
  workspace,
  devices,
  actorDisplayName,
  isDemoMode,
  canManage,
}: {
  tenant: string
  workspace: string
  devices: Device[]
  actorDisplayName: string
  isDemoMode: boolean
  canManage: boolean
}) {
  const [applications, setApplications] = useState<ApiWorkApplication[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingApplication, setEditingApplication] = useState<ApiWorkApplication | null>(null)
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [formData, setFormData] = useState<WorkApplicationInput>({
    name: '',
    webAddress: '',
    appId: '',
    allowedWorkspaces: [],
    apiScopes: [],
  })
  const [appIdEdited, setAppIdEdited] = useState(false)
  const [selectedApplication, setSelectedApplication] = useState<ApiWorkApplication | null>(null)
  const [applicationActivity, setApplicationActivity] = useState<ApiWorkApplicationActivity[]>([])
  const [activityError, setActivityError] = useState('')
  const [testAccessOpen, setTestAccessOpen] = useState(false)
  const [testDeviceId, setTestDeviceId] = useState(devices[0]?.recordId ?? '')
  const [testAppId, setTestAppId] = useState('')
  const [testResult, setTestResult] = useState<AccessEvaluationResponse | null>(null)
  const [testError, setTestError] = useState('')
  const [isTestingAccess, setIsTestingAccess] = useState(false)
  const [disableApplication, setDisableApplication] = useState<ApiWorkApplication | null>(null)
  const [disableReason, setDisableReason] = useState('')
  const [actionError, setActionError] = useState('')
  const [isChangingStatus, setIsChangingStatus] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const scope = useMemo(() => {
    try {
      return getApiScope(tenant, workspace)
    } catch {
      return null
    }
  }, [tenant, workspace])
  const workspaceOptions = ['Production', 'Engineering', 'Corporate']
  const selectedTestDevice = devices.find((device) => device.recordId === testDeviceId)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setLoadError('')
    if (!scope) {
      setApplications([])
      setLoadError("Couldn't load applications, try again")
      setIsLoading(false)
      return () => { cancelled = true }
    }

    void getWorkApplications(scope)
      .then((records) => {
        if (cancelled) return
        setApplications(records)
        setSelectedApplication((current) => current
          ? records.find((application) => application.id === current.id) ?? null
          : null)
        if (!testAppId && records.length > 0) setTestAppId(records[0].appId)
      })
      .catch(() => {
        if (!cancelled) setLoadError("Couldn't load applications, try again")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => { cancelled = true }
  }, [scope, retry])

  useEffect(() => {
    if (!selectedApplication || !scope) {
      setApplicationActivity([])
      setActivityError('')
      return
    }
    let cancelled = false
    setApplicationActivity([])
    setActivityError('')
    void getWorkApplicationActivity(scope, selectedApplication.id)
      .then((activity) => {
        if (!cancelled) setApplicationActivity(activity)
      })
      .catch(() => {
        if (!cancelled) setActivityError('Couldn’t load recent activity.')
      })
    return () => { cancelled = true }
  }, [selectedApplication?.id, scope])

  useEffect(() => {
    if (!applications.some((application) => application.appId === testAppId)) {
      setTestAppId(applications[0]?.appId ?? '')
    }
  }, [applications, testAppId])

  useEffect(() => {
    if (devices.length > 0 && !devices.some((device) => device.recordId === testDeviceId)) {
      setTestDeviceId(devices[0].recordId)
    }
  }, [devices, testDeviceId])

  function startCreate() {
    setEditingApplication(null)
    setFormData({ name: '', webAddress: '', appId: 'com.gatelogiq.app', allowedWorkspaces: [], apiScopes: [] })
    setAppIdEdited(false)
    setFormError('')
    setEditorOpen(true)
  }

  function startEdit(application: ApiWorkApplication) {
    setSelectedApplication(null)
    setEditingApplication(application)
    setFormData({
      name: application.name,
      webAddress: application.webAddress,
      appId: application.appId,
      allowedWorkspaces: application.allowedWorkspaces,
      apiScopes: application.apiScopes,
    })
    setAppIdEdited(true)
    setFormError('')
    setEditorOpen(true)
  }

  function updateAppName(name: string) {
    setFormData((current) => ({
      ...current,
      name,
      ...(!appIdEdited && !editingApplication
        ? { appId: `com.gatelogiq.${name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'app'}` }
        : {}),
    }))
  }

  async function copyValue(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setSuccessMessage('Copied.')
    } catch {
      setActionError('Couldn’t copy that value. Select and copy it instead.')
    }
  }

  async function saveApplication(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!scope) {
      setFormError('Couldn’t save this application. Try again when the service is available.')
      return
    }
    let address: URL
    try {
      address = new URL(formData.webAddress.trim())
    } catch {
      setFormError('Enter the full address, for example https://app.company.com')
      return
    }
    if (address.protocol !== 'https:' || !address.hostname) {
      setFormError('Enter the full address, for example https://app.company.com')
      return
    }
    const request: WorkApplicationInput = {
      ...formData,
      name: formData.name.trim(),
      webAddress: address.toString(),
      appId: formData.appId.trim(),
      apiScopes: formData.apiScopes.map((item) => item.trim()).filter(Boolean),
    }
    if (!request.name || !request.appId || request.allowedWorkspaces.length === 0) {
      setFormError('Enter an app name and app ID, then choose at least one workspace.')
      return
    }

    setFormError('')
    setIsSaving(true)
    try {
      const saved = editingApplication
        ? await updateWorkApplication(scope, editingApplication.id, request)
        : await createWorkApplication(scope, request)
      setApplications((current) => editingApplication
        ? current.map((application) => application.id === saved.id ? saved : application)
        : [saved, ...current])
      setEditorOpen(false)
      setEditingApplication(null)
      setSuccessMessage(`${saved.name} saved.`)
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Couldn’t save this application. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function changeApplicationStatus(isEnabled: boolean, reason?: string, target?: ApiWorkApplication) {
    if (!scope) {
      setActionError('Couldn’t update this application. Try again when the service is available.')
      return
    }
    const selected = target ?? disableApplication ?? selectedApplication
    if (!selected) return
    setIsChangingStatus(true)
    setActionError('')
    try {
      const updated = await setWorkApplicationEnabled(scope, selected.id, isEnabled, reason)
      setApplications((current) => current.map((application) => application.id === updated.id ? updated : application))
      setSelectedApplication((current) => current?.id === updated.id ? updated : current)
      setDisableApplication(null)
      setDisableReason('')
      setSuccessMessage(`${updated.name} ${isEnabled ? 'enabled' : 'disabled'}.`)
    } catch (statusError) {
      setActionError(statusError instanceof Error ? statusError.message : 'Couldn’t update this application. Try again.')
    } finally {
      setIsChangingStatus(false)
    }
  }

  async function checkAccess() {
    if (!scope || !selectedTestDevice || !testAppId || isDemoMode) {
      setTestError('A live device record and work app are needed to check access.')
      return
    }
    setIsTestingAccess(true)
    setTestError('')
    setTestResult(null)
    try {
      setTestResult(await evaluatePwaAccess(scope, {
        deviceId: selectedTestDevice.recordId,
        tenantId: scope.tenantId,
        workspaceId: scope.workspaceId,
        userId: selectedTestDevice.ownerUserId,
        requestedAppId: testAppId,
        requestedAction: 'pwa.access',
        actorDisplayName: actorDisplayName || 'Portal operator',
      }))
    } catch {
      setTestError('Couldn’t check access, try again.')
    } finally {
      setIsTestingAccess(false)
    }
  }

  function accessReason(reasonCode: string): string {
    const reasons: Record<string, string> = {
      ACCESS_GRANTED: 'the device meets the access rules',
      DEVICE_NOT_REGISTERED: 'the device is not registered',
      DEVICE_LIFECYCLE_INACTIVE: 'the device is not active',
      DEVICE_NOT_APPROVED: 'the device is waiting for approval',
      DEVICE_NON_COMPLIANT: 'the device does not meet security rules',
      COMPLIANCE_DATA_STALE: 'the device information needs to be updated',
      APPLICATION_NOT_REGISTERED: 'the app is not registered',
      APPLICATION_DISABLED: 'the app is disabled',
      APPLICATION_WORKSPACE_NOT_ALLOWED: 'the app is not allowed in this workspace',
    }
    return reasons[reasonCode] ?? 'the device does not meet the access rules'
  }

  const selectedTestApp = applications.find((application) => application.appId === testAppId)

  function openDetails(application: ApiWorkApplication) {
    setSelectedApplication(application)
    setEditorOpen(false)
    setTestAccessOpen(false)
  }

  function handleRowKeyDown(event: React.KeyboardEvent<HTMLTableRowElement>, application: ApiWorkApplication) {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openDetails(application)
    }
  }

  return <>
    <PageHeading eyebrow="" title="Applications" description="Manage work apps and where they can be used.">
      <button type="button" className="button button-secondary" onClick={() => { setTestAccessOpen(true); setTestResult(null); setTestError('') }}><ShieldCheck size={15} /> Test access</button>
      {canManage && <button type="button" className="button button-primary" onClick={startCreate}><Package size={15} /> Register app</button>}
    </PageHeading>
    {successMessage && <div className="application-success" role="status">{successMessage}<button type="button" aria-label="Dismiss message" onClick={() => setSuccessMessage('')}><X size={14} /></button></div>}
    {actionError && !disableApplication && <div className="friendly-inline-error" role="alert"><AlertTriangle size={15} /><span>{actionError}</span></div>}
    <section className="panel manager-panel">
      <div className="panel-heading"><div><h2>Work apps</h2><p>{applications.length} app{applications.length === 1 ? '' : 's'}</p></div></div>
      {isLoading
        ? <div className="applications-loading-skeleton" role="status" aria-label="Loading applications"><span /><span /><span /></div>
        : loadError
          ? <div className="applications-empty applications-error" role="alert"><p>Couldn't load applications, try again</p><button type="button" className="button button-secondary" onClick={() => setRetry((count) => count + 1)}>Try again</button></div>
          : applications.length === 0
            ? <div className="applications-empty">No work apps yet. Register your first app to start controlling access.</div>
            : <div className="table-scroll"><table className="data-table applications-table"><thead><tr>
              <th>Work app</th><th>Web address</th><th>App ID</th><th>Allowed workspaces</th><th>Status</th><th>Actions</th>
            </tr></thead><tbody>{applications.map((application) => <tr
              key={application.id}
              tabIndex={0}
              aria-label={`View details for ${application.name}`}
              onClick={() => openDetails(application)}
              onKeyDown={(event) => handleRowKeyDown(event, application)}
            >
              <td><strong>{application.name}</strong><small className="manager-app-id">{application.displayId}</small><small className="application-usage">{application.devicesUsedInLast30Days} {application.devicesUsedInLast30Days === 1 ? 'device' : 'devices'} used this app in the last 30 days</small></td>
              <td><div className="application-address"><span title={application.webAddress}>{application.webAddress}</span><button type="button" title="Copy web address" aria-label={`Copy web address for ${application.name}`} onClick={(event) => { event.stopPropagation(); void copyValue(application.webAddress) }}><Copy size={13} /></button></div></td>
              <td><div className="application-app-id"><code title={application.appId}>{application.appId}</code><button type="button" title="Copy app ID" aria-label={`Copy app ID for ${application.name}`} onClick={(event) => { event.stopPropagation(); void copyValue(application.appId) }}><Copy size={13} /></button></div></td>
              <td><div className="application-workspace-chips">{application.allowedWorkspaces.map((item) => <span key={item}>{item}</span>)}</div></td>
              <td><span className={`application-status ${application.isEnabled ? 'application-status-active' : 'application-status-disabled'}`}>{application.isEnabled ? 'Active' : 'Disabled'}</span></td>
              <td>{canManage ? <div className="application-actions"><button type="button" className="button button-secondary" onClick={(event) => { event.stopPropagation(); startEdit(application) }}>Edit</button><button type="button" className="button button-secondary" onClick={(event) => { event.stopPropagation(); if (application.isEnabled) { setDisableApplication(application); setDisableReason(''); setActionError('') } else { void changeApplicationStatus(true, undefined, application) } }}>{application.isEnabled ? 'Disable' : 'Enable'}</button></div> : <span className="muted-cell">View only</span>}</td>
            </tr>)}</tbody></table></div>}
    </section>
    {canManage && editorOpen && <div className="application-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) setEditorOpen(false) }}>
      <aside className="application-side-panel" role="dialog" aria-modal="true" aria-labelledby="application-editor-title">
        <div className="application-side-panel-heading"><div><h2 id="application-editor-title">{editingApplication ? 'Edit work app' : 'Register a work app'}</h2><p>Enter the details people need to find and use this app.</p></div><button type="button" aria-label="Close" onClick={() => setEditorOpen(false)}><X size={18} /></button></div>
        <form className="application-editor-form" onSubmit={(event) => void saveApplication(event)}>
          <label className="manager-field"><span>App name <b>Required</b></span><input value={formData.name} onChange={(event) => updateAppName(event.target.value)} required maxLength={100} /></label>
          <label className="manager-field"><span>Web address <b>Required</b></span><input type="text" inputMode="url" value={formData.webAddress} onChange={(event) => setFormData((current) => ({ ...current, webAddress: event.target.value }))} placeholder="https://app.company.com" required /><small>Enter the full address, for example https://app.company.com</small></label>
          <fieldset className="application-workspace-field"><legend>Allowed workspaces <b>Required</b></legend>{workspaceOptions.map((item) => <label key={item}><input type="checkbox" checked={formData.allowedWorkspaces.includes(item)} onChange={(event) => setFormData((current) => ({ ...current, allowedWorkspaces: event.target.checked ? [...current.allowedWorkspaces, item] : current.allowedWorkspaces.filter((workspaceName) => workspaceName !== item) }))} /><span>{item}</span></label>)}</fieldset>
          <label className="manager-field"><span>App ID <b>Required</b></span><div className="application-editable-app-id"><input value={formData.appId} onChange={(event) => { setAppIdEdited(true); setFormData((current) => ({ ...current, appId: event.target.value })) }} required maxLength={120} /><button type="button" title="Copy app ID" aria-label="Copy app ID" onClick={() => void copyValue(formData.appId)}><Copy size={14} /></button></div></label>
          <details className="application-advanced"><summary>Advanced <span>API scopes</span><ChevronDown size={15} /></summary><label className="manager-field"><span>API scopes</span><textarea value={formData.apiScopes.join('\n')} onChange={(event) => setFormData((current) => ({ ...current, apiScopes: event.target.value.split(/\r?\n|,/g) }))} rows={4} placeholder="pwa.access&#10;workspace.read" /></label></details>
          {formError && <p className="friendly-inline-error" role="alert">{formError}</p>}
          <div className="application-form-actions"><button type="button" className="button button-secondary" disabled={isSaving} onClick={() => setEditorOpen(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</button></div>
        </form>
      </aside>
    </div>}
    {selectedApplication && <div className="application-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedApplication(null) }}>
      <aside className="application-side-panel" role="dialog" aria-modal="true" aria-labelledby="application-details-title">
        <div className="application-side-panel-heading"><div><h2 id="application-details-title">{selectedApplication.name}</h2><p>{selectedApplication.displayId}</p></div><button type="button" aria-label="Close" onClick={() => setSelectedApplication(null)}><X size={18} /></button></div>
        <div className="application-detail-content">
          <dl><div><dt>Web address</dt><dd>{selectedApplication.webAddress}</dd></div><div><dt>App ID</dt><dd>{selectedApplication.appId}</dd></div><div><dt>Allowed workspaces</dt><dd>{selectedApplication.allowedWorkspaces.join(', ')}</dd></div><div><dt>Status</dt><dd>{selectedApplication.isEnabled ? 'Active' : 'Disabled'}</dd></div></dl>
          <section><h3>API scopes</h3>{selectedApplication.apiScopes.length ? <div className="application-scope-chips">{selectedApplication.apiScopes.map((item) => <span key={item}>{item}</span>)}</div> : <p>No API scopes added.</p>}</section>
          <section><h3>Recent activity</h3>{activityError ? <p role="alert">{activityError}</p> : applicationActivity.length
            ? <ul className="application-activity-list">{applicationActivity.map((item) => <li key={item.id}><strong>{item.type}</strong><span>{item.description}</span><time dateTime={item.occurredAt}>{formatFullDateTime(item.occurredAt)}</time><small>{item.source}</small></li>)}</ul>
            : <p>No recent activity for this app.</p>}</section>
        </div>
        <div className="application-form-actions">{canManage && <button type="button" className="button button-secondary" onClick={() => startEdit(selectedApplication)}>Edit</button>}<button type="button" className="button button-primary" onClick={() => setSelectedApplication(null)}>Done</button></div>
      </aside>
    </div>}
    {canManage && disableApplication && <div className="application-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !isChangingStatus) setDisableApplication(null) }}>
      <aside className="application-side-panel application-confirm-panel" role="dialog" aria-modal="true" aria-labelledby="disable-application-title">
        <div className="application-side-panel-heading"><div><h2 id="disable-application-title">Disable {disableApplication.name}?</h2><p>Devices will no longer be able to use this app.</p></div><button type="button" aria-label="Close" onClick={() => setDisableApplication(null)}><X size={18} /></button></div>
        <label className="manager-field"><span>Reason <b>Required</b></span><textarea value={disableReason} onChange={(event) => setDisableReason(event.target.value)} rows={3} maxLength={250} placeholder="Why are you disabling this app?" /></label>
        {actionError && <p className="friendly-inline-error" role="alert">{actionError}</p>}
        <div className="application-form-actions"><button type="button" className="button button-secondary" disabled={isChangingStatus} onClick={() => setDisableApplication(null)}>Cancel</button><button type="button" className="button button-danger" disabled={isChangingStatus || disableReason.trim().length < 3} onClick={() => void changeApplicationStatus(false, disableReason)}>{isChangingStatus ? 'Saving…' : 'Disable app'}</button></div>
      </aside>
    </div>}
    {testAccessOpen && <div className="application-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !isTestingAccess) setTestAccessOpen(false) }}>
      <aside className="application-side-panel" role="dialog" aria-modal="true" aria-labelledby="application-access-title">
        <div className="application-side-panel-heading"><div><h2 id="application-access-title">Test access</h2><p>Check whether a device can use a work app.</p></div><button type="button" aria-label="Close" onClick={() => setTestAccessOpen(false)}><X size={18} /></button></div>
        <div className="application-test-form">
          <label className="manager-field"><span>Device</span><select value={testDeviceId} onChange={(event) => { setTestDeviceId(event.target.value); setTestResult(null) }}>{devices.map((device) => <option key={device.recordId} value={device.recordId}>{device.id} · {device.name}</option>)}</select></label>
          <label className="manager-field"><span>Work app</span><select value={testAppId} onChange={(event) => { setTestAppId(event.target.value); setTestResult(null) }}>{applications.map((application) => <option key={application.id} value={application.appId}>{application.name}</option>)}</select></label>
          <button type="button" className="button button-primary" disabled={isTestingAccess || !selectedTestDevice || !selectedTestApp || isDemoMode} onClick={() => void checkAccess()}>{isTestingAccess ? 'Checking…' : 'Check'}</button>
          {isDemoMode && <p className="application-test-note">A live device record is needed to check access.</p>}
          {testError && <p className="friendly-inline-error" role="alert">{testError}</p>}
          {testResult && <div className={`application-test-result ${testResult.decision === 'ALLOW' ? 'application-test-allowed' : 'application-test-blocked'}`} role="status"><strong>{testResult.decision === 'ALLOW' ? 'Allowed' : 'Blocked'}</strong><span>{testResult.decision === 'ALLOW' ? 'Allowed: ' : 'Blocked: '}{accessReason(testResult.reasonCode)}.</span></div>}
        </div>
      </aside>
    </div>}
  </>
}

function AlertsPage({
  alerts,
  hasUnread,
  canManage,
  isLoading,
  error,
  onMarkRead,
  onAcknowledge,
  onOpen,
  onRetry,
}: {
  alerts: PortalNotification[]
  hasUnread: boolean
  canManage: boolean
  isLoading: boolean
  error: string
  onMarkRead: () => void | Promise<void>
  onAcknowledge: (alert: PortalNotification) => void | Promise<void>
  onOpen: (alert: PortalNotification) => void
  onRetry: () => void
}) {
  const [tab, setTab] = useState('All')
  const [type, setType] = useState('All types')
  const filteredAlerts = alerts.filter((alert) => {
    const status = alert.status ?? 'Active'
    return (tab === 'All' || (tab === 'Unread' ? status === 'Active' : status === tab))
      && (type === 'All types' || alert.alertType === type)
  })
  return <>
    <PageHeading eyebrow="Workspace monitoring" title="Alerts" description="Review and acknowledge issues in this workspace.">
      {canManage && <button type="button" className="button button-secondary" onClick={() => void onMarkRead()} disabled={!hasUnread || isLoading}>Mark all as reviewed</button>}
    </PageHeading>
    <section className="panel manager-panel">
      <div className="panel-heading"><div><h2>Workspace alerts</h2><p>{`${alerts.filter((alert) => alert.status === 'Active' || !alert.status).length} ${alerts.filter((alert) => alert.status === 'Active' || !alert.status).length === 1 ? 'item needs' : 'items need'} review.`}</p></div><span className="source-chip">{hasUnread ? 'Needs review' : 'All reviewed'}</span></div>
      <div className="alert-toolbar">
        <div className="alert-tabs" role="tablist" aria-label="Filter alerts by status">
          {['All', 'Unread', 'Acknowledged', 'Resolved'].map((value) => <button type="button" role="tab" aria-selected={tab === value} className={tab === value ? 'alert-tab-active' : ''} key={value} onClick={() => setTab(value)}>{value}</button>)}
        </div>
        <label className="filter-select"><ListFilter size={15} /><select value={type} onChange={(event) => setType(event.target.value)} aria-label="Filter alerts by type"><option>All types</option>{[...new Set(alerts.map((alert) => alert.alertType).filter((value): value is string => Boolean(value)))].map((value) => <option key={value}>{value}</option>)}</select><ChevronDown size={14} /></label>
      </div>
      {isLoading
        ? <div className="alert-list-skeleton" role="status" aria-label="Loading alerts"><span /><span /><span /></div>
        : error
          ? <div className="friendly-error" role="alert"><span>{error}</span><button type="button" onClick={onRetry}>Try again</button></div>
          : <div className="alert-list">{filteredAlerts.map((alert) => <article className={`manager-alert-row ${alert.status === 'Acknowledged' ? 'manager-alert-reviewed' : ''}`} key={alert.id}>
            <span className="manager-alert-icon">{alert.icon}</span>
            <button type="button" className="alert-open-button" onClick={() => onOpen(alert)}><strong>{alert.title}</strong><small>{alert.description}</small><small>{alert.alertType ?? 'Alert'}{alert.occurredAt ? ` · ${formatFullDateTime(alert.occurredAt)}` : ''}</small></button>
            {canManage && (alert.status === 'Active' || !alert.status)
              ? <button type="button" className="button button-secondary" onClick={() => void onAcknowledge(alert)}>Mark reviewed</button>
              : <span className="alert-state">{alert.status ?? 'Active'}</span>}
          </article>)}
          {filteredAlerts.length === 0 && <p className="manager-empty">No alerts match this view.</p>}</div>}
    </section>
  </>
}

function ReportsPage({
  isDemoMode,
  canExport,
  scope,
}: {
  isDemoMode: boolean
  canExport: boolean
  scope: { tenantId: string; workspaceId: string }
}) {
  const [reportType, setReportType] = useState<ReportType>('devices')
  const [format, setFormat] = useState<'csv' | 'json'>('csv')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('All')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [history, setHistory] = useState<ReportExportHistory[]>([])
  const [loading, setLoading] = useState(true)
  const [historyRetry, setHistoryRetry] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [historyError, setHistoryError] = useState('')
  const [success, setSuccess] = useState('')
  const reportNames: Record<ReportType, string> = {
    devices: 'Device inventory',
    approvals: 'Approvals',
    compliance: 'Compliance',
    activity: 'Device activity',
    commands: 'Remote commands',
    integrations: 'MDM sync history',
    audit: 'Audit log',
    alerts: 'Alerts',
    applications: 'Work apps',
    people: 'People and workspaces',
  }
  useEffect(() => {
    let cancelled = false
    if (isDemoMode) {
      setHistory([])
      setHistoryError('')
      setLoading(false)
      setError('')
      return () => { cancelled = true }
    }
    setLoading(true)
    void getReportHistory(scope)
      .then((items) => { if (!cancelled) { setHistory(items); setHistoryError('') } })
      .catch(() => { if (!cancelled) setHistoryError("Couldn't load report history, try again.") })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [scope.tenantId, scope.workspaceId, isDemoMode, historyRetry])

  function retryReportHistory() {
    setHistoryError('')
    setLoading(true)
    setHistoryRetry((value) => value + 1)
  }

  async function createExport() {
    setExporting(true)
    setError('')
    setSuccess('')
    const filters: ReportFilters = {
      search: search.trim() || undefined,
      status: status === 'All' ? undefined : status,
      from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
      to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
    }
    try {
      const fileName = await exportWorkspaceReport(scope, reportType, format, filters)
      setSuccess(`${fileName} downloaded.`)
      const items = await getReportHistory(scope)
      setHistory(items)
    } catch {
      setError("Couldn't create this report, try again.")
    } finally {
      setExporting(false)
    }
  }

  return <>
    <PageHeading eyebrow="Reporting" title="Reports" description="Choose a report, add filters and download a copy." />
    <section className="panel report-builder" aria-label="Create a report">
      <div className="panel-heading"><div><h2>Build a report</h2><p>Exports use the selected company and workspace.</p></div></div>
      <div className="report-builder-grid">
        <label>Report<select value={reportType} onChange={(event) => setReportType(event.target.value as ReportType)}>{Object.entries(reportNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
        <label>File type<select value={format} onChange={(event) => setFormat(event.target.value as 'csv' | 'json')}><option value="csv">CSV spreadsheet</option><option value="json">JSON data</option></select></label>
        <label>Search<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Optional words to find" /></label>
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option>All</option><option>Active</option><option>Disabled</option><option>Pending</option><option>Approved</option><option>Rejected</option><option>Compliant</option><option>NonCompliant</option><option>Completed</option><option>Failed</option><option>Acknowledged</option><option>Resolved</option></select></label>
        <label>From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      </div>
      {isDemoMode && <p className="report-inline-note">Live company data is needed to create reports.</p>}
      {error && <div className="friendly-error" role="alert"><span>{error}</span><button type="button" onClick={() => void createExport()}>Try again</button></div>}
      {success && <p className="report-success" role="status">{success}</p>}
      <div className="report-builder-actions">{canExport && <button type="button" className="button button-primary" onClick={() => void createExport()} disabled={isDemoMode || exporting}><Download size={15} />{exporting ? 'Preparing report…' : 'Create and download'}</button>}{!canExport && <span className="muted-cell">Reports are view only for your role.</span>}</div>
    </section>
    <section className="panel manager-panel">
      <div className="panel-heading"><div><h2>Recent downloads</h2><p>Your latest report files for this workspace.</p></div>{!loading && !historyError && <span className="source-chip">{history.length} saved</span>}</div>
      {loading
        ? <div className="report-history-skeleton" role="status" aria-label="Loading report history"><span /><span /><span /></div>
        : historyError
          ? <div className="friendly-error" role="alert"><span>{historyError}</span><button type="button" onClick={retryReportHistory}>Try again</button></div>
          : history.length === 0
            ? <p className="manager-empty">No reports downloaded yet.</p>
            : <div className="report-history-list">{history.map((item) => <article key={item.id}><FileClock size={17} /><div><strong>{reportNames[item.reportType]}</strong><small>{item.rowCount} rows · {item.format.toUpperCase()} · {item.requestedBy}</small><small>{formatFullDateTime(item.generatedAt)} · {item.fileName}</small></div><span className="report-correlation" title={item.correlationId}>{item.correlationId}</span></article>)}</div>}
    </section>
  </>
}

function SettingsPage({
  onNavigate,
  tenant,
  workspace,
  onTimeZoneChange,
}: {
  onNavigate: (screen: Screen) => void
  tenant: string
  workspace: string
  onTimeZoneChange: (timeZoneId: string) => void
}) {
  const [settings, setSettings] = useState<PortalSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [retry, setRetry] = useState(0)
  const scope = useMemo(() => getApiScope(tenant, workspace), [tenant, workspace])
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    setSettings(null)
    getPortalSettings(scope)
      .then((response) => {
        if (cancelled) return
        setSettings(response)
        onTimeZoneChange(response.timeZoneId)
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load settings. Try again.")
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [scope, retry])

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!settings) return
    setSaving(true)
    setError('')
    setFeedback('')
    try {
      const saved = await updatePortalSettings(scope, {
        timeZoneId: settings.timeZoneId,
        requireSecondApprovalForWipe: settings.requireSecondApprovalForWipe,
        freshnessWindowMinutes: settings.freshnessWindowMinutes,
        sessionLengthHours: settings.sessionLengthHours,
        blockedReasons: settings.blockedReasons,
      })
      setSettings(saved)
      onTimeZoneChange(saved.timeZoneId)
      setFeedback('Settings saved.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Couldn't save settings. Try again.")
    } finally {
      setSaving(false)
    }
  }

  const links: { title: string; description: string; screen: Screen; icon: LucideIcon }[] = [
    { title: 'Tenant and workspace', description: 'Choose the company and team whose records you want to view.', screen: 'scope', icon: MonitorCog },
    { title: 'User and roles', description: 'Review people and their access.', screen: 'identity', icon: Users },
    { title: 'MDM schedules', description: 'Set when device information is refreshed.', screen: 'intune', icon: RefreshCw },
    { title: 'PWA access check', description: 'Check whether a device can open a selected work app.', screen: 'access', icon: ShieldCheck },
    { title: 'Remote commands', description: 'Review command requests and approvals.', screen: 'commands', icon: LockKeyhole },
    { title: 'Device activity', description: 'Review recorded device check-ins and work-app activity.', screen: 'signals', icon: Activity },
  ]
  const updateReason = (index: number, message: string) => {
    if (!settings) return
    setSettings({
      ...settings,
      blockedReasons: settings.blockedReasons.map((reason, itemIndex) =>
        itemIndex === index ? { ...reason, message } : reason),
    })
  }
  return <>
    <PageHeading eyebrow="ADMINISTRATION" title="Settings" description={`Settings for ${tenant} · ${workspace}.`} />
    {loading && <div className="loading-state" role="status">Loading settings…</div>}
    {error && <div className="inline-error" role="alert">{error}<button type="button" className="button button-secondary" onClick={() => setRetry((value) => value + 1)}>Try again</button></div>}
    {settings && <section className="panel portal-settings-panel">
      <div className="panel-heading"><div><h2>Access and device settings</h2><p>These settings apply to the selected workspace.</p></div><Shield size={17} /></div>
      <form onSubmit={(event) => void saveSettings(event)}>
        <label className="settings-field"><span>Time zone</span><select
          value={settings.timeZoneId}
          disabled={!settings.canEdit || saving}
          onChange={(event) => setSettings({ ...settings, timeZoneId: event.target.value })}
        >
          <option value="UTC">UTC</option>
          <option value="America/New_York">Eastern Time</option>
          <option value="America/Chicago">Central Time</option>
          <option value="America/Denver">Mountain Time</option>
          <option value="America/Los_Angeles">Pacific Time</option>
          <option value="Europe/London">United Kingdom</option>
          <option value="Europe/Paris">Central European Time</option>
          <option value="Asia/Kolkata">India Standard Time</option>
          <option value="Australia/Sydney">Australia Eastern Time</option>
        </select><small>Dates across the portal use this time zone.</small></label>
        <label className="settings-checkbox"><input
          type="checkbox"
          checked={settings.requireSecondApprovalForWipe}
          disabled={!settings.canEdit || saving}
          onChange={(event) => setSettings({ ...settings, requireSecondApprovalForWipe: event.target.checked })}
        /><span>Require a second administrator to approve a wipe</span></label>
        <div className="settings-number-grid">
          <label className="settings-field"><span>Device data must be newer than</span><div><input
            type="number" min={5} max={240}
            value={settings.freshnessWindowMinutes}
            disabled={!settings.canEdit || saving}
            onChange={(event) => setSettings({ ...settings, freshnessWindowMinutes: Number(event.target.value) })}
          /><span>minutes</span></div></label>
          <label className="settings-field"><span>Work app session lasts</span><div><input
            type="number" min={1} max={24}
            value={settings.sessionLengthHours}
            disabled={!settings.canEdit || saving}
            onChange={(event) => setSettings({ ...settings, sessionLengthHours: Number(event.target.value) })}
          /><span>hours</span></div></label>
        </div>
        <details className="settings-reasons">
          <summary>Blocked access messages</summary>
          <div>{settings.blockedReasons.map((reason, index) => <label key={reason.code}><span>{reason.code.replace(/_/g, ' ').toLowerCase()}</span><input
            value={reason.message}
            maxLength={240}
            disabled={!settings.canEdit || saving}
            onChange={(event) => updateReason(index, event.target.value)}
          /></label>)}</div>
        </details>
        {settings.canEdit
          ? <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
          : <p className="settings-readonly">You can view these settings, but only an administrator can change them.</p>}
        {feedback && <p className="inline-success" role="status">{feedback}</p>}
      </form>
    </section>}
    <section className="manager-settings-grid" aria-label="Administration settings">
      {links.map(({ title, description, screen, icon: Icon }) => <button type="button" className="manager-settings-card" key={screen} onClick={() => onNavigate(screen)}>
        <span className="manager-settings-icon"><Icon size={19} /></span><span><strong>{title}</strong><small>{description}</small></span><ChevronRight size={16} />
      </button>)}
    </section>
  </>
}

function PwaAccessPage({
  devices,
  tenant,
  workspace,
  selectedDeviceId,
  onSelectDevice,
  onEvaluate,
  onNavigate,
}: {
  devices: Device[]
  tenant: string
  workspace: string
  selectedDeviceId: string
  onSelectDevice: (deviceId: string) => void
  onEvaluate: (device: Device, requestedAppId: string) => Promise<AccessEvaluationResponse>
  onNavigate: (screen: Screen) => void
}) {
  const [applications, setApplications] = useState<ApiWorkApplication[]>([])
  const [policy, setPolicy] = useState<AccessPolicyResponse | null>(null)
  const [isLoadingPageData, setIsLoadingPageData] = useState(true)
  const [pageDataError, setPageDataError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [requestedAppId, setRequestedAppId] = useState('')
  const [result, setResult] = useState<AccessEvaluationResponse | null>(null)
  const [error, setError] = useState('')
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [isEditingPolicy, setIsEditingPolicy] = useState(false)
  const [isSavingPolicy, setIsSavingPolicy] = useState(false)
  const [policyError, setPolicyError] = useState('')
  const selected = devices.find((device) => device.recordId === selectedDeviceId) ?? devices[0]
  const selectedApplication = applications.find((application) => application.appId === requestedAppId)
  const scope = useMemo(() => getApiScope(tenant, workspace), [tenant, workspace])

  useEffect(() => {
    let cancelled = false
    setIsLoadingPageData(true)
    setPageDataError('')
    setApplications([])
    setPolicy(null)
    setRequestedAppId('')
    setResult(null)
    void Promise.all([getWorkApplications(scope), getAccessPolicy(scope)])
      .then(([workApps, accessPolicy]) => {
        if (cancelled) return
        setApplications(workApps)
        setPolicy(accessPolicy)
        setRequestedAppId((current) => workApps.some((application) => application.appId === current)
          ? current
          : workApps[0]?.appId ?? '')
      })
      .catch(() => {
        if (!cancelled) setPageDataError("Couldn't load access details, try again.")
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPageData(false)
      })
    return () => { cancelled = true }
  }, [scope, retryCount])

  useEffect(() => {
    setResult(null)
    setError('')
  }, [selectedDeviceId, requestedAppId])

  async function evaluate() {
    if (!selected || !selectedApplication) {
      setError('Choose a device and a work app to check access.')
      return
    }
    setIsEvaluating(true)
    setError('')
    setResult(null)
    try {
      setResult(await onEvaluate(selected, selectedApplication.appId))
    } catch {
      setError("Couldn't check access, try again")
    } finally {
      setIsEvaluating(false)
    }
  }

  async function savePolicy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!policy) return
    setIsSavingPolicy(true)
    setPolicyError('')
    try {
      const saved = await updateAccessPolicy(scope, policy)
      setPolicy(saved)
      setIsEditingPolicy(false)
    } catch (saveError) {
      setPolicyError(saveError instanceof Error ? saveError.message : "Couldn't save access rules. Try again.")
    } finally {
      setIsSavingPolicy(false)
    }
  }

  const checkLabels = [
    'Person is signed in and active',
    'Person belongs to this workspace',
    'App is turned on for this workspace',
    'Device is registered',
    'Device is approved',
    'Device meets security rules and its data is recent',
    'Device session is valid',
    'The requested app action is allowed',
  ]
  const fixForReason = (reasonCode: string): { message: string; screen: Screen; link: string } => {
    switch (reasonCode) {
      case 'PERSON_NOT_ACTIVE':
        return { message: 'Confirm this person has an active work account and signs in to the app.', screen: 'identity', link: 'Check the person account' }
      case 'PERSON_NOT_IN_WORKSPACE':
        return { message: 'Add this person to the selected workspace.', screen: 'scope', link: 'Review workspace access' }
      case 'APPLICATION_NOT_REGISTERED':
      case 'APPLICATION_DISABLED':
      case 'APPLICATION_WORKSPACE_NOT_ALLOWED':
        return { message: 'Turn on this app for the selected workspace.', screen: 'applications', link: 'Review work apps' }
      case 'DEVICE_NOT_REGISTERED':
        return { message: 'Register this device in the inventory.', screen: 'devices', link: 'Open device inventory' }
      case 'DEVICE_NOT_APPROVED':
        return { message: 'Approve this device on the Approvals page.', screen: 'approvals', link: 'Review approvals' }
      case 'DEVICE_NON_COMPLIANT':
        return { message: 'Fix the security issues listed for this device.', screen: 'compliance', link: 'Review security rules' }
      case 'DEVICE_DATA_STALE':
        return { message: 'Update the device data and try again.', screen: 'intune', link: 'Open device sync' }
      case 'DEVICE_SESSION_INVALID':
        return { message: 'Sign in to the work app again to start a new session.', screen: 'access', link: 'Check access again' }
      default:
        return { message: 'Allow this action for the work app.', screen: 'applications', link: 'Review work apps' }
    }
  }

  function navigateToFix(screen: Screen) {
    onNavigate(screen)
  }

  return <>
    <PageHeading eyebrow="" title="PWA Access Control" description="A PWA is a website that works like an app." />
    {result && <section className={`access-result ${result.decision === 'ALLOW' ? 'access-allowed' : 'access-denied'}`} aria-live="polite">
      <div className="access-result-icon">{result.decision === 'ALLOW' ? <ShieldCheck size={30} /> : <ShieldAlert size={30} />}</div>
      <div className="access-result-content">
        <div className="access-result-heading"><strong>{result.decision === 'ALLOW' ? 'Allowed' : 'Blocked'}</strong></div>
        {result.decision === 'DENY' && <p>Blocked: {result.reasonMessage}</p>}
      </div>
    </section>}
    {result && <section className="access-checklist panel" aria-label="Access checks">
      <h2>Access checks</h2>
      <ul>{result.checks.map((check, index) => {
        const fix = check.passed || !check.reasonCode ? null : fixForReason(check.reasonCode)
        return <li key={check.code} className={check.passed ? 'access-check-passed' : 'access-check-failed'}>
          <span className="access-check-icon" aria-hidden="true">{check.passed ? <Check size={16} /> : <X size={16} />}</span>
          <div><strong>{checkLabels[index]}</strong>{fix && <p>{fix.message} <a href={screenPaths[fix.screen]} onClick={(event) => { event.preventDefault(); navigateToFix(fix.screen) }}>{fix.link}</a></p>}</div>
        </li>
      })}</ul>
    </section>}
    <div className={`simulator-layout ${result ? 'simulator-layout-result' : 'simulator-layout-form'}`}>
      <section className="panel access-simulator">
        <div className="panel-heading"><div><h2>Check access</h2><p>Choose a device and a work app.</p></div></div>
        <div className="access-form">
          <label className="access-field"><span>Device</span><select value={selected?.recordId ?? ''} onChange={(event) => { onSelectDevice(event.target.value); setResult(null); setError('') }} disabled={devices.length === 0 || isEvaluating}>
            {devices.length === 0 && <option value="">No devices available</option>}
            {devices.map((device) => <option key={device.recordId} value={device.recordId}>{device.id} · {device.name} — {device.owner}</option>)}
          </select></label>
          <label className="access-field"><span>Work app</span><select value={requestedAppId} onChange={(event) => { setRequestedAppId(event.target.value); setResult(null); setError('') }} disabled={isLoadingPageData || applications.length === 0 || isEvaluating}>
            {isLoadingPageData && <option value="">Loading work apps…</option>}
            {!isLoadingPageData && applications.length === 0 && <option value="">No work apps available</option>}
            {applications.map((application) => <option key={application.id} value={application.appId}>{application.name}</option>)}
          </select></label>
          {selected && <div className="access-subject"><DeviceGlyph kind={selected.kind} /><div><strong>{selected.owner}</strong><span>{selected.email} · {selected.workspace}</span></div></div>}
          {pageDataError && <p className="access-data-error" role="alert">{pageDataError} <button type="button" onClick={() => setRetryCount((count) => count + 1)}>Try again</button></p>}
          {(!selected || !selectedApplication) && <p className="access-selection-message">Choose a device and a work app to check access.</p>}
          {error && <p className="access-check-error" role="alert">{error}</p>}
          <button className="button button-primary access-test-button" type="button" onClick={() => void evaluate()} disabled={!selected || !selectedApplication || isEvaluating || isLoadingPageData}>
            <ShieldCheck size={16} />{isEvaluating ? 'Checking…' : 'Check app access'}
          </button>
        </div>
      </section>
      {result && <aside className="phone-preview" aria-label="Work app preview">
        <div className="phone-frame">
          <div className="phone-notch" />
          <div className={`phone-screen ${result.decision === 'DENY' ? 'phone-screen-blocked' : ''}`}>
            <div className="phone-status"><span>9:41</span><span>•••</span></div>
            {result.decision === 'ALLOW'
              ? <>
                <div className="phone-app-brand"><span className="phone-app-icon"><ShieldCheck size={17} /></span><span>{selectedApplication?.name ?? 'Work app'}<span>APP HOME</span></span></div>
                <div className="phone-welcome">Good morning,<strong>{selected?.owner.split(' ')[0] ?? 'there'}</strong></div>
                <div className="phone-workspace"><span>ACTIVE WORKSPACE</span><strong>{selected?.workspace ?? 'Workspace'}</strong><span className="phone-online"><i />Access allowed</span></div>
                <div className="phone-preview-foot"><LockKeyhole size={13} /> Secure work app</div>
              </>
              : <div className="phone-block-message"><ShieldAlert size={28} /><strong>Access blocked.</strong><span>Contact your IT admin.</span></div>}
          </div>
        </div>
        <span className="phone-caption">{result.decision === 'ALLOW' ? 'APP HOME' : 'ACCESS BLOCKED'}</span>
      </aside>}
    </div>
    <details className="access-rules panel">
      <summary><span>Access rules</span><span className="access-rules-readonly">{policy?.canEdit ? 'Can edit' : 'Read-only'}</span><ChevronDown size={16} /></summary>
      {policy
        ? <div className="access-rules-content">
          <p>All checks must pass before access is allowed.</p>
          <ul>
            <li>Person must be signed in and active.</li>
            <li>Person must belong to this workspace.</li>
            <li>Work app must be on for this workspace.</li>
            <li>Device must be registered and approved.</li>
            <li>Device must meet security rules.</li>
            <li>Device data must be updated within {policy.freshnessWindowMinutes} minutes.</li>
            <li>Work app session expires after {policy.sessionLengthHours} hours.</li>
            <li>The requested app action must be allowed.</li>
          </ul>
          <details className="access-blocked-reasons">
            <summary>Blocked reasons</summary>
            <ul>{policy.blockedReasons.map((blockedReason) => <li key={blockedReason.code}>{blockedReason.message}</li>)}</ul>
          </details>
          {policy.canEdit && <button type="button" className="button button-secondary" onClick={() => { setPolicyError(''); setIsEditingPolicy((value) => !value) }}>
            {isEditingPolicy ? 'Cancel editing' : 'Edit access rules'}
          </button>}
          {isEditingPolicy && policy.canEdit && <form className="access-policy-edit" onSubmit={(event) => void savePolicy(event)}>
            <label>Device data must be newer than (minutes)<input
              type="number" min={5} max={240} value={policy.freshnessWindowMinutes}
              onChange={(event) => setPolicy({ ...policy, freshnessWindowMinutes: Number(event.target.value) })}
            /></label>
            <label>Work app session lasts (hours)<input
              type="number" min={1} max={24} value={policy.sessionLengthHours}
              onChange={(event) => setPolicy({ ...policy, sessionLengthHours: Number(event.target.value) })}
            /></label>
            <details className="access-blocked-reasons">
              <summary>Edit blocked messages</summary>
              <div>{policy.blockedReasons.map((blockedReason, index) => <label key={blockedReason.code}>
                <span>{blockedReason.code.replace(/_/g, ' ').toLowerCase()}</span>
                <input value={blockedReason.message} maxLength={240}
                  onChange={(event) => setPolicy({ ...policy, blockedReasons: policy.blockedReasons.map((item, itemIndex) => itemIndex === index ? { ...item, message: event.target.value } : item) })}
                />
              </label>)}</div>
            </details>
            {policyError && <p className="inline-error" role="alert">{policyError}</p>}
            <button type="submit" className="button button-primary" disabled={isSavingPolicy}>{isSavingPolicy ? 'Saving…' : 'Save rules'}</button>
          </form>}
          {!policy.canEdit && <p className="access-rules-note">Only an administrator can edit these rules.</p>}
        </div>
        : <div className="access-rules-content" role={pageDataError ? 'alert' : 'status'}>{pageDataError || 'Loading access rules…'}</div>}
    </details>
  </>
}

function IdentityRolesPage({
  email,
  tenant,
  workspace,
  userRole,
  workspaces,
  currentUserId,
  isReadOnly,
}: {
  email: string
  tenant: string
  workspace: string
  userRole: PortalUser['role']
  workspaces: ManagedWorkspace[]
  currentUserId: string
  isReadOnly: boolean
}) {
  const [users, setUsers] = useState<PortalUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [newName, setNewName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [newRole, setNewRole] = useState<'WorkspaceAdmin' | 'Auditor'>('WorkspaceAdmin')
  const [newWorkspaceIds, setNewWorkspaceIds] = useState<string[]>([])
  const scope = useMemo(() => getApiScope(tenant, workspace), [tenant, workspace])
  const canManageUsers = userRole === 'SystemAdmin' && !isReadOnly

  const reloadUsers = async () => {
    if (!canManageUsers) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      setUsers(await getPortalUsers(scope))
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Couldn't load users. Try again.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void reloadUsers() }, [scope, canManageUsers])

  function toggleNewWorkspace(workspaceId: string) {
    setNewWorkspaceIds((current) => current.includes(workspaceId)
      ? current.filter((id) => id !== workspaceId)
      : [...current, workspaceId])
  }

  async function addUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const created = await createPortalUser(scope, {
        displayName: newName,
        email: newEmail,
        password: newPassword,
        role: newRole,
        workspaceIds: newWorkspaceIds,
      })
      setUsers((current) => [...current, created].sort((a, b) => a.displayName.localeCompare(b.displayName)))
      setNewName('')
      setNewEmail('')
      setNewPassword('')
      setShowNewPassword(false)
      setNewWorkspaceIds([])
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Couldn't create this account.")
    } finally {
      setSaving(false)
    }
  }

  async function saveUser(user: PortalUser) {
    setSaving(true)
    setError('')
    try {
      const updated = await updatePortalUser(scope, user.id, {
        displayName: user.displayName,
        role: user.role as 'WorkspaceAdmin' | 'Auditor',
        workspaceIds: user.workspaceIds,
        isEnabled: user.isEnabled,
      })
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Couldn't update this account.")
    } finally {
      setSaving(false)
    }
  }

  const patchUser = (userId: string, patch: Partial<PortalUser>) =>
    setUsers((current) => current.map((user) => user.id === userId ? { ...user, ...patch } : user))

  return <>
    <PageHeading eyebrow="ADMINISTRATION" title="Users and roles" description="Manage who can sign in and what they can do." />
    <section className="executive-user-card">
      <div className="executive-user-avatar"><Users size={24} /></div>
      <div className="executive-user-main">
        <span className="executive-kicker">SIGNED IN AS</span>
        <h2>{userRole === 'SystemAdmin' ? 'System administrator' : userRole === 'WorkspaceAdmin' ? 'Workspace administrator' : 'Read-only user'}</h2>
        <p>{email || 'Administrator account'} <span>·</span> {tenant}</p>
      </div>
      <div className="executive-user-facts">
        <div><span>Current workspace</span><strong>{workspace}</strong></div>
        <div><span>Access role</span><strong>{userRole}</strong></div>
        <div><span>Account status</span><strong>Active</strong></div>
      </div>
    </section>
    {!canManageUsers && <p className="settings-readonly">{isReadOnly ? 'Built-in sample data is read-only. Reconnect to manage user accounts.' : 'Only a system administrator can manage user accounts.'}</p>}
    {canManageUsers && <>
      {error && <p className="inline-error" role="alert">{error}<button type="button" className="button button-secondary" onClick={() => void reloadUsers()}>Try again</button></p>}
      {loading ? <div className="loading-state" role="status">Loading users…</div> : error && users.length === 0
        ? null
        : users.length === 0
        ? <p className="empty-state">No user accounts found.</p>
        : <section className="panel identity-user-list">
          <div className="panel-heading"><div><h2>People with portal access</h2><p>Changes take effect on the next sign-in.</p></div></div>
          {users.map((user) => <article className="identity-user-row" key={user.id}>
            <div className="identity-user-name"><strong>{user.displayName}</strong><small>{user.email}</small><small>{user.workspaceIds.map((id) => workspaces.find((item) => item.id === id)?.name ?? 'Workspace').join(', ')}</small></div>
            <select aria-label={`Role for ${user.email}`} value={user.role} disabled={user.role === 'SystemAdmin'} onChange={(event) => patchUser(user.id, { role: event.target.value as PortalUser['role'] })}>
              <option value="SystemAdmin">System administrator</option>
              <option value="WorkspaceAdmin">Workspace administrator</option>
              <option value="Auditor">Read-only</option>
            </select>
            <label className="identity-user-enabled"><input type="checkbox" checked={user.isEnabled} disabled={user.id === currentUserId} onChange={(event) => patchUser(user.id, { isEnabled: event.target.checked })} /> Active</label>
            <button type="button" className="button button-secondary" disabled={saving || user.role === 'SystemAdmin'} onClick={() => void saveUser(user)}>Save</button>
          </article>)}
        </section>}
      <details className="workspace-create identity-user-create">
        <summary>Add a person</summary>
        <form onSubmit={(event) => void addUser(event)}>
          <label>Name<input value={newName} onChange={(event) => setNewName(event.target.value)} required maxLength={120} /></label>
          <label>Email<input type="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} required /></label>
          <label>Temporary password (at least 12 characters)<span className="password-input-wrap"><input type={showNewPassword ? 'text' : 'password'} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={12} required /><button type="button" className="password-toggle" aria-label={showNewPassword ? 'Hide password' : 'Show password'} title={showNewPassword ? 'Hide password' : 'Show password'} onClick={() => setShowNewPassword((visible) => !visible)}>{showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
          <label>Role<select value={newRole} onChange={(event) => setNewRole(event.target.value as 'WorkspaceAdmin' | 'Auditor')}><option value="WorkspaceAdmin">Workspace administrator</option><option value="Auditor">Read-only</option></select></label>
          <fieldset><legend>Workspaces</legend>{workspaces.filter((item) => item.isEnabled).map((item) => <label key={item.id}><input type="checkbox" checked={newWorkspaceIds.includes(item.id)} onChange={() => toggleNewWorkspace(item.id)} />{item.name}</label>)}</fieldset>
          <button type="submit" className="button button-primary" disabled={saving || newWorkspaceIds.length === 0}>{saving ? 'Saving…' : 'Add person'}</button>
        </form>
      </details>
    </>}
  </>
}

function WorkspaceTenantsPage({
  tenant,
  userRole,
  workspace,
  workspaces,
  loading,
  error,
  canManage,
  isDemoMode,
  onTenantChange,
  onWorkspaceChange,
  onWorkspacesChange,
  onRetry,
}: {
  tenant: string
  userRole: PortalUser['role']
  workspace: string
  workspaces: ManagedWorkspace[]
  loading: boolean
  error: string
  canManage: boolean
  isDemoMode: boolean
  onTenantChange: (tenant: string) => void
  onWorkspaceChange: (workspace: string) => void
  onWorkspacesChange: (workspaces: ManagedWorkspace[]) => void
  onRetry: () => void
}) {
  const [newName, setNewName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [editingId, setEditingId] = useState('')
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')
  const scope = !isDemoMode ? getApiScope(tenant, workspace) : null

  async function addWorkspace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!scope) return
    setSaving(true)
    setActionError('')
    try {
      const created = await createManagedWorkspace(scope, newName, newDescription)
      const next = [...workspaces, created].sort((a, b) => a.name.localeCompare(b.name))
      onWorkspacesChange(next)
      setNewName('')
      setNewDescription('')
      onWorkspaceChange(created.name)
    } catch (saveError) {
      setActionError(saveError instanceof Error ? saveError.message : "Couldn't create this workspace.")
    } finally {
      setSaving(false)
    }
  }

  async function saveWorkspace(event: React.FormEvent<HTMLFormElement>, item: ManagedWorkspace) {
    event.preventDefault()
    if (!scope) return
    setSaving(true)
    setActionError('')
    try {
      const updated = await updateManagedWorkspace(
        scope, item.id, editName, editDescription, item.isEnabled,
      )
      const next = workspaces.map((workspaceItem) => workspaceItem.id === updated.id ? updated : workspaceItem)
      registerWorkspaceScopes(next)
      onWorkspacesChange(next)
      if (workspace === item.name) onWorkspaceChange(updated.name)
      setEditingId('')
    } catch (saveError) {
      setActionError(saveError instanceof Error ? saveError.message : "Couldn't save this workspace.")
    } finally {
      setSaving(false)
    }
  }

  async function toggleWorkspace(item: ManagedWorkspace) {
    if (!scope) return
    setSaving(true)
    setActionError('')
    try {
      const updated = await updateManagedWorkspace(
        scope, item.id, item.name, item.description, !item.isEnabled,
      )
      onWorkspacesChange(workspaces.map((workspaceItem) => workspaceItem.id === updated.id ? updated : workspaceItem))
    } catch (saveError) {
      setActionError(saveError instanceof Error ? saveError.message : "Couldn't update this workspace.")
    } finally {
      setSaving(false)
    }
  }

  return <>
    <PageHeading eyebrow="Company setup" title="Workspaces" description="Workspaces keep each team's devices and activity together." />
    <section className="workspace-tenant-bar">
      <label><span>Tenant</span><select value={tenant} onChange={(event) => onTenantChange(event.target.value)} aria-label="Select tenant">
        {(userRole === 'SystemAdmin' ? ['Acme Corporation', 'Northwind Health', 'Contoso Group'] : [tenant]).map((name) => <option key={name}>{name}</option>)}
      </select></label>
      <span><span className="workspace-indicator" />{tenant}</span>
    </section>
    {isDemoMode ? <p className="inline-error" role="alert">Workspace data is unavailable. Reconnect to the service and try again.</p> : <>
      {loading && <div className="loading-state" role="status">Loading workspaces…</div>}
      {error && <div className="inline-error" role="alert">{error}<button type="button" className="button button-secondary" onClick={onRetry}>Try again</button></div>}
      {actionError && <p className="inline-error" role="alert">{actionError}</p>}
      {!loading && !error && workspaces.length === 0 && <p className="empty-state">No workspaces are set up for this company yet.</p>}
      {workspaces.length > 0 && <section className="executive-workspace-grid" aria-label="Workspaces">
        {workspaces.map((item) => <article className={`executive-workspace-card ${workspace === item.name ? 'workspace-card-active' : ''}`} key={item.id}>
          <div className="workspace-card-top"><span className="workspace-card-icon"><MonitorCog size={20} /></span>
            <span className={`status-badge ${item.isEnabled ? 'status-compliant' : 'status-stale'}`}>{item.isEnabled ? 'Active' : 'Disabled'}</span>
          </div>
          {editingId === item.id ? <form onSubmit={(event) => void saveWorkspace(event, item)} className="workspace-edit-form">
            <label>Workspace name<input required maxLength={80} value={editName} onChange={(event) => setEditName(event.target.value)} /></label>
            <label>Description<input value={editDescription} onChange={(event) => setEditDescription(event.target.value)} /></label>
            <div className="workspace-card-actions"><button type="submit" className="button button-primary" disabled={saving}>Save</button><button type="button" className="button button-secondary" onClick={() => setEditingId('')}>Cancel</button></div>
          </form> : <>
            <h2>{item.name}</h2><p>{item.description || 'No description'}</p>
            <div className="workspace-card-count"><strong>{item.deviceCount}</strong><span>{item.deviceCount === 1 ? 'device' : 'devices'}</span></div>
            <div className="workspace-card-count"><strong>{item.peopleCount}</strong><span>{item.peopleCount === 1 ? 'person' : 'people'}</span></div>
            <div className="workspace-card-actions">
              <button type="button" className={`button ${workspace === item.name ? 'button-secondary' : 'button-primary'}`} disabled={!item.isEnabled || workspace === item.name} onClick={() => onWorkspaceChange(item.name)}>{workspace === item.name ? 'Current workspace' : 'Switch to this workspace'}</button>
              {canManage && <button type="button" className="button button-secondary" onClick={() => { setEditingId(item.id); setEditName(item.name); setEditDescription(item.description) }}>Edit</button>}
              {canManage && <button type="button" className="button button-secondary" disabled={saving || workspace === item.name} onClick={() => void toggleWorkspace(item)}>{item.isEnabled ? 'Disable' : 'Enable'}</button>}
            </div>
          </>}
        </article>)}
      </section>}
      {canManage && <details className="workspace-create">
        <summary>Add a workspace</summary>
        <form onSubmit={(event) => void addWorkspace(event)}>
          <label>Workspace name<input required maxLength={80} value={newName} onChange={(event) => setNewName(event.target.value)} /></label>
          <label>Description<input value={newDescription} onChange={(event) => setNewDescription(event.target.value)} /></label>
          <button type="submit" className="button button-primary" disabled={saving}>Create workspace</button>
        </form>
      </details>}
      {!canManage && <p className="demo-data-note"><LockKeyhole size={15} /> You can view workspaces, but only an administrator can change them.</p>}
    </>}
  </>
}

function IntunePage({
  tenant,
  workspace,
  onSync,
}: {
  tenant: string
  workspace: string
  onSync: (providerId: MdmProviderId, simulateFailure?: boolean) => Promise<MdmSyncHistoryItem>
}) {
  const [overview, setOverview] = useState<MdmIntegrations | null>(null)
  const [history, setHistory] = useState<MdmSyncHistoryItem[]>([])
  const [historyOutcome, setHistoryOutcome] = useState('All')
  const [isLoading, setIsLoading] = useState(true)
  const [isSyncing, setIsSyncing] = useState(false)
  const [savingProvider, setSavingProvider] = useState<MdmProviderId | null>(null)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [connectProvider, setConnectProvider] = useState<MdmProvider | null>(null)
  const scope = useMemo(() => getApiScope(tenant, workspace), [tenant, workspace])

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError('')
    void Promise.all([
      getMdmIntegrations(scope),
      getMdmSyncHistory(scope, historyOutcome),
    ])
      .then(([nextOverview, nextHistory]) => {
        if (cancelled) return
        setOverview(nextOverview)
        setHistory(nextHistory)
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load integrations, try again.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => { cancelled = true }
  }, [scope, historyOutcome, retryCount])

  async function syncProvider(providerId: MdmProviderId, simulateFailure = false) {
    setIsSyncing(true)
    setError('')
    setFeedback('')
    try {
      const result = await onSync(providerId, simulateFailure)
      setFeedback(result.outcome === 'Completed'
        ? `${result.providerName} sync completed. ${result.devicesUpdated} device(s) updated.`
        : `${result.providerName} sync failed. ${result.errorMessage}`)
      setRetryCount((count) => count + 1)
      return result
    } catch {
      setError("Couldn't sync device data, try again.")
      throw new Error('MDM provider sync did not complete.')
    } finally {
      setIsSyncing(false)
    }
  }

  async function changeSchedule(providerId: MdmProviderId, scheduleMinutes: number) {
    setSavingProvider(providerId)
    setError('')
    setFeedback('')
    try {
      const updated = await updateMdmSchedule(scope, providerId, scheduleMinutes)
      setOverview((current) => current && ({
        ...current,
        providers: current.providers.map((provider) => provider.providerId === updated.providerId ? updated : provider),
      }))
      setFeedback(`${updated.name} schedule saved.`)
    } catch {
      setError("Couldn't save the sync schedule, try again.")
    } finally {
      setSavingProvider(null)
    }
  }

  async function saveConnection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!connectProvider) return
    const formData = new FormData(event.currentTarget)
    setSavingProvider(connectProvider.providerId)
    setError('')
    setFeedback('')
    try {
      const updated = await connectMdmProvider(scope, connectProvider.providerId, {
        tenantIdentifier: String(formData.get('tenantIdentifier') ?? ''),
        clientId: String(formData.get('clientId') ?? ''),
        consentGranted: formData.get('consentGranted') === 'on',
        clientSecret: String(formData.get('clientSecret') ?? ''),
      })
      setOverview((current) => current && ({
        ...current,
        providers: current.providers.map((provider) => provider.providerId === updated.providerId ? updated : provider),
      }))
      setConnectProvider(null)
      setFeedback(`${updated.name} settings saved.`)
    } catch {
      setError("Couldn't save provider settings. Check the details and try again.")
    } finally {
      setSavingProvider(null)
    }
  }

  const providerIcon = (providerId: MdmProviderId) =>
    providerId === 'intune' ? MonitorCog : providerId === 'apple' ? Tablet : Smartphone

  return <>
    <PageHeading eyebrow="" title="MDM Integrations" description="MDM means mobile device management. See if your device data is up to date." />
    {feedback && <p className="integration-feedback" role="status">{feedback}</p>}
    {error && <div className="integration-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRetryCount((count) => count + 1)}>Try again</button></div>}
    <section className="integration-section" aria-labelledby="provider-title">
      <div className="integration-section-heading"><div><h2 id="provider-title">MDM providers</h2><p>Choose a provider to sync device information.</p></div></div>
      {isLoading
        ? <div className="integration-provider-grid" role="status" aria-label="Loading providers">{[1, 2, 3].map((item) => <div className="integration-provider-skeleton" key={item}><span /><span /><span /><span /></div>)}</div>
        : error
          ? <div className="integration-empty" role="alert">Couldn't load provider details. Try again.</div>
          : overview
          ? <div className="integration-provider-grid">
            {overview.providers.map((provider) => {
              const Icon = providerIcon(provider.providerId)
              const statusClass = provider.status === 'Connected' ? 'integration-status-connected' : provider.status === 'Needs attention' ? 'integration-status-attention' : 'integration-status-offline'
              return <article className="integration-provider-card" key={provider.providerId}>
                <header className="integration-provider-header">
                  <span className="integration-provider-icon"><Icon size={20} /></span>
                  <div><h3>{provider.name}</h3><span className={`integration-status ${statusClass}`}>{provider.status}</span></div>
                </header>
                {provider.usesSimulator && <span className="integration-test-provider">Test provider</span>}
                <dl className="integration-provider-details">
                  <div><dt>Last sync</dt><dd>{provider.lastSyncAt ? `${formatFullDateTime(provider.lastSyncAt)} (${formatRelativeTime(provider.lastSyncAt)})` : 'Not synced yet'}</dd></div>
                  <div><dt>Next sync</dt><dd>{provider.nextSyncAt ? formatFullDateTime(provider.nextSyncAt) : 'After the first sync'}</dd></div>
                  <div><dt>Devices synced</dt><dd>{provider.devicesSynced.toLocaleString()}</dd></div>
                  <div><dt>Can</dt><dd>{provider.capabilities.join(', ')}</dd></div>
                </dl>
                <label className="integration-schedule"><span>Sync schedule</span><select
                  aria-label={`${provider.name} sync schedule`}
                  value={provider.scheduleMinutes}
                  disabled={!overview.canManage || savingProvider === provider.providerId}
                  onChange={(event) => void changeSchedule(provider.providerId, Number(event.target.value))}
                ><option value={15}>Every 15 minutes</option><option value={30}>Every 30 minutes</option><option value={60}>Every hour</option><option value={1440}>Daily</option></select></label>
                <div className="integration-provider-actions">
                  {overview.canManage && <>
                    <button className="button button-primary" type="button" onClick={() => void syncProvider(provider.providerId)} disabled={isSyncing || provider.status === 'Not connected'}>
                      <RefreshCw size={15} className={isSyncing ? 'sync-spinning' : ''} />{isSyncing ? 'Syncing…' : 'Sync now'}
                    </button>
                    <button className="button button-secondary" type="button" onClick={() => setConnectProvider(provider)} disabled={savingProvider === provider.providerId}>Connect</button>
                  </>}
                </div>
                <details className="integration-provider-extra">
                  <summary>More details <ChevronDown size={14} /></summary>
                  <p>{provider.usesSimulator
                    ? 'This development test provider uses devices already in the selected workspace. It does not contact the live provider.'
                    : 'No live provider adapter is configured.'}</p>
                  <p>Admin consent: {provider.consentGranted ? 'Granted' : 'Not granted'}</p>
                  {overview.canManage && provider.usesSimulator && <button className="integration-test-failure" type="button" onClick={() => void syncProvider(provider.providerId, true)} disabled={isSyncing}>Test sync failure</button>}
                </details>
              </article>
            })}
          </div>
          : <div className="integration-empty" role="status">No providers are available for this workspace.</div>}
      {overview && !overview.canManage && <p className="integration-permission-note">Only an integration administrator can change provider settings or run a sync.</p>}
    </section>

    {overview && <section className="integration-health" aria-labelledby="integration-health-title">
      <div className="integration-section-heading"><div><h2 id="integration-health-title">Health</h2><p>Items that may need attention.</p></div></div>
      <div className="integration-health-grid">
        <article><span>Devices with old data</span><strong>{overview.staleDeviceCount}</strong><small>{overview.staleDeviceCount === 1 ? 'device needs a fresh sync' : 'devices need a fresh sync'}</small></article>
        <article><span>Sync errors</span><strong>{overview.integrationErrorCount}</strong><small>Failed syncs recorded</small></article>
        <article><span>Waiting to sync</span><strong>{overview.queueBacklog}</strong><small>Sync jobs waiting</small></article>
      </div>
    </section>}

    <section className="integration-history-section" aria-labelledby="integration-history-title">
      <div className="integration-section-heading"><div><h2 id="integration-history-title">Sync history</h2><p>Recent results from all providers.</p></div>
        <label className="filter-select"><ListFilter size={15} /><select aria-label="Filter sync history by result" value={historyOutcome} onChange={(event) => setHistoryOutcome(event.target.value)}><option value="All">All results</option><option value="Completed">Completed</option><option value="Failed">Failed</option></select><ChevronDown size={14} /></label>
      </div>
      {isLoading
        ? <div className="integration-history-skeleton" role="status" aria-label="Loading sync history"><span /><span /><span /></div>
        : error
          ? <div className="integration-empty" role="alert">Couldn't load sync history. Try again.</div>
          : history.length === 0
          ? <div className="integration-empty" role="status">No syncs yet. Press Sync now to start.</div>
          : <div className="integration-history-list"><table><thead><tr><th>Time</th><th>Provider</th><th>Devices updated</th><th>Result</th></tr></thead><tbody>
            {history.map((item) => <tr key={item.id}>
              <td><time dateTime={item.occurredAt}>{formatFullDateTime(item.occurredAt)}</time><small>{formatRelativeTime(item.occurredAt)}</small></td>
              <td>{item.providerName}</td>
              <td>{item.devicesUpdated}</td>
              <td><details className="integration-history-result"><summary className={item.outcome === 'Completed' ? 'integration-result-complete' : 'integration-result-failed'}>{item.outcome}<ChevronDown size={13} /></summary>
                <div><p>{item.errorMessage || `${item.devicesUpdated} device(s) updated.`}</p><small>Requested by {item.actorDisplayName}</small><small>Reference: {item.correlationId}</small></div>
              </details></td>
            </tr>)}
          </tbody></table></div>}
    </section>

    {connectProvider && <div className="integration-panel-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setConnectProvider(null) }}>
      <aside className="integration-connect-panel" role="dialog" aria-modal="true" aria-labelledby="integration-connect-title">
        <header><div><span className="eyebrow">{connectProvider.name}</span><h2 id="integration-connect-title">Provider settings</h2></div><button className="icon-button" type="button" aria-label="Close provider settings" onClick={() => setConnectProvider(null)}><X size={18} /></button></header>
        <p>Enter the provider details and confirm admin consent.</p>
        <form onSubmit={(event) => void saveConnection(event)}>
          <label><span>Tenant ID</span><input name="tenantIdentifier" defaultValue={connectProvider.tenantIdentifier} required maxLength={200} /></label>
          <label><span>Client ID</span><input name="clientId" defaultValue={connectProvider.clientId} required maxLength={200} /></label>
          <label className="integration-consent"><input name="consentGranted" type="checkbox" defaultChecked={connectProvider.consentGranted} /><span>Admin consent has been granted</span></label>
          <label><span>Client secret <small>Optional for the test provider</small></span><input name="clientSecret" type="password" autoComplete="new-password" maxLength={4000} placeholder="Enter a new secret" /></label>
          <p className="integration-secret-note">A new secret is encrypted when saved and is never shown again. Leave it blank to keep the current secret.</p>
          <div className="integration-connect-actions"><button className="button button-secondary" type="button" onClick={() => setConnectProvider(null)} disabled={savingProvider === connectProvider.providerId}>Cancel</button><button className="button button-primary" type="submit" disabled={savingProvider === connectProvider.providerId}>{savingProvider === connectProvider.providerId ? 'Saving…' : 'Save and connect'}</button></div>
        </form>
      </aside>
    </div>}
  </>
}

function createDemoCompliancePolicy(devices: Device[]): CompliancePolicy {
  const latestCheck = devices
    .map((device) => device.lastMdmSyncAt)
    .filter((timestamp): timestamp is string => timestamp !== null)
    .sort((left, right) => new Date(right).getTime() - new Date(left).getTime())[0] ?? null
  const fails = (ruleId: string) => devices.filter((device) => device.failedComplianceRuleIds.includes(ruleId)).length
  const staleCount = devices.filter((device) =>
    device.compliance === 'Stale'
    || !device.lastMdmSyncAt
    || Date.now() - new Date(device.lastMdmSyncAt).getTime() > 60 * 60_000).length
  return {
    policyVersion: devices[0]?.policyVersion ?? 'DG-2026.11',
    lastChangedAt: '2026-11-25T16:00:00Z',
    lastCheckedAt: latestCheck,
    rules: [
      { id: 'os-version', name: 'Operating system version', whatItChecks: 'Checks that the device uses a supported system version.', seriousness: 'Required', limit: 'iOS 17 or newer; Windows 11 or newer', enabled: true, devicesFailing: fails('os-version') },
      { id: 'device-encryption', name: 'Device encryption', whatItChecks: 'Checks that device storage encryption is confirmed.', seriousness: 'Required', limit: 'Encryption must be on and reported', enabled: true, devicesFailing: fails('device-encryption') },
      { id: 'device-information-updates', name: 'Device information updates', whatItChecks: 'Checks when the device last reported to management.', seriousness: 'Recommended', limit: 'Within 60 minutes', enabled: true, devicesFailing: staleCount },
    ],
  }
}

function hasStaleComplianceData(device: Device): boolean {
  if (device.compliance === 'Stale' || !device.lastMdmSyncAt) return true
  const lastSyncAt = new Date(device.lastMdmSyncAt).getTime()
  return Number.isNaN(lastSyncAt) || Date.now() - lastSyncAt > 60 * 60_000
}

function CompliancePage({
  devices,
  isDemoMode,
  tenant,
  workspace,
  isLoading,
  error,
  onOpenDevice,
  onRetry,
}: {
  devices: Device[]
  isDemoMode: boolean
  tenant: string
  workspace: string
  isLoading: boolean
  error: string
  onOpenDevice: (device: Device) => void
  onRetry: () => void
}) {
  const [policy, setPolicy] = useState<CompliancePolicy | null>(null)
  const [policyLoading, setPolicyLoading] = useState(true)
  const [policyError, setPolicyError] = useState('')
  const [retryToken, setRetryToken] = useState(0)

  useEffect(() => {
    if (isDemoMode) {
      setPolicy(createDemoCompliancePolicy(devices))
      setPolicyLoading(false)
      setPolicyError('')
      return
    }

    let cancelled = false
    setPolicyLoading(true)
    setPolicyError('')
    void getCompliancePolicy(getApiScope(tenant, workspace))
      .then((result) => {
        if (!cancelled) setPolicy(result)
      })
      .catch(() => {
        if (!cancelled) {
          setPolicy(null)
          setPolicyError("Couldn't load, try again.")
        }
      })
      .finally(() => {
        if (!cancelled) setPolicyLoading(false)
      })
    return () => { cancelled = true }
  }, [devices, isDemoMode, retryToken, tenant, workspace])

  const compliantDevices = devices.filter((device) =>
    device.compliance === 'Compliant' && !hasStaleComplianceData(device))
  const needsAttention = devices
    .filter((device) => device.compliance === 'Non-compliant' || hasStaleComplianceData(device))
    .sort((left, right) => Number(right.compliance === 'Non-compliant') - Number(left.compliance === 'Non-compliant'))
  const compliantCount = compliantDevices.length
  const percentage = devices.length ? Math.round(compliantCount / devices.length * 100) : 0
  const errorMessage = error && !isDemoMode ? error : policyError

  function retryCompliance() {
    setPolicyError('')
    setRetryToken((current) => current + 1)
    onRetry()
  }

  return <>
    <PageHeading eyebrow="Device security" title="Compliance" description="See which devices meet company security rules and what to fix." />
    {(isLoading || policyLoading) && <section className="compliance-loading" aria-label="Loading compliance data" role="status">
      <div className="compliance-skeleton compliance-skeleton-summary" />
      <div className="compliance-skeleton compliance-skeleton-heading" />
      <div className="compliance-skeleton compliance-skeleton-row" />
      <div className="compliance-skeleton compliance-skeleton-row" />
      <div className="compliance-skeleton compliance-skeleton-heading" />
      <div className="compliance-skeleton compliance-skeleton-table" />
    </section>}
    {!isLoading && !policyLoading && errorMessage && <section className="compliance-load-error" role="alert">
      <p>{errorMessage || "Couldn't load, try again."}</p>
      <button type="button" className="button button-secondary" onClick={retryCompliance}>Try again</button>
    </section>}
    {!isLoading && !policyLoading && !errorMessage && policy && <>
      <section className="compliance-progress-summary" aria-label="Compliance summary">
        <p><strong>{compliantCount} of {devices.length} devices</strong> meet security rules <span>({percentage}%)</span></p>
        <div className="compliance-progress-track" role="progressbar" aria-label="Devices meeting security rules" aria-valuemin={0} aria-valuemax={devices.length || 1} aria-valuenow={compliantCount}>
          <span style={{ width: `${percentage}%` }} />
        </div>
        <small>Last checked {formatFullDateTime(policy.lastCheckedAt)}</small>
      </section>

      <section className="compliance-device-section" aria-labelledby="compliance-attention-title">
        <div className="compliance-section-heading"><div><h2 id="compliance-attention-title">Needs attention</h2><p>These devices don’t currently meet the checks or need a fresh update.</p></div></div>
        {needsAttention.map((device) => {
          const isStale = device.compliance !== 'Non-compliant' && hasStaleComplianceData(device)
          const reason = isStale
            ? 'Device information has not been updated recently.'
            : device.failedSecurityRules[0] ?? 'This device does not meet a security rule.'
          const fix = device.complianceFixSuggestion
            || (isStale ? 'Ask the user to connect the device and sync it.' : 'Review the device security settings with the user.')
          return <article className="compliance-attention-row" key={device.recordId}>
            <DeviceGlyph kind={device.kind} />
            <div className="compliance-device-copy">
              <div className="compliance-device-title"><strong>{device.name}</strong><span className={`compliance-state-label ${isStale ? 'compliance-state-stale' : 'compliance-state-failed'}`}>{isStale ? 'Data is old' : 'Non-compliant'}</span></div>
              <small>{device.owner}</small>
              <p>{reason}</p>
              <small className="compliance-fix-text">Next step: {fix}</small>
            </div>
            <a className="compliance-view-device" href={`/devices/${encodeURIComponent(device.id)}`} onClick={(event) => {
              event.preventDefault()
              onOpenDevice(device)
            }}>View device</a>
          </article>
        })}
        {needsAttention.length === 0 && <p className="compliance-all-clear">
          {devices.length === 0
            ? 'No devices yet.'
            : compliantCount === devices.length
              ? 'Great news. All devices meet security rules.'
              : 'No devices need attention right now.'}
        </p>}
      </section>

      {compliantDevices.length > 0 && <details className="compliance-compliant-section">
        <summary>Show {compliantDevices.length} compliant devices</summary>
        <div className="compliance-compliant-list">
          {compliantDevices.map((device) => <div className="compliance-compliant-row" key={device.recordId}>
            <DeviceGlyph kind={device.kind} /><span><strong>{device.name}</strong><small>{device.owner}</small></span>
            <span className="compliance-state-label compliance-state-good">Compliant</span>
            <a href={`/devices/${encodeURIComponent(device.id)}`} onClick={(event) => {
              event.preventDefault()
              onOpenDevice(device)
            }}>View device</a>
          </div>)}
        </div>
      </details>}

      <section className="compliance-rules-section" aria-labelledby="compliance-rules-title">
        <div className="compliance-section-heading"><div><h2 id="compliance-rules-title">Security rules</h2><p>Rules used to check devices in this workspace.</p></div></div>
        <p className="compliance-policy-meta"><strong>Policy {policy.policyVersion}</strong><span>Last changed {formatFullDateTime(policy.lastChangedAt)}</span></p>
        <div className="compliance-rules-table-wrap">
          <table className="compliance-rules-table">
            <thead><tr><th>Rule name</th><th>What it checks</th><th>How serious</th><th>Devices failing</th></tr></thead>
            <tbody>{policy.rules.map((rule) => <tr key={rule.id}>
              <th scope="row">{rule.name}</th>
              <td>{rule.whatItChecks}</td>
              <td>{rule.seriousness}</td>
              <td>{rule.devicesFailing}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </>}
  </>
}

const activityPageSize = 5

function friendlyActivitySource(signal: ActivitySignal, device: Device): string {
  switch (signal.label) {
    case 'MDM cloud sync':
    case 'Hardware check-in':
      return device.mdmProvider === 'Intune' ? 'Microsoft Intune' : device.mdmProvider
    case 'PWA authentication':
    case 'Explicit logout':
      return 'Company sign-in'
    case 'PWA foreground activity':
    case 'Session start':
      return 'Work app'
    case 'Protected API request':
      return 'App server'
    default:
      return 'Device activity'
  }
}

function createDemoDeviceActivity(device: Device, audit: AuditEvent[]): ApiDeviceActivityEvent[] {
  const signalEvents: ApiDeviceActivityEvent[] = device.signals
    .filter((signal): signal is ActivitySignal & { occurredAt: string } => signal.occurredAt !== null)
    .map((signal) => {
      const eventInfo: Record<string, { type: string; name: string; description: string }> = {
        'MDM cloud sync': { type: 'MDM sync', name: 'Device synced with MDM', description: 'Device information was refreshed by its management provider.' },
        'Hardware check-in': { type: 'Device check-in', name: 'Device checked in', description: 'The device reported to its management service.' },
        'PWA authentication': { type: 'Sign-in', name: 'Signed in to a work app', description: 'The assigned user signed in to a work app.' },
        'PWA foreground activity': { type: 'Work app used', name: 'Work app used', description: 'Activity was recorded in a work app.' },
        'Protected API request': { type: 'Data request', name: 'Work app requested data', description: 'A work app requested protected information.' },
        'Session start': { type: 'Session started', name: 'Work app session started', description: 'A session began in a work app.' },
        'Explicit logout': { type: 'Sign-out', name: 'Signed out', description: 'A sign-out was recorded for a work session.' },
      }
      const event = eventInfo[signal.label] ?? { type: 'Other', name: signal.label, description: 'Device activity was recorded.' }
      const source = friendlyActivitySource(signal, device)
      return {
        id: `demo-${device.recordId}-${signal.label}`,
        ...event,
        occurredAt: signal.occurredAt,
        source,
        details: `Recorded by ${source}.`,
      }
    })
  const auditEvents = audit
    .filter((event): event is AuditEvent & { occurredAt: string } =>
      Boolean(event.occurredAt) && (event.target.includes(device.id) || event.target.includes(device.name)))
    .map((event) => {
      const action = event.action.toLowerCase()
      const type = /approv|reject|access request/.test(action)
        ? 'Approval decision'
        : /compliance/.test(action)
          ? 'Compliance change'
          : /suspend|revoke|retire|status/.test(action)
            ? 'Status change'
            : 'Other'
      return {
        id: event.eventId,
        type,
        name: type === 'Approval decision' ? 'Device approval decision' : type === 'Compliance change' ? 'Device security status changed' : type === 'Status change' ? 'Device status changed' : 'Device activity recorded',
        description: `${event.actor} recorded ${action}.`,
        occurredAt: event.occurredAt,
        source: 'Governance portal',
        details: `Recorded by ${event.actor} (${event.role}). Outcome: ${event.outcome}. Reason: ${event.reason}`,
      }
    })
  return [...signalEvents, ...auditEvents].sort((left, right) => new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime())
}

function TrackingPolicyPage({
  devices,
  tenant,
  workspace,
  isDemoMode,
}: {
  devices: Device[]
  tenant: string
  workspace: string
  isDemoMode: boolean
}) {
  const [policy, setPolicy] = useState<TrackingPolicy | null>(null)
  const [inactiveDevices, setInactiveDevices] = useState<InactiveDevice[]>([])
  const [reason, setReason] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError('')
    if (isDemoMode) {
      const demoPolicy: TrackingPolicy = {
        tenantId: 'demo-tenant',
        workspaceId: workspace,
        activeWithinHours: 24,
        inactiveAfterDays: 7,
        dormantAfterDays: 30,
        retentionDays: 365,
        updatedAt: new Date().toISOString(),
      }
      const demoInactive = devices
        .map((device) => ({
          deviceId: device.recordId,
          displayId: device.id,
          deviceName: device.name,
          ownerDisplayName: device.owner,
          approvalState: device.approval,
          complianceState: device.compliance,
          lastActivityAt: latestActivityAt(device),
          activityClassification: activityClassLabel(classifyActivity(device)),
          tenantId: demoPolicy.tenantId,
          workspaceId: workspace,
        }))
        .filter((device) => ['Inactive', 'Dormant', 'Never used', 'Unknown'].includes(device.activityClassification))
      setPolicy(demoPolicy)
      setInactiveDevices(demoInactive)
      setIsLoading(false)
      return () => { cancelled = true }
    }

    try {
      const scope = getApiScope(tenant, workspace)
      void Promise.all([getTrackingPolicy(scope), getInactiveDevices(scope)])
        .then(([nextPolicy, nextInactiveDevices]) => {
          if (cancelled) return
          setPolicy(nextPolicy)
          setInactiveDevices(nextInactiveDevices)
        })
        .catch((requestError: unknown) => {
          if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Couldn’t load tracking policy.')
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false)
        })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Couldn’t load tracking policy.')
      setIsLoading(false)
    }
    return () => { cancelled = true }
  }, [devices, isDemoMode, tenant, workspace, retryCount])

  async function savePolicy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!policy || isSaving) return
    setIsSaving(true)
    setSaveMessage('')
    setError('')
    try {
      const values = {
        activeWithinHours: policy.activeWithinHours,
        inactiveAfterDays: policy.inactiveAfterDays,
        dormantAfterDays: policy.dormantAfterDays,
        retentionDays: policy.retentionDays,
        reason: reason.trim(),
      }
      const saved = isDemoMode
        ? { ...policy, ...values, updatedAt: new Date().toISOString() }
        : await updateTrackingPolicy(getApiScope(tenant, workspace), values)
      setPolicy(saved)
      setReason('')
      setSaveMessage('Tracking policy saved for the selected workspace.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Couldn’t save tracking policy.')
    } finally {
      setIsSaving(false)
    }
  }

  return <>
    <PageHeading eyebrow="Governance" title="Device activity settings" description="Choose when a device is active, recently active, inactive, or dormant.">
      <span className="scope-pill" aria-label="Current scope">
        <span>Company</span><strong>{tenant}</strong><span aria-hidden="true">·</span><span>Workspace</span><strong>{workspace}</strong>
      </span>
    </PageHeading>
    {isLoading
      ? <div className="loading-state" role="status">Loading tracking policy…</div>
      : error && !policy
        ? <section className="activity-error" role="alert"><p>Couldn’t load tracking policy: {error}</p><button className="button button-secondary" type="button" onClick={() => setRetryCount((count) => count + 1)}>Try again</button></section>
        : policy && <>
          {error && <div className="api-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError('')}>Dismiss</button></div>}
          {saveMessage && <div className="signal-disclaimer" role="status"><CheckCircle2 size={15} /><span>{saveMessage}</span></div>}
          <section className="panel tracking-policy-panel" aria-labelledby="tracking-policy-heading">
            <div className="panel-heading"><div><h2 id="tracking-policy-heading">How we label device activity</h2><p>We use the most recent activity from the device’s work apps and services.</p></div></div>
            <form className="tracking-policy-form" onSubmit={(event) => void savePolicy(event)}>
              <div className="settings-number-grid">
                <label className="settings-field">Count as active within
                  <div><input type="number" min={1} max={24} required value={policy.activeWithinHours} onChange={(event) => setPolicy({ ...policy, activeWithinHours: Number(event.target.value) })} /><span>hours</span></div>
                  <small>Activity in the past {policy.activeWithinHours} hours counts as Active today.</small>
                </label>
                <label className="settings-field">Recently active for up to
                  <div><input type="number" min={2} max={90} required value={policy.inactiveAfterDays} onChange={(event) => setPolicy({ ...policy, inactiveAfterDays: Number(event.target.value) })} /><span>days</span></div>
                  <small>More than {policy.activeWithinHours} hours and up to {policy.inactiveAfterDays} days without activity counts as Recently active.</small>
                </label>
                <label className="settings-field">Count as dormant after
                  <div><input type="number" min={3} max={365} required value={policy.dormantAfterDays} onChange={(event) => setPolicy({ ...policy, dormantAfterDays: Number(event.target.value) })} /><span>days</span></div>
                  <small>More than {policy.inactiveAfterDays} days without activity counts as Inactive. More than {policy.dormantAfterDays} days counts as Dormant.</small>
                </label>
                <label className="settings-field">Keep activity history for
                  <div><input type="number" min={30} max={3650} required value={policy.retentionDays} onChange={(event) => setPolicy({ ...policy, retentionDays: Number(event.target.value) })} /><span>days</span></div>
                  <small>Activity history is kept for {policy.retentionDays} days. Device records are not deleted.</small>
                </label>
              </div>
              <label className="settings-field tracking-policy-reason"><span>Why are you changing this? <strong>(required)</strong></span>
                <textarea required minLength={12} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="For example: Keep inactive devices visible for longer." />
                <small>Enter at least 12 characters to enable Save. Your reason is saved with the change.</small>
              </label>
              <div className="tracking-policy-footer">
                <span className="settings-readonly">Last saved: {formatFullDateTime(policy.updatedAt)} (shown in your time zone; stored in UTC)</span>
                <button className="button button-primary" type="submit" disabled={isSaving || reason.trim().length < 12}>{isSaving ? 'Saving…' : 'Save settings'}</button>
              </div>
            </form>
          </section>
          <section className="panel tracking-inactive-panel" aria-labelledby="tracking-inactive-heading">
            <div className="panel-heading"><div><h2 id="tracking-inactive-heading">Devices with little or no recent activity</h2><p>Activity is shown separately from approval and compliance.</p></div><span className="source-chip">{inactiveDevices.length} devices</span></div>
            {inactiveDevices.length === 0
              ? <div className="activity-empty" role="status">No inactive devices in {tenant} / {workspace}.</div>
              : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Device</th><th>User</th><th>Activity</th><th>Last used</th><th>Approval</th><th>Compliance</th></tr></thead><tbody>
                {inactiveDevices.map((device) => <tr key={device.deviceId}>
                  <td><strong>{device.deviceName}</strong><small>{device.displayId}</small></td>
                  <td>{device.ownerDisplayName}</td>
                  <td>{device.activityClassification}</td>
                  <td>{device.lastActivityAt ? formatActivityTimestamp(device.lastActivityAt) : 'Not recorded'}</td>
                  <td>{device.approvalState}</td>
                  <td>{device.complianceState}</td>
                </tr>)}
              </tbody></table></div>}
          </section>
        </>}
  </>
}

function SignalsPage({
  devices,
  selectedDeviceId,
  tenant,
  workspace,
  audit,
  isDemoMode,
  isLoading,
  error,
  onSelectDevice,
  onRetry,
}: {
  devices: Device[]
  selectedDeviceId: string
  tenant: string
  workspace: string
  audit: AuditEvent[]
  isDemoMode: boolean
  isLoading: boolean
  error: string
  onSelectDevice: (deviceId: string) => void
  onRetry: () => void
}) {
  const selected = devices.find((device) => device.recordId === selectedDeviceId || device.id === selectedDeviceId)
    ?? (!selectedDeviceId ? devices[0] : undefined)
  const [timeline, setTimeline] = useState<ApiDeviceActivityEvent[]>([])
  const [activityClassification, setActivityClassification] = useState('')
  const [timelineLoading, setTimelineLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [timelineError, setTimelineError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [eventType, setEventType] = useState('All event types')
  const [dateRange, setDateRange] = useState('7 days')
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    setTimeline([])
    setTimelineError('')
    setHasMore(false)
    if (!selected || isLoading) {
      setTimelineLoading(isLoading)
      return () => { cancelled = true }
    }

    setTimelineLoading(true)
    if (isDemoMode) {
      const events = createDemoDeviceActivity(selected, audit)
      setTimeline(events.slice(0, activityPageSize))
      setHasMore(events.length > activityPageSize)
      setActivityClassification(activityClassLabel(classifyActivity(selected)))
      setTimelineLoading(false)
      return () => { cancelled = true }
    }

    try {
      const scope = getApiScope(tenant, workspace)
      void getDeviceActivity(scope, selected.recordId, 0, activityPageSize)
        .then((response) => {
          if (cancelled) return
          setTimeline(response.events)
          setHasMore(response.hasMore)
          setActivityClassification(response.activityClassification)
        })
        .catch((requestError: unknown) => {
          if (!cancelled) setTimelineError(requestError instanceof Error ? requestError.message : 'Couldn’t load activity.')
        })
        .finally(() => {
          if (!cancelled) setTimelineLoading(false)
        })
    } catch (requestError) {
      setTimelineError(requestError instanceof Error ? requestError.message : 'Couldn’t load activity.')
      setTimelineLoading(false)
    }
    return () => { cancelled = true }
  }, [selected?.recordId, isDemoMode, isLoading, tenant, workspace, audit, retryCount])

  async function loadMoreActivity() {
    if (!selected || loadingMore || !hasMore) return
    setLoadingMore(true)
    setTimelineError('')
    try {
      if (isDemoMode) {
        const events = createDemoDeviceActivity(selected, audit)
        setTimeline(events.slice(0, timeline.length + activityPageSize))
        setHasMore(events.length > timeline.length + activityPageSize)
      } else {
        const response = await getDeviceActivity(getApiScope(tenant, workspace), selected.recordId, timeline.length, activityPageSize)
        setTimeline((current) => [...current, ...response.events])
        setHasMore(response.hasMore)
      }
    } catch (requestError) {
      setTimelineError(requestError instanceof Error ? requestError.message : 'Couldn’t load older activity.')
    } finally {
      setLoadingMore(false)
    }
  }

  const activityClass = selected
    ? activityClassFromLabel(activityClassification) ?? classifyActivity(selected)
    : 'unknown'
  const filteredTimeline = useMemo(() => {
    const now = new Date()
    const cutoff = dateRange === 'Today'
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
      : new Date(now.getTime() - (dateRange === '7 days' ? 7 : 30) * 86_400_000)
    return timeline.filter((event) =>
      (eventType === 'All event types' || event.type === eventType)
      && new Date(event.occurredAt) >= cutoff)
  }, [timeline, eventType, dateRange])

  return <>
    <PageHeading eyebrow="Activity" title="Device activity" description="See when this device was last used and what happened.">
      <label className="module-device-picker" title="Choose which device’s activity to view."><span>Device</span><select value={selected?.id ?? ''} onChange={(event) => onSelectDevice(event.target.value)} disabled={devices.length === 0}>
        {devices.length === 0 && <option value="">No devices available</option>}
        {devices.map((device) => <option key={device.recordId} value={device.id}>{device.name} · {device.owner}</option>)}
      </select></label>
    </PageHeading>
    {isLoading
      ? <div className="activity-page-skeleton" role="status" aria-label="Loading device activity"><span /><span /><span /></div>
      : !selected
        ? error
          ? <div className="activity-error" role="alert"><p>Couldn’t load activity, try again.</p><button className="button button-secondary" type="button" onClick={onRetry}>Try again</button></div>
          : devices.length === 0
            ? <div className="activity-empty" role="status">No devices yet.</div>
            : <div className="activity-empty" role="status">This device isn’t available in the selected workspace. Choose another device above.</div>
        : <>
          <section className="module-selected-device"><DeviceGlyph kind={selected.kind} /><div><span className="eyebrow">SELECTED DEVICE</span><strong>{selected.name}</strong><small>{selected.owner} · {selected.workspace} · {selected.platform} {selected.version}</small></div><ApprovalPill state={selected.approval} /><CompliancePill state={selected.compliance} /></section>
          <section className="activity-status-card" aria-label="Device activity status">
            <span className={`activity-status-badge activity-status-${activityClass}`}><Activity size={15} />{activityClassLabel(activityClass)}</span>
            <p>{activitySummary(activityClass, selected)}</p>
          </section>
          <section className="panel activity-signals-panel" aria-labelledby="activity-signals-title">
            <div className="panel-heading"><div><h2 id="activity-signals-title">Last used signals</h2><p>Times are shown in your local timezone.</p></div></div>
            {isLoading
              ? <div className="activity-table-skeleton" role="status" aria-label="Loading activity dates"><span /><span /><span /></div>
              : <div className="activity-signals-table-wrap"><table className="activity-signals-table"><thead><tr><th>What happened</th><th>When</th><th>Where it came from</th></tr></thead><tbody>
                {selected.signals.map((signal) => <tr key={signal.label}>
                  <th scope="row">{activitySignalTitle(signal.label)}</th>
                  <td className={signal.occurredAt ? '' : 'activity-not-recorded'}>{signal.occurredAt ? formatActivityTimestamp(signal.occurredAt) : 'Not recorded yet'}</td>
                  <td>{signal.source.trim() ? friendlyActivitySource(signal, selected) : <span className="activity-not-recorded">Not recorded yet</span>}</td>
                </tr>)}
              </tbody></table></div>}
          </section>
          <p className="signal-disclaimer"><Shield size={15} /><span>These activity dates are separate signals. A missing event does not automatically mean a device is unsafe.</span></p>
          <section className="panel activity-timeline-panel" aria-labelledby="activity-timeline-title">
            <div className="panel-heading"><div><h2 id="activity-timeline-title">Recent activity</h2><p>Events are shown newest first.</p></div></div>
            <div className="activity-timeline-filters">
              <label><span>Event type</span><select value={eventType} onChange={(event) => setEventType(event.target.value)}><option>All event types</option>{['Sign-in', 'Work app used', 'Device check-in', 'Approval decision', 'Compliance change', 'Status change', 'MDM sync', 'Data request', 'Session started', 'Sign-out', 'Other'].map((type) => <option key={type}>{type}</option>)}</select></label>
              <label><span>Date range</span><select value={dateRange} onChange={(event) => setDateRange(event.target.value)}><option>Today</option><option>7 days</option><option>30 days</option></select></label>
            </div>
            {timelineLoading
              ? <div className="activity-timeline-skeleton" role="status" aria-label="Loading timeline"><span /><span /><span /></div>
              : timelineError
                ? <div className="activity-error" role="alert"><p>Couldn’t load activity, try again.</p><button className="button button-secondary" type="button" onClick={() => setRetryCount((count) => count + 1)}>Try again</button></div>
                : filteredTimeline.length > 0
                  ? <div className="activity-timeline-list">{filteredTimeline.map((event) => <details className="activity-event" key={event.id}>
                    <summary><span className="activity-event-marker"><Activity size={14} /></span><span className="activity-event-content"><strong>{event.name}</strong><span>{event.description}</span><time dateTime={event.occurredAt}>{formatActivityTimestamp(event.occurredAt)}</time><small>{event.source}</small></span><ChevronDown size={16} className="activity-event-chevron" /></summary>
                    <div className="activity-event-details">{event.details}</div>
                  </details>)}</div>
                  : timeline.length === 0
                    ? <div className="activity-empty" role="status">No activity recorded for this device yet.</div>
                    : <div className="activity-empty" role="status">No events match these filters.</div>}
            {hasMore && <div className="activity-load-more"><button type="button" className="button button-secondary" onClick={() => void loadMoreActivity()} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</button></div>}
          </section>
        </>}
  </>
}

function RemoteCommandsPage({
  devices,
  tenant,
  workspace,
  canManage,
  initialDevice,
  onClosePanel,
  onChanged,
  devicesLoading,
  devicesError,
  onRetry,
}: {
  devices: Device[]
  tenant: string
  workspace: string
  canManage: boolean
  initialDevice: Device | null
  onClosePanel: () => void
  onChanged: () => void
  devicesLoading: boolean
  devicesError: string
  onRetry: () => void
}) {
  const [search, setSearch] = useState('')
  const [approvalFilter, setApprovalFilter] = useState('All')
  const [selectedDeviceId, setSelectedDeviceId] = useState(initialDevice?.recordId ?? '')
  const [command, setCommand] = useState<RemoteCommand>('SYNC')
  const [reason, setReason] = useState('')
  const [deviceNameConfirmation, setDeviceNameConfirmation] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<RemoteCommandResponse[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [historyRetryCount, setHistoryRetryCount] = useState(0)
  const [historyStatus, setHistoryStatus] = useState('All')
  const [historyDateRange, setHistoryDateRange] = useState('30 days')
  const [approvalCommandId, setApprovalCommandId] = useState('')
  const [approvalReason, setApprovalReason] = useState('')
  const [approving, setApproving] = useState(false)
  const [approvalError, setApprovalError] = useState('')
  const scope = useMemo(() => getApiScope(tenant, workspace), [tenant, workspace])
  const selectedDevice = devices.find((device) => device.recordId === selectedDeviceId) ?? null
  const supportedCommands = selectedDevice ? supportedRemoteCommands(selectedDevice) : []
  const searchTerm = search.trim().toLowerCase()
  const filteredDevices = devices.filter((device) =>
    (approvalFilter === 'All' || device.approval === approvalFilter)
    && `${device.id} ${device.name} ${device.platform} ${device.owner} ${device.workspace} ${device.mdmProvider}`
      .toLowerCase().includes(searchTerm))

  useEffect(() => {
    if (!initialDevice) return
    setSelectedDeviceId(initialDevice.recordId)
  }, [initialDevice])

  useEffect(() => {
    if (!selectedDevice) return
    setCommand(supportedRemoteCommands(selectedDevice)[0] ?? 'SYNC')
    setReason('')
    setDeviceNameConfirmation('')
    setConfirming(false)
    setError('')
  }, [selectedDeviceId])

  useEffect(() => {
    let cancelled = false
    let firstLoad = true
    const dateRanges: Record<string, number | null> = {
      Today: 1,
      '7 days': 7,
      '30 days': 30,
      'All time': null,
    }
    const days = dateRanges[historyDateRange]
    const from = days === null ? undefined : new Date(Date.now() - (days ?? 30) * 24 * 60 * 60_000).toISOString()
    const loadHistory = () => {
      void getRemoteCommands(scope, historyStatus, from, undefined)
        .then((records) => {
          if (!cancelled) {
            setHistory(records)
            setHistoryError('')
          }
        })
        .catch(() => {
          if (!cancelled) setHistoryError("Couldn't load command history, try again.")
        })
        .finally(() => {
          if (!cancelled && firstLoad) {
            firstLoad = false
            setHistoryLoading(false)
          }
        })
    }
    setHistoryLoading(true)
    loadHistory()
    const refresh = window.setInterval(loadHistory, 1500)
    return () => {
      cancelled = true
      window.clearInterval(refresh)
    }
  }, [scope, historyStatus, historyDateRange, historyRetryCount])

  function retryHistory() {
    setHistoryLoading(true)
    setHistoryError('')
    setHistoryRetryCount((count) => count + 1)
  }

  async function sendCommand() {
    if (!selectedDevice || !supportedCommands.includes(command)) return
    setIsSending(true)
    setError('')
    try {
      await submitRemoteCommand(
        scope,
        selectedDevice.recordId,
        command,
        reason.trim(),
        deviceNameConfirmation.trim(),
      )
      setConfirming(false)
      setReason('')
      setDeviceNameConfirmation('')
      onChanged()
      setError('')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Couldn't send the command, try again.")
    } finally {
      setIsSending(false)
    }
  }

  async function approveCommand(commandId: string) {
    if (!approvalReason.trim()) {
      setApprovalError('Enter a reason for approving this command.')
      return
    }
    setApproving(true)
    setApprovalError('')
    try {
      await approveRemoteCommand(scope, commandId, approvalReason.trim())
      setApprovalCommandId('')
      setApprovalReason('')
      onChanged()
    } catch (submitError) {
      setApprovalError(submitError instanceof Error ? submitError.message : "Couldn't approve this command, try again.")
    } finally {
      setApproving(false)
    }
  }

  function chooseDevice(device: Device) {
    setSelectedDeviceId(device.recordId)
    setApprovalCommandId('')
  }

  const needsTypedName = command === 'RETIRE' || command === 'WIPE'
  const canReviewCommand = selectedDevice !== null
    && supportedCommands.includes(command)
    && reason.trim().length > 0
    && (!needsTypedName || deviceNameConfirmation.trim().toLocaleLowerCase() === selectedDevice.name.toLocaleLowerCase())

  return <>
    <PageHeading eyebrow="" title="Remote commands" description="Lock, sync, retire or wipe a device. Every command needs a reason." />
    <section className="remote-command-list panel">
      <div className="panel-heading"><div><h2>Devices</h2><p>Choose a device to see the actions it supports.</p></div></div>
      <div className="remote-command-toolbar">
        <label className="search-field"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search devices" /></label>
        <label className="filter-select"><ListFilter size={15} /><select value={approvalFilter} onChange={(event) => setApprovalFilter(event.target.value)} aria-label="Filter devices by approval"><option>All</option><option>Pending</option><option>Approved</option><option>Rejected</option><option>Suspended</option><option>Revoked</option></select><ChevronDown size={14} /></label>
      </div>
      {devicesLoading
        ? <div className="command-table-skeleton" role="status" aria-label="Loading devices"><span /><span /><span /><span /></div>
        : devicesError
          ? <div className="friendly-error" role="alert"><span>Couldn't load devices, try again.</span><button type="button" onClick={onRetry}>Try again</button></div>
          : filteredDevices.length === 0
            ? <p className="executive-empty">{devices.length === 0 ? 'No devices are available in this workspace.' : 'No devices match these filters.'}</p>
            : <div className="remote-device-table-wrap"><table className="remote-device-table">
              <thead><tr><th>Device</th><th>Owner</th><th>Workspace</th><th>Approval</th><th>Compliance</th><th>MDM provider</th>{canManage && <th>Actions</th>}</tr></thead>
              <tbody>{filteredDevices.map((device) => <tr key={device.recordId}>
                <td><span className="remote-table-device"><DeviceGlyph kind={device.kind} /><span><strong>{device.name}</strong><small>{device.id} · {device.platform}</small></span></span></td>
                <td>{device.owner}</td><td>{device.workspace}</td><td><ApprovalPill state={device.approval} /></td><td><CompliancePill state={device.compliance} /></td><td>{device.mdmProvider}</td>
                {canManage && <td><button type="button" className="button button-secondary" onClick={() => chooseDevice(device)}>Choose command</button></td>}
              </tr>)}</tbody>
            </table></div>}
    </section>

    {canManage && selectedDevice && <div className="application-overlay remote-command-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSending) { onClosePanel(); setSelectedDeviceId('') } }}>
      <aside className="application-side-panel remote-command-panel" role="dialog" aria-modal="true" aria-labelledby="remote-command-panel-title">
        <div className="application-side-panel-heading remote-command-panel-heading"><div><h2 id="remote-command-panel-title">Choose a command</h2><p>{selectedDevice.name} · {selectedDevice.id}</p></div><button type="button" aria-label="Close command panel" onClick={() => { onClosePanel(); setSelectedDeviceId('') }}><X size={18} /></button></div>
        {supportedCommands.length === 0
          ? <p className="executive-empty">This device’s provider and enrollment do not support remote commands.</p>
          : <>
            <label className="manager-field"><span>Command</span><select value={command} onChange={(event) => { setCommand(event.target.value as RemoteCommand); setConfirming(false); setError('') }}>
              {supportedCommands.map((supported) => <option key={supported} value={supported}>{supportedRemoteCommandLabel(supported)}</option>)}
            </select></label>
            {command === 'WIPE' && <p className="remote-command-warning">Wipe removes work data from the device.</p>}
            {(command === 'WIPE' || command === 'RETIRE') && <label className="manager-field"><span>Type the device name to confirm</span><input value={deviceNameConfirmation} onChange={(event) => setDeviceNameConfirmation(event.target.value)} placeholder={selectedDevice.name} /></label>}
            <label className="manager-field"><span>Reason <small>(required)</small></span><textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} placeholder="Why is this command needed?" /></label>
            {error && <p className="friendly-inline-error" role="alert">{error}</p>}
            {confirming
              ? <div className="remote-command-confirmation" role="alertdialog" aria-label="Confirm remote command"><strong>Send {command.toLowerCase()} to {selectedDevice.name}?</strong><p>{reason}</p><div><button type="button" className="button button-secondary" onClick={() => setConfirming(false)} disabled={isSending}>Cancel</button><button type="button" className="button button-primary" onClick={() => void sendCommand()} disabled={isSending}>{isSending ? 'Sending…' : 'Confirm and send'}</button></div></div>
              : <button type="button" className="button button-primary" disabled={!canReviewCommand || isSending} onClick={() => setConfirming(true)}>Review command</button>}
          </>}
      </aside>
    </div>}

    <section className="panel command-history-panel">
      <div className="panel-heading"><div><h2>Command history</h2><p>See who requested each action and what happened.</p></div></div>
      <div className="remote-command-toolbar">
        <label className="filter-select"><ListFilter size={15} /><select value={historyStatus} onChange={(event) => setHistoryStatus(event.target.value)} aria-label="Filter commands by status">{['All', 'Requested', 'Sent to provider', 'Acknowledged', 'Completed', 'Failed'].map((status) => <option key={status}>{status}</option>)}</select><ChevronDown size={14} /></label>
        <label className="filter-select"><Clock3 size={15} /><select value={historyDateRange} onChange={(event) => setHistoryDateRange(event.target.value)} aria-label="Filter commands by date range"><option>Today</option><option>7 days</option><option>30 days</option><option>All time</option></select><ChevronDown size={14} /></label>
      </div>
      {historyError && <div className="friendly-error" role="alert"><span>{historyError}</span><button type="button" onClick={retryHistory}>Try again</button></div>}
      {approvalError && <p className="friendly-inline-error" role="alert">{approvalError}</p>}
      {approvalCommandId && <div className="remote-approval-box"><label className="manager-field"><span>Reason for second approval</span><textarea value={approvalReason} onChange={(event) => setApprovalReason(event.target.value)} maxLength={500} /></label><button type="button" className="button button-primary" onClick={() => void approveCommand(approvalCommandId)} disabled={approving}>{approving ? 'Approving…' : 'Approve and send'}</button></div>}
      {historyLoading && history.length === 0
        ? <div className="command-history-skeleton" role="status" aria-label="Loading command history"><span /><span /><span /></div>
        : historyError
          ? null
          : history.length === 0
          ? <p className="executive-empty">No commands have been sent yet.</p>
          : <div className="command-history-table-wrap"><table className="command-history-table">
            <thead><tr><th>Who requested it</th><th>Device</th><th>Command</th><th>Reason</th><th>Status</th><th>Time</th><th>Provider operation</th>{history.some((item) => item.canApprove) && <th>Action</th>}</tr></thead>
            <tbody>{history.map((item) => <tr key={item.id}>
              <td>{item.requestedBy}</td><td><strong>{item.deviceDisplayId}</strong><small>{item.deviceName}</small></td><td>{item.command}</td><td>{item.reason}</td>
              <td><span className={`command-status command-status-${item.status.toLowerCase().replace(/ /g, '-')}`}>{item.status}</span>{item.failureReason && <small className="command-failure-reason">{item.failureReason}</small>}{item.secondApprovalStatus === 'Pending' && <small className="command-approval-state">Waiting for second approval</small>}</td>
              <td><time dateTime={item.requestedAt}>{formatFullDateTime(item.requestedAt)}</time></td><td>{item.providerOperationId || 'Not sent yet'}</td>
              {item.canApprove && <td><button type="button" className="button button-secondary" onClick={() => { setApprovalCommandId(item.id); setApprovalError('') }}>Approve</button></td>}
            </tr>)}</tbody>
          </table></div>}
    </section>
  </>
}

function supportedRemoteCommands(device: Device): RemoteCommand[] {
  const isApple = device.mdmProvider === 'Apple MDM' && ['iOS', 'iPadOS', 'macOS'].includes(device.platform)
  const isAndroid = device.mdmProvider === 'Android Enterprise' && device.platform === 'Android'
  const isIntune = device.mdmProvider === 'Intune'
  if (!isApple && !isAndroid && !isIntune) return []
  const commands: RemoteCommand[] = ['SYNC', 'LOCK']
  const hasManagedCorporateEnrollment = device.ownership === 'Corporate' && (
    (isIntune && device.enrollmentSource.toLowerCase().includes('enrollment'))
    || (isApple && device.enrollmentSource.toLowerCase().includes('automated'))
    || (isAndroid && device.enrollmentSource.toLowerCase().includes('android enterprise'))
  )
  if (hasManagedCorporateEnrollment) commands.push('RETIRE', 'WIPE')
  return commands
}

function supportedRemoteCommandLabel(command: RemoteCommand): string {
  switch (command) {
    case 'SYNC': return 'Sync — update device information'
    case 'LOCK': return 'Lock — block access on this device'
    case 'RETIRE': return 'Retire — remove this device from active use'
    case 'WIPE': return 'Wipe — remove work data from this device'
  }
}

function ApprovalsPage({ devices, workspace, isDemoMode, canManage, onReview }: {
  devices: Device[]
  workspace: string
  isDemoMode: boolean
  canManage: boolean
  onReview: (device: Device) => void
}) {
  const [search, setSearch] = useState('')
  const searchTerm = search.trim().toLowerCase()
  const pending = devices
    .filter((device) => device.approval === 'Pending')
    .sort((left, right) => new Date(left.approvalRequestedAt ?? 0).getTime() - new Date(right.approvalRequestedAt ?? 0).getTime())
  const filteredPending = pending.filter((device) =>
    `${device.name} ${device.owner} ${device.email} ${device.id} ${device.workspace} ${device.platform} ${device.version}`
      .toLowerCase().includes(searchTerm))
  const approvedCount = devices.filter((device) => device.approval === 'Approved').length
  const failedPendingCount = pending.filter((device) => device.compliance === 'Non-compliant').length

  return <>
    <PageHeading eyebrow="Approvals" title="Pending Approval Queue" description="Review device requests and decide whether to allow workspace access. Record a reason." />
    <section className="executive-summary-grid approval-summary">
      <article title="Requests in this workspace that still need a decision."><span className="summary-icon summary-amber"><Clock3 size={18} /></span><span>Waiting for review</span><strong>{pending.length}</strong><small>Requests in {workspace}</small></article>
      <article title="Devices approved to request access; they must still meet security rules."><span className="summary-icon summary-green"><CheckCircle2 size={18} /></span><span>Approved devices</span><strong>{approvedCount}</strong><small>Approval does not replace security checks</small></article>
      <article title="Devices that are waiting for approval and have failed security checks."><span className="summary-icon summary-amber"><ShieldAlert size={18} /></span><span>Pending devices that failed security checks</span><strong>{failedPendingCount}</strong><small>Check the failed rules before deciding</small></article>
    </section>
    <section className="executive-list-panel">
      <div className="executive-section-heading"><div><span className="executive-kicker">ACTION REQUIRED</span><h2>Access requests</h2><p>Approval changes require a short reason and are added to the audit history.</p></div></div>
      <div className="approval-request-toolbar">
        <label className="executive-search" title="Find requests by device, owner, or workspace."><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search requests or people" /></label>
        <span className="source-chip" title={isDemoMode ? 'Representative requests for the demo.' : 'Requests in the selected workspace.'}><span className="workspace-indicator" />{isDemoMode ? 'Sample requests' : 'Current requests'}</span>
      </div>
      <div className="approval-card-grid">
        {filteredPending.map((device) => {
          return <article className="approval-request-card" key={device.recordId}>
            <div className="approval-card-top"><DeviceGlyph kind={device.kind} /><span className="approval-request-age"><Clock3 size={14} />{formatApprovalWaitTime(device.approvalRequestedAt)}</span></div>
            <h3>{device.name}</h3><p>{device.owner} requested access to {device.workspace}.</p>
            <div className="approval-evidence">
              <span><strong>Request</strong><ApprovalPill state={device.approval} /></span>
              <span><strong>Device safety</strong><CompliancePill state={device.compliance} /></span>
              <span><strong>Platform</strong><small>{device.platform} {device.version}</small></span>
              <span><strong>Enrollment</strong><small>Enrolled in {device.mdmProvider}</small></span>
            </div>
            {device.compliance === 'Non-compliant' && <p className="approval-noncompliant-warning"><ShieldAlert size={14} />This device does not meet security rules.</p>}
            {canManage && <div className="approval-card-actions">
              <button type="button" className="button button-primary" title="Review the device details and record an approval decision with a reason." onClick={() => onReview(device)}><CheckCircle2 size={16} />Review request</button>
            </div>}
          </article>
        })}
        {filteredPending.length === 0 && <div className="executive-empty">{search ? 'No requests match your search.' : 'You’re all caught up. No devices are waiting for approval.'}</div>}
      </div>
    </section>
    <p className="demo-data-note"><ShieldCheck size={15} />{isDemoMode ? 'Approval actions in demo mode update this sample view only.' : 'Access is granted only after both approval and device-safety requirements are satisfied.'}</p>
  </>
}

function ApprovalReviewPage({
  device,
  isDemoMode,
  canManage,
  onBack,
  onSubmit,
}: {
  device: Device | null
  isDemoMode: boolean
  canManage: boolean
  onBack: () => void
  onSubmit: (
    device: Device,
    action: ApprovalConfirmation['action'],
    reason: string,
    options: ApprovalDecisionOptions,
  ) => Promise<ApprovalConfirmation>
}) {
  const [reason, setReason] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [workspaceScope, setWorkspaceScope] = useState('')
  const [applicationScope, setApplicationScope] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [confirmation, setConfirmation] = useState<ApprovalConfirmation | null>(null)

  if (!device) {
    return <div className="executive-empty detail-empty" role="status">
      <p>This request isn’t available in the selected workspace.</p>
      <button type="button" className="button button-secondary" onClick={onBack}>Back to approvals</button>
    </div>
  }

  const failedRules = device.failedSecurityRules
  const reviewDevice = device
  const hasSecurityResult = device.compliance === 'Compliant' || device.compliance === 'Non-compliant'
  const passedRules = Math.max(0, 6 - failedRules.length)
  const syncAt = device.lastMdmSyncAt ? new Date(device.lastMdmSyncAt).getTime() : Number.NaN
  const isSyncStale = !Number.isFinite(syncAt) || Date.now() - syncAt > 60 * 60_000
  const requestedAt = formatApprovalWaitTime(device.approvalRequestedAt)

  async function decide(action: ApprovalConfirmation['action']) {
    if (reason.trim().length < 12) {
      setError('Please enter a reason with at least 12 characters.')
      return
    }
    if (action !== 'Approved' && (expiresAt || workspaceScope.trim() || applicationScope.trim())) {
      setError('More options apply only to an approval. Clear them before choosing this action.')
      return
    }
    const options: ApprovalDecisionOptions = {
      ...(expiresAt ? { expiresAt: new Date(`${expiresAt}T23:59:59`).toISOString() } : {}),
      ...(workspaceScope.trim() ? { workspaceScope: workspaceScope.trim() } : {}),
      ...(applicationScope.trim() ? { applicationScope: applicationScope.trim() } : {}),
    }
    setError('')
    setIsSubmitting(true)
    try {
      setConfirmation(await onSubmit(reviewDevice, action, reason, options))
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Couldn’t save this decision. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return <>
    <PageHeading eyebrow="Approvals" title="Review device request" description="Check the request and security result, then choose what should happen next.">
      <button type="button" className="button button-secondary" onClick={onBack}><ArrowLeft size={15} />Back to approvals</button>
    </PageHeading>
    <section className="approval-review-summary">
      <DeviceGlyph kind={device.kind} />
      <div><h2>{device.name}</h2><p>{device.owner} is asking to use {device.workspace}.</p><small>{requestedAt}</small></div>
      <div className="approval-review-badges"><ApprovalPill state={device.approval} /><CompliancePill state={device.compliance} /></div>
    </section>

    <section className="approval-review-section">
      <h2>Device details</h2>
      <dl className="approval-review-details">
        <div><dt>Device ID</dt><dd>{device.id}</dd></div>
        <div><dt>Provider ID</dt><dd>{device.intuneId}</dd></div>
        <div><dt>Operating system</dt><dd>{device.platform} {device.version}</dd></div>
        <div><dt>Ownership</dt><dd>{device.ownership}</dd></div>
        <div><dt>Assigned user</dt><dd>{device.owner} · {device.email}</dd></div>
        <div><dt>Enrollment source</dt><dd>{device.enrollmentSource}</dd></div>
        <div><dt>Serial number</dt><dd>{device.serial}</dd></div>
        <div><dt>IMEI / MAC address</dt><dd>Not provided</dd></div>
      </dl>
      <p className="approval-review-note">Sensitive identifiers stay masked because this prototype has no permission service for revealing them.</p>
    </section>

    <section className="approval-review-section">
      <h2>Security check</h2>
      {hasSecurityResult
        ? <p className="approval-security-summary">{`Passed ${passedRules} of 6 rules`}</p>
        : <p className="approval-security-summary">A security result is not available yet.</p>}
      {failedRules.length > 0 && <div className="approval-failed-rules">
        <strong>Needs attention</strong><ul>{failedRules.map((rule, index) => <li key={`${rule}:${index}`}>{rule}</li>)}</ul>
      </div>}
      {device.compliance === 'Non-compliant' && failedRules.length === 0 && <p className="approval-review-warning"><ShieldAlert size={15} />This device does not meet security rules. The failed rule details were not provided.</p>}
      {isSyncStale && <p className="approval-review-warning"><Clock3 size={15} />Device information may be out of date. Last sync: {formatFullDateTime(device.lastMdmSyncAt)}.</p>}
      {device.possibleDuplicate && <p className="approval-review-warning"><AlertTriangle size={15} />A similar device may already exist in this workspace.</p>}
    </section>

    {confirmation
      ? <section className="approval-decision-confirmation" role="status">
        <div><CheckCircle2 size={20} /><h2>Decision saved</h2></div>
        <dl className="approval-review-details">
          <div><dt>Decision</dt><dd>{confirmation.action}</dd></div>
          <div><dt>Decided by</dt><dd>{confirmation.actor}</dd></div>
          <div><dt>When</dt><dd>{formatFullDateTime(confirmation.decidedAt)}</dd></div>
          <div><dt>Scope</dt><dd>{confirmation.scope}</dd></div>
          <div><dt>Reason</dt><dd>{confirmation.reason}</dd></div>
          <div><dt>Policy version</dt><dd>{confirmation.policyVersion}</dd></div>
          <div><dt>Device state</dt><dd>{confirmation.newState}</dd></div>
        </dl>
      </section>
      : <section className="approval-review-section approval-decision-section">
        <h2>Decision</h2>
        {!canManage && <p className="approval-review-note">You can view this request, but your role cannot change its status.</p>}
        {device.approval !== 'Pending' && <p className="approval-review-note">This request is already {device.approval.toLowerCase()}. No further decision can be recorded here.</p>}
        {canManage && <label className="approval-reason-field"><span>Reason <small>(required)</small></span><textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={12} maxLength={500} placeholder="In a few words, explain your decision." disabled={device.approval !== 'Pending' || isSubmitting} /></label>}
        {canManage && <details className="approval-more-options">
          <summary>More options <span>Optional expiry and access scope</span></summary>
          <label><span>Approval expires</span><input type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} min={new Date().toISOString().slice(0, 10)} disabled={device.approval !== 'Pending' || isSubmitting} /></label>
          <label><span>Workspace scope</span><input value={workspaceScope} onChange={(event) => setWorkspaceScope(event.target.value)} placeholder="Leave blank to use this workspace" disabled={device.approval !== 'Pending' || isSubmitting} /></label>
          <label><span>Application scope</span><input value={applicationScope} onChange={(event) => setApplicationScope(event.target.value)} placeholder="Leave blank for all allowed apps" disabled={device.approval !== 'Pending' || isSubmitting} /></label>
        </details>}
        {canManage && error && <p className="approval-decision-error" role="alert">{error}</p>}
        {canManage && <div className="approval-decision-actions">
          <button type="button" className="button button-primary" disabled={device.approval !== 'Pending' || isSubmitting} onClick={() => void decide('Approved')}><CheckCircle2 size={16} />{isSubmitting ? 'Saving…' : 'Approve'}</button>
          <button type="button" className="button button-secondary" disabled={device.approval !== 'Pending' || isSubmitting} onClick={() => void decide('Rejected')}><X size={16} />Reject</button>
          <button type="button" className="button button-secondary" disabled={device.approval !== 'Pending' || isSubmitting} onClick={() => void decide('Remediation requested')}><ShieldAlert size={16} />Ask user to fix</button>
        </div>}
        {canManage && <details className="approval-more-actions">
          <summary>More actions</summary>
          <button type="button" className="button button-secondary" disabled={device.approval !== 'Pending' || isSubmitting} onClick={() => void decide('Suspended')}><LockKeyhole size={15} />Suspend device</button>
        </details>}
      </section>}
    <p className="demo-data-note"><ShieldCheck size={15} />Access is granted only after both approval and device-safety requirements are satisfied.</p>
    {isDemoMode && <p className="approval-review-note">Demo actions update sample data in this browser only.</p>}
  </>
}

function CompliancePill({ state }: { state: ComplianceState }) {
  const tone = state === 'Compliant' ? 'compliant' : state === 'Stale' ? 'stale' : state === 'Unknown' ? 'unknown' : 'noncompliant'
  const Icon = state === 'Compliant' ? CheckCircle2 : state === 'Stale' ? Clock3 : state === 'Unknown' ? CircleHelp : AlertTriangle
  const title = state === 'Compliant'
    ? 'The device meets the current security rules.'
    : state === 'Stale'
      ? 'The device security information may be out of date.'
      : state === 'Unknown'
        ? 'No compliance result is available for this device.'
        : 'The device does not meet one or more security rules.'
  return <span className={`compliance-pill compliance-${tone}`} title={title}><Icon size={13} />{state}</span>
}

function DevicesPage({ devices, isDemoMode, canManage, initialFilter, isLoading, error, syncIsStale, onOpenDevice, onOpenActivity, onReview, onLifecycleAction, onMdmCommand, onRetry }: {
  devices: Device[]
  isDemoMode: boolean
  canManage: boolean
  initialFilter: DeviceInventoryFilter
  isLoading: boolean
  error: string
  syncIsStale: boolean
  onOpenDevice: (device: Device) => void
  onOpenActivity: (device: Device) => void
  onReview: (device: Device, decision: 'Approved' | 'Rejected') => void
  onLifecycleAction: (device: Device, action: 'Suspend' | 'Revoke', reason: string) => Promise<void>
  onMdmCommand: (device: Device) => void
  onRetry: () => void
}) {
  const [search, setSearch] = useState('')
  const [quickFilter, setQuickFilter] = useState(initialFilter)
  const [lifecycle, setLifecycle] = useState('all')
  const [approval, setApproval] = useState('all')
  const [compliance, setCompliance] = useState('all')
  const [platform, setPlatform] = useState('all')
  const [provider, setProvider] = useState('all')
  const [ownership, setOwnership] = useState('all')
  const [assignedUser, setAssignedUser] = useState('all')
  const [activityRange, setActivityRange] = useState('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [actionRequest, setActionRequest] = useState<{ action: 'Suspend' | 'Revoke'; deviceIds: string[] } | null>(null)
  const [reason, setReason] = useState('')
  const [actionError, setActionError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  useEffect(() => setQuickFilter(initialFilter), [initialFilter])

  const latestPwaSignal = (device: Device) => device.signals
    .filter((signal) => ['PWA authentication', 'PWA foreground activity', 'Protected API request', 'Session start'].includes(signal.label))
    .reduce<ActivitySignal | null>((latest, signal) =>
      signal.occurredAt && (!latest?.occurredAt || new Date(signal.occurredAt) > new Date(latest.occurredAt)) ? signal : latest, null)
  const activityMatches = (device: Device) => {
    const at = latestPwaSignal(device)?.occurredAt
    if (activityRange === 'never') return !at
    if (!at) return activityRange === 'all'
    const age = Date.now() - new Date(at).getTime()
    if (activityRange === '24h') return age <= 86_400_000
    if (activityRange === '7d') return age <= 7 * 86_400_000
    if (activityRange === '30d') return age <= 30 * 86_400_000
    if (activityRange === 'older') return age > 30 * 86_400_000
    return true
  }
  const readyCount = devices.filter((device) =>
    device.approval === 'Approved' && device.compliance === 'Compliant' && device.lifecycleState === 'Active').length
  const reviewCount = devices.filter((device) =>
    device.approval === 'Pending' || device.compliance !== 'Compliant').length
  const searchTerm = search.trim().toLowerCase()
  const filtered = devices.filter((device) => {
    const searchMatches = `${device.name} ${device.hardwareModel ?? ''} ${device.owner} ${device.email} ${device.id} ${device.intuneId} ${device.platform} ${device.version} ${device.approval} ${device.lifecycleState} ${device.mdmProvider}`
      .toLowerCase().includes(searchTerm)
    return searchMatches
      && (lifecycle === 'all' || device.lifecycleState === lifecycle)
      && (approval === 'all' || device.approval === approval)
      && (compliance === 'all' || device.compliance === compliance)
      && (platform === 'all' || device.platform === platform)
      && (provider === 'all' || device.mdmProvider === provider)
      && (ownership === 'all' || device.ownership === ownership)
      && (assignedUser === 'all' || device.ownerUserId === assignedUser)
      && activityMatches(device)
      && (quickFilter === 'all'
        || (quickFilter === 'pending' && device.approval === 'Pending')
        || (quickFilter === 'review' && (device.approval === 'Pending' || device.compliance !== 'Compliant'))
        || (quickFilter === 'ready' && device.approval === 'Approved' && device.compliance === 'Compliant' && device.lifecycleState === 'Active')
        || (quickFilter === 'approved' && device.approval === 'Approved')
        || (quickFilter === 'noncompliant' && device.compliance === 'Non-compliant')
        || (quickFilter === 'suspended' && (device.lifecycleState === 'Suspended' || device.approval === 'Suspended'))
        || (quickFilter === 'revoked' && device.approval === 'Revoked')
        || (quickFilter === 'retired' && device.lifecycleState === 'Retired')
        || (['activeToday', 'recentlyActive', 'inactive', 'dormant', 'neverUsed', 'unknown'].includes(quickFilter)
          && classifyActivity(device) === quickFilter))
  })
  const activeFilterCount = [
    searchTerm,
    quickFilter !== 'all',
    lifecycle !== 'all',
    approval !== 'all',
    compliance !== 'all',
    platform !== 'all',
    provider !== 'all',
    ownership !== 'all',
    assignedUser !== 'all',
    activityRange !== 'all',
  ].filter(Boolean).length
  const selectedVisible = filtered.length > 0 && filtered.every((device) => selectedIds.includes(device.recordId))
  const partialInventory = devices.some((device) => !device.workspace || !device.mdmProvider || !device.ownership)

  function clearFilters() {
    setSearch('')
    setQuickFilter('all')
    setLifecycle('all')
    setApproval('all')
    setCompliance('all')
    setPlatform('all')
    setProvider('all')
    setOwnership('all')
    setAssignedUser('all')
    setActivityRange('all')
  }

  async function submitInventoryAction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!actionRequest || reason.trim().length < 12) return
    setIsSubmitting(true)
    setActionError('')
    try {
      for (const id of actionRequest.deviceIds) {
        const device = devices.find((item) => item.recordId === id)
        if (device) await onLifecycleAction(device, actionRequest.action, reason.trim())
      }
      if (!isDemoMode) onRetry()
      setSelectedIds((current) => current.filter((id) => !actionRequest.deviceIds.includes(id)))
      setActionRequest(null)
      setReason('')
    } catch (error) {
      if (!isDemoMode) onRetry()
      setActionError('We couldn’t complete every action. Some selected devices may already have been updated; refresh and check their status.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const bulkApprovalPolicyEnabled = false
  const permissions = { revealIp: false, exportSelected: false }
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))]

  return <>
    <PageHeading eyebrow="Devices" title="Device inventory" description="Find a device and check its owner, status, and activity." />
    <section className="executive-summary-grid">
      <button type="button" className={`inventory-summary-card ${quickFilter === 'all' ? 'inventory-summary-active' : ''}`} aria-pressed={quickFilter === 'all'} title="Show every device in the selected workspace." onClick={() => setQuickFilter('all')}><span className="summary-icon summary-blue"><Smartphone size={18} /></span><span>Devices in view</span><strong>{devices.length}</strong><small>{isDemoMode ? 'Sample inventory · Show all' : 'Current workspace · Show all'}</small></button>
      <button type="button" className={`inventory-summary-card ${quickFilter === 'ready' ? 'inventory-summary-active' : ''}`} aria-pressed={quickFilter === 'ready'} title="Show devices approved, compliant, and active for access." onClick={() => setQuickFilter('ready')}><span className="summary-icon summary-green"><ShieldCheck size={18} /></span><span>Ready for access</span><strong>{readyCount}</strong><small>Approved and meeting policy · Quick filter</small></button>
      <button type="button" className={`inventory-summary-card ${quickFilter === 'review' ? 'inventory-summary-active' : ''}`} aria-pressed={quickFilter === 'review'} title="Show devices awaiting approval or requiring compliance attention." onClick={() => setQuickFilter('review')}><span className="summary-icon summary-amber"><Clock3 size={18} /></span><span>Needs review</span><strong>{reviewCount}</strong><small>Approval or safety action needed · Quick filter</small></button>
    </section>
    <section className="executive-list-panel inventory-panel">
      <div className="executive-section-heading"><div><span className="executive-kicker">DEVICE OVERVIEW</span><h2>Your managed devices</h2><p>Each date is labelled with its source so device sync and app activity stay separate.</p></div><span className="source-chip" title={isDemoMode ? 'Representative sample records for this workspace.' : 'Live records for the selected workspace.'}><MonitorCog size={14} />{isDemoMode ? 'Sample inventory' : 'Current inventory'}</span></div>
      {syncIsStale && devices.length > 0 && <div className="inventory-notice inventory-notice-warning"><Clock3 size={16} /><span>Provider sync may be stale. Some device details could be out of date.</span></div>}
      {isDemoMode && <div className="inventory-notice"><MonitorCog size={16} /><span>Integration unavailable right now. Showing sample devices; actions stay local to this browser.</span></div>}
      {partialInventory && devices.length > 0 && <div className="inventory-notice inventory-notice-warning"><AlertTriangle size={16} /><span>Partial inventory: some records are missing provider, ownership, or workspace information.</span></div>}
      {error && !isDemoMode && <div className="inventory-notice inventory-notice-error"><AlertTriangle size={16} /><span>Couldn’t load the inventory. Try again.</span><button type="button" onClick={onRetry}>Retry</button></div>}
      {isLoading ? <div className="inventory-loading-skeleton" role="status" aria-label="Loading device inventory">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div>
        : error && !isDemoMode ? null
          : devices.length === 0 ? <div className="executive-empty">No devices yet. Enroll a device to see it here.</div>
            : <>
              <div className="inventory-filter-grid">
                <label className="search-field inventory-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search devices, people, IDs…" aria-label="Search inventory" /></label>
                <label className="inventory-filter"><span>Lifecycle</span><select value={lifecycle} onChange={(event) => setLifecycle(event.target.value)}><option value="all">All lifecycle states</option><option>Active</option><option>Suspended</option><option>Retired</option><option>WipeIssued</option></select></label>
                <label className="inventory-filter"><span>Approval</span><select value={approval} onChange={(event) => setApproval(event.target.value)}><option value="all">All approval states</option><option>Pending</option><option>Approved</option><option>Rejected</option><option>Suspended</option><option>Revoked</option></select></label>
                <label className="inventory-filter"><span>Compliance</span><select value={compliance} onChange={(event) => setCompliance(event.target.value)}><option value="all">All compliance</option><option>Compliant</option><option>Non-compliant</option><option>Stale</option><option>Unknown</option></select></label>
                <label className="inventory-filter"><span>OS / platform</span><select value={platform} onChange={(event) => setPlatform(event.target.value)}><option value="all">All platforms</option>{unique(devices.map((device) => device.platform)).map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="inventory-filter"><span>MDM provider</span><select value={provider} onChange={(event) => setProvider(event.target.value)}><option value="all">All providers</option>{unique(devices.map((device) => device.mdmProvider)).map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="inventory-filter"><span>Ownership</span><select value={ownership} onChange={(event) => setOwnership(event.target.value)}><option value="all">All ownership</option><option>Corporate</option><option>Personal</option></select></label>
                <label className="inventory-filter"><span>Assigned user</span><select value={assignedUser} onChange={(event) => setAssignedUser(event.target.value)}><option value="all">All assigned users</option>{unique(devices.map((device) => device.ownerUserId)).map((id) => <option key={id} value={id}>{devices.find((device) => device.ownerUserId === id)?.owner}</option>)}</select></label>
                <label className="inventory-filter"><span>Last app activity</span><select value={activityRange} onChange={(event) => setActivityRange(event.target.value)}><option value="all">Any activity</option><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="older">Over 30 days</option><option value="never">Never recorded</option></select></label>
                <div className="inventory-filter-summary"><strong>{activeFilterCount} active {activeFilterCount === 1 ? 'filter' : 'filters'}</strong><button type="button" className="text-link" onClick={clearFilters} disabled={activeFilterCount === 0}>Clear filters</button></div>
              </div>
              {canManage && <div className="inventory-bulk-toolbar">
                <span>{selectedIds.length} selected</span>
                {bulkApprovalPolicyEnabled && <button type="button" className="button button-secondary" disabled={!selectedIds.length}>Approve selected</button>}
                <button type="button" className="button button-secondary" disabled={!selectedIds.length} onClick={() => setActionRequest({ action: 'Suspend', deviceIds: [...selectedIds] })}>Suspend selected</button>
                <button type="button" className="button button-danger" disabled={!selectedIds.length} onClick={() => setActionRequest({ action: 'Revoke', deviceIds: [...selectedIds] })}>Revoke selected</button>
                {permissions.exportSelected && selectedIds.length > 0 && <button type="button" className="button button-secondary">Export selected</button>}
              </div>}
              <div className="inventory-permission-note"><LockKeyhole size={14} /><span>IP reveal and inventory export stay hidden until this portal provides per-user permissions. Bulk approval is off by default.</span></div>
              <div className="inventory-table-wrap">
                <table className="inventory-table">
                  <thead><tr>
                    <th>{canManage && <input type="checkbox" aria-label="Select all visible devices" checked={selectedVisible} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...new Set([...current, ...filtered.map((device) => device.recordId)])] : current.filter((id) => !filtered.some((device) => device.recordId === id)))} />}</th>
                    <th>Device name</th><th>Assigned user</th><th>Approval</th><th>Compliance</th><th>Last MDM sync</th><th>Last PWA activity</th><th>Actions</th>
                  </tr></thead>
                  <tbody>{filtered.map((device) => {
                    const pwaSignal = latestPwaSignal(device)
                    return <tr key={device.recordId}>
                      <td>{canManage && <input type="checkbox" aria-label={`Select ${device.id}`} checked={selectedIds.includes(device.recordId)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, device.recordId] : current.filter((id) => id !== device.recordId))} />}</td>
                      <td><div className="inventory-device-name"><DeviceGlyph kind={device.kind} /><span><strong>{device.name}</strong><small>{[device.platform, device.hardwareModel && device.hardwareModel !== device.name ? device.hardwareModel : '', device.id].filter(Boolean).join(' · ')}</small></span></div></td>
                      <td><strong>{device.owner}</strong><small className="inventory-cell-subtle">{device.email}</small></td>
                      <td><ApprovalPill state={device.approval} /></td><td><CompliancePill state={device.compliance} /></td>
                      <td><strong>{formatInventoryRelativeTime(device.lastMdmSyncAt) ?? 'Not recorded'}</strong><small className="inventory-cell-subtle">{device.lastMdmSyncAt ? `${device.signals.find((signal) => signal.label === 'MDM cloud sync')?.source || device.mdmProvider} · MDM sync` : 'MDM sync'}</small></td>
                      <td><strong>{formatInventoryRelativeTime(pwaSignal?.occurredAt ?? null) ?? 'Not recorded'}</strong><small className="inventory-cell-subtle">{pwaSignal ? `App activity · ${pwaSignal.source}` : 'App activity'}</small></td>
                      <td><div className="inventory-row-actions">
                        <button type="button" onClick={() => onOpenDevice(device)}>Details</button>
                        <button type="button" onClick={() => onOpenActivity(device)}>Activity</button>
                        {canManage && device.approval === 'Pending' && <><button type="button" onClick={() => onReview(device, 'Approved')}>Approve</button><button type="button" onClick={() => onReview(device, 'Rejected')}>Reject</button></>}
                        {canManage && device.lifecycleState === 'Active' && <button type="button" onClick={() => setActionRequest({ action: 'Suspend', deviceIds: [device.recordId] })}>Suspend</button>}
                        {canManage && device.approval !== 'Revoked' && <button type="button" onClick={() => setActionRequest({ action: 'Revoke', deviceIds: [device.recordId] })}>Revoke</button>}
                        {canManage && device.canRunMdmCommand && <button type="button" onClick={() => onMdmCommand(device)}>Run MDM command</button>}
                      </div></td>
                    </tr>
                  })}</tbody>
                </table>
              </div>
              <div className="device-card-grid">{filtered.map((device) => {
                const pwaSignal = latestPwaSignal(device)
                return <article className="device-card" key={device.recordId}>
                  <div className="device-card-top">{canManage && <label><input type="checkbox" aria-label={`Select ${device.id}`} checked={selectedIds.includes(device.recordId)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, device.recordId] : current.filter((id) => id !== device.recordId))} /> Select</label>}<DeviceGlyph kind={device.kind} /><span className="device-platform-tag">{device.platform} {device.version}</span></div>
                  <div className="device-card-title"><strong>{device.name}</strong><span>{[device.platform, device.hardwareModel && device.hardwareModel !== device.name ? device.hardwareModel : '', device.id].filter(Boolean).join(' · ')}</span></div>
                  <div className="device-card-owner"><span className="owner-avatar">{device.owner.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{device.owner}</strong><small>{device.email} · {device.workspace} · {device.ownership}</small></span></div>
                  <div className="device-card-status"><ApprovalPill state={device.approval} /><CompliancePill state={device.compliance} /></div>
                  <div className="device-core-signals"><div><span>Last MDM sync</span><strong>{formatInventoryRelativeTime(device.lastMdmSyncAt) ?? 'Not recorded'} · MDM sync · {device.mdmProvider}</strong></div><div><span>Last PWA activity</span><strong>{formatInventoryRelativeTime(pwaSignal?.occurredAt ?? null) ?? 'Not recorded'} · App activity · {pwaSignal?.source ?? 'Source unavailable'}</strong></div><div><span>Last observed IP</span><strong>{device.maskedLastObservedIp ?? 'Not recorded'}</strong></div></div>
                  <details className="device-signals-disclosure"><summary><span>Full activity telemetry</span><small>{device.signals.length} signals</small><ChevronDown size={14} /></summary><div className="device-signals-list">{device.signals.map((signal) => <div className="device-signal-item" key={signal.label}><span>{friendlySignalTitle(signal.label)}</span><strong>{formatInventoryRelativeTime(signal.occurredAt) ?? 'Not recorded'} · {signal.source || 'Source unavailable'}</strong></div>)}</div></details>
                  <div className="inventory-mobile-actions"><button type="button" onClick={() => onOpenDevice(device)}>Details</button><button type="button" onClick={() => onOpenActivity(device)}>Activity</button>{canManage && device.approval === 'Pending' && <><button type="button" onClick={() => onReview(device, 'Approved')}>Approve</button><button type="button" onClick={() => onReview(device, 'Rejected')}>Reject</button></>}{canManage && device.lifecycleState === 'Active' && <button type="button" onClick={() => setActionRequest({ action: 'Suspend', deviceIds: [device.recordId] })}>Suspend</button>}{canManage && device.approval !== 'Revoked' && <button type="button" onClick={() => setActionRequest({ action: 'Revoke', deviceIds: [device.recordId] })}>Revoke</button>}{canManage && device.canRunMdmCommand && <button type="button" onClick={() => onMdmCommand(device)}>Run MDM command</button>}</div>
                </article>
              })}</div>
              {filtered.length === 0 && <div className="executive-empty">{devices.length === 0 ? 'No devices yet.' : 'No devices match these filters. Clear filters to see the full inventory.'}</div>}
              <div className="table-footer"><span>Showing <strong>{filtered.length}</strong> of <strong>{devices.length}</strong> device records {isDemoMode ? 'from the sample inventory' : 'in this workspace'}</span></div>
            </>}
    </section>
    {canManage && actionRequest && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSubmitting) setActionRequest(null) }}><section className="review-dialog inventory-action-dialog" role="dialog" aria-modal="true" aria-labelledby="inventory-action-title">
      <div className="dialog-header"><div><span className="eyebrow">DEVICE ACTION</span><h2 id="inventory-action-title">{actionRequest.deviceIds.length > 1 ? `Confirm ${actionRequest.action.toLowerCase()} of ${actionRequest.deviceIds.length} devices` : `Confirm ${actionRequest.action.toLowerCase()}`}</h2></div><button className="icon-button" aria-label="Close dialog" disabled={isSubmitting} onClick={() => setActionRequest(null)}><X size={18} /></button></div>
      <p>This action is recorded in the audit history. Enter a reason to continue.</p>
      <form onSubmit={(event) => void submitInventoryAction(event)}><label className="justification-label" htmlFor="inventory-action-reason">Reason <span>Required</span></label><textarea id="inventory-action-reason" value={reason} onChange={(event) => { setReason(event.target.value); setActionError('') }} rows={3} maxLength={500} required /><div className="textarea-meta"><span>{actionError || 'Use at least 12 characters.'}</span><span>{reason.length}/500</span></div><div className="dialog-footer"><button type="button" className="button button-secondary" disabled={isSubmitting} onClick={() => setActionRequest(null)}>Cancel</button><button type="submit" className="button button-danger" disabled={isSubmitting || reason.trim().length < 12}>{isSubmitting ? 'Saving…' : `${actionRequest.action} device${actionRequest.deviceIds.length > 1 ? 's' : ''}`}</button></div></form>
    </section></div>}
  </>
}

function ApprovalPill({ state }: { state: ApprovalState }) {
  const tone = state === 'Approved' ? 'approved' : state === 'Pending' ? 'pending' : 'rejected'
  const title = state === 'Approved'
    ? statusHelp.approved
    : state === 'Pending'
      ? statusHelp.pending
      : state === 'Rejected'
        ? statusHelp.rejected
        : state === 'Suspended'
          ? 'Workspace access is temporarily blocked for this device.'
          : 'Workspace access has been revoked for this device.'
  return <StatusPill tone={tone} title={title}>{state}</StatusPill>
}

function DeviceDetail({ device, tenant, workspace, canManage, onBack, onOpenActivity, onRemoteCommand }: { device: Device; tenant: string; workspace: string; canManage: boolean; onBack: () => void; onOpenActivity: (device: Device) => void; onRemoteCommand: (device: Device, command?: RemoteCommand) => void }) {
  type DetailTab = 'overview' | 'identifiers' | 'activity' | 'lastUsed' | 'applications' | 'network' | 'compliance' | 'commands' | 'audit'
  const [tab, setTab] = useState<DetailTab>('overview')
  const [commands, setCommands] = useState<RemoteCommandResponse[]>([])
  const [commandsLoading, setCommandsLoading] = useState(false)
  const [commandsError, setCommandsError] = useState('')
  const [commandsRetry, setCommandsRetry] = useState(0)
  const [activityEvents, setActivityEvents] = useState<ApiDeviceActivityEvent[]>([])
  const [deviceApplications, setDeviceApplications] = useState<ApiWorkApplication[]>([])
  const [deviceAudit, setDeviceAudit] = useState<ApiAuditRecord[]>([])
  const [deviceIdentifiers, setDeviceIdentifiers] = useState<DeviceIdentifiersResponse | null>(null)
  const [tabLoading, setTabLoading] = useState(false)
  const [tabError, setTabError] = useState('')
  const [tabRetry, setTabRetry] = useState(0)

  useEffect(() => {
    if (tab !== 'commands') return
    let cancelled = false
    const load = () => {
      void getDeviceRemoteCommands(getApiScope(tenant, workspace), device.recordId)
        .then((records) => {
          if (!cancelled) {
            setCommands(records)
            setCommandsError('')
          }
        })
        .catch(() => {
          if (!cancelled) setCommandsError("Couldn't load command history, try again.")
        })
        .finally(() => {
          if (!cancelled) setCommandsLoading(false)
        })
    }

    setCommandsLoading(true)
    load()
    const refresh = window.setInterval(load, 1500)
    return () => {
      cancelled = true
      window.clearInterval(refresh)
    }
  }, [tab, tenant, workspace, device.recordId, commandsRetry])

  useEffect(() => {
    if (tab !== 'activity' && tab !== 'applications' && tab !== 'audit' && tab !== 'identifiers') return
    let cancelled = false
    setTabLoading(true)
    setTabError('')
    const scope = getApiScope(tenant, workspace)
    void (async () => {
      try {
        if (tab === 'activity') {
          const response = await getDeviceActivity(scope, device.recordId, 0, 20)
          if (!cancelled) setActivityEvents(response.events)
        } else if (tab === 'applications') {
          const records = await getWorkApplications(scope)
          if (!cancelled) setDeviceApplications(records.filter((application) =>
            application.allowedWorkspaces.includes(scope.workspaceId)))
        } else if (tab === 'audit') {
          const records = await getAuditRecords(scope)
          if (!cancelled) setDeviceAudit(records.filter((record) => record.targetId === device.recordId))
        } else {
          const response = await getDeviceIdentifiers(scope, device.recordId)
          if (!cancelled) setDeviceIdentifiers(response)
        }
      } catch {
        if (!cancelled) setTabError(`Couldn't load ${tab === 'audit' ? 'audit history' : tab === 'applications' ? 'applications' : tab === 'identifiers' ? 'device identifiers' : 'activity'}, try again.`)
      } finally {
        if (!cancelled) setTabLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [tab, tenant, workspace, device.recordId, tabRetry])

  const tabs: { id: DetailTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'identifiers', label: 'Identifiers' },
    { id: 'activity', label: 'Activity' },
    { id: 'lastUsed', label: 'Last Used' },
    { id: 'applications', label: 'Applications' },
    { id: 'network', label: 'Network' },
    { id: 'compliance', label: 'Compliance' },
    { id: 'commands', label: 'Commands' },
    { id: 'audit', label: 'Audit' },
  ]

  return <>
    <button className="back-link" title="Return to the full device list." onClick={onBack}><ArrowLeft size={15} /> Back to device inventory</button>
    <div className="detail-title-row"><div className="detail-identity"><DeviceGlyph kind={device.kind} /><div><div className="eyebrow">DEVICE RECORD / {device.id}</div><h1>{device.name}</h1><p>{device.owner} <i /> {device.email}</p><p className="detail-purpose">Review this device’s status, activity, and identifiers.</p></div></div><div className="detail-header-actions"><button className="button button-secondary" title="View this device’s activity timeline." onClick={() => onOpenActivity(device)}><Activity size={15} />Activity</button>{canManage && <button className="button button-secondary" title="Choose Lock, Retire, or Wipe for this device." onClick={() => onRemoteCommand(device)}><MoreHorizontal size={16} /> Remote command <ChevronDown size={14} /></button>}</div></div>
    <section className="device-status-strip"><div className="device-status-intro"><span className="mini-label">DEVICE STATUS</span><span>Approval and security checks are separate.</span><span className={`lifecycle-pill lifecycle-${device.lifecycleState.toLowerCase()}`} title={lifecycleHelp(device.lifecycleState)}>{deviceStatusLabel(device.lifecycleState)}</span></div><div className="state-pair"><div title="Whether the access request was approved."><span className="mini-label">APPROVAL</span><ApprovalPill state={device.approval} /></div><div title="Whether the device meets company security rules."><span className="mini-label">SECURITY</span><CompliancePill state={device.compliance} /></div></div><div className="workspace-status"><span className="mini-label">WORKSPACE</span><strong title="The workspace this device belongs to."><span className="workspace-indicator" />{device.workspace}</strong></div></section>
    <section className="panel detail-panel"><div className="detail-tabs" role="tablist" aria-label="Device information">{tabs.map(({ id, label }) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'tab-active' : ''} onClick={() => setTab(id)}>{label}</button>)}</div>
      {tab === 'activity' && <div className="activity-content">
        <div className="section-title-row"><div><h2>Recent activity</h2><p>Recorded events for this device in the selected workspace.</p></div><button type="button" className="button button-secondary" onClick={() => onOpenActivity(device)}>Open activity timeline</button></div>
        {tabError && <div className="friendly-error" role="alert"><span>{tabError}</span><button type="button" onClick={() => setTabRetry((count) => count + 1)}>Try again</button></div>}
        {tabLoading ? <div className="loading-state" role="status">Loading device activity…</div>
          : !tabError && activityEvents.length === 0 ? <p className="executive-empty">No activity events are recorded for this device.</p>
            : !tabError && <div className="activity-timeline-list">{activityEvents.map((event) => <article className="activity-event" key={event.id}><div className="activity-event-content"><strong>{event.name}</strong><span>{event.description}</span><time dateTime={event.occurredAt}>{formatFullDateTime(event.occurredAt)}</time><small>{event.source}</small></div></article>)}</div>}
      </div>}
      {tab === 'lastUsed' && <div className="activity-content"><div className="section-title-row"><div><h2>Last used signals</h2><p>Each timestamp shows its reporting source and freshness in your selected time zone.</p></div></div><div className="signal-grid">{device.signals.map((signal, index) => {
        const Icon = signal.icon
        const signalAge = signal.occurredAt ? Date.now() - new Date(signal.occurredAt).getTime() : Number.POSITIVE_INFINITY
        const freshness = !Number.isFinite(signalAge) ? 'Unknown' : signalAge <= 60 * 60_000 ? 'Fresh' : signalAge <= 24 * 60 * 60_000 ? 'Recent' : 'Stale'
        return <article className={`signal-card ${index === 6 ? 'signal-logout' : ''}`} key={signal.label} title={signal.note ? `${signal.source}: ${signal.note}` : `${friendlySignalTitle(signal.label)} reported by ${signal.source}.`}><div className="signal-card-head"><span className="signal-icon"><Icon size={16} /></span><span className="signal-index">0{index + 1}</span></div><h3>{friendlySignalTitle(signal.label)}</h3><strong className={signal.value ? '' : 'signal-null'}>{signal.occurredAt ? formatFullDateTime(signal.occurredAt) : 'Not recorded'}</strong><div className="signal-source"><span>Source</span><span>{signal.source || 'Source unavailable'}</span></div><small className="signal-note">Freshness: {freshness}{signal.value ? ` · ${signal.value}` : ''}</small></article>
      })}</div></div>}
      {tab === 'overview' && <div className="overview-content"><div className="section-title-row"><div><h2>Device overview</h2><p>Ownership and setup details reported by Microsoft Intune.</p></div><span className="source-chip"><MonitorCog size={14} /> Microsoft Intune</span></div><div className="overview-grid"><InfoField label="Device ID" value={device.id} /><InfoField label="Intune device ID" value={device.intuneId} /><InfoField label="Assigned owner" value={device.owner} /><InfoField label="Platform" value={`${device.platform} ${device.version}`} /><InfoField label="Ownership" value={device.ownership} /><InfoField label="Serial number (masked)" value={device.serial} /><InfoField label="Enrollment date" value={device.enrolled} /><InfoField label="Workspace" value={device.workspace} /><InfoField label="Device manager" value="Microsoft Intune" /></div></div>}
      {tab === 'identifiers' && <div className="overview-content"><div className="section-title-row"><div><h2>Identifiers</h2><p>Sensitive identifiers are masked in the console.</p></div><span className="source-chip" title="Device identifiers are protected when stored."><Fingerprint size={14} /> Protected identifiers</span></div>
        {tabError && <div className="friendly-error" role="alert"><span>{tabError}</span><button type="button" onClick={() => setTabRetry((count) => count + 1)}>Try again</button></div>}
        {tabLoading ? <div className="loading-state" role="status">Loading device identifiers…</div>
          : !tabError && deviceIdentifiers && <>
            <div className="overview-grid">
              <InfoField label="Device ID" value={deviceIdentifiers.displayId} />
              <InfoField label="MDM device ID" value={device.intuneId} />
              <InfoField label="Serial number (masked)" value={deviceIdentifiers.maskedSerialNumber || 'Not provided'} />
              <InfoField label="IMEI (masked)" value={deviceIdentifiers.maskedImei ?? 'Not provided by provider'} />
              <InfoField label="MAC address (masked)" value={deviceIdentifiers.maskedMacAddress ?? 'Not provided by provider'} />
              <InfoField label="Source" value={deviceIdentifiers.source} />
            </div>
            <div className="signal-disclaimer"><LockKeyhole size={15} /><span>Unmasked identifiers aren’t available from the connected MDM record. Reveal attempts require System Administrator access and are audited.</span></div>
          </>}
      </div>}
      {tab === 'applications' && <div className="overview-content"><div className="section-title-row"><div><h2>Applications</h2><p>Registered work applications enabled for this workspace.</p></div></div>
        {tabError && <div className="friendly-error" role="alert"><span>{tabError}</span><button type="button" onClick={() => setTabRetry((count) => count + 1)}>Try again</button></div>}
        {tabLoading ? <div className="loading-state" role="status">Loading applications…</div>
          : !tabError && deviceApplications.length === 0 ? <p className="executive-empty">No applications are enabled for this workspace.</p>
            : !tabError && <div className="overview-grid">{deviceApplications.map((application) => <InfoField key={application.id} label={application.name} value={application.isEnabled ? application.appId : `${application.appId} · Disabled`} />)}</div>}
      </div>}
      {tab === 'network' && <div className="overview-content"><div className="section-title-row"><div><h2>Network</h2><p>Network signals are masked and display their reporting source.</p></div></div><div className="overview-grid">
        <InfoField label="Last observed IP (masked)" value={device.maskedLastObservedIp ?? 'Not recorded'} />
        <InfoField label="Source" value="MDM inventory" />
        <InfoField label="Observed at" value={formatFullDateTime(device.lastMdmSyncAt)} />
        <InfoField label="Freshness" value={device.lastMdmSyncAt ? formatRelativeTime(device.lastMdmSyncAt) ?? 'Unknown' : 'Unknown'} />
      </div></div>}
      {tab === 'compliance' && <div className="overview-content"><div className="section-title-row"><div><h2>Compliance</h2><p>Approval and compliance are independent checks.</p></div><CompliancePill state={device.compliance} /></div>
        {device.failedSecurityRules.length ? <ul className="approval-failed-rules">{device.failedSecurityRules.map((rule, index) => <li key={`${rule}:${index}`}>{rule}</li>)}</ul> : <p className="executive-empty">{device.compliance === 'Compliant' ? 'No failed compliance rules were reported.' : 'No compliance details were reported.'}</p>}
        {device.complianceFixSuggestion && <p className="approval-review-note">Suggested remediation: {device.complianceFixSuggestion}</p>}
        <p className="approval-review-note">Source: {device.mdmProvider} · Last evaluated: {formatFullDateTime(device.updatedAt)}</p>
      </div>}
      {tab === 'commands' && <div className="overview-content">
        <div className="section-title-row"><div><h2>Command history</h2><p>Commands requested for this device.</p></div>{canManage && <button type="button" className="button button-secondary" onClick={() => onRemoteCommand(device)}>Choose command</button>}</div>
        {commandsError && <div className="friendly-error" role="alert"><span>{commandsError}</span><button type="button" onClick={() => { setCommandsError(''); setCommandsRetry((count) => count + 1) }}>Try again</button></div>}
        <RemoteCommandHistoryTable commands={commands} loading={commandsLoading} emptyMessage="No commands have been sent yet." />
      </div>}
      {tab === 'audit' && <div className="overview-content"><div className="section-title-row"><div><h2>Device audit history</h2><p>Administrative events for this device in the selected workspace.</p></div></div>
        {tabError && <div className="friendly-error" role="alert"><span>{tabError}</span><button type="button" onClick={() => setTabRetry((count) => count + 1)}>Try again</button></div>}
        {tabLoading ? <div className="loading-state" role="status">Loading audit history…</div>
          : !tabError && deviceAudit.length === 0 ? <p className="executive-empty">No audit events are recorded for this device.</p>
            : !tabError && <div className="activity-timeline-list">{deviceAudit.map((event) => <article className="activity-event" key={event.id}><div className="activity-event-content"><strong>{friendlyAuditAction(event.action)}</strong><span>{event.reason}</span><time dateTime={event.occurredAt}>{formatFullDateTime(event.occurredAt)}</time><small>{event.actorDisplayName} · {event.actorRole}</small></div></article>)}</div>}
      </div>}
    </section>
  </>
}

function RemoteCommandHistoryTable({ commands, loading, emptyMessage }: {
  commands: RemoteCommandResponse[]
  loading: boolean
  emptyMessage: string
}) {
  if (loading && commands.length === 0) {
    return <div className="command-history-skeleton" role="status" aria-label="Loading command history"><span /><span /><span /></div>
  }
  if (!loading && commands.length === 0) return <p className="executive-empty">{emptyMessage}</p>
  return <div className="command-history-table-wrap"><table className="command-history-table">
    <thead><tr><th>Who requested it</th><th>Command</th><th>Reason</th><th>Status</th><th>Time</th><th>Provider operation</th></tr></thead>
    <tbody>{commands.map((command) => <tr key={command.id}>
      <td>{command.requestedBy}</td>
      <td>{command.command}</td>
      <td>{command.reason}</td>
      <td><span className={`command-status command-status-${command.status.toLowerCase().replace(/ /g, '-')}`}>{command.status}</span>{command.failureReason && <small className="command-failure-reason">{command.failureReason}</small>}{command.secondApprovalStatus === 'Pending' && <small className="command-approval-state">Waiting for second approval</small>}</td>
      <td><time dateTime={command.requestedAt}>{formatFullDateTime(command.requestedAt)}</time></td>
      <td>{command.providerOperationId || 'Not sent yet'}</td>
    </tr>)}</tbody>
  </table></div>
}

function InfoField({ label, value }: { label: string; value: string }) {
  return <div className="info-field"><span>{label}</span><strong>{value}</strong></div>
}

function AuditPage({ events, isDemoMode, scope, onExport, exporting, initialSearch, searchRequestVersion }: {
  events: AuditEvent[]
  isDemoMode: boolean
  scope: { tenantId: string; workspaceId: string }
  onExport: (format: 'csv' | 'json', filters: AuditExportFilters) => void
  exporting: boolean
  initialSearch: string
  searchRequestVersion: number
}) {
  const [search, setSearch] = useState('')
  const [outcome, setOutcome] = useState('All outcomes')
  const [action, setAction] = useState('All actions')
  const [dateRange, setDateRange] = useState('30 days')
  const [page, setPage] = useState(1)
  const [openEventId, setOpenEventId] = useState('')
  const [integrity, setIntegrity] = useState<AuditIntegrity | null>(null)
  const [integrityError, setIntegrityError] = useState('')
  const [copied, setCopied] = useState('')
  const pageSize = 25
  useEffect(() => {
    if (initialSearch) setSearch(initialSearch)
  }, [initialSearch, searchRequestVersion])
  useEffect(() => {
    let cancelled = false
    if (isDemoMode) {
      setIntegrity(null)
      setIntegrityError('')
      return () => { cancelled = true }
    }
    void getAuditIntegrity(scope)
      .then((result) => { if (!cancelled) { setIntegrity(result); setIntegrityError('') } })
      .catch(() => { if (!cancelled) setIntegrityError('Couldn’t verify the audit history.') })
    return () => { cancelled = true }
  }, [isDemoMode, scope.tenantId, scope.workspaceId, events.length])

  const actions = useMemo(() => [...new Set(events.map((event) => event.action))].sort(), [events])
  const range = useMemo(() => {
    if (dateRange === 'All time') return { from: undefined, to: undefined }
    const now = new Date()
    const from = dateRange === 'Today'
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
      : new Date(now.getTime() - (dateRange === '7 days' ? 7 : 30) * 86_400_000)
    return { from: from.toISOString(), to: now.toISOString() }
  }, [dateRange])
  const filters: AuditExportFilters = { search: search.trim(), outcome: outcome === 'All outcomes' ? undefined : outcome, action: action === 'All actions' ? undefined : action, from: range.from, to: range.to }
  const filtered = useMemo(() => events.filter((event) => {
    const matchesSearch = `${event.actor} ${event.action} ${event.target} ${event.correlationId} ${event.eventId} ${event.reason} ${event.scope ?? ''}`.toLowerCase().includes(search.toLowerCase())
    const matchesOutcome = outcome === 'All outcomes' || event.outcome.toLowerCase() === outcome.toLowerCase()
    const matchesAction = action === 'All actions' || event.action === action
    const eventTime = event.occurredAt ? new Date(event.occurredAt).getTime() : 0
    const matchesDate = !range.from || eventTime >= new Date(range.from).getTime()
    return matchesSearch && matchesOutcome && matchesAction && matchesDate
  }), [events, outcome, action, search, range.from])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const visibleEvents = filtered.slice((page - 1) * pageSize, page * pageSize)

  async function copyCorrelation(id: string) {
    try { await navigator.clipboard.writeText(id); setCopied(id); window.setTimeout(() => setCopied(''), 1500) } catch { setCopied('unavailable') }
  }

  return <>
    <PageHeading eyebrow="Audit" title="Audit log" description="See what changed, who did it and why.">
      <button className="button button-primary" title="Download the filtered audit history as a CSV spreadsheet." onClick={() => onExport('csv', filters)} disabled={exporting}>
        <Download size={16} />{exporting ? 'Preparing file…' : 'Export to Excel / CSV'}
      </button>
      <button className="button button-secondary" title="Download the filtered audit history as a JSON file." onClick={() => onExport('json', filters)} disabled={exporting}>
        <Download size={16} />JSON
      </button>
    </PageHeading>
    <section className="executive-summary-grid audit-summary">
      <article title="Number of activity records in the selected workspace."><span className="summary-icon summary-blue"><Activity size={18} /></span><span>Records in workspace</span><strong>{events.length}</strong><small>{isDemoMode ? 'Representative sample' : 'Current workspace'}</small></article>
      <article title="Actions recorded as completed successfully."><span className="summary-icon summary-green"><CheckCircle2 size={18} /></span><span>Completed</span><strong>{events.filter((event) => event.outcome === 'Success' || event.outcome === 'SUCCESS').length}</strong><small>Recorded actions</small></article>
      <article title="Events that were blocked or still need review."><span className="summary-icon summary-amber"><AlertTriangle size={18} /></span><span>Needs attention</span><strong>{events.filter((event) => event.outcome === 'Denied' || event.outcome === 'Review').length}</strong><small>Review outcomes and exceptions</small></article>
    </section>
    <section className="executive-list-panel">
      <div className="executive-section-heading"><div><span className="executive-kicker">RECENT ACTIVITY</span><h2>Action history</h2><p>Open any event for its full details.</p></div><span className={`source-chip ${integrity?.isValid ? 'audit-integrity-valid' : 'audit-integrity-warning'}`} title={integrity ? `${integrity.verifiedEntries} records checked against their hash chain.` : integrityError || 'Audit integrity status'}><ShieldCheck size={14} />{isDemoMode ? 'Sample history' : integrity ? (integrity.isValid ? 'History verified' : 'History needs review') : integrityError ? 'Not verified' : 'Checking history'}</span></div>
      <div className="table-toolbar audit-toolbar">
        <label className="search-field" title="Find activity by person, action, device, or reference ID."><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search people, events, or devices" /></label>
        <label className="filter-select" title="Show activity with the selected result."><ListFilter size={15} /><select value={outcome} onChange={(event) => { setOutcome(event.target.value); setPage(1) }} aria-label="Filter by outcome"><option>All outcomes</option><option>Success</option><option>Denied</option><option>Review</option></select><ChevronDown size={14} /></label>
        <label className="filter-select" title="Show one kind of action."><ListFilter size={15} /><select value={action} onChange={(event) => { setAction(event.target.value); setPage(1) }} aria-label="Filter by action"><option>All actions</option>{actions.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={14} /></label>
        <label className="filter-select" title="Show activity from a time period."><Clock3 size={15} /><select value={dateRange} onChange={(event) => { setDateRange(event.target.value); setPage(1) }} aria-label="Filter by date range"><option>Today</option><option>7 days</option><option>30 days</option><option>All time</option></select><ChevronDown size={14} /></label>
      </div>
      <div className="audit-event-list">{visibleEvents.map((event) => <article className="audit-event-card" key={event.eventId}>
        <span className={`audit-event-icon ${event.outcome === 'Success' || event.outcome === 'SUCCESS' ? 'audit-event-success' : 'audit-event-attention'}`}>
          {event.outcome === 'Success' || event.outcome === 'SUCCESS' ? <CheckCircle2 size={19} /> : <AlertTriangle size={19} />}
        </span>
        <div className="audit-event-main"><div><button className="audit-event-toggle" type="button" aria-expanded={openEventId === event.eventId} onClick={() => setOpenEventId(openEventId === event.eventId ? '' : event.eventId)}><strong title={event.action}>{friendlyAuditAction(event.action)}</strong><ChevronDown size={15} /></button><StatusPill tone={event.outcome.toLowerCase() === 'success' ? 'success' : event.outcome.toLowerCase() as 'denied' | 'review'}>{event.outcome}</StatusPill></div>
          <p>{event.reason}</p><small>{event.actor} · {event.role} · {event.date} at {event.time}{event.scope ? ` · ${event.scope}` : ''}</small>
          {openEventId === event.eventId && <dl className="audit-event-details">
            <div><dt>Event ID</dt><dd>{event.eventId}</dd></div>
            <div><dt>Event type</dt><dd>{event.targetType || 'Governance action'}</dd></div>
            <div><dt>Target ID</dt><dd>{event.targetId || event.target}</dd></div>
            <div><dt>Correlation ID</dt><dd>{event.correlationId}</dd></div>
            <div><dt>Integrity hash</dt><dd className="audit-hash">{event.entryHash || 'Not available'}</dd></div>
          </dl>}
        </div>
        <div className="audit-event-target"><span>Related to</span><strong>{event.target}</strong><button className="correlation-copy" title="Copy correlation ID" onClick={() => void copyCorrelation(event.correlationId)}><span>{copied === event.correlationId ? 'Copied' : event.correlationId}</span>{copied === event.correlationId ? <Check size={14} /> : <Copy size={14} />}</button></div>
      </article>)}
      {filtered.length === 0 && <div className="executive-empty">No events match these filters.</div>}</div>
      {filtered.length > pageSize && <nav className="audit-pagination" aria-label="Audit pages"><span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span><div><button type="button" className="button button-secondary" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {pageCount}</span><button type="button" className="button button-secondary" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Next</button></div></nav>}
    </section>
    <p className="demo-data-note"><ShieldCheck size={15} />{isDemoMode ? 'This history includes sample and local demo actions; it is not an official audit record.' : 'Exports include the current filters and a watermark.'}</p>
  </>
}

function ReviewDialog({ device, isDemoMode, initialDecision, onClose, onOpenDevice, onSubmit }: {
  device: Device
  isDemoMode: boolean
  initialDecision: 'Approved' | 'Rejected'
  onClose: () => void
  onOpenDevice: (device: Device) => void | Promise<void>
  onSubmit: (decision: 'Approved' | 'Rejected', justification: string) => Promise<void>
}) {
  const [decision, setDecision] = useState<'Approved' | 'Rejected'>(initialDecision)
  const [justification, setJustification] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const canSubmit = justification.trim().length >= 12
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) { setError('Enter a reason with at least 12 characters.'); return }
    setIsSubmitting(true)
    setError('')
    try {
      await onSubmit(decision, justification)
    } catch (submitError) {
      setError('We couldn’t complete the decision. No change was confirmed; please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="review-dialog" role="dialog" aria-modal="true" aria-labelledby="review-title">
    <div className="dialog-header"><div><span className="eyebrow">DEVICE REVIEW / {device.id}</span><h2 id="review-title">Review access request</h2></div><button className="icon-button" aria-label="Close review" onClick={onClose}><X size={18} /></button></div>
    <div className="review-device"><DeviceGlyph kind={device.kind} /><div><strong>{device.name}</strong><span>{device.owner} <i /> {device.workspace}</span></div><button className="text-link" type="button" onClick={() => void onOpenDevice(device)}>Details <ArrowUpRight size={13} /></button></div>
    <div className="evidence-grid"><div title="Device identifier from Microsoft Intune."><span>Intune device ID</span><strong className="mono-id">{device.intuneId}</strong></div><div><span>Serial number (masked)</span><strong>{device.serial}</strong></div><div><span>Approval status</span><ApprovalPill state={device.approval} /></div><div><span>Security status</span><CompliancePill state={device.compliance} /></div></div>
    <div className="evidence-note"><MonitorCog size={15} /><span>{isDemoMode ? 'Demo review: this action changes sample data locally and is not an official approval.' : 'Review the device identity and security status before making a decision.'}</span></div>
    <form onSubmit={submit}>
      <fieldset className="decision-fieldset"><legend>Decision</legend><div className="decision-options"><label className={`decision-option ${decision === 'Approved' ? 'decision-selected approve-selected' : ''}`}><input type="radio" name="decision" value="Approved" checked={decision === 'Approved'} onChange={() => setDecision('Approved')} /><span className="decision-icon"><CheckCircle2 size={17} /></span><span><strong>Approve</strong><small>Mark device approved</small></span></label><label className={`decision-option ${decision === 'Rejected' ? 'decision-selected reject-selected' : ''}`}><input type="radio" name="decision" value="Rejected" checked={decision === 'Rejected'} onChange={() => setDecision('Rejected')} /><span className="decision-icon"><X size={17} /></span><span><strong>Reject</strong><small>Deny this registration</small></span></label></div></fieldset>
      <label className="justification-label" htmlFor="justification">Reason for decision <span>Required</span></label><textarea id="justification" value={justification} onChange={(event) => { setJustification(event.target.value); setError('') }} placeholder="Briefly explain why you’re approving or rejecting this request…" rows={3} maxLength={500} required /><div className="textarea-meta"><span>{error || 'This reason is added to the activity history.'}</span><span>{justification.length}/500</span></div>
      <div className="dialog-footer"><span><LockKeyhole size={14} /> Decision is recorded</span><button type="button" className="button button-secondary" onClick={onClose} disabled={isSubmitting}>Cancel</button><button type="submit" className={`button ${decision === 'Rejected' ? 'button-danger' : 'button-primary'}`} disabled={!canSubmit || isSubmitting}>{isSubmitting ? 'Submitting…' : decision === 'Approved' ? 'Approve device' : 'Reject device'}</button></div>
    </form>
  </section></div>
}

export default App