export type ApiScope = {
  tenantId: string
  workspaceId: string
}

export type PortalUser = {
  id: string
  tenantId: string
  displayName: string
  email: string
  role: 'SystemAdmin' | 'WorkspaceAdmin' | 'Auditor'
  workspaceIds: string[]
  isEnabled: boolean
}

export type BootstrapStatus = { needsFirstAdmin: boolean }

export type PortalUserCreateInput = {
  displayName: string
  email: string
  password: string
  role: 'WorkspaceAdmin' | 'Auditor'
  workspaceIds: string[]
}

export type PortalUserUpdateInput = {
  displayName: string
  role: 'WorkspaceAdmin' | 'Auditor'
  workspaceIds: string[]
  isEnabled: boolean
}

export type ManagedWorkspace = {
  id: string
  name: string
  description: string
  isEnabled: boolean
  deviceCount: number
  peopleCount: number
  createdAt: string
  updatedAt: string
}

export type ManagedWorkspaceList = {
  workspaces: ManagedWorkspace[]
  canManage: boolean
}

export type ApiDeviceRecord = {
  id: string
  ownerUserId: string
  displayId: string
  deviceName: string
  deviceType: string
  ownership: 'Corporate' | 'Personal'
  mdmProvider: string
  maskedLastObservedIp: string | null
  enrollmentSource: string
  failedSecurityRuleDetails: string
  failedComplianceRuleIds: string
  complianceFixSuggestion: string
  policyVersion: string
  approvalRequestedAt: string | null
  possibleDuplicate: boolean
  ownerDisplayName: string
  ownerEmail: string
  workspaceName: string
  approvalState: 'Pending' | 'Approved' | 'Rejected' | 'Suspended' | 'Revoked'
  complianceState: 'Compliant' | 'NonCompliant' | 'Stale' | 'Unknown'
  lifecycleState: 'Active' | 'Suspended' | 'Retired' | 'WipeIssued'
  mdmDeviceId: string
  maskedSerialNumber: string
  operatingSystem: string
  operatingSystemVersion: string
  enrolledAt: string
  updatedAt: string
  lastUsedSignals: {
    lastMdmCloudSyncAt: string | null
    lastMdmCloudSyncSource: string
    lastHardwareDeviceCheckInAt: string | null
    lastHardwareDeviceCheckInSource: string
    lastPwaAuthenticationAt: string | null
    lastPwaAuthenticationSource: string
    lastPwaForegroundActivityAt: string | null
    lastPwaForegroundActivitySource: string
    lastProtectedApiRequestAt: string | null
    lastProtectedApiRequestSource: string
    lastSessionStartAt: string | null
    lastSessionStartSource: string
    lastExplicitLogoutAt: string | null
    lastExplicitLogoutSource: string
  }
}

export type DeviceIdentifiersResponse = {
  deviceId: string
  displayId: string
  maskedSerialNumber: string
  maskedImei: string | null
  maskedMacAddress: string | null
  source: string
  tenant_id: string
  workspace_id: string
}

export type ApiAuditRecord = {
  id: string
  correlationId: string
  occurredAt: string
  targetType: string
  targetId: string
  actorDisplayName: string
  actorRole: string
  action: string
  targetDisplayName: string
  outcome: 'Success' | 'SUCCESS' | 'Denied' | 'Review' | 'Failure' | 'Error'
  reason: string
  previousHash: string
  entryHash: string
}

export type AuditExportFilters = {
  search?: string
  outcome?: string
  action?: string
  actor?: string
  from?: string
  to?: string
}

export type AuditIntegrity = {
  isValid: boolean
  verifiedEntries: number
  firstInvalidEntryId: string | null
  latestHash: string
}

export type WorkspaceAlert = {
  id: string
  alertType: string
  title: string
  description: string
  occurredAt: string
  targetId: string | null
  targetDisplayName: string
  status: 'Active' | 'Acknowledged' | 'Resolved'
  correlationId: string
}

export type WorkspaceAlertList = {
  items: WorkspaceAlert[]
  totalCount: number
  unreadCount: number
}

export type ReportType = 'devices' | 'approvals' | 'compliance' | 'activity' | 'commands' | 'integrations' | 'audit' | 'alerts' | 'applications' | 'people'
export type ReportFilters = { search?: string; status?: string; from?: string; to?: string }
export type ReportExportHistory = {
  id: string
  reportType: ReportType
  format: 'csv' | 'json'
  filtersJson: string
  rowCount: number
  fileName: string
  correlationId: string
  requestedBy: string
  generatedAt: string
}

export type AccessEvaluationRequest = {
  deviceId: string
  tenantId: string
  workspaceId: string
  userId: string
  requestedAppId: string
  requestedAction: string
  actorDisplayName: string
}

export type AccessEvaluationResponse = {
  decision: 'ALLOW' | 'DENY'
  reasonCode: string
  reasonMessage: string
  correlationId: string
  evaluatedAt: string
  checks: { code: string; passed: boolean; reasonCode: string | null }[]
}

export type AccessPolicyResponse = {
  freshnessWindowMinutes: number
  sessionLengthHours: number
  canEdit: boolean
  blockedReasons: { code: string; message: string }[]
}

export type PortalSettings = {
  timeZoneId: string
  requireSecondApprovalForWipe: boolean
  freshnessWindowMinutes: number
  sessionLengthHours: number
  canEdit: boolean
  blockedReasons: { code: string; message: string }[]
  updatedAt: string
}

export type RemoteCommand = 'SYNC' | 'LOCK' | 'RETIRE' | 'WIPE'
export type ApprovalDecisionOptions = {
  expiresAt?: string
  workspaceScope?: string
  applicationScope?: string
}

export type RemoteCommandResponse = {
  id: string
  deviceId: string
  deviceDisplayId: string
  deviceName: string
  ownerDisplayName: string
  providerId: string
  command: RemoteCommand
  reason: string
  status: 'Requested' | 'Sent to provider' | 'Acknowledged' | 'Completed' | 'Failed'
  providerOperationId: string
  failureReason: string
  correlationId: string
  requestedBy: string
  requestedAt: string
  updatedAt: string
  requiresSecondApproval: boolean
  secondApprovalStatus: 'Pending' | 'Approved' | 'Not required'
  secondApprovedBy: string
  canApprove: boolean
}

export type MdmProviderId = 'intune' | 'apple' | 'android'
export type MdmSyncOutcome = 'Completed' | 'Failed'
export type MdmProvider = {
  providerId: MdmProviderId
  name: string
  status: 'Connected' | 'Needs attention' | 'Not connected'
  lastSyncAt: string | null
  nextSyncAt: string | null
  devicesSynced: number
  capabilities: string[]
  scheduleMinutes: number
  usesSimulator: boolean
  tenantIdentifier: string
  clientId: string
  consentGranted: boolean
}

export type MdmIntegrations = {
  providers: MdmProvider[]
  canManage: boolean
  staleDeviceCount: number
  integrationErrorCount: number
  queueBacklog: number
  lastSuccessfulSyncAt: string | null
  deviceDataIsFresh: boolean
}

export type MdmSyncHistoryItem = {
  id: string
  providerId: MdmProviderId
  providerName: string
  correlationId: string
  occurredAt: string
  actorDisplayName: string
  outcome: MdmSyncOutcome
  devicesUpdated: number
  errorMessage: string
}

export type DashboardMetrics = {
  totalEnrolled: number
  pendingApproval: number
  approved: number
  nonCompliant: number
  suspended: number
  revoked: number
  retired: number
  activeToday: number
  recentlyActive: number
  inactive: number
  dormant: number
  neverUsed: number
  unknown: number
  lastSuccessfulSyncAt: string | null
  staleProviderData: number
  integrationErrors: number
  queueBacklog: number
}

export type TrackingPolicy = {
  tenantId: string
  workspaceId: string
  activeWithinHours: number
  inactiveAfterDays: number
  dormantAfterDays: number
  retentionDays: number
  updatedAt: string
}

export type TrackingDashboard = {
  tenantId: string
  workspaceId: string
  enrolled: number
  pending: number
  approved: number
  nonCompliant: number
  suspended: number
  revoked: number
  retired: number
  activeToday: number
  recentlyActive: number
  inactive: number
  dormant: number
  neverUsed: number
  unknown: number
  generatedAt: string
}

export type InactiveDevice = {
  deviceId: string
  displayId: string
  deviceName: string
  ownerDisplayName: string
  approvalState: string
  complianceState: string
  lastActivityAt: string | null
  activityClassification: string
  tenantId: string
  workspaceId: string
}

export type CompliancePolicyRule = {
  id: string
  name: string
  whatItChecks: string
  seriousness: 'Required' | 'Recommended'
  limit: string
  enabled: boolean
  devicesFailing: number
}

export type CompliancePolicy = {
  policyVersion: string
  lastChangedAt: string
  lastCheckedAt: string | null
  rules: CompliancePolicyRule[]
}

export type ApiDeviceActivityEvent = {
  id: string
  type: string
  name: string
  description: string
  occurredAt: string
  source: string
  details: string
}

export type DeviceActivityResponse = {
  activityClassification: string
  events: ApiDeviceActivityEvent[]
  totalCount: number
  hasMore: boolean
}

export type ApiWorkApplication = {
  id: string
  displayId: string
  name: string
  webAddress: string
  appId: string
  allowedWorkspaces: string[]
  apiScopes: string[]
  isEnabled: boolean
  devicesUsedInLast30Days: number
  createdAt: string
  updatedAt: string
}

export type WorkApplicationInput = {
  name: string
  webAddress: string
  appId: string
  allowedWorkspaces: string[]
  apiScopes: string[]
}

export type ApiWorkApplicationActivity = {
  id: string
  type: string
  description: string
  occurredAt: string
  source: string
}

const apiBaseUrl = ''

const tenantIds: Record<string, string> = {
  'Acme Corporation': '11111111-1111-4111-8111-111111111111',
  'Northwind Health': '22222222-2222-4222-8222-222222222222',
  'Contoso Group': '33333333-3333-4333-8333-333333333333',
}

const workspaceIds: Record<string, string> = {
  Production: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  Engineering: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  Corporate: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
}

export function registerWorkspaceScopes(workspaces: ManagedWorkspace[]) {
  for (const workspace of workspaces) {
    workspaceIds[workspace.name] = workspace.id
  }
}

export function getApiScope(tenantName: string, workspaceName: string): ApiScope {
  const tenantId = tenantIds[tenantName]
  const workspaceId = workspaceIds[workspaceName]
  if (!tenantId || !workspaceId) throw new Error('Choose a valid tenant and workspace.')
  return { tenantId, workspaceId }
}

async function requestJson<T>(path: string, scope: ApiScope, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  headers.set('X-Tenant-Id', scope.tenantId)
  headers.set('X-Workspace-Id', scope.workspaceId)
  if (init.body) headers.set('Content-Type', 'application/json')

  const response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers, credentials: 'include' })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null
    throw new Error(body?.message ?? `API request failed (${response.status}).`)
  }
  return response.json() as Promise<T>
}

async function requestAuthJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  if (init?.body) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers, credentials: 'include' })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null
    throw new Error(body?.message ?? `Request failed (${response.status}).`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export function getBootstrapStatus(): Promise<BootstrapStatus> {
  return requestAuthJson('/api/v1/auth/bootstrap-status')
}

export function bootstrapAdmin(displayName: string, email: string, password: string): Promise<PortalUser> {
  return requestAuthJson('/api/v1/auth/bootstrap', {
    method: 'POST',
    body: JSON.stringify({ displayName, email, password }),
  })
}

export function signInPortalUser(email: string, password: string): Promise<PortalUser> {
  return requestAuthJson('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export function createSamplePortalSession(): Promise<PortalUser> {
  return requestAuthJson('/api/v1/auth/sample-session', { method: 'POST' })
}

export function getCurrentPortalUser(): Promise<PortalUser> {
  return requestAuthJson('/api/v1/auth/me')
}

export function signOutPortalUser(): Promise<void> {
  return requestAuthJson('/api/v1/auth/logout', { method: 'POST' })
}

export function getPortalUsers(scope: ApiScope): Promise<PortalUser[]> {
  return requestJson('/api/v1/admin/users', scope)
}

export function createPortalUser(scope: ApiScope, user: PortalUserCreateInput): Promise<PortalUser> {
  return requestJson('/api/v1/admin/users', scope, {
    method: 'POST',
    body: JSON.stringify(user),
  })
}

export function updatePortalUser(
  scope: ApiScope,
  userId: string,
  user: PortalUserUpdateInput,
): Promise<PortalUser> {
  return requestJson(`/api/v1/admin/users/${encodeURIComponent(userId)}`, scope, {
    method: 'PUT',
    body: JSON.stringify(user),
  })
}

export function getDevices(scope: ApiScope): Promise<ApiDeviceRecord[]> {
  return requestJson('/api/v1/admin/devices', scope)
}

export function getDashboardMetrics(scope: ApiScope): Promise<DashboardMetrics> {
  return requestJson('/api/v1/admin/dashboard', scope)
}

export function getTrackingPolicy(scope: ApiScope): Promise<TrackingPolicy> {
  return requestJson('/api/v1/admin/tracking/policies', scope)
}

export function updateTrackingPolicy(
  scope: ApiScope,
  policy: Pick<TrackingPolicy, 'activeWithinHours' | 'inactiveAfterDays' | 'dormantAfterDays' | 'retentionDays'> & { reason: string },
): Promise<TrackingPolicy> {
  return requestJson('/api/v1/admin/tracking/policies', scope, {
    method: 'POST',
    body: JSON.stringify(policy),
  })
}

export function getTrackingDashboard(scope: ApiScope): Promise<TrackingDashboard> {
  return requestJson('/api/v1/admin/tracking/dashboard', scope)
}

export function getInactiveDevices(scope: ApiScope): Promise<InactiveDevice[]> {
  return requestJson('/api/v1/admin/tracking/inactive-devices', scope)
}

export function getPortalSettings(scope: ApiScope): Promise<PortalSettings> {
  return requestJson('/api/v1/admin/settings', scope)
}

export function updatePortalSettings(
  scope: ApiScope,
  settings: Omit<PortalSettings, 'canEdit' | 'updatedAt'>,
): Promise<PortalSettings> {
  return requestJson('/api/v1/admin/settings', scope, {
    method: 'PUT',
    body: JSON.stringify(settings),
  })
}

export function getManagedWorkspaces(scope: ApiScope): Promise<ManagedWorkspaceList> {
  return requestJson('/api/v1/admin/workspaces', scope)
}

export function createManagedWorkspace(
  scope: ApiScope,
  name: string,
  description: string,
): Promise<ManagedWorkspace> {
  return requestJson('/api/v1/admin/workspaces', scope, {
    method: 'POST',
    body: JSON.stringify({ name, description }),
  })
}

export function updateManagedWorkspace(
  scope: ApiScope,
  workspaceId: string,
  name: string,
  description: string,
  isEnabled: boolean,
): Promise<ManagedWorkspace> {
  return requestJson(`/api/v1/admin/workspaces/${encodeURIComponent(workspaceId)}`, scope, {
    method: 'PUT',
    body: JSON.stringify({ name, description, isEnabled }),
  })
}

export function getCompliancePolicy(scope: ApiScope): Promise<CompliancePolicy> {
  return requestJson('/api/v1/admin/compliance', scope)
}

export function getDeviceActivity(
  scope: ApiScope,
  id: string,
  skip = 0,
  take = 5,
): Promise<DeviceActivityResponse> {
  return requestJson(
    `/api/v1/admin/devices/${encodeURIComponent(id)}/activity?skip=${skip}&take=${take}`,
    scope,
  )
}

export function getWorkApplications(scope: ApiScope): Promise<ApiWorkApplication[]> {
  return requestJson('/api/v1/admin/applications', scope)
}

export function createWorkApplication(
  scope: ApiScope,
  application: WorkApplicationInput,
): Promise<ApiWorkApplication> {
  return requestJson('/api/v1/admin/applications', scope, {
    method: 'POST',
    body: JSON.stringify(application),
  })
}

export function updateWorkApplication(
  scope: ApiScope,
  id: string,
  application: WorkApplicationInput,
): Promise<ApiWorkApplication> {
  return requestJson(`/api/v1/admin/applications/${encodeURIComponent(id)}`, scope, {
    method: 'PUT',
    body: JSON.stringify(application),
  })
}

export function setWorkApplicationEnabled(
  scope: ApiScope,
  id: string,
  isEnabled: boolean,
  reason?: string,
): Promise<ApiWorkApplication> {
  return requestJson(
    `/api/v1/admin/applications/${encodeURIComponent(id)}/${isEnabled ? 'enable' : 'disable'}`,
    scope,
    {
      method: 'POST',
      ...(isEnabled ? {} : { body: JSON.stringify({ reason }) }),
    },
  )
}

export function getWorkApplicationActivity(
  scope: ApiScope,
  id: string,
): Promise<ApiWorkApplicationActivity[]> {
  return requestJson(`/api/v1/admin/applications/${encodeURIComponent(id)}/activity`, scope)
}

export function getDevice(scope: ApiScope, id: string): Promise<ApiDeviceRecord> {
  return requestJson(`/api/v1/admin/devices/${encodeURIComponent(id)}`, scope)
}

export function getDeviceIdentifiers(scope: ApiScope, id: string): Promise<DeviceIdentifiersResponse> {
  return requestJson(`/api/v1/admin/devices/${encodeURIComponent(id)}/identifiers`, scope)
}

export function getAuditRecords(scope: ApiScope): Promise<ApiAuditRecord[]> {
  return requestJson('/api/v1/admin/audit-logs', scope)
}

export function getAuditIntegrity(scope: ApiScope): Promise<AuditIntegrity> {
  return requestJson('/api/v1/admin/audit-logs/integrity', scope)
}

export function getWorkspaceAlerts(scope: ApiScope): Promise<WorkspaceAlertList> {
  return requestJson('/api/v1/admin/alerts', scope)
}

export function acknowledgeWorkspaceAlert(
  scope: ApiScope,
  alertId: string,
  reason: string,
): Promise<WorkspaceAlert> {
  return requestJson(`/api/v1/admin/alerts/${encodeURIComponent(alertId)}/acknowledge`, scope, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export function acknowledgeAllWorkspaceAlerts(scope: ApiScope, reason: string): Promise<{ acknowledgedCount: number }> {
  return requestJson('/api/v1/admin/alerts/acknowledge-all', scope, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export function getReportHistory(scope: ApiScope): Promise<ReportExportHistory[]> {
  return requestJson('/api/v1/admin/reports/history', scope)
}

export async function exportWorkspaceReport(
  scope: ApiScope,
  reportType: ReportType,
  format: 'csv' | 'json',
  filters: ReportFilters,
): Promise<string> {
  const response = await fetch(`${apiBaseUrl}/api/v1/admin/reports/export`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-Id': scope.tenantId,
      'X-Workspace-Id': scope.workspaceId,
    },
    credentials: 'include',
    body: JSON.stringify({ reportType, format, ...filters }),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null
    throw new Error(body?.message ?? `Report export failed (${response.status}).`)
  }
  const filename = response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/i)?.[1]
    ?? `gatelogiq_${reportType}.${format}`
  const objectUrl = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
  return filename
}

export function submitDeviceDecision(
  scope: ApiScope,
  id: string,
  decision: 'Approved' | 'Rejected',
  reason: string,
  options: ApprovalDecisionOptions = {},
): Promise<ApiDeviceRecord> {
  const action = decision === 'Approved' ? 'approve' : 'reject'
  return requestJson(`/api/v1/admin/devices/${encodeURIComponent(id)}/${action}`, scope, {
    method: 'POST',
    body: JSON.stringify({ reason, ...options }),
  })
}

export function requestDeviceRemediation(
  scope: ApiScope,
  id: string,
  reason: string,
): Promise<ApiDeviceRecord> {
  return requestJson(`/api/v1/admin/devices/${encodeURIComponent(id)}/remediation`, scope, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export function submitDeviceLifecycleAction(
  scope: ApiScope,
  id: string,
  action: 'Suspend' | 'Revoke',
  reason: string,
): Promise<ApiDeviceRecord> {
  return requestJson(`/api/v1/admin/devices/${encodeURIComponent(id)}/lifecycle`, scope, {
    method: 'POST',
    body: JSON.stringify({ action, reason }),
  })
}

export function evaluatePwaAccess(
  scope: ApiScope,
  request: AccessEvaluationRequest,
): Promise<AccessEvaluationResponse> {
  return requestJson('/api/v1/access/evaluate', scope, {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function getAccessPolicy(scope: ApiScope): Promise<AccessPolicyResponse> {
  return requestJson('/api/v1/access/policy', scope)
}

export function updateAccessPolicy(
  scope: ApiScope,
  policy: Pick<AccessPolicyResponse, 'freshnessWindowMinutes' | 'sessionLengthHours' | 'blockedReasons'>,
): Promise<AccessPolicyResponse> {
  return requestJson('/api/v1/access/policy', scope, {
    method: 'PUT',
    body: JSON.stringify(policy),
  })
}

export function submitRemoteCommand(
  scope: ApiScope,
  deviceId: string,
  command: RemoteCommand,
  reason: string,
  deviceNameConfirmation = '',
): Promise<RemoteCommandResponse> {
  return requestJson(`/api/v1/admin/devices/${encodeURIComponent(deviceId)}/commands`, scope, {
    method: 'POST',
    body: JSON.stringify({ command, reason, deviceNameConfirmation }),
  })
}

export function getRemoteCommands(
  scope: ApiScope,
  status = 'All',
  from?: string,
  to?: string,
): Promise<RemoteCommandResponse[]> {
  const query = new URLSearchParams({ status })
  if (from) query.set('from', from)
  if (to) query.set('to', to)
  return requestJson(`/api/v1/admin/commands?${query}`, scope)
}

export function getDeviceRemoteCommands(
  scope: ApiScope,
  deviceId: string,
): Promise<RemoteCommandResponse[]> {
  return requestJson(`/api/v1/admin/devices/${encodeURIComponent(deviceId)}/commands`, scope)
}

export function approveRemoteCommand(
  scope: ApiScope,
  commandId: string,
  reason: string,
): Promise<RemoteCommandResponse> {
  return requestJson(`/api/v1/admin/commands/${encodeURIComponent(commandId)}/approve`, scope, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export function getMdmIntegrations(scope: ApiScope): Promise<MdmIntegrations> {
  return requestJson('/api/v1/admin/integrations/providers', scope)
}

export function getMdmSyncHistory(
  scope: ApiScope,
  outcome = 'All',
): Promise<MdmSyncHistoryItem[]> {
  return requestJson(`/api/v1/admin/integrations/history?outcome=${encodeURIComponent(outcome)}`, scope)
}

export function connectMdmProvider(
  scope: ApiScope,
  providerId: MdmProviderId,
  details: { tenantIdentifier: string; clientId: string; consentGranted: boolean; clientSecret: string },
): Promise<MdmProvider> {
  return requestJson(`/api/v1/admin/integrations/${providerId}/connect`, scope, {
    method: 'PUT',
    body: JSON.stringify(details),
  })
}

export function updateMdmSchedule(
  scope: ApiScope,
  providerId: MdmProviderId,
  scheduleMinutes: number,
): Promise<MdmProvider> {
  return requestJson(`/api/v1/admin/integrations/${providerId}/schedule`, scope, {
    method: 'PUT',
    body: JSON.stringify({ scheduleMinutes }),
  })
}

export function syncMdmProvider(
  scope: ApiScope,
  providerId: MdmProviderId,
  simulateFailure = false,
): Promise<MdmSyncHistoryItem> {
  return requestJson(`/api/v1/admin/integrations/${providerId}/sync`, scope, {
    method: 'POST',
    body: JSON.stringify({ simulateFailure }),
  })
}

export async function downloadAuditExport(
  scope: ApiScope,
  format: 'csv' | 'json',
  filters: AuditExportFilters = {},
): Promise<void> {
  const headers = new Headers({
    Accept: format === 'csv' ? 'text/csv' : 'application/json',
    'X-Tenant-Id': scope.tenantId,
    'X-Workspace-Id': scope.workspaceId,
  })
  const query = new URLSearchParams({ format })
  Object.entries(filters).forEach(([key, value]) => {
    if (value) query.set(key, value)
  })
  const response = await fetch(`${apiBaseUrl}/api/v1/admin/audit-logs/export?${query}`, { headers, credentials: 'include' })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null
    throw new Error(body?.message ?? `Audit export failed (${response.status}).`)
  }

  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = format === 'csv' ? 'device_governance_audit.csv' : 'device_governance_audit.json'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
}