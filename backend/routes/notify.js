const { sendSlackNotification } = require('../services/slack');
const { sendChatworkNotification } = require('../services/chatwork');
const {
  getSettings,
  updateInquiryNotification,
  logNotificationError,
  SOURCE_LABELS,
} = require('../models/inquiry');
const { classifyAndFormat, buildFormattedMessage } = require('../services/claude');

async function processInquiryNotification(inquiryData) {
  const settings = await getSettings();
  const {
    source,
    senderName,
    senderId,
    messageBody,
    receivedAt,
    dmLink,
    postUrl,
    mediaLabel,
    footerLink,
  } = inquiryData;

  const customerName = senderName || senderId || '不明';
  const label = mediaLabel || SOURCE_LABELS[source] || source;

  const { purpose, formattedMessage } = await classifyAndFormat({
    messageBody,
    customerName,
    mediaLabel: label,
    receivedAt,
    footerLink: footerLink || dmLink || (postUrl ? postUrl : 'HPより'),
  });

  return {
    purpose,
    formattedMessage,
    settings,
  };
}

async function sendNotifications(inquiry, formattedMessage) {
  const settings = await getSettings();
  const sourceLabel = SOURCE_LABELS[inquiry.source] || inquiry.source;
  const errors = [];
  let slackOk = false;
  let chatworkOk = false;

  if (settings.notifySlack) {
    try {
      await sendSlackNotification({
        webhookUrl: settings.slackWebhookUrl,
        formattedMessage,
        source: inquiry.source,
        sourceLabel,
      });
      slackOk = true;
    } catch (err) {
      errors.push({ channel: 'slack', message: err.message });
      await logNotificationError(inquiry.id, 'slack', err.message);
    }
  }

  if (settings.notifyChatwork) {
    try {
      await sendChatworkNotification({
        apiToken: settings.chatworkApiToken,
        roomId: settings.chatworkRoomId,
        formattedMessage,
        source: inquiry.source,
        sourceLabel,
      });
      chatworkOk = true;
    } catch (err) {
      errors.push({ channel: 'chatwork', message: err.message });
      await logNotificationError(inquiry.id, 'chatwork', err.message);
    }
  }

  const anyEnabled = settings.notifySlack || settings.notifyChatwork;
  const anySuccess = slackOk || chatworkOk;
  const status = !anyEnabled
    ? 'skipped'
    : errors.length === 0
      ? 'sent'
      : anySuccess
        ? 'partial'
        : 'failed';

  await updateInquiryNotification(inquiry.id, {
    status,
    errorLog: errors.length ? errors.map((e) => `${e.channel}: ${e.message}`).join('; ') : null,
    notifySlack: slackOk,
    notifyChatwork: chatworkOk,
  });

  return { status, errors, slackOk, chatworkOk };
}

async function sendTestNotification() {
  const settings = await getSettings();
  const sample = buildFormattedMessage({
    customerName: 'テストユーザー',
    mediaLabel: 'テスト通知',
    receivedAt: new Date(),
    purpose: 'その他',
    messageBody: 'これは通知テストです。設定が正しく動作しています。',
    footerLink: 'HPより',
  });

  const errors = [];

  if (settings.notifySlack) {
    try {
      await sendSlackNotification({
        webhookUrl: settings.slackWebhookUrl,
        formattedMessage: sample,
        source: 'hp_form',
        sourceLabel: 'テスト',
      });
    } catch (err) {
      errors.push({ channel: 'slack', message: err.message });
    }
  }

  if (settings.notifyChatwork) {
    try {
      await sendChatworkNotification({
        apiToken: settings.chatworkApiToken,
        roomId: settings.chatworkRoomId,
        formattedMessage: sample,
        source: 'hp_form',
        sourceLabel: 'テスト',
      });
    } catch (err) {
      errors.push({ channel: 'chatwork', message: err.message });
    }
  }

  if (!settings.notifySlack && !settings.notifyChatwork) {
    throw new Error('Slack または Chatwork のいずれかを有効にしてください');
  }

  if (errors.length > 0 && errors.length === (settings.notifySlack ? 1 : 0) + (settings.notifyChatwork ? 1 : 0)) {
    throw new Error(errors.map((e) => e.message).join('; '));
  }

  return { success: true, errors };
}

module.exports = {
  processInquiryNotification,
  sendNotifications,
  sendTestNotification,
};
