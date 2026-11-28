# Put the portal online for your manager

This deploys the website and .NET server together as **one Render app and one web link**, with PostgreSQL for shared data. Do not send the old Cloudflare `workers.dev` link; it only contains the website.

This setup uses Render's free plans for a temporary demo. Free services can sleep, have limits, or expire/reset. Use sample data only; do not enter real company or device information.

## Before you start

- Make sure the project is pushed to the GitHub repository and you can access it.
- Create or sign in to a Render account using GitHub.
- Have a private email address and a unique password of at least 12 characters ready for the first administrator. Do not put the password in GitHub or send it in chat.

## Deploy on Render

1. Open [Render](https://render.com) and sign in.
2. Select **New +**, then **Blueprint**.
3. Connect GitHub if Render asks. Select the `jayaram6697/DeviceGovernancePortal` repository and the `main` branch.
4. Render reads `render.yaml` and shows the services it will create: `device-governance-portal` and `device-governance-db`. Select **Apply**.
5. When Render asks for environment-variable values, enter them in Render only:
   - `PortalAdmin__Name`
   - `PortalAdmin__Email`
   - `PortalAdmin__Password`

   These create the first administrator the first time the database starts empty. The password must have at least 12 characters. Render supplies the database connection automatically; do not add it yourself.
6. Wait for the web service to show **Live**. If the Blueprint screen did not ask for the three admin values, open the web service, select **Environment**, add the three names above with your private values, save, then select **Manual Deploy** → **Deploy latest commit**.
7. Open the service's **URL**. Add `/health` to the end. It should show `{"status":"healthy"}`. Remove `/health` to open the portal.
8. Sign in with the email and password you entered for `PortalAdmin__Email` and `PortalAdmin__Password`. Production sign-in checks the account and hashed password; arbitrary passwords do not work.
9. In **Users & Roles**, create a separate account for your manager. Share the Render URL and that manager's own sign-in details securely—not your administrator password.

## Important

- The first administrator is created from Render's environment variables only when the database has no users. Existing accounts are not overwritten on restart.
- The app seeds sample devices, applications, and audit records so the pages have demo content. MDM sync and remote device commands are simulations; they do not contact Intune or change real devices.
- Do not share passwords in GitHub, email, screenshots, or chat. If you need a lasting portal with real company data, ask your IT team to approve paid persistent hosting and a production security review.
- For local development, `start.bat` still starts the frontend and backend on your computer. The local sample sign-in is only for development.
