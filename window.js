const listDiv = document.getElementById('list');
const countSpan = document.getElementById('count');
const startBtn = document.getElementById('startBtn');
const clearBtn = document.getElementById('clearBtn');

let baseUrl = '';
let pollTimer = null;

function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function updateBtn(listening) {
  if (listening) {
    startBtn.textContent = '监听中...';
    startBtn.classList.add('listening');
  } else {
    startBtn.textContent = '开始监听';
    startBtn.classList.remove('listening');
  }
}

function render(items) {
  countSpan.textContent = items.length;

  if (items.length === 0) {
    listDiv.innerHTML = '<div class="no-data">暂无数据，翻页加载帖子</div>';
    return;
  }

  listDiv.innerHTML = items.map((item, i) => {
    const url = baseUrl ? `${baseUrl}/threads/${item.id}` : '';
    return `
    <div class="item" data-url="${esc(url)}">
      <div class="item-rank ${i < 3 ? 'top3' : ''}">${i + 1}</div>
      <div class="item-info">
        <div class="item-title">${esc(item.title)}</div>
        ${item.author ? `<div class="item-author">${esc(item.author)}</div>` : ''}
        ${url ? `<div class="item-url">${esc(url)}</div>` : ''}
      </div>
      <div class="item-likes">${item.likes}</div>
    </div>
    `;
  }).join('');
}

function loadData() {
  chrome.runtime.sendMessage({ type: 'get_data' }, resp => {
    if (!resp) return;
    updateBtn(resp.isListening);
    render(resp.items);
  });
}

function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(loadData, 1500);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

chrome.tabs.query({ active: true, currentWindow: false }, tabs => {
  const tab = tabs.find(t => t.url && t.url.includes('discord.com'));
  if (tab) {
    const match = tab.url.match(/https:\/\/discord\.com\/channels\/\d+\/\d+/);
    if (match) baseUrl = match[0];
  }
});

startBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'get_data' }, resp => {
    if (!resp) return;
    const next = !resp.isListening;
    chrome.runtime.sendMessage({ type: 'set_listening', value: next }, r => {
      if (!r) return;
      updateBtn(r.isListening);
      if (r.isListening) {
        startPolling();
      } else {
        stopPolling();
      }
    });
  });
});

listDiv.addEventListener('click', e => {
  const item = e.target.closest('.item');
  if (item && item.dataset.url) {
    chrome.tabs.create({ url: item.dataset.url });
  }
});

clearBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'clear_data' }, () => loadData());
});

loadData();
startPolling();
