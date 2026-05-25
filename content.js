const URL_FILTER = 'threads/search';

function sendToBackground(json) {
  try {
    chrome.runtime.sendMessage({ type: 'threads_data', data: json });
  } catch (e) {
    console.log('[ThreadSorter] sendMessage error:', e);
  }
}

function handleResponse(url, getJson) {
  if (!url.includes(URL_FILTER)) return;
  getJson().then(json => {
    if (json && json.threads) {
      console.log('[ThreadSorter] captured threads:', json.threads.length);
      sendToBackground(json);
    }
  }).catch(() => {});
}

const origFetch = window.fetch;
window.fetch = async function (...args) {
  const resp = await origFetch.apply(this, args);
  const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
  if (url.includes(URL_FILTER)) {
    const clone = resp.clone();
    handleResponse(url, () => clone.json());
  }
  return resp;
};

const origOpen = XMLHttpRequest.prototype.open;
const origSend = XMLHttpRequest.prototype.send;

XMLHttpRequest.prototype.open = function (method, url, ...rest) {
  this._tsUrl = url;
  return origOpen.call(this, method, url, ...rest);
};

XMLHttpRequest.prototype.send = function (...args) {
  this.addEventListener('load', function () {
    if (this._tsUrl && this._tsUrl.includes(URL_FILTER)) {
      try {
        const json = JSON.parse(this.responseText);
        if (json && json.threads) {
          console.log('[ThreadSorter] XHR captured threads:', json.threads.length);
          sendToBackground(json);
        }
      } catch (e) {}
    }
  });
  return origSend.apply(this, args);
};

console.log('[ThreadSorter] content script loaded');
