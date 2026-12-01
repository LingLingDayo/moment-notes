import { Lexer, type Token, type Tokens } from 'marked';

export interface MarkdownOutlineItem {
  /** 标题在文档中的顺序索引（与 DOM data-outline-index 严格一致） */
  index: number;
  /** 标题层级 1~6 */
  level: number;
  /** 相对当前文档最高级标题的缩进层级（从 0 开始） */
  indentLevel: number;
  /** 清洗后的纯文本标题 */
  text: string;
  /** 标题所在源码行号（0-based） */
  line: number;
  /** 标题行首在原始 content 中的字符偏移量 */
  offset: number;
}

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&nbsp;': ' '
};

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|#39|#x27|nbsp);/g, match => HTML_ENTITY_MAP[match] ?? match);
}

/**
 * 递归提取行内 Token 的纯文本，去除粗体、斜体、链接、行内代码等 Markdown 标记
 */
function extractInlinePlainText(tokens?: Token[]): string {
  if (!tokens || tokens.length === 0) return '';

  let result = '';
  for (const token of tokens) {
    switch (token.type) {
      case 'text': {
        const t = token as Tokens.Text;
        result += t.tokens && t.tokens.length > 0 ? extractInlinePlainText(t.tokens) : t.text;
        break;
      }
      case 'codespan':
      case 'escape':
        result += (token as Tokens.Codespan | Tokens.Escape).text;
        break;
      case 'strong':
      case 'em':
      case 'del':
      case 'link': {
        const container = token as Tokens.Strong | Tokens.Em | Tokens.Del | Tokens.Link;
        result +=
          container.tokens && container.tokens.length > 0
            ? extractInlinePlainText(container.tokens)
            : container.text;
        break;
      }
      case 'image': {
        const img = token as Tokens.Image;
        result += img.text || '';
        break;
      }
      case 'html': {
        const html = token as Tokens.HTML;
        result += html.text.replace(/<[^>]+>/g, '');
        break;
      }
      case 'br':
        result += ' ';
        break;
      default: {
        const generic = token as Tokens.Generic;
        if (generic.tokens && generic.tokens.length > 0) {
          result += extractInlinePlainText(generic.tokens);
        } else if (typeof generic.text === 'string') {
          result += generic.text;
        }
        break;
      }
    }
  }
  return result;
}

/**
 * 按 marked 渲染顺序深度优先收集所有 heading token
 */
function collectHeadingTokens(tokens: Token[], result: Tokens.Heading[]): void {
  for (const token of tokens) {
    if (token.type === 'heading') {
      result.push(token as Tokens.Heading);
      continue;
    }
    if (token.type === 'blockquote') {
      const bq = token as Tokens.Blockquote;
      if (bq.tokens) {
        collectHeadingTokens(bq.tokens, result);
      }
      continue;
    }
    if (token.type === 'list') {
      const list = token as Tokens.List;
      for (const item of list.items) {
        if (item.tokens) {
          collectHeadingTokens(item.tokens, result);
        }
      }
    }
  }
}

interface LineOffsetTables {
  rawLineStarts: number[];
  normLineStarts: number[];
}

function buildLineOffsetTables(rawContent: string): LineOffsetTables {
  const rawLineStarts: number[] = [0];
  const normLineStarts: number[] = [0];
  let normPos = 0;

  for (let i = 0; i < rawContent.length; i++) {
    const ch = rawContent[i];
    if (ch === '\r') {
      if (rawContent[i + 1] === '\n') {
        i++;
      }
      normPos++;
      rawLineStarts.push(i + 1);
      normLineStarts.push(normPos);
    } else if (ch === '\n') {
      normPos++;
      rawLineStarts.push(i + 1);
      normLineStarts.push(normPos);
    } else {
      normPos++;
    }
  }

  return { rawLineStarts, normLineStarts };
}

function findLineForNormOffset(normLineStarts: readonly number[], normOffset: number): number {
  let low = 0;
  let high = normLineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (normLineStarts[mid] <= normOffset) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return Math.max(0, high);
}

/**
 * 从 Markdown 源码中提取标题大纲，索引与渲染后的 DOM 标题顺序严格一致
 */
export function extractMarkdownOutline(content: string): MarkdownOutlineItem[] {
  if (!content) return [];

  const normalized = content.replace(/\r\n?/g, '\n');
  const tokens = Lexer.lex(normalized, { gfm: true, breaks: true });
  const headingTokens: Tokens.Heading[] = [];
  collectHeadingTokens(tokens, headingTokens);

  if (headingTokens.length === 0) return [];

  const { rawLineStarts, normLineStarts } = buildLineOffsetTables(content);
  let searchCursor = 0;
  let minLevel = 6;

  const rawItems = headingTokens.map((token, index) => {
    const rawPlain = extractInlinePlainText(token.tokens);
    const cleanedText = decodeHtmlEntities(rawPlain || token.text)
      .replace(/\s+/g, ' ')
      .trim();
    const text = cleanedText || token.text.trim() || `标题 ${index + 1}`;

    if (token.depth < minLevel) {
      minLevel = token.depth;
    }

    let normIndex = -1;
    let matchedLen = 0;

    const rawTrimmed = token.raw.replace(/\n+$/, '');
    if (rawTrimmed) {
      const idx = normalized.indexOf(rawTrimmed, searchCursor);
      if (idx !== -1) {
        normIndex = idx;
        matchedLen = rawTrimmed.length;
      }
    }

    if (normIndex === -1 && token.text.trim()) {
      const fallbackText = token.text.trim();
      const idx = normalized.indexOf(fallbackText, searchCursor);
      if (idx !== -1) {
        // 回退到该行行首，确保光标落在标题行首（例如引用块 `> # 标题`）
        const lineIdx = findLineForNormOffset(normLineStarts, idx);
        normIndex = normLineStarts[lineIdx];
        matchedLen = idx + fallbackText.length - normIndex;
      }
    }

    if (normIndex === -1) {
      normIndex = Math.min(searchCursor, normalized.length);
    }

    const line = findLineForNormOffset(normLineStarts, normIndex);
    const offset = rawLineStarts[line] ?? 0;

    searchCursor = Math.min(normalized.length, normIndex + Math.max(1, matchedLen));

    return {
      index,
      level: token.depth,
      text,
      line,
      offset
    };
  });

  return rawItems.map(item => ({
    ...item,
    indentLevel: item.level - minLevel
  }));
}

/**
 * 根据浏览态各标题相对滚动容器的偏移量与当前 scrollTop，计算当前激活的大纲索引
 */
export function resolveActiveOutlineIndex(
  headingOffsets: readonly number[],
  scrollTop: number,
  activationOffset = 24
): number {
  if (headingOffsets.length === 0) return -1;

  const threshold = scrollTop + activationOffset;
  let activeIndex = 0;
  for (let i = 0; i < headingOffsets.length; i++) {
    if (headingOffsets[i] <= threshold) {
      activeIndex = i;
    } else {
      break;
    }
  }
  return activeIndex;
}

/**
 * 根据编辑态光标字符偏移量，计算当前激活的大纲索引
 */
export function resolveActiveOutlineIndexByOffset(
  items: readonly MarkdownOutlineItem[],
  cursorOffset: number
): number {
  if (items.length === 0) return -1;

  let activeIndex = items[0].index;
  for (let i = 0; i < items.length; i++) {
    if (items[i].offset <= cursorOffset) {
      activeIndex = items[i].index;
    } else {
      break;
    }
  }
  return activeIndex;
}
