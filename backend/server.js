const express = require('express');
const cors = require('cors');
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');

const app = express();
const port = 3000;

// Allow requests from your Svelte dev server (e.g. http://localhost:5173)
app.use(cors({
  origin: 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

// Postgres client
const client = new Client({
  user: 'postgres',
  host: 'localhost',
  database: 'drug_interactions', // Change if needed
  password: 'data',             // Change if needed
  port: 5432,
});
client.connect();

// SECRET used to sign JWT tokens (store in .env for production)
const JWT_SECRET = 'supersecret';

// ===================== USERS TABLE / AUTH =====================

// (A) CREATE ACCOUNT
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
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

    // 3) Insert user
    await client.query(
      'INSERT INTO users (username, password_hash) VALUES ($1, $2)',
      [username, passwordHash]
    );

    res.json({ message: 'Account created successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error registering user' });
  }
});

// (B) LOGIN
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Missing username or password' });
  }

  try {
    // 1) Find user in DB
    const userResult = await client.query(
      'SELECT id, password_hash FROM users WHERE username = $1',
      [username]
    );
    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    const { id, password_hash } = userResult.rows[0];

    // 2) Compare password
    const match = await bcrypt.compare(password, password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // 3) Create JWT
    const token = jwt.sign({ userId: id, username }, JWT_SECRET, {
      expiresIn: '1h',
    });

    // Return as an HTTP-only cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: false, 
      maxAge: 60 * 60 * 1000, 
    });
    res.json({ message: 'Login successful' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error logging in' });
  }
});

// Helper to verify JWT from cookies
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

// ===================== DRUGS / INTERACTIONS =====================

// DRUG SEARCH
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

// INTERACTION CHECK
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

// ===================== STORING HISTORY =====================

// We'll store each "Get Interactions" call in a "history" table for the user to see later
// You must create e.g.:
// CREATE TABLE IF NOT EXISTS history (
//   id SERIAL PRIMARY KEY,
//   user_id INT NOT NULL,
//   selected_drugs TEXT NOT NULL,
//   timestamp TIMESTAMP NOT NULL DEFAULT NOW()
// );

app.post('/api/history', async (req, res) => {
  // Protect this route with JWT
  const decoded = verifyToken(req, res);
  if (!decoded) return; // verifyToken already sent 401 if invalid

  // from request body, we expect an array of selected drug names
  const { selectedDrugs } = req.body;
  if (!Array.isArray(selectedDrugs) || selectedDrugs.length === 0) {
    return res.status(400).json({ error: 'No selectedDrugs array provided' });
  }
  try {
    // Convert array to a string, e.g. "Ibuprofen,Abacavir"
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

// GET HISTORY
app.get('/api/history', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  try {
    const result = await client.query(
      'SELECT id, selected_drugs, timestamp FROM history WHERE user_id = $1 ORDER BY timestamp DESC',
      [decoded.userId]
    );
    res.json(result.rows); // e.g. [ {id, selected_drugs, timestamp}, ...]
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching history' });
  }
});

// ===================== SERVER START =====================
app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});

// Example protected route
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

