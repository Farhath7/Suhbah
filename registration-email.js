function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function createConfirmationSender(env = process.env, transport) {
  const user = env.GMAIL_USER || 'suhbahconnects@gmail.com';
  const password = String(env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '');
  if (!password && !transport) return null;
  const mailer = transport || require('nodemailer').createTransport({
    service: 'gmail',
    auth: { user, pass: password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  return async (registration, event, reminder) => {
    const waitlist = registration.registrationStatus === 'Waitlist';
    const eventNumber = String(event.number || '').replace(/^(Suhbah)\s*#\s*/i, '$1 ');
    const eventName = `${eventNumber}: ${event.theme}`;
    const reminderCopy = reminder === 'day-before' ? {
      subject: 'One more sleep! Suhbah is tomorrow',
      heading: 'Tomorrow, we gather.',
      opening: 'Suhbah is tomorrow! A little pause from the everyday rush. Time with the Quran. Conversations that stay with you. And good company to share it all with.',
      welcome: 'We’re so glad you’ll be joining us. Bring your curiosity, a notebook if you like, and yourself — just as you are.',
      closing: 'Save the details below and plan your journey. We can’t wait to welcome you, in sha Allah!',
    } : {
      subject: 'Today’s the day! See you at Suhbah',
      heading: 'Today’s the day!',
      opening: 'Suhbah is today! Your everyday to-do list can wait a little — there’s space today for Quranic reflection, fresh perspectives, and meaningful company.',
      welcome: 'We’re looking forward to seeing you. Come with your questions, your reflections, and an open heart.',
      closing: 'Check the time and venue below, and give yourself a little time to settle in before we begin. See you soon, in sha Allah!',
    };
    const heading = reminder ? reminderCopy.heading : (waitlist ? 'You’re on the waitlist' : 'Your registration is confirmed');
    const reminderParagraphs = [reminderCopy.opening, ...(waitlist
      ? ['You are still on the waitlist. Please attend only if the team confirms your spot. Keep an eye on your inbox — we’ll contact you if a spot opens.']
      : [reminderCopy.welcome, reminderCopy.closing])];
    const introduction = reminder
      ? reminderParagraphs.join('\n\n')
      : (waitlist ? `You are on the waitlist for ${eventName}. We will contact you if a spot opens.` : `Your spot is reserved for ${eventName}.`);
    let groupLink = '';
    try {
      const url = new URL(event.communityGroupLink);
      if (['https:', 'http:'].includes(url.protocol)) groupLink = url.href;
    } catch {}
    let mapUrl = event.location && !/to be (announced|decided)/i.test(event.location) ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}` : '';
    try {
      const exact = new URL(event.mapUrl);
      if (['https:', 'http:'].includes(exact.protocol)) mapUrl = exact.href;
    } catch {}
    const text = [
      `Assalamu alaikum ${registration.name},`,
      '',
      introduction,
      '',
      `Date: ${event.date || 'Date to be announced soon'}`,
      `Time: ${event.time}`,
      `Location: ${event.location}`,
      ...(mapUrl ? [`Google Maps: ${mapUrl}`] : []),
      ...(groupLink ? ['', `Join this Suhbah's WhatsApp group for updates and reminders: ${groupLink}`, 'Open the invite and tap Join in WhatsApp.'] : []),
      '',
      'Questions? Reply to this email.',
      '',
      'The Suhbah team',
    ].join('\n');
    const colors = reminder
      ? { background: '#f5f0e6', ink: '#23394b', paper: '#fffdf8', border: '#e1d8c6', details: '#eaf1f5', link: '#173957', button: '#d9b86c', buttonText: '#173957', muted: '#596b78' }
      : { background: '#f5f4ef', ink: '#243d32', paper: '#ffffff', border: '#e4e8e1', details: '#f5f7f2', link: '#315b41', button: '#315b41', buttonText: '#ffffff', muted: '#606c63' };
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:${colors.background};color:${colors.ink};font-family:${reminder ? "'Trebuchet MS',Arial,sans-serif" : 'Arial,sans-serif'};line-height:${reminder ? '1.7' : '1.6'};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:${colors.paper};border:1px solid ${colors.border};border-radius:16px;">
      ${reminder ? `<tr><td bgcolor="#173957" align="center" style="padding:28px 24px;background:#173957;border-bottom:4px solid #d9b86c;border-radius:16px 16px 0 0;">
        <a href="https://suhbah-connect.vercel.app/" style="text-decoration:none;"><img src="cid:suhbah-logo" alt="Suhbah" width="180" height="69" style="display:block;width:180px;max-width:100%;height:auto;margin:0 auto 22px;border:0;color:#fff8e8;font-size:24px;" /></a>
        <p style="margin:0 0 10px;color:#d9b86c;font-size:11px;font-weight:bold;letter-spacing:2px;">QURAN. REFLECTION. GOOD COMPANY.</p>
        <h1 style="margin:0;color:#fff8e8;font-family:Georgia,'Times New Roman',serif;font-size:34px;font-weight:normal;letter-spacing:-0.5px;line-height:1.25;">${heading}</h1>
      </td></tr>` : ''}
      <tr><td style="padding:32px 24px;">
        ${reminder ? '' : `<p style="margin:0 0 20px;font-size:14px;font-weight:bold;letter-spacing:3px;">SUHBAH</p>
        <h1 style="margin:0 0 20px;font-size:26px;line-height:1.3;">${heading}</h1>`}
        <p style="margin:0 0 12px;">Assalamu alaikum ${escapeHtml(registration.name)},</p>
        ${reminder ? reminderParagraphs.map((paragraph) => `<p style="margin:0 0 20px;">${escapeHtml(paragraph)}</p>`).join('\n') : `<p style="margin:0 0 24px;">${waitlist ? 'We will contact you if a spot opens.' : 'Your spot is reserved. We look forward to welcoming you.'}</p>`}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${colors.details};border-radius:10px;${reminder ? 'border-left:4px solid #d9b86c;' : ''}">
          <tr><td style="padding:20px;">
            <h2 style="margin:0 0 16px;${reminder ? "font-family:Georgia,'Times New Roman',serif;font-weight:normal;" : ''}font-size:${reminder ? 23 : 19}px;line-height:1.4;">${escapeHtml(eventName)}</h2>
            <p style="margin:0 0 8px;"><strong>Date</strong><br>${escapeHtml(event.date || 'Date to be announced soon')}</p>
            <p style="margin:0 0 8px;"><strong>Time</strong><br>${escapeHtml(event.time)}</p>
            <p style="margin:0;"><strong>Location</strong><br>${escapeHtml(event.location)}</p>
            ${mapUrl ? `<p style="margin:12px 0 0;"><a href="${escapeHtml(mapUrl)}" style="color:${colors.link};text-decoration:underline;">View location on Google Maps</a></p>` : ''}
          </td></tr>
        </table>
        ${groupLink ? `<p style="margin:24px 0 14px;">Join the event group for updates and reminders.</p>
        <table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="${colors.button}" style="border-radius:8px;text-align:center;mso-padding-alt:14px 22px;">
          <a href="${escapeHtml(groupLink)}" style="display:inline-block;padding:14px 22px;color:${colors.buttonText};font-size:16px;font-weight:bold;text-decoration:none;">Join WhatsApp group</a>
        </td></tr></table>` : ''}
        <p style="margin:28px 0 0;font-size:14px;color:${colors.muted};">Questions? Reply to this email.</p>
        <p style="margin:12px 0 0;font-size:14px;">The Suhbah team</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
    const result = await mailer.sendMail({
      from: { name: 'Suhbah', address: user },
      to: { address: registration.email },
      replyTo: user,
      subject: `${reminder ? reminderCopy.subject : (waitlist ? 'Waitlist confirmation' : 'Registration confirmed')} — ${eventName}`.replace(/[\r\n]/g, ' '),
      text,
      html,
      ...(reminder ? { attachments: [{ filename: 'suhbah-logo.png', path: require('path').join(__dirname, 'assets', 'suhbah-logo-email.png'), cid: 'suhbah-logo' }] } : {}),
    });
    if (!result.accepted?.length) throw new Error('Email was not accepted by the mail server');
    return result.messageId;
  };
}

const REMINDERS = {
  'day-before': { offset: 1, hour: 17 },
  'event-day': { offset: 0, hour: 9 },
};

function reminderIsDue(event, kind, now) {
  const schedule = REMINDERS[kind];
  if (!schedule || event.status !== 'upcoming' || !/^\d{4}-\d{2}-\d{2}$/.test(event.date)) return false;
  const midnight = Date.parse(`${event.date}T00:00:00+05:30`);
  if (!Number.isFinite(midnight) || new Date(midnight + 19800000).toISOString().slice(0, 10) !== event.date) return false;
  const day = midnight - schedule.offset * 86400000;
  return now >= day + schedule.hour * 3600000 && now < day + 86400000;
}

// Claim each delivery in a committed transaction, then release the database lock
// before contacting Gmail. Concurrent cron requests cannot claim the same mail.
async function sendReminders({ store, send, kind, now = () => Date.now(), budgetMs = 240000 }) {
  if (!REMINDERS[kind]) throw new Error('Unknown reminder kind');
  const started = now();
  const candidates = await store.withDb((db) => db.registrations.flatMap((registration) => {
    const event = db.events.find((item) => item.id === registration.eventId);
    return event && reminderIsDue(event, kind, started) ? [registration.id] : [];
  }), { write: false });
  const counts = { sent: 0, failed: 0, skipped: 0, remaining: 0 };
  let cursor = 0;
  async function worker() {
    while (cursor < candidates.length && now() - started < budgetMs) {
      const id = candidates[cursor++];
      const token = require('crypto').randomUUID();
      const claimed = await store.withDb((db) => {
        const registration = db.registrations.find((item) => item.id === id);
        const event = db.events.find((item) => item.id === registration?.eventId);
        if (!registration || !event || !reminderIsDue(event, kind, now()) ||
            !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(String(registration.email || '').trim()) ||
            ![undefined, 'Open', 'Waitlist'].includes(registration.registrationStatus)) return null;
        const key = `${event.date}:${kind}`;
        const previous = registration.reminderEmails?.[key];
        if (previous?.status === 'sent' || (previous?.status === 'sending' && now() - previous.claimedAt < 600000)) return null;
        registration.reminderEmails ||= {};
        registration.reminderEmails[key] = { status: 'sending', token, claimedAt: now() };
        return { registration: structuredClone(registration), event: structuredClone(event), key };
      });
      if (!claimed) { counts.skipped++; continue; }
      let messageId;
      let failed = false;
      try { messageId = await send(claimed.registration, claimed.event, kind); }
      catch { failed = true; }
      // If persisting the result fails, retain the lease and fail the request.
      // Never immediately resend a message that Gmail may already have accepted.
      await store.withDb((db) => {
        const saved = db.registrations.find((item) => item.id === id)?.reminderEmails?.[claimed.key];
        if (saved?.token !== token) return;
        saved.status = failed ? 'failed' : 'sent';
        saved.updatedAt = new Date(now()).toISOString();
        if (!failed) saved.messageId = messageId;
      });
      counts[failed ? 'failed' : 'sent']++;
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  counts.remaining = candidates.length - cursor;
  return counts;
}

module.exports = { createConfirmationSender, reminderIsDue, sendReminders };
