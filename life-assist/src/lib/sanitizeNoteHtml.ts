const ALLOWED_TAGS = new Set([
  'A', 'B', 'BLOCKQUOTE', 'BR', 'CODE', 'EM', 'H1', 'H2', 'H3', 'HR',
  'I', 'LI', 'OL', 'P', 'PRE', 'S', 'STRONG', 'U', 'UL',
]);

function safeHref(value: string): string | null {
  try {
    const url = new URL(value, window.location.origin);
    if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:') {
      return url.href;
    }
  } catch {
    return null;
  }
  return null;
}

function copySafeNode(node: Node, targetDocument: Document): Node[] {
  if (node.nodeType === Node.TEXT_NODE) {
    return [targetDocument.createTextNode(node.textContent ?? '')];
  }
  if (!(node instanceof HTMLElement)) return [];

  const tag = node.tagName;
  if (!ALLOWED_TAGS.has(tag)) {
    return Array.from(node.childNodes).flatMap((child) => copySafeNode(child, targetDocument));
  }

  const safeElement = targetDocument.createElement(tag.toLowerCase());
  if (tag === 'A') {
    const href = node.getAttribute('href');
    const safe = href ? safeHref(href) : null;
    if (safe) {
      safeElement.setAttribute('href', safe);
      safeElement.setAttribute('rel', 'noopener noreferrer');
    }
  }
  for (const child of Array.from(node.childNodes)) {
    safeElement.append(...copySafeNode(child, targetDocument));
  }
  return [safeElement];
}

/** Rebuild rich note markup from a small safe allowlist before rendering HTML. */
export function sanitizeNoteHtml(html: string): string {
  if (typeof DOMParser === 'undefined' || typeof document === 'undefined') {
    return html.replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character] ?? character);
  }

  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const container = document.createElement('div');
  for (const child of Array.from(parsed.body.childNodes)) {
    container.append(...copySafeNode(child, document));
  }
  return container.innerHTML;
}

