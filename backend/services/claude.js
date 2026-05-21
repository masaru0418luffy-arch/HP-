const Anthropic = require('@anthropic-ai/sdk');

const PURPOSES = ['見学会予約', '新築相談', 'リフォーム相談', '資料請求', 'その他'];

function formatDateTime(date) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildFormattedMessage({
  customerName,
  mediaLabel,
  receivedAt,
  purpose,
  messageBody,
  footerLink,
}) {
  const footer = footerLink || 'HPより';
  return `顧客名：${customerName}
・媒体：${mediaLabel}
・日時：${formatDateTime(receivedAt)}
・目的：${purpose}
・内容：
${messageBody}

${footer}`;
}

async function classifyAndFormat({ messageBody, customerName, mediaLabel, receivedAt, footerLink }) {
  const fallbackPurpose = 'その他';

  if (!process.env.ANTHROPIC_API_KEY) {
    return {
      purpose: fallbackPurpose,
      formattedMessage: buildFormattedMessage({
        customerName,
        mediaLabel,
        receivedAt,
        purpose: fallbackPurpose,
        messageBody,
        footerLink,
      }),
      usedFallback: true,
    };
  }

  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const prompt = `以下はSO DESIGN株式会社（建築事務所）への問い合わせメッセージです。
メッセージの目的を『見学会予約』『新築相談』『リフォーム相談』『資料請求』『その他』
のいずれかに分類し、目的フィールドに入れてください。
本文はそのまま維持してください。
分類結果のみをJSON形式で返してください。形式: {"purpose": "分類名"}
メッセージ：${messageBody}`;

    const response = await client.messages.create({
      model: 'claude-3-5-haiku-20241022',
      max_tokens: 256,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('');

    let purpose = fallbackPurpose;
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (PURPOSES.includes(parsed.purpose)) {
        purpose = parsed.purpose;
      }
    } else {
      for (const p of PURPOSES) {
        if (text.includes(p)) {
          purpose = p;
          break;
        }
      }
    }

    return {
      purpose,
      formattedMessage: buildFormattedMessage({
        customerName,
        mediaLabel,
        receivedAt,
        purpose,
        messageBody,
        footerLink,
      }),
      usedFallback: false,
    };
  } catch (err) {
    console.error('Claude API error:', err.message);
    return {
      purpose: fallbackPurpose,
      formattedMessage: buildFormattedMessage({
        customerName,
        mediaLabel,
        receivedAt,
        purpose: fallbackPurpose,
        messageBody,
        footerLink,
      }),
      usedFallback: true,
      error: err.message,
    };
  }
}

module.exports = {
  classifyAndFormat,
  buildFormattedMessage,
  formatDateTime,
  PURPOSES,
};
