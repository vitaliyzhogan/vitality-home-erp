const $ = id => document.getElementById(id);
chrome.storage.sync.get({ erp: 'http://localhost:3000', key: '', enabled: true }, s => { $('erp').value = s.erp; $('key').value = s.key; $('en').checked = s.enabled; });
$('save').onclick = () => {
  const s = { erp: $('erp').value.trim() || 'http://localhost:3000', key: $('key').value.trim(), enabled: $('en').checked };
  chrome.storage.sync.set(s, () => {
    $('st').textContent = 'Testing…';
    chrome.runtime.sendMessage({ type: 'api', path: '/api/clipper/meta' }, r => {
      $('st').innerHTML = r && r.ok ? `✓ Connected to ${r.data.company} — ${r.data.suppliers.length} vendors` : `✕ ${r ? r.error : 'No response'}`;
      $('st').style.color = r && r.ok ? '#3d4b37' : '#a3402c';
    });
    chrome.tabs.query({ active: true, currentWindow: true }, t => t[0] && chrome.tabs.sendMessage(t[0].id, { type: 'enabled', value: s.enabled }));
  });
};
$('clip').onclick = () => chrome.tabs.query({ active: true, currentWindow: true }, t => { if (t[0]) chrome.tabs.sendMessage(t[0].id, { type: 'open' }); window.close(); });
