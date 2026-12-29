'use strict';
/* The build tools live in vscode-extension/lib; inside the packaged extension that is ../../lib. */
const fs = require('fs');
const path = require('path');

module.exports = [path.join(__dirname, '..', 'vscode-extension', 'lib'), path.join(__dirname, '..', '..', 'lib')].find(d => fs.existsSync(path.join(d, 'sdkLocator.js')));
