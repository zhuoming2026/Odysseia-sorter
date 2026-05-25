const URL_FILTER = 'threads/search';

window.addEventListener('message', e => {
  if (e.data && e.data.type === '__threadsorter__') {
    try {
      chrome.runtime.sendMessage({ type: 'threads_data', data: e.data.payload });
    } catch (err) {}
  }
});

const script = document.createElement('script');
script.textContent = `(${function () {
  const FILTER = 'threads/search';

  function notify(json) {
    window.postMessage({ type: '__threadsorter__', payload: json }, '*');
  }

  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const resp = await origFetch.apply(this, args);
    const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
    if (url.includes(FILTER)) {
      try {
        const clone = resp.clone();
        const json = await clone.json();
        if (json && json.threads) {
          console.log('[ThreadSorter] captured', json.threads.length, 'threads via fetch');
          notify(json);
        }
      } catch (e) {}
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
      if (this._tsUrl && this._tsUrl.includes(FILTER)) {
        try {
          const json = JSON.parse(this.responseText);
          if (json && json.threads) {
            console.log('[ThreadSorter] captured', json.threads.length, 'threads via XHR');
            notify(json);
          }
        } catch (e) {}
      }
    });
    return origSend.apply(this, args);
  };

  console.log('[ThreadSorter] interceptor injected');
}})();`;
(document.head || document.documentElement).appendChild(script);
script.remove();

console.log('[ThreadSorter] content script loaded');
