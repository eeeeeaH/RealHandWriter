/**
 * 核心渲染服务
 * 负责文字渲染、效果处理、变换应用
 */

const path = require('path');

let canvas, ctx;
try {
    const nodeCanvas = require('canvas');
    canvas = nodeCanvas.createCanvas(800, 1000);
    ctx = canvas.getContext('2d');
} catch (e) {
    console.warn('node-canvas未安装，渲染功能受限');
}

// 字体缓存
const fontCache = new Map();

/**
 * 渲染配置默认值
 */
const defaultFont = {
    family: '硬笔手写体',
    size: 24,
    lineHeight: 1.5,
    letterSpacing: 0,
    align: 'left'
};

const defaultEffects = {
    jitter: 6,
    inkSpread: 4,
    smudge: 0,
    randomRotate: 8
};

/**
 * 渲染预览（快速渲染）
 * @param {Object} options - 渲染选项
 */
async function renderPreview(options) {
    const {
        text = '',
        font = defaultFont,
        effects = defaultEffects,
        width = 800,
        height = 1000,
        background = '#ffffff'
    } = options;

    // 由于node-canvas在Windows上可能安装失败
    // 这里返回提示信息，前端降级到本地渲染
    if (!ctx) {
        return createPlaceholderImage(width, height, '预览渲染不可用');
    }

    try {
        const c = require('canvas').createCanvas(width, height);
        const context = c.getContext('2d');

        // 白色背景
        context.fillStyle = background;
        context.fillRect(0, 0, width, height);

        // 设置字体
        const fontStr = `${font.size}px "${font.family}"`;
        context.font = fontStr;
        context.fillStyle = '#1a1a1a';
        context.textBaseline = 'top';

        // 渲染文字（简化版）
        let currentX = 50;
        let currentY = 50;
        const maxWidth = width - 100;

        for (const char of text) {
            const metrics = context.measureText(char);
            const charWidth = metrics.width;

            // 自动换行
            if (currentX + charWidth > maxWidth) {
                currentX = 50;
                currentY += font.size * font.lineHeight;
            }

            // 应用抖动效果
            const offsetX = (Math.random() - 0.5) * effects.jitter;
            const offsetY = (Math.random() - 0.5) * effects.jitter;

            // 墨水扩散
            if (effects.inkSpread > 0) {
                context.shadowColor = 'rgba(0,0,0,0.3)';
                context.shadowBlur = effects.inkSpread;
            }

            context.fillText(char, currentX + offsetX, currentY + offsetY);
            currentX += charWidth + font.letterSpacing;
        }

        return c.toDataURL('image/png');
    } catch (error) {
        console.error('预览渲染错误:', error);
        return createPlaceholderImage(width, height, '渲染错误');
    }
}

/**
 * 渲染文本区域
 */
async function renderRegion(options) {
    const {
        text = '',
        x = 0,
        y = 0,
        width = 400,
        height = 200,
        font = defaultFont,
        effects = defaultEffects,
        rotation = 0,
        skewMatrix = null
    } = options;

    if (!ctx) {
        return createPlaceholderImage(width, height, '区域渲染不可用');
    }

    try {
        const c = require('canvas').createCanvas(width, height);
        const context = c.getContext('2d');

        // 应用变换
        if (skewMatrix) {
            context.transform(
                skewMatrix.a || 1,
                skewMatrix.b || 0,
                skewMatrix.c || 0,
                skewMatrix.d || 1,
                skewMatrix.e || 0,
                skewMatrix.f || 0
            );
        }

        // 应用旋转
        if (rotation !== 0) {
            context.translate(width / 2, height / 2);
            context.rotate(rotation * Math.PI / 180);
            context.translate(-width / 2, -height / 2);
        }

        // 透明背景
        context.clearRect(0, 0, width, height);

        // 渲染文字
        const lines = wrapText(context, text, width - 20, font);
        let lineY = y + 10;

        context.font = `${font.size}px "${font.family}"`;
        context.fillStyle = '#1a1a1a';
        context.textBaseline = 'top';

        // 对齐方式
        let startX = x + 10;
        if (font.align === 'center') startX = x + width / 2;
        else if (font.align === 'right') startX = x + width - 10;

        for (const line of lines) {
            let charX = startX;

            for (const char of line) {
                const charWidth = context.measureText(char).width;

                context.save();

                // 随机微旋转
                if (effects.randomRotate > 0) {
                    const angle = (Math.random() - 0.5) * effects.randomRotate * Math.PI / 180;
                    context.translate(charX + charWidth / 2, lineY + font.size / 2);
                    context.rotate(angle);
                    context.translate(-(charX + charWidth / 2), -(lineY + font.size / 2));
                }

                // 笔画抖动
                const offsetX = (Math.random() - 0.5) * effects.jitter;
                const offsetY = (Math.random() - 0.5) * effects.jitter;

                // 墨水扩散
                if (effects.inkSpread > 0) {
                    context.shadowColor = 'rgba(0,0,0,0.3)';
                    context.shadowBlur = effects.inkSpread;
                }

                context.fillText(char, charX + offsetX, lineY + offsetY);
                context.restore();

                charX += charWidth + font.letterSpacing;
            }

            lineY += font.size * font.lineHeight;
        }

        return c.toDataURL('image/png');
    } catch (error) {
        console.error('区域渲染错误:', error);
        return createPlaceholderImage(width, height, '渲染错误');
    }
}

/**
 * 渲染完整画布
 */
async function renderFullCanvas(options) {
    const {
        canvas: canvasConfig = { width: 800, height: 1000 },
        regions = [],
        background = '#ffffff',
        backgroundImage = null,
        effects = defaultEffects
    } = options;

    if (!ctx) {
        return createPlaceholderImage(canvasConfig.width, canvasConfig.height, '画布渲染不可用');
    }

    try {
        const c = require('canvas').createCanvas(canvasConfig.width, canvasConfig.height);
        const context = c.getContext('2d');

        // 绘制背景
        if (backgroundImage) {
            // 加载背景图片
            const img = await require('canvas').loadImage(backgroundImage);
            context.drawImage(img, 0, 0, canvasConfig.width, canvasConfig.height);
        } else {
            context.fillStyle = background;
            context.fillRect(0, 0, canvasConfig.width, canvasConfig.height);
        }

        // 渲染所有区域
        for (const region of regions) {
            const regionImage = await renderRegion(region);
            const img = await require('canvas').loadImage(regionImage);
            context.drawImage(img, region.x, region.y);
        }

        return c.toDataURL('image/png');
    } catch (error) {
        console.error('画布渲染错误:', error);
        return createPlaceholderImage(canvasConfig.width, canvasConfig.height, '渲染错误');
    }
}

/**
 * 导出图片
 */
async function exportImage(options) {
    const {
        canvas: canvasConfig = { width: 800, height: 1000 },
        regions = [],
        background = '#ffffff',
        backgroundImage = null,
        effects = defaultEffects,
        format = 'png',
        quality = 1.0,
        scale = 2
    } = options;

    const scaledWidth = canvasConfig.width * scale;
    const scaledHeight = canvasConfig.height * scale;

    if (!ctx) {
        return {
            dataUrl: createPlaceholderImage(scaledWidth, scaledHeight, '导出不可用')
        };
    }

    try {
        const c = require('canvas').createCanvas(scaledWidth, scaledHeight);
        const context = c.getContext('2d');

        // 缩放
        context.scale(scale, scale);

        // 绘制背景
        if (backgroundImage) {
            const img = await require('canvas').loadImage(backgroundImage);
            context.drawImage(img, 0, 0, canvasConfig.width, canvasConfig.height);
        } else {
            context.fillStyle = background;
            context.fillRect(0, 0, canvasConfig.width, canvasConfig.height);
        }

        // 渲染所有区域
        for (const region of regions) {
            const regionImage = await renderRegion(region);
            const img = await require('canvas').loadImage(regionImage);
            context.drawImage(img, region.x, region.y);
        }

        const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
        const dataUrl = c.toDataURL(mimeType, quality);

        return {
            dataUrl,
            size: Buffer.from(dataUrl.split(',')[1], 'base64').length
        };
    } catch (error) {
        console.error('导出错误:', error);
        return {
            dataUrl: createPlaceholderImage(scaledWidth, scaledHeight, '导出错误')
        };
    }
}

/**
 * 文字换行
 */
function wrapText(context, text, maxWidth, font) {
    const words = text.split('');
    const lines = [];
    let currentLine = '';

    for (const char of words) {
        const testLine = currentLine + char;
        const metrics = context.measureText(testLine);

        if (metrics.width > maxWidth && currentLine.length > 0) {
            lines.push(currentLine);
            currentLine = char;
        } else {
            currentLine = testLine;
        }
    }

    if (currentLine.length > 0) {
        lines.push(currentLine);
    }

    return lines;
}

/**
 * 创建占位图片
 */
function createPlaceholderImage(width, height, message) {
    try {
        const c = require('canvas').createCanvas(width, height);
        const context = c.getContext('2d');

        context.fillStyle = '#f0f0f0';
        context.fillRect(0, 0, width, height);

        context.fillStyle = '#999999';
        context.font = '14px Arial';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(message || 'Preview', width / 2, height / 2);

        return c.toDataURL('image/png');
    } catch (e) {
        return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    }
}

module.exports = {
    renderPreview,
    renderRegion,
    renderFullCanvas,
    exportImage,
    defaultFont,
    defaultEffects
};
