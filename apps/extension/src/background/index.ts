import { storage, type AuthHandoff } from '../lib/storage';

const APP_URL = 'https://newsjack.cc';

console.log('[NewsJack] Background service worker started');

// Handle extension install/update
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('[NewsJack] Extension installed');
    // Open welcome/signup page
    chrome.tabs.create({
      url: `${APP_URL}/auth/extension`,
    });
  } else if (details.reason === 'update') {
    console.log('[NewsJack] Extension updated to version', chrome.runtime.getManifest().version);
  }
});

// Handle messages from content script or popup
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message, sendResponse);
  return true; // Keep channel open for async response
});

async function handleMessage(
  message: { type: string; payload?: unknown },
  sendResponse: (response: unknown) => void
) {
  switch (message.type) {
    case 'GET_USER': {
      const user = await storage.getUser();
      sendResponse({ user });
      break;
    }

    case 'LOGOUT': {
      await storage.clearAll();
      sendResponse({ success: true });
      break;
    }

    case 'AUTH_FROM_WEB': {
      const handoff = message.payload as AuthHandoff;
      await storage.saveSession(handoff);

      console.log('[NewsJack] Auth received from web app for:', handoff.user.email);
      sendResponse({ success: true });
      break;
    }

    case 'UPDATE_BADGE': {
      const { remaining } = message.payload as { remaining: number };
      // Update badge to show remaining generations
      chrome.action.setBadgeText({ text: remaining.toString() });
      // Brand red while generations remain; muted slate once spent (off-brand
      // sky-blue removed for consistency with the red NewsJack identity)
      chrome.action.setBadgeBackgroundColor({ color: remaining > 0 ? '#ef4444' : '#64748b' });
      sendResponse({ success: true });
      break;
    }

    case 'OPEN_APP': {
      chrome.tabs.create({ url: APP_URL });
      sendResponse({ success: true });
      break;
    }

    default:
      console.warn('[NewsJack] Unknown message type:', message.type);
      sendResponse({ error: 'Unknown message type' });
  }
}

// Clear badge when extension is clicked (popup opens)
chrome.action.onClicked.addListener(() => {
  // This won't fire if popup is set, but good to have
});
