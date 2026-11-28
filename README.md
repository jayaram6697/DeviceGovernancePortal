# Device Governance Platform

The React/Vite client is at the repository root. The ASP.NET Core API is in `DeviceGovernancePlatform.Server`.

## Project overview

This project demonstrates how an organization can review managed devices before allowing access to protected work applications. The normal workflow is: sync device records, review an access request, check device compliance, then evaluate application access. Decisions and supported device actions are recorded in the audit history.

### Portal modules

- **Dashboard:** Workspace health, items needing attention, the access workflow, and a directory of portal modules.
- **Device governance:** Device inventory and details, approval decisions, compliance status, and device activity signals.
- **Application security:** Registered applications, a device access evaluator, and a confirmed remote-command interface.
- **Operations:** MDM sync status, alerts, audit history, and CSV/JSON reports.
- **Administration:** Tenant/workspace selection, tracking-policy thresholds, administrator profile information, and links to available controls.

Each module page includes a short guide explaining its purpose, common actions, and why it matters. The Compliance page labels its example policy criteria; compliance-rule editing is not available in the portal. The local development sign-in accepts any valid-looking email and non-empty password and opens the seeded sample administrator session. If the API is unavailable, the client can use built-in, read-only sample data; those changes are not saved. With the backend connected, application registry changes are persisted by the API. MDM sync and remote-command providers are development simulators and do not contact Intune or change real devices.

## How to run (2 minutes)

### Prerequisites

- Node.js 20 or later (Node.js 20 LTS recommended; Vite 6 requires Node.js 18 or later).
- .NET 8 SDK (`net8.0` is the backend target).

### Start the app

1. Double-click `start.bat` in the project folder.
2. Wait for the backend check; your browser opens `http://localhost:5173`.
3. Sign in with `alex.mercer@acme.io` and any non-empty password. Any valid-looking email also works; the app always uses the sample Customer IT Administrator.

On first start, the backend creates its SQLite database, applies migrations, and seeds the sample data. The database is stored at `DeviceGovernancePlatform.Server/mdm_governance.db` and is not included in Git. The frontend sends API requests through the Vite `/api` proxy to `http://localhost:5080`.

Keep both server windows open while using the portal. They stop when closed or when Windows restarts; this local setup is not installed as a Windows service or configured to auto-start.

Double-click `stop.bat` to close both app windows.

### If it doesn't work

- If a prerequisite is missing, install Node.js from [nodejs.org](https://nodejs.org) or the .NET 8 SDK from [dotnet.microsoft.com/download](https://dotnet.microsoft.com/download), then reopen the project.
- If a port is already in use, close the other app using port 5080 or 5173 and run `start.bat` again.
- If the page says the server is not running, check the GateLogiq Backend window, start the app with `start.bat`, then press **Retry**. You can also choose **View with built-in sample data** for a read-only preview.

PostgreSQL is optional. To use it instead of SQLite, configure `ConnectionStrings:DefaultConnection` through .NET User Secrets or an environment variable before starting the backend.

## API scope headers

All admin endpoints require `X-Tenant-Id` and `X-Workspace-Id` UUID headers. The development client maps its tenant/workspace selectors to the demo IDs and sends both headers on every request. The API seeds demo devices and audit records only when both database tables are empty; existing records and approvals are preserved.

`POST /api/v1/access/evaluate` accepts `deviceId`, `tenantId`, `workspaceId`, `userId`, and `requestedAppId` in its JSON body. It returns an `ALLOW` or `DENY` decision and correlation ID; allow decisions include a five-minute mock grant and scopes. Every valid evaluation is recorded in the workspace audit log.

Remote device commands are available through `POST /api/v1/admin/devices/{id}/commands` with a `command` (`LOCK`, `RETIRE`, or `WIPE`) and mandatory `reason`. They update persisted lifecycle state, invalidate access for non-active devices, and create correlated audit events. `POST /api/v1/admin/integrations/intune/sync` refreshes MDM timestamps and compliance evaluation for the selected tenant/workspace and records `MDM_SYNC_COMPLETED`. These Intune operations are simulated; no Microsoft Graph/Intune credentials or live remote commands are configured.

`GET /api/v1/admin/audit-logs/export?format=csv|json` downloads the current tenant/workspace audit records. Each valid export first appends an `AUDIT_EXPORT_GENERATED` event to the audit log.

Device insight endpoints provide scoped last-used signals, usage, masked identifiers, network observations, sessions, and device audit history under `/api/v1/admin/devices/{id}`. Tracking dashboard, inactive-device, and tracking-policy endpoints are under `/api/v1/admin/tracking`; policy changes require a reason and append an audit event. Explicit `/suspend` and `/revoke` device routes also require a reason. Serial numbers are served masked; unmasked serial, IMEI, and MAC values are not available in the current MDM records. See `DeviceGovernancePlatform.Server/DeviceInsights.http` for request examples.

The device inventory supports search by device name, owner, email, identifiers, platform, version, and approval state, plus approval, readiness, and review quick filters. Dashboard device metrics open the corresponding inventory filter. Device display IDs are unique within each tenant and workspace. The approval queue lists pending requests and supports search by device, owner, email, ID, workspace, and platform/version. Compliance status is shown in its own prioritized view; it does not have a separate filter control. The selected tenant and workspace scope the device lists, audit log, synchronization, and audit exports.

The admin API uses cookie authentication and server-side role and tenant/workspace checks. The browser sign-in and seeded sample session are development conveniences, not a production identity provider. Keep this project on the local development setup: do not expose it directly to the public internet. A public deployment needs a supported .NET runtime, production identity, HTTPS, and deployment-specific security review. No live MDM provider credentials or production remote-command adapters are configured.
