/**
 * Strips HTML and Markdown to get a clean text preview.
 * Also removes content inside <style> and <script> tags.
 */
export function getBlogPreview(content: string, contentType: 'markdown' | 'html' = 'markdown', maxLength: number = 150): string {
  if (!content) return '';

  let cleanText = '';

  if (contentType === 'html') {
    // 1. Remove <style>, <script>, and <title> tags and their content
    cleanText = content.replace(/<(style|script|title)[^>]*>[\s\S]*?<\/\1>/gi, '');
    // 2. Remove all other HTML tags
    cleanText = cleanText.replace(/<[^>]*>/g, ' ');
    // 3. Decode common HTML entities (optional but good)
    cleanText = cleanText.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  } else {
    // Markdown: remove formatting characters and links
    cleanText = content
      .replace(/[#*`]/g, '')
      .replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/!\[.*?\]\(.*?\)/g, '');
  }

  // Clean up whitespace
  cleanText = cleanText.replace(/\s+/g, ' ').trim();

  if (cleanText.length <= maxLength) return cleanText;
  return cleanText.substring(0, maxLength) + '...';
}

/**
 * Estimates reading time in minutes at ~200 words per minute (minimum 1 minute).
 */
export function calculateReadingTimeMinutes(
  content: string,
  contentType: 'markdown' | 'html' = 'markdown',
  wordsPerMinute: number = 200
): number {
  if (!content || !content.trim()) return 1;

  let cleanText = content;
  if (contentType === 'html') {
    cleanText = cleanText
      .replace(/<(style|script|title|svg)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&[a-z]+;/gi, ' ');
  } else {
    cleanText = cleanText
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#*`_>~]/g, ' ')
      .replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/!\[.*?\]\(.*?\)/g, ' ');
  }

  const words = cleanText
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean).length;

  return Math.max(1, Math.ceil(words / wordsPerMinute));
}

