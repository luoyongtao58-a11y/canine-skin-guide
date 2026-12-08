'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const site = require('../site-config.js');

function validateOrigin(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw Error('本机配置应为站点根地址，不能包含账号、密码、路径、查询参数或片段。');
  }
  return url.origin;
}

function build({ origin, outDir = path.join(root, 'dist') }) {
  origin = validateOrigin(origin);
  fs.mkdirSync(outDir, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  manifest.host_permissions = [origin + '/*'];
  manifest.content_scripts = [{ matches: site.matchPatterns(origin), js: site.files, run_at: 'document_idle' }];
  for (const file of [...site.files, manifest.background.service_worker, manifest.action.default_popup, 'popup.js', 'scratch-main.js']) {
    let source = fs.readFileSync(path.join(root, file), 'utf8');
    if (file === 'site-config.js') source = source.replace("const origin = '';", `const origin = ${JSON.stringify(origin)};`);
    fs.writeFileSync(path.join(outDir, file), source);
  }
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

if (require.main === module) {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(root, '.local', 'site.json'), 'utf8').replace(/^\uFEFF/, ''));
    build(config);
    console.log('本机扩展已生成到 dist。请加载该目录；本机配置和生成物均不提交。');
  } catch (error) {
    console.error('生成失败。请在 .local/site.json 设置 origin（站点根地址）。' + (error.code ? '' : '\n' + error.message));
    process.exitCode = 1;
  }
}
module.exports = { build, validateOrigin };
