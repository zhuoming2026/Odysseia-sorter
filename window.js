const listDiv = document.getElementById('list');
const countSpan = document.getElementById('count');
const clearBtn = document.getElementById('clearBtn');

let baseUrl = '';

function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function render(items) {
  countSpan.textContent = items.length;
  if (items.length === 0) {
    listDiv.innerHTML = '<div class="no-data">等待数据...</div>';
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
    render(resp.items);
    document.getElementById('hint').textContent =
      resp.attached ? '采集中... 翻页即可' : '未连接，重新点击图标';
    document.getElementById('hint').style.color = resp.attached ? '#4CAF50' : '#e94560';
  });
}

chrome.tabs.query({ active: true, currentWindow: false }, tabs => {
  const tab = tabs.find(t => t.url && t.url.includes('discord.com'));
  if (tab) {
    const match = tab.url.match(/https:\/\/discord\.com\/channels\/\d+\/\d+/);
    if (match) baseUrl = match[0];
  }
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
setInterval(loadData, 1500);
