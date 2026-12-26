# New Customer Setup Checklist
# 📋 Follow this every time you clone the repo for a new customer

## 1. Clone the repo
- Fork this repo on GitHub
- Rename it to the customer's property name (eg. `hillside-farm`)
- Clone locally and run `npm install`

## 2. Update customer files
- [ ] `theme.ts` & `app/globals.css` — update 3 brand colours and Google Fonts
- [ ] `config.ts` — update property name, tagline, lat/long, email, page visibility
- [ ] `cloudflare.config.ts` — update `worker.name`, D1 database `name`/`id`, and R2 bucket `name`

## 3. Local development (optional before deploy)
```bash
cp .dev.vars.example .dev.vars
# Put a random 64-char hex value in .dev.vars for SESSION_SECRET (e.g. openssl rand -hex 32)

npm run db:migrate:local
npm run create-owner -- --email owner@email.com --password "temporary-password" --local
npm run dev:vinext
```

## 4. Provision Cloudflare resources (in the customer's Cloudflare account)
```bash
npx cf auth login

# Create D1 database (note the returned database uuid and add it to cloudflare.config.ts)
npx cf d1 create --name <property>-db

# Apply schema migration to remote D1
npx cf d1 migrations apply <DATABASE_ID>

# Create R2 bucket for photos & maps (requires R2 activated in Cloudflare dashboard)
npx cf r2 buckets create <property>-photos

# Create the initial owner login in remote D1
npm run create-owner -- --email <owner-email> --password "<initial-password>" --remote --db <DATABASE_ID>
```

## 5. Set secret & deploy to Cloudflare Workers
```bash
# Dry-run check first
npx @vinext/cloudflare deploy --dry-run

# Set SESSION_SECRET on the Worker (generate with: openssl rand -hex 32)
npx wrangler secret put SESSION_SECRET --name <property>

# Optional: Set GEMINI_API_KEY to enable Specialist Farm Agents & Vision OCR on quotes/manuals
npx wrangler secret put GEMINI_API_KEY --name <property>

# Deploy
npm run deploy:vinext
```

## 6. Domain
- [ ] Customer registers domain (Cloudflare Registrar recommended — wholesale cost, one account)
- [ ] Attach the custom domain to the Worker under **Workers & Pages → `<property>` → Settings → Domains & Routes**

## 7. Populate content
- [ ] Add initial bore readings from owner's records
- [ ] Add orchard tree list
- [ ] Add property history timeline
- [ ] Upload hero banner, gallery photos, and private maps
- [ ] Fill in Owner Notes page (`app/owner-readme/page.tsx`) with all account details

## 8. Handover
- [ ] Show owner the lock icon and edit sidebar
- [ ] Walk them through adding a bore reading
- [ ] Walk them through uploading a photo
- [ ] Ask them to change their password in the edit sidebar
- [ ] You are done!
