/**
 * 字体数据模型
 */

/**
 * 字体信息
 * @typedef {Object} FontInfo
 * @property {string} name - 显示名称
 * @property {string} file - 文件名
 * @property {string} family - 字体族名
 * @property {number} charCount - 字符数量
 * @property {string} [copyright] - 版权信息
 * @property {string} [version] - 版本
 */

/**
 * 创建字体信息对象
 * @param {Object} options - 字体配置
 * @returns {FontInfo}
 */
function createFontInfo(options = {}) {
    const {
        name = '',
        file = '',
        family = '',
        charCount = 0,
        copyright = '',
        version = ''
    } = options;

    return {
        name,
        file,
        family,
        charCount,
        copyright,
        version
    };
}

/**
 * 字体支持信息
 * @typedef {Object} FontSupport
 * @property {string} char - 字符
 * @property {boolean} supported - 是否支持
 * @property {string} font - 所属字体
 */

module.exports = {
    createFontInfo
};
