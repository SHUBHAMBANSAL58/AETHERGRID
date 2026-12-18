# Security Policy

## Supported Versions

Security fixes are applied to the active `main` branch of AETHERGRID.

## Architectural Security Controls

AETHERGRID enforces the following baseline protections in `server/security.ts`, `server.ts`, and `firestore.rules`:

- **Server-Side API Key Isolation**: `GEMINI_API_KEY` (and optional fallback keys) remain strictly in server-side `process.env` and are never bundled into `dist/`.
- **Input Validation & Prompt Sanitization**: Express routes validate lat/lon coordinates (`[-90..90]`, `[-180..180]`), sanitize user city names (`sanitizeToolCityName`), strip control/delimiters (`sanitizeUserPrompt`), and wrap untrusted text in XML boundary tags in Gemini prompts.
- **Abuse & Rate Limiting**: Sliding-window rate limiters protect `/api/*` telemetry and AI routes (`createSlidingWindowRateLimiter`).
- **Safe URL & SVG Filtering**: External grounding citations are filtered through `isSafeHttpUrl()`, and custom SVG generation strips `<script>` and inline event handlers (`stripDangerousSvgMarkup`).
- **WebSocket CSWSH Protection**: `server/liveWs.ts` validates the `Origin` header on WebSocket upgrades against host & allowed origins (`ws://localhost:3000`, `https://...`).
- **Firestore Security Rules**: `firestore.rules` enforces per-user ownership (`request.auth.uid == userId`), immutable audit fields, and schema validation, audited via `npm run lint:rules`.

## Reporting a Vulnerability

Please **do not** open a public GitHub Issue for sensitive security vulnerabilities (e.g., key exposure, SSRF, XSS, or Firestore rule bypasses).

Instead:
1. Use GitHub **Private Vulnerability Reporting** ("Security" → "Report a vulnerability") on `SHUBHAMBANSAL58/AETHERGRID`, **or**
2. Contact the repository maintainer directly with reproduction steps, affected files, and impact assessment.

We aim to acknowledge vulnerability reports within 72 hours and coordinate a verified fix before public disclosure.
