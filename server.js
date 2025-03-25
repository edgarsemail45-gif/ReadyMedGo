/****************************************************
 * server.js (ESM with Express + SvelteKit handler)
 ****************************************************/
import 'dotenv/config';  // for loading .env in ESM
import express from 'express';
import cors from 'cors';
import pkg from 'pg';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import nodemailer from 'nodemailer';
import { handler } from './build/handler.js';
import { Document, Packer, Paragraph, TextRun } from "docx";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import os from "os";



const { Client } = pkg;
const app = express();
const port = process.env.PORT || 3000;


/** Middlewares **/
app.use(cors({
  origin: 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());
app.use(cookieParser());

/** Connect to Postgres **/
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('.postgres.database.azure.com')
    ? { rejectUnauthorized: false }
    : false
});
client.connect();

/** SECRET for signing JWT **/
const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';

/** Helper to verify JWT from cookies **/
function verifyToken(req, res) {
  const token = req.cookies.token;
  if (!token) {
    res.status(401).json({ error: 'No token. Unauthorized.' });
    return null;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded; // { userId, username, iat, exp }
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
    return null;
  }
}

/****************************************************
 * Setup Nodemailer Transport
 ****************************************************/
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

/****************************************************
 * CREATE ACCOUNT (REGISTER)
 ****************************************************/
/****************************************************
 * CREATE ACCOUNT (REGISTER)
 ****************************************************/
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
    // NEW FIELDS
    firstName, // <-- capture from req.body
    lastName   // <-- capture from req.body
  } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Missing username or password' });
  }

  try {
    // 1) Check if username already in use
    const checkResult = await client.query(
      'SELECT id FROM users WHERE username = $1',
      [username]
    );
    if (checkResult.rows.length > 0) {
      return res.status(400).json({ error: 'Username already taken' });
    }

    // 2) Hash the password
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // 3) Insert user with new fields
    await client.query(
      `INSERT INTO users
       (username,
        password_hash,
        is_employee,
        company,
        role,
        site,
        email,
        date_of_birth,
        first_name,
        last_name
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        username,
        passwordHash,
        !!isEmployee,
        company || null,
        role || null,
        site || null,
        email || null,
        dateOfBirth || null,
        firstName || null,  // new
        lastName || null    // new
      ]
    );

    res.json({ message: 'Account created successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error registering user' });
  }
});


/****************************************************
 * LOGIN
 ****************************************************/
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Missing username or password' });
  }

  try {
    // 1) Find user in DB (now retrieving is_admin)
    const userResult = await client.query(
      'SELECT id, password_hash, is_admin FROM users WHERE username = $1',
      [username]
    );
    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    const { id, password_hash, is_admin } = userResult.rows[0];

    // 2) Compare password
    const match = await bcrypt.compare(password, password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // 3) Create JWT (optionally, you could also embed is_admin in the token)
    const token = jwt.sign({ userId: id, username, is_admin }, JWT_SECRET, {
      expiresIn: '1h'
    });

    // 4) Return as an HTTP-only cookie and include is_admin in the response JSON
    res.cookie('token', token, {
      httpOnly: true,
      secure: false, // set to true in production with HTTPS
      maxAge: 60 * 60 * 1000
    });
    res.json({ message: 'Login successful', is_admin });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error logging in' });
  }
});


/****************************************************
 * /api/search
 ****************************************************/
app.get('/api/search', async (req, res) => {
  const searchQuery = req.query.query;
  try {
    const result = await client.query(
      'SELECT * FROM drugs WHERE name ILIKE $1',
      [`%${searchQuery}%`]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).send('Error searching drugs');
  }
});



/****************************************************
 * /api/interactions
 ****************************************************/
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

/****************************************************
 * /api/history (POST => save, GET => fetch)
 ****************************************************/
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
      'SELECT id, selected_drugs, timestamp FROM history WHERE user_id = $1 ORDER BY timestamp DESC',
      [decoded.userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching history' });
  }
});

/****************************************************
 * /api/history/batch
 * Insert multiple history rows in a single request
 ****************************************************/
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

/****************************************************
 * /api/user (checks if user is employer or employee)
 ****************************************************/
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

/****************************************************
 * /api/employees
 * Return list of REFERRALS that this employer created
 ****************************************************/
app.get('/api/employees', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  try {
    // 1) Confirm the logged-in user is an employer
    const employerResult = await client.query(
      `SELECT id FROM users
       WHERE id = $1 AND is_employee = false`,
      [decoded.userId]
    );
    if (employerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Employer not found or not an employer account' });
    }

    // 2) Query from referrals, using employer_id = decoded.userId
    //    (Because the referral table has employer_id pointing to who created it.)
    //    Use negative user_id = -referral.id for interactions (dummy user).
    const referralsResult = await client.query(
      `SELECT
         id,
         first_name,
         last_name,
         role,
         site,
         email,
         date_of_birth,
         /* For each referral, we see if there's any interaction history
            stored under user_id = -(referral.id). We'll pick the max timestamp
            as 'most_recent_reaction_date'. */
         (
           SELECT MAX(timestamp)
           FROM history
           WHERE user_id = -referrals.id
         ) AS most_recent_reaction_date
       FROM referrals
       WHERE employer_id = $1
       ORDER BY id ASC`,
      [decoded.userId]
    );

    res.json(referralsResult.rows);
  } catch (err) {
    console.error('/api/employees error:', err);
    res.status(500).json({ error: 'Server error fetching referrals (employees)' });
  }
});


/****************************************************
 * /api/employeeInteractions
 * Return list of interactions for a referral (dummyUserId = -referralId)
 ****************************************************/
app.get('/api/employeeInteractions', async (req, res) => {
  console.log('/api/employeeInteractions was called!');
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const empId = req.query.empId; // This is the referral's "id"
  console.log('empId:', empId);
  if (!empId) {
    return res.status(400).json({ error: 'Missing employee (referral) ID (empId)' });
  }

  try {
    // 1) Verify the referral belongs to the logged-in employer
    const refCheck = await client.query(
      `SELECT employer_id FROM referrals WHERE id = $1`,
      [empId]
    );
    if (refCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Referral not found' });
    }
    const { employer_id } = refCheck.rows[0];
    if (employer_id !== decoded.userId) {
      return res.status(403).json({ error: 'Not authorized to view this referral' });
    }

    // 2) Interactions are stored under user_id = -(referral.id)
    const dummyUserId = -Number(empId);
    const result = await client.query(
      `SELECT
         id,
         selected_drugs,
         severity AS level,
         timestamp
       FROM history
       WHERE user_id = $1
       ORDER BY timestamp DESC`,
      [dummyUserId]
    );
    console.log('Found interactions for referral:', result.rows);
    res.json(result.rows);
  } catch (err) {
    console.error('/api/employeeInteractions error:', err);
    res.status(500).json({ error: 'Server error fetching referral interactions' });
  }
});

/****************************************************
 * New Referral Endpoints
 ****************************************************/

/* 
   /api/createReferral
   - Called by the employer to create a referral.
   - Inserts a row into the referrals table (with site and date_of_birth)
   - Sends an email with a referral link.
*/
app.post('/api/createReferral', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { firstName, lastName, email, role, site, dateOfBirth } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Missing email' });
  }

  try {
    const token = Math.random().toString(36).substring(2) + Date.now().toString(36);
    const insertQuery = `
      INSERT INTO referrals (employer_id, token, first_name, last_name, email, role, site, date_of_birth)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, token
    `;
    const insertValues = [decoded.userId, token, firstName || null, lastName || null, email, role || null, site || null, dateOfBirth || null];
    const result = await client.query(insertQuery, insertValues);
    const referralToken = result.rows[0].token;
    // Read from an environment variable, or default to local for dev
    const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
    const referralLink = `${FRONTEND_URL}/tool?ref=${referralToken}`;


    const mailOptions = {
      from: process.env.SMTP_FROM || 'noreply@yourapp.com',
      to: email,
      subject: 'Your ReadyMedGo Tool Link',
      html: `<p>Hello ${firstName || ''},</p>
             <p>Your employer has invited you to use the ReadyMedGo tool.</p>
             <p>Please click <a href="${referralLink}">this link</a> to get started.</p>`
    };

    await transporter.sendMail(mailOptions);
    res.json({ message: 'Referral created and email sent.' });
  } catch (err) {
    console.error('/api/createReferral error:', err);
    res.status(500).json({ error: 'Server error creating referral' });
  }
});

/*
   /api/referralAuth
   - Called by the Tool page if a referral token is present.
   - Checks the referrals table and returns referral context.
*/
app.get('/api/referralAuth', async (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res.status(400).json({ error: 'Missing referral token' });
  }

  try {
    const refResult = await client.query(
      `SELECT id, employer_id, first_name, last_name, email, role, site, date_of_birth, used_at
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
      dateOfBirth: refRow.date_of_birth
    });
  } catch (err) {
    console.error('/api/referralAuth error:', err);
    res.status(500).json({ error: 'Server error validating referral token' });
  }
});

/*
   /api/referralSubmit
   - Called by the Tool page’s “Submit” button when in referral mode.
   - Inserts each interaction from the referral submission into history.
*/
app.post('/api/referralSubmit', async (req, res) => {
  const { token, interactions } = req.body;
  if (!token || !Array.isArray(interactions)) {
    return res.status(400).json({ error: 'Missing token or interactions array' });
  }

  try {
    const refRes = await client.query(
      `SELECT id, used_at FROM referrals WHERE token = $1`,
      [token]
    );
    if (refRes.rows.length === 0) {
      return res.status(404).json({ error: 'Invalid referral token' });
    }
    const referral = refRes.rows[0];
    // Here, we use a dummy user_id (e.g. negative referral id) for referral submissions.
    // Alternatively, you could create a new user record.
    const dummyUserId = -referral.id;

    for (const item of interactions) {
      const { selectedDrugs, severity } = item;
      await client.query(
        `INSERT INTO history (user_id, selected_drugs, severity) VALUES ($1, $2, $3)`,
        [dummyUserId, selectedDrugs, severity || 'unknown']
      );
    }

    // Optionally mark the referral as used:
    // await client.query(`UPDATE referrals SET used_at = NOW() WHERE id = $1`, [referral.id]);

    res.json({ message: 'Referral submission saved' });
  } catch (err) {
    console.error('/api/referralSubmit error:', err);
    res.status(500).json({ error: 'Server error saving referral submission' });
  }
});



/****************************************************
 * /api/referrers
 ****************************************************/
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

/****************************************************
 * /api/companies
 ****************************************************/
app.get('/api/companies', async (req, res) => {
  try {
    // optional: verifyToken(req, res) if you want to require login
    const result = await client.query(`
      SELECT
        COALESCE(u.company, '') AS company,
        COUNT(h.id)::int AS usage
      FROM users u
      LEFT JOIN history h
        ON h.user_id = u.id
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

/****************************************************
 * /api/companyUsers
 * Returns all non-admin users for the specified company.
 ****************************************************/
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

/****************************************************
 * '/api/drugsNotFound'
 * Drugs Not Found Route
 ****************************************************/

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
    res.json({ message: 'Submission recorded', record: result.rows[0] });
  } catch (err) {
    console.error('Error inserting drug not found:', err);
    res.status(500).json({ error: 'Server error inserting record' });
  }
});

/****************************************************
 * '/api/drugsNotFound/all'
 * Returns all drugs not found
 ****************************************************/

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

/****************************************************
 * /api/drugLevel — returns level_value for drug IDs
 ****************************************************/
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

/****************************************************
 * Miscellaneous Routes
 ****************************************************/
app.get('/robots933456.txt', (req, res) => {
  res.type('text/plain').send('User-agent: *\nDisallow: ');
});

app.get('/api/protected', (req, res) => {
  const token = req.cookies.token;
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


/****************************************************
 * /api/sendReport — Sends correct pre-generated report by type
 ****************************************************/


app.post('/api/sendReport', async (req, res) => {
  const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
  const tokenFromCookie = req.cookies.token;
  
  const { reportType, responses, referralToken } = req.body;

  if (typeof reportType !== 'number' || reportType < 0 || reportType > 7) {
    return res.status(400).json({ error: 'Invalid reportType (must be 0–7)' });
  }

  let email, firstName;

  try {
    if (tokenFromCookie) {
      const decoded = jwt.verify(tokenFromCookie, JWT_SECRET);
      const result = await client.query(
        'SELECT email, first_name FROM users WHERE id = $1',
        [decoded.userId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      ({ email, first_name: firstName } = result.rows[0]);
    } else if (referralToken) {
      const refResult = await client.query(
        'SELECT email, first_name FROM referrals WHERE token = $1',
        [referralToken]
      );
      if (refResult.rows.length === 0) {
        return res.status(404).json({ error: 'Referral not found' });
      }
      ({ email, first_name: firstName } = refResult.rows[0]);
    } else {
      return res.status(401).json({ error: 'Unauthorized: No token or referral provided' });
    }

    const attachmentPath = path.join(__dirname, `reports/report_type_${reportType}.docx`);
    if (!fs.existsSync(attachmentPath)) {
      return res.status(500).json({ error: 'Report file missing on server' });
    }

    const mailOptions = {
      from: process.env.SMTP_FROM || 'noreply@yourapp.com',
      to: email,
      subject: `ReadyMedGo Report Type ${reportType}`,
      text: `Hi ${firstName || ''},\n\nPlease find your report attached.\n\nRegards,\nReadyMedGo`,
      attachments: [{ filename: `report_type_${reportType}.docx`, path: attachmentPath }]
    };

    await transporter.sendMail(mailOptions);
    res.json({ message: `Report ${reportType} sent to ${email}` });
  } catch (err) {
    console.error('/api/sendReport error:', err);
    res.status(500).json({ error: 'Server error sending report' });
  }
});


/****************************************************
 * SvelteKit Build "handler" (serves your Svelte app)
 ****************************************************/
app.use(handler);

/****************************************************
 * START SERVER
 ****************************************************/
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
