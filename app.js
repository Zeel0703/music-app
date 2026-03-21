// =============================================
// THE SONIC CURATOR - Complete Music App v1.0
// =============================================

// --- App State ---
let player;
let isPlayerReady = false;
let apiKey = localStorage.getItem('youtubeApiKey') || '';
let currentVideoId = null;
let currentTrack = null;
let currentPlaylistItems = [];
let playbackQueue = [];
let queueIndex = -1;
let isShuffled = false;
let repeatMode = 0; // 0=off, 1=all, 2=one
let likedSongs = JSON.parse(localStorage.getItem('likedSongs') || '[]');
let playHistory = [];
let previousView = 'home';

// --- UI Elements ---
const viewHome = document.getElementById('view-home');
const viewSearch = document.getElementById('view-search');
const viewLibrary = document.getElementById('view-library');
const viewPlaylist = document.getElementById('view-playlist');
const viewMoods = document.getElementById('view-moods');
const viewSettings = document.getElementById('view-settings');
const navItems = document.querySelectorAll('.nav-item');
const fullPlayerModal = document.getElementById('full-player');
const apiKeySection = document.getElementById('apiKeySection');
const apiKeyInput = document.getElementById('apiKeyInput');
const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');
const searchInput = document.getElementById('searchInput');
const searchResultsSection = document.getElementById('searchResultsSection');
const searchResultsList = document.getElementById('searchResultsList');
const browseSection = document.getElementById('browseSection');
const recommendedList = document.getElementById('recommendedList');
const miniTitle = document.getElementById('miniTitle');
const miniArtist = document.getElementById('miniArtist');
const miniThumbnail = document.getElementById('miniThumbnail');
const miniPlayBtn = document.getElementById('miniPlayBtn');
const fullTitle = document.getElementById('fullTitle');
const fullArtist = document.getElementById('fullArtist');
const fullThumbnail = document.getElementById('fullThumbnail');
const fullPlayBtn = document.getElementById('fullPlayBtn');
const progressBar = document.getElementById('progressBar');
const currentTimeEl = document.getElementById('currentTime');
const durationEl = document.getElementById('duration');
const lyricsOverlay = document.getElementById('lyricsOverlay');
const queueOverlay = document.getElementById('queueOverlay');

// --- Initialization ---
function initApp() {
    updateGreeting();
    updateLikedCount();
    if (apiKey) {
        apiKeySection.style.display = 'none';
        fetchHomeData();
    }
    // Register service worker
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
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

// --- Greeting Logic ---
function updateGreeting() {
    const hour = new Date().getHours();
    const el = document.getElementById('greetingText');
    if (!el) return;
    let greeting, sub;
    if (hour < 6) { greeting = 'Late Night'; sub = 'Curating your midnight atmosphere.'; }
    else if (hour < 12) { greeting = 'Good Morning'; sub = 'Start your day with the perfect soundtrack.'; }
    else if (hour < 17) { greeting = 'Good Afternoon'; sub = 'Powering through your afternoon vibes.'; }
    else if (hour < 21) { greeting = 'Good Evening'; sub = 'Winding down with curated tracks.'; }
    else { greeting = 'Good Night'; sub = 'Curating your late-night atmosphere.'; }
    el.innerHTML = `${greeting}<span>${sub}</span>`;
}

// --- Navigation ---
window.switchView = function (viewName) {
    const allViews = [viewHome, viewSearch, viewLibrary, viewPlaylist, viewMoods, viewSettings];
    allViews.forEach(v => { if (v) v.classList.remove('active'); });
    navItems.forEach(n => n.classList.remove('active'));

    const viewMap = {
        'home': [viewHome, 0],
        'search': [viewSearch, 1],
        'library': [viewLibrary, 2],
        'moods': [viewMoods, 3],
        'playlist': [viewPlaylist, -1],
        'settings': [viewSettings, -1]
    };

    const target = viewMap[viewName];
    if (target) {
        if (viewName !== 'playlist' && viewName !== 'settings') previousView = viewName;
        target[0].classList.add('active');
        if (target[1] >= 0) navItems[target[1]].classList.add('active');
        // Scroll to top of new view
        const vc = target[0].querySelector('.view-content');
        if (vc) vc.scrollTop = 0;
    }
};

window.goBackFromPlaylist = function () {
    switchView(previousView || 'library');
};

window.goBackFromSettings = function () {
    switchView(previousView || 'home');
};

// --- Library Tabs ---
window.filterLibrary = function (tab) {
    document.querySelectorAll('.library-tabs span').forEach(s => s.classList.remove('active'));
    event.target.classList.add('active');
};

// --- Playlist / Moods ---
window.openPlaylist = function (title, query, imageSrc, desc) {
    switchView('playlist');
    document.getElementById('playlistTitle').textContent = title;
    document.getElementById('playlistDesc').textContent = desc || 'Curated just for you.';
    document.getElementById('playlistCover').src = imageSrc;

    const tracksContainer = document.getElementById('playlistTracks');
    tracksContainer.innerHTML = '<p style="color:var(--text-secondary); text-align:center; margin-top: 24px;">Loading tracks via YouTube...</p>';
    currentPlaylistItems = [];

    fetchYouTube(query).then(items => {
        currentPlaylistItems = items;
        renderPlaylistTracks(items, tracksContainer);
    }).catch(() => {
        tracksContainer.innerHTML = '<p style="color:#ef4444; text-align:center;">Failed to fetch tracks.</p>';
    });
};

window.openMood = function (name, query) {
    openPlaylist(name + ' Vibes', query, `https://picsum.photos/seed/${name.toLowerCase()}/400/400`, `A curated ${name.toLowerCase()} playlist to match your mood.`);
};

window.openLikedSongs = function () {
    switchView('playlist');
    document.getElementById('playlistTitle').textContent = 'Liked Songs';
    document.getElementById('playlistDesc').textContent = `${likedSongs.length} tracks curated by you`;
    document.getElementById('playlistCover').src = 'https://picsum.photos/seed/liked/400/400';

    const tracksContainer = document.getElementById('playlistTracks');
    if (likedSongs.length === 0) {
        tracksContainer.innerHTML = '<p style="color:var(--text-secondary); text-align:center; margin-top: 24px;">No liked songs yet. Like your favorite songs!</p>';
        currentPlaylistItems = [];
        return;
    }
    // Convert liked songs to a format we can render
    currentPlaylistItems = likedSongs.map(s => ({
        id: { videoId: s.videoId },
        snippet: {
            title: s.title,
            channelTitle: s.artist,
            thumbnails: { high: { url: s.thumbnail } }
        }
    }));
    renderPlaylistTracks(currentPlaylistItems, tracksContainer);
};

window.playFirstPlaylistTrack = function () {
    if (currentPlaylistItems && currentPlaylistItems.length > 0) {
        // Set the full playlist as queue
        playbackQueue = currentPlaylistItems.map(item => ({
            videoId: item.id.videoId,
            title: cleanTitle(item.snippet.title),
            artist: item.snippet.channelTitle,
            thumbnail: item.snippet.thumbnails.high.url
        }));
        queueIndex = 0;
        const t = playbackQueue[0];
        playTrack(t.videoId, t.title, t.artist, t.thumbnail);
        updateQueueUI();
    }
};

window.shuffleAndPlay = function () {
    if (currentPlaylistItems && currentPlaylistItems.length > 0) {
        playbackQueue = currentPlaylistItems.map(item => ({
            videoId: item.id.videoId,
            title: cleanTitle(item.snippet.title),
            artist: item.snippet.channelTitle,
            thumbnail: item.snippet.thumbnails.high.url
        }));
        // Shuffle
        for (let i = playbackQueue.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [playbackQueue[i], playbackQueue[j]] = [playbackQueue[j], playbackQueue[i]];
        }
        queueIndex = 0;
        isShuffled = true;
        document.getElementById('shuffleBtn').classList.add('active-control');
        const t = playbackQueue[0];
        playTrack(t.videoId, t.title, t.artist, t.thumbnail);
        updateQueueUI();
    }
};

// --- Full Player ---
window.openFullPlayer = function (event) {
    if (event && event.target.closest('.mini-play-btn')) return;
    fullPlayerModal.classList.add('open');
};

window.closeFullPlayer = function () {
    fullPlayerModal.classList.remove('open');
    lyricsOverlay.classList.remove('open');
    queueOverlay.classList.remove('open');
};

// --- YouTube IFrame API ---
window.onYouTubeIframeAPIReady = function () {
    player = new YT.Player('ytplayer', {
        height: '200', width: '200', videoId: '',
        playerVars: {
            'autoplay': 1, 'controls': 0, 'showinfo': 0,
            'rel': 0, 'fs': 0, 'playsinline': 1
        },
        events: {
            'onReady': onPlayerReady,
            'onStateChange': onPlayerStateChange,
            'onError': onPlayerError
        }
    });
};

function onPlayerReady() {
    isPlayerReady = true;
    setInterval(updateProgressBar, 500);
    if (currentVideoId && player.getPlayerState() !== YT.PlayerState.PLAYING) {
        player.loadVideoById(currentVideoId);
    }
}

function onPlayerError(event) {
    console.error("Player Error:", event.data);
    if (event.data === 101 || event.data === 150) {
        // Skip to next track if current one is restricted
        if (playbackQueue.length > 0 && queueIndex < playbackQueue.length - 1) {
            playNext();
        }
    }
}

function onPlayerStateChange(event) {
    const isPlaying = event.data == YT.PlayerState.PLAYING;
    const icon = isPlaying ? 'pause' : 'play_arrow';

    miniArtist.style.color = '#a855f7';
    miniPlayBtn.innerHTML = `<span class="material-icons">${icon}</span>`;
    fullPlayBtn.innerHTML = `<span class="material-icons">${icon}</span>`;

    const lyricsPlayBtn = document.getElementById('lyricsPlayBtn');
    if (lyricsPlayBtn) lyricsPlayBtn.textContent = icon;

    if (isPlaying) {
        progressBar.max = player.getDuration();
        const lp = document.getElementById('lyricsProgressBar');
        if (lp) lp.max = player.getDuration();
    }

    // Auto-play next when track ends
    if (event.data == YT.PlayerState.ENDED) {
        if (repeatMode === 2 && currentVideoId) {
            player.loadVideoById(currentVideoId);
        } else {
            playNext();
        }
    }
}

// --- Playback Controls ---
window.togglePlay = function (event) {
    if (event) event.stopPropagation();
    if (!isPlayerReady || !currentVideoId) return;
    if (player.getPlayerState() == YT.PlayerState.PLAYING) {
        player.pauseVideo();
    } else {
        player.playVideo();
    }
};

function playTrack(videoId, title, artist, thumbnail) {
    currentVideoId = videoId;
    currentTrack = { videoId, title, artist, thumbnail };

    miniTitle.textContent = title;
    miniArtist.textContent = artist;
    miniThumbnail.src = thumbnail;
    fullTitle.textContent = title;
    fullArtist.textContent = artist;
    fullThumbnail.src = thumbnail;

    // Update like button state
    updateHeartBtn();

    // Update lyrics info
    document.getElementById('lyricsTrackTitle').textContent = title;
    document.getElementById('lyricsTrackArtist').textContent = artist;
    document.getElementById('lyricsThumb').src = thumbnail;

    if (isPlayerReady) {
        player.loadVideoById(videoId);
        player.playVideo();
    }

    // Add to play history
    playHistory = playHistory.filter(h => h.videoId !== videoId);
    playHistory.unshift({ videoId, title, artist, thumbnail });
    if (playHistory.length > 50) playHistory.pop();
}

window.playNext = function () {
    if (playbackQueue.length === 0) return;
    if (queueIndex < playbackQueue.length - 1) {
        queueIndex++;
        const t = playbackQueue[queueIndex];
        playTrack(t.videoId, t.title, t.artist, t.thumbnail);
        updateQueueUI();
    } else if (repeatMode === 1) {
        queueIndex = 0;
        const t = playbackQueue[0];
        playTrack(t.videoId, t.title, t.artist, t.thumbnail);
        updateQueueUI();
    }
};

window.playPrevious = function () {
    if (playbackQueue.length === 0) return;
    // If more than 3 seconds in, restart current track
    if (isPlayerReady && player.getCurrentTime() > 3) {
        player.seekTo(0, true);
        return;
    }
    if (queueIndex > 0) {
        queueIndex--;
        const t = playbackQueue[queueIndex];
        playTrack(t.videoId, t.title, t.artist, t.thumbnail);
        updateQueueUI();
    }
};

window.toggleShuffle = function () {
    isShuffled = !isShuffled;
    document.getElementById('shuffleBtn').classList.toggle('active-control', isShuffled);
    if (isShuffled && playbackQueue.length > 1) {
        const current = playbackQueue[queueIndex];
        const remaining = playbackQueue.filter((_, i) => i !== queueIndex);
        for (let i = remaining.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
        }
        playbackQueue = [current, ...remaining];
        queueIndex = 0;
        updateQueueUI();
    }
};

window.toggleRepeat = function () {
    repeatMode = (repeatMode + 1) % 3;
    const btn = document.getElementById('repeatBtn');
    btn.classList.toggle('active-control', repeatMode > 0);
    btn.querySelector('.material-icons').textContent = repeatMode === 2 ? 'repeat_one' : 'repeat';
};

// --- Like / Heart ---
window.toggleLike = function () {
    if (!currentTrack) return;
    const idx = likedSongs.findIndex(s => s.videoId === currentTrack.videoId);
    if (idx >= 0) {
        likedSongs.splice(idx, 1);
    } else {
        likedSongs.push({ ...currentTrack });
    }
    localStorage.setItem('likedSongs', JSON.stringify(likedSongs));
    updateHeartBtn();
    updateLikedCount();
};

function updateHeartBtn() {
    const btn = document.getElementById('heartBtn');
    if (!btn || !currentTrack) return;
    const isLiked = likedSongs.some(s => s.videoId === currentTrack.videoId);
    btn.querySelector('.material-icons').textContent = isLiked ? 'favorite' : 'favorite_border';
    btn.classList.toggle('liked', isLiked);
}

function updateLikedCount() {
    const el = document.getElementById('likedCount');
    if (el) el.textContent = `${likedSongs.length} tracks curated by you`;
    const stat = document.getElementById('playlistCountStat');
    if (stat) stat.textContent = likedSongs.length;
    const settingsCount = document.getElementById('settingsTrackCount');
    if (settingsCount) settingsCount.textContent = likedSongs.length;
}

// --- Progress Bar ---
progressBar.addEventListener('input', (e) => {
    if (isPlayerReady) {
        player.seekTo(e.target.value, true);
        currentTimeEl.textContent = formatTime(e.target.value);
        updateSliderBackground(progressBar, e.target.value, player.getDuration() || 100);
    }
});

const lyricsProgressBar = document.getElementById('lyricsProgressBar');
if (lyricsProgressBar) {
    lyricsProgressBar.addEventListener('input', (e) => {
        if (isPlayerReady) {
            player.seekTo(e.target.value, true);
            updateSliderBackground(lyricsProgressBar, e.target.value, player.getDuration() || 100);
        }
    });
}

function updateProgressBar() {
    if (isPlayerReady && player.getPlayerState && player.getPlayerState() == YT.PlayerState.PLAYING) {
        const time = player.getCurrentTime();
        const dur = player.getDuration();
        progressBar.value = time;

        if (lyricsProgressBar) lyricsProgressBar.value = time;

        currentTimeEl.textContent = formatTime(time);
        if (dur && dur > 0) {
            durationEl.textContent = "-" + formatTime(dur - time);
            updateSliderBackground(progressBar, time, dur);
            if (lyricsProgressBar) updateSliderBackground(lyricsProgressBar, time, dur);
            updateLyricsHighlight(time, dur);
        }
    }
}

function updateSliderBackground(slider, time, dur) {
    if (dur > 0) {
        const pct = (time / dur) * 100;
        slider.style.background = `linear-gradient(to right, #a855f7 ${pct}%, #333 ${pct}%)`;
    }
}

function formatTime(t) {
    if (isNaN(t) || !isFinite(t)) return "0:00";
    const mins = Math.floor(t / 60);
    const secs = Math.floor(t % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

// --- Queue UI ---
window.toggleQueue = function () {
    queueOverlay.classList.toggle('open');
    lyricsOverlay.classList.remove('open');
    updateQueueUI();
};

window.clearQueue = function () {
    playbackQueue = currentTrack ? [{ ...currentTrack }] : [];
    queueIndex = 0;
    updateQueueUI();
};

function updateQueueUI() {
    const list = document.getElementById('queueList');
    const info = document.getElementById('queueInfo');
    const remaining = playbackQueue.slice(queueIndex + 1);
    info.textContent = `${remaining.length} Track${remaining.length !== 1 ? 's' : ''} Remaining`;

    if (remaining.length === 0) {
        list.innerHTML = '<p style="color:var(--text-secondary); text-align:center; padding:32px;">Queue is empty. Play songs to build your queue!</p>';
        return;
    }

    list.innerHTML = '';
    remaining.forEach((track, i) => {
        const item = document.createElement('div');
        item.className = 'queue-item';
        item.innerHTML = `
            <span class="material-icons drag-handle">drag_indicator</span>
            <img src="${track.thumbnail}" alt="">
            <div class="queue-item-info">
                <h4>${track.title}</h4>
                <p>${track.artist}</p>
            </div>
        `;
        item.addEventListener('click', () => {
            queueIndex = queueIndex + 1 + i;
            playTrack(track.videoId, track.title, track.artist, track.thumbnail);
            updateQueueUI();
        });
        list.appendChild(item);
    });
}

// --- Lyrics ---
let currentLyrics = [];
let lyricsAvailable = false;

window.toggleLyrics = function () {
    lyricsOverlay.classList.toggle('open');
    queueOverlay.classList.remove('open');
    if (lyricsOverlay.classList.contains('open') && currentTrack) {
        fetchLyrics(currentTrack.title, currentTrack.artist);
    }
};

async function fetchLyrics(title, artist) {
    const body = document.getElementById('lyricsBody');
    body.innerHTML = '<p class="lyrics-loading">Searching for lyrics...</p>';
    currentLyrics = [];
    lyricsAvailable = false;

    // Clean title for better matching
    const cleanedTitle = title
        .replace(/\(.*?\)/g, '')
        .replace(/\[.*?\]/g, '')
        .replace(/official.*?(video|audio|lyrics)/gi, '')
        .replace(/ft\.?.*$/i, '')
        .replace(/feat\.?.*$/i, '')
        .trim();

    const cleanedArtist = artist
        .replace(/ - Topic$/i, '')
        .replace(/VEVO$/i, '')
        .trim();

    try {
        const res = await fetch(`https://api.lyrics.ovh/v1/${encodeURIComponent(cleanedArtist)}/${encodeURIComponent(cleanedTitle)}`);
        if (!res.ok) throw new Error('Not found');
        const data = await res.json();
        if (!data.lyrics || data.lyrics.trim() === '') throw new Error('Empty');

        const lines = data.lyrics.split('\n').filter(l => l.trim() !== '');
        currentLyrics = lines;
        lyricsAvailable = true;

        body.innerHTML = '';
        lines.forEach((line, i) => {
            const p = document.createElement('p');
            p.className = 'lyrics-line';
            p.textContent = line;
            p.dataset.index = i;
            p.addEventListener('click', () => {
                if (isPlayerReady && player.getDuration()) {
                    const seekTo = (i / lines.length) * player.getDuration();
                    player.seekTo(seekTo, true);
                }
            });
            body.appendChild(p);
        });
    } catch {
        body.innerHTML = `
            <div class="lyrics-not-found">
                <span class="material-icons">lyrics</span>
                Lyrics not available for this track.<br>
                <small style="color:#555; margin-top:8px; display:block;">Try searching for a song with a cleaner title.</small>
            </div>`;
    }
}

function updateLyricsHighlight(time, duration) {
    if (!lyricsAvailable || currentLyrics.length === 0) return;
    const progress = time / duration;
    const activeIdx = Math.floor(progress * currentLyrics.length);
    const lines = document.querySelectorAll('.lyrics-line');

    lines.forEach((line, i) => {
        line.classList.remove('active', 'past');
        if (i === activeIdx) {
            line.classList.add('active');
            // Auto-scroll to active line
            if (lyricsOverlay.classList.contains('open')) {
                const body = document.getElementById('lyricsBody');
                const offset = line.offsetTop - body.clientHeight / 2 + line.clientHeight / 2;
                body.scrollTo({ top: offset, behavior: 'smooth' });
            }
        } else if (i < activeIdx) {
            line.classList.add('past');
        }
    });
}

// --- Search ---
searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') executeSearch(searchInput.value.trim());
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
};

// --- Home Data ---
async function fetchHomeData() {
    const items = await fetchYouTube('Top Hit Songs Audio 2024');
    if (items.length >= 10) {
        renderList(items.slice(5, 10), recommendedList);
        setupDynamicCard('recentCard1', items[0]);
        setupDynamicCard('recentCard2', items[1]);
        setupDynamicCard('recentCard3', items[2]);
        setupMixCard('mixCard1', items[3], "TRENDING NOW");
        setupMixCard('mixCard2', items[4], null);
        setupMixCard('mixCard3', items[5], null);
    }
}

function setupDynamicCard(id, item) {
    if (!item || !item.snippet) return;
    const el = document.getElementById(id);
    if (!el) return;
    const title = cleanTitle(item.snippet.title);
    el.querySelector('h4').textContent = title.substring(0, 20) + (title.length > 20 ? '...' : '');
    el.querySelector('p').textContent = item.snippet.channelTitle.substring(0, 15) + '...';
    const img = el.querySelector('.recent-img');
    img.style.background = `url(${item.snippet.thumbnails.high.url}) center/cover`;
    img.innerHTML = '';
    el.onclick = () => {
        setQueueFromItem(item);
        playTrack(item.id.videoId, title, item.snippet.channelTitle, item.snippet.thumbnails.high.url);
    };
}

function setupMixCard(id, item, customBadge) {
    if (!id || !item || !item.snippet) return;
    const el = document.getElementById(id);
    if (!el) return;
    const title = cleanTitle(item.snippet.title);
    const thumb = item.snippet.thumbnails.high.url;
    const channel = item.snippet.channelTitle;

    if (id === 'mixCard1') {
        el.style.background = `linear-gradient(rgba(0,0,0,0.6), rgba(0,0,0,0.9)), url(${thumb}) center/cover`;
        el.querySelector('h2').textContent = title.substring(0, 25) + (title.length > 25 ? '...' : '');
        el.querySelector('p').textContent = channel;
        if (customBadge) el.querySelector('.badge').textContent = customBadge;
        el.querySelector('.btn-play-rounded').onclick = (e) => { e.stopPropagation(); setQueueFromItem(item); playTrack(item.id.videoId, title, channel, thumb); };
        el.onclick = () => { setQueueFromItem(item); playTrack(item.id.videoId, title, channel, thumb); };
    } else {
        el.style.background = `linear-gradient(rgba(0,0,0,0.7), rgba(0,0,0,0.9)), url(${thumb}) center/cover`;
        el.querySelector('h3').textContent = title.substring(0, 15) + (title.length > 15 ? '...' : '');
        el.querySelector('.card-bottom p').textContent = channel;
        el.onclick = () => { setQueueFromItem(item); playTrack(item.id.videoId, title, channel, thumb); };
    }
}

function setQueueFromItem(item) {
    const t = {
        videoId: item.id.videoId,
        title: cleanTitle(item.snippet.title),
        artist: item.snippet.channelTitle,
        thumbnail: item.snippet.thumbnails.high.url
    };
    if (playbackQueue.length === 0) {
        playbackQueue = [t];
        queueIndex = 0;
    }
}

// --- YouTube API ---
async function fetchYouTube(query) {
    try {
        const response = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=15&q=${encodeURIComponent(query)}&type=video&videoCategoryId=10&videoEmbeddable=true&key=${apiKey}`);
        const data = await response.json();
        if (data.error) throw new Error(data.error.message);
        return data.items || [];
    } catch (err) {
        console.error("YouTube Fetch Error:", err);
        return [];
    }
}

// --- Rendering ---
function renderList(items, container) {
    container.innerHTML = '';
    if (!items || items.length === 0) {
        container.innerHTML = '<p style="color:var(--text-secondary);">No results found.</p>';
        return;
    }
    items.forEach(item => {
        const snippet = item.snippet;
        const title = cleanTitle(snippet.title);
        if (!snippet.thumbnails || !snippet.thumbnails.high) return;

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
            </div>
        `;
        card.addEventListener('click', () => {
            // Set full search results as queue
            playbackQueue = items.filter(i => i.snippet.thumbnails && i.snippet.thumbnails.high).map(i => ({
                videoId: i.id.videoId,
                title: cleanTitle(i.snippet.title),
                artist: i.snippet.channelTitle,
                thumbnail: i.snippet.thumbnails.high.url
            }));
            queueIndex = playbackQueue.findIndex(q => q.videoId === item.id.videoId);
            playTrack(item.id.videoId, title, snippet.channelTitle, snippet.thumbnails.high.url);
            updateQueueUI();
        });
        container.appendChild(card);
    });
}

function renderPlaylistTracks(items, container) {
    container.innerHTML = '';
    if (!items || items.length === 0) {
        container.innerHTML = '<p style="color:var(--text-secondary);">No tracks found.</p>';
        return;
    }
    items.forEach((item, index) => {
        const snippet = item.snippet;
        const title = cleanTitle(snippet.title);
        if (!snippet.thumbnails || !snippet.thumbnails.high) return;

        const card = document.createElement('div');
        card.className = 'list-item';
        if (currentVideoId === item.id.videoId) card.classList.add('active-track');

        card.innerHTML = `
            <span class="track-number">${String(index + 1).padStart(2, '0')}</span>
            <img src="${snippet.thumbnails.high.url}" alt="Img">
            <div class="item-info">
                <h4>${title}</h4>
                <p>${snippet.channelTitle}</p>
            </div>
            <span class="track-duration">--:--</span>
        `;
        card.addEventListener('click', () => {
            playbackQueue = items.filter(i => i.snippet.thumbnails && i.snippet.thumbnails.high).map(i => ({
                videoId: i.id.videoId,
                title: cleanTitle(i.snippet.title),
                artist: i.snippet.channelTitle,
                thumbnail: i.snippet.thumbnails.high.url
            }));
            queueIndex = index;
            playTrack(item.id.videoId, title, snippet.channelTitle, snippet.thumbnails.high.url);
            // Update active state
            container.querySelectorAll('.list-item').forEach(el => el.classList.remove('active-track'));
            card.classList.add('active-track');
            updateQueueUI();
        });
        container.appendChild(card);
    });
}

// --- Settings ---
window.promptApiKey = function () {
    const newKey = prompt('Enter your YouTube Data API v3 Key:', apiKey);
    if (newKey && newKey.trim()) {
        apiKey = newKey.trim();
        localStorage.setItem('youtubeApiKey', apiKey);
        alert('API Key updated successfully!');
    }
};

window.clearAppCache = function () {
    if (confirm('Clear all cached data?')) {
        if ('caches' in window) {
            caches.keys().then(names => names.forEach(name => caches.delete(name)));
        }
        alert('Cache cleared!');
    }
};

window.resetApp = function () {
    if (confirm('This will delete all your data including liked songs, playlists, and settings. Are you sure?')) {
        localStorage.clear();
        location.reload();
    }
};

// --- Utility ---
function cleanTitle(title) {
    return title.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

// --- Start ---
initApp();
