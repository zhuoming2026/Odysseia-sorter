const URL_FILTER = 'threads/search';

chrome.devtools.network.onRequestFinished.addListener(request => {
  if (!request.request.url.includes(URL_FILTER)) return;

  request.getContent(content => {
    if (!content) return;
    try {
      const json = JSON.parse(content);
      if (json && json.threads) {
        chrome.runtime.sendMessage({ type: 'threads_data', data: json });
      }
    } catch (e) {}
  });
});

console.log('[ThreadSorter] DevTools listener active');
