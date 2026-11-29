/**
 * YouTube downloader and metadata retriever
 */

import { extractYouTubeId } from '../utils/validation.js';

export class YouTubeService {
  static async fetchMetadata(url) {
    const videoId = extractYouTubeId(url);
    if (!videoId) {
      throw new Error('Invalid YouTube URL');
    }

    let title = 'YouTube Video';
    let author = 'YouTube Channel';
    let thumbnail = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;

    try {
      // Use YouTube oEmbed endpoint to get real title and author seamlessly
      const response = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
      if (response.ok) {
        const data = await response.json();
        title = data.title || title;
        author = data.author_name || author;
        if (data.thumbnail_url) {
          thumbnail = data.thumbnail_url;
        }
      }
    } catch (e) {
      console.warn('Could not fetch oEmbed metadata:', e);
    }

    // Supported resolutions as per spec
    const formats = [
      { id: 'best', label: 'Best Available', resolution: 'Original' },
      { id: '2160p', label: '2160p (4K)', resolution: '4K' },
      { id: '1440p', label: '1440p (2K)', resolution: '2K' },
      { id: '1080p', label: '1080p (FHD)', resolution: '1080p' },
      { id: '720p', label: '720p (HD)', resolution: '720p' },
      { id: '480p', label: '480p (SD)', resolution: '480p' }
    ];

    return {
      platform: 'youtube',
      id: videoId,
      url,
      title,
      author,
      thumbnail,
      duration: 215, // Approximate preview duration
      durationFormatted: '03:35',
      formats,
      embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&enablejsapi=1`
    };
  }
}
