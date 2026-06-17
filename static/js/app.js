// State management for the application
let appState = {
  releases: [],
  filteredReleases: [],
  selectedFilter: 'all',
  searchQuery: '',
  selectedItem: null // Currently selected item for Twitter composition
};

// CONSTANTS
const TWITTER_URL_LIMIT = 23; // X (formerly Twitter) counts all URLs as 23 characters
const TWITTER_MAX_LIMIT = 280;

// Initialize when DOM content is fully loaded
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  fetchReleaseNotes(false);
});

// Event Listeners Registration
function setupEventListeners() {
  // Refresh button
  const btnRefresh = document.getElementById('btn-refresh');
  if (btnRefresh) {
    btnRefresh.addEventListener('click', () => fetchReleaseNotes(true));
  }

  // Search input
  const searchInput = document.getElementById('search-input');
  const btnClearSearch = document.getElementById('btn-clear-search');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      appState.searchQuery = e.target.value;
      if (btnClearSearch) {
        btnClearSearch.style.display = appState.searchQuery ? 'flex' : 'none';
      }
      filterAndRender();
    });
  }

  // Clear search button
  if (btnClearSearch && searchInput) {
    btnClearSearch.addEventListener('click', () => {
      searchInput.value = '';
      appState.searchQuery = '';
      btnClearSearch.style.display = 'none';
      filterAndRender();
    });
  }

  // Filter Pills
  const filterPills = document.querySelectorAll('.filter-pill');
  filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      appState.selectedFilter = pill.getAttribute('data-filter');
      filterAndRender();
    });
  });

  // Stat Cards (filter by clicking stats)
  const statCards = document.querySelectorAll('.stat-card');
  statCards.forEach(card => {
    card.addEventListener('click', () => {
      const type = card.getAttribute('data-type');
      
      // Update the filter pills active state
      filterPills.forEach(p => {
        if (p.getAttribute('data-filter') === type) {
          p.classList.add('active');
        } else {
          p.classList.remove('active');
        }
      });

      appState.selectedFilter = type;
      filterAndRender();
    });
  });

  // Dialog Controls
  const dialog = document.getElementById('tweet-dialog');
  const btnCloseDialog = document.getElementById('btn-close-dialog');
  const btnCancelDialog = document.getElementById('btn-cancel-dialog');
  const btnShareTweet = document.getElementById('btn-share-tweet');
  const tweetTextarea = document.getElementById('tweet-textarea');

  if (dialog) {
    // Click outside dialog to close (light dismiss fallback)
    dialog.addEventListener('click', (e) => {
      const rect = dialog.getBoundingClientRect();
      const isInDialog = (
        rect.top <= e.clientY && e.clientY <= rect.top + rect.height &&
        rect.left <= e.clientX && e.clientX <= rect.left + rect.width
      );
      if (!isInDialog) {
        closeTweetDialog();
      }
    });
  }

  if (btnCloseDialog) btnCloseDialog.addEventListener('click', closeTweetDialog);
  if (btnCancelDialog) btnCancelDialog.addEventListener('click', closeTweetDialog);

  if (tweetTextarea) {
    tweetTextarea.addEventListener('input', () => {
      updateTweetCharacterCountAndPreview();
    });
  }

  if (btnShareTweet) {
    btnShareTweet.addEventListener('click', shareOnX);
  }
}

// Fetch Release Notes from the Flask backend API
async function fetchReleaseNotes(forceRefresh = false) {
  const refreshIcon = document.getElementById('refresh-icon');
  const syncStatusText = document.getElementById('sync-status-text');
  const syncStatusDot = document.querySelector('.status-dot');

  // Toggle loading UI
  if (refreshIcon) refreshIcon.classList.add('spinning');
  if (syncStatusText) syncStatusText.textContent = forceRefresh ? 'Fetching latest...' : 'Loading notes...';
  if (syncStatusDot) {
    syncStatusDot.className = 'status-dot status-fetching';
  }

  try {
    const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    
    const resData = await response.json();
    if (resData.status === 'success') {
      appState.releases = resData.data.entries;
      
      // Update cache status message
      const lastFetchedDate = new Date(resData.last_fetched * 1000);
      const timeString = lastFetchedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (syncStatusText) {
        syncStatusText.textContent = resData.cached 
          ? `Synced (Cached ${timeString})` 
          : `Synced (Live ${timeString})`;
      }
      if (syncStatusDot) {
        syncStatusDot.className = 'status-dot status-idle';
      }

      // Calculate stats based on full uncached data
      calculateStats(appState.releases);
      
      // Filter and render
      filterAndRender();
    } else {
      throw new Error(resData.message || 'Unknown server error');
    }
  } catch (error) {
    console.error('Error fetching release notes:', error);
    if (syncStatusText) syncStatusText.textContent = 'Sync failed. Try again.';
    if (syncStatusDot) {
      syncStatusDot.className = 'status-dot status-issue'; // Red dot for errors
    }
    renderErrorState(error.message);
  } finally {
    if (refreshIcon) refreshIcon.classList.remove('spinning');
  }
}

// Calculate Dashboard stats from releases
function calculateStats(releases) {
  let total = 0;
  let features = 0;
  let announcements = 0;
  let issues = 0;

  releases.forEach(entry => {
    entry.items.forEach(item => {
      total++;
      if (item.type === 'Feature') features++;
      else if (item.type === 'Announcement') announcements++;
      else if (item.type === 'Issue' || item.type === 'Deprecation') issues++;
    });
  });

  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-features').textContent = features;
  document.getElementById('stat-announcements').textContent = announcements;
  document.getElementById('stat-issues').textContent = issues;
}

// Filter release notes based on active state criteria and render
function filterAndRender() {
  const query = appState.searchQuery.toLowerCase().trim();
  const filter = appState.selectedFilter;

  let filtered = [];

  appState.releases.forEach(entry => {
    let matchingItems = entry.items.filter(item => {
      // 1. Filter by tag type
      if (filter !== 'all') {
        if (filter === 'Issue') {
          // Group Issue and Deprecations under Issues category card
          if (item.type !== 'Issue' && item.type !== 'Deprecation') return false;
        } else if (item.type !== filter) {
          return false;
        }
      }

      // 2. Filter by search query
      if (query) {
        const typeMatch = item.type.toLowerCase().includes(query);
        const contentMatch = item.html.toLowerCase().includes(query);
        const dateMatch = entry.date.toLowerCase().includes(query);
        return typeMatch || contentMatch || dateMatch;
      }

      return true;
    });

    if (matchingItems.length > 0) {
      // Deep copy entry but with filtered items
      filtered.push({
        ...entry,
        items: matchingItems
      });
    }
  });

  appState.filteredReleases = filtered;
  renderTimeline();
}

// Render the timeline release cards to the screen
function renderTimeline() {
  const container = document.getElementById('releases-timeline');
  if (!container) return;

  if (appState.filteredReleases.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="material-symbols-outlined">search_off</span>
        <h3>No Release Notes Found</h3>
        <p>No updates match your current filters or search terms. Try clearing your search or choosing a different category.</p>
      </div>
    `;
    return;
  }

  let html = '';

  appState.filteredReleases.forEach((entry, entryIdx) => {
    html += `
      <div class="timeline-group" id="group-${entryIdx}">
        <div class="timeline-date-header">
          <div class="timeline-node"></div>
          <h2 class="timeline-date-title">${entry.date}</h2>
        </div>
        <div class="timeline-cards-list">
    `;

    entry.items.forEach((item, itemIdx) => {
      const itemId = `item-${entryIdx}-${itemIdx}`;
      const typeClass = `badge-${item.type.toLowerCase()}`;
      
      html += `
        <article class="release-card" data-type="${item.type}" id="${itemId}">
          <div class="card-header">
            <span class="type-badge ${typeClass}">${item.type}</span>
            <div class="card-actions">
              <button class="btn-tweet-action" onclick="window.prepareTweet('${entryIdx}', '${itemIdx}')" title="Tweet this update">
                <span class="material-symbols-outlined">share</span>
                <span>Tweet</span>
              </button>
            </div>
          </div>
          <div class="release-item-content">
            ${item.html}
          </div>
          <div class="card-footer">
            <a href="${entry.link}" class="card-link" target="_blank" rel="noopener noreferrer" title="View official release notes source page">
              <span>View Source</span>
              <span class="material-symbols-outlined">open_in_new</span>
            </a>
          </div>
        </article>
      `;
    });

    html += `
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

// Render error message block in timeline area
function renderErrorState(message) {
  const container = document.getElementById('releases-timeline');
  if (!container) return;

  container.innerHTML = `
    <div class="empty-state" style="border-color: var(--color-issue-border); background-color: rgba(239,68,68,0.02)">
      <span class="material-symbols-outlined" style="color: var(--color-issue)">error</span>
      <h3>Failed to Load Release Notes</h3>
      <p style="color: var(--text-muted); margin-bottom: 1.5rem;">${message || 'Could not fetch data from the server endpoint.'}</p>
      <button class="btn btn-secondary" onclick="window.location.reload()">Reload Web App</button>
    </div>
  `;
}

// Strip HTML tags for clean text composition
function stripHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // Add spacing for lists
  doc.querySelectorAll('li').forEach(li => {
    li.textContent = `• ${li.textContent}\n`;
  });
  return doc.body.textContent || "";
}

// Prepare Tweet: Triggered when "Tweet" button inside cards is clicked
window.prepareTweet = function(entryIdx, itemIdx) {
  const entry = appState.filteredReleases[entryIdx];
  const item = entry.items[itemIdx];
  
  appState.selectedItem = {
    date: entry.date,
    link: entry.link,
    type: item.type,
    html: item.html
  };

  const cleanText = stripHtml(item.html).trim();
  
  // Twitter Link Calculation Logic:
  // We compose:
  // 📢 BigQuery [Type] ([Date])
  // [Body Text Summary]
  // Read more: [Link]
  
  const prefix = `📢 BigQuery ${item.type} (${entry.date})\n\n`;
  const suffix = `\n\nRead more: `;
  
  // X limits to 280, URL is counted as exactly 23 chars
  const reservedLength = prefix.length + suffix.length + TWITTER_URL_LIMIT;
  const availableForBody = TWITTER_MAX_LIMIT - reservedLength;
  
  let tweetBody = cleanText;
  if (tweetBody.length > availableForBody) {
    tweetBody = tweetBody.slice(0, availableForBody - 3) + "...";
  }

  const defaultTweetText = `${prefix}${tweetBody}${suffix}${entry.link}`;
  
  // Populate dialog elements
  const textarea = document.getElementById('tweet-textarea');
  if (textarea) {
    textarea.value = defaultTweetText;
  }

  // Update mock timestamp in visual card
  const mockTimestamp = document.getElementById('x-tweet-timestamp');
  if (mockTimestamp) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    mockTimestamp.textContent = `${timeStr} · ${dateStr}`;
  }

  updateTweetCharacterCountAndPreview();
  
  // Open dialog modal with animations
  const dialog = document.getElementById('tweet-dialog');
  if (dialog) {
    dialog.showModal();
  }
};

// Close tweet compositing dialog
function closeTweetDialog() {
  const dialog = document.getElementById('tweet-dialog');
  if (dialog) {
    dialog.close();
  }
  appState.selectedItem = null;
}

// Calculate character length compliant with X's link shortener logic
function getXCompliantLength(text, url) {
  let tempText = text;
  if (url) {
    // Find URL in text and count it as exactly 23 chars
    // Else, if URL is not explicitly in the text but appended, handle similarly
    const escapedUrl = url.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const urlRegex = new RegExp(escapedUrl, 'g');
    if (urlRegex.test(tempText)) {
      tempText = tempText.replace(urlRegex, 'a'.repeat(TWITTER_URL_LIMIT));
    }
  }
  
  // Detect any other HTTP/HTTPS links and replace them with 23-char placeholder
  const generalUrlRegex = /https?:\/\/[^\s]+/g;
  tempText = tempText.replace(generalUrlRegex, 'a'.repeat(TWITTER_URL_LIMIT));
  
  return tempText.length;
}

// Live update characters counts and Tweet mockup card preview
function updateTweetCharacterCountAndPreview() {
  const textarea = document.getElementById('tweet-textarea');
  const charCountLabel = document.getElementById('char-count');
  const previewText = document.getElementById('x-tweet-preview-text');
  const progressCircle = document.getElementById('progress-circle');
  const btnShare = document.getElementById('btn-share-tweet');
  
  if (!textarea || !charCountLabel) return;
  
  const text = textarea.value;
  const link = appState.selectedItem ? appState.selectedItem.link : '';
  const xLength = getXCompliantLength(text, link);
  
  charCountLabel.textContent = `${xLength} / ${TWITTER_MAX_LIMIT}`;
  
  // Update colors and warnings based on character counts
  charCountLabel.classList.remove('warning', 'error');
  if (xLength > TWITTER_MAX_LIMIT) {
    charCountLabel.classList.add('error');
    if (btnShare) btnShare.disabled = true;
  } else if (xLength >= TWITTER_MAX_LIMIT - 30) {
    charCountLabel.classList.add('warning');
    if (btnShare) btnShare.disabled = false;
  } else {
    if (btnShare) btnShare.disabled = false;
  }
  
  // Update progress ring SVG circle indicator
  if (progressCircle) {
    const radius = progressCircle.r.baseVal.value;
    const circumference = radius * 2 * Math.PI;
    progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    
    // Calculate percentage (maxed at 100%)
    const pct = Math.min(xLength / TWITTER_MAX_LIMIT, 1.0);
    const offset = circumference - (pct * circumference);
    progressCircle.style.strokeDashoffset = offset;
    
    // Change progress ring color
    if (xLength > TWITTER_MAX_LIMIT) {
      progressCircle.style.stroke = 'var(--color-issue)';
    } else if (xLength >= TWITTER_MAX_LIMIT - 30) {
      progressCircle.style.stroke = 'var(--color-deprecation)';
    } else {
      progressCircle.style.stroke = 'var(--color-primary)';
    }
  }

  // Update live preview post mockup text
  if (previewText) {
    previewText.textContent = text;
  }
}

// Post composition to X (formerly Twitter) using Web Share intent
function shareOnX() {
  const textarea = document.getElementById('tweet-textarea');
  if (!textarea) return;
  
  const text = textarea.value;
  const link = appState.selectedItem ? appState.selectedItem.link : '';
  const xLength = getXCompliantLength(text, link);
  
  if (xLength > TWITTER_MAX_LIMIT) {
    alert(`Your tweet exceeds the X character limit by ${xLength - TWITTER_MAX_LIMIT} characters. Please shorten it before posting.`);
    return;
  }
  
  // Open Tweet Intent Web Page
  const shareUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
  window.open(shareUrl, '_blank', 'noopener,noreferrer');
  
  // Close compose dialog
  closeTweetDialog();
}
