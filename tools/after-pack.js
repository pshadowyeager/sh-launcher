'use strict';
// Không có Wine/rcedit trên Linux → tự sửa icon + thông tin phiên bản của file .exe bằng "resedit" (JS thuần).
const fs = require('fs'); const path = require('path'); const ResEdit = require('resedit');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const exePath = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.exe');
  const ico = path.join(__dirname, '..', 'build', 'icon.ico'); const ver = ctx.packager.appInfo.version;
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath)); const res = ResEdit.NtExecutableResource.from(exe);
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries); const g = groups[0] || { id: 1, lang: 1033 };
  const icons = ResEdit.Data.IconFile.from(fs.readFileSync(ico)).icons.map(i => i.data);
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, icons);
  const vis = ResEdit.Resource.VersionInfo.fromEntries(res.entries); const vi = vis[0] || ResEdit.Resource.VersionInfo.createEmpty();
  const [a, b, c] = ver.split('.').map(n => parseInt(n) || 0); vi.setFileVersion(a, b, c, 0, 1033); vi.setProductVersion(a, b, c, 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: 'SH Launcher', ProductName: 'SH Launcher', CompanyName: 'P_SY', LegalCopyright: 'P_SY', FileVersion: ver, ProductVersion: ver, InternalName: 'SH Launcher', OriginalFilename: 'SH Launcher.exe' });
  vi.outputToResourceEntries(res.entries); res.outputResource(exe); fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('  • đã gắn icon + version cho', path.basename(exePath));
};
