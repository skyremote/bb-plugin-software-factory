// Puts the generated board back together, as the app does when it loads it.
const photo = require('../floor-photo.ts').FLOOR_PHOTO;
const fs = require('node:fs');
const path = require('node:path');

const text = fs.readFileSync(path.join(__dirname, '../board.ts'), 'utf8');
const [, before, after] = /BOARD_SRC = (".*") \+ FLOOR_PHOTO \+ (".*");\s*$/s.exec(text);
exports.BOARD_SRC = JSON.parse(before) + photo + JSON.parse(after);
