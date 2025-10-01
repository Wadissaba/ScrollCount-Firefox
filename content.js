// Use browser API for Firefox compatibility, with chrome as fallback
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

// Track viewed content IDs
const viewedContent = new Set();
let isTracking = false;
let currentPlatform = '';

// Determine platform
if (window.location.hostname.includes('instagram.com')) {
  currentPlatform = 'instagram';
} else if (window.location.hostname.includes('youtube.com')) {
  currentPlatform = 'youtube';
}

// Extract content ID from URL or element
function extractContentId(element, platform) {
  if (platform === 'instagram') {
    // Try multiple methods to get the content ID
    
    // Method 1: Check current URL for reel ID
    const urlMatch = window.location.pathname.match(/\/reels?\/([A-Za-z0-9_-]+)/);
    if (urlMatch) {
      console.log("Extracted Instagram Reel ID from URL:", urlMatch[1]);
      return urlMatch[1];
    }

    // Method 2: Look for video element and traverse up to find link
    const video = element.querySelector('video') || element.closest('article')?.querySelector('video');
    if (video) {
      console.log("Found Instagram Reel video:", video);

      // Try to find the link in various parent structures
      let currentEl = element;
      for (let i = 0; i < 10; i++) {
        if (!currentEl) break;
        
        // Look for any links with /reel/ or /reels/
        const links = currentEl.querySelectorAll('a[href*="/reel"]');
        for (const link of links) {
          const match = link.href.match(/\/reels?\/([A-Za-z0-9_-]+)/);
          if (match) {
            console.log("Extracted Instagram Reel ID from link:", match[1]);
            return match[1];
          }
        }
        
        currentEl = currentEl.parentElement;
      }
    }

    // Method 3: Look for article with data attributes or specific structure
    const article = element.closest('article') || element;
    const allLinks = article.querySelectorAll('a[href*="/reel"]');
    for (const link of allLinks) {
      const match = link.href.match(/\/reels?\/([A-Za-z0-9_-]+)/);
      if (match) {
        console.log("Extracted Instagram Reel ID from article link:", match[1]);
        return match[1];
      }
    }

    console.warn("Failed to extract content ID for element:", element);
    return null;
  } else if (platform === 'youtube') {
    // For YouTube Shorts
    const urlMatch = window.location.pathname.match(/\/shorts\/([A-Za-z0-9_-]+)/);
    if (urlMatch) {
      console.log("Extracted YouTube Short ID:", urlMatch[1]);
      return urlMatch[1];
    }

    // For shorts in feed
    const ytdLink = element.closest('ytd-rich-item-renderer, ytd-video-renderer, ytd-reel-video-renderer');
    if (ytdLink) {
      const link = ytdLink.querySelector('a[href*="/shorts/"]');
      if (link) {
        const match = link.href.match(/\/shorts\/([A-Za-z0-9_-]+)/);
        if (match) {
          console.log("Extracted YouTube Short ID (feed):", match[1]);
          return match[1];
        }
      }
    }
  }

  console.warn("Failed to extract content ID for element:", element);
  return null;
}

// Check if element is in viewport
function isInViewport(element) {
  const rect = element.getBoundingClientRect();
  const windowHeight = window.innerHeight || document.documentElement.clientHeight;
  const windowWidth = window.innerWidth || document.documentElement.clientWidth;

  // Consider element in viewport if at least partially visible
  const verticalVisible = (rect.top < windowHeight && rect.bottom > 0);
  const horizontalVisible = (rect.left < windowWidth && rect.right > 0);

  return verticalVisible && horizontalVisible;
}

// Track content when it comes into view
function trackVisibleContent() {
  if (!currentPlatform || !isTracking) return;

  let contentElements = [];

  if (currentPlatform === 'instagram') {
    // Check if we're on reels page
    if (window.location.pathname.includes('/reels/') || window.location.pathname.includes('/reel/')) {
      // Try multiple selectors for Instagram's changing structure
      contentElements = [
        ...document.querySelectorAll('article'),
        ...document.querySelectorAll('div[role="presentation"]'),
        ...document.querySelectorAll('video')
      ];
      
      // Filter to only unique elements and those with videos
      const uniqueElements = new Set();
      contentElements = contentElements.filter(el => {
        // For video elements, get their parent article
        if (el.tagName === 'VIDEO') {
          el = el.closest('article') || el.closest('div[role="presentation"]') || el;
        }
        
        if (!uniqueElements.has(el)) {
          uniqueElements.add(el);
          return true;
        }
        return false;
      });

      console.log(`Found ${contentElements.length} potential Instagram Reel elements`);
    }
  } else if (currentPlatform === 'youtube') {
    // Check if we're on shorts page
    if (window.location.pathname.includes('/shorts/')) {
      contentElements = document.querySelectorAll('#shorts-player, ytd-reel-video-renderer');
    } else {
      // Shorts in feed
      contentElements = document.querySelectorAll('a[href*="/shorts/"]');
    }
  }

  contentElements.forEach(element => {
    if (isInViewport(element)) {
      const contentId = extractContentId(element, currentPlatform);

      if (contentId && !viewedContent.has(contentId)) {
        viewedContent.add(contentId);

        // Send to background script
        browserAPI.runtime.sendMessage({
          action: 'contentViewed',
          platform: currentPlatform,
          contentId: contentId
        });

        console.log(`Sent message: Viewed ${currentPlatform} content ID: ${contentId}`);
      }
    }
  });
}

// Setup observers based on platform
function setupObservers() {
  if (currentPlatform === 'instagram') {
    // Start tracking when on reels
    if (window.location.pathname.includes('/reels/') || window.location.pathname.includes('/reel/')) {
      isTracking = true;
      console.log("Instagram Reels page detected, starting tracking");
      trackVisibleContent();
    }

    // Watch for URL changes (Instagram is SPA)
    let lastUrl = location.href;
    new MutationObserver(() => {
      const url = location.href;
      if (url !== lastUrl) {
        lastUrl = url;
        console.log("URL changed to:", url);
        if (url.includes('/reels/') || url.includes('/reel/')) {
          isTracking = true;
          console.log("Switched to Reels, starting tracking");
          setTimeout(trackVisibleContent, 1000); // Wait for content to load
        } else {
          isTracking = false;
          console.log("Left Reels, stopping tracking");
        }
      }
    }).observe(document, { subtree: true, childList: true });

    // Additional observer for content changes within reels
    const observer = new MutationObserver(() => {
      if (isTracking) {
        setTimeout(trackVisibleContent, 500);
      }
    });
    
    observer.observe(document.body, { 
      childList: true, 
      subtree: true 
    });

  } else if (currentPlatform === 'youtube') {
    // Start tracking when on shorts
    if (window.location.pathname.includes('/shorts/')) {
      isTracking = true;
      trackVisibleContent();
    }

    // Watch for navigation in YouTube SPA
    let lastUrl = location.href;
    new MutationObserver(() => {
      const url = location.href;
      if (url !== lastUrl) {
        lastUrl = url;
        if (url.includes('/shorts/')) {
          isTracking = true;
          setTimeout(trackVisibleContent, 1000); // Wait for content to load
        } else {
          isTracking = false;
        }
      }
    }).observe(document, { subtree: true, childList: true });
  }
}

// Listen for scroll events
let scrollTimeout;
window.addEventListener('scroll', () => {
  clearTimeout(scrollTimeout);
  scrollTimeout = setTimeout(() => {
    trackVisibleContent();
  }, 100);
});

// Listen for swipe/navigation events on Instagram
if (currentPlatform === 'instagram') {
  // Track when videos start playing (indicates new reel)
  document.addEventListener('play', (e) => {
    if (e.target.tagName === 'VIDEO' && isTracking) {
      console.log("Video play detected");
      setTimeout(trackVisibleContent, 500);
    }
  }, true);
  
  // Track keyboard navigation (arrow keys)
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && isTracking) {
      setTimeout(trackVisibleContent, 800);
    }
  });
}

// Initialize
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupObservers);
} else {
  setupObservers();
}

// Track initial content with multiple attempts
setTimeout(trackVisibleContent, 1000);
setTimeout(trackVisibleContent, 2000);
setTimeout(trackVisibleContent, 3000);