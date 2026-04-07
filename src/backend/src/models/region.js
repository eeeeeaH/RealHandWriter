/**
 * 文本区域数据模型
 */

const { v4: uuidv4 } = require('uuid');

/**
 * 创建区域对象
 * @param {Object} options - 区域配置
 * @returns {Object} 区域对象
 */
function createRegion(options = {}) {
    const {
        id = uuidv4(),
        x = 100,
        y = 100,
        width = 400,
        height = 200,
        text = '',
        fontFamily = '硬笔手写体',
        fontSize = 24,
        lineHeight = 1.5,
        letterSpacing = 0,
        align = 'left',
        rotation = 0,
        skewMatrix = null
    } = options;

    return {
        id,
        x,
        y,
        width,
        height,
        text,
        fontFamily,
        fontSize,
        lineHeight,
        letterSpacing,
        align,
        rotation,
        skewMatrix
    };
}

/**
 * 验证区域对象
 * @param {Object} region - 区域对象
 * @returns {Object} {valid: boolean, errors: string[]}
 */
function validateRegion(region) {
    const errors = [];

    if (!region.id) {
        errors.push('缺少区域ID');
    }

    if (typeof region.x !== 'number' || region.x < 0) {
        errors.push('X坐标无效');
    }

    if (typeof region.y !== 'number' || region.y < 0) {
        errors.push('Y坐标无效');
    }

    if (typeof region.width !== 'number' || region.width <= 0) {
        errors.push('宽度无效');
    }

    if (typeof region.height !== 'number' || region.height <= 0) {
        errors.push('高度无效');
    }

    if (typeof region.fontSize !== 'number' || region.fontSize <= 0) {
        errors.push('字号无效');
    }

    return {
        valid: errors.length === 0,
        errors
    };
}

/**
 * 计算区域边界
 * @param {Object} region - 区域对象
 * @param {number} skewWidth - 透视变换后的宽度
 * @param {number} skewHeight - 透视变换后的高度
 */
function computeBounds(region, skewWidth, skewHeight) {
    return {
        minX: region.x,
        minY: region.y,
        maxX: region.x + (skewWidth || region.width),
        maxY: region.y + (skewHeight || region.height)
    };
}

module.exports = {
    createRegion,
    validateRegion,
    computeBounds
};
