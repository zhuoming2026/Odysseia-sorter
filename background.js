let collectedData = new Map();
let requestCount = 0;
let windowId = null;
let debugTarget = null;
let pendingResponses = new Map();

let eventCount = 0;
let matchedCount = 0;
let bodyFetched = 0;
let lastUrls = [];
let attachedTabUrl = '';
let attachedTabTitle = '';

const URL_FILTER = 'threads/search';
const URL_FILTER_POST = 'post-data';

function log(...args) {
  console.log('[ThreadSorter]', ...args);
}

function pushUrl(url) {
  lastUrls.unshift(url);
  if (lastUrls.length > 10) lastUrls.pop();
}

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

function cleanContentTitle(content) {
  if (!content) return '无标题';
  let s = content.replace(/^#+\s*[*_~`]*|[*_~`]+/g, '');
  s = s.replace(/\/\*[\s\S]*?\*\//g, '');
  s = s.replace(/\n+/g, ' ').trim();
  if (s.length > 60) s = s.substring(0, 60) + '...';
  return s || '无标题';
}

function processData(json) {
  const threads = json.threads;
  const firstMessages = json.first_messages;
  if (!Array.isArray(threads)) return;

  requestCount++;
  log('processData: got', threads.length, 'threads');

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
      collectedData.set(threadId, { title, author, likes, id: threadId, sources: ['search'] });
    } else {
      const existing = collectedData.get(threadId);
      existing.likes = likes;
      existing.title = title;
      existing.author = author;
      if (!existing.sources.includes('search')) {
        existing.sources.push('search');
      }
    }
  });

  log('total collected:', collectedData.size);
}

function processPostData(json) {
  const threads = json.threads;
  if (!threads || typeof threads !== 'object' || Array.isArray(threads)) return;

  requestCount++;
  const keys = Object.keys(threads);
  log('processPostData: got', keys.length, 'threads');

  keys.forEach(threadId => {
    const thread = threads[threadId];
    if (!thread || !thread.first_message) return;
    const msg = thread.first_message;
    const messageId = msg.id || threadId;
    const likes = (msg.reactions && msg.reactions.length > 0) ? (msg.reactions[0].count || 0) : 0;
    const author = thread.owner && thread.owner.user ? (thread.owner.user.global_name || '') : '';
    const title = cleanContentTitle(msg.content);

    if (!collectedData.has(threadId)) {
      collectedData.set(threadId, { title, author, likes, id: threadId, messageId, sources: ['postdata'] });
    } else {
      const existing = collectedData.get(threadId);
      existing.likes = likes;
      existing.title = title;
      existing.author = author;
      existing.messageId = messageId;
      if (!existing.sources.includes('postdata')) {
        existing.sources.push('postdata');
      }
    }
  });

  log('total collected:', collectedData.size);
}

function attachDebugger(tabId) {
  const target = { tabId };
  chrome.debugger.attach(target, '1.3', () => {
    if (chrome.runtime.lastError) {
      log('attach error:', chrome.runtime.lastError.message);
      return;
    }
    debugTarget = target;
    log('attached to tab', tabId);

    chrome.debugger.sendCommand(target, 'Network.enable', {}, () => {
      if (chrome.runtime.lastError) {
        log('Network.enable error:', chrome.runtime.lastError.message);
      } else {
        log('Network.enable OK');
      }
    });
  });
}

function detachDebugger() {
  if (debugTarget) {
    chrome.debugger.detach(debugTarget);
    debugTarget = null;
    log('detached');
  }
}

chrome.debugger.onEvent.addListener((source, method, params) => {
  if (!debugTarget) return;
  if (source.tabId !== debugTarget.tabId) return;

  if (method === 'Network.responseReceived') {
    eventCount++;
    const url = params.response.url;
    pushUrl(url);

    if (url.includes(URL_FILTER) || url.includes(URL_FILTER_POST)) {
      matchedCount++;
      log('MATCH found:', url.substring(0, 120));
      pendingResponses.set(params.requestId, url.includes(URL_FILTER_POST));
    }
  }

  if (method === 'Network.loadingFinished') {
    if (pendingResponses.has(params.requestId)) {
      const isPostData = pendingResponses.get(params.requestId);
      pendingResponses.delete(params.requestId);
      bodyFetched++;
      log('getResponseBody for requestId:', params.requestId, 'isPostData:', isPostData);

      chrome.debugger.sendCommand(
        debugTarget,
        'Network.getResponseBody',
        { requestId: params.requestId },
        (resp) => {
          if (chrome.runtime.lastError) {
            log('getResponseBody error:', chrome.runtime.lastError.message);
            return;
          }
          if (!resp) { log('getResponseBody: no resp'); return; }
          try {
            const json = JSON.parse(resp.body);
            if (json && json.threads) {
              if (isPostData) {
                processPostData(json);
              } else {
                processData(json);
              }
            } else {
              log('response has no threads key');
            }
          } catch (e) {
            log('JSON parse error:', e.message);
          }
        }
      );
    }
  }
});

chrome.debugger.onDetach.addListener((source, reason) => {
  if (debugTarget && source.tabId === debugTarget.tabId) {
    debugTarget = null;
    log('onDetach, reason:', reason);
  }
});

chrome.action.onClicked.addListener(() => {
  if (windowId !== null) {
    chrome.windows.get(windowId, w => {
      if (chrome.runtime.lastError || !w) {
        openWindowAndAttach();
      } else {
        chrome.windows.update(windowId, { focused: true });
      }
    });
  } else {
    openWindowAndAttach();
  }
});

function openWindowAndAttach() {
  chrome.tabs.query({ active: true, lastFocusedWindow: true }, tabs => {
    const tab = tabs[0];
    if (!tab) { log('no active tab found'); return; }

    attachedTabUrl = tab.url || '';
    attachedTabTitle = tab.title || '';
    log('target tab:', tab.id, attachedTabUrl, attachedTabTitle);

    attachDebugger(tab.id);

    chrome.windows.create({
      url: 'window.html',
      type: 'popup',
      width: 440,
      height: 560
    }, win => {
      windowId = win.id;
    });
  });
}

chrome.windows.onRemoved.addListener(id => {
  if (id === windowId) {
    windowId = null;
    detachDebugger();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'get_data') {
    const sorted = [...collectedData.values()].sort((a, b) => b.likes - a.likes);
    let bothCount = 0;
    sorted.forEach(item => {
      if (item.sources && item.sources.includes('search') && item.sources.includes('postdata')) {
        bothCount++;
      }
    });
    sendResponse({
      items: sorted,
      requestCount,
      attached: !!debugTarget,
      tabUrl: attachedTabUrl,
      tabTitle: attachedTabTitle,
      eventCount,
      matchedCount,
      bodyFetched,
      lastUrls: lastUrls.slice(0, 5),
      bothCount
    });
  }
  if (msg.type === 'clear_data') {
    collectedData.clear();
    requestCount = 0;
    eventCount = 0;
    matchedCount = 0;
    bodyFetched = 0;
    lastUrls = [];
    attachedTabTitle = '';
    sendResponse({ ok: true });
  }
});
