const express = require('express');
const { createInquiry, SOURCES, SOURCE_LABELS } = require('../models/inquiry');
const { processInquiryNotification, sendNotifications } = require('./notify');

const router = express.Router();

router.post('/', express.json(), async (req, res) => {
  try {
    const { name, email, message } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'お問い合わせ内容は必須です' });
    }

    const senderName = name?.trim() || '（名前未入力）';
    const emailPart = email?.trim() ? `\nメール：${email.trim()}` : '';
    const messageBody = message.trim() + emailPart;
    const receivedAt = new Date();
    const source = SOURCES.HP_FORM;
    const mediaLabel = SOURCE_LABELS[source];

    const { purpose, formattedMessage } = await processInquiryNotification({
      source,
      senderName,
      senderId: email || null,
      messageBody,
      receivedAt,
      mediaLabel,
      footerLink: 'HPより',
    });

    const inquiry = await createInquiry({
      source,
      senderName,
      senderId: email || null,
      messageBody,
      purpose,
      formattedMessage,
      postUrl: null,
      dmLink: null,
      receivedAt,
      rawData: { name, email, message },
    });

    const notifyResult = await sendNotifications(inquiry, formattedMessage);

    res.status(201).json({
      success: true,
      id: inquiry.id,
      notification: notifyResult,
    });
  } catch (err) {
    console.error('Contact form error:', err);
    res.status(500).json({ error: '問い合わせの処理に失敗しました' });
  }
});

module.exports = router;
