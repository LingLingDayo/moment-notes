import { Marked } from 'marked';

const DEFAULT_ASSET_PLACEHOLDER =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="64" height="64"%3E%3C/svg%3E';

export interface RenderMarkdownHtmlOptions {
  isAssetUrl: (href: string) => boolean;
  extractAssetId: (href: string) => string | null;
  assetPlaceholder?: string;
}

/**
 * 清理 Markdown 解析后 HTML 中多余的换行标签
 * 对于连续相邻的多张图片，消除其由于 breaks: true 产生的换行标签，使多图能够以行内流形式自然并排平铺展示；
 * 同时保留图片与文本之间的换行，确保用户在 Markdown 中回车换行的文本能够正确另起一行。
 */
export function cleanMarkdownHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  return rawHtml.replace(/(<img\b[^>]*>)\s*<br\s*\/?>\s*(?=<img\b)/gi, '$1');
}

/**
 * 使用独立局部 Marked 实例渲染 Markdown 为 HTML，并为每个标题注入顺序一致的 data-outline-index 锚点
 */
export function renderMarkdownHtml(content: string, options: RenderMarkdownHtmlOptions): string {
  if (!content) return '';

  let headingIndex = 0;
  const placeholder = options.assetPlaceholder || DEFAULT_ASSET_PLACEHOLDER;

  const instance = new Marked({
    gfm: true,
    breaks: true
  });

  instance.use({
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens);
        const idx = headingIndex++;
        return `<h${depth} data-outline-index="${idx}">${text}</h${depth}>\n`;
      },
      image({ href, title, text }) {
        if (href && options.isAssetUrl(href)) {
          const assetId = options.extractAssetId(href) || '';
          const titleAttr = title ? ` title="${title}"` : '';
          return `<img data-asset-id="${assetId}" src="${placeholder}" alt="${text || '图片'}" class="markdown-asset-img"${titleAttr} />`;
        }
        const titleAttr = title ? ` title="${title}"` : '';
        return `<img src="${href || ''}" alt="${text || ''}"${titleAttr} />`;
      }
    }
  });

  const rawHtml = instance.parse(content) as string;
  return cleanMarkdownHtml(rawHtml);
}

/**
 * 具有最大容量上限的简易 LRU 缓存 Map
 */
export class SimpleLruCache<K, V> {
  private cache = new Map<K, V>();

  constructor(private readonly maxCapacity = 300) {}

  public get(key: K): V | undefined {
    if (!this.cache.has(key)) return undefined;
    const value = this.cache.get(key)!;
    // 刷新至末尾
    this.cache.delete(key);
    this.cache.set(key, value);
    return value;
  }

  public set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxCapacity) {
      // 淘汰最久未使用的首个条目
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, value);
  }

  public clear(): void {
    this.cache.clear();
  }

  public size(): number {
    return this.cache.size;
  }
}

export const markdownHtmlCache = new SimpleLruCache<string, string>(300);

/**
 * 带有 LRU 缓存机制的 Markdown 渲染解析包装函数
 * 避免在搜索过滤、长列表虚拟滚动卡片重挂载时重复进行 AST 解析与 DOMPurify 净化
 */
export function renderMarkdownCached(
  content: string,
  renderFn: (raw: string) => string,
  cache: SimpleLruCache<string, string> = markdownHtmlCache
): string {
  if (!content) return '';
  const cached = cache.get(content);
  if (cached !== undefined) {
    return cached;
  }
  const rendered = renderFn(content);
  cache.set(content, rendered);
  return rendered;
}
