import nodemailer from 'nodemailer';
import { decrypt } from './crypto.js';
import { getOrRefreshToken } from '../server.js';

export async function getSmtpTransporter(clientId, pg) {
  try {
    const row = (await pg.query('SELECT * FROM smtp_settings WHERE client_id = $1 LIMIT 1', [clientId])).rows[0];

    if (!row || row.auth_type === 'basic') {
      return nodemailer.createTransport({
        host: row ? row.smtp_host : process.env.SMTP_HOST,
        port: row ? row.smtp_port : Number(process.env.SMTP_PORT),
        secure: false,
        auth: {
          user: row ? row.smtp_user : process.env.SMTP_USER,
          pass: row ? decrypt(row.smtp_pass) : process.env.SMTP_PASS
        }
      });
    }

    const creds = await getOrRefreshToken(
      clientId,
      row.auth_type === 'ms365' ? 'microsoft' : 'google',
      pg
    );

    return nodemailer.createTransport({
      host: row.smtp_host,
      port: row.smtp_port,
      secure: false,
      auth: {
        type: 'OAuth2',
        user: creds.user_email,
        accessToken: decrypt(creds.access_token),
        clientId: row.auth_type === 'ms365' ? process.env.MS365_CLIENT_ID : process.env.GOOGLE_CLIENT_ID,
        clientSecret: row.auth_type === 'ms365' ? process.env.MS365_CLIENT_SECRET : process.env.GOOGLE_CLIENT_SECRET,
        refreshToken: decrypt(creds.refresh_token)
      },
      tls: { rejectUnauthorized: false }
    });
  } catch (e) {
    console.warn('SMTP fallback', e.message);
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }
}
