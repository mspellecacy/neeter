// Neeter — adds "copy link as..." options to X's share menu.
//
// How it works:
//  1. A capture-phase click listener remembers the permalink of the tweet the
//     user last interacted with (the share menu renders in a portal outside
//     the tweet's DOM, so we have to capture this before the menu opens).
//  2. A MutationObserver watches for X's dropdown menus appearing. When a menu
//     containing a "Copy link" item shows up, we clone that item (cloneNode
//     drops React's handlers but keeps the styling) once per configured
//     target, relabel the clones, and insert them below the original.
//  3. Clicking an item copies the permalink with the origin swapped for that
//     target's host, then closes the menu.

(() => {
  const STATUS_RE = /^\/[^/]+\/status\/\d+/;
  const COPY_LINK_RE = /^copy link( to (post|tweet))?$/i;

  const DEFAULT_TARGETS = [
    // Readable in a browser without an X account; no Discord embed card.
    { label: 'Copy Nitter link', host: 'nitter.net' },
    // FixTweet: rich Discord/Telegram embed cards; redirects browsers to x.com.
    { label: 'Copy Discord-embed link', host: 'fixupx.com' },
  ];
  let targets = DEFAULT_TARGETS;
  let lastTweetPath = null; // e.g. "/someuser/status/1234567890"

  function refreshTargets() {
    chrome.storage.sync.get({ instance: null, targets: null }, (items) => {
      targets = loadTargets(items);
    });
  }
  refreshTargets();
  chrome.storage.onChanged.addListener((_changes, area) => {
    if (area === 'sync') refreshTargets();
  });

  function loadTargets(items) {
    if (Array.isArray(items.targets) && items.targets.length) {
      const parsed = items.targets
        .map((t) => ({
          label: String(t.label || '').trim(),
          host: normalizeHost(t.host),
        }))
        .filter((t) => t.label && t.host);
      if (parsed.length) return parsed;
    }
    // Back-compat with the original single-instance setting.
    const legacy = normalizeHost(items.instance);
    if (legacy) {
      return [{ label: 'Copy Nitter link', host: legacy }, DEFAULT_TARGETS[1]];
    }
    return DEFAULT_TARGETS;
  }

  function normalizeHost(value) {
    if (!value) return null;
    return (
      String(value).trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') ||
      null
    );
  }

  function pathFromHref(href) {
    try {
      const path = new URL(href, location.origin).pathname;
      const m = path.match(STATUS_RE);
      return m ? m[0] : null;
    } catch {
      return null;
    }
  }

  function extractTweetPath(article) {
    // The timestamp inside a tweet is an anchor to its permalink.
    for (const a of article.querySelectorAll('a[href*="/status/"]')) {
      if (a.querySelector('time')) {
        const p = pathFromHref(a.getAttribute('href'));
        if (p) return p;
      }
    }
    // Detail pages render the focused tweet without a timestamp link — the
    // page URL is the permalink there.
    return pathFromHref(location.pathname);
  }

  // Remember which tweet the user last clicked in, so we know what the share
  // menu that pops up refers to.
  document.addEventListener(
    'click',
    (e) => {
      if (!(e.target instanceof Element)) return;
      const article = e.target.closest('article[data-testid="tweet"]');
      if (article) {
        const p = extractTweetPath(article);
        if (p) lastTweetPath = p;
      }
    },
    true
  );

  const observer = new MutationObserver((mutations) => {
    for (const mut of mutations) {
      for (const node of mut.addedNodes) {
        if (!(node instanceof Element)) continue;
        const menus = node.matches('[role="menu"]')
          ? [node]
          : node.querySelectorAll('[role="menu"]');
        for (const menu of menus) maybeInject(menu);
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  function maybeInject(menu, attempt = 0) {
    if (menu.dataset.neeterDone) return;
    const items = menu.querySelectorAll('[role="menuitem"]');
    if (!items.length) {
      // Menu container can mount before its items render.
      if (attempt < 5) setTimeout(() => maybeInject(menu, attempt + 1), 50);
      return;
    }
    const copyItem = [...items].find((el) =>
      COPY_LINK_RE.test((el.textContent || '').trim())
    );
    if (!copyItem) return; // some other menu (profile, overflow, ...)
    menu.dataset.neeterDone = '1';

    let anchor = copyItem;
    for (const target of targets) {
      const clone = makeItem(copyItem, target, menu);
      anchor.insertAdjacentElement('afterend', clone);
      anchor = clone;
    }
  }

  function makeItem(copyItem, target, menu) {
    const clone = copyItem.cloneNode(true);
    clone.dataset.neeter = '1';
    relabel(clone, target.label);

    // cloneNode drops event listeners, so we provide our own hover highlight.
    clone.addEventListener('mouseenter', () => {
      clone.style.backgroundColor = 'rgba(120, 120, 120, 0.12)';
    });
    clone.addEventListener('mouseleave', () => {
      clone.style.backgroundColor = '';
    });

    const activate = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const path = lastTweetPath || pathFromHref(location.pathname);
      closeMenu(menu);
      if (!path) {
        toast('Neeter: could not find the post URL');
        return;
      }
      copyText(`https://${target.host}${path}`).then((ok) =>
        toast(ok ? `${target.host} link copied` : 'Neeter: copy failed')
      );
    };
    clone.addEventListener('click', activate);
    clone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') activate(e);
    });
    return clone;
  }

  function relabel(root, text) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (/copy link/i.test(node.nodeValue)) {
        node.nodeValue = text;
        return;
      }
    }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback for when the async clipboard API is unavailable.
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch {
        return false;
      }
    }
  }

  function closeMenu(menu) {
    // X closes its dropdowns on Escape.
    for (const type of ['keydown', 'keyup']) {
      menu.dispatchEvent(
        new KeyboardEvent(type, {
          key: 'Escape',
          code: 'Escape',
          keyCode: 27,
          which: 27,
          bubbles: true,
          cancelable: true,
        })
      );
    }
  }

  function toast(message) {
    const el = document.createElement('div');
    el.textContent = message;
    Object.assign(el.style, {
      position: 'fixed',
      left: '50%',
      bottom: '64px',
      transform: 'translateX(-50%)',
      background: '#1d9bf0',
      color: '#fff',
      padding: '12px 20px',
      borderRadius: '8px',
      font: '15px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      zIndex: 2147483647,
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
      transition: 'opacity 0.2s',
      opacity: '1',
      pointerEvents: 'none',
    });
    document.body.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
    }, 1800);
    setTimeout(() => el.remove(), 2100);
  }
})();
