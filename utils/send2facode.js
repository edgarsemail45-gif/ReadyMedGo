// /utils/send2faCode.js
import { getSmtpTransporter } from './email.js';

export default async function send2faCode(pg, userId, clientId) {
  const code = (Math.floor(100000 + Math.random() * 900000)).toString();

  await pg.query('DELETE FROM two_factor_codes WHERE user_id = $1', [userId]);
  await pg.query('INSERT INTO two_factor_codes (user_id, code) VALUES ($1, $2)', [userId, code]);

  const { email, first_name } = (await pg.query(
    'SELECT email, first_name FROM users WHERE id = $1 LIMIT 1',
    [userId]
  )).rows[0];

  // 🔍 Determine the provider of the client
  let providerId = 1;
  let providerName = 'ReadyMedGo';

  const providerRes = await pg.query(
    `SELECT pc.provider_id, c.company_name AS provider_name
     FROM provider_clients pc
     JOIN companies c ON pc.provider_id = c.id
             WHERE pc.company_id = $1
     LIMIT 1`,
    [clientId]
  );

  if (providerRes.rows.length) {
    providerId = providerRes.rows[0].provider_id;
    providerName = providerRes.rows[0].provider_name;
  }

  const transporter = await getSmtpTransporter(providerId, pg);

  await transporter.sendMail({
    from: process.env.SMTP_FROM || 'noreply@readymedgo.com',
    to: email,
    subject: 'Your verification code',
    text: `Hi ${first_name || ''},\n\nYour login code is ${code}.\n\nThis code expires in 10 minutes.\n\n— The ${providerName} Team`
  });
}
