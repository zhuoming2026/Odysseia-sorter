let collectedData = new Map();
let requestCount = 0;
let windowId = null;
let debugTarget = null;
let pendingResponses = new Map();

const URL_FILTER = 'threads/search';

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
  const threads = json.threads;
  const firstMessages = json.first_messages;
  if (!Array.isArray(threads)) return;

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

  console.log('[ThreadSorter] processed, total:', collectedData.size);
}

function attachDebugger(tabId) {
  const target = { tabId };
  chrome.debugger.attach(target, '1.3', () => {
    if (chrome.runtime.lastError) {
      console.log('[ThreadSorter] attach error:', chrome.runtime.lastError.message);
      return;
    }
    debugTarget = target;
    chrome.debugger.sendCommand(target, 'Network.enable');
    console.log('[ThreadSorter] debugger attached to tab', tabId);
  });
}

function detachDebugger() {
  if (debugTarget) {
    chrome.debugger.detach(debugTarget);
    debugTarget = null;
  }
}

chrome.debugger.onEvent.addListener((source, method, params) => {
  if (!debugTarget) return;
  if (source.tabId !== debugTarget.tabId) return;

  if (method === 'Network.responseReceived') {
    const url = params.response.url;
    if (url.includes(URL_FILTER)) {
      pendingResponses.set(params.requestId, true);
    }
  }

  if (method === 'Network.loadingFinished') {
    if (pendingResponses.has(params.requestId)) {
      pendingResponses.delete(params.requestId);
      chrome.debugger.sendCommand(
        debugTarget,
        'Network.getResponseBody',
        { requestId: params.requestId },
        (resp) => {
          if (chrome.runtime.lastError || !resp) return;
          try {
            const json = JSON.parse(resp.body);
            if (json && json.threads) {
              processData(json);
            }
          } catch (e) {}
        }
      );
    }
  }
});

chrome.debugger.onDetach.addListener((source, reason) => {
  if (debugTarget && source.tabId === debugTarget.tabId) {
    debugTarget = null;
    console.log('[ThreadSorter] debugger detached:', reason);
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
  chrome.windows.create({
    url: 'window.html',
    type: 'popup',
    width: 440,
    height: 560
  }, win => {
    windowId = win.id;
  });

  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    if (tabs[0]) {
      attachDebugger(tabs[0].id);
    }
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
    sendResponse({ items: sorted, requestCount, attached: !!debugTarget });
  }
  if (msg.type === 'clear_data') {
    collectedData.clear();
    requestCount = 0;
    sendResponse({ ok: true });
  }
});
