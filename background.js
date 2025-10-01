// Use browser API for Firefox compatibility, with chrome as fallback
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

// Initialize storage on install
browserAPI.runtime.onInstalled.addListener(() => {
  browserAPI.storage.local.get(['scrollData'], (result) => {
    if (!result.scrollData) {
      browserAPI.storage.local.set({
        scrollData: {
          instagram: {},
          youtube: {},
          lastResetDate: new Date().toDateString()
        }
      });
    }
  });
});

// Helper function to get today's date string
function getTodayDateString() {
  return new Date().toDateString();
}

// Helper function to check and reset daily data
async function checkAndResetDailyData() {
  const result = await browserAPI.storage.local.get(['scrollData']);
  const data = result.scrollData || {
    instagram: {},
    youtube: {},
    lastResetDate: getTodayDateString()
  };
  
  const today = getTodayDateString();
  
  if (data.lastResetDate !== today) {
    // Archive previous day's data
    const yesterday = data.lastResetDate;
    if (!data.archive) {
      data.archive = {};
    }
    data.archive[yesterday] = {
      instagram: Object.keys(data.instagram[yesterday] || {}).length,
      youtube: Object.keys(data.youtube[yesterday] || {}).length
    };
    
    // Reset daily counts but keep archive
    data.lastResetDate = today;
    data.instagram[today] = {};
    data.youtube[today] = {};
    
    await browserAPI.storage.local.set({ scrollData: data });
  }
  
  return data;
}

// Update badge based on active tab
async function updateBadge(tabId) {
  try {
    const tab = await browserAPI.tabs.get(tabId);
    const data = await checkAndResetDailyData();
    const today = getTodayDateString();
    
    let count = 0;
    let color = '#666666';
    
    if (tab.url) {
      if (tab.url.includes('instagram.com')) {
        count = Object.keys(data.instagram[today] || {}).length;
        color = '#E4405F'; // Instagram pink
      } else if (tab.url.includes('youtube.com')) {
        count = Object.keys(data.youtube[today] || {}).length;
        color = '#FF0000'; // YouTube red
      }
    }
    
    browserAPI.action.setBadgeText({
      text: count > 0 ? count.toString() : '',
      tabId: tabId
    });
    
    browserAPI.action.setBadgeBackgroundColor({
      color: color,
      tabId: tabId
    });
  } catch (error) {
    console.error('Error updating badge:', error);
  }
}

// Listen for tab updates
browserAPI.tabs.onActivated.addListener((activeInfo) => {
  updateBadge(activeInfo.tabId);
});

browserAPI.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete') {
    updateBadge(tabId);
  }
});

// Listen for messages from content script
browserAPI.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'contentViewed') {
    handleContentViewed(request.platform, request.contentId, sender.tab.id).then(() => {
      sendResponse({ success: true });
    });
    return true; // Keep message channel open for async response
  } else if (request.action === 'getStats') {
    getStats().then(stats => {
      sendResponse(stats);
    });
    return true;
  }
});

// Handle new content viewed
async function handleContentViewed(platform, contentId, tabId) {
  const data = await checkAndResetDailyData();
  const today = getTodayDateString();
  
  // Initialize today's data if not exists
  if (!data[platform]) {
    data[platform] = {};
  }
  if (!data[platform][today]) {
    data[platform][today] = {};
  }
  
  // Only add if it's unique content for today
  if (!data[platform][today][contentId]) {
    data[platform][today][contentId] = {
      timestamp: Date.now(),
      viewed: true
    };
    
    await browserAPI.storage.local.set({ scrollData: data });
    
    // Update badge for the current tab
    updateBadge(tabId);
  }
}

// Get statistics for popup
async function getStats() {
  const data = await checkAndResetDailyData();
  const today = getTodayDateString();
  
  const todayInstagram = Object.keys(data.instagram[today] || {}).length;
  const todayYoutube = Object.keys(data.youtube[today] || {}).length;
  
  // Calculate all-time totals
  let allTimeInstagram = 0;
  let allTimeYoutube = 0;
  
  // Count from all days
  Object.keys(data.instagram || {}).forEach(date => {
    allTimeInstagram += Object.keys(data.instagram[date] || {}).length;
  });
  
  Object.keys(data.youtube || {}).forEach(date => {
    allTimeYoutube += Object.keys(data.youtube[date] || {}).length;
  });
  
  // Add archived data if exists
  if (data.archive) {
    Object.values(data.archive).forEach(day => {
      allTimeInstagram += day.instagram || 0;
      allTimeYoutube += day.youtube || 0;
    });
  }
  
  return {
    today: {
      instagram: todayInstagram,
      youtube: todayYoutube,
      total: todayInstagram + todayYoutube
    },
    allTime: {
      instagram: allTimeInstagram,
      youtube: allTimeYoutube,
      total: allTimeInstagram + allTimeYoutube
    }
  };
}