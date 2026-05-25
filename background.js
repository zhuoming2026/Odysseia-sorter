let collectedData = new Map();
let requestCount = 0;
let isListening = false;
let windowId = null;

function getReactionsCount(reactions) {
  if (!reactions) return 0;
  if (Array.isArray(reactions)) {
    return reactions.reduce((sum, r) => {
      if (r.count_details) return sum + (r.count_details.normal || 0);
      return sum + (r.count || 0);
    }, 0);
  }
  if (reactions.count_details) return reactions.count_details.normal || 0;
  return 0;
}

function processData(json) {
  console.log('[ThreadSorter BG] received data, isListening:', isListening);
  if (!isListening) return;
  const threads = json.threads;
  const firstMessages = json.first_messages;
  if (!Array.isArray(threads)) { console.log('[ThreadSorter BG] no threads array'); return; }
  console.log('[ThreadSorter BG] processing', threads.length, 'threads');

  requestCount++;

  const msgMap = new Map();
  if (Array.isArray(firstMessages)) {
    firstMessages.forEach(msg => {
      if (msg && msg.id) msgMap.set(msg.id, msg);
    });
  }

  threads.forEach(thread => {
    const threadId = thread.id;
    if (!threadId) return;
    const msg = msgMap.get(threadId);
    const likes = msg ? getReactionsCount(msg.reactions) : 0;
    const author = msg && msg.author ? msg.author.global_name || '' : '';
    const title = thread.name || '无标题';

    if (!collectedData.has(threadId)) {
      collectedData.set(threadId, { title, author, likes, id: threadId });
    } else {
      const existing = collectedData.get(threadId);
      existing.likes = likes;
      existing.title = title;
      existing.author = author;
    }
  });
}

chrome.action.onClicked.addListener(() => {
  if (windowId !== null) {
    chrome.windows.get(windowId, w => {
      if (chrome.runtime.lastError || !w) {
        createWindow();
      } else {
        chrome.windows.update(windowId, { focused: true });
      }
    });
  } else {
    createWindow();
  }
});

function createWindow() {
  chrome.windows.create({
    url: 'window.html',
    type: 'popup',
    width: 440,
    height: 560
  }, win => {
    windowId = win.id;
  });
}

chrome.windows.onRemoved.addListener(id => {
  if (id === windowId) windowId = null;
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'threads_data') {
    processData(msg.data);
  }
  if (msg.type === 'get_data') {
    const sorted = [...collectedData.values()].sort((a, b) => b.likes - a.likes);
    sendResponse({ items: sorted, requestCount, isListening });
  }
  if (msg.type === 'set_listening') {
    isListening = msg.value;
    sendResponse({ isListening });
  }
  if (msg.type === 'clear_data') {
    collectedData.clear();
    requestCount = 0;
    sendResponse({ ok: true });
  }
});
