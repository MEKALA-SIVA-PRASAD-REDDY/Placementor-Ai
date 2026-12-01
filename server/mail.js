import nodemailer from 'nodemailer';

function cleanEnv(name) {
  let val = (process.env[name] || '').trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (!val || val === `MY_${name}`) return '';
  return val;
}

function normalizeSmtpUser(rawUser) {
  const match = rawUser.match(/<([^>]+)>/);
  return (match ? match[1] : rawUser).trim();
}

function resolveSmtpUser() {
  const rawUser = normalizeSmtpUser(cleanEnv('SMTP_USER'));
  if (rawUser.includes('@')) return rawUser;
  const fromCandidate = normalizeSmtpUser(cleanEnv('SMTP_FROM_EMAIL'));
  if (fromCandidate.includes('@')) return fromCandidate;
  return rawUser;
}

export function isSmtpConfigured() {
  return Boolean(resolveSmtpUser() && cleanEnv('SMTP_PASS'));
}

export function isResendConfigured() {
  const apiKey = cleanEnv('RESEND_API_KEY');
  const fromEmail = cleanEnv('RESEND_FROM_EMAIL');
  return Boolean(apiKey && fromEmail && fromEmail.includes('@'));
}

export function getMailConfigSummary() {
  const rawUser = resolveSmtpUser();
  const rawFrom = normalizeSmtpUser(cleanEnv('SMTP_FROM_EMAIL'));
  const pass = cleanEnv('SMTP_PASS').replace(/\s+/g, '');
  const host = cleanEnv('SMTP_HOST') || 'smtp.gmail.com';
  const port = Number(cleanEnv('SMTP_PORT')) || 465;
  const maskedUser = rawUser
    ? rawUser.replace(/^(.).*(@.*)$/, '$1***$2')
    : '';
  const maskedFrom = rawFrom
    ? rawFrom.replace(/^(.).*(@.*)$/, '$1***$2')
    : '';
  return {
    smtpConfigured: isSmtpConfigured(),
    resendConfigured: isResendConfigured(),
    host,
    port,
    userMasked: maskedUser,
    fromMasked: maskedFrom,
    passLength: pass.length,
  };
}

export async function sendBatchEmails(emails) {
  if (isSmtpConfigured()) {
    const user = resolveSmtpUser();
    if (!user.includes('@')) {
      const err = new Error(
        `Invalid SMTP_USER ("${user}"): set SMTP_USER to your full Gmail address (for example, sshiva98054@gmail.com), not a name or label.`,
      );
      err.status = 503;
      throw err;
    }
    const pass = cleanEnv('SMTP_PASS').replace(/\s+/g, '');
    const host = cleanEnv('SMTP_HOST') || 'smtp.gmail.com';
    const port = Number(cleanEnv('SMTP_PORT')) || 465;
    const from = cleanEnv('SMTP_FROM_EMAIL') || `PlaceMentor TPO <${user}>`;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    let sent = 0;
    let lastError = null;
    for (const item of emails) {
      try {
        await transporter.sendMail({
          from,
          to: item.to,
          subject: item.subject,
          text: item.text,
        });
        sent += 1;
      } catch (err) {
        lastError = err;
      }
    }

    if (sent === 0 && lastError) {
      const err = new Error(`SMTP delivery failed: ${lastError.message}`);
      err.status = 502;
      throw err;
    }

    return { sent, recipients: emails.length, provider: 'smtp' };
  }

  if (isResendConfigured()) {
    const apiKey = cleanEnv('RESEND_API_KEY');
    const fromEmail = cleanEnv('RESEND_FROM_EMAIL');
    const payloadEmails = emails.map((item) => ({
      from: fromEmail,
      to: [item.to],
      subject: item.subject,
      text: item.text,
    }));

    const response = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payloadEmails),
    });

    if (!response.ok) {
      let reason = '';
      try {
        const errPayload = await response.json();
        reason = errPayload?.message || '';
      } catch {
        // Ignore non-JSON error body.
      }
      const err = new Error(
        reason
          ? `Resend rejected the email batch (HTTP ${response.status}): ${reason}`
          : `Resend rejected the email batch (HTTP ${response.status}).`,
      );
      err.status = 502;
      throw err;
    }

    const payload = await response.json();
    const sent = Array.isArray(payload.data)
      ? payload.data.filter((item) => item && !item.error).length
      : 0;
    return { sent, recipients: emails.length, provider: 'resend' };
  }

  const err = new Error(
    'Mail is not configured: set SMTP_USER/SMTP_PASS (e.g. Gmail App Password) or RESEND_API_KEY/RESEND_FROM_EMAIL.',
  );
  err.status = 503;
  throw err;
}
