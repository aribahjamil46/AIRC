require('dotenv').config();
const express = require('express');
const session = require('express-session');
const flash = require('./middleware/flash');
const path = require('path');

const authRoutes = require('./routes/auth');
const applicantRoutes = require('./routes/applicant');
const adminRoutes = require('./routes/admin');
const { requireLogin } = require('./middleware/auth');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'fallback_dev_secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 8 // 8 hours
  }
}));
app.use(flash());

app.get('/', (req, res) => {
  if (req.session.user) {
    return res.redirect(req.session.user.role === 'admin' ? '/admin' : '/dashboard');
  }
  res.redirect('/login');
});

app.use('/', authRoutes);
app.use('/', applicantRoutes);
app.use('/', adminRoutes);

// Static "message from the lead" page — visible to any logged-in user
app.get('/message-from-lead', requireLogin, (req, res) => {
  res.render('message-from-lead', {
    title: 'A Message from the Lead',
    currentUser: req.session.user
  });
});

// 404
app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Not found',
    message: "The page you're looking for doesn't exist.",
    currentUser: req.session.user || null
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`AgenticAI Interns portal running at http://localhost:${PORT}`);
});
