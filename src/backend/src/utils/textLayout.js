/**
 * 文字排版工具
 * 负责文字换行、对齐、测量
 */

/**
 * 文字段落
 * @typedef {Object} TextLine
 * @property {string} text - 行文本
 * @property {number} width - 行宽度
 * @property {number} x - 起始X坐标
 * @property {number} y - 起始Y坐标
 */

/**
 * 文字布局结果
 * @typedef {Object} TextLayout
 * @property {TextLine[]} lines - 所有行
 * @property {number} totalHeight - 总高度
 * @property {number} maxWidth - 最大宽度
 */

/**
 * 测量单行文字宽度
 * @param {Object} ctx - Canvas上下文
 * @param {string} text - 文字
 * @param {string} font - 字体字符串
 */
function measureLineWidth(ctx, text, font) {
    ctx.font = font;
    return ctx.measureText(text).width;
}

/**
 * 文字换行
 * @param {Object} ctx - Canvas上下文
 * @param {string} text - 原始文本
 * @param {number} maxWidth - 最大宽度
 * @param {Object} font - 字体配置 {family, size}
 */
function wrapText(ctx, text, maxWidth, font) {
    const fontStr = `${font.size}px "${font.family}"`;
    const words = text.split('');
    const lines = [];
    let currentLine = '';
    let currentWidth = 0;

    for (const char of words) {
        const charWidth = measureLineWidth(ctx, char, fontStr);

        if (currentWidth + charWidth > maxWidth && currentLine.length > 0) {
            lines.push({
                text: currentLine,
                width: currentWidth
            });
            currentLine = char;
            currentWidth = charWidth;
        } else {
            currentLine += char;
            currentWidth += charWidth + (font.letterSpacing || 0);
        }
    }

    if (currentLine.length > 0) {
        lines.push({
            text: currentLine,
            width: currentWidth
        });
    }

    return lines;
}

/**
 * 计算文字布局
 * @param {Object} ctx - Canvas上下文
 * @param {string} text - 文本
 * @param {number} maxWidth - 最大宽度
 * @param {Object} font - 字体配置
 * @param {string} align - 对齐方式 ('left'|'center'|'right')
 * @param {number} lineHeight - 行高倍数
 */
function calculateLayout(ctx, text, maxWidth, font, align = 'left', lineHeight = 1.5) {
    const lines = wrapText(ctx, text, maxWidth, font);
    const result = [];

    let y = 0;

    for (const line of lines) {
        let x = 0;

        if (align === 'center') {
            x = (maxWidth - line.width) / 2;
        } else if (align === 'right') {
            x = maxWidth - line.width;
        }

        result.push({
            text: line.text,
            x,
            y,
            width: line.width
        });

        y += font.size * lineHeight;
    }

    return {
        lines: result,
        totalHeight: y,
        maxWidth: Math.max(...lines.map(l => l.width), 0)
    };
}

/**
 * 计算对齐偏移
 * @param {string} align - 对齐方式
 * @param {number} containerWidth - 容器宽度
 * @param {number} contentWidth - 内容宽度
 */
function getAlignmentOffset(align, containerWidth, contentWidth) {
    switch (align) {
        case 'center':
            return (containerWidth - contentWidth) / 2;
        case 'right':
            return containerWidth - contentWidth;
        default:
            return 0;
    }
}

module.exports = {
    measureLineWidth,
    wrapText,
    calculateLayout,
    getAlignmentOffset
};
