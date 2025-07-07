/**************************************************************************************************************************************************************************
 * server.js (ESM with Express + SvelteKit handler)
 **************************************************************************************************************************************************************************/
import 'dotenv/config';       // load .env
import express from 'express';
import cors from 'cors';
import pkg from 'pg';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import nodemailer from 'nodemailer';
import { handler } from './build/handler.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readdir } from 'fs/promises';
import { pickReportTemplate } from './src/lib/severityLogic.js';  // .js for Node
import PizZip         from 'pizzip';
import Docxtemplater  from 'docxtemplater';
import { DOMParser }  from '@xmldom/xmldom';   // keep import near top of file
import { Parser } from 'json2csv';
import { execSync } from 'child_process';
import crypto from 'crypto';
const { Pool } = pkg;

// adjust this to your connection settings
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // ssl: { rejectUnauthorized: false },  // if you need SSL
});

// whitelist of tables you allow admins to CRUD
const VALID_TABLES = new Set([
  'brands',
  'drugs',
  'drugs_not_found',
  'generics',
  'history',
  'interactions',
  'referrals',
  'users'
]);

// ─────────────────────────────────────────────────────────────
// 0. Config – the address that receives consultation cases
//    (put MAIN_COMPANY_EMAIL=noc@yourcompany.com in .env)
const MAIN_COMPANY_EMAIL = process.env.MAIN_COMPANY_EMAIL || 'edgarsemail45@gmail.com';

// Helper: which report numbers trigger consult?
const CONSULT_REPORTS = [1,4,7,10,11,12,13];   // red set
// (you can tighten this list any time)

// emulate __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);


// ─── pull in your JWT secret ───────────────────────
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.warn(
    '⚠️  WARNING: JWT_SECRET is not set in your .env → jwt.verify will fail'
  );
}

// ─── create your app & mount middleware ─────────────
const app = express();
const port = process.env.PORT || 3000;   // ← add this here only once

// if your front end lives on 5173 and you need cookies:
app.use(
  cors({
    origin: 'http://localhost:5173',
    credentials: true
  })
);

app.use(express.json());    // parse application/json
app.use(cookieParser());    // populate req.cookies

// ─── Postgres client ────────────────────────────────
const { Client } = pkg;
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('.postgres.database.azure.com')
    ? { rejectUnauthorized: false }
    : false
});
client.connect();

// ─── helper to verify JWT from cookies ──────────────
function verifyToken(req, res) {
  const token = req.cookies.session || req.cookies.token;
  if (!token) {
    res.status(401).json({ error: 'No token. Unauthorized.' });
    return null;
  }
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    res.status(401).json({ error: 'Invalid token' });
    return null;
  }
}










/**************************************************************************************************************************************************************************
 Delete a row in /dashboard-admin/tables
 **************************************************************************************************************************************************************************/
app.delete('/api/tables/:table/:id', async (req, res) => {
  const { table, id } = req.params;
  if (!VALID_TABLES.has(table)) {
    return res.status(400).json({ error: 'Invalid table' });
  }

  try {
    await pool.query(
      `DELETE FROM ${table} WHERE id = $1`,
      [id]
    );
    return res.sendStatus(204);
  } catch (err) {
    console.error('DELETE error', err);
    return res.status(500).json({ error: 'Delete failed' });
  }
});










/**************************************************************************************************************************************************************************
 Create a New Row in /dashboard-admin/tables
 **************************************************************************************************************************************************************************/
app.post('/api/tables/:table', express.json(), async (req, res) => {
  const { table } = req.params;
  let data = req.body;

  if (!VALID_TABLES.has(table)) {
    return res.status(400).json({ error: 'Invalid table' });
  }

  // 1) normalize empty strings → null
  for (const k of Object.keys(data)) {
    if (data[k] === '') data[k] = null;
  }

  // 2) build dynamic INSERT
  const keys = Object.keys(data);
  const vals = Object.values(data);
  const cols = keys.map((k) => `"${k}"`).join(', ');
  const placeholders = keys.map((_, i) => `$${i+1}`).join(', ');
  const sql = `
    INSERT INTO ${table} (${cols})
    VALUES (${placeholders})
    RETURNING *;
  `;

  try {
    const result = await pool.query(sql, vals);
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23503') {
      // foreign key violation
      return res
        .status(400)
        .json({ error: `Foreign key violation: ${err.detail}` });
    }
    console.error('INSERT error', err);
    return res.status(500).json({ error: 'Insert failed' });
  }
});









/**************************************************************************************************************************************************************************
 * Setup Nodemailer Transport
 **************************************************************************************************************************************************************************/
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST, 
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false, // use true for port 465
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});
transporter.verify()
  .then(() => console.log('SMTP Ready'))
  .catch(e => console.error('SMTP Error:', e));










/**************************************************************************************************************************************************************************
 * CREATE ACCOUNT (REGISTER)
 **************************************************************************************************************************************************************************/
app.post('/api/register', async (req, res) => {
  const {
    username,
    password,
    isEmployee,
    company,
    role,
    site,
    email,
    dateOfBirth,
    firstName,
    lastName,
    category
  } = req.body;

  if (!username || !password || !company) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    // Check for duplicate username
    const existingUser = await client.query(
      'SELECT id FROM users WHERE username = $1',
      [username]
    );
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'Username already taken' });
    }

    // 🔍 Look for existing client
    const clientRes = await client.query(
      'SELECT id FROM clients WHERE name = $1',
      [company.trim()]
    );

    let client_id;
    if (clientRes.rows.length > 0) {
      client_id = clientRes.rows[0].id;
    } else {
      // ➕ Create new client with auto-generated access code
      const access_code = `${company.trim().toUpperCase().replace(/\s/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const insertClient = await client.query(
        'INSERT INTO clients (name, access_code) VALUES ($1, $2) RETURNING id',
        [company.trim(), access_code]
      );
      client_id = insertClient.rows[0].id;
    }

    // 🔐 Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // 👤 Insert new user
    await client.query(
      `INSERT INTO users (
         username,
         password_hash,
         is_employee,
         client_id,
         company,
         role,
         site,
         email,
         date_of_birth,
         first_name,
         last_name,
         category
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        username,
        passwordHash,
        !!isEmployee,
        client_id,
        company.trim(),
        role || null,
        site || null,
        email || null,
        dateOfBirth || null,
        firstName || null,
        lastName || null,
        category || null
      ]
    );

    res.json({ message: 'Account created successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error registering user' });
  }
});









/**************************************************************************************************************************************************************************
 * LOGIN
 **************************************************************************************************************************************************************************/
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Missing username or password' });
  }

  try {
    // 1) Find user
    const userResult = await client.query(
      'SELECT id, password_hash, is_admin FROM users WHERE username = $1',
      [username]
    );
    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const { id, password_hash, is_admin } = userResult.rows[0];

    // 2) Verify password
    const match = await bcrypt.compare(password, password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // 3) Sign JWT
    const token = jwt.sign({ userId: id, username, is_admin }, JWT_SECRET, {
      expiresIn: '1h'
    });

    // 4) Set cookie as 'session' to match hooks.server.ts
    res.cookie('session', token, {
      httpOnly: true,
      secure: false, // change to true in production with HTTPS
      sameSite: 'lax',
      maxAge: 60 * 60 * 1000 // 1 hour
    });

    console.log('Set cookie: session =', token); // ✅ log for debugging

    res.json({ message: 'Login successful', is_admin });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error logging in' });
  }
});










/**************************************************************************************************************************************************************************
 * SUBMIT ENQUIRY
 **************************************************************************************************************************************************************************/
app.post('/api/submitEnquiry', async (req, res) => {
  const { firstName, lastName, email, role, company, reason, message } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required.' });
  }

  try {
    await client.query(
      `INSERT INTO enquiries 
        (first_name, last_name, email, role, company, reason, message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [firstName, lastName, email, role, company, reason, message]
    );

    res.status(200).json({ message: 'Enquiry submitted successfully.' });
  } catch (err) {
    console.error('Error saving enquiry:', err);
    res.status(500).json({ error: 'Server error saving enquiry' });
  }
});










/**************************************************************************************************************************************************************************
 * GET ALL ENQUIRIES
 **************************************************************************************************************************************************************************/
app.get('/api/enquiries/all', async (req, res) => {
  try {
    const result = await client.query(
      `SELECT id, first_name, last_name, email, role, company, reason, message, submitted_at
       FROM enquiries
       ORDER BY submitted_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching enquiries:', err);
    res.status(500).json({ error: 'Error fetching enquiries' });
  }
});











/**************************************************************************************************************************************************************************
 * /api/search
 **************************************************************************************************************************************************************************/
app.get('/api/search', async (req, res) => {
  const searchQuery = req.query.query;
  try {
    const result = await client.query(
      `
      SELECT
        d.id,
        d.name,
        d.generic_id,
        g.appears_on_standard_panel
      FROM drugs d
      LEFT JOIN generics g ON d.generic_id = g.id
      WHERE d.name ILIKE $1
      `,
      [`%${searchQuery}%`]
    );

    const drugs = result.rows.map(row => ({
      id: row.id,
      name: row.name,
      generic_id: row.generic_id,
      appears_on_standard_panel: row.appears_on_standard_panel === true
    }));

    res.json(drugs);
  } catch (err) {
    console.error(err);
    res.status(500).send('Error searching drugs');
  }
});










/**************************************************************************************************************************************************************************
 * /api/interactions
 **************************************************************************************************************************************************************************/
app.get('/api/interactions', async (req, res) => {
  const { drug_a, drug_b } = req.query;
  try {
    const result = await client.query(
      `SELECT * FROM interactions
       WHERE (drug_a_id = (SELECT id FROM drugs WHERE name ILIKE $1)
       AND drug_b_id = (SELECT id FROM drugs WHERE name ILIKE $2))
       OR (drug_a_id = (SELECT id FROM drugs WHERE name ILIKE $2)
       AND drug_b_id = (SELECT id FROM drugs WHERE name ILIKE $1))`,
      [drug_a, drug_b]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).send('Error fetching interactions');
  }
});










/**************************************************************************************************************************************************************************
 * /api/history (POST => save, GET => fetch)
 **************************************************************************************************************************************************************************/
app.post('/api/history', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { selectedDrugs } = req.body;
  if (!Array.isArray(selectedDrugs) || selectedDrugs.length === 0) {
    return res.status(400).json({ error: 'No selectedDrugs array provided' });
  }
  try {
    const selectedString = selectedDrugs.join(',');
    await client.query(
      'INSERT INTO history (user_id, selected_drugs) VALUES ($1, $2)',
      [decoded.userId, selectedString]
    );
    res.json({ message: 'History saved' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error saving history' });
  }
});

app.get('/api/history', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;
  try {
    const result = await client.query(
      `
      SELECT h.id, h.selected_drugs, h.timestamp, r.status AS phase_status
      FROM history h
      LEFT JOIN referrals r ON r.employee_id = h.user_id
      WHERE h.user_id = $1
      ORDER BY h.timestamp DESC
      `,
      [decoded.userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching history' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/history/batch
 * Insert multiple history rows in a single request
 **************************************************************************************************************************************************************************/
app.post('/api/history/batch', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const interactions = req.body;
  if (!Array.isArray(interactions)) {
    return res.status(400).json({ error: 'Expected an array of interactions' });
  }
  try {
    for (const item of interactions) {
      const { selectedDrugs, severity } = item;
      await client.query(
        `INSERT INTO history (user_id, selected_drugs, severity) VALUES ($1, $2, $3)`,
        [decoded.userId, selectedDrugs, severity || 'unknown']
      );
    }
    res.json({ message: 'Batch insert completed' });
  } catch (err) {
    console.error('Error inserting batch history:', err);
    res.status(500).json({ error: 'Failed to insert batch history' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/user (checks if user is employer or employee)
 **************************************************************************************************************************************************************************/
app.get('/api/user', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;
  try {
    const userResult = await client.query(
      `SELECT username, is_employee, company, role, site, email, date_of_birth 
       FROM users 
       WHERE id = $1`,
      [decoded.userId]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const user = userResult.rows[0];
    res.json({
      username: user.username,
      is_employee: user.is_employee,
      company: user.company,
      role: user.role,
      site: user.site,
      email: user.email,
      date_of_birth: user.date_of_birth
    });
  } catch (err) {
    console.error('/api/user error:', err);
    res.status(500).json({ error: 'Server error fetching user' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/employeeInteractions
 * Return list of history rows for a referral
 * (dummyUserId = -referralId)
 **************************************************************************************************************************************************************************/
app.get('/api/employeeInteractions', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const empId = req.query.empId;           // ← referral.id
  if (!empId) {
    return res.status(400).json({ error: 'Missing employee (referral) ID (empId)' });
  }

  try {
    /* 1️⃣ make sure this referral belongs to this employer */
    const refCheck = await client.query(
      'SELECT employer_id FROM referrals WHERE id = $1',
      [empId]
    );
    if (!refCheck.rows.length) {
      return res.status(404).json({ error: 'Referral not found' });
    }
    if (refCheck.rows[0].employer_id !== decoded.userId) {
      return res.status(403).json({ error: 'Not authorised for this referral' });
    }

    /* 2️⃣ fetch history rows (legacy + questionnaire) */
    const dummyUserId = -Number(empId);

    const result = await client.query(
      `
      SELECT
        id,
        selected_drugs,

        /* ── NORMALISE TO ONE "level" FIELD ──────────────────────────
           • legacy rows keep their severity (Minor/Moderate/Major)
           • questionnaire rows   → reportType (2‑7) → level string
           • level 0 rows become 'None' so they render the green pill
        ----------------------------------------------------------------*/
        COALESCE(
          NULLIF(severity, 'Questionnaire'),          -- use legacy value if not 'Questionnaire'
          CASE (extra_json->>'reportType')::int
            WHEN 2 THEN 'Minor'      WHEN 3 THEN 'Minor'
            WHEN 4 THEN 'Moderate'   WHEN 5 THEN 'Moderate'
            WHEN 6 THEN 'Major'      WHEN 7 THEN 'Major'
            ELSE 'None'                               -- reportType 0
          END
        )                               AS level,

        timestamp
      FROM history
      WHERE user_id = $1
      ORDER BY timestamp DESC
      `,
      [dummyUserId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error('/api/employeeInteractions error:', err);
    res.status(500).json({ error: 'Server error fetching referral interactions' });
  }
});










/**************************************************************************************************************************************************************************
 * New Referral Endpoints
 **************************************************************************************************************************************************************************/
app.post('/api/createReferral', async (req, res) => {
  console.log('✅ /api/createReferral called');
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { firstName, lastName, email, role, site, dateOfBirth } = req.body;
  if (!email) return res.status(400).json({ error: 'Missing email' });
  const normalizedDOB = dateOfBirth ? new Date(dateOfBirth).toISOString().slice(0, 10) : null;
  console.log('Incoming body:', req.body);
  console.log('Searching with:', [
    decoded.userId,
    email,
    firstName || '',
    lastName || '',
    role || '',
    site || '',
    normalizedDOB
  ]);

  try {
    const existing = await client.query(
      `SELECT id, token FROM referrals
        WHERE employer_id = $1
          AND email ILIKE $2
          AND first_name ILIKE $3
          AND last_name ILIKE $4
          AND role ILIKE $5
          AND site ILIKE $6
          AND date_of_birth = $7
          AND can_submit = true
        ORDER BY created_at DESC
        LIMIT 1`,
      [
        decoded.userId,
        email,
        firstName || '',
        lastName || '',
        role || '',
        site || '',
        normalizedDOB
      ]
    );

    let token;
    let accessCode;

    if (existing.rows.length) {
      token = existing.rows[0].token;
      accessCode = Math.floor(100000 + Math.random() * 900000).toString();

      await client.query(
        `UPDATE referrals SET access_code = $1, can_submit = true WHERE token = $2`,
        [accessCode, token]
      );
    } else if (req.body.resendOnly) {
      return res.status(404).json({ error: 'No existing referral to resend link for.' });
    } else {
      token = crypto.randomUUID();
      accessCode = Math.floor(100000 + Math.random() * 900000).toString();

      await client.query(
        `INSERT INTO referrals
        (employer_id, token, access_code, first_name, last_name,
          email, role, site, date_of_birth)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          decoded.userId,
          token,
          accessCode,
          firstName || null,
          lastName || null,
          email,
          role || null,
          site || null,
          normalizedDOB
        ]
      );
    }

    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
    const link = `${FRONTEND}/tool?ref=${token}`;

    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'noreply@yourapp.com',
      to: email,
      subject: 'Your ReadyMedGo Tool Link',
      html: `
        <p>Hello ${firstName || ''},</p>
        <p>Your employer has invited you to use the ReadyMedGo tool.</p>
        <p>You can start by clicking this link: <a href="${link}">${link}</a></p>
        ${accessCode ? `<p>Alternatively, visit the homepage and enter this code:</p>
        <p style="font-size: 1.5em; font-weight: bold;">${accessCode}</p>` : ''}
        <p>Thanks,</p>
        <p>The ReadyMedGo Team</p>`
    });

    res.json({ message: 'Referral email sent', token, accessCode });
  } catch (err) {
    console.error('/api/createReferral error:', err);
    res.status(500).json({ error: 'Server error creating/refetching referral' });
  }
});










/**************************************************************************************************************************************************************************
 * resendReferralLink
 **************************************************************************************************************************************************************************/
app.post('/api/resendReferralLink', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { referralId } = req.body;
  if (!referralId) return res.status(400).json({ error: 'Missing referral ID' });

  try {
    const result = await client.query(
      `SELECT * FROM referrals WHERE id = $1 AND employer_id = $2`,
      [referralId, decoded.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Referral not found' });
    }

    const referral = result.rows[0];
    const accessCode = Math.floor(100000 + Math.random() * 900000).toString();

    await client.query(
      `UPDATE referrals SET access_code = $1, can_submit = true WHERE id = $2`,
      [accessCode, referralId]
    );

    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
    const link = `${FRONTEND}/tool?ref=${referral.token}`;

    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'noreply@yourapp.com',
      to: referral.email,
      subject: 'Your ReadyMedGo Tool Link',
      html: `
        <p>Hello ${referral.first_name || ''},</p>
        <p>Your employer has invited you to use the ReadyMedGo tool.</p>
        <p>You can start by clicking this link: <a href="${link}">${link}</a></p>
        <p>Alternatively, visit the homepage and enter this code:</p>
        <p style="font-size: 1.5em; font-weight: bold;">${accessCode}</p>
        <p>Thanks,</p>
        <p>The ReadyMedGo Team</p>`
    });

    res.json({ message: 'Referral link resent', accessCode });
  } catch (err) {
    console.error('/api/resendReferralLink error:', err);
    res.status(500).json({ error: 'Server error resending referral link' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/referrerralSubmit
 ***************************************************
   – Called by the Tool page’s “Submit” button when a referral link is in use
   – We now get ONE “submission” object that already contains the
     final severity level (None/Minor/Moderate/Major).  No more array.
*/
app.post('/api/referralSubmit', async (req, res) => {
  const { token, submission } = req.body;
  if (!token || !submission) {
    return res.status(400).json({ error: 'Missing token or submission' });
  }

  try {
    const { rows } = await client.query(
      `SELECT id, can_submit FROM referrals WHERE token = $1`,
      [token]
    );
    if (!rows.length) return res.status(404).json({ error: 'Invalid referral token' });

    const referral = rows[0];
    if (!referral.can_submit) {
      return res.status(403).json({ error: 'This referral has already been used' });
    }

    const dummyUserId = -referral.id;
    await client.query(
      `INSERT INTO history (user_id, selected_drugs, severity) VALUES ($1,$2,$3)`,
      [dummyUserId, submission.selectedDrugs, submission.severity]
    );

    await client.query(`UPDATE referrals SET can_submit = false WHERE id = $1`, [referral.id]);
    await client.query(`SELECT update_referral_status()`);

    res.json({ message: 'Referral submission accepted' });
  } catch (err) {
    console.error('/api/referralSubmit error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/referrers
 **************************************************************************************************************************************************************************/
app.get('/api/referrers', async (req, res) => {
  try {
    const result = await client.query(`
      SELECT id, first_name, last_name, site, role, email, company
      FROM users
      WHERE is_admin = false
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching referrers:', err);
    res.status(500).json({ error: 'Server error fetching referrers' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/companies
 **************************************************************************************************************************************************************************/
app.get('/api/companies', async (req, res) => {
  try {
    // optional: verifyToken(req, res) if you want to require login
    const result = await client.query(`
      SELECT
        COALESCE(u.company, '') AS company,
        COUNT(h.id)::int AS usage
      FROM users u
      LEFT JOIN referrals r ON r.employer_id = u.id
      LEFT JOIN history h ON h.user_id = -r.id
      WHERE u.is_admin = false
        AND COALESCE(u.company, '') <> ''
      GROUP BY u.company
      ORDER BY u.company
    `);

    // result.rows might look like:
    // [
    //   { company: 'ReadyMedGo', usage: 12 },
    //   { company: 'Thiess', usage: 5 },
    //   ...
    // ]
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching companies with usage:', err);
    res.status(500).json({ error: 'Server error fetching companies' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/companyUsers
 * Returns all non-admin users for the specified company.
 **************************************************************************************************************************************************************************/
app.get('/api/companyUsers', async (req, res) => {
  // optional: verifyToken(req, res) if you want to require login
  const companyParam = req.query.company;
  if (!companyParam) {
    return res.status(400).json({ error: 'Missing company parameter' });
  }
  try {
    const result = await client.query(`
      SELECT id, first_name, last_name, role, email
      FROM users
      WHERE is_admin = false
        AND company = $1
      ORDER BY last_name, first_name
    `, [companyParam]);
    res.json(result.rows); // e.g. [ { id: 4, first_name: 'Edgar', last_name: 'Harvey', role: 'HR', email: '...' }, ... ]
  } catch (err) {
    console.error('Error fetching users for company:', err);
    res.status(500).json({ error: 'Server error fetching users for company' });
  }
});










/**************************************************************************************************************************************************************************
 * '/api/drugsNotFound'
 * Drugs Not Found Route
 **************************************************************************************************************************************************************************/

app.post('/api/drugsNotFound', async (req, res) => {
  const { name, submitted_by } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Missing drug name' });
  }
  try {
    const result = await client.query(
      'INSERT INTO drugs_not_found (name, submitted_by) VALUES ($1, $2) RETURNING id, date_submitted',
      [name, submitted_by || null]
    );

    // New: Send email alert to admin
    const adminEmail = process.env.ALERT_EMAIL || 'admin@example.com';
    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'noreply@yourapp.com',
      to: adminEmail,
      subject: 'New Drug Not Found Submission',
      text: `A new drug was submitted:\n\nName: ${name}\nSubmitted by ID: ${submitted_by ?? 'N/A'}\nDate: ${result.rows[0].date_submitted}`
    });

    res.json({ message: 'Submission recorded', record: result.rows[0] });
  } catch (err) {
    console.error('Error inserting drug not found:', err);
    res.status(500).json({ error: 'Server error inserting record' });
  }
});










/**************************************************************************************************************************************************************************
 * '/api/drugsNotFound/all'
 * Returns all drugs not found
 **************************************************************************************************************************************************************************/

app.get('/api/drugsNotFound/all', async (req, res) => {
  try {
    const result = await client.query(`
      SELECT id, name, date_submitted, submitted_by
      FROM drugs_not_found
      ORDER BY date_submitted DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching drugs not found:', err);
    res.status(500).json({ error: 'Server error fetching drugs not found' });
  }
});











/**************************************************************************************************************************************************************************
 * /api/drugLevel — returns level_value for drug IDs
 **************************************************************************************************************************************************************************/
app.post('/api/drugLevel', async (req, res) => {
  const { drugIds } = req.body;
  if (!Array.isArray(drugIds) || drugIds.length === 0) {
    return res.status(400).json({ error: 'Missing or invalid drugIds array' });
  }

  try {
    const query = `
      SELECT d.id AS drug_id, g.level_value
      FROM drugs d
      JOIN generics g ON d.generic_id = g.id
      WHERE d.id = ANY($1::int[])
    `;
    const result = await client.query(query, [drugIds]);
    res.json(result.rows); // [{ drug_id, level_value }]
  } catch (err) {
    console.error('/api/drugLevel error:', err);
    res.status(500).json({ error: 'Error retrieving drug levels' });
  }
});









/**************************************************************************************************************************************************************************
 * Miscellaneous Routes
 **************************************************************************************************************************************************************************/
app.get('/robots933456.txt', (req, res) => {
  res.type('text/plain').send('User-agent: *\nDisallow: ');
});

app.get('/api/protected', (req, res) => {
  const token = req.cookies.session || req.cookies.token;
  if (!token) {
    return res.status(401).json({ error: 'No token. Unauthorized.' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({ message: `Hello user ${decoded.username}` });
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
});
















/**************************************************************************************************************************************************************************
 * /api/sendReport  (docx merge + email + history)
 **************************************************************************************************************************************************************************/
app.post('/api/sendReport', async (req, res) => {
  const cookieToken = req.cookies.session || req.cookies.token;
  const {
    responses = {},
    pickedDrugs = [],
    referralToken
  } = req.body;

  const levelValues = pickedDrugs.map(d => Number(d.level_value)).filter(n => !isNaN(n));
  const hadSymptoms = Object.values(responses).some(val => val === 'Yes');
  const anyRecent = pickedDrugs.some(d => d.recentUse);
  const reportType = pickReportTemplate(levelValues, hadSymptoms, anyRecent);

  if (typeof reportType !== 'number' || reportType < 0 || reportType > 15) {
    return res.status(400).json({ error: 'Invalid reportType (0–15)' });
  }

  let email, first_name, last_name, date_of_birth, role, site;
  let company = '', referrer = '';
  let referralId = null;

  try {
    if (cookieToken) {
      const d = jwt.verify(cookieToken, JWT_SECRET);
      const { rows } = await client.query(
        `SELECT email, first_name, last_name, date_of_birth, role, site, company FROM users WHERE id = $1`,
        [d.userId]
      );
      if (!rows.length) return res.status(404).json({ error: 'User not found' });
      ({ email, first_name, last_name, date_of_birth, role, site, company } = rows[0]);

    } else if (referralToken) {
      const { rows } = await client.query(
        `SELECT id, first_name, last_name, date_of_birth, role, site, employer_id, submission_count, can_submit
         FROM referrals WHERE token = $1`,
        [referralToken]
      );
      if (!rows.length) return res.status(404).json({ error: 'Referral not found' });
      const referral = rows[0];

      if (!referral.can_submit) {
        return res.status(403).json({ error: 'This referral has already been used' });
      }

      referralId = referral.id;
      ({ first_name, last_name, date_of_birth, role, site } = referral);

      const emp = await client.query(
        `SELECT first_name, last_name, company, email FROM users WHERE id = $1`,
        [referral.employer_id]
      );
      if (emp.rows.length) {
        const employer = emp.rows[0];
        company = employer.company || '';
        referrer = `${employer.first_name} ${employer.last_name}`.trim();
        email = employer.email; // ✅ Send report to the referrer now
      }
    } else {
      return res.status(401).json({ error: 'No auth supplied' });
    }

    const templatePath = path.join(__dirname, 'reports', `report_type_${reportType}.docx`);
    if (!fs.existsSync(templatePath))
      return res.status(500).json({ error: 'Report template missing on server' });

    const zip = new PizZip(fs.readFileSync(templatePath, 'binary'));
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      xmlParser: DOMParser,
      delimiters: { start: '[[', end: ']]' }
    });

    // Fix for string "true"
    const anyPanelPositive = pickedDrugs.some(
      d => d.appears_on_standard_panel === true || d.appears_on_standard_panel === 'true'
    );

    const drugTestSnippet = anyPanelPositive
      ? 'Additionally, one or more medications may be detectable on a standard workplace drug screening panel.'
      : '';

    console.log('anyPanelPositive:', anyPanelPositive);
    console.log('drugTestSnippet:', drugTestSnippet);

    doc.render({
      first_name,
      last_name,
      date_of_birth: new Date(date_of_birth).toLocaleDateString('en-AU', {
        day: '2-digit', month: '2-digit', year: 'numeric'
      }),
      role,
      site,
      company,
      referrer,
      date: new Date().toLocaleDateString('en-AU'),
      responses,
      reportType,
      drug_test_snippet: drugTestSnippet
    });

    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const genDir = path.join(__dirname, 'reports', 'generated');
    if (!fs.existsSync(genDir)) fs.mkdirSync(genDir, { recursive: true });

    const filename = referralId !== null
      ? `report_referral_${referralId}_type_${reportType}_${ts}.docx`
      : `${first_name || 'User'}_${reportType}_${ts}.docx`;

    const copyPath = path.join(genDir, filename);
    fs.writeFileSync(copyPath, doc.getZip().generate({ type: 'nodebuffer' }));

    let attachmentPath = copyPath; // default to DOCX
    try {
      execSync(`"${sofficePath}" --headless --convert-to pdf "${copyPath}" --outdir "${genDir}"`);
      const pdfPath = copyPath.replace(/\.docx$/, '.pdf');
      if (fs.existsSync(pdfPath)) attachmentPath = pdfPath;
    } catch (err) {
      console.error("PDF conversion failed, falling back to DOCX:", err.message);
    }


    const pdfPath = copyPath.replace(/\.docx$/, '.pdf');

    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'noreply@yourapp.com',
      to: email,
      subject: `ReadyMedGo – Report ${reportType}`,
      text: `Hi,\n\nPlease find attached ${first_name} ${last_name}'s report.\n\nRegards,\nReadyMedGo`,
      attachments: [{ filename: path.basename(attachmentPath), path: attachmentPath }]
    });

    if (referralId !== null) {
      await client.query(
        `INSERT INTO history (user_id, referral_id, selected_drugs, severity, extra_json)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          -referralId,
          referralId,
          pickedDrugs.map(d => d.name).join(', '),
          'Questionnaire',
          JSON.stringify({ responses, pickedDrugs, reportType })
        ]
      );

      await client.query(
        `UPDATE referrals SET submission_count = submission_count + 1, can_submit = false WHERE id = $1`,
        [referralId]
      );

      await client.query('SELECT update_referral_status()');
    }

    if (CONSULT_REPORTS.includes(reportType)) {
      try {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || 'noreply@readymedgo.com',
          to: MAIN_COMPANY_EMAIL,
          subject: 'New ReadyMedGo Consultation – Action Required',
          text: `
Name:       ${first_name} ${last_name}
Company:    ${company || '(none)'}
Role:       ${role || '(none)'}
Referrer:   ${referrer || '(unknown)'}
Test Date:  ${new Date().toLocaleDateString('en-AU')}
Drugs Selected: ${pickedDrugs.map(d => d.name).join(', ') || '(none)'}
Recent Drugs:   ${pickedDrugs.filter(d => d.recentUse).map(d => d.name).join(', ') || '(none)'}

A consultation-required report (type ${reportType}) has been generated.
Please review the attached document and create a case in Salesforce.
          `.trim(),
          attachments: [{ filename: path.basename(attachmentPath), path: attachmentPath }]
        });
        console.log(`Consultation e-mail sent to ${MAIN_COMPANY_EMAIL}`);
      } catch (e) {
        console.error('Error sending consultation e-mail:', e);
      }
    }

    res.json({ message: `Report ${reportType} emailed to ${email} and saved as ${filename}` });

  } catch (err) {
    console.error('/api/sendReport error:', err);
    res.status(500).json({ error: 'Server error while sending report' });
  }
});















/**************************************************************************************************************************************************************************
 * /api/referralReports
 * Returns list of generated report files for a given referral
 **************************************************************************************************************************************************************************/

app.get('/api/referralReports', async (req, res) => {
  const referralId = req.query.referralId;
  if (!referralId) {
    return res.status(400).json({ error: 'Missing referralId parameter' });
  }

  try {
    const reportsDir = path.join(__dirname, 'reports', 'generated');
    const allFiles = await readdir(reportsDir);
    const matchingFiles = allFiles.filter((filename) =>
      filename.includes(`referral_${referralId}_`)
    );
    res.json(matchingFiles); // e.g. [ "report_referral_12_type_2.docx", ... ]
  } catch (err) {
    console.error('/api/referralReports error:', err);
    res.status(500).json({ error: 'Error listing report files' });
  }
});

const generatedReportsPath = path.join(__dirname, 'reports', 'generated');
app.use('/reports/generated', express.static(generatedReportsPath));










/**************************************************************************************************************************************************************************
 * /api/clinicianCases
 **************************************************************************************************************************************************************************/
app.get('/api/clinicianCases', async (req, res) => {
  try {
    const { rows: history } = await client.query(`
      SELECT h.id,
             h.timestamp,
             h.selected_drugs,
             h.severity,
             h.extra_json,
             h.user_id,
             r.first_name,
             r.last_name,
             r.date_of_birth,
             r.site,
             r.role,
             r.email,
             r.status,
             u.company
        FROM history h
        LEFT JOIN referrals r ON r.id = -h.user_id
        LEFT JOIN users u ON r.employer_id = u.id
        ORDER BY h.timestamp DESC
    `);

    const cases = history.map(h => {
      const extra =
        typeof h.extra_json === 'string'
          ? JSON.parse(h.extra_json)
          : (h.extra_json ?? {});

      const picked = extra.pickedDrugs || [];
      const recent = picked.filter(d => d.recentUse).map(d => d.name);
      const interactions = extra.interactions || [];

      // Compute fitness using ±1s matching severity
      let fitness_status = 'Unknown';
      if (Array.isArray(interactions) && h.timestamp) {
        const hTime = new Date(h.timestamp).getTime();
        let maxLevel = 'Minor';
        let maxPriority = 0;

        for (const itx of interactions) {
          if (!itx.timestamp || !itx.level) continue;
          const itxTime = new Date(itx.timestamp).getTime();
          if (Math.abs(itxTime - hTime) <= 1000) {
            const priority = { Minor: 1, Moderate: 2, Major: 3 }[itx.level] || 0;
            if (priority > maxPriority) {
              maxPriority = priority;
              maxLevel = itx.level;
            }
          }
        }

        if (maxLevel === 'Major') {
          fitness_status = 'Unfit for Duty';
        } else if (maxLevel === 'Moderate') {
          fitness_status = 'No Safety Critical';
        } else {
          fitness_status = 'Fit for Duty';
        }
      }

      return {
        id: h.id,
        test_date: h.timestamp,
        drugs_entered: h.selected_drugs ? h.selected_drugs.split(',').map(s => s.trim()) : [],
        recent_drugs: recent,
        fitness_status,
        full_name: `${h.first_name || ''} ${h.last_name || ''}`.trim(),
        date_of_birth: h.date_of_birth,
        role: h.role,
        site: h.site,
        email: h.email,
        status: h.status,
        company: h.company || ''
      };
    });

    res.json(cases);
  } catch (err) {
    console.error('/api/clinicianCases error:', err);
    res.status(500).json({ error: 'Error loading clinician cases' });
  }
});









/**************************************************************************************************************************************************************************
 * GET /api/employees – list all referrals (employees)
 **************************************************************************************************************************************************************************/
app.get('/api/employees', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT DISTINCT ON (r.email, r.date_of_birth)
        r.id,
        r.first_name,
        r.last_name,
        r.role,
        r.site,
        r.email,
        r.date_of_birth,
        r.can_submit,
        r.token,
        r.access_code,
        MAX(h.timestamp) AS last_use_date
      FROM referrals r
      LEFT JOIN history h ON h.referral_id = r.id
      GROUP BY r.id
      ORDER BY r.email, r.date_of_birth, r.created_at DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching employees:', err);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});














/**************************************************************************************************************************************************************************
 * /api/employeeStatus – return the referral’s phase status
 **************************************************************************************************************************************************************************/
app.get('/api/employeeStatus', async (req, res) => {
  const { empId } = req.query;
  if (!empId) {
    return res.status(400).json({ error: 'Missing empId query param' });
  }

  try {
    const { rows } = await client.query(
      `SELECT status FROM referrals WHERE id = $1 LIMIT 1`,
      [empId]
    );
    const phaseStatus = rows.length ? rows[0].status : null;
    res.json({ phase_status: phaseStatus });
  } catch (err) {
    console.error('Error fetching phase status:', err);
    res.status(500).json({ error: 'Server error while fetching phase status' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/reactivateReferral – allow another submission by reactivating the referral
 **************************************************************************************************************************************************************************/
app.post('/api/reactivateReferral', async (req, res) => {
  console.log('Reactivating referral:', req.body.token);

  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Missing referral token' });

  console.log(`Reactivating referral: ${token}`); // ✅ MOVE THIS HERE

  try {
    const result = await client.query(
      `UPDATE referrals
       SET can_submit = true,
           used_at = NULL,
           submission_count = 0
       WHERE token = $1
       RETURNING id, can_submit`,
      [token]
    );

    if (!result.rowCount) return res.status(404).json({ error: 'Referral not found' });

    console.log('Updated row:', result.rows[0]); // ✅ Confirm actual change

    res.json({ message: 'Referral reactivated' });
  } catch (err) {
    console.error('/api/reactivateReferral error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/referralLoginByCode – login using a referral access code
 **************************************************************************************************************************************************************************/
app.post('/api/referralLoginByCode', async (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'Access code required' });

  try {
   const result = await client.query(
  `SELECT id, token, can_submit FROM referrals WHERE access_code = $1`,
  [code]
);

if (result.rows.length === 0) {
  return res.status(404).json({ error: 'Access code not found' });
}

const referral = result.rows[0];
if (!referral.can_submit) {
  return res.status(403).json({ error: 'Access expired or already used' });
}

res.json({ token: referral.token });

  } catch (err) {
    console.error('referralLoginByCode error:', err);
    res.status(500).json({ error: 'Server error verifying access code' });
  }
});











/**************************************************************************************************************************************************************************
 * /api/referralAuth
 **************************************************************************************************************************************************************************/
app.get('/api/referralAuth', async (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res.status(400).json({ error: 'Missing referral token' });
  }

  try {
    const refResult = await client.query(
      `SELECT id, employer_id, first_name, last_name, email, role, site, date_of_birth, used_at, can_submit
       FROM referrals
       WHERE token = $1`,
      [token]
    );
    if (refResult.rows.length === 0) {
      return res.status(404).json({ error: 'Referral not found' });
    }

    const refRow = refResult.rows[0];
    res.json({
      referralId: refRow.id,
      firstName: refRow.first_name,
      lastName: refRow.last_name,
      email: refRow.email,
      role: refRow.role,
      site: refRow.site,
      dateOfBirth: refRow.date_of_birth,
      canSubmit: refRow.can_submit
    });
  } catch (err) {
    console.error('/api/referralAuth error:', err);
    res.status(500).json({ error: 'Server error validating referral token' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/GenerateInvoice
 **************************************************************************************************************************************************************************/
app.post('/api/generateInvoice', async (req, res) => {
  const { company } = req.body;
  if (!company) return res.status(400).json({ error: 'Missing company' });

  try {
const result = await client.query(`
  SELECT 
    h.id, 
    COALESCE(r.first_name, u.first_name) AS first_name,
    COALESCE(r.last_name, u.last_name) AS last_name,
    COALESCE(r.date_of_birth, u.date_of_birth) AS date_of_birth,
    h.timestamp,
    $2::text AS rate
  FROM history h
  LEFT JOIN users u ON h.user_id = u.id
  LEFT JOIN referrals r ON h.referral_id = r.id
  LEFT JOIN users employer ON r.employer_id = employer.id
  WHERE COALESCE(u.company, employer.company) = $1
  ORDER BY h.timestamp DESC
`, [company, process.env.INVOICE_RATE]);


    const parser = new Parser({
      fields: ['id', 'first_name', 'last_name', 'date_of_birth', 'timestamp', 'rate']
    });
    const csv = parser.parse(result.rows);

    const invoicesDir = path.join(__dirname, 'invoices');
    if (!fs.existsSync(invoicesDir)) {
      fs.mkdirSync(invoicesDir, { recursive: true });
    }

    const filename = `invoice_${company.replace(/\s+/g, '_')}_${Date.now()}.csv`;
    const filepath = path.join(invoicesDir, filename);

    fs.writeFileSync(filepath, csv);

    res.download(filepath, filename, () => {
      fs.unlinkSync(filepath);
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error generating invoice' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/tables/:table (GET + PUT for admin table editing)
 **************************************************************************************************************************************************************************/
app.get('/api/tables/:table', async (req, res) => {
  const { table } = req.params;
  const SAFE_TABLES = [
    'brands', 'drugs', 'drugs_not_found', 'generics',
    'history', 'interactions', 'referrals', 'users'
  ];
  if (!SAFE_TABLES.includes(table)) {
    return res.status(403).json({ error: 'Table access not allowed' });
  }

  try {
    const result = await client.query(`SELECT * FROM ${table} ORDER BY id`);
    res.json(result.rows);
  } catch (err) {
    console.error(`/api/tables/${table} error:`, err);
    res.status(500).json({ error: 'Error retrieving table rows' });
  }
});

app.put('/api/tables/:table', async (req, res) => {
  const { table } = req.params;
  const { id, field, value } = req.body;

  const SAFE_TABLES = [
    'brands', 'drugs', 'drugs_not_found', 'generics',
    'history', 'interactions', 'referrals', 'users'
  ];
  if (!SAFE_TABLES.includes(table)) {
    return res.status(403).json({ error: 'Table access not allowed' });
  }

  if (!id || !field) {
    return res.status(400).json({ error: 'Missing id or field' });
  }

  try {
    const query = `UPDATE ${table} SET ${field} = $1 WHERE id = $2`;
    await client.query(query, [value, id]);
    res.json({ success: true });
  } catch (err) {
    console.error(`/api/tables/${table} update error:`, err);
    res.status(500).json({ error: 'Error updating field' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/accessCodeLogin
 **************************************************************************************************************************************************************************/
app.post('/api/accessCodeLogin', async (req, res) => {
  const {
    accessCode,
    first_name,
    last_name,
    email,
    role,
    site,
    date_of_birth
  } = req.body;

  if (!accessCode || !email || !first_name || !last_name) {
    return res.status(400).json({ error: 'Missing required fields.' });
  }

  try {
    // Match access code to a client
    const clientRes = await client.query(
      `SELECT id FROM clients WHERE access_code = $1`,
      [accessCode.trim()]
    );

    if (!clientRes.rows.length) {
      return res.status(401).json({ error: 'Invalid access code.' });
    }

    const client_id = clientRes.rows[0].id;

    // Find a referrer (non-admin, non-clinician) from this client
    const employerRes = await client.query(
      `SELECT id, email FROM users
       WHERE client_id = $1
         AND is_admin = false
         AND (category IS NULL OR category NOT IN ('Clinician'))
       LIMIT 1`,
      [client_id]
    );

    if (!employerRes.rows.length) {
      return res.status(404).json({ error: 'No referrer available for this company.' });
    }

    const employer_id = employerRes.rows[0].id;

    // Create referral record
    const { rows: refRows } = await client.query(
      `INSERT INTO referrals (
         employer_id, first_name, last_name, email, role, site, date_of_birth, token, can_submit
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, gen_random_uuid()::text, true)
       RETURNING token`,
      [
        employer_id,
        first_name.trim(),
        last_name.trim(),
        email.trim().toLowerCase(),
        role || null,
        site || null,
        date_of_birth || null
      ]
    );

    const token = refRows[0].token;
    res.json({ token });

  } catch (err) {
    console.error('/api/accessCodeLogin error:', err);
    res.status(500).json({ error: 'Server error during access code login.' });
  }
});











/**************************************************************************************************************************************************************************
 * /api/checkClientcode
 **************************************************************************************************************************************************************************/
app.post('/api/checkClientCode', async (req, res) => {
  const { code } = req.body;

  if (!code) {
    return res.status(400).json({ error: 'Missing code.' });
  }

  try {
    const result = await client.query(
      `SELECT id FROM clients WHERE access_code = $1`,
      [code.trim()]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Access code not found.' });
    }

    res.status(200).json({ valid: true });
  } catch (err) {
    console.error('/api/checkClientCode error:', err);
    res.status(500).json({ error: 'Server error validating code.' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/me
 **************************************************************************************************************************************************************************/
app.get('/api/me', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return;

  try {
    const result = await client.query(
      `SELECT 
         u.id, u.username, u.role, u.client_id, u.company,
         c.access_code AS client_access_code
       FROM users u
       JOIN clients c ON u.client_id = c.id
       WHERE u.id = $1`,
      [user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('/api/me error:', err);
    res.status(500).json({ error: 'Failed to fetch user info' });
  }
});











/**************************************************************************************************************************************************************************
 * SvelteKit Build "handler" (serves your Svelte app)
 **************************************************************************************************************************************************************************/
app.use(handler);

/**************************************************************************************************************************************************************************
 * START SERVER
 **************************************************************************************************************************************************************************/
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});