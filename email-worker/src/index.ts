import PostalMime from 'postal-mime';

export interface Env {
  VAULT_INGEST_URL: string;
  ALLOWED_SENDERS: string;
  VAULT_INGEST_TOKEN: string;
}

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB (matches /api/vault/ingest)
const MIN_INLINE_IMAGE_BYTES = 8 * 1024; // Ignore tiny 1-8 KB email signature logos

function parseAllowedSenders(raw: string | undefined): Set<string> {
  return new Set(
    (raw || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

function cleanSnippet(text: string | undefined, maxLen = 600): string {
  if (!text) return '';
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLen);
}

function toArrayBuffer(content: Uint8Array | ArrayBuffer | string): ArrayBuffer {
  if (typeof content === 'string') {
    const bytes = new TextEncoder().encode(content);
    const out = new Uint8Array(new ArrayBuffer(bytes.byteLength));
    out.set(bytes);
    return out.buffer;
  }
  if (content instanceof Uint8Array) {
    const out = new Uint8Array(new ArrayBuffer(content.byteLength));
    out.set(content);
    return out.buffer;
  }
  return content;
}

const worker: ExportedHandler<Env> = {
  async fetch(): Promise<Response> {
    return new Response('Property Email-to-Vault Worker is active.', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  },

  async email(message, env): Promise<void> {
    const sender = (message.from || '').trim().toLowerCase();
    const allowed = parseAllowedSenders(env.ALLOWED_SENDERS);

    if (allowed.size > 0 && !allowed.has(sender)) {
      console.warn(JSON.stringify({ event: 'email_vault.rejected', sender, to: message.to }));
      message.setReject('Sender not authorized for this property vault.');
      return;
    }

    if (!env.VAULT_INGEST_URL || !env.VAULT_INGEST_TOKEN) {
      console.error(JSON.stringify({ event: 'email_vault.misconfigured' }));
      message.setReject('Vault ingest endpoint is not configured.');
      return;
    }

    // Buffer message.raw once (stream is single-use)
    const rawBuffer = await new Response(message.raw).arrayBuffer();
    const parsed = await PostalMime.parse(rawBuffer);

    const subject = (parsed.subject || message.headers.get('subject') || 'Forwarded Email')
      .replace(/^(?:(?:fw|fwd|re):\s*)+/i, '')
      .trim();
    const bodyText = cleanSnippet(parsed.text);
    const baseNote = [subject, bodyText].filter(Boolean).join('\n\n').slice(0, 1200);

    // Filter meaningful attachments (PDFs, images, audio, docs; skip tiny inline signature icons)
    const usableAttachments = (parsed.attachments || []).filter((att) => {
      const buf = toArrayBuffer(att.content);
      if (buf.byteLength === 0 || buf.byteLength > MAX_ATTACHMENT_BYTES) return false;
      const mime = (att.mimeType || '').toLowerCase();
      if (att.disposition === 'inline' && mime.startsWith('image/') && buf.byteLength < MIN_INLINE_IMAGE_BYTES) {
        return false;
      }
      return true;
    });

    if (usableAttachments.length > 0) {
      for (const att of usableAttachments) {
        const mime = att.mimeType || 'application/octet-stream';
        const filename = att.filename || `${subject.replace(/[^a-z0-9._-]+/gi, '_') || 'attachment'}.bin`;
        const buf = toArrayBuffer(att.content);

        const form = new FormData();
        form.append('file', new Blob([buf], { type: mime }), filename);
        if (baseNote) {
          form.append('text', baseNote);
        }

        const res = await fetch(env.VAULT_INGEST_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.VAULT_INGEST_TOKEN}`,
          },
          body: form,
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          console.error(
            JSON.stringify({
              event: 'email_vault.upload_failed',
              status: res.status,
              filename,
              detail: errText.slice(0, 200),
            }),
          );
          throw new Error(`Vault ingest failed (${res.status}) for ${filename}`);
        }

        console.log(JSON.stringify({ event: 'email_vault.uploaded', filename, mime, sender }));
      }
      return;
    }

    // No attachments — file the email subject & body as a private Vault note
    const noteRes = await fetch(env.VAULT_INGEST_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.VAULT_INGEST_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: baseNote || `Forwarded email from ${sender}` }),
    });

    if (!noteRes.ok) {
      const errText = await noteRes.text().catch(() => '');
      console.error(
        JSON.stringify({
          event: 'email_vault.note_failed',
          status: noteRes.status,
          detail: errText.slice(0, 200),
        }),
      );
      throw new Error(`Vault note ingest failed (${noteRes.status})`);
    }

    console.log(JSON.stringify({ event: 'email_vault.note_saved', subject, sender }));
  },
};

export default worker;
