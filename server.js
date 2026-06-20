// server.js (Complete SQLite Version with Fixed Routing)
const express = require('express');
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 5000;

// 1. Establish SQLite Local File Database Connection
const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('❌ Database connection error:', err.message);
  } else {
    console.log('🚀 SQLite File Database connected smoothly.');
    initializeTables();
  }
});

// Create tables automatically if they don't exist yet
function initializeTables() {
  db.run(`CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    service TEXT NOT NULL,
    date TEXT NOT NULL,
    message TEXT,
    status TEXT DEFAULT 'Pending',
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL
  )`, () => {
    // Seed default admin account after table instantiation succeeds
    db.get(`SELECT * FROM admins WHERE username = 'admin'`, async (err, row) => {
      if (!row) {
        const hashedPassword = await bcrypt.hash('KantipurDental2026', 10);
        db.run(`INSERT INTO admins (username, password) VALUES ('admin', ?)`, [hashedPassword], () => {
          console.log('🔒 Default secure admin user initialized: [User: admin | Pass: KantipurDental2026]');
        });
      }
    });
  });
}

// 2. Configure Nodemailer Email Transporter
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});


// ─── DATA API ROUTES ───

// Handle Incoming Submissions from your Front-end Form
app.post('/api/appointments', (req, res) => {
  const { name, phone, service, date, message } = req.body;

  if (!name || !phone || !service || !date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const sql = `INSERT INTO appointments (name, phone, service, date, message) VALUES (?, ?, ?, ?, ?)`;
  
  db.run(sql, [name, phone, service, date, message], function (err) {
    if (err) {
      console.error(err.message);
      return res.status(500).json({ error: 'Database failed to save booking.' });
    }

    // Send Instant HTML Structured Email Alert
    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: process.env.EMAIL_USER,
      subject: `🦷 New Appointment Request: ${name}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 25px; border: 1px solid #e2ebe6; border-radius: 12px; max-width: 500px; background-color: #f8faf9;">
          <h2 style="color: #2d7a4f; margin-top: 0;">New Appointment Logged</h2>
          <hr style="border: 0; border-top: 1px solid #e2ebe6; margin: 15px 0;">
          <p><strong>Patient Name:</strong> ${name}</p>
          <p><strong>Phone:</strong> ${phone}</p>
          <p><strong>Service Requested:</strong> ${service}</p>
          <p><strong>Desired Date:</strong> ${date}</p>
          <p><strong>Notes:</strong> ${message || 'None provided'}</p>
        </div>
      `
    };

    transporter.sendMail(mailOptions, (error, info) => {
      if (error) console.error('📧 Email delivery issue:', error.message);
      else console.log('📧 Notification alert dispatched:', info.response);
    });

    res.status(201).json({ success: true, appointmentId: this.lastID });
  });
});

// Admin Authentication Entry Gate
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;

  db.get(`SELECT * FROM admins WHERE username = ?`, [username], async (err, admin) => {
    if (err || !admin) return res.status(401).json({ error: 'Invalid username or password' });

    const matchesReal = await bcrypt.compare(password, admin.password);
    if (!matchesReal) return res.status(401).json({ error: 'Invalid username or password' });

    const token = jwt.sign({ id: admin.id }, process.env.JWT_SECRET || 'FALLBACK_KEY', { expiresIn: '2h' });
    res.json({ success: true, token });
  });
});

// Protected Fetch Endpoint to Retrieve Bookings Matrix
app.get('/api/appointments', (req, res) => {
  const token = req.headers['authorization'];
  if (!token) return res.status(403).json({ error: 'Access denied. No token provided.' });

  try {
    jwt.verify(token, process.env.JWT_SECRET || 'FALLBACK_KEY');
    
    db.all(`SELECT * FROM appointments ORDER BY createdAt DESC`, [], (err, rows) => {
      if (err) return res.status(500).json({ error: 'Database fetch error' });
      res.json(rows);
    });
  } catch (e) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
  }
});


// ─── VISUAL FRONTEND ROUTING SECTION (LOOK HERE) ───

// This tells the server where your folder files live
app.use(express.static(__dirname));

// 1. When you go to http://localhost:5000/ -> Show the main home website page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'kantipur_dental_center.html'));
});

// 2. When you go to http://localhost:5000/admin.html -> Show the admin dashboard view
app.get('/admin.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});


// Start listening for web requests
app.listen(PORT, () => {
  console.log(`📡 Backend infrastructure active on: http://localhost:${PORT}`);
});