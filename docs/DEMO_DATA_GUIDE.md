# Crescent — Demo Data Guide (IT Support & Electrical Services)

This guide describes the repeatable local/staging demo dataset seeded by [backend/prisma/seed-demo.ts](../backend/prisma/seed-demo.ts) for manual end-to-end testing of Crescent across **Customer**, **Provider**, **Staff**, and **Admin** roles.

> **Environment Warning:** `seed-demo.ts` refuses to run when `NODE_ENV=production`. Demo accounts use the reserved `.test` domain and local-only credentials. Never use demo credentials in production.

---

## 1. How to Seed, Rerun & Clean Up

### First-Time or Idempotent Rerun
```bash
# Against local dev PostgreSQL (127.0.0.1:5433)
npm run db:seed:demo

# Against isolated staging PostgreSQL (example: 127.0.0.1:5434 or 5435)
DATABASE_URL="postgresql://<user>:<password>@127.0.0.1:5434/crescent_staging?schema=public" npm run db:seed:demo
```

Running `npm run db:seed:demo` multiple times is safe and idempotent—it upserts by unique `email`, `slug`, and composite keys without duplicating records or deleting existing user data.

### Remove Only Demo Records
```bash
npx tsx backend/prisma/seed-demo.ts --cleanup
```
This removes only `@crescent.test` users/staff/addresses/subscriptions and `demo-*` services.

---

## 2. Demo Login Credentials (Local / Staging Only)

Default password for all demo accounts (configurable via `DEMO_SEED_PASSWORD`): **`DemoPass123!`**

### Demo Admin (1)
| Email | Role |
|---|---|
| `demo.admin@crescent.test` | `ADMIN` |

### Demo Providers (10)
All providers are verified (`isVerifiedProvider=true`), hold an active `Demo Partner Pro` subscription (`maxServices: 50`), and have working hours `09:00–20:00` (Mon–Fri) and `09:30–18:30` (Sat).

| Business Name | Email | Assignment / Travel Mode | PIN Coverage |
|---|---|---|---|
| Mumbai IT Solutions | `demo.provider.mumbai-it@crescent.test` | `AUTOMATIC` / `DISTANCE_BASED` | 400053, 400058, 400059, 400060, 400062, 400063, 400069, 400093, 400102 |
| Andheri Computer Care | `demo.provider.andheri-care@crescent.test` | `MANUAL` / `FIXED` | 400053, 400058, 400059, 400060, 400069, 400093, 400102 |
| Western Tech Support | `demo.provider.western-tech@crescent.test` | `AUTOMATIC` / `FIXED` | 400053, 400060, 400062, 400063, 400064, 400090, 400102, 400104 |
| Goregaon IT Services | `demo.provider.goregaon-it@crescent.test` | `MANUAL` / `DISTANCE_BASED` | 400062, 400063, 400064, 400065, 400097, 400104 |
| Malad Computer & Network Care | `demo.provider.malad-net@crescent.test` | `AUTOMATIC` / `FIXED` | 400064, 400067, 400090, 400095, 400097, 400101 |
| Kandivali IT Maintenance | `demo.provider.kandivali-it@crescent.test` | `MANUAL` / `FIXED` | 400066, 400067, 400091, 400092, 400097, 400101, 400103 |
| Borivali Technical Services | `demo.provider.borivali-tech@crescent.test` | `AUTOMATIC` / `DISTANCE_BASED` | 400066, 400067, 400091, 400092, 400101, 400103 |
| Mumbai Electrical Solutions | `demo.provider.mumbai-elec@crescent.test` | `AUTOMATIC` / `DISTANCE_BASED` | 400053, 400058, 400059, 400060, 400062, 400063, 400064, 400069, 400093, 400102 |
| Western Line Electrical Services | `demo.provider.western-elec@crescent.test` | `MANUAL` / `FIXED` | 400062, 400063, 400064, 400065, 400066, 400067, 400090, 400091, 400092, 400095, 400097, 400101, 400103, 400104 |
| Reliable Home Electricians | `demo.provider.reliable-elec@crescent.test` | `AUTOMATIC` / `FIXED` | 400053, 400058, 400060, 400062, 400064, 400066, 400067, 400090, 400092, 400102, 400104 |

### Demo Staff (20)
Each provider has 2 active staff members (`demo.staff.1@crescent.test` through `demo.staff.20@crescent.test`) with a mix of `REGULAR` and `FREELANCER` staff types and approved `StaffSkill` assignments matching their provider's services.

### Demo Customers (5)
| Email | Primary Locality | Saved PIN Code(s) |
|---|---|---|
| `demo.customer.andheri@crescent.test` | Andheri West / Andheri East | `400053`, `400069` |
| `demo.customer.goregaon@crescent.test` | Goregaon East | `400063` |
| `demo.customer.malad@crescent.test` | Malad West | `400064` |
| `demo.customer.kandivali@crescent.test` | Kandivali East | `400101` |
| `demo.customer.borivali@crescent.test` | Borivali West | `400092` |

---

## 3. Service Categories & Delivery Distribution (110 Services)

- **Categories:**
  1. `IT Support & Computer Services` (`it-support`) — **66 services**
  2. `Electrical Services` (`electrical`, reused existing category) — **44 services**
- **Delivery Breakdown:**
  - **ONSITE:** **83 services** (hardware repair, LAN/CCTV, electrical installation/repair/inspection)
  - **REMOTE:** **27 services** (Windows/software support, remote desktop, email/driver setup, remote server/network checks, IT consultation)
  - **Total:** **110 distinct services**

---

## 4. Verified Mumbai PIN-Code Dataset (21 PIN Codes)

| PIN Code | Locality | City | State | Source | Status |
|---|---|---|---|---|---|
| `400053` | Andheri West / Oshiwara | Mumbai | Maharashtra | India Post (Andheri H.O) | Verified |
| `400058` | Andheri West (D.N. Nagar / Azad Nagar) | Mumbai | Maharashtra | India Post | Verified |
| `400059` | J.B. Nagar / Marol | Mumbai | Maharashtra | India Post | Verified |
| `400060` | Jogeshwari East | Mumbai | Maharashtra | India Post | Verified |
| `400062` | Goregaon West | Mumbai | Maharashtra | India Post | Verified |
| `400063` | Goregaon East | Mumbai | Maharashtra | India Post | Verified |
| `400064` | Malad West | Mumbai | Maharashtra | India Post | Verified |
| `400065` | Aarey Colony | Mumbai | Maharashtra | India Post | Verified |
| `400066` | Borivali East | Mumbai | Maharashtra | India Post | Verified |
| `400067` | Kandivali West / Charkop | Mumbai | Maharashtra | India Post | Verified |
| `400069` | Andheri East | Mumbai | Maharashtra | India Post | Verified |
| `400090` | Bangur Nagar (Malad West) | Mumbai | Maharashtra | India Post | Verified |
| `400091` | Borivali (Borivali H.O) | Mumbai | Maharashtra | India Post | Verified |
| `400092` | Borivali West | Mumbai | Maharashtra | India Post | Verified |
| `400093` | Chakala MIDC (Andheri East) | Mumbai | Maharashtra | India Post | Verified |
| `400095` | Malad West (Kharodi) | Mumbai | Maharashtra | India Post | Verified |
| `400097` | Malad East | Mumbai | Maharashtra | India Post | Verified |
| `400101` | Kandivali East | Mumbai | Maharashtra | India Post | Verified |
| `400102` | Jogeshwari West / Oshiwara | Mumbai | Maharashtra | India Post | Verified |
| `400103` | IC Colony / Mandapeshwar | Mumbai | Maharashtra | India Post | Verified |
| `400104` | Goregaon West (Motilal Nagar) | Mumbai | Maharashtra | India Post | Verified |
