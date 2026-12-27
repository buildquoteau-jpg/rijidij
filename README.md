# Southwest Story 🌿
### Personal Property Websites for Southwest WA Acreage Owners

---

## What Is This?

Southwest Story builds beautiful, personal websites for people who own rural acreage in the Southwest of Western Australia. Think 3-10 acres with an orchard, a bore, a veggie patch, and a story worth keeping.

Each website captures the life of a property - its stories, its land, its water, its wildlife - and makes it easy for the owner to keep it updated themselves, forever.

---

## Privacy First

Southwest Story sites are **private by default**. This means:

- Search engines (Google, Bing etc) are blocked from indexing the site via `robots.txt` and `noindex` meta tags
- Individual pages can be set to **Public** or **Private**
- The whole site can be password protected
- Owners choose to share - nothing is exposed without their knowledge

**Important advice for customers:**
- Do not photograph unapproved structures
- Keep the Maps page private (default)
- The site is not linked from anywhere public
- Share the password only with people you trust

To allow search engine indexing, set `noIndex: false` in `config.ts`. This should only be done at the owner's explicit request.

---

## The Business Model

**One-time build fee: $500 AUD**

Includes:
- 1 hour onsite visit (cuppa tea, property walk, story gathering)
- Account setup together with the owner on their phone
- 9 hours of build and customisation
- Fully personalised website with the owner's colours, photos and content
- Private `/owner-readme` page with all account credentials
- Handover of all accounts — owner keeps everything

**Optional add-ons:**
- Drone footage package (by Geoff): $150
- Hand-drawn illustrated property map (print + web): $100

**Ongoing costs to the owner: ~$15/year** (domain name only - hosting is free)

---

## The Tech Stack

| Service             | Purpose                           | Cost                        |
|---------------------|-----------------------------------|-----------------------------|
| GitHub              | Code repository                   | Free                        |
| Cloudflare Workers  | Hosting & API (via `vinext`)      | Free (100k req/day)         |
| Cloudflare D1       | SQLite database & owner auth      | Free (5 GB, never pauses)   |
| Cloudflare R2       | Photo & map storage               | Free (10 GB/mo, $0 egress)  |
| Cloudflare Registrar| Domain name                       | ~$15/year (at-cost)         |

---

## How Each Site Is Built

### The Cloning Workflow

Every Southwest Story site is built from this same template repo. To create a new customer site:

1. Fork this repo and rename it to the customer's property name (eg. `hillside-farm`)
2. Update `theme.ts` and `app/globals.css` with their 3 brand colours & fonts
3. Update `config.ts` with their property name, lat/long, contact email and page settings
4. Update worker, D1, and R2 names in `cloudflare.config.ts`
5. Create their D1 database and R2 bucket in Cloudflare (`cf d1 create`, `cf r2 buckets create`)
6. Run the D1 migration (`migrations/0001_init.sql`) and provision their owner login (`npm run create-owner`)
7. Set `SESSION_SECRET` and deploy to their Cloudflare account (`npm run deploy:vinext`)
8. Connect their custom domain in Cloudflare Workers
9. Populate the `/owner-readme` page with all credentials and hand over — done

### Files to Change Per Customer
```
theme.ts              <- 3 hex colour codes and Google Fonts
app/globals.css       <- matching @theme colour tokens
config.ts             <- property name, lat/long, owner email, privacy, page visibility
cloudflare.config.ts  <- Worker name, D1 database name/ID, R2 bucket name
```

That is it. Everything else is template.

---

## Colour System

Each site has exactly 3 brand colours defined in `theme.ts` (and mirrored in `app/globals.css` `@theme inline`):
```js
const theme = {
  primary:   '#2D5A27',  // main brand colour - nav, headings, buttons
  secondary: '#8B6914',  // accent colour - highlights, borders, labels
  accent:    '#C4472A',  // pop colour - icons, hover states, alerts
  light:     '#F9F6F0',  // warm off-white - page backgrounds (template)
  dark:      '#1C1C1A',  // near black - body text (template)
}
```

Ask the customer for 3 colours they love - or pick from their surroundings (sky, soil, foliage, bark, stone).

---

## Site Structure
```
/               <- Home (property name, banner, location, page tiles)
/gallery        <- Photo gallery with upload (public & private in R2)
/our-story      <- Family and property history
/orchard        <- What blooms when, jobs by season, harvest records
/water          <- Bore data, tank levels, rainfall log
/wildlife       <- Sightings log, bird list, pest species
/maps           <- Irrigation maps, property maps (private by default)
/calendar       <- Visitors, firebreaks, rates, reminders (private)
/the-area       <- Local knowledge, landmarks, things to do (optional)
/owner-readme   <- Private: credentials and handover notes
```

### Page Privacy

Each page can be set to Public or Private in `config.ts`. Private pages (such as Maps, Calendar, and Owner Notes) and private photos are gated behind owner authentication enforced on the Cloudflare Worker server.

---

## The Edit Sidebar

Every page has a small lock icon in the corner. Owners click it, enter their email and password, and a sidebar slides out with:

- Edit fields for that page's content
- Photo and map upload straight to Cloudflare R2
- In-app password change
- Save button

No CMS. No admin dashboard. No separate URL to remember. Edit the page you are on, right where you are.

---

## Account Setup (Do This With The Customer Onsite)

Walk through this checklist together over the cuppa:

- [ ] Create a Gmail account on their phone: `[propertyname]@gmail.com`
- [ ] Write the Gmail password somewhere safe
- [ ] Create a GitHub account with that Gmail
- [ ] Create a Cloudflare account with that Gmail (add a card on file to activate R2's 10 GB free tier & domain registration)
- [ ] Write all logins in the `/owner-readme` page before handover

All accounts are created on the customer's phone with their phone number. These accounts belong to them from day one.

---

## The Owner Notes Page

This private page lives inside the website and contains everything the owner (or a future engineer) needs:

- Gmail address and hint
- GitHub repo URL
- Cloudflare dashboard link, Worker name, D1 database name, and R2 bucket name
- Domain registrar login details
- Site login password hint
- Notes about the setup
- Southwest Story contact details for support

---

## The Data Layer (Future)

Once enough properties are running, owners can opt in to sharing anonymous land data with local councils or NRM groups:

- Bore water levels by season
- Rainfall records
- Wildlife sightings (especially threatened species like Red-tailed Black Cockatoo)
- Orchard flowering times
- Pest species presence

Data is anonymised to region level - never tied to a specific address. Councils may eventually offer a rebate or incentive for participation.

---

## Adding New Pages

To add an optional page (eg. Chooks, Bees, Veggie Patch):

1. Copy an existing page component as a template
2. Add the route to `config.ts` with `enabled: true/false`
3. The home page tiles automatically show and hide based on config

---

## Contact

Built by Southwest Story, Dunsborough WA.
For enquiries or to commission a site, get in touch.

---

*This template repo is proprietary. Please do not redistribute.*
