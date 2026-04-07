/**
 * 配置服务
 * 负责用户配置的加载、保存、重置
 */

const path = require('path');
const fs = require('fs');

// 配置目录（Electron环境下使用用户数据目录）
let CONFIG_DIR;
try {
    const { app } = require('electron');
    CONFIG_DIR = path.join(app.getPath('userData'), 'config');
} catch (e) {
    // 非Electron环境使用当前目录
    CONFIG_DIR = path.join(__dirname, '../../../../config');
}

const CONFIG_FILE = path.join(CONFIG_DIR, 'user.json');

function createDefaultConfig() {
    return {
        version: '1.0.0',
        font: {
            current: '',
            size: 24,
            lineHeight: 1.5,
            letterSpacing: 0,
            align: 'left'
        },
        effects: {
            jitter: 6,
            inkSpread: 4,
            smudge: 0,
            randomRotate: 8
        },
        canvas: {
            width: 800,
            height: 1000,
            background: 'blank',
            backgroundImage: null
        },
        export: {
            format: 'png',
            quality: 1.0,
            scale: 2
        },
        skewMode: false,
        skewCorners: null
    };
}

function mergeConfig(userConfig = {}) {
    const defaultConfig = createDefaultConfig();
    return {
        ...defaultConfig,
        ...userConfig,
        font: { ...defaultConfig.font, ...(userConfig.font || {}) },
        effects: { ...defaultConfig.effects, ...(userConfig.effects || {}) },
        canvas: { ...defaultConfig.canvas, ...(userConfig.canvas || {}) },
        export: { ...defaultConfig.export, ...(userConfig.export || {}) }
    };
}

const defaultConfig = createDefaultConfig();

/**
 * 确保配置目录存在
 */
function ensureConfigDir() {
    if (!fs.existsSync(CONFIG_DIR)) {
        fs.mkdirSync(CONFIG_DIR, { recursive: true });
    }
}

/**
 * 加载用户配置
 */
function loadConfig() {
    try {
        ensureConfigDir();

        if (fs.existsSync(CONFIG_FILE)) {
            const userConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
            return mergeConfig(userConfig);
        }
    } catch (error) {
        console.error('加载配置失败:', error);
    }

    return createDefaultConfig();
}

/**
 * 保存用户配置
 */
function saveConfig(config) {
    try {
        ensureConfigDir();
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(mergeConfig(config), null, 2));
        return true;
    } catch (error) {
        console.error('保存配置失败:', error);
        return false;
    }
}

/**
 * 重置为默认配置
 */
function resetConfig() {
    try {
        ensureConfigDir();
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(createDefaultConfig(), null, 2));
        return true;
    } catch (error) {
        console.error('重置配置失败:', error);
        return false;
    }
}

/**
 * 获取配置目录路径
 */
function getConfigDir() {
    return CONFIG_DIR;
}

/**
 * 获取配置文件路径
 */
function getConfigFile() {
    return CONFIG_FILE;
}

module.exports = {
    loadConfig,
    saveConfig,
    resetConfig,
    getConfigDir,
    getConfigFile,
    defaultConfig
};
