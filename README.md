<p align="center">
  <img src="docs/media/brand.webp" alt="DownSindrome" width="560">
</p>

<h3 align="center">Download. Preview. Process. Import.</h3>

<p align="center">
  Bring online media downloading and processing directly into your Adobe After Effects workflow.
</p>

<p align="center">
  <a href="https://github.com/Maztrrr/downsindrome/releases/latest">
    <img src="https://img.shields.io/github/v/release/Maztrrr/downsindrome?style=for-the-badge&color=8B5CF6&label=LATEST%20RELEASE" alt="Latest release">
  </a>
  <a href="https://github.com/Maztrrr/downsindrome/releases">
    <img src="https://img.shields.io/github/downloads/Maztrrr/downsindrome/total?style=for-the-badge&color=252525&label=DOWNLOADS" alt="Total downloads">
  </a>
  <a href="https://github.com/Maztrrr/downsindrome">
    <img src="https://img.shields.io/github/stars/Maztrrr/downsindrome?style=for-the-badge&color=252525&label=STARS" alt="GitHub stars">
  </a>
</p>

<p align="center">
  <a href="https://github.com/Maztrrr/downsindrome/releases/latest"><strong>Download</strong></a>
  &nbsp; · &nbsp;
  <a href="#features">Features</a>
  &nbsp; · &nbsp;
  <a href="#installation">Installation</a>
  &nbsp; · &nbsp;
  <a href="#performance-and-resource-usage">Performance</a>
  &nbsp; · &nbsp;
  <a href="#support">Support</a>
</p>

---

## The media workflow, inside After Effects.

DownSindrome is an Adobe After Effects extension that brings online media downloading and processing directly into your editing workflow.

Powered by **yt-dlp** and **FFmpeg**, it provides a streamlined interface for downloading media from supported platforms, selecting quality, monitoring progress, processing files, and importing them into After Effects.

The goal is simple: reduce the friction between finding media online and getting it ready for editing, while avoiding unnecessary processing and resource usage.

<p align="center">
  <img src="docs/media/interface-preview.png" alt="DownSindrome interface preview" width="94%">
</p>

<p align="center">
  <sub>DownSindrome interface preview</sub>
</p>

## Plugin preview

See DownSindrome in action. This looping preview demonstrates the plugin's interface and workflow.

<p align="center">
  <img src="docs/media/preview-downsindrome.gif" alt="DownSindrome plugin workflow demonstration" width="94%">
  <br>
  <sub>DownSindrome — plugin workflow preview</sub>
</p>

<!-- ## Full video demonstration

<!--
  VIDEO PLACEHOLDER:
  1. Upload your demo video to a GitHub Issue or Discussion.
  2. Copy the generated https://github.com/user-attachments/assets/... URL.
  3. Replace the placeholder below with that URL.
  GitHub can render supported uploaded video attachments inline.
-->
<!--
<p align="center">
  <!-- Replace VIDEO_ATTACHMENT_URL with your GitHub video attachment URL. -->
  <!-- <a href="VIDEO_ATTACHMENT_URL">
    <strong>▶ Watch the full DownSindrome demonstration</strong>
  </a>
</p>

<!-- Optional YouTube showcase:
<p align="center">
  <a href="YOUTUBE_VIDEO_URL">
    <img src="docs/media/video-thumbnail.png" alt="Watch the DownSindrome video" width="88%">
  </a>
  <br>
  <sub>Watch the full demonstration on YouTube</sub>
</p>
-->

## Features

### Media downloads

Download videos and audio from supported platforms, including **YouTube** and **Instagram**, using yt-dlp.

### Quality selection

Choose your preferred download quality and format before processing.

### Live progress

Monitor downloads and processing tasks through the extension interface.

### Smart media processing

Use FFmpeg to remux compatible files without re-encoding whenever possible.

### Adaptive transcoding

Transcode only when necessary for compatibility, helping avoid unnecessary processing.

### After Effects integration

Import downloaded media directly into your After Effects project.

### Automatic yt-dlp updates

Check for newer yt-dlp releases and update the bundled executable.

### Settings

Configure extension behavior and preferences.

### Debug console

Access diagnostic information to help troubleshoot issues.

---

## Performance and resource usage

DownSindrome is designed to minimize unnecessary resource consumption, particularly when running alongside After Effects.

Its processing pipeline prioritizes **remuxing over transcoding** whenever possible.

| Processing stage | Estimated RAM usage | Resource impact |
|---|---:|---|
| CEP extension UI | 80–150 MB | Low |
| yt-dlp download | 30–60 MB | Low |
| FFmpeg remux | 15–30 MB | Very low |
| 1080p transcoding | 250–600 MB | Moderate–high |
| 4K transcoding | 800 MB–1.2 GB | High |

<sub>These figures are approximate estimates, not guaranteed benchmarks. Actual usage depends on the media codec, resolution, system configuration, and concurrent applications.</sub>

### Processing strategy

- Prefer stream copying (`-c copy`) when the source media is already compatible.
- Avoid unnecessary re-encoding to preserve source quality and reduce processing time.
- Use H.264 transcoding when compatibility requires it.
- Limit processing concurrency to avoid excessive resource usage.
- Use temporary files for intermediate processing and clean them up safely.

## Installation

1. Open the [DownSindrome Releases](https://github.com/Maztrrr/downsindrome/releases) page.
2. Download the latest Windows installer (`.exe`).
3. Run the installer and follow the setup instructions.
4. Once installation is complete, open Adobe After Effects.
5. Launch DownSindrome from the **Extensions** menu.

The standalone installer is intended to handle the extension files and required dependencies without requiring manual command-line setup.

<p align="center">
  <a href="https://github.com/Maztrrr/downsindrome/releases/latest">
    <img src="https://img.shields.io/badge/DOWNLOAD_LATEST_RELEASE-8B5CF6?style=for-the-badge&logo=github&logoColor=white" alt="Download latest release">
  </a>
</p>

## System requirements

### Minimum specifications

| Component | Requirement |
|---|---|
| Operating system | Windows 10 / 11 (64-bit) |
| CPU | Quad-core processor |
| RAM | 8 GB |
| Storage | Approximately 350 MB for the extension and bundled tools, plus media storage |
| After Effects | AE 2020–2026+ |

Systems with 8 GB RAM should handle typical 720p and 1080p downloads and compatible remuxing workflows. However, 4K transcoding while After Effects is open can put significant pressure on available memory.

### Recommended specifications

| Component | Recommendation |
|---|---|
| CPU | 6+ cores (Intel Core i5/i7 or AMD Ryzen 5/7) |
| RAM | 16 GB or more |
| Storage | SSD |
| After Effects | A compatible supported version |

These specifications provide more headroom for After Effects, media processing, and RAM preview caching.

## Compatibility

| Environment | Compatibility |
|---|---|
| Windows 10 64-bit | Listed as supported |
| Windows 11 64-bit | Listed as supported |
| Adobe After Effects 2020–2026+ | Listed as supported |

Compatibility information reflects the project's current stated requirements. If you encounter an issue on a particular After Effects version, please include the exact version in your bug report.

## Dependencies

DownSindrome uses these third-party projects:

- [yt-dlp](https://github.com/yt-dlp/yt-dlp) — Media downloading.
- [FFmpeg](https://ffmpeg.org/) — Media processing, remuxing, and transcoding.

These projects are maintained independently and remain subject to their respective licenses.

## Releases

DownSindrome is updated through versioned releases. Updates may include bug fixes, improvements, and changes to compatibility or functionality.

- **[Download the latest release](https://github.com/Maztrrr/downsindrome/releases/latest)**
- **[Browse all releases](https://github.com/Maztrrr/downsindrome/releases)**
- **[View the source code](https://github.com/Maztrrr/downsindrome)**

For the correct installer, download the `.exe` asset attached to the release you want. The source-code archives on GitHub are automatically generated from the tagged source revision and are not the standalone installer.

## Project status

DownSindrome is under development. Features, compatibility, performance, and installation requirements may change between releases.

If you find a bug or have a feature request, please open an issue with the relevant details.

## Support

Before reporting an issue, please include:

- DownSindrome version.
- Adobe After Effects version.
- Windows version.
- A short description of the problem.
- Steps to reproduce the issue.
- Screenshots, logs, or a recording, when useful.

<p align="center">
  <a href="https://github.com/Maztrrr/downsindrome/issues">
    <img src="https://img.shields.io/badge/REPORT_AN_ISSUE-252525?style=for-the-badge&logo=github&logoColor=white" alt="Report an issue">
  </a>
</p>

## License

See the repository's [LICENSE](LICENSE) file for licensing information.

Third-party dependencies retain their own licenses.

---

<p align="center">
  <img src="docs/media/brand.webp" alt="DownSindrome" width="300">
  <br>
  <sub>Download. Preview. Process. Import.</sub>
  <br><br>
  <a href="https://github.com/Maztrrr/downsindrome/releases">Releases</a>
  &nbsp; · &nbsp;
  <a href="https://github.com/Maztrrr/downsindrome/issues">Issues</a>
  &nbsp; · &nbsp;
  <a href="https://github.com/Maztrrr/downsindrome">GitHub</a>
</p>
