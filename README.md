# UATB - Universal API Trust Bridge

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![CI](https://github.com/maxzysparks/UATB/actions/workflows/ci.yml/badge.svg)](https://github.com/maxzysparks/UATB/actions/workflows/ci.yml)

Enterprise-grade attestation and policy enforcement platform for API security.

## Architecture

- **Auth0** for identity / RBAC
- **Supabase** for database and storage
- **OPA** (Open Policy Agent) for policy engine
- **KMS** (AWS/GCP/Azure) or local Ed25519 for attestation signing

### Components

| Component | Description | Port |
|-----------|-------------|------|
| **Agent / SDK** | Node.js library to attach attestation headers to outbound API calls | - |
| **Attestation Service** | Central signing service (local Ed25519 or cloud KMS) | 3001 |
| **Policy Sync** | Syncs policies from Supabase to OPA | - |
| **API Backend** | REST API for events, policies, agents, vendors, remediations | 3000 |
| **OPA** | Open Policy Agent for runtime policy evaluation | 8181 |

## Quick Start

### Prerequisites

- Node.js 18+
- Docker & Docker Compose (recommended)
- Auth0 account
- Supabase project

### Installation

```bash
git clone https://github.com/maxzysparks/UATB.git
cd UATB
cp .env.example .env
# Edit .env with your credentials
npm install   # Uses npm workspaces
```

### Database Setup

1. Open your Supabase SQL Editor
2. Run `database/schema.sql`
3. Optionally run `database/seed.sql` for sample data
4. Or run `npm run db:setup` for guided instructions

### Run with Docker Compose (Recommended)

```bash
npm run docker:up
# or
docker compose up -d
```

Services:
- API: http://localhost:3000
- Attestation: http://localhost:3001
- OPA: http://localhost:8181

### Run Locally (Development)

```bash
# Terminal 1
npm run dev:attestation

# Terminal 2
npm run dev:api

# Terminal 3
npm run dev:policy-sync

# Terminal 4 (OPA)
docker run -p 8181:8181 openpolicyagent/opa:latest run --server
```

### Test the Agent SDK

```bash
cd agent
npm run example
```

## Project Structure

```
├── agent/                 # Node.js Agent SDK
├── api/                   # REST API backend
├── attestation-service/   # Signing service
├── policy-sync/           # OPA policy synchronizer
├── database/              # SQL schema & seed
├── docker-compose.yml
├── .env.example
├── .github/workflows/     # CI pipeline
└── README.md
```

## Configuration

See `.env.example` for all available environment variables.

Key variables:
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`
- `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`
- `SIGNER_MODE=local` (or `kms`)
- `ATTESTATION_SERVICE_URL`
- `ORG_ID` (use a valid UUID matching your Supabase org)

## API Endpoints

### Attestation Service (3001)
- `POST /v1/attest` — Sign attestation payload
- `GET /v1/public-key` — Get public key (local mode)
- `POST /v1/verify` — Verify attestation

### API Backend (3000)
- `POST /api/v1/events` — Ingest events
- `GET /api/v1/events` — Query events
- `GET /api/v1/events/stats/summary` — Statistics
- `GET/POST /api/v1/policies` — Manage policies
- `GET/POST /api/v1/agents` — Manage agents
- `GET/POST /api/v1/vendors` — Manage vendors
- `GET/POST /api/v1/remediations` — Manage remediations

## Production Readiness Roadmap

### Completed
- [x] Project structure & multi-service architecture
- [x] Database schema with RLS
- [x] Attestation service (local + KMS ready)
- [x] Node agent SDK with event buffering
- [x] OPA policy sync
- [x] REST API with validation
- [x] Docker Compose support
- [x] CI pipeline (syntax + compose config checks)
- [x] Non-root Docker users & healthchecks

### Planned
- [ ] Dashboard frontend (React)
- [ ] Redis-based rate limiting
- [ ] Message queue for reliable event processing
- [ ] OpenAPI/Swagger documentation
- [ ] Comprehensive test suite
- [ ] Production KMS configuration
- [ ] Monitoring & alerting
- [ ] Full Auth0 JWT validation

## Security Notes

- Local signer generates ephemeral keys unless `SIGNING_KEY_SEED` is set
- Agent authentication is currently basic bearer token (enhance for production with proper secret validation against DB)
- Enable proper Auth0 JWT validation for user endpoints (see `api/src/middleware/auth.js`)
- Use cloud KMS in production
- Tighten RLS policies beyond MVP
- Never commit `.env` or real secrets

## Development

```bash
# Install all workspace dependencies
npm install

# Run individual services in watch mode
npm run dev:api
npm run dev:attestation
npm run dev:policy-sync
```

## License

MIT — see [LICENSE](LICENSE)
