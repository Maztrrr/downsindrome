/**
 * Adobe After Effects 2026 Bridge & Footage Importer
 */

export class AfterEffectsBridge {
  static isAvailable() {
    return typeof window !== 'undefined' && typeof window.__adobe_cep__ !== 'undefined';
  }

  static async importMedia(filePath) {
    if (!filePath) {
      throw new Error('No file path provided for AE import');
    }

    console.log(`[AfterEffectsBridge] Importing file: ${filePath}`);

    if (this.isAvailable()) {
      return new Promise((resolve, reject) => {
        // Safe path escaping for ExtendScript JSX
        const safePath = filePath.replace(/\\/g, '/');
        const script = `
          (function() {
            try {
              if (!app.project) {
                app.newProject();
              }
              var importFile = new File("${safePath}");
              if (!importFile.exists) {
                return JSON.stringify({ success: false, error: "File not found: " + "${safePath}" });
              }
              var io = new ImportOptions(importFile);
              var footage = app.project.importFile(io);
              return JSON.stringify({ success: true, footageName: footage.name });
            } catch(e) {
              return JSON.stringify({ success: false, error: e.toString() });
            }
          })();
        `;

        if (window.CSInterface) {
          const csInterface = new window.CSInterface();
          csInterface.evalScript(script, (result) => {
            try {
              const res = JSON.parse(result);
              if (res.success) {
                resolve(res);
              } else {
                reject(new Error(res.error || 'Failed to import into AE'));
              }
            } catch (err) {
              reject(err);
            }
          });
        } else {
          resolve({ success: true, simulated: true, filePath });
        }
      });
    } else {
      // Standalone browser / Dev environment mode
      console.log(`[AfterEffectsBridge] Standalone mode: simulated import of ${filePath}`);
      return Promise.resolve({ success: true, simulated: true, filePath });
    }
  }
}
