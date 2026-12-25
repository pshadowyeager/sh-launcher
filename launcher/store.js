'use strict';
// Lưu cài đặt đơn giản (JSON trong thư mục dữ liệu người dùng)
const { app } = require('electron'); const fs = require('fs'); const path = require('path');
const DEF = { autoStart: false, autoUpdate: true, minimizeOnPlay: true, fx: true, tray: false, bounds: {}, stats: {}, custom: [], looks: {}, order: [] };
let cache = null; const file = () => path.join(app.getPath('userData'), 'settings.json');
function load() { if (cache) return cache; try { cache = Object.assign({}, DEF, JSON.parse(fs.readFileSync(file(), 'utf8'))); } catch (e) { cache = Object.assign({}, DEF); } return cache; }
function save() { try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(cache, null, 2)); } catch (e) { } }
module.exports = { get: k => load()[k], set: (k, v) => { load()[k] = v; save(); }, all: () => Object.assign({}, load()) };
