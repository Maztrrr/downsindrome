/**
 * DownSindrome Main Application Entry Point
 */

import { appState } from './state.js';
import { UIManager } from './ui.js';
import { detectPlatform, isValidUrl } from './utils/validation.js';
import { downloaderService } from './downloader/downloader.js';

class DownSindromeApp {
  constructor() {
    this.ui = new UIManager();
  }

  init() {
    console.log('[DownSindrome] Initializing extension panel...');
    this.ui.init();
    this.bindAppEvents();
  }

  bindAppEvents() {
    const submitBtn = document.getElementById('submit-btn');
    const urlInput = document.getElementById('url-input');
    const downloadBtn = document.getElementById('download-btn');

    // Auto-detect platform when typing/pasting
    urlInput.addEventListener('input', (e) => {
      const url = e.target.value.trim();
      if (url) {
        const detected = detectPlatform(url);
        if (detected) {
          appState.setState({ platform: detected });
        }
      }
    });

    // Analyze URL on submit click
    submitBtn.addEventListener('click', async () => {
      const url = urlInput.value.trim();
      if (!url) {
        urlInput.focus();
        return;
      }

      if (!isValidUrl(url)) {
        appState.setState({
          status: 'error',
          errorMessage: 'Unsupported URL. Please enter a valid YouTube or Instagram link.'
        });
        return;
      }

      const platform = detectPlatform(url);
      appState.setState({
        url,
        platform,
        status: 'analyzing',
        errorMessage: ''
      });

      try {
        const mediaInfo = await downloaderService.analyzeUrl(url, platform);
        
        // Populate formats if available
        if (mediaInfo.formats && mediaInfo.formats.length > 0) {
          appState.setState({
            qualityOptions: mediaInfo.formats,
            quality: mediaInfo.formats[0].label
          });
          this.ui.populateQualityMenu(mediaInfo.formats);
        }

        appState.setState({
          mediaInfo,
          status: 'ready'
        });
      } catch (err) {
        appState.setState({
          status: 'error',
          errorMessage: err.message || 'Failed to analyze URL. Please check your link.'
        });
      }
    });

    // Download & Import Action Button
    downloadBtn.addEventListener('click', async () => {
      const state = appState.getState();
      if (!state.mediaInfo) return;

      appState.setState({
        status: 'downloading',
        progress: { stage: 'Initializing...', percent: 0, speed: '0 MB/s', eta: '--:--' }
      });

      await downloaderService.startDownload({
        mediaInfo: state.mediaInfo,
        quality: state.quality,
        format: state.format,
        onProgress: (progress) => {
          appState.setState({ progress });
        },
        onComplete: (result) => {
          appState.setState({
            status: 'complete',
            lastDownload: result
          });
        },
        onError: (err) => {
          appState.setState({
            status: 'error',
            errorMessage: err.message || 'Download failed.'
          });
        }
      });
    });
  }
}

// Bootstrap
document.addEventListener('DOMContentLoaded', () => {
  const app = new DownSindromeApp();
  app.init();
});
