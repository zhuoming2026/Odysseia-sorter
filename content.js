const URL_FILTER = 'threads/search';
const origFetch = window.fetch;

window.fetch = async function (...args) {
  const resp = await origFetch.apply(this, args);
  const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';

  if (url.includes(URL_FILTER)) {
    try {
      const clone = resp.clone();
      const json = await clone.json();
      chrome.runtime.sendMessage({ type: 'threads_data', data: json });
    } catch (e) {}
  }

  return resp;
};
