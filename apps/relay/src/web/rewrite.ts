/**
 * Prepares proxied HTML for the browser app. Pages are served from the
 * relay, so they get a <base> pointing back at their real address (images,
 * styles and scripts then load from the site itself) and a small script
 * that reports the page to the browser app and sends link clicks and form
 * submissions back through it.
 */

/** How far into a page to look for <head> and <base>. */
const SCAN_BYTES = 256 * 1024;

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#x([\da-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCharCode(Number(dec)));
}

/** A JSON string literal that is safe inside a <script> element. */
function scriptString(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * The script injected into every proxied page. It runs inside a sandboxed,
 * opaque-origin frame and can only talk to the browser app via postMessage.
 */
export function pageScript(pageUrl: string): string {
  return `(function () {
  var PAGE = ${scriptString(pageUrl)};
  function post(message) {
    message.nimbus = 1;
    try { parent.postMessage(message, '*'); } catch (e) {}
  }
  function resolve(href) {
    try { return new URL(href, document.baseURI).href; } catch (e) { return null; }
  }
  function web(url) { return url && /^https?:/i.test(url); }
  function samePage(url) { return url.split('#')[0] === PAGE.split('#')[0]; }
  function link(target) {
    return target && target.closest ? target.closest('a[href], area[href]') : null;
  }

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button > 1) return;
    var a = link(event.target);
    if (!a) return;
    var url = resolve(a.getAttribute('href'));
    if (!web(url)) return;
    event.preventDefault();
    // The <base> makes "#section" point at the real site; stay on this page.
    if (samePage(url) && url.indexOf('#') >= 0 && !a.target) {
      location.hash = url.slice(url.indexOf('#'));
      return;
    }
    var tab = a.target === '_blank' || event.button === 1 || event.metaKey || event.ctrlKey;
    post({ type: tab ? 'open' : 'navigate', url: url });
  });
  document.addEventListener('auxclick', function (event) {
    var a = event.button === 1 && link(event.target);
    var url = a && resolve(a.getAttribute('href'));
    if (!web(url)) return;
    event.preventDefault();
    post({ type: 'open', url: url });
  });
  document.addEventListener('submit', function (event) {
    if (event.defaultPrevented) return;
    var form = event.target;
    var action = resolve(form.getAttribute('action') || PAGE);
    if (!web(action)) return;
    if ((form.getAttribute('method') || 'get').toLowerCase() === 'get') {
      event.preventDefault();
      var url = new URL(action);
      url.search = new URLSearchParams(new FormData(form, event.submitter)).toString();
      post({ type: form.target === '_blank' ? 'open' : 'navigate', url: url.href });
      return;
    }
    // POSTs go through the relay like the page itself did.
    var query = new URLSearchParams(location.search);
    query.set('url', action);
    form.action = location.origin + location.pathname + '?' + query.toString();
    form.target = '_self';
  });
  window.open = function (href) {
    var url = resolve(String(href || ''));
    if (web(url)) post({ type: 'open', url: url });
    return null;
  };

  var hovered = null;
  document.addEventListener('mouseover', function (event) {
    var a = link(event.target);
    var url = a ? resolve(a.getAttribute('href')) : null;
    if (url !== hovered) post({ type: 'hover', url: (hovered = url) });
  });

  // Let the desktop's keyboard shortcuts work while the page has focus.
  document.addEventListener('keydown', function (event) {
    if (!event.altKey && !event.metaKey) return;
    post({ type: 'key', key: event.key, code: event.code, altKey: event.altKey,
      shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey });
  }, true);

  function report() {
    var icon = document.querySelector('link[rel~="icon"][href]');
    post({ type: 'page', url: PAGE, title: document.title,
      icon: resolve(icon ? icon.getAttribute('href') : '/favicon.ico') });
  }
  var timer;
  function later() { clearTimeout(timer); timer = setTimeout(report, 100); }
  document.addEventListener('DOMContentLoaded', function () {
    report();
    var title = document.querySelector('head');
    if (title && window.MutationObserver) {
      new MutationObserver(later).observe(title, { childList: true, subtree: true, characterData: true });
    }
  });
  window.addEventListener('hashchange', later);
})();`;
}

/** Adds the <base>, referrer policy and page script to an HTML document. */
export function injectIntoHtml(html: Buffer, pageUrl: URL): Buffer {
  const head = html.subarray(0, SCAN_BYTES).toString('latin1');

  // A page's own <base> still decides where its links point.
  let base = pageUrl.href;
  const existing = /<base\s[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(head);
  const existingHref = existing?.[1] ?? existing?.[2] ?? existing?.[3];
  if (existingHref) {
    try {
      base = new URL(decodeEntities(existingHref), pageUrl).href;
    } catch {
      // Keep the page address.
    }
  }

  const snippet =
    `<base href="${escapeAttribute(base)}">` +
    '<meta name="referrer" content="no-referrer">' +
    `<script>${pageScript(pageUrl.href)}</script>`;

  let at = 0;
  for (const pattern of [/<head(?:\s[^>]*)?>/i, /<html(?:\s[^>]*)?>/i, /<!doctype[^>]*>/i]) {
    const match = pattern.exec(head);
    if (match) {
      at = match.index + match[0].length;
      break;
    }
  }
  return Buffer.concat([html.subarray(0, at), Buffer.from(snippet, 'utf8'), html.subarray(at)]);
}

/** A small page shown in the frame when a site cannot be loaded. */
export function errorPage(pageUrl: string, title: string, message: string): string {
  const script = `parent.postMessage({ nimbus: 1, type: 'error', url: ${scriptString(pageUrl)},
    title: ${scriptString(title)}, message: ${scriptString(message)} }, '*');`;
  const text = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${text(title)}</title>
<style>body{font:14px system-ui,sans-serif;color:#555;display:grid;place-items:center;height:90vh;margin:0;text-align:center}
h1{font-size:18px;color:#222}</style></head>
<body><div><h1>${text(title)}</h1><p>${text(message)}</p></div><script>${script}</script></body></html>`;
}
