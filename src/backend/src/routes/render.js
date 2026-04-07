/**
 * 渲染API路由
 * POST /api/render/preview - 实时预览渲染
 * POST /api/render/region - 渲染单个文本区域
 * POST /api/render/batch - 批量渲染
 */

const express = require('express');
const router = express.Router();
const renderer = require('../services/renderer');

/**
 * POST /api/render/preview
 * 实时预览渲染（快速渲染，用于打字时预览）
 */
router.post('/preview', async (req, res) => {
    try {
        const { text, font, effects, width, height, background } = req.body;

        if (!text) {
            return res.status(400).json({ success: false, error: '缺少text参数' });
        }

        const result = await renderer.renderPreview({
            text,
            font,
            effects,
            width: width || 800,
            height: height || 1000,
            background
        });

        res.json({ success: true, image: result });
    } catch (error) {
        console.error('预览渲染失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/render/region
 * 渲染单个文本区域
 */
router.post('/region', async (req, res) => {
    try {
        const {
            text,
            x = 0,
            y = 0,
            width = 400,
            height = 200,
            font,
            effects,
            rotation = 0,
            skewMatrix = null
        } = req.body;

        if (!text) {
            return res.status(400).json({ success: false, error: '缺少text参数' });
        }

        const result = await renderer.renderRegion({
            text,
            x,
            y,
            width,
            height,
            font,
            effects,
            rotation,
            skewMatrix
        });

        res.json({ success: true, image: result });
    } catch (error) {
        console.error('区域渲染失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/render/full
 * 渲染完整画布（包含所有区域和背景）
 */
router.post('/full', async (req, res) => {
    try {
        const { canvas, regions, background, effects } = req.body;

        const result = await renderer.renderFullCanvas({
            canvas,
            regions,
            background,
            effects
        });

        res.json({ success: true, image: result });
    } catch (error) {
        console.error('画布渲染失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/render/batch
 * 批量渲染
 */
router.post('/batch', async (req, res) => {
    try {
        const { items } = req.body;

        if (!Array.isArray(items)) {
            return res.status(400).json({ success: false, error: 'items必须是数组' });
        }

        const results = [];
        for (const item of items) {
            try {
                const image = await renderer.renderRegion(item);
                results.push({ success: true, image });
            } catch (error) {
                results.push({ success: false, error: error.message });
            }
        }

        res.json({ success: true, results });
    } catch (error) {
        console.error('批量渲染失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
