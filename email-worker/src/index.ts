import PostalMime from 'postal-mime';

export interface Env {
  VAULT_INGEST_URL: string;
  ALLOWED_SENDERS: string;
  VAULT_INGEST_TOKEN: string;
}

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB (matches /api/vault/ingest)
const MIN_INLINE_IMAGE_BYTES = 30 * 1024; // Ignore email signature / header / footer logos

function parseAllowedSenders(raw: string | undefined): Set<string> {
  return new Set(
    (raw || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

function cleanEmailSubject(raw: string | undefined): string {
  return (raw || 'Forwarded Email')
    .replace(/^(?:(?:fw|fwd|re):\s*)+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/**
 * Strips Gmail/Apple/Outlook forwarded header blocks, [image: ...] placeholders,
 * tracking URLs, and "View online" boilerplate while extracting a clean sender & date prefix.
 */
function summarizeForwardedBody(rawText: string | undefined, subject: string): string {
  if (!rawText) return '';
  let text = rawText.replace(/\r\n/g, '\n').replace(/\u202f|\u00a0/g, ' ');

  // Extract original sender & date from forwarded headers before removing them
  let origFrom = '';
  let origDate = '';
  const fromMatch = text.match(/^From:\s*([^<\n]+?)(?:\s*<[^>]+>)?\s*$/im);
  if (fromMatch?.[1]) {
    origFrom = fromMatch[1].replace(/["']/g, '').trim();
  }
  const dateMatch = text.match(/^Date:\s*(?:[A-Za-z]+,\s*)?(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/im);
  if (dateMatch?.[1]) {
    origDate = dateMatch[1].trim();
  }

  // Remove forwarded header banners and From/Date/Subject/To/Cc header lines
  text = text
    .replace(/-{3,}\s*Forwarded message\s*-{3,}/gi, '')
    .replace(/^Begin forwarded message:\s*$/gim, '')
    .replace(/^(?:From|Sent|Date|Subject|To|Cc|Reply-To):.*$/gim, '');

  // Remove [image: ...] (even when wrapped across lines) and URLs
  text = text
    .replace(/\[image:[\s\S]*?\]/gi, ' ')
    .replace(/<https?:\/\/[^>\s]+>/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/mailto:\S+/gi, ' ');

  // Remove common marketing email header/footer noise
  text = text
    .replace(/Can['’]t view this email\??\s*(?:View online|View in browser)?\.?/gi, ' ')
    .replace(/View (?:this email )?(?:online|in (?:your )?browser)\.?/gi, ' ')
    .replace(/\*+/g, '');

  // Collapse whitespace & punctuation artifacts
  const cleanedLines = text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 1 && !/^[.\-_|•]+$/.test(line));

  let bodySnippet = cleanedLines.join(' ').replace(/\s+/g, ' ').trim();

  // Avoid duplicating the subject verbatim at the start of the summary
  if (subject && bodySnippet.toLowerCase().startsWith(subject.toLowerCase())) {
    bodySnippet = bodySnippet.slice(subject.length).replace(/^[\s\-–—:]+/, '').trim();
  }

  if (bodySnippet.length > 220) {
    bodySnippet = bodySnippet.slice(0, 217).replace(/\s+\S*$/, '') + '…';
  }

  const metaParts = [origFrom ? `From ${origFrom}` : '', origDate].filter(Boolean);
  const prefix = metaParts.length > 0 ? metaParts.join(' · ') : '';

  if (prefix && bodySnippet) return `${prefix} — ${bodySnippet}`;
  if (bodySnippet) return bodySnippet;
  if (prefix) return `${prefix} (forwarded via email)`;
  return '';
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

    const subject = cleanEmailSubject(parsed.subject || message.headers.get('subject') || undefined);
    const cleanSummary = summarizeForwardedBody(parsed.text, subject);

    // Filter meaningful attachments (PDFs, real photos, audio, docs; skip tiny inline logos/banners)
    const usableAttachments = (parsed.attachments || []).filter((att) => {
      const buf = toArrayBuffer(att.content);
      if (buf.byteLength === 0 || buf.byteLength > MAX_ATTACHMENT_BYTES) return false;
      const mime = (att.mimeType || '').toLowerCase();
      const lowerName = (att.filename || '').toLowerCase();
      if (mime.startsWith('image/')) {
        if (att.disposition === 'inline' && buf.byteLength < MIN_INLINE_IMAGE_BYTES) return false;
        if (att.contentId && buf.byteLength < MIN_INLINE_IMAGE_BYTES) return false;
        if (/^(?:image\d+|logo|icon|banner|footer|spacer|social)/i.test(lowerName) && buf.byteLength < 60 * 1024) {
          return false;
        }
      }
      return true;
    });

    if (usableAttachments.length > 0) {
      for (const att of usableAttachments) {
        const mime = att.mimeType || 'application/octet-stream';
        const filename = att.filename || `${subject.replace(/[^a-z0-9._-]+/gi, '_') || 'attachment'}.bin`;
        const buf = toArrayBuffer(att.content);

        // If multiple attachments, use clean filename for each card; otherwise use the clean email subject
        const cleanFilenameTitle = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        const itemTitle =
          usableAttachments.length > 1 && cleanFilenameTitle ? cleanFilenameTitle : subject;

        const form = new FormData();
        form.append('file', new Blob([buf], { type: mime }), filename);
        form.append('title', itemTitle);
        form.append('text', cleanSummary || itemTitle);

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

        console.log(JSON.stringify({ event: 'email_vault.uploaded', filename, itemTitle, mime, sender }));
      }
      return;
    }

    // No attachments — file the clean email subject & summary as a private Vault note
    const noteRes = await fetch(env.VAULT_INGEST_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.VAULT_INGEST_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: subject,
        text: cleanSummary || `Forwarded email: ${subject}`,
      }),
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
