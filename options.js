const DEFAULT_TARGETS = [
  { label: 'Copy Nitter link', host: 'nitter.net' },
  { label: 'Copy Discord-embed link', host: 'fixupx.com' },
];

const rowsEl = document.getElementById('rows');
const statusEl = document.getElementById('status');

function addRow(target = { label: '', host: '' }) {
  const row = document.createElement('div');
  row.className = 'row';

  const label = document.createElement('input');
  label.className = 'label';
  label.placeholder = 'Menu label, e.g. Copy Nitter link';
  label.value = target.label;

  const host = document.createElement('input');
  host.className = 'host';
  host.placeholder = 'Host, e.g. nitter.net';
  host.value = target.host;

  const remove = document.createElement('button');
  remove.textContent = '✕';
  remove.title = 'Remove';
  remove.addEventListener('click', () => row.remove());

  row.append(label, host, remove);
  rowsEl.appendChild(row);
}

chrome.storage.sync.get({ instance: null, targets: null }, (items) => {
  let targets = DEFAULT_TARGETS;
  if (Array.isArray(items.targets) && items.targets.length) {
    targets = items.targets;
  } else if (items.instance) {
    // Back-compat with the original single-instance setting.
    targets = [
      { label: 'Copy Nitter link', host: items.instance },
      DEFAULT_TARGETS[1],
    ];
  }
  targets.forEach(addRow);
});

document.getElementById('add').addEventListener('click', () => addRow());

document.getElementById('save').addEventListener('click', () => {
  const targets = [...rowsEl.querySelectorAll('.row')]
    .map((row) => ({
      label: row.querySelector('.label').value.trim(),
      host: row
        .querySelector('.host')
        .value.trim()
        .replace(/^https?:\/\//i, '')
        .replace(/\/+$/, ''),
    }))
    .filter((t) => t.label && t.host);
  chrome.storage.sync.set({ targets }, () => {
    chrome.storage.sync.remove('instance'); // retire the legacy key
    statusEl.textContent = 'Saved';
    setTimeout(() => (statusEl.textContent = ''), 1500);
  });
});
