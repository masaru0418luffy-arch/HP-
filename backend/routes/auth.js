const express = require('express');

const router = express.Router();

function requireAuth(req, res, next) {
  if (req.session?.authenticated) {
    return next();
  }
  if (req.path.startsWith('/api/')) {
    return res.status(401).json({ error: '認証が必要です' });
  }
  return res.redirect('/login.html');
}

router.post('/login', express.json(), (req, res) => {
  const { password } = req.body;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminPassword) {
    return res.status(500).json({ error: 'ADMIN_PASSWORD が設定されていません' });
  }

  if (password === adminPassword) {
    req.session.authenticated = true;
    return res.json({ success: true });
  }

  return res.status(401).json({ error: 'パスワードが正しくありません' });
});

router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: 'ログアウトに失敗しました' });
    res.clearCookie('connect.sid');
    res.json({ success: true });
  });
});

router.get('/check', (req, res) => {
  res.json({ authenticated: !!req.session?.authenticated });
});

module.exports = { router, requireAuth };
