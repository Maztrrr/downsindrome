/**
 * DownSindrome ExtendScript Host Script for Adobe After Effects
 * Imports downloaded media and places it directly into the active composition.
 */

function importFootageToAE(filePath) {
    try {
        if (!app.project) {
            app.newProject();
        }

        // Convert Windows backslashes to forward slashes for ExtendScript File object
        var cleanPath = filePath.replace(/\\/g, "/");
        var targetFile = new File(cleanPath);

        if (!targetFile.exists) {
            return JSON.stringify({ 
                success: false, 
                error: "File does not exist on disk: " + cleanPath 
            });
        }

        var io = new ImportOptions(targetFile);
        if (!io.canImportAs(ImportAsType.FOOTAGE)) {
            return JSON.stringify({ 
                success: false, 
                error: "File format cannot be imported as footage: " + cleanPath 
            });
        }

        var importedFootage = app.project.importFile(io);

        // 1. Organize in dedicated DownSindrome bin folder in Project Panel
        var folderName = "DownSindrome Media";
        var binFolder = null;
        for (var i = 1; i <= app.project.numItems; i++) {
            if (app.project.item(i) instanceof FolderItem && app.project.item(i).name === folderName) {
                binFolder = app.project.item(i);
                break;
            }
        }
        if (!binFolder) {
            binFolder = app.project.items.addFolder(folderName);
        }
        importedFootage.parentFolder = binFolder;

        // 2. Add to active composition or create a new composition
        var activeComp = app.project.activeItem;
        var targetComp = null;

        if (activeComp && activeComp instanceof CompItem) {
            targetComp = activeComp;
        } else {
            // Find any existing composition in the project
            for (var c = 1; c <= app.project.numItems; c++) {
                if (app.project.item(c) instanceof CompItem) {
                    targetComp = app.project.item(c);
                    targetComp.openInViewer();
                    break;
                }
            }
        }

        if (!targetComp) {
            // Create a new composition matching the imported footage specifications
            var compName = importedFootage.name.replace(/\.[^\.]+$/, "");
            var w = importedFootage.width > 0 ? importedFootage.width : 1920;
            var h = importedFootage.height > 0 ? importedFootage.height : 1080;
            var par = importedFootage.pixelAspect > 0 ? importedFootage.pixelAspect : 1.0;
            var dur = importedFootage.duration > 0 ? importedFootage.duration : 15.0;
            var fps = importedFootage.frameRate > 0 ? importedFootage.frameRate : 30.0;

            targetComp = app.project.items.addComp(compName, w, h, par, dur, fps);
            targetComp.parentFolder = binFolder;
            targetComp.openInViewer();
        }

        // Add footage as top layer in composition
        var footageLayer = targetComp.layers.add(importedFootage);
        footageLayer.moveToBeginning();

        return JSON.stringify({
            success: true,
            footageName: importedFootage.name,
            compName: targetComp.name
        });

    } catch (e) {
        return JSON.stringify({
            success: false,
            error: e.toString()
        });
    }
}

/**
 * Import separate video (MP4) and audio (M4A/MP3) files into AE,
 * place them both in a new composition together as separate layers.
 * videoPath  - path to the H.264 MP4 (video-only track)
 * audioPath  - path to the M4A/MP3 (audio-only track)
 */
function importVideoAudioToAE(videoPath, audioPath) {
    try {
        if (!app.project) {
            app.newProject();
        }

        var cleanVideo = videoPath.replace(/\\/g, "/");
        var cleanAudio = audioPath.replace(/\\/g, "/");

        var videoFile = new File(cleanVideo);
        var audioFile = new File(cleanAudio);

        if (!videoFile.exists) {
            return JSON.stringify({ success: false, error: "Video file not found: " + cleanVideo });
        }
        if (!audioFile.exists) {
            return JSON.stringify({ success: false, error: "Audio file not found: " + cleanAudio });
        }

        // Ensure DownSindrome bin folder exists
        var folderName = "DownSindrome Media";
        var binFolder = null;
        for (var i = 1; i <= app.project.numItems; i++) {
            if (app.project.item(i) instanceof FolderItem && app.project.item(i).name === folderName) {
                binFolder = app.project.item(i);
                break;
            }
        }
        if (!binFolder) {
            binFolder = app.project.items.addFolder(folderName);
        }

        // Import video footage
        var videoIo = new ImportOptions(videoFile);
        var videoFootage = app.project.importFile(videoIo);
        videoFootage.parentFolder = binFolder;

        // Import audio footage
        var audioIo = new ImportOptions(audioFile);
        var audioFootage = app.project.importFile(audioIo);
        audioFootage.parentFolder = binFolder;

        // Create a new composition sized to the video, named after the video file
        var compName = videoFootage.name.replace(/\.[^\.]+$/, "");
        var w     = videoFootage.width  > 0 ? videoFootage.width  : 1920;
        var h     = videoFootage.height > 0 ? videoFootage.height : 1080;
        var par   = videoFootage.pixelAspect > 0 ? videoFootage.pixelAspect : 1.0;
        var dur   = videoFootage.duration   > 0 ? videoFootage.duration   : 15.0;
        var fps   = videoFootage.frameRate  > 0 ? videoFootage.frameRate  : 30.0;

        // Check for an active comp first; if one exists use it, otherwise create new
        var activeComp = app.project.activeItem;
        var targetComp = null;
        if (activeComp && activeComp instanceof CompItem) {
            targetComp = activeComp;
        } else {
            targetComp = app.project.items.addComp(compName, w, h, par, dur, fps);
            targetComp.parentFolder = binFolder;
        }

        targetComp.openInViewer();

        // Add audio layer first (bottom), then video on top
        var audioLayer = targetComp.layers.add(audioFootage);
        audioLayer.moveToEnd();

        var videoLayer = targetComp.layers.add(videoFootage);
        videoLayer.moveToBeginning();

        return JSON.stringify({
            success: true,
            compName: targetComp.name,
            videoLayer: videoFootage.name,
            audioLayer: audioFootage.name
        });

    } catch (e) {
        return JSON.stringify({ success: false, error: e.toString() });
    }
}
