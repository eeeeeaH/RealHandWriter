/**
 * 字体加载服务
 * 负责字体文件加载、缓存、字体信息获取
 */

const path = require('path');
const fs = require('fs');

// 字体目录
const FONTS_DIR = path.join(__dirname, '../fonts');

// 字体缓存
const fontsCache = new Map();
const fontInfoCache = new Map();

// 尝试加载fontkit
let fontkit = null;
try {
    fontkit = require('fontkit');
} catch (e) {
    console.warn('fontkit未安装，字体分析功能受限');
}

/**
 * 列出所有可用字体
 */
function listFonts() {
    try {
        if (!fs.existsSync(FONTS_DIR)) {
            return [];
        }

        const files = fs.readdirSync(FONTS_DIR);
        return files
            .filter(f => f.endsWith('.ttf') || f.endsWith('.otf') || f.endsWith('.woff'))
            .map(f => {
                const name = path.basename(f, path.extname(f));
                const info = getFontInfo(f);
                return {
                    name,
                    file: f,
                    family: info?.familyName || name,
                    charCount: info?.numGlyphs || 0
                };
            });
    } catch (error) {
        console.error('列出字体失败:', error);
        return [];
    }
}

/**
 * 加载字体
 * @param {string} fontFile - 字体文件名
 */
function loadFont(fontFile) {
    if (fontsCache.has(fontFile)) {
        return fontsCache.get(fontFile);
    }

    const fontPath = path.join(FONTS_DIR, fontFile);

    if (!fs.existsSync(fontPath)) {
        throw new Error(`字体文件不存在: ${fontFile}`);
    }

    if (!fontkit) {
        console.warn('fontkit未安装，无法解析字体');
        return null;
    }

    try {
        const font = fontkit.loadSync(fontPath);
        fontsCache.set(fontFile, font);
        return font;
    } catch (error) {
        console.error(`加载字体失败: ${fontFile}`, error);
        throw error;
    }
}

/**
 * 获取字体信息
 * @param {string} fontFile - 字体文件名
 */
function getFontInfo(fontFile) {
    if (fontInfoCache.has(fontFile)) {
        return fontInfoCache.get(fontFile);
    }

    const fontPath = path.join(FONTS_DIR, fontFile);

    if (!fs.existsSync(fontPath)) {
        return null;
    }

    if (!fontkit) {
        return {
            familyName: path.basename(fontFile, path.extname(fontFile)),
            numGlyphs: 0
        };
    }

    try {
        const font = fontkit.loadSync(fontPath);
        const info = {
            familyName: font.familyName,
            subfamilyName: font.subfamilyName,
            numGlyphs: font.numGlyphs,
            unitsPerEm: font.unitsPerEm,
            copyright: font.copyright,
            version: font.version
        };
        fontInfoCache.set(fontFile, info);
        return info;
    } catch (error) {
        console.error(`获取字体信息失败: ${fontFile}`, error);
        return null;
    }
}

/**
 * 检查字体是否支持某字符
 * @param {string} fontFile - 字体文件名
 * @param {string} char - 字符
 */
function hasChar(fontFile, char) {
    if (!fontkit) {
        return true; // 无法检测时默认支持
    }

    try {
        const font = loadFont(fontFile);
        if (!font) return true;
        return font.canRender(char);
    } catch (error) {
        console.error(`检查字符支持失败: ${fontFile} - ${char}`, error);
        return false;
    }
}

/**
 * 获取字体支持的字符集
 * @param {string} fontFile - 字体文件名
 */
function getCharSet(fontFile) {
    if (!fontkit) {
        return new Set();
    }

    try {
        const font = loadFont(fontFile);
        if (!font) return new Set();

        const chars = new Set();
        for (const glyph of font.glyphs) {
            if (glyph.unicode) {
                chars.add(String.fromCodePoint(glyph.unicode));
            }
        }
        return chars;
    } catch (error) {
        console.error(`获取字符集失败: ${fontFile}`, error);
        return new Set();
    }
}

/**
 * 获取字体文件路径
 * @param {string} fontFile - 字体文件名
 */
function getFontPath(fontFile) {
    return path.join(FONTS_DIR, fontFile);
}

/**
 * 检查字体文件是否存在
 * @param {string} fontFile - 字体文件名
 */
function fontExists(fontFile) {
    const fontPath = path.join(FONTS_DIR, fontFile);
    return fs.existsSync(fontPath);
}

module.exports = {
    FONTS_DIR,
    listFonts,
    loadFont,
    getFontInfo,
    hasChar,
    getCharSet,
    getFontPath,
    fontExists
};
