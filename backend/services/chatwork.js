const SOURCE_ICONS = {
  instagram_dm: '💬',
  instagram_comment: '📝',
  instagram_story: '📸',
  hp_form: '🏠',
};

async function sendChatworkNotification({
  apiToken,
  roomId,
  formattedMessage,
  source,
  sourceLabel,
}) {
  if (!apiToken) {
    throw new Error('Chatwork API Token が設定されていません');
  }
  if (!roomId) {
    throw new Error('Chatwork Room ID が設定されていません');
  }

  const icon = SOURCE_ICONS[source] || '📩';
  const body = `[info][title]${icon} SO DESIGN 新規問い合わせ（${sourceLabel}）[/title]${formattedMessage}[/info]`;

  const res = await fetch(`https://api.chatwork.com/v2/rooms/${roomId}/messages`, {
    method: 'POST',
    headers: {
      'X-ChatWorkToken': apiToken,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ body }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Chatwork送信失敗: ${res.status} ${text}`);
  }

  return { success: true };
}

module.exports = { sendChatworkNotification };
