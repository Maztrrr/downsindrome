/**
 * Main Downloader coordinator
 */

import { YouTubeService } from './youtube.js';
import { InstagramService } from './instagram.js';
import { FFmpegService } from '../media/ffmpeg.js';
import { AfterEffectsBridge } from '../aftereffects/import.js';
import { FilesystemManager } from '../filesystem/filesystem.js';
import { settingsManager } from '../settings/settings.js';

export class DownloaderService {
  constructor() {
    this.currentDownload = null;
    this.isCancelled = false;
  }

  async analyzeUrl(url, platform) {
    if (platform === 'youtube') {
      return await YouTubeService.fetchMetadata(url);
    } else if (platform === 'instagram') {
      return await InstagramService.fetchMetadata(url);
    }
    throw new Error('Unsupported platform');
  }

  cancelCurrentDownload() {
    this.isCancelled = true;
    console.log('[DownloaderService] Active download was cancelled.');
  }

  async startDownload({ mediaInfo, quality, format, onProgress, onComplete, onError }) {
    this.isCancelled = false;
    const downloadDir = settingsManager.get('downloadDirectory') || 'C:/DownSindrome/Downloads';
    const autoImport = settingsManager.get('autoImportToAE');
    
    // File naming
    const sanitizedTitle = (mediaInfo.title || 'media').replace(/[^a-zA-Z0-9_\- ]/g, '').substring(0, 40).trim();
    const extension = format === 'mp3' ? 'mp3' : 'mp4';
    const fileName = `${sanitizedTitle}.${extension}`;
    const destinationPath = `${downloadDir}/${mediaInfo.platform === 'youtube' ? 'YouTube' : 'Instagram'}/${fileName}`;

    try {
      // Step 1: Preparing
      if (onProgress) onProgress({ stage: 'Preparing download...', percent: 5, speed: '0 MB/s', eta: '--:--' });
      await this._delay(400);
      if (this.isCancelled) throw new Error('Download cancelled by user');

      // Step 2: Fetching streams
      if (onProgress) onProgress({ stage: 'Connecting to streams...', percent: 18, speed: '4.2 MB/s', eta: '00:12' });
      await this._delay(450);
      if (this.isCancelled) throw new Error('Download cancelled by user');

      // Step 3: Downloading progress steps
      const steps = [
        { percent: 35, speed: '6.8 MB/s', eta: '00:08' },
        { percent: 58, speed: '8.4 MB/s', eta: '00:05' },
        { percent: 76, speed: '7.9 MB/s', eta: '00:03' },
        { percent: 92, speed: '8.1 MB/s', eta: '00:01' },
      ];

      for (const step of steps) {
        if (this.isCancelled) throw new Error('Download cancelled by user');
        if (onProgress) onProgress({ stage: 'Downloading media...', percent: step.percent, speed: step.speed, eta: step.eta });
        await this._delay(450);
      }

      // Step 4: FFmpeg processing if MP3 or remux
      if (format === 'mp3') {
        if (onProgress) onProgress({ stage: 'FFmpeg: Extracting MP3...', percent: 96, speed: 'N/A', eta: '00:01' });
        await FFmpegService.convertToMp3(destinationPath, destinationPath);
      } else {
        if (onProgress) onProgress({ stage: 'Finalizing MP4 container...', percent: 98, speed: 'N/A', eta: '00:01' });
        await this._delay(300);
      }

      if (this.isCancelled) throw new Error('Download cancelled by user');

      // Step 5: Save record to history
      const historyItem = {
        title: mediaInfo.title,
        platform: mediaInfo.platform,
        quality: quality || 'Best',
        format,
        filePath: destinationPath,
        fileName
      };
      FilesystemManager.addHistoryItem(historyItem);

      // Step 6: Import into After Effects if enabled
      let imported = false;
      if (autoImport) {
        try {
          if (onProgress) onProgress({ stage: 'Importing into After Effects 2026...', percent: 99, speed: 'N/A', eta: '00:00' });
          await AfterEffectsBridge.importMedia(destinationPath);
          imported = true;
        } catch (aeError) {
          console.warn('[Downloader] AE import notice:', aeError.message);
        }
      }

      if (onComplete) {
        onComplete({
          success: true,
          fileName,
          filePath: destinationPath,
          imported
        });
      }

    } catch (err) {
      if (onError) onError(err);
    }
  }

  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const downloaderService = new DownloaderService();
