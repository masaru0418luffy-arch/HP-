const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('localhost')
    ? false
    : { rejectUnauthorized: false },
});

const SOURCES = {
  INSTAGRAM_DM: 'instagram_dm',
  INSTAGRAM_COMMENT: 'instagram_comment',
  INSTAGRAM_STORY: 'instagram_story',
  HP_FORM: 'hp_form',
};

const SOURCE_LABELS = {
  [SOURCES.INSTAGRAM_DM]: 'Instagram DM',
  [SOURCES.INSTAGRAM_COMMENT]: 'Instagramコメント',
  [SOURCES.INSTAGRAM_STORY]: 'Instagramストーリーズ返信',
  [SOURCES.HP_FORM]: 'HP問い合わせフォーム',
};

async function initDb() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS inquiries (
        id SERIAL PRIMARY KEY,
        source VARCHAR(50) NOT NULL,
        sender_name VARCHAR(255),
        sender_id VARCHAR(255),
        message_body TEXT NOT NULL,
        purpose VARCHAR(100),
        formatted_message TEXT,
        post_url TEXT,
        dm_link TEXT,
        received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        notify_slack BOOLEAN,
        notify_chatwork BOOLEAN,
        notification_status VARCHAR(50) DEFAULT 'pending',
        error_log TEXT,
        raw_data JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        slack_webhook_url TEXT,
        chatwork_api_token TEXT,
        chatwork_room_id TEXT,
        notify_slack BOOLEAN NOT NULL DEFAULT TRUE,
        notify_chatwork BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS notification_errors (
        id SERIAL PRIMARY KEY,
        inquiry_id INTEGER REFERENCES inquiries(id) ON DELETE SET NULL,
        channel VARCHAR(50) NOT NULL,
        error_message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
    `);
  } finally {
    client.release();
  }
}

async function getSettings() {
  const { rows } = await pool.query('SELECT * FROM settings WHERE id = 1');
  const row = rows[0] || {};
  return {
    slackWebhookUrl: row.slack_webhook_url || process.env.SLACK_WEBHOOK_URL || '',
    chatworkApiToken: row.chatwork_api_token || process.env.CHATWORK_API_TOKEN || '',
    chatworkRoomId: row.chatwork_room_id || process.env.CHATWORK_ROOM_ID || '',
    notifySlack: row.notify_slack ?? true,
    notifyChatwork: row.notify_chatwork ?? false,
  };
}

async function updateSettings(data) {
  await pool.query(
    `UPDATE settings SET
      slack_webhook_url = COALESCE($1, slack_webhook_url),
      chatwork_api_token = COALESCE($2, chatwork_api_token),
      chatwork_room_id = COALESCE($3, chatwork_room_id),
      notify_slack = COALESCE($4, notify_slack),
      notify_chatwork = COALESCE($5, notify_chatwork),
      updated_at = NOW()
    WHERE id = 1`,
    [
      data.slackWebhookUrl ?? null,
      data.chatworkApiToken ?? null,
      data.chatworkRoomId ?? null,
      data.notifySlack ?? null,
      data.notifyChatwork ?? null,
    ]
  );
  return getSettings();
}

async function createInquiry(data) {
  const {
    source,
    senderName,
    senderId,
    messageBody,
    purpose,
    formattedMessage,
    postUrl,
    dmLink,
    receivedAt,
    rawData,
  } = data;

  const { rows } = await pool.query(
    `INSERT INTO inquiries (
      source, sender_name, sender_id, message_body, purpose,
      formatted_message, post_url, dm_link, received_at, raw_data
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *`,
    [
      source,
      senderName || null,
      senderId || null,
      messageBody,
      purpose || null,
      formattedMessage || null,
      postUrl || null,
      dmLink || null,
      receivedAt || new Date(),
      rawData || null,
    ]
  );
  return mapInquiry(rows[0]);
}

async function updateInquiryNotification(id, { status, errorLog, notifySlack, notifyChatwork }) {
  await pool.query(
    `UPDATE inquiries SET
      notification_status = COALESCE($2, notification_status),
      error_log = COALESCE($3, error_log),
      notify_slack = COALESCE($4, notify_slack),
      notify_chatwork = COALESCE($5, notify_chatwork)
    WHERE id = $1`,
    [id, status, errorLog, notifySlack, notifyChatwork]
  );
}

async function logNotificationError(inquiryId, channel, errorMessage) {
  await pool.query(
    'INSERT INTO notification_errors (inquiry_id, channel, error_message) VALUES ($1, $2, $3)',
    [inquiryId, channel, errorMessage]
  );
}

async function listInquiries({ source, limit = 100, offset = 0 } = {}) {
  let query = 'SELECT * FROM inquiries';
  const params = [];
  if (source && source !== 'all') {
    params.push(source);
    query += ` WHERE source = $${params.length}`;
  }
  query += ' ORDER BY received_at DESC';
  params.push(limit);
  query += ` LIMIT $${params.length}`;
  params.push(offset);
  query += ` OFFSET $${params.length}`;

  const { rows } = await pool.query(query, params);
  return rows.map(mapInquiry);
}

async function markAsRead(id) {
  const { rows } = await pool.query(
    'UPDATE inquiries SET is_read = TRUE WHERE id = $1 RETURNING *',
    [id]
  );
  return rows[0] ? mapInquiry(rows[0]) : null;
}

async function listNotificationErrors(limit = 50) {
  const { rows } = await pool.query(
    `SELECT ne.*, i.source, i.sender_name
     FROM notification_errors ne
     LEFT JOIN inquiries i ON i.id = ne.inquiry_id
     ORDER BY ne.created_at DESC
     LIMIT $1`,
    [limit]
  );
  return rows;
}

function mapInquiry(row) {
  if (!row) return null;
  return {
    id: row.id,
    source: row.source,
    sourceLabel: SOURCE_LABELS[row.source] || row.source,
    senderName: row.sender_name,
    senderId: row.sender_id,
    messageBody: row.message_body,
    purpose: row.purpose,
    formattedMessage: row.formatted_message,
    postUrl: row.post_url,
    dmLink: row.dm_link,
    receivedAt: row.received_at,
    isRead: row.is_read,
    notificationStatus: row.notification_status,
    errorLog: row.error_log,
    createdAt: row.created_at,
  };
}

module.exports = {
  pool,
  initDb,
  SOURCES,
  SOURCE_LABELS,
  getSettings,
  updateSettings,
  createInquiry,
  updateInquiryNotification,
  logNotificationError,
  listInquiries,
  markAsRead,
  listNotificationErrors,
};
