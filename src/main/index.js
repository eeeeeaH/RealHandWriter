/**
 * RealHand Writer - Electron 主进程
 * 负责窗口管理、应用生命周期、后端进程管理
 */

const { app, BrowserWindow, ipcMain, Menu, shell, dialog } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

const BACKEND_PORT = 3001;
const BACKEND_URL = `http://localhost:${BACKEND_PORT}`;
const PRELOAD_PATH = path.join(__dirname, '../preload/index.js');
const RENDERER_INDEX_PATH = path.join(__dirname, '../renderer/index.html');
const BACKEND_ENTRY_PATH = path.join(__dirname, '../backend/src/index.js');

// 后端服务进程
let backendProcess = null;

// 当前窗口引用
let mainWindow = null;

/**
 * 创建应用菜单
 */
function createMenu() {
    const template = [
        {
            label: '文件',
            submenu: [
                {
                    label: '导出图片',
                    accelerator: 'CmdOrCtrl+E',
                    click: () => {
                        mainWindow?.webContents.send('menu:export');
                    }
                },
                { type: 'separator' },
                {
                    label: '退出',
                    accelerator: 'CmdOrCtrl+Q',
                    click: () => app.quit()
                }
            ]
        },
        {
            label: '编辑',
            submenu: [
                { label: '撤销', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
                { label: '重做', accelerator: 'Shift+CmdOrCtrl+Z', role: 'redo' },
                { type: 'separator' },
                { label: '剪切', accelerator: 'CmdOrCtrl+X', role: 'cut' },
                { label: '复制', accelerator: 'CmdOrCtrl+C', role: 'copy' },
                { label: '粘贴', accelerator: 'CmdOrCtrl+V', role: 'paste' }
            ]
        },
        {
            label: '视图',
            submenu: [
                { label: '重新加载', accelerator: 'CmdOrCtrl+R', role: 'reload' },
                { label: '强制重新加载', accelerator: 'CmdOrCtrl+Shift+R', role: 'forceReload' },
                { type: 'separator' },
                { label: '放大', accelerator: 'CmdOrCtrl+Plus', role: 'zoomIn' },
                { label: '缩小', accelerator: 'CmdOrCtrl+-', role: 'zoomOut' },
                { label: '重置缩放', accelerator: 'CmdOrCtrl+0', role: 'resetZoom' },
                { type: 'separator' },
                { label: '全屏', accelerator: 'F11', role: 'togglefullscreen' }
            ]
        },
        {
            label: '帮助',
            submenu: [
                {
                    label: '关于',
                    click: () => {
                        dialog.showMessageBox(mainWindow, {
                            type: 'info',
                            title: '关于 RealHand Writer',
                            message: 'RealHand Writer - 真实手写模拟器',
                            detail: `版本: ${app.getVersion()}\n基于 Electron + Express 构建`
                        });
                    }
                }
            ]
        }
    ];

    // 开发模式添加调试菜单
    if (process.env.NODE_ENV === 'development') {
        template[2].submenu.push(
            { type: 'separator' },
            { label: '开发者工具', accelerator: 'F12', role: 'toggleDevTools' }
        );
    }

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
}

/**
 * 创建主窗口
 */
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 900,
        minWidth: 800,
        minHeight: 600,
        title: 'RealHand Writer - 真实手写模拟器',
        icon: path.join(__dirname, '../../icon.png'),
        webPreferences: {
            preload: PRELOAD_PATH,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false
        }
    });

    // 加载页面
    mainWindow.loadFile(RENDERER_INDEX_PATH);

    // 窗口关闭时
    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    createMenu();

    return mainWindow;
}

/**
 * 启动后端服务
 */
function startBackend() {
    if (backendProcess) {
        return;
    }

    backendProcess = spawn('node', [BACKEND_ENTRY_PATH], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, PORT: BACKEND_PORT }
    });

    backendProcess.stdout?.on('data', (data) => {
        console.log(`[Backend] ${data.toString().trim()}`);
    });

    backendProcess.stderr?.on('data', (data) => {
        console.error(`[Backend Error] ${data.toString().trim()}`);
    });

    backendProcess.on('error', (err) => {
        console.error('后端启动失败:', err);
    });

    backendProcess.on('exit', (code) => {
        console.log(`后端进程退出，代码: ${code}`);
        backendProcess = null;
    });
}

/**
 * 停止后端服务
 */
function stopBackend() {
    if (backendProcess) {
        backendProcess.kill();
        backendProcess = null;
    }
}

/**
 * 设置IPC处理器
 */
function setupIpcHandlers() {
    const configService = require('../backend/src/services/config');

    // 配置管理
    ipcMain.handle('config:get', async () => {
        return configService.loadConfig();
    });

    ipcMain.handle('config:set', async (_, config) => {
        return configService.saveConfig(config);
    });

    // 应用信息
    ipcMain.handle('app:getVersion', () => {
        return app.getVersion();
    });

    ipcMain.handle('app:getBackendUrl', () => {
        return BACKEND_URL;
    });

    // 打开外部链接
    ipcMain.handle('shell:openExternal', (_, url) => {
        return shell.openExternal(url);
    });
}

// 应用就绪
app.whenReady().then(() => {
    setupIpcHandlers();
    startBackend();
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

// 所有窗口关闭
app.on('window-all-closed', () => {
    stopBackend();
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// 应用退出前
app.on('before-quit', () => {
    stopBackend();
});

// 未捕获的异常
process.on('uncaughtException', (error) => {
    console.error('未捕获的异常:', error);
});
