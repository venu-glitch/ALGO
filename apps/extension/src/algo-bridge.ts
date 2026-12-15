// Same-origin bridge running inside the ALGO Web App tab.
// Forwards active preferences straight into the Chrome extension without third-party cookie issues.

function pushStoredSnapshot(): void {
  try {
    const raw = localStorage.getItem('algo_extension_sync');
    if (!raw) return;
    const payload = JSON.parse(raw);
    chrome.runtime.sendMessage({ type: 'ALGO_BRIDGE_PUSH', payload }).catch(() => {});
  } catch {
    // ignore malformed storage
  }
}

// 1. Push any already-loaded state immediately when the ALGO tab opens or extension reloads
pushStoredSnapshot();

// 2. Listen for live mode switches from the ALGO Web App (strict same-origin check)
window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  if (event.data?.type === 'ALGO_WEB_STATE_SYNC' && event.data.payload) {
    chrome.runtime
      .sendMessage({
        type: 'ALGO_BRIDGE_PUSH',
        payload: event.data.payload,
        forceSteer: Boolean(event.data.forceSteer),
      })
      .catch(() => {});
  }
});

// 3. Respond to pull/activate requests from the extension popup or background worker
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'ALGO_BRIDGE_PULL') {
    const raw = localStorage.getItem('algo_extension_sync');
    if (raw) {
      const payload = JSON.parse(raw);
      chrome.runtime.sendMessage({ type: 'ALGO_BRIDGE_PUSH', payload }).catch(() => {});
      sendResponse({ ok: true, payload });
    } else {
      sendResponse({ ok: false });
    }
    return true;
  }

  if (msg?.type === 'ALGO_BRIDGE_ACTIVATE' && msg.profileId) {
    const token = localStorage.getItem('algo_token');
    if (!token) {
      sendResponse({ ok: false, error: 'Not signed in on ALGO tab' });
      return true;
    }
    fetch('/v1/preferences/activate', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        profile_id: msg.profileId,
        source: 'extension',
        idempotency_key: `ext_${msg.profileId}_${Date.now()}`,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        sendResponse({ ok: Boolean(data?.success), data });
      })
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg?.type === 'ALGO_BRIDGE_FEEDBACK' && msg.feedback) {
    const token = localStorage.getItem('algo_token');
    if (!token) {
      sendResponse({ ok: false });
      return true;
    }
    fetch('/v1/content/feedback', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(msg.feedback),
    })
      .then((r) => r.json())
      .then((data) => sendResponse({ ok: Boolean(data?.saved), data }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  return false;
});
