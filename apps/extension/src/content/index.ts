/**
 * Content script for newsjack.cc only.
 *
 * Sole purpose: receive auth handoff from the web app's
 * /auth/extension page via window.postMessage and store the
 * session in chrome.storage so the popup can read it.
 *
 * Article extraction has moved to programmatic injection from
 * the popup (see chrome.scripting.executeScript with `extractAndDetect`)
 * so the extension only requests broad host access at the moment
 * the user clicks the toolbar icon, satisfying the activeTab pattern
 * the Chrome Web Store wants to see.
 */
import { storage, type AuthHandoff } from '../lib/storage';

console.log('[NewsJack] Auth listener loaded on newsjack.cc');

// Listen for postMessage from newsjack.cc/auth/extension
window.addEventListener('message', async (event) => {
  if (event.origin !== 'https://newsjack.cc' && event.origin !== 'http://localhost:3000') {
    return;
  }

  if (event.data?.type === 'NEWSJACK_AUTH') {
    const handoff = event.data.payload as AuthHandoff;
    await storage.saveSession(handoff);

    console.log('[NewsJack] Auth received via postMessage for:', handoff.user.email);
    window.postMessage({ type: 'NEWSJACK_AUTH_RECEIVED' }, event.origin);
  }
});

// Legacy fallback: handle AUTH_FROM_WEB sent via chrome.runtime
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== 'AUTH_FROM_WEB') return;

  (async () => {
    await storage.saveSession(message.payload as AuthHandoff);
    sendResponse({ success: true });
  })();

  return true; // keep channel open for async response
});
