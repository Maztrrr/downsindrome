/**
 * Central State Store for DownSindrome
 */

class AppState {
  constructor() {
    this.state = {
      url: '',
      platform: 'youtube', // Active by default matching mockup
      format: 'mp4',       // Active by default matching mockup
      quality: 'Best Available',
      qualityOptions: [
        { id: 'best', label: 'Best Available' },
        { id: '2160p', label: '2160p (4K)' },
        { id: '1440p', label: '1440p (2K)' },
        { id: '1080p', label: '1080p (FHD)' },
        { id: '720p', label: '720p (HD)' },
        { id: '480p', label: '480p (SD)' },
        { id: '360p', label: '360p (Low)' },
        { id: '240p', label: '240p (Mobile)' },
        { id: '144p', label: '144p (Saver)' },
        { id: 'audio', label: 'Audio Only (320k)' }
      ],
      mediaInfo: null,
      status: 'idle', // 'idle' | 'analyzing' | 'ready' | 'downloading' | 'complete' | 'error'
      progress: {
        stage: '',
        percent: 0,
        speed: '0 MB/s',
        eta: '--:--'
      },
      lastDownload: null,
      errorMessage: '',
      isSettingsOpen: false,
      isPlayingPreview: false
    };

    this.listeners = new Set();
  }

  getState() {
    return { ...this.state };
  }

  setState(updates) {
    this.state = { ...this.state, ...updates };
    this.notify();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch (e) {
        console.error('State subscriber error:', e);
      }
    }
  }
}

export const appState = new AppState();
