/**
 * 字符映射服务（核心算法）
 * 负责建立字体字符映射表，实现多字体协同渲染
 */

const fontLoader = require('./fontLoader');

// 字符映射缓存
const charMapsCache = new Map();

/**
 * 构建指定字体的字符映射
 * @param {string} fontFile - 字体文件名
 */
function buildCharMap(fontFile) {
    if (charMapsCache.has(fontFile)) {
        return charMapsCache.get(fontFile);
    }

    const charSet = fontLoader.getCharSet(fontFile);
    charMapsCache.set(fontFile, charSet);
    return charSet;
}

/**
 * 为混合文本选择最优字体组合
 * 贪心算法：尽可能使用较少的字体覆盖最多的字符
 *
 * @param {string} text - 要渲染的文本
 * @param {string[]} fontFiles - 可用的字体文件列表
 * @returns {Array} - 字体选择结果 [{font, chars}]
 */
function findOptimalFonts(text, fontFiles) {
    const chars = [...new Set(text.split(''))];
    const result = [];
    const usedFonts = new Set();
    const coveredChars = new Set();

    // 按字体覆盖率排序
    const fontCoverage = fontFiles.map(fontFile => {
        const charMap = buildCharMap(fontFile);
        const coverage = chars.filter(c => charMap.has(c)).length;
        return { fontFile, coverage, charMap };
    }).sort((a, b) => b.coverage - a.coverage);

    for (const { fontFile, charMap } of fontCoverage) {
        if (usedFonts.has(fontFile)) continue;

        const uncoveredChars = chars.filter(c => !coveredChars.has(c));
        const charsThisFont = uncoveredChars.filter(c => charMap.has(c));

        if (charsThisFont.length > 0) {
            result.push({
                font: fontFile,
                chars: charsThisFont.join('')
            });
            usedFonts.add(fontFile);
            charsThisFont.forEach(c => coveredChars.add(c));
        }

        if (coveredChars.size === chars.length) break;
    }

    // 处理未覆盖的字符（回退到第一个字体）
    const stillUncovered = chars.filter(c => !coveredChars.has(c));
    if (stillUncovered.length > 0 && fontFiles.length > 0) {
        result.push({
            font: fontFiles[0],
            chars: stillUncovered.join(''),
            fallback: true
        });
    }

    return result;
}

/**
 * 为单个字符查找最佳字体
 * @param {string} char - 字符
 * @param {string[]} fontFiles - 可用的字体文件列表
 * @returns {string|null} - 最佳字体文件名
 */
function findBestFontForChar(char, fontFiles) {
    for (const fontFile of fontFiles) {
        const charMap = buildCharMap(fontFile);
        if (charMap.has(char)) {
            return fontFile;
        }
    }
    return fontFiles.length > 0 ? fontFiles[0] : null;
}

/**
 * 检查文本是否可被指定字体完全支持
 * @param {string} text - 文本
 * @param {string} fontFile - 字体文件名
 * @returns {Object} - {supported: boolean, unsupportedChars: string[]}
 */
function checkTextSupport(text, fontFile) {
    const charMap = buildCharMap(fontFile);
    const chars = [...new Set(text.split(''))];
    const unsupportedChars = chars.filter(c => !charMap.has(c));

    return {
        supported: unsupportedChars.length === 0,
        unsupportedChars,
        supportRate: (chars.length - unsupportedChars.length) / chars.length
    };
}

/**
 * 预加载所有字体的字符映射
 */
function preloadAllCharMaps() {
    const fonts = fontLoader.listFonts();
    for (const font of fonts) {
        buildCharMap(font.file);
    }
}

/**
 * 清除字符映射缓存
 */
function clearCache() {
    charMapsCache.clear();
}

module.exports = {
    buildCharMap,
    findOptimalFonts,
    findBestFontForChar,
    checkTextSupport,
    preloadAllCharMaps,
    clearCache
};
