'use strict';
/* Build toàn bộ:  node tools/build.js
   1) launcher → app.asar   2) gói thành payload cho bộ cài   3) bộ cài riêng (.exe 1 file)   4) latest.yml cho tự cập nhật.
   Kết quả nằm trong thư mục release/ . Chạy được trên Windows và Linux (có Wine hay không đều được). */
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const { execSync } = require('child_process');
const root = path.join(__dirname, '..'), L = path.join(root, 'launcher'), S = path.join(root, 'setup'), R = path.join(root, 'release');
const run = (cmd, cwd) => { console.log('\n$ ' + cmd + '   (' + path.basename(cwd) + ')'); execSync(cmd, { cwd, stdio: 'inherit', env: Object.assign({}, process.env, { CSC_IDENTITY_AUTO_DISCOVERY: 'false' }) }); };
const lp = JSON.parse(fs.readFileSync(path.join(L, 'package.json'), 'utf8')), ver = lp.version, cfg = JSON.parse(fs.readFileSync(path.join(L, 'update-config.json'), 'utf8'));
console.log('== SH Launcher v' + ver + ' ==');
if (!fs.existsSync(path.join(L, 'node_modules', 'electron-updater'))) run('npm install --no-audit --no-fund', L);
if (!fs.existsSync(path.join(S, 'node_modules', 'electron'))) run('npm install --no-audit --no-fund', S);
if (!fs.existsSync(path.join(root, 'node_modules', 'resedit'))) run('npm install --no-audit --no-fund', root);
fs.rmSync(path.join(L, 'dist'), { recursive: true, force: true });
run('npx electron-builder --win --x64 --dir', L);
const asar = path.join(L, 'dist', 'win-unpacked', 'resources', 'app.asar'); if (!fs.existsSync(asar)) throw new Error('Không thấy app.asar của launcher');
fs.rmSync(path.join(S, 'payload'), { recursive: true, force: true }); fs.mkdirSync(path.join(S, 'payload'), { recursive: true });
fs.copyFileSync(asar, path.join(S, 'payload', 'launcher.pak'));
fs.writeFileSync(path.join(S, 'payload', 'app-update.yml'), `provider: github\nowner: ${cfg.owner}\nrepo: ${cfg.repo}\nupdaterCacheDirName: sh-launcher-updater\n`);
fs.writeFileSync(path.join(S, 'payload', 'meta.json'), JSON.stringify({ version: ver }));
const sp = JSON.parse(fs.readFileSync(path.join(S, 'package.json'), 'utf8')); sp.version = ver; fs.writeFileSync(path.join(S, 'package.json'), JSON.stringify(sp, null, 2));
fs.rmSync(path.join(S, 'dist'), { recursive: true, force: true });
run('npx electron-builder --win portable --x64', S);
fs.rmSync(R, { recursive: true, force: true }); fs.mkdirSync(R, { recursive: true });
const name = `SH-Launcher-Setup-${ver}.exe`; const src = path.join(S, 'dist', name); if (!fs.existsSync(src)) throw new Error('Không thấy ' + name + ' trong setup/dist');
fs.copyFileSync(src, path.join(R, name));
// chặn phát hành bản phình to (vd: lỡ đóng gói cả thư mục dự án vào app)
const mb = fs.statSync(path.join(R, name)).size / 1048576, asarMb = fs.statSync(asar).size / 1048576;
if (mb > 160 || asarMb > 30) throw new Error(`Bản build quá lớn: setup ${mb.toFixed(0)} MB, app.asar ${asarMb.toFixed(0)} MB`);
const buf = fs.readFileSync(path.join(R, name)), sha = crypto.createHash('sha512').update(buf).digest('base64');
fs.writeFileSync(path.join(R, 'latest.yml'), `version: ${ver}\nfiles:\n  - url: ${name}\n    sha512: ${sha}\n    size: ${buf.length}\npath: ${name}\nsha512: ${sha}\nreleaseDate: '${new Date().toISOString()}'\n`);
console.log(`\n✔ Xong: release/${name} (${(buf.length / 1048576).toFixed(1)} MB) + release/latest.yml`);
