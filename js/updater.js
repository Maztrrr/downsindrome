'use strict';

var _req = (typeof window !== 'undefined' && typeof window.require === 'function')
  ? window.require
  : (typeof window !== 'undefined' && window.cep_node && typeof window.cep_node.require === 'function')
    ? window.cep_node.require
    : (typeof require === 'function' ? require : null);

var https = _req ? _req('https') : null;
var http = _req ? _req('http') : null;
var fs = _req ? _req('fs') : null;
var path = _req ? _req('path') : null;
var cp = _req ? _req('child_process') : null;
var crypto = _req ? _req('crypto') : null;
var os = _req ? _req('os') : null;

var GITHUB_API_URL = 'https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest';
var USER_AGENT = 'DownSindrome-Updater/1.0';
var ONE_DAY_MS = 24 * 60 * 60 * 1000;

function loadCache(cachePath) {
  if (!cachePath) return null;
  try {
    if (!fs.existsSync(cachePath)) return null;
    var parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

function mkdirpSync(dirPath) {
  if (!dirPath || fs.existsSync(dirPath)) return;
  var parent = path.dirname(dirPath);
  if (parent && parent !== dirPath) mkdirpSync(parent);
  try { fs.mkdirSync(dirPath); } catch (e) { if (e.code !== 'EEXIST') throw e; }
}

function saveCache(cachePath, data) {
  if (!cachePath) return;
  try {
    mkdirpSync(path.dirname(cachePath));
    fs.writeFileSync(cachePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (_) { }
}

/**
 * Compare two dot-separated version strings (e.g. "2026.08.19" vs "2026.11.23").
 * Returns:
 *   -1 if v1 < v2
 *    0 if v1 === v2
 *    1 if v1 > v2
 */
function compareVersions(v1, v2) {
  var s1 = String(v1 || '').trim().replace(/^v/i, '');
  var s2 = String(v2 || '').trim().replace(/^v/i, '');
  if (!s1 && !s2) return 0;
  if (!s1) return -1;
  if (!s2) return 1;

  var parts1 = s1.split('.').map(function (p) { return parseInt(p, 10) || 0; });
  var parts2 = s2.split('.').map(function (p) { return parseInt(p, 10) || 0; });
  var maxLen = Math.max(parts1.length, parts2.length);

  for (var i = 0; i < maxLen; i++) {
    var num1 = i < parts1.length ? parts1[i] : 0;
    var num2 = i < parts2.length ? parts2[i] : 0;
    if (num1 < num2) return -1;
    if (num1 > num2) return 1;
  }
  return 0;
}

/**
 * Get the installed version of yt-dlp by running `--version`.
 */
function getLocalVersion(exePath, options) {
  return new Promise(function (resolve) {
    if (!exePath || typeof exePath !== 'string') return resolve(null);
    if (!fs.existsSync(exePath)) return resolve(null);

    var spawnOpts = Object.assign({
      windowsHide: true,
      shell: false,
      timeout: 15000
    }, options || {});

    var child;
    try {
      child = cp.spawn(exePath, ['--version'], spawnOpts);
    } catch (_) {
      return resolve(null);
    }

    var stdout = '';
    child.stdout.on('data', function (d) { stdout += d.toString('utf8'); });
    child.on('error', function () { resolve(null); });
    child.on('close', function (code) {
      if (code === 0) {
        var match = stdout.trim().match(/\d{4}\.\d{2}\.\d{2}(?:\.\d+)?/);
        resolve(match ? match[0] : stdout.trim().split(/[\r\n]+/)[0] || null);
      } else {
        resolve(null);
      }
    });
  });
}

/**
 * Perform an HTTP/HTTPS GET request with headers and automatic redirect handling.
 */
function requestGet(urlStr, headers, redirectCount) {
  return new Promise(function (resolve, reject) {
    if (redirectCount > 6) {
      return reject(new Error('Too many redirects while downloading update.'));
    }

    var parsedUrl;
    try {
      parsedUrl = new URL(urlStr);
    } catch (e) {
      return reject(new Error('Invalid URL: ' + urlStr));
    }

    var isHttps = parsedUrl.protocol === 'https:';
    var transport = isHttps ? https : http;
    var reqOpts = {
      protocol: parsedUrl.protocol,
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (isHttps ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      headers: Object.assign({ 'User-Agent': USER_AGENT }, headers || {})
    };

    var req = transport.get(reqOpts, function (res) {
      // Handle HTTP redirects (301, 302, 303, 307, 308)
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume(); // consume response data to free up memory
        var nextUrl = new URL(res.headers.location, urlStr).href;
        return resolve(requestGet(nextUrl, headers, (redirectCount || 0) + 1));
      }

      if (res.statusCode !== 200) {
        res.resume();
        var errMsg = 'HTTP request failed with status ' + res.statusCode;
        if (res.statusCode === 403) errMsg += ' (GitHub API rate limit exceeded or access forbidden)';
        return reject(new Error(errMsg));
      }

      resolve(res);
    });

    req.on('error', reject);
    req.setTimeout(30000, function () {
      req.destroy(new Error('Network request timed out.'));
    });
  });
}

/**
 * Query GitHub Releases API for the latest stable release of yt-dlp.
 */
function fetchLatestRelease(options) {
  var url = (options && options.apiUrl) || GITHUB_API_URL;
  var headers = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': USER_AGENT
  };

  return requestGet(url, headers, 0).then(function (res) {
    return new Promise(function (resolve, reject) {
      var body = '';
      res.on('data', function (chunk) { body += chunk.toString('utf8'); });
      res.on('end', function () {
        var data;
        try {
          data = JSON.parse(body);
        } catch (_) {
          return reject(new Error('Failed to parse release information from GitHub.'));
        }

        if (data.prerelease) {
          return reject(new Error('Latest release is a prerelease; skipping update.'));
        }

        if (!data.tag_name) {
          return reject(new Error('Release information missing tag_name.'));
        }

        var cleanVersion = data.tag_name.replace(/^v/i, '').trim();

        // Find the Windows x64 binary asset ("yt-dlp.exe")
        var assets = Array.isArray(data.assets) ? data.assets : [];
        var exeAsset = assets.filter(function (a) {
          return a.name === 'yt-dlp.exe';
        })[0];

        if (!exeAsset || !exeAsset.browser_download_url) {
          return reject(new Error('Official yt-dlp.exe Windows binary not found in release assets.'));
        }

        // Look for SHA2-256SUMS if present
        var checksumAsset = assets.filter(function (a) {
          return a.name === 'SHA2-256SUMS';
        })[0];

        resolve({
          version: cleanVersion,
          tagName: data.tag_name,
          downloadUrl: exeAsset.browser_download_url,
          size: exeAsset.size || null,
          checksumUrl: checksumAsset ? checksumAsset.browser_download_url : null
        });
      });
      res.on('error', reject);
    });
  });
}

/**
 * Download file from URL to destPath with progress callback.
 */
function downloadFile(url, destPath, onProgress) {
  return requestGet(url, {}, 0).then(function (res) {
    return new Promise(function (resolve, reject) {
      var totalBytes = parseInt(res.headers['content-length'], 10) || 0;
      var downloadedBytes = 0;

      // Ensure directory exists
      mkdirpSync(path.dirname(destPath));

      var fileStream = fs.createWriteStream(destPath);

      res.on('data', function (chunk) {
        downloadedBytes += chunk.length;
        if (onProgress) {
          var pct = totalBytes > 0 ? Math.round((downloadedBytes / totalBytes) * 100) : null;
          try {
            onProgress({
              downloadedBytes: downloadedBytes,
              totalBytes: totalBytes,
              percent: pct
            });
          } catch (_) { }
        }
      });

      res.pipe(fileStream);

      fileStream.on('finish', function () {
        fileStream.close(function () {
          resolve({ downloadedBytes: downloadedBytes, totalBytes: totalBytes });
        });
      });

      function cleanupAndReject(err) {
        fileStream.destroy();
        try { fs.unlinkSync(destPath); } catch (_) { }
        reject(err);
      }

      res.on('error', cleanupAndReject);
      fileStream.on('error', cleanupAndReject);
    });
  });
}

/**
 * Verify downloaded binary by running `--version` and checking version.
 */
function verifyBinary(exePath, expectedVersion, options) {
  return new Promise(function (resolve, reject) {
    if (!fs.existsSync(exePath)) {
      return reject(new Error('Downloaded file does not exist on disk.'));
    }

    var stats = fs.statSync(exePath);
    // yt-dlp.exe is typically 15MB+; anything below 2MB is invalid/corrupt
    if (stats.size < 2 * 1024 * 1024) {
      return reject(new Error('Downloaded file is too small (' + stats.size + ' bytes) to be a valid binary.'));
    }

    var spawnOpts = Object.assign({
      windowsHide: true,
      shell: false,
      timeout: 20000
    }, options || {});

    var child;
    try {
      child = cp.spawn(exePath, ['--version'], spawnOpts);
    } catch (e) {
      return reject(new Error('Could not execute downloaded binary for verification: ' + e.message));
    }

    var stdout = '', stderr = '';
    child.stdout.on('data', function (d) { stdout += d.toString('utf8'); });
    child.stderr.on('data', function (d) { stderr += d.toString('utf8'); });

    child.on('error', function (err) {
      reject(new Error('Execution failed during verification: ' + err.message));
    });

    child.on('close', function (code) {
      if (code !== 0) {
        return reject(new Error('Verification failed. Binary exited with code ' + code + ': ' + (stderr || stdout)));
      }
      var reported = stdout.trim();
      var versionMatch = reported.match(/\d{4}\.\d{2}\.\d{2}(?:\.\d+)?/);
      var detectedVersion = versionMatch ? versionMatch[0] : reported.split(/[\r\n]+/)[0];

      if (expectedVersion && compareVersions(detectedVersion, expectedVersion) < 0) {
        return reject(new Error('Verification mismatch: expected ' + expectedVersion + ', binary reported ' + detectedVersion));
      }

      resolve({ valid: true, version: detectedVersion });
    });
  });
}

/**
 * Replace targetPath with sourceTempPath using safe atomic replacement and rollback.
 */
function replaceBinary(sourceTempPath, targetPath) {
  if (!fs.existsSync(sourceTempPath)) {
    throw new Error('Replacement source does not exist: ' + sourceTempPath);
  }

  var targetDir = path.dirname(targetPath);
  mkdirpSync(targetDir);

  var backupPath = path.join(targetDir, path.basename(targetPath) + '.old.' + Date.now() + '.' + crypto.randomBytes(4).toString('hex'));

  var hasTarget = fs.existsSync(targetPath);
  if (hasTarget) {
    try {
      // Step 1: Move target to backup
      fs.renameSync(targetPath, backupPath);
    } catch (renameErr) {
      throw new Error('Could not prepare existing binary for update: ' + renameErr.message);
    }
  }

  try {
    // Step 2: Move new binary to target
    fs.renameSync(sourceTempPath, targetPath);
  } catch (replaceErr) {
    // Rollback if target replacement failed
    if (hasTarget && fs.existsSync(backupPath)) {
      try {
        fs.renameSync(backupPath, targetPath);
      } catch (_) { }
    }
    throw new Error('Could not place new binary in destination: ' + replaceErr.message);
  }

  // Step 3: Clean up backup
  if (hasTarget && fs.existsSync(backupPath)) {
    try {
      fs.unlinkSync(backupPath);
    } catch (_) {
      // On Windows, if file is locked or deletion delayed, it's safe to leave as .old
    }
  }

  // Clean up any stale .old files in the target directory
  try {
    cleanStaleBackups(targetDir, path.basename(targetPath));
  } catch (_) { }

  return true;
}

/**
 * Remove stale .old backup files left from previous updates.
 */
function cleanStaleBackups(dir, baseName) {
  var prefix = baseName + '.old.';
  var entries = fs.readdirSync(dir);
  for (var i = 0; i < entries.length; i++) {
    if (entries[i].indexOf(prefix) === 0) {
      try {
        fs.unlinkSync(path.join(dir, entries[i]));
      } catch (_) { }
    }
  }
}

/**
 * Updater manager state
 */
var updaterState = {
  isUpdating: false,
  lastCheckedVersion: null,
  latestReleaseInfo: null
};

/**
 * Main update orchestration function.
 *
 * Options:
 *   - ytPath: full path to yt-dlp.exe
 *   - isBusy: callback returning boolean (true if download/conversion active)
 *   - silent: boolean (true on launch check, false on manual "Update Now")
 *   - onProgress: callback({ stage, percent, message })
 *   - fetchRelease: optional mock for testing
 *   - downloadFile: optional mock for testing
 *   - verifyBinary: optional mock for testing
 */
function checkAndUpdate(opts) {
  opts = opts || {};
  var ytPath = opts.ytPath;
  var isBusy = typeof opts.isBusy === 'function' ? opts.isBusy : function () { return false; };
  var silent = !!opts.silent;
  var onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : function () { };

  var doFetchRelease = opts.fetchRelease || fetchLatestRelease;
  var doDownload = opts.downloadFile || downloadFile;
  var doVerify = opts.verifyBinary || verifyBinary;
  var doReplace = opts.replaceBinary || replaceBinary;
  var doGetLocalVersion = opts.getLocalVersion || getLocalVersion;
  var cachePath = opts.cachePath || null;
  var force = !!opts.force;
  var now = typeof opts.now === 'number' ? opts.now : Date.now();

  if (updaterState.isUpdating) {
    return Promise.resolve({
      status: 'already_updating',
      message: 'An update operation is already in progress.'
    });
  }

  if (!force && cachePath) {
    var cached = loadCache(cachePath);
    if (cached && typeof cached.lastCheckAt === 'number' && (now - cached.lastCheckAt) < ONE_DAY_MS) {
      if (cached.latestVersion && !updaterState.latestReleaseInfo) {
        updaterState.latestReleaseInfo = { version: cached.latestVersion };
      }
      return doGetLocalVersion(ytPath).then(function (ver) {
        if (ver) updaterState.lastCheckedVersion = ver;
        return {
          status: 'skipped_daily',
          installedVersion: ver,
          latestVersion: cached.latestVersion || null,
          lastCheckAt: cached.lastCheckAt,
          message: 'Daily update check already completed.'
        };
      });
    }
  }

  if (isBusy()) {
    return Promise.resolve({
      status: 'busy',
      message: 'A media download is currently in progress. Please wait until it completes.'
    });
  }

  updaterState.isUpdating = true;

  function report(stage, percent, message) {
    try {
      onProgress({ stage: stage, percent: percent, message: message });
    } catch (_) { }
  }

  report('checking', null, 'Checking for updates…');

  var localVersion = null;
  var release = null;
  var tempDownloadPath = null;

  return doGetLocalVersion(ytPath)
    .then(function (ver) {
      localVersion = ver;
      updaterState.lastCheckedVersion = ver;
      return doFetchRelease();
    })
    .then(function (rel) {
      release = rel;
      updaterState.latestReleaseInfo = rel;
      if (cachePath) {
        saveCache(cachePath, { lastCheckAt: now, latestVersion: rel.version });
      }

      // Check if already up to date
      if (localVersion && compareVersions(localVersion, release.version) >= 0) {
        return {
          status: 'up_to_date',
          installedVersion: localVersion,
          latestVersion: release.version,
          message: 'yt-dlp is up to date (v' + localVersion + ').'
        };
      }

      // Check busy again before downloading
      if (isBusy()) {
        return {
          status: 'busy',
          installedVersion: localVersion,
          latestVersion: release.version,
          message: 'Update paused because media download is in progress.'
        };
      }

      report('downloading', 0, 'Downloading yt-dlp v' + release.version + '…');

      // Create temp download path in the same directory as yt-dlp to ensure same filesystem for atomic rename
      var targetDir = path.dirname(ytPath);
      var randomSuffix = crypto.randomBytes(6).toString('hex');
      tempDownloadPath = path.join(targetDir, 'yt-dlp.exe.update.' + randomSuffix + '.tmp');

      return doDownload(release.downloadUrl, tempDownloadPath, function (prog) {
        var pct = prog.percent;
        var msg = pct !== null ? 'Downloading (' + pct + '%)…' : 'Downloading…';
        report('downloading', pct, msg);
      }).then(function () {
        report('verifying', 100, 'Verifying downloaded binary…');
        return doVerify(tempDownloadPath, release.version);
      }).then(function (verifyResult) {
        // Double check busy before replacing binary
        if (isBusy()) {
          try { fs.unlinkSync(tempDownloadPath); } catch (_) { }
          return {
            status: 'busy',
            installedVersion: localVersion,
            latestVersion: release.version,
            message: 'Update postponed because media download is active.'
          };
        }

        report('replacing', 100, 'Installing update…');
        doReplace(tempDownloadPath, ytPath);

        updaterState.lastCheckedVersion = verifyResult.version || release.version;

        return {
          status: 'updated',
          previousVersion: localVersion,
          installedVersion: verifyResult.version || release.version,
          latestVersion: release.version,
          message: 'Updated yt-dlp to v' + (verifyResult.version || release.version) + ' successfully.'
        };
      });
    })
    .catch(function (err) {
      // Clean up temporary download file if it exists
      if (tempDownloadPath && fs.existsSync(tempDownloadPath)) {
        try { fs.unlinkSync(tempDownloadPath); } catch (_) { }
      }

      if (silent) {
        // On silent launch check, do not throw; return failure status object
        return {
          status: 'failed',
          installedVersion: localVersion,
          latestVersion: release ? release.version : null,
          error: err.message,
          message: 'Background update check completed.'
        };
      }

      throw err;
    })
    .then(function (res) {
      updaterState.isUpdating = false;
      return res;
    }, function (err) {
      updaterState.isUpdating = false;
      throw err;
    });
}

var exported = {
  compareVersions: compareVersions,
  getLocalVersion: getLocalVersion,
  fetchLatestRelease: fetchLatestRelease,
  downloadFile: downloadFile,
  verifyBinary: verifyBinary,
  replaceBinary: replaceBinary,
  cleanStaleBackups: cleanStaleBackups,
  checkAndUpdate: checkAndUpdate,
  loadCache: loadCache,
  saveCache: saveCache,
  ONE_DAY_MS: ONE_DAY_MS,
  updaterState: updaterState,
  GITHUB_API_URL: GITHUB_API_URL
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = exported;
}
if (typeof window !== 'undefined') {
  window.DS_Updater = exported;
}
