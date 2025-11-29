const { app, BrowserWindow } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const url = require('url');
app.whenReady().then(() => {
// START SERVICES
const launch = (name, exe, args = [], sub = '') => {
const root = app.isPackaged ? process.resourcesPath : __dirname;
const cwd = sub ? path.join(root, sub) : root;
const exePath = path.join(cwd, exe);
console.log(`[DEBUG] Root: ${root}`);
console.log(`[DEBUG] CWD: ${cwd}`);
console.log(`[DEBUG] EXE Path: ${exePath}`);
console.log(`[DEBUG] EXE Exists: ${fs.existsSync(exePath)}`);
if (fs.existsSync(exePath)) {
const child = spawn(exePath, args, { cwd, stdio: 'inherit', windowsHide: true });
console.log(`[LAUNCH] ${name}: ${exePath}`);
child.on('error', (err) => console.error(`[ERROR] ${name} failed: ${err.message}`));
} else {
console.error(`[ERROR] ${name} not found: ${exePath}`);
}
};
// Updated paths to include 'resources/' for consistency
launch('Node', 'resources/node_service.exe');
launch('Python', 'resources/python_service.exe');
launch('Go', 'resources/go_service.exe');
launch('PHP', 'php.exe', ['-S', '127.0.0.1:8000', '-t', '.'], 'resources/php');  // Updated sub to 'resources/php'
// CREATE WINDOW
const win = new BrowserWindow({
width: 1100,
height: 800,
title: 'Video Downloader & Processor',
webPreferences: { nodeIntegration: false, contextIsolation: true }
});
// LOAD REACT
const indexPath =  app.isPackaged 
? path.join(process.resourcesPath, 'build', 'index.html') :
 path.join(__dirname, '..', 'app', 'build', 'index.html');  // Dev
console.log('[DEBUG] Loading React from:', indexPath);
console.log('[DEBUG] Index file exists:', fs.existsSync(indexPath));
if (fs.existsSync(indexPath)) {
win.loadURL(url.format({
pathname: indexPath,
protocol: 'file:',
slashes: true
}));
} else {
win.loadURL(`data:text/html,<h1 style="color:red">NOT FOUND</h1><p>${indexPath}</p>`);
}
if (!app.isPackaged) win.webContents.openDevTools();
});
app.on('window-all-closed', () => app.quit());