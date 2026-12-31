# Crescent — Demo Data Guide (Crescent Technoserve)

This guide describes the repeatable local/staging dataset seeded by [backend/prisma/seed-demo.ts](../backend/prisma/seed-demo.ts) for manual end-to-end testing of Crescent across **Customer**, **Provider**, **Staff**, and **Admin** roles.

> **Environment Warning:** `seed-demo.ts` refuses to run when `NODE_ENV=production`. Accounts use the reserved `.test` domain and local-only credentials. Never use test credentials in production.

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

### Remove Only Seeded Test Records
```bash
npx tsx backend/prisma/seed-demo.ts --cleanup
```

---

## 2. Short Testing Login Credentials (Local / Staging Only)

Password for all accounts below: **`Pass123!`** (configurable via `DEMO_SEED_PASSWORD`).

### Provider (1)
| Business Name | Email | Assignment / Travel Mode | PIN Coverage |
|---|---|---|---|
| **Crescent Technoserve** | `provider@crescent.test` | `AUTOMATIC` / `DISTANCE_BASED` | All 21 verified Mumbai PIN codes (`400053`–`400104`) |

### Customers (5)
| Email | Locality | Saved PIN Code(s) |
|---|---|---|
| `c1@crescent.test` | Andheri West / Andheri East | `400053`, `400069` |
| `c2@crescent.test` | Goregaon East | `400063` |
| `c3@crescent.test` | Malad West | `400064` |
| `c4@crescent.test` | Kandivali East | `400101` |
| `c5@crescent.test` | Borivali West | `400092` |

### Staff under Crescent Technoserve (6)
| Email | Name | Type | Role |
|---|---|---|---|
| `s1@crescent.test` | Aarav Kulkarni | `REGULAR` | Senior IT & Laptop Engineer |
| `s2@crescent.test` | Neha Sawant | `FREELANCER` | Software & Network Specialist |
| `s3@crescent.test` | Siddharth Nair | `REGULAR` | Printer, CCTV & Server Tech |
| `s4@crescent.test` | Manoj Tawde | `REGULAR` | Senior Licensed Electrician |
| `s5@crescent.test` | Vinayak Rane | `REGULAR` | Lighting & Fan Specialist |
| `s6@crescent.test` | Tejas Mhatre | `FREELANCER` | Field Electrical Technician |

### Admin (1)
| Email | Role |
|---|---|
| `admin@crescent.test` | `ADMIN` |

---

## 3. Service Categories & Delivery Distribution (110 Services)

- **Categories:**
  1. `IT Support & Computer Services` (`it-support`) — **66 services**
  2. `Electrical Services` (`electrical`) — **44 services**
- **Delivery Breakdown:**
  - **ONSITE:** **83 services**
  - **REMOTE:** **27 services**
  - **Total:** **110 distinct services** (all owned by **Crescent Technoserve**)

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
