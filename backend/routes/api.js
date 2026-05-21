const express = require('express');
const { requireAuth } = require('./auth');
const {
  listInquiries,
  markAsRead,
  getSettings,
  updateSettings,
  listNotificationErrors,
} = require('../models/inquiry');
const { sendTestNotification } = require('./notify');

const router = express.Router();

router.use(requireAuth);

router.get('/inquiries', async (req, res) => {
  try {
    const source = req.query.source || 'all';
    const inquiries = await listInquiries({ source });
    res.json({ inquiries });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '一覧の取得に失敗しました' });
  }
});

router.patch('/inquiries/:id/read', async (req, res) => {
  try {
    const inquiry = await markAsRead(parseInt(req.params.id, 10));
    if (!inquiry) return res.status(404).json({ error: '見つかりません' });
    res.json({ inquiry });
  } catch (err) {
    res.status(500).json({ error: '更新に失敗しました' });
  }
});

router.get('/settings', async (req, res) => {
  try {
    const settings = await getSettings();
    res.json({
      slackWebhookUrl: maskSecret(settings.slackWebhookUrl),
      chatworkApiToken: maskSecret(settings.chatworkApiToken),
      chatworkRoomId: settings.chatworkRoomId,
      notifySlack: settings.notifySlack,
      notifyChatwork: settings.notifyChatwork,
      hasSlackWebhook: !!settings.slackWebhookUrl,
      hasChatworkToken: !!settings.chatworkApiToken,
    });
  } catch (err) {
    res.status(500).json({ error: '設定の取得に失敗しました' });
  }
});

router.put('/settings', express.json(), async (req, res) => {
  try {
    const data = {};
    if (req.body.slackWebhookUrl !== undefined && !isMasked(req.body.slackWebhookUrl)) {
      data.slackWebhookUrl = req.body.slackWebhookUrl;
    }
    if (req.body.chatworkApiToken !== undefined && !isMasked(req.body.chatworkApiToken)) {
      data.chatworkApiToken = req.body.chatworkApiToken;
    }
    if (req.body.chatworkRoomId !== undefined) {
      data.chatworkRoomId = req.body.chatworkRoomId;
    }
    if (req.body.notifySlack !== undefined) {
      data.notifySlack = !!req.body.notifySlack;
    }
    if (req.body.notifyChatwork !== undefined) {
      data.notifyChatwork = !!req.body.notifyChatwork;
    }

    const settings = await updateSettings(data);
    res.json({
      slackWebhookUrl: maskSecret(settings.slackWebhookUrl),
      chatworkApiToken: maskSecret(settings.chatworkApiToken),
      chatworkRoomId: settings.chatworkRoomId,
      notifySlack: settings.notifySlack,
      notifyChatwork: settings.notifyChatwork,
      success: true,
    });
  } catch (err) {
    res.status(500).json({ error: '設定の保存に失敗しました' });
  }
});

router.post('/settings/test', async (req, res) => {
  try {
    await sendTestNotification();
    res.json({ success: true, message: 'テスト通知を送信しました' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/errors', async (req, res) => {
  try {
    const errors = await listNotificationErrors();
    res.json({ errors });
  } catch (err) {
    res.status(500).json({ error: 'エラー一覧の取得に失敗しました' });
  }
});

function maskSecret(value) {
  if (!value) return '';
  if (value.length <= 8) return '********';
  return value.slice(0, 4) + '****' + value.slice(-4);
}

function isMasked(value) {
  return typeof value === 'string' && value.includes('****');
}

module.exports = router;
