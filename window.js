const listDiv = document.getElementById('list');
const countSpan = document.getElementById('count');
const clearBtn = document.getElementById('clearBtn');
const debugDiv = document.getElementById('debug');
const hintDiv = document.getElementById('hint');
const pauseBtn = document.getElementById('pauseBtn');
const debugToggle = document.getElementById('debugToggle');

let baseUrl = '';
let isPaused = false;
let debugVisible = false;
let autoRefreshTimer = null;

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

  const idCountMap = new Map();
  items.forEach(item => {
    const sources = item.sources || [];
    sources.forEach(src => {
      if (!idCountMap.has(item.id)) idCountMap.set(item.id, new Set());
      idCountMap.get(item.id).add(src);
    });
  });

  listDiv.innerHTML = items.map((item, i) => {
    let url = '';
    if (baseUrl) {
      url = item.messageId
        ? `${baseUrl}/${item.id}/${item.messageId}`
        : `${baseUrl}/${item.id}`;
    }
    const sources = item.sources || [];
    const hasBoth = sources.includes('search') && sources.includes('postdata');
    const sourceTag = hasBoth
      ? '<span class="source-tag both">BOTH</span>'
      : sources.includes('search')
        ? '<span class="source-tag search">SEARCH</span>'
        : sources.includes('postdata')
          ? '<span class="source-tag postdata">POST</span>'
          : '';
    return `
    <div class="item" data-url="${esc(url)}">
      <div class="item-rank ${i < 3 ? 'top3' : ''}">${i + 1}</div>
      <div class="item-info">
        <div class="item-title">${esc(item.title)}${sourceTag}</div>
        ${item.author ? `<div class="item-author">${esc(item.author)}</div>` : ''}
        ${url ? `<div class="item-url">${esc(url)}</div>` : ''}
      </div>
      <div class="item-likes">${item.likes}</div>
    </div>
    `;
  }).join('');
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
    处理: <span class="val">${resp.requestCount || 0}</span><br>
    双源命中: <span class="val">${resp.bothCount || 0}</span> 条
    ${urls ? '<br>最近请求:<br>' + urls : ''}
  `;
}

function loadData() {
  if (isPaused) return;
  chrome.runtime.sendMessage({ type: 'get_data' }, resp => {
    if (!resp) return;
    render(resp.items);
    if (debugVisible) renderDebug(resp);
    hintDiv.textContent = resp.attached ? '采集中... 翻页即可' : '未连接，重新点击图标';
    hintDiv.style.color = resp.attached ? '#4CAF50' : '#e94560';
  });
}

function startAutoRefresh() {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(loadData, 1500);
}

function stopAutoRefresh() {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
}

chrome.tabs.query({ active: true, currentWindow: false }, tabs => {
  const tab = tabs.find(t => t.url && t.url.includes('discord.com'));
  if (tab) {
    const match = tab.url.match(/https:\/\/discord\.com\/channels\/\d+/);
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

pauseBtn.addEventListener('click', () => {
  isPaused = !isPaused;
  if (isPaused) {
    pauseBtn.textContent = '继续';
    pauseBtn.classList.add('paused');
    hintDiv.textContent = '已暂停';
    hintDiv.style.color = '#FF9800';
    stopAutoRefresh();
  } else {
    pauseBtn.textContent = '暂停';
    pauseBtn.classList.remove('paused');
    loadData();
    startAutoRefresh();
  }
});

debugToggle.addEventListener('click', () => {
  debugVisible = !debugVisible;
  if (debugVisible) {
    debugDiv.classList.add('show');
    debugToggle.textContent = '▲ Debug';
    loadData();
  } else {
    debugDiv.classList.remove('show');
    debugToggle.textContent = '▼ Debug';
  }
});

loadData();
startAutoRefresh();
