function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  res.locals.currentUser = req.session.user;
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  if (req.session.user.role !== 'admin') {
    return res.status(403).render('error', {
      title: 'Access denied',
      message: "You don't have permission to view this page.",
      currentUser: req.session.user
    });
  }
  res.locals.currentUser = req.session.user;
  next();
}

// If already logged in, skip the login page and go straight to the right dashboard
function redirectIfLoggedIn(req, res, next) {
  if (req.session.user) {
    return res.redirect(req.session.user.role === 'admin' ? '/admin' : '/dashboard');
  }
  next();
}

module.exports = { requireLogin, requireAdmin, redirectIfLoggedIn };
