const listDiv = document.getElementById('list');
const countSpan = document.getElementById('count');
const clearBtn = document.getElementById('clearBtn');
const debugDiv = document.getElementById('debug');
const hintDiv = document.getElementById('hint');
const pageInfoDiv = document.getElementById('pageInfo');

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
    let url = '';
    if (baseUrl) {
      url = item.messageId
        ? `${baseUrl}/threads/${item.id}/${item.messageId}`
        : `${baseUrl}/threads/${item.id}`;
    }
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

function renderPageInfo(resp) {
  if (!resp.tabUrl && !resp.tabTitle) {
    pageInfoDiv.classList.remove('show');
    return;
  }
  pageInfoDiv.classList.add('show');
  const title = resp.tabTitle ? esc(resp.tabTitle) : '未知页面';
  const url = resp.tabUrl ? esc(resp.tabUrl) : '';
  pageInfoDiv.innerHTML = `
    <div><span class="pi-label">页面:</span><span class="pi-title">${title}</span></div>
    ${url ? `<div><span class="pi-label">URL:</span><span class="pi-url" data-url="${url}">${url}</span></div>` : ''}
  `;
  pageInfoDiv.querySelectorAll('.pi-url[data-url]').forEach(el => {
    el.addEventListener('click', () => chrome.tabs.create({ url: el.dataset.url }));
  });
}

function renderDebug(resp) {
  const status = resp.attached
    ? '<span class="val">已连接</span>'
    : '<span style="color:#e94560">未连接</span>';

  const domain = resp.tabUrl
    ? `<span class="url">${esc(resp.tabUrl)}</span>`
    : '未知';

  const urls = (resp.lastUrls || []).map(u =>
    `<div class="url">${esc(u.substring(0, 100))}</div>`
  ).join('');

  debugDiv.innerHTML = `
    状态: ${status} | 域名: ${domain}<br>
    网络事件: <span class="val">${resp.eventCount || 0}</span> |
    匹配: <span class="val">${resp.matchedCount || 0}</span> |
    取body: <span class="val">${resp.bodyFetched || 0}</span> |
    处理: <span class="val">${resp.requestCount || 0}</span>
    ${urls ? '<br>最近请求:<br>' + urls : ''}
  `;
}

function loadData() {
  chrome.runtime.sendMessage({ type: 'get_data' }, resp => {
    if (!resp) return;
    render(resp.items);
    renderPageInfo(resp);
    renderDebug(resp);
    hintDiv.textContent = resp.attached ? '采集中... 翻页即可' : '未连接，重新点击图标';
    hintDiv.style.color = resp.attached ? '#4CAF50' : '#e94560';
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
