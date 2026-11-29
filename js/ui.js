/**
 * UI Renderer and Event Bridge for DownSindrome
 */

import { appState } from './state.js';
import { downloaderService } from './downloader/downloader.js';
import { settingsManager } from './settings/settings.js';
import { AfterEffectsBridge } from './aftereffects/import.js';

export class UIManager {
  constructor() {
    this.elements = {};
  }

  init() {
    // Cache DOM Elements
    this.elements = {
      // Header
      settingsBtn: document.getElementById('settings-btn'),
      
      // Input bar
      urlInput: document.getElementById('url-input'),
      submitBtn: document.getElementById('submit-btn'),
      
      // Preview
      previewContainer: document.getElementById('preview-container'),
      previewImage: document.getElementById('preview-image'),
      previewVideo: document.getElementById('preview-video'),
      previewPlayBtn: document.getElementById('preview-play-btn'),
      previewMetaBadge: document.getElementById('preview-meta-badge'),
      previewMetaTitle: document.getElementById('preview-meta-title'),
      previewMetaChannel: document.getElementById('preview-meta-channel'),
      previewMetaDuration: document.getElementById('preview-meta-duration'),
      
      // Quality
      qualityContainer: document.getElementById('quality-container'),
      qualityTrigger: document.getElementById('quality-trigger'),
      qualityLabel: document.getElementById('quality-label'),
      qualityMenu: document.getElementById('quality-menu'),
      
      // Format
      formatMp4Btn: document.getElementById('format-mp4-btn'),
      formatMp3Btn: document.getElementById('format-mp3-btn'),
      
      // Platform
      platformYoutube: document.getElementById('platform-youtube'),
      platformInstagram: document.getElementById('platform-instagram'),
      
      // Action & Progress
      downloadBtn: document.getElementById('download-btn'),
      progressCard: document.getElementById('progress-card'),
      progressStage: document.getElementById('progress-stage'),
      progressPercent: document.getElementById('progress-percent'),
      progressBarFill: document.getElementById('progress-bar-fill'),
      progressSpeed: document.getElementById('progress-speed'),
      progressEta: document.getElementById('progress-eta'),
      progressCancelBtn: document.getElementById('progress-cancel-btn'),
      
      // Success Card
      successCard: document.getElementById('success-card'),
      successFilename: document.getElementById('success-filename'),
      successImportAeBtn: document.getElementById('success-import-ae-btn'),
      successDismissBtn: document.getElementById('success-dismiss-btn'),
      
      // Error
      errorBanner: document.getElementById('error-banner'),
      errorMessage: document.getElementById('error-message'),
      errorRetryBtn: document.getElementById('error-retry-btn'),
      
      // Settings Modal
      settingsModalBackdrop: document.getElementById('settings-modal-backdrop'),
      settingsModalCloseBtn: document.getElementById('settings-modal-close-btn'),
      settingDownloadDir: document.getElementById('setting-download-dir'),
      settingAutoImport: document.getElementById('setting-auto-import'),
      settingNotifications: document.getElementById('setting-notifications')
    };

    this.bindEvents();
    this.populateQualityMenu(appState.getState().qualityOptions);
    this.renderSettings();

    // Subscribe to state updates
    appState.subscribe(state => this.render(state));
  }

  bindEvents() {
    const el = this.elements;

    // Settings Toggle
    el.settingsBtn.addEventListener('click', () => {
      appState.setState({ isSettingsOpen: true });
    });

    el.settingsModalCloseBtn.addEventListener('click', () => {
      appState.setState({ isSettingsOpen: false });
    });

    el.settingsModalBackdrop.addEventListener('click', (e) => {
      if (e.target === el.settingsModalBackdrop) {
        appState.setState({ isSettingsOpen: false });
      }
    });

    // Settings Inputs
    el.settingDownloadDir.addEventListener('change', (e) => {
      settingsManager.save({ downloadDirectory: e.target.value.trim() });
    });

    el.settingAutoImport.addEventListener('change', (e) => {
      settingsManager.save({ autoImportToAE: e.target.checked });
    });

    el.settingNotifications.addEventListener('change', (e) => {
      settingsManager.save({ showNotifications: e.target.checked });
    });

    // Format Segment Toggle
    el.formatMp4Btn.addEventListener('click', () => {
      appState.setState({ format: 'mp4' });
    });

    el.formatMp3Btn.addEventListener('click', () => {
      appState.setState({ format: 'mp3' });
    });

    // Platform Toggle
    el.platformYoutube.addEventListener('click', () => {
      appState.setState({ platform: 'youtube' });
    });

    el.platformInstagram.addEventListener('click', () => {
      appState.setState({ platform: 'instagram' });
    });

    // Quality Dropdown Toggle
    el.qualityTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      el.qualityContainer.classList.toggle('open');
    });

    document.addEventListener('click', (e) => {
      if (!el.qualityContainer.contains(e.target)) {
        el.qualityContainer.classList.remove('open');
      }
    });

    // URL input handling
    el.urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        el.submitBtn.click();
      }
    });

    // Cancel Download
    el.progressCancelBtn.addEventListener('click', () => {
      downloaderService.cancelCurrentDownload();
      appState.setState({
        status: 'ready',
        progress: { stage: 'Cancelled', percent: 0, speed: '0 MB/s', eta: '--:--' }
      });
    });

    // Manual Re-import to AE
    el.successImportAeBtn.addEventListener('click', async () => {
      const { lastDownload } = appState.getState();
      if (lastDownload && lastDownload.filePath) {
        try {
          await AfterEffectsBridge.importMedia(lastDownload.filePath);
          el.successImportAeBtn.textContent = '✓ Imported';
          el.successImportAeBtn.disabled = true;
        } catch (err) {
          console.error('Import error:', err);
        }
      }
    });

    // Dismiss Success Card
    el.successDismissBtn.addEventListener('click', () => {
      appState.setState({ status: 'idle' });
    });

    // Retry on Error
    el.errorRetryBtn.addEventListener('click', () => {
      appState.setState({ status: 'idle', errorMessage: '' });
      el.submitBtn.click();
    });

    // Preview click action
    el.previewContainer.addEventListener('click', () => {
      const state = appState.getState();
      if (state.mediaInfo && state.mediaInfo.embedUrl) {
        // Toggle real preview embed
        this.togglePreviewPlayback();
      }
    });
  }

  togglePreviewPlayback() {
    const { mediaInfo, isPlayingPreview } = appState.getState();
    const el = this.elements;

    if (!isPlayingPreview && mediaInfo && mediaInfo.embedUrl) {
      el.previewVideo.src = mediaInfo.embedUrl;
      el.previewVideo.style.display = 'block';
      el.previewPlayBtn.style.display = 'none';
      appState.setState({ isPlayingPreview: true });
    } else {
      el.previewVideo.src = '';
      el.previewVideo.style.display = 'none';
      el.previewPlayBtn.style.display = 'flex';
      appState.setState({ isPlayingPreview: false });
    }
  }

  populateQualityMenu(options) {
    const el = this.elements;
    el.qualityMenu.innerHTML = '';
    
    options.forEach(opt => {
      const item = document.createElement('div');
      item.className = `dropdown-item ${opt.label === appState.getState().quality ? 'active' : ''}`;
      item.textContent = opt.label;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        appState.setState({ quality: opt.label });
        el.qualityContainer.classList.remove('open');
      });
      el.qualityMenu.appendChild(item);
    });
  }

  renderSettings() {
    const el = this.elements;
    el.settingDownloadDir.value = settingsManager.get('downloadDirectory') || '';
    el.settingAutoImport.checked = settingsManager.get('autoImportToAE') ?? true;
    el.settingNotifications.checked = settingsManager.get('showNotifications') ?? true;
  }

  render(state) {
    const el = this.elements;

    // Platform Buttons
    if (state.platform === 'youtube') {
      el.platformYoutube.classList.add('active');
      el.platformInstagram.classList.remove('active');
    } else {
      el.platformInstagram.classList.add('active');
      el.platformYoutube.classList.remove('active');
    }

    // Format Segmented Buttons
    if (state.format === 'mp4') {
      el.formatMp4Btn.classList.add('active');
      el.formatMp3Btn.classList.remove('active');
    } else {
      el.formatMp3Btn.classList.add('active');
      el.formatMp4Btn.classList.remove('active');
    }

    // Quality Label
    el.qualityLabel.textContent = state.quality || 'Quality';

    // Settings Modal
    if (state.isSettingsOpen) {
      el.settingsModalBackdrop.classList.add('open');
    } else {
      el.settingsModalBackdrop.classList.remove('open');
    }

    // Preview
    if (state.mediaInfo && state.mediaInfo.thumbnail) {
      el.previewImage.src = state.mediaInfo.thumbnail;
      el.previewImage.classList.add('active');
      
      el.previewMetaTitle.textContent = state.mediaInfo.title || 'Video Title';
      el.previewMetaChannel.textContent = state.mediaInfo.author || 'Creator';
      el.previewMetaDuration.textContent = state.mediaInfo.durationFormatted || '00:00';
      el.previewMetaBadge.classList.add('visible');
    } else {
      el.previewImage.classList.remove('active');
      el.previewMetaBadge.classList.remove('visible');
      el.previewVideo.style.display = 'none';
      el.previewPlayBtn.style.display = 'flex';
    }

    // Action button & States
    if (state.status === 'ready') {
      el.downloadBtn.style.display = 'flex';
      el.progressCard.classList.remove('active');
      el.successCard.classList.remove('active');
      el.errorBanner.classList.remove('active');
      el.submitBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="5" y1="12" x2="19" y2="12"></line>
          <polyline points="12 5 19 12 12 19"></polyline>
        </svg>
      `;
    } else if (state.status === 'analyzing') {
      el.downloadBtn.style.display = 'none';
      el.progressCard.classList.remove('active');
      el.successCard.classList.remove('active');
      el.errorBanner.classList.remove('active');
      el.submitBtn.innerHTML = `
        <svg class="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
          <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
        </svg>
      `;
    } else if (state.status === 'downloading') {
      el.downloadBtn.style.display = 'none';
      el.progressCard.classList.add('active');
      el.successCard.classList.remove('active');
      el.errorBanner.classList.remove('active');

      el.progressStage.textContent = state.progress.stage || 'Downloading...';
      el.progressPercent.textContent = `${state.progress.percent}%`;
      el.progressBarFill.style.width = `${state.progress.percent}%`;
      el.progressSpeed.textContent = state.progress.speed;
      el.progressEta.textContent = `ETA ${state.progress.eta}`;
    } else if (state.status === 'complete') {
      el.downloadBtn.style.display = 'none';
      el.progressCard.classList.remove('active');
      el.successCard.classList.add('active');
      el.errorBanner.classList.remove('active');

      if (state.lastDownload) {
        el.successFilename.textContent = state.lastDownload.fileName || 'Download complete';
        if (state.lastDownload.imported) {
          el.successImportAeBtn.textContent = '✓ Imported to AE';
          el.successImportAeBtn.disabled = true;
        } else {
          el.successImportAeBtn.textContent = 'Import into AE';
          el.successImportAeBtn.disabled = false;
        }
      }
    } else if (state.status === 'error') {
      el.downloadBtn.style.display = 'none';
      el.progressCard.classList.remove('active');
      el.successCard.classList.remove('active');
      el.errorBanner.classList.add('active');
      el.errorMessage.textContent = state.errorMessage || 'An error occurred';
    } else {
      // Idle state
      el.downloadBtn.style.display = 'none';
      el.progressCard.classList.remove('active');
      el.successCard.classList.remove('active');
      el.errorBanner.classList.remove('active');
      el.submitBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="5" y1="12" x2="19" y2="12"></line>
          <polyline points="12 5 19 12 12 19"></polyline>
        </svg>
      `;
    }
  }
}
