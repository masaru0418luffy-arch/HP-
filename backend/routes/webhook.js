const express = require('express');
const crypto = require('crypto');
const {
  createInquiry,
  SOURCES,
  SOURCE_LABELS,
} = require('../models/inquiry');
const { processInquiryNotification, sendNotifications } = require('./notify');

const router = express.Router();

function verifySignature(req, res, buf) {
  if (!process.env.META_APP_SECRET) return;

  const signature = req.headers['x-hub-signature-256'];
  if (!signature) {
    const err = new Error('Missing X-Hub-Signature-256');
    err.status = 403;
    throw err;
  }
  const expected =
    'sha256=' +
    crypto.createHmac('sha256', process.env.META_APP_SECRET).update(buf).digest('hex');
  if (signature !== expected) {
    const err = new Error('Invalid signature');
    err.status = 403;
    throw err;
  }
}

router.get('/instagram', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.META_VERIFY_TOKEN) {
    console.log('Webhook verified');
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

async function fetchInstagramUser(userId) {
  const token = process.env.META_PAGE_ACCESS_TOKEN;
  if (!token || !userId) return { name: null, username: null };

  try {
    const url = `https://graph.facebook.com/v21.0/${userId}?fields=name,username&access_token=${token}`;
    const res = await fetch(url);
    if (!res.ok) return { name: null, username: null };
    const data = await res.json();
    return {
      name: data.name || data.username || null,
      username: data.username || null,
    };
  } catch {
    return { name: null, username: null };
  }
}

function buildDmLink(senderId) {
  if (!senderId) return 'https://www.instagram.com/direct/inbox/';
  return `https://www.instagram.com/direct/t/${senderId}/`;
}

async function handleMessagingEvent(event) {
  const senderId = event.sender?.id;
  const message = event.message;
  if (!message) return null;

  const user = await fetchInstagramUser(senderId);
  const customerName = user.username ? `@${user.username}` : user.name || senderId || '不明';

  let source = SOURCES.INSTAGRAM_DM;
  let messageBody = '';
  let mediaLabel = SOURCE_LABELS[SOURCES.INSTAGRAM_DM];
  let postUrl = null;

  if (message.story_reply || message.reply_to?.story) {
    source = SOURCES.INSTAGRAM_STORY;
    mediaLabel = SOURCE_LABELS[SOURCES.INSTAGRAM_STORY];
    const story = message.story_reply || message.reply_to?.story;
    messageBody =
      message.text ||
      story?.text ||
      (message.attachments?.[0]?.payload?.story_media_url ? '[ストーリーズへの返信]' : '[メディア返信]');
    if (story?.url) postUrl = story.url;
  } else if (message.text) {
    messageBody = message.text;
  } else if (message.attachments?.length) {
    const att = message.attachments[0];
    if (att.type === 'story_mention' || att.payload?.story_media_url) {
      source = SOURCES.INSTAGRAM_STORY;
      mediaLabel = SOURCE_LABELS[SOURCES.INSTAGRAM_STORY];
    }
    messageBody = att.payload?.url || `[${att.type}添付]`;
  } else {
    return null;
  }

  const receivedAt = event.timestamp ? new Date(event.timestamp) : new Date();
  const dmLink = buildDmLink(senderId);

  const { purpose, formattedMessage } = await processInquiryNotification({
    source,
    senderName: customerName,
    senderId,
    messageBody,
    receivedAt,
    dmLink,
    postUrl,
    mediaLabel,
    footerLink: dmLink,
  });

  const inquiry = await createInquiry({
    source,
    senderName: customerName,
    senderId,
    messageBody,
    purpose,
    formattedMessage,
    postUrl,
    dmLink,
    receivedAt,
    rawData: event,
  });

  await sendNotifications(inquiry, formattedMessage);
  return inquiry;
}

async function handleCommentChange(value) {
  const from = value.from || {};
  const senderId = from.id;
  const user = await fetchInstagramUser(senderId);
  const customerName = user.username
    ? `@${user.username}`
    : from.username
      ? `@${from.username}`
      : user.name || from.name || senderId || '不明';

  const messageBody = value.text || '';
  if (!messageBody) return null;

  const mediaId = value.media?.id || value.id;
  const postUrl = mediaId
    ? `https://www.instagram.com/p/${mediaId}/`
    : 'https://www.instagram.com/so__design__/';

  const receivedAt = value.created_time
    ? new Date(value.created_time * 1000)
    : new Date();

  const source = SOURCES.INSTAGRAM_COMMENT;
  const mediaLabel = SOURCE_LABELS[source];

  const { purpose, formattedMessage } = await processInquiryNotification({
    source,
    senderName: customerName,
    senderId,
    messageBody,
    receivedAt,
    postUrl,
    mediaLabel,
    footerLink: postUrl,
  });

  const inquiry = await createInquiry({
    source,
    senderName: customerName,
    senderId,
    messageBody,
    purpose,
    formattedMessage,
    postUrl,
    dmLink: null,
    receivedAt,
    rawData: value,
  });

  await sendNotifications(inquiry, formattedMessage);
  return inquiry;
}

router.post('/instagram', express.json({ verify: verifySignature }), async (req, res) => {
  try {
    if (req.body.object !== 'instagram' && req.body.object !== 'page') {
      return res.sendStatus(404);
    }

    const entries = req.body.entry || [];
    for (const entry of entries) {
      if (entry.messaging) {
        for (const event of entry.messaging) {
          await handleMessagingEvent(event);
        }
      }
      if (entry.changes) {
        for (const change of entry.changes) {
          if (change.field === 'comments' && change.value) {
            await handleCommentChange(change.value);
          }
        }
      }
    }

    res.sendStatus(200);
  } catch (err) {
    console.error('Webhook processing error:', err);
    res.sendStatus(err.status || 500);
  }
});

module.exports = { router, verifySignature };
