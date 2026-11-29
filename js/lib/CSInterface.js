/**
 * CSInterface - v11.0.0 (Standard Adobe CEP Bridge)
 */

function CSInterface() {}

/**
 * User options for opening a new page in the default system browser.
 */
CSInterface.prototype.openURLInDefaultBrowser = function(url) {
    if (window.cep) {
        cep.util.openURLInDefaultBrowser(url);
    }
};

/**
 * Evaluates a JavaScript script in the ExtendScript engine.
 */
CSInterface.prototype.evalScript = function(script, callback) {
    if (window.__adobe_cep__) {
        window.__adobe_cep__.evalScript(script, callback);
    } else {
        if (callback) callback('{"error":"Not running inside Adobe CEP"}');
    }
};

/**
 * Retrieves the unique identifier of the application.
 */
CSInterface.prototype.getApplicationID = function() {
    var appId = "";
    try {
        appId = JSON.parse(window.__adobe_cep__.getHostEnvironment()).appId;
    } catch (err) {}
    return appId;
};

/**
 * Retrieves a path for which a number of system folders are defined.
 */
CSInterface.prototype.getSystemPath = function(pathType) {
    var path = "";
    var to = typeof pathType;
    var toFunc = "getSystemPath";
    if (to === "string") {
        if (window.__adobe_cep__) {
            path = window.__adobe_cep__.getSystemPath(pathType);
        }
    }
    return path;
};

/**
 * SystemPath constants
 */
var SystemPath = {
    USER_DATA: "userData",
    COMMON_FILES: "commonFiles",
    MY_DOCUMENTS: "myDocuments",
    APPLICATION: "application",
    EXTENSION: "extension",
    HOST_APPLICATION: "hostApplication"
};

window.CSInterface = CSInterface;
window.SystemPath = SystemPath;
