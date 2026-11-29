/**
 * Settings and Preferences Management for DownSindrome
 */

const SETTINGS_KEY = 'downsindrome_settings';

const DEFAULT_SETTINGS = {
  downloadDirectory: 'C:/DownSindrome/Downloads',
  autoImportToAE: true,
  showNotifications: true,
  ytDlpPath: 'yt-dlp',
  ffmpegPath: 'ffmpeg',
  customQualityPreference: 'best'
};

export class SettingsManager {
  constructor() {
    this.settings = this.load();
  }

  load() {
    try {
      const stored = localStorage.getItem(SETTINGS_KEY);
      return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : { ...DEFAULT_SETTINGS };
    } catch (e) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  save(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch (e) {
      console.warn('Could not save settings to localStorage:', e);
    }
    return this.settings;
  }

  get(key) {
    return this.settings[key];
  }

  getAll() {
    return { ...this.settings };
  }
}

export const settingsManager = new SettingsManager();
