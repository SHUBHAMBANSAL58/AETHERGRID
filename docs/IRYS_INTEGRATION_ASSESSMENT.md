# Irys Integration, Long-Context Adapter & Content-Addressed Provenance Assessment

This document records technical verification of **both** Irys surfaces evaluated for **IRYS PRESENTS: PROVE & BUILD — CHALLENGE 02: BUILD & CONTRIBUTE**, clearly separating **Irys Datachain Provenance** (`docs.irys.xyz`) from the **Irys Long-Context API** (`https://www.irys.ai/irys-api`).

---

## 1. Two Distinct Irys Surfaces & Official Constraints

### 1.1 Irys Long-Context API (`https://www.irys.ai/irys-api`)
- **Verified Status**: **Waitlist-Gated (`blocked_no_credentials`)**. At implementation time, there is no open, unauthenticated public endpoint, free-tier API key portal, or published metered token rate sheet for `irys-api`.
- **Implemented Server Adapter (`server/irysLongContext.ts`)**:
  - Reads `IRYS_API_ENDPOINT` and `IRYS_API_KEY` strictly from server `process.env` (never exposed to browser bundles or logged).
  - Enforces **SSRF validation** via `isSafeExternalEndpointUrl()` (`https:` only, blocking loopback, link-local, RFC1918 subnets, `.local`/`.internal`, and `fc`/`fd`/`fe80` IPv6 ranges).
  - Enforces `20,000 ms` `AbortController` timeouts, `1` bounded retry on HTTP `429`/`5xx`, and regex secret scrubbing (`redactSensitiveText()`).
  - **Fail-Closed Zero-Substitution Guarantee**: When credentials are absent, `queryIrysLongContext()` returns `{ availability: 'blocked_no_credentials', statusCode: 428 }` and **never** disguises a Gemini response or local baseline as an Irys result.

### 1.2 Irys Programmable Datachain (`https://docs.irys.xyz`)
- **Verified Role**: Content-addressed immutable storage (`https://gateway.irys.xyz/<txId>`) requiring `@irys/upload` + chain uploader (e.g. `@irys/upload-ethereum`) with a funded server-side `PRIVATE_KEY`.
- **Free Tier**: Payloads under **`100 KiB`** qualify for free uploads on Irys; larger payloads require balance funding.

---

## 2. What AETHERGRID Implements Today

1. **Live Server Gate & Benchmark Slot (`server/irysLongContext.ts`, `BenchmarkLabModule.tsx`)**:
   - Exposes `irysLongContextConfigured` boolean via `GET /api/health` and detailed status via `GET /api/benchmark/status`.
   - Allows drop-in live head-to-head execution on the frozen `aethergrid-eval-v1.0.0` corpus (`dev` / `val` / `test`) the moment `IRYS_API_ENDPOINT` and `IRYS_API_KEY` are provisioned in server environment variables.
2. **Deterministic SHA-256 Provenance Manifest (`src/lib/decisionIntelligence.ts`, `PREPARED_NOT_UPLOADED`)**:
   - Serializes canonical sorted JSON (`aethergrid.provenance_manifest.v1`) covering WGS84 coordinates, active adapters, `isFallback` flag, live readings, 6-dim Proposed EDRG score, and cross-dataset scale compatibility audits.
   - Computes real 64-hex-char Web Crypto `SHA-256` digests, verifies exact UTF-8 byte size against the `< 100 KiB` Irys free-tier boundary (`withinIrysFreeTier100KiB`), emits `@irys/upload`-compatible tags (`App-Name`, `Schema`, `Station-Name`, `EDRG-Score`, `Payload-SHA256`), and declares `irysIntegrationStatus: 'PREPARED_NOT_UPLOADED'`.

---

## 3. Enabling Live On-Chain Broadcasts (Production Roadmap)

1. Install server-only packages: `npm install @irys/upload @irys/upload-ethereum` (never imported in `src/`).
2. Provision `IRYS_PRIVATE_KEY` + `IRYS_NETWORK` (`devnet` or `mainnet`) in server secret manager alongside `IRYS_API_ENDPOINT` + `IRYS_API_KEY` once waitlist credentials issue.
3. Add rate-limited `POST /api/provenance/irys-anchor` recomputing `sha256Hex` server-side and enforcing `< 100 KiB` payload limits before calling `IrysUploader.upload(...)`.
