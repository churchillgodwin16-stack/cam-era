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

The Edge Function is deployed, but OAuth is not yet enabled in the Supabase dashboard. The public MCP URL will be placed behind a Cloudflare Workers `workers.dev` gateway so OpenAI's domain-verification challenge can be served without paying Supabase's custom-domain add-on. Complete these settings for the Cam Era project:

1. Authentication → URL Configuration:
   - **Keep the existing Site URL unchanged** because this Supabase project is also used by Puzzle Word.
   - Add `https://churchillgodwin16-stack.github.io/cam-era/**` to the allowed redirect URLs.
2. Authentication → OAuth Server:
   - Enable OAuth 2.1 server.
   - Authorization path: `/cam-era/oauth/consent.html` (the consent page is hosted on the same GitHub Pages origin as the existing Puzzle Word site).
   - Enable dynamic client registration for MCP clients.
3. Keep leaked-password protection enabled for production sign-up flows.

The MCP function validates each OAuth access token by calling Supabase Auth `getUser()` and then uses that user's bearer token for all RLS-scoped database and Storage operations. It does **not** require changing the project's existing JWT signing key, avoiding an unnecessary global Auth change that could affect Puzzle Word.

The consent page is hosted at `/oauth/consent.html`; sign-in and account creation are hosted at `/login.html`.

## Free public MCP gateway

A Cloudflare Worker proxy is prepared in `worker/src/index.js` and `wrangler.toml`. It serves OpenAI's `/.well-known/openai-apps-challenge` file and forwards `/mcp` requests to the private Supabase Edge Function. Cloudflare Workers Free currently includes 100,000 requests per day; the proxy waits on network I/O and does not need an OpenAI API key. See the [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [workers.dev setup](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/).

To deploy it, create a free Cloudflare account, choose a `workers.dev` subdomain, then add these GitHub repository Actions secrets:

- `CLOUDFLARE_API_TOKEN` — a token with Workers Scripts Edit permission.
- `CLOUDFLARE_ACCOUNT_ID` — the account ID shown in the Cloudflare dashboard.

The deployment workflow skips safely until both secrets exist. After the Worker URL is known, update `mcp.json` and the Edge Function's OAuth resource-server URL to that exact `https://<worker>.<account>.workers.dev/mcp` address. When OpenAI supplies the verification token during submission, add it as `OPENAI_APPS_CHALLENGE` in the Worker secret store and deploy again.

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
