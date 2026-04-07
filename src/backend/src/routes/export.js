/**
 * 导出API路由
 * POST /api/export - 导出图片
 */

const express = require('express');
const router = express.Router();
const renderer = require('../services/renderer');

/**
 * POST /api/export
 * 导出最终图片
 */
router.post('/', async (req, res) => {
    try {
        const {
            canvas,
            regions,
            background,
            backgroundImage,
            effects,
            format = 'png',
            quality = 1.0,
            scale = 2
        } = req.body;

        const result = await renderer.exportImage({
            canvas,
            regions,
            background,
            backgroundImage,
            effects,
            format,
            quality,
            scale
        });

        // 返回文件路径或Base64
        if (result.filePath) {
            res.json({
                success: true,
                file: result.filePath,
                size: result.size
            });
        } else {
            res.json({
                success: true,
                image: result.dataUrl,
                size: result.size
            });
        }
    } catch (error) {
        console.error('导出失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/export/batch
 * 批量导出
 */
router.post('/batch', async (req, res) => {
    try {
        const { items } = req.body;

        if (!Array.isArray(items)) {
            return res.status(400).json({ success: false, error: 'items必须是数组' });
        }

        const results = [];
        for (let i = 0; i < items.length; i++) {
            try {
                const result = await renderer.exportImage(items[i]);
                results.push({
                    index: i,
                    success: true,
                    image: result.dataUrl || result.filePath
                });
            } catch (error) {
                results.push({
                    index: i,
                    success: false,
                    error: error.message
                });
            }
        }

        res.json({ success: true, results });
    } catch (error) {
        console.error('批量导出失败:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
