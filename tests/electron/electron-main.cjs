const { app, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-test-'));
app.setPath('userData', profile);
app.on('quit', () => fs.rmSync(profile, { recursive: true, force: true }));
// Discard temporary test edits during teardown. Close tests override this choice.
const showMessageBox = dialog.showMessageBox;
dialog.showMessageBox = async (owner, options) => options?.buttons?.includes('Discard changes')
  ? { response: 1, checkboxChecked: false }
  : showMessageBox(owner, options);
require('../../desktop/main.cjs');
