// Use browser API for Firefox compatibility, with chrome as fallback
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

// SVG icons for platforms (sanitized constants)
const instagramIcon = `
  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="20" height="20" rx="5" stroke="#E4405F" stroke-width="2"/>
    <circle cx="12" cy="12" r="4" stroke="#E4405F" stroke-width="2"/>
    <circle cx="17.5" cy="6.5" r="1.5" fill="#E4405F"/>
  </svg>
`;

const youtubeIcon = `
  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="4" width="20" height="16" rx="3" stroke="#FF0000" stroke-width="2"/>
    <path d="M10 15V9L15 12L10 15Z" fill="#FF0000"/>
  </svg>
`;

// Store previous stats to prevent unnecessary re-renders
let previousStats = null;

// Format numbers with K/M suffixes
function formatNumber(num) {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
}

// Animate number counting
function animateCount(element, start, target) {
  const duration = 800;
  const startTime = performance.now();
  
  function update(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    
    // Easing function
    const easeOutQuart = 1 - Math.pow(1 - progress, 4);
    const current = Math.floor(start + (target - start) * easeOutQuart);
    
    element.textContent = formatNumber(current);
    
    if (progress < 1) {
      requestAnimationFrame(update);
    } else {
      // Ensure final value is set
      element.textContent = formatNumber(target);
    }
  }
  
  requestAnimationFrame(update);
}

// Check if stats have changed
function statsChanged(newStats, oldStats) {
  if (!oldStats) return true;
  
  return (
    newStats.today.instagram !== oldStats.today.instagram ||
    newStats.today.youtube !== oldStats.today.youtube ||
    newStats.allTime.instagram !== oldStats.allTime.instagram ||
    newStats.allTime.youtube !== oldStats.allTime.youtube
  );
}

// Update individual count without full re-render
function updateCount(element, newValue) {
  const currentValue = parseInt(element.dataset.currentValue) || 0;
  
  if (currentValue !== newValue) {
    element.dataset.currentValue = newValue;
    animateCount(element, currentValue, newValue);
  }
}

// Helper function to safely create SVG from string
function createSvgFromString(svgString) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const svg = doc.documentElement;
  return svg;
}

// Helper function to safely set SVG content
function setSvgContent(element, svgString) {
  // Use DOMParser to safely create SVG without innerHTML
  const svg = createSvgFromString(svgString);
  
  if (svg && svg.tagName === 'svg') {
    // Clear the target element and append the SVG
    while (element.firstChild) {
      element.removeChild(element.firstChild);
    }
    element.appendChild(svg);
  }
}

// Helper function to create element with attributes
function createElement(tag, attributes = {}, children = []) {
  const element = document.createElement(tag);
  
  Object.entries(attributes).forEach(([key, value]) => {
    if (key === 'className') {
      element.className = value;
    } else if (key === 'textContent') {
      element.textContent = value;
    } else if (key === 'svgContent') {
      // Special handling for SVG content
      setSvgContent(element, value);
    } else {
      element.setAttribute(key, value);
    }
  });
  
  children.forEach(child => {
    if (typeof child === 'string') {
      element.appendChild(document.createTextNode(child));
    } else if (child) {
      element.appendChild(child);
    }
  });
  
  return element;
}

// Create platform card
function createPlatformCard(platform, id, iconSvg) {
  const iconDiv = createElement('div', { className: 'platform-icon' });
  setSvgContent(iconDiv, iconSvg);
  
  return createElement('div', { className: `platform-card ${platform}` }, [
    iconDiv,
    createElement('div', { className: 'platform-name', textContent: platform === 'instagram' ? 'Instagram' : 'YouTube' }),
    createElement('div', { 
      className: 'platform-count', 
      id: id,
      'data-current-value': '0',
      textContent: '0'
    })
  ]);
}

// Create section
function createSection(title, sectionType, stats) {
  const section = createElement('div', { className: 'section' }, [
    createElement('h2', { className: 'section-title', textContent: title }),
    createElement('div', { className: 'platform-stats' }, [
      createPlatformCard('instagram', `${sectionType}-instagram`, instagramIcon),
      createPlatformCard('youtube', `${sectionType}-youtube`, youtubeIcon)
    ]),
    createElement('div', { className: 'total-row' }, [
      createElement('span', { className: 'total-label', textContent: `Total ${title}` }),
      createElement('span', { 
        className: 'total-count', 
        id: `${sectionType}-total`,
        'data-current-value': '0',
        textContent: '0'
      })
    ])
  ]);
  
  return section;
}

// Build initial stats UI
function buildStatsUI() {
  const container = document.getElementById('stats-container');
  
  // Clear container
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
  
  // Add today section
  container.appendChild(createSection('Today', 'today'));
  
  // Add divider
  container.appendChild(createElement('div', { className: 'divider' }));
  
  // Add all-time section
  container.appendChild(createSection('All Time', 'alltime'));
}

// Load and display stats
async function loadStats() {
  try {
    // Get stats from background script
    const stats = await new Promise((resolve) => {
      browserAPI.runtime.sendMessage({ action: 'getStats' }, resolve);
    });
    
    // Only update if stats have actually changed
    if (!statsChanged(stats, previousStats)) {
      return;
    }
    
    const container = document.getElementById('stats-container');
    
    // If this is the first load, build the full HTML
    if (!previousStats) {
      buildStatsUI();
      
      // Animate initial values
      setTimeout(() => {
        updateCount(document.getElementById('today-instagram'), stats.today.instagram);
        updateCount(document.getElementById('today-youtube'), stats.today.youtube);
        updateCount(document.getElementById('today-total'), stats.today.total);
        updateCount(document.getElementById('alltime-instagram'), stats.allTime.instagram);
        updateCount(document.getElementById('alltime-youtube'), stats.allTime.youtube);
        updateCount(document.getElementById('alltime-total'), stats.allTime.total);
      }, 100);
    } else {
      // Just update the changed values
      updateCount(document.getElementById('today-instagram'), stats.today.instagram);
      updateCount(document.getElementById('today-youtube'), stats.today.youtube);
      updateCount(document.getElementById('today-total'), stats.today.total);
      updateCount(document.getElementById('alltime-instagram'), stats.allTime.instagram);
      updateCount(document.getElementById('alltime-youtube'), stats.allTime.youtube);
      updateCount(document.getElementById('alltime-total'), stats.allTime.total);
    }
    
    previousStats = stats;
    
  } catch (error) {
    console.error('Error loading stats:', error);
    const container = document.getElementById('stats-container');
    
    // Clear and show error
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    
    const errorSection = createElement('div', { className: 'section' }, [
      createElement('p', { 
        textContent: 'Error loading statistics',
        style: 'text-align: center; color: #ef4444;'
      })
    ]);
    
    container.appendChild(errorSection);
  }
}

// Load stats when popup opens
document.addEventListener('DOMContentLoaded', loadStats);

// Check for updates every 2 seconds (less frequent to prevent jitter)
setInterval(loadStats, 2000);