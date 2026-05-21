const SOURCE_ICONS = {
  instagram_dm: '💬',
  instagram_comment: '📝',
  instagram_story: '📸',
  hp_form: '🏠',
};

async function sendSlackNotification({ webhookUrl, formattedMessage, source, sourceLabel }) {
  if (!webhookUrl) {
    throw new Error('Slack Webhook URL が設定されていません');
  }

  const icon = SOURCE_ICONS[source] || '📩';
  const lines = formattedMessage.split('\n');
  const header = `${icon} *SO DESIGN 新規問い合わせ*（${sourceLabel}）`;

  const blocks = [
    {
      type: 'section',
      text: { type: 'mrkdwn', text: header },
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: '```' + formattedMessage + '```',
      },
    },
  ];

  const footerLine = lines[lines.length - 1];
  if (footerLine && (footerLine.startsWith('http') || footerLine.includes('instagram.com'))) {
    blocks.push({
      type: 'section',
      text: { type: 'mrkdwn', text: `<${footerLine.trim()}|DMを開く>` },
    });
  }

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ blocks }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Slack送信失敗: ${res.status} ${body}`);
  }

  return { success: true };
}

module.exports = { sendSlackNotification, SOURCE_ICONS };
