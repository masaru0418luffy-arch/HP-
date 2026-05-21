const API = {
  async fetch(path, options = {}) {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });
    if (res.status === 401) {
      window.location.href = '/login.html';
      throw new Error('Unauthorized');
    }
    return res;
  },

  async get(path) {
    const res = await this.fetch(path);
    return res.json();
  },

  async post(path, body) {
    const res = await this.fetch(path, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.data = data;
      throw err;
    }
    return data;
  },

  async put(path, body) {
    const res = await this.fetch(path, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    return res.json();
  },

  async patch(path) {
    const res = await this.fetch(path, { method: 'PATCH' });
    return res.json();
  },
};

function formatDate(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function sourceBadgeClass(source) {
  const map = {
    instagram_dm: 'badge-dm',
    instagram_comment: 'badge-comment',
    instagram_story: 'badge-story',
    hp_form: 'badge-hp',
  };
  return map[source] || '';
}

function sourceIcon(source) {
  const map = {
    instagram_dm: '💬',
    instagram_comment: '📝',
    instagram_story: '📸',
    hp_form: '🏠',
  };
  return map[source] || '📩';
}

function showAlert(container, message, type = 'error') {
  const el = document.createElement('div');
  el.className = `alert alert-${type}`;
  el.textContent = message;
  container.prepend(el);
  setTimeout(() => el.remove(), 5000);
}

async function checkAuth() {
  try {
    const data = await API.get('/api/auth/check');
    if (!data.authenticated && !window.location.pathname.includes('login')) {
      window.location.href = '/login.html';
    }
    return data.authenticated;
  } catch {
    if (!window.location.pathname.includes('login')) {
      window.location.href = '/login.html';
    }
    return false;
  }
}

async function logout() {
  await API.post('/api/auth/logout', {});
  window.location.href = '/login.html';
}

window.SODesignApp = {
  API,
  formatDate,
  sourceBadgeClass,
  sourceIcon,
  showAlert,
  checkAuth,
  logout,
};
