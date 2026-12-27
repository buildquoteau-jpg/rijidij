# Email-to-Vault Worker (`vault@your-domain`)

Forward any email with PDFs or photos (like a Certificate of Title, tank quote, or pump invoice) straight to `vault@your-domain` and this tiny Cloudflare Email Worker files every attachment privately into your Owner Vault.

## Security
- **Sender Allowlist (`ALLOWED_SENDERS`):** Only emails sent from approved owner email address(es) are accepted; all other senders are rejected at SMTP time so spam never enters your Vault.
- **Encrypted Bearer Token (`VAULT_INGEST_TOKEN`):** Stored as a Cloudflare Worker Secret (never in Git) and verified against a SHA-256 hash in your `vault_tokens` D1 table (revocable anytime from `/vault → 📱 Phone & Email Share`).

## Deploy for a New Property
1. In your live site's `/vault → 📱 Phone & Email Share`, click **+ Create Share Token** (label it `Email-to-Vault Worker`).
2. Update `name`, `VAULT_INGEST_URL`, and `ALLOWED_SENDERS` in `email-worker/wrangler.jsonc`.
3. Deploy and set the secret:
   ```bash
   cd email-worker
   npm install
   npx wrangler deploy
   npx wrangler secret put VAULT_INGEST_TOKEN
   ```
4. In Cloudflare Dashboard → **Email → Email Routing → Routing rules**, create a custom address `vault@your-domain` with action **Send to a Worker** → select your email worker.
