# DataShield

Unified DPDP Act Compliance Platform for Indian organizations.

## Stack
- Frontend: React 18 + Tailwind CSS + Recharts + React Flow
- Backend: Node.js + Express + MongoDB/Mongoose
- Auth: JWT + refresh tokens + role-based access
- AI: Anthropic Claude API integration in backend service layer

## Monorepo Structure
- `client` - React app
- `server` - Express API
- `shared` - shared constants/types

## Quick Start
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure env files:
   - `server/.env`
   - `client/.env`
3. Seed database:
   ```bash
   npm run seed
   ```
4. Run app:
   ```bash
   npm run dev
   ```

## Default Seed Users
- admin@datashield.in / Admin@123
- officer@datashield.in / Officer@123
- user@datashield.in / User@123
