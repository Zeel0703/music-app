// App State
let player;
let isPlayerReady = false;
let apiKey = localStorage.getItem('youtubeApiKey') || '';
let currentVideoId = null;
let currentPlaylistItems = [];

// UI Elements - Navigation & Views
const viewHome = document.getElementById('view-home');
const viewSearch = document.getElementById('view-search');
const viewLibrary = document.getElementById('view-library');
const viewPlaylist = document.getElementById('view-playlist');
const navItems = document.querySelectorAll('.nav-item');
const fullPlayerModal = document.getElementById('full-player');

// UI Elements - Setup
const apiKeySection = document.getElementById('apiKeySection');
const apiKeyInput = document.getElementById('apiKeyInput');
const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');

// UI Elements - Search & Lists
const searchInput = document.getElementById('searchInput');
const searchResultsSection = document.getElementById('searchResultsSection');
const searchResultsList = document.getElementById('searchResultsList');
const browseSection = document.getElementById('browseSection');
const recommendedList = document.getElementById('recommendedList');

// UI Elements - Mini Player
const miniTitle = document.getElementById('miniTitle');
const miniArtist = document.getElementById('miniArtist');
const miniThumbnail = document.getElementById('miniThumbnail');
const miniPlayBtn = document.getElementById('miniPlayBtn');

// UI Elements - Full Player
const fullTitle = document.getElementById('fullTitle');
const fullArtist = document.getElementById('fullArtist');
const fullThumbnail = document.getElementById('fullThumbnail');
const fullPlayBtn = document.getElementById('fullPlayBtn');
const progressBar = document.getElementById('progressBar');
const currentTimeEl = document.getElementById('currentTime');
const durationEl = document.getElementById('duration');

// --- Initialization ---
if (apiKey) {
    apiKeySection.style.display = 'none';
    fetchHomeData();
}

saveApiKeyBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    if (key) {
        apiKey = key;
        localStorage.setItem('youtubeApiKey', apiKey);
        apiKeySection.style.display = 'none';
        fetchHomeData();
    }
});

// --- Navigation Logic ---
window.switchView = function (viewName) {
    viewHome.classList.remove('active');
    viewSearch.classList.remove('active');
    viewLibrary.classList.remove('active');
    viewPlaylist.classList.remove('active');
    navItems.forEach(n => n.classList.remove('active'));

    if (viewName === 'home') {
        viewHome.classList.add('active');
        navItems[0].classList.add('active');
        window.scrollTo(0, 0);
    } else if (viewName === 'search') {
        viewSearch.classList.add('active');
        navItems[1].classList.add('active');
        window.scrollTo(0, 0);
    } else if (viewName === 'library') {
        viewLibrary.classList.add('active');
        navItems[2].classList.add('active');
        window.scrollTo(0, 0);
    } else if (viewName === 'playlist') {
        viewPlaylist.classList.add('active');
        window.scrollTo(0, 0);
    }
};

window.openPlaylist = function (title, query, imageSrc, desc) {
    switchView('playlist');
    document.getElementById('playlistTitle').textContent = title;
    document.getElementById('playlistDesc').textContent = desc || 'Curated just for you.';
    document.getElementById('playlistCover').src = imageSrc;

    const tracksContainer = document.getElementById('playlistTracks');
    tracksContainer.innerHTML = '<p style="color:var(--text-secondary); text-align:center; margin-top: 24px;">Loading tracks via YouTube...</p>';

    currentPlaylistItems = [];

    // Fetch Playlist songs
    fetchYouTube(query).then(items => {
        currentPlaylistItems = items;
        renderList(items, tracksContainer);
    }).catch(err => {
        tracksContainer.innerHTML = '<p style="color:var(--error); text-align:center;">Failed to fetch tracks.</p>';
    });
};

window.playFirstPlaylistTrack = function () {
    if (currentPlaylistItems && currentPlaylistItems.length > 0) {
        const item = currentPlaylistItems[0];
        const snippet = item.snippet;
        const trackTitle = snippet.title.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
        playTrack(item.id.videoId, trackTitle, snippet.channelTitle, snippet.thumbnails.high.url);
    }
}

window.openFullPlayer = function (event) {
    if (event.target.closest('.mini-play-btn')) return;
    fullPlayerModal.classList.add('open');
};

window.closeFullPlayer = function () {
    fullPlayerModal.classList.remove('open');
};

// --- YouTube IFrame API ---
window.onYouTubeIframeAPIReady = function () {
    console.log("YouTube API Ready - Initializing player...");
    player = new YT.Player('ytplayer', {
        height: '200', width: '200', videoId: '',
        playerVars: {
            'autoplay': 1,
            'controls': 0,
            'showinfo': 0,
            'rel': 0,
            'fs': 0,
            'playsinline': 1
        },
        events: {
            'onReady': onPlayerReady,
            'onStateChange': onPlayerStateChange,
            'onError': onPlayerError
        }
    });
}

function onPlayerReady(event) {
    console.log("Player Initialized Successfully!");
    isPlayerReady = true;
    setInterval(updateProgressBar, 1000);

    // Auto-play if queued
    if (currentVideoId && player.getPlayerState() !== YT.PlayerState.PLAYING) {
        player.loadVideoById(currentVideoId);
    }
}

function onPlayerError(event) {
    console.error("YouTube Player Error Code: ", event.data);
    if (event.data === 101 || event.data === 150) {
        console.warn("This video owner does not allow playback in embedded frames.");
        alert("This track restricts embedded playback. Playing next track or try another.");
    }
}

function onPlayerStateChange(event) {
    const isPlaying = event.data == YT.PlayerState.PLAYING;
    const icon = isPlaying ? 'pause' : 'play_arrow';

    // Use proper purple for mini Artist name
    miniArtist.style.color = '#a855f7';

    miniPlayBtn.innerHTML = `<span class="material-icons">${icon}</span>`;
    fullPlayBtn.innerHTML = `<span class="material-icons">${icon}</span>`;

    if (isPlaying) {
        const duration = player.getDuration();
        progressBar.max = duration;
    }
}

// --- Playback Controls ---
window.togglePlay = function (event) {
    if (event) event.stopPropagation();
    if (!isPlayerReady || !currentVideoId) {
        console.warn("Player not ready or no video ID loaded!");
        return;
    }
    if (player.getPlayerState() == YT.PlayerState.PLAYING) {
        player.pauseVideo();
    } else {
        player.playVideo();
    }
}

function playTrack(videoId, title, artist, thumbnail) {
    currentVideoId = videoId;
    console.log(`Commanded to play: ${title} (${videoId})`);

    // Update Mini Player UI
    miniTitle.textContent = title;
    miniArtist.textContent = artist;
    miniThumbnail.src = thumbnail;

    // Update Full Player UI
    fullTitle.textContent = title;
    fullArtist.textContent = artist;
    fullThumbnail.src = thumbnail;

    if (isPlayerReady) {
        player.loadVideoById(videoId);
        player.playVideo(); // Force play
    } else {
        console.warn("Player API hasn't dispatched onReady yet. Queued track.");
    }
}

// Player progress logic
progressBar.addEventListener('input', (e) => {
    if (isPlayerReady) {
        player.seekTo(e.target.value, true);
        currentTimeEl.textContent = formatTime(e.target.value);
        updateSliderBackground(e.target.value, player.getDuration() || 100);
    }
});

function updateProgressBar() {
    if (isPlayerReady && player.getPlayerState() == YT.PlayerState.PLAYING) {
        const time = player.getCurrentTime();
        progressBar.value = time;
        currentTimeEl.textContent = formatTime(time);

        const dur = player.getDuration();
        if (dur && dur > 0) {
            const remain = dur - time;
            durationEl.textContent = "-" + formatTime(remain);
            updateSliderBackground(time, dur);
        }
    }
}

function updateSliderBackground(time, dur) {
    if (dur > 0) {
        const percentage = (time / dur) * 100;
        progressBar.style.background = `linear-gradient(to right, #a855f7 ${percentage}%, #333 ${percentage}%)`;
    }
}

function formatTime(t) {
    if (isNaN(t) || !isFinite(t)) return "0:00";
    const mins = Math.floor(t / 60);
    const secs = Math.floor(t % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

// --- Data & Search API Logic ---
searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        executeSearch(searchInput.value.trim());
    }
});
searchInput.addEventListener('input', () => {
    if (searchInput.value.trim() === '') {
        browseSection.style.display = 'block';
        searchResultsSection.style.display = 'none';
    }
});

window.executeSearch = async function (query) {
    if (!apiKey || !query) return;
    switchView('search');
    searchInput.value = query;
    browseSection.style.display = 'none';
    searchResultsSection.style.display = 'block';

    searchResultsList.innerHTML = '<p style="color:var(--text-secondary)">Loading results...</p>';
    const items = await fetchYouTube(query + ' audio');
    renderList(items, searchResultsList);
}

// Fill the homepage with REAL music data based on top hits so it's playable instantly
async function fetchHomeData() {
    // Top hits
    const items = await fetchYouTube('Top Hit Songs Audio 2024');
    if (items.length >= 10) {
        // Recommend List (last 5)
        renderList(items.slice(5, 10), recommendedList);

        // Dynamic "Recently Played" (first 3) -> play directly
        setupDynamicCard('recentCard1', items[0]);
        setupDynamicCard('recentCard2', items[1]);
        setupDynamicCard('recentCard3', items[2]);

        // Dynamic "Top Mixes" -> play directly
        setupMixCard('mixCard1', items[3], "TRENDING NOW");
        setupMixCard('mixCard2', items[4], null);
        setupMixCard('mixCard3', items[5], null);
    }
}

function setupDynamicCard(id, item) {
    if (!item || !item.snippet) return;
    const el = document.getElementById(id);
    if (!el) return;

    const title = item.snippet.title.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    el.querySelector('h4').textContent = title.substring(0, 20) + '...';
    el.querySelector('p').textContent = item.snippet.channelTitle.substring(0, 15) + '...';
    const img = el.querySelector('.recent-img');
    img.style.background = `url(${item.snippet.thumbnails.high.url}) center/cover`;
    img.innerHTML = ''; // Remove icons so it's a real photo

    // Play immediately instead of opening a playlist
    el.onclick = () => playTrack(item.id.videoId, title, item.snippet.channelTitle, item.snippet.thumbnails.high.url);
}

function setupMixCard(id, item, customBadge) {
    if (!id || !item || !item.snippet) return;
    const el = document.getElementById(id);
    if (!el) return;

    const title = item.snippet.title.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    const thumb = item.snippet.thumbnails.high.url;
    const channel = item.snippet.channelTitle;

    if (id === 'mixCard1') {
        el.style.background = `linear-gradient(rgba(0,0,0,0.6), rgba(0,0,0,0.9)), url(${thumb}) center/cover`;
        el.querySelector('h2').textContent = title.substring(0, 25) + '...';
        el.querySelector('p').textContent = channel;
        if (customBadge) el.querySelector('.badge').textContent = customBadge;
        // Play directly
        el.querySelector('.btn-play-rounded').onclick = (e) => { e.stopPropagation(); playTrack(item.id.videoId, title, channel, thumb); };
        el.onclick = () => playTrack(item.id.videoId, title, channel, thumb);
    } else {
        el.style.background = `linear-gradient(rgba(0,0,0,0.7), rgba(0,0,0,0.9)), url(${thumb}) center/cover`;
        el.querySelector('h3').textContent = title.substring(0, 15) + '...';
        el.querySelector('.card-bottom p').textContent = channel;
        el.onclick = () => playTrack(item.id.videoId, title, channel, thumb);
    }
}

async function fetchYouTube(query) {
    try {
        // videoEmbeddable=true strictly forces the API to only return playable songs
        const response = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=15&q=${encodeURIComponent(query)}&type=video&videoCategoryId=10&videoEmbeddable=true&key=${apiKey}`);
        const data = await response.json();
        if (data.error) throw new Error(data.error.message);
        return data.items || [];
    } catch (err) {
        console.error("YouTube Fetch Error:", err);
        return [];
    }
}

function renderList(items, container) {
    container.innerHTML = '';
    if (!items || items.length === 0) {
        container.innerHTML = '<p style="color:var(--text-secondary);">No results found.</p>'; return;
    }

    items.forEach(item => {
        const snippet = item.snippet;
        const title = snippet.title.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
        if (!snippet.thumbnails || !snippet.thumbnails.high) return; // Skip broken items

        const card = document.createElement('div');
        card.className = 'list-item';
        card.innerHTML = `
            <img src="${snippet.thumbnails.high.url}" alt="Img">
            <div class="item-info">
                <h4>${title}</h4>
                <p>${snippet.channelTitle}</p>
            </div>
            <div class="item-actions">
                <span class="material-icons play-circ">play_arrow</span>
                <span class="material-icons">more_vert</span>
            </div>
        `;

        card.addEventListener('click', () => {
            playTrack(item.id.videoId, title, snippet.channelTitle, snippet.thumbnails.high.url);
        });

        container.appendChild(card);
    });
}
