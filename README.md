# Cam Era

**Your camera. ChatGPT's eyes.**

Cam Era is being built as a ChatGPT app using the MCP Apps UI standard. The intended flow is: connect Cam Era once, open its camera panel inside ChatGPT, grant camera permission, then ask ChatGPT to inspect the current view. ChatGPT requests a fresh still frame automatically; there is no separate Send to ChatGPT button.

## Account onboarding

New account creation sends the email confirmation back to the Cam Era sign-in page with the camera test as the continuation destination. After confirmation, the user signs in and is redirected to camera setup. The home page also provides explicit account and camera links.

## Current test page

Open **https://churchillgodwin16-stack.github.io/cam-era/test.html** to test the camera and backend independently.

The page requires a Cam Era account and checks:
- camera permission and live preview;
- authenticated device registration;
- one-time capture request creation;
- upload to the private `cam-era-captures` bucket;
- request-record update and private image retrieval;
- deletion of the temporary image and request.

This is a standalone diagnostic. It does **not** test ChatGPT's MCP host, in-chat widget rendering, OAuth connection, or Voice integration.

## Architecture

- **ChatGPT app:** MCP server with an embedded camera widget.
- **Camera widget:** runs inside the ChatGPT app iframe and requests camera permission through MCP Apps UI permissions.
- **Authentication:** Supabase Auth OAuth 2.1. Each ChatGPT user authorises their own Cam Era account.
- **Backend:** Supabase Edge Function `cam-era-mcp`.
- **Private data:** namespaced Cam Era tables and private Storage bucket; RLS scopes devices and captures to the authenticated user.
- **Image flow:** ChatGPT invokes `capture_current_view`; the active widget waits for the request, captures a still frame, and submits it through the authenticated MCP bridge. The MCP tool returns the image to ChatGPT and deletes the temporary stored object.
- **AI:** ChatGPT performs visual analysis. Cam Era does not call the OpenAI API or require OpenAI API credits.

## Live endpoints

- Website: https://churchillgodwin16-stack.github.io/cam-era/
- Standalone test: https://churchillgodwin16-stack.github.io/cam-era/test.html
- ChatGPT MCP gateway: https://cam-era-mcp-gateway.churchillgodwin16.workers.dev/mcp
- Supabase project: `daijqzghdydvmugogdky` (new Cam Era project, Mumbai region).

## Backend objects

- `public.cam_era_devices`
- `public.cam_era_capture_requests`
- Private Storage bucket: `cam-era-captures`
- Edge Function: `cam-era-mcp`

Cam Era data is separately namespaced. Puzzle World is paused and is not being used by Cam Era.

## OAuth setup status

The new Cam Era Supabase project has been created and its database schema and MCP Edge Function have been deployed. The new project's OAuth 2.1 server and Dynamic OAuth Apps have now been enabled and configured. The consent path is `/oauth/consent.html`. The MCP smoke test has passed against the new project, including OAuth discovery, dynamic registration advertisement, tool listing, and unauthenticated sign-in challenge. This automated test does not yet prove a full authenticated ChatGPT session or camera permission inside the ChatGPT host.

Configured settings:
- Site URL: `https://churchillgodwin16-stack.github.io/cam-era`
- Authorization path: `/oauth/consent.html`
- Allowed redirect URL: `https://churchillgodwin16-stack.github.io/cam-era/**`
- Project JWT signing algorithm: ES256 (confirm in the new project; do not rotate keys unless required).

The Edge Function publishes the new Supabase authorization-server issuer, declares OAuth security requirements on its tools, returns an MCP-level sign-in challenge, and exposes a stable authenticated profile tool. Dynamic OAuth Apps must be enabled for DCR. After enabling OAuth, rerun the MCP smoke test and verify the consent round-trip and ChatGPT token exchange.

Supabase OAuth and MCP setup documentation:
- https://supabase.com/docs/guides/auth/oauth-server/getting-started
- https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication

The consent page is hosted at `/oauth/consent.html`; sign-in and account creation are hosted at `/login.html`.

## Cloudflare gateway

The free Cloudflare Worker `cam-era-mcp-gateway` is deployed at:

`https://cam-era-mcp-gateway.churchillgodwin16.workers.dev`

It proxies `/mcp` to the new Cam Era Supabase Edge Function, exposes the OpenAI app-verification challenge path when its secret is configured, and rewrites the protected-resource metadata URL to the public gateway. GitHub Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are already configured. Do not recreate the token or ask the owner to share it.

When OpenAI supplies the app verification challenge value during submission, add it as the Cloudflare Worker secret `OPENAI_APPS_CHALLENGE`.

## App package and review

- `plugin.json` — draft app metadata and reviewer scenarios.
- `mcp.json` — draft MCP endpoint and OAuth configuration.
- `cam-era-widget.html` — source for the in-ChatGPT camera widget; the deployed Edge Function currently embeds its HTML.
- `privacy.html`, `terms.html`, `support.html` — public review pages.
- `skills/get-started/SKILL.md` — app usage guidance.

These files are preparation materials, not proof of an accepted submission. The app still needs a working OAuth setup, a successful MCP handshake and tool scan, camera-permission validation in the ChatGPT host, and OpenAI's review and approval.

## Important limitations

- The host must honour the MCP Apps `camera` permission. The widget feature-detects `getUserMedia` and reports when camera access is unavailable.
- Keep the camera panel open and active. Mobile operating systems may suspend camera access when ChatGPT is backgrounded or the device is locked.
- A successful standalone test does not prove the ChatGPT connection works. Test in ChatGPT web with an eligible Business or Enterprise/Edu workspace, or after the app becomes available through an approved distribution path. Private custom MCP testing is currently restricted by OpenAI to Business and Enterprise/Edu workspaces.
- Test camera access, repeated captures, and Voice conversations on the intended ChatGPT surfaces before public release.

## Deployment and security

GitHub Pages deploys from `main` using GitHub Actions. The MCP Edge Function is deployed to the new Cam Era Supabase project above. Never place a Supabase service-role/secret key, Cloudflare API token, or other private credential in GitHub Pages, the widget, or the repository.
