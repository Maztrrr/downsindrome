/**
 * URL validation and platform detection for DownSindrome
 */

const YOUTUBE_REGEX = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|v\/|embed\/)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([a-zA-Z0-9_-]{11})/;
const INSTAGRAM_REGEX = /^(https?:\/\/)?(www\.)?instagram\.com\/(p|reel|reels|tv)\/([a-zA-Z0-9_-]+)/;

export function detectPlatform(url) {
  if (!url || typeof url !== 'string') return null;
  const cleanUrl = url.trim();
  
  if (YOUTUBE_REGEX.test(cleanUrl)) {
    return 'youtube';
  }
  if (INSTAGRAM_REGEX.test(cleanUrl)) {
    return 'instagram';
  }
  return null;
}

export function isValidUrl(url) {
  return detectPlatform(url) !== null;
}

export function extractYouTubeId(url) {
  if (!url) return null;
  const match = url.trim().match(YOUTUBE_REGEX);
  return match ? match[5] : null;
}

export function extractInstagramId(url) {
  if (!url) return null;
  const match = url.trim().match(INSTAGRAM_REGEX);
  return match ? match[4] : null;
}
