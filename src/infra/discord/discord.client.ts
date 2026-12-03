const SUPPRESS_EMBEDS = 1 << 2;

export async function sendToDiscord(
  webhookUrl: string,
  content: string,
  mentionUserIds: readonly string[],
) {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content,
      allowed_mentions: { users: mentionUserIds },
      flags: SUPPRESS_EMBEDS,
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Discord webhook returned ${response.status}: ${await response.text()}`,
    );
  }
}
