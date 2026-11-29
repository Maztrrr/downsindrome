/**
 * Instagram downloader and metadata retriever
 */

import { extractInstagramId } from '../utils/validation.js';

export class InstagramService {
  static async fetchMetadata(url) {
    const mediaId = extractInstagramId(url);
    if (!mediaId) {
      throw new Error('Invalid Instagram URL');
    }

    // Instagram has simpler options as requested by Spec section 3 & 20
    const formats = [
      { id: 'best', label: 'Best Available', resolution: 'Original' },
      { id: 'original', label: 'Original Quality', resolution: '1080p' }
    ];

    return {
      platform: 'instagram',
      id: mediaId,
      url,
      title: `Instagram Reel (${mediaId})`,
      author: '@instagram_creator',
      thumbnail: 'assets/images/instagram_placeholder.jpg',
      duration: 35,
      durationFormatted: '00:35',
      formats,
      embedUrl: null
    };
  }
}
