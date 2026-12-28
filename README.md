# Cam Era

**Your camera. ChatGPT's eyes.**

Cam Era is being built as a ChatGPT app using the MCP Apps UI standard. The intended user flow is: connect Cam Era once, open its camera panel inside ChatGPT, grant camera permission, then ask ChatGPT to inspect the current view. ChatGPT requests a fresh still frame automatically; there is no separate Send to ChatGPT button.

## Architecture

- **ChatGPT app:** MCP server with an embedded camera widget.
- **Camera widget:** runs inside the ChatGPT app iframe and requests the browser's camera permission through MCP Apps UI permissions.
- **Authentication:** Supabase Auth OAuth 2.1. Each ChatGPT user authorises their own Cam Era account.
- **Backend:** Supabase Edge Function `cam-era-mcp`.
- **Private data:** namespaced Cam Era tables and private Storage bucket; RLS scopes devices and captures to the authenticated user.
- **Image flow:** ChatGPT invokes `capture_current_view`; the active widget waits for a request, captures a still frame, and submits it through the authenticated MCP bridge. The MCP tool returns the image to ChatGPT and deletes the temporary stored object.
- **AI:** ChatGPT performs visual analysis. Cam Era does not call the OpenAI API or require OpenAI API credits.

## Live endpoints

- Website / OAuth consent host: https://churchillgodwin16-stack.github.io/cam-era/
- MCP endpoint: https://kaijibmvrocstvwgaghe.supabase.co/functions/v1/cam-era-mcp
- Supabase project ref: `kaijibmvrocstvwgaghe` (reused Puzzle Word project; existing Puzzle Word tables were left untouched).

## Backend objects

- `public.cam_era_devices`
- `public.cam_era_capture_requests`
- Private Storage bucket: `cam-era-captures`
- Edge Function: `cam-era-mcp`

Cam Era objects are separately namespaced. Do not rename, drop or alter the existing Puzzle Word tables.

## Required Supabase Auth setup before ChatGPT can connect

The Edge Function is deployed, but OAuth is not yet enabled in the Supabase dashboard. Complete these settings for the Cam Era project:

1. Authentication → URL Configuration:
   - Site URL: `https://churchillgodwin16-stack.github.io/cam-era`
   - Add the Cam Era GitHub Pages URL to allowed redirect URLs if required.
2. Authentication → OAuth Server:
   - Enable OAuth 2.1 server.
   - Authorization path: `/oauth/consent.html`
   - Enable dynamic client registration for MCP clients.
3. Authentication → JWT Signing Keys:
   - The Supabase MCP middleware requires asymmetric JWT signing (ES256 or RS256). Check the current signing algorithm and migrate from legacy HS256 if necessary, following Supabase's rotation guidance.
4. Keep leaked-password protection enabled for production sign-up flows.

The consent page is hosted at `/oauth/consent.html`; sign-in and account creation are hosted at `/login.html`.

## ChatGPT app package

- `plugin.json` — directory listing metadata.
- `mcp.json` — remote MCP endpoint and OAuth settings.
- `cam-era-widget.html` — source for the in-ChatGPT camera widget (also embedded in the deployed Edge Function).
- `privacy.html`, `terms.html`, `support.html` — public review pages.

The public plugin package still needs to be zipped, uploaded in the OpenAI Platform plugin submission portal, identity verification completed, reviewer test access supplied, and OpenAI review approval granted. The directory listing is not live yet.

## Camera limitations to validate

- The ChatGPT host must grant the MCP app's requested `camera` permission. The widget feature-detects `getUserMedia` and reports when the host does not provide it.
- The camera panel must remain open and active. Mobile operating systems may suspend camera access when ChatGPT is backgrounded or the device is locked.
- Test the complete experience in the ChatGPT iOS app, including camera permission, repeated capture requests, and Voice conversations, before public submission.

## Deployment

GitHub Pages deploys from the `main` branch using GitHub Actions. The MCP Edge Function is deployed to the Supabase project above. Do not put a Supabase service-role key or other secret in GitHub Pages, the widget, or the repository.
