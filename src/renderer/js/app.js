/**
 * RealHand Writer - 真实手写模拟器
 * 核心应用逻辑
 */

// ========================================
// 全局状态
// ========================================

const state = {
    // 画布配置
    canvas: {
        width: 800,
        height: 1000,
        background: 'blank',
        backgroundImage: null,
        defaultBackground: null,
        renderedSnapshot: null
    },
    // 字体配置
    font: {
        current: '',
        size: 24,
        lineHeight: 1.5,
        letterSpacing: 0,
        align: 'left',
        loadedFonts: [],  // { name, family, file }
        fontCharMaps: {}  // { fontFamily: Set(['字', '符', ...]) }
    },
    // 效果配置
    effects: {
        jitter: 0,
        inkSpread: 0,
        smudge: 0,
        randomRotate: 0,
        alignChaosLeft: 0,
        charFloat: 0
    },
    // 涂改痕迹图片
    smudgeImages: [],
    // 文本区域
    regions: [],  // { id, x, y, width, height, text, fontFamily, fontSize, lineHeight, letterSpacing, align, rotation }
    activeRegionId: null,
    // 批量任务
    batchQueue: [],
    // 导出配置
    export: {
        format: 'png',
        quality: 1.0,
        scale: 2
    },
    // 交互状态
    isDragging: false,
    isResizing: false,
    resizeHandle: null,
    dragStart: { x: 0, y: 0 },
    canvasDragStart: { x: 0, y: 0 },
    regionStart: { x: 0, y: 0, width: 0, height: 0 },
    isInlineEditing: false,
    renderScheduled: false,  // 用于节流渲染
    // 斜切模式
    skewMode: false,
    skewCorners: null,  // [{x,y}, {x,y}, {x,y}, {x,y}] TL,TR,BR,BL
    skewBounds: null,   // {minX, minY, maxX, maxY} 初始包围框
    skewDragStart: null // 斜切模式拖动起始位置
};

// ========================================
// DOM 元素
// ========================================

let canvas, ctx;
let selectionBox;
let selectionHandles = [];
let elements = {};

// ========================================
// 初始化
// ========================================

document.addEventListener('DOMContentLoaded', async () => {
    initCanvas();
    initElements();
    initEventListeners();
    hideExportModal();
    await initBuiltInFonts();
    render();
});

// 加载涂改痕迹图片
async function loadSmudgeImages() {
    const smudgeDir = './assets/smudge/';
    const smudgeFiles = ['1.png', '2.png', '3.png', '4.png', '5.png'];

    for (const fileName of smudgeFiles) {
        try {
            const response = await fetch(smudgeDir + fileName);
            if (response.ok) {
                const blob = await response.blob();
                const img = new Image();
                await new Promise((resolve, reject) => {
                    img.onload = resolve;
                    img.onerror = reject;
                    img.src = URL.createObjectURL(blob);
                });
                state.smudgeImages.push(img);
            }
        } catch (error) {
            console.warn('涂改痕迹图片加载失败:', fileName, error);
        }
    }
    console.log('涂改痕迹图片加载完成:', state.smudgeImages.length);
}

// 自动加载内置字体目录
async function initBuiltInFonts() {
    // 先加载涂改痕迹图片
    await loadSmudgeImages();
    // 再加载背景图片
    await loadDefaultBackground();

    const fontDir = './assets/fonts/';
    const fontFiles = [
        '我爱万伟伟手写体.ttf',
        '硬笔手写体.ttf',
        '默陌专辑手写体.ttf',
        '平方韶华体.ttf',
        '鸿雷小纸条青春体.ttf'
    ];

    setStatus('正在加载内置字体...');
    console.log('开始加载内置字体，目录:', fontDir);

    let loadedCount = 0;
    for (const fileName of fontFiles) {
        try {
            const fontUrl = fontDir + encodeURIComponent(fileName);
            console.log('尝试加载字体:', fontUrl);
            const response = await fetch(fontUrl);
            console.log('响应状态:', response.status, response.ok);
            if (!response.ok) {
                console.error('字体文件响应失败:', fileName);
                continue;
            }
            const arrayBuffer = await response.arrayBuffer();
            const fontName = fileName.replace(/\.ttf$/i, '');
            console.log('创建 FontFace:', fontName);
            const font = new FontFace(fontName, arrayBuffer);
            await font.load();
            console.log('FontFace 加载成功:', fontName);
            document.fonts.add(font);
            state.font.loadedFonts.push({
                name: fontName,
                family: fontName,
                file: null
            });
            loadedCount++;
            console.log('字体添加成功，当前已加载:', loadedCount);
        } catch (error) {
            console.error('字体加载失败:', fileName, error);
        }
    }

    console.log('内置字体加载完成，成功:', loadedCount, '总计:', fontFiles.length);

    // 更新字体选择下拉框
    updateFontSelect();

    // 如果有加载成功的字体，选择第一个
    if (loadedCount > 0) {
        if (state.font.loadedFonts.length > 0 && !state.font.current) {
            state.font.current = state.font.loadedFonts[0].family;
            elements.fontSelect.selectedIndex = 1;
            updateFontPreview();
        }
        elements.fontCount.textContent = `已加载字体: ${state.font.loadedFonts.length}`;
        setStatus(`内置字体加载完成，共 ${loadedCount} 个`);

        // 异步建立字体字符映射表
        buildFontCharMaps();
    } else {
        // 内置字体加载失败（通常是 file:// 协议访问）
        console.error('所有内置字体加载失败，请检查是否通过服务器访问网页');
        setStatus('内置字体加载失败，请检查是否通过服务器访问网页');
    }
}

function initCanvas() {
    canvas = document.getElementById('mainCanvas');
    ctx = canvas.getContext('2d');
    canvas.width = state.canvas.width;
    canvas.height = state.canvas.height;

    selectionBox = document.getElementById('selectionBox');
    selectionHandles = Array.from(document.querySelectorAll('.selection-handle'));
}

function initElements() {
    // 工具栏按钮
    elements.btnExportSettings = document.getElementById('btnExportSettings');
    elements.btnExport = document.getElementById('btnExport');

    // 字体选择
    elements.fontSelect = document.getElementById('fontSelect');
    elements.fontPreview = document.getElementById('fontPreview');

    // 背景选择
    elements.backgroundGrid = document.getElementById('backgroundGrid');

    // 排版控制
    elements.fontSize = document.getElementById('fontSize');
    elements.fontSizeValue = document.getElementById('fontSizeValue');
    elements.lineHeight = document.getElementById('lineHeight');
    elements.lineHeightValue = document.getElementById('lineHeightValue');
    elements.letterSpacing = document.getElementById('letterSpacing');
    elements.letterSpacingValue = document.getElementById('letterSpacingValue');
    elements.alignChaosLeft = document.getElementById('alignChaosLeft');
    elements.alignChaosLeftValue = document.getElementById('alignChaosLeftValue');
    elements.charFloat = document.getElementById('charFloat');
    elements.charFloatValue = document.getElementById('charFloatValue');
    elements.alignBtns = document.querySelectorAll('.align-btn');

    // 效果增强
    elements.jitter = document.getElementById('jitter');
    elements.jitterValue = document.getElementById('jitterValue');
    elements.inkSpread = document.getElementById('inkSpread');
    elements.inkSpreadValue = document.getElementById('inkSpreadValue');
    elements.smudge = document.getElementById('smudge');
    elements.smudgeValue = document.getElementById('smudgeValue');
    elements.randomRotate = document.getElementById('randomRotate');
    elements.randomRotateValue = document.getElementById('randomRotateValue');

    // 文本输入
    elements.textInput = document.getElementById('textInput');
    elements.btnClearText = document.getElementById('btnClearText');
    elements.btnLoadFile = document.getElementById('btnLoadFile');
    elements.fileInput = document.getElementById('fileInput');

    // 区域操作
    elements.regionInfo = document.getElementById('regionInfo');
    elements.regionActions = document.getElementById('regionActions');
    elements.btnDeleteRegion = document.getElementById('btnDeleteRegion');
    elements.btnCompleteRegion = document.getElementById('btnCompleteRegion');
    elements.regionRotation = document.getElementById('regionRotation');
    elements.regionRotationValue = document.getElementById('regionRotationValue');
    elements.regionRotationControl = document.getElementById('regionRotationControl');

    // 批量处理
    elements.btnAddBatch = document.getElementById('btnAddBatch');
    elements.batchList = document.getElementById('batchList');
    elements.btnProcessBatch = document.getElementById('btnProcessBatch');

    // 弹窗
    elements.exportModal = document.getElementById('exportModal');
    elements.exportFormat = document.getElementById('exportFormat');
    elements.exportQuality = document.getElementById('exportQuality');
    elements.exportQualityValue = document.getElementById('exportQualityValue');
    elements.exportScale = document.getElementById('exportScale');
    elements.exportScaleValue = document.getElementById('exportScaleValue');
    elements.btnCancelExport = document.getElementById('btnCancelExport');
    elements.btnConfirmExport = document.getElementById('btnConfirmExport');

    // 斜切
    elements.btnSkew = document.getElementById('btnSkew');
    elements.btnCompleteSkew = document.getElementById('btnCompleteSkew');
    elements.btnCancelSkew = document.getElementById('btnCancelSkew');
    elements.skewControls = document.getElementById('skewControls');
    elements.leftPanel = document.querySelector('.left-panel');
    elements.rightPanel = document.querySelector('.right-panel');

    // 状态栏
    elements.statusText = document.getElementById('statusText');
    elements.fontCount = document.getElementById('fontCount');

    // 加载遮罩
    elements.loadingOverlay = document.getElementById('loadingOverlay');
    elements.loadingText = document.getElementById('loadingText');

    // 画布区域
    elements.canvasWrapper = document.getElementById('canvasWrapper');
    elements.canvasHint = document.getElementById('canvasHint');

    // 内联编辑
    elements.inlineEdit = document.getElementById('inlineEdit');

    updateTextInputPlaceholder();
}

function setCanvasHint(text) {
    elements.canvasHint.textContent = text;
}

function updateTextInputPlaceholder() {
    if (!elements.textInput) return;

    elements.textInput.placeholder = state.activeRegionId === null
        ? '无选区时直接输入将自动在画布中央创建文本区...'
        : '在此输入或粘贴文本内容...';
}

function resetRegionPanel() {
    elements.regionActions.style.display = 'none';
    elements.regionRotationControl.style.display = 'none';
    elements.regionInfo.innerHTML = '<p class="no-region">暂无选中区域</p>';
}

function setSelectionHandlesVisible(visible) {
    selectionHandles.forEach(handle => {
        handle.style.display = visible ? '' : 'none';
    });
}

function resetSelectionHandlesState() {
    selectionHandles.forEach(handle => {
        handle.classList.remove('skew');
        handle.style.display = '';
        handle.style.removeProperty('left');
        handle.style.removeProperty('top');
        handle.style.removeProperty('right');
        handle.style.removeProperty('bottom');
    });
}

function exitSkewUi() {
    elements.skewControls.style.display = 'none';
    resetSelectionHandlesState();
    elements.leftPanel.classList.remove('panel-disabled');
    elements.rightPanel.classList.remove('panel-disabled');
}

function resetToIdleCanvas(message = '直接点击画布创建文本区域') {
    selectionBox.classList.remove('visible');
    resetRegionPanel();
    setCanvasHint(message);
}

function buildBatchItem() {
    return {
        id: generateId(),
        regions: JSON.parse(JSON.stringify(state.regions)),
        font: { ...state.font },
        effects: { ...state.effects },
        background: state.canvas.background,
        backgroundImage: state.canvas.renderedSnapshot || (state.canvas.backgroundImage ? state.canvas.backgroundImage.src : null),
        textInput: elements.textInput.value
    };
}

// ========================================
// 事件监听
// ========================================

function initEventListeners() {
    // 工具栏
    elements.btnExportSettings.addEventListener('click', showExportModal);
    elements.btnExport.addEventListener('click', onExport);
    elements.btnSkew.addEventListener('click', onToggleSkew);
    elements.btnCompleteSkew.addEventListener('click', onCompleteSkew);
    elements.btnCancelSkew.addEventListener('click', onCancelSkew);

    // 字体选择
    elements.fontSelect.addEventListener('change', onFontChange);

    // 背景选择
    elements.backgroundGrid.addEventListener('click', onBackgroundClick);

    // 排版控制
    elements.fontSize.addEventListener('input', onFontSizeChange);
    elements.lineHeight.addEventListener('input', onLineHeightChange);
    elements.letterSpacing.addEventListener('input', onLetterSpacingChange);
    elements.alignChaosLeft.addEventListener('input', onAlignChaosLeftChange);
    elements.charFloat.addEventListener('input', onCharFloatChange);
    elements.alignBtns.forEach(btn => {
        btn.addEventListener('click', onAlignClick);
    });

    // 效果增强
    elements.jitter.addEventListener('input', onJitterChange);
    elements.inkSpread.addEventListener('input', onInkSpreadChange);
    elements.smudge.addEventListener('input', onSmudgeChange);
    elements.randomRotate.addEventListener('input', onRandomRotateChange);

    // 文本输入
    elements.textInput.addEventListener('input', onTextInput);
    elements.btnClearText.addEventListener('click', onClearText);
    elements.btnLoadFile.addEventListener('click', () => elements.fileInput.click());
    elements.fileInput.addEventListener('change', onFileLoad);

    // 区域操作
    elements.btnDeleteRegion.addEventListener('click', onDeleteRegion);
    elements.btnCompleteRegion.addEventListener('click', onCompleteRegion);
    elements.regionRotation.addEventListener('input', onRegionRotationChange);

    // 批量处理
    elements.btnAddBatch.addEventListener('click', onAddToBatch);
    elements.btnProcessBatch.addEventListener('click', onProcessBatch);

    // 弹窗
    elements.btnCancelExport.addEventListener('click', hideExportModal);
    elements.btnConfirmExport.addEventListener('click', onConfirmExport);
    elements.exportQuality.addEventListener('input', (e) => {
        elements.exportQualityValue.textContent = e.target.value;
    });
    elements.exportScale.addEventListener('input', (e) => {
        elements.exportScaleValue.textContent = e.target.value;
    });

    // 画布交互
    canvas.addEventListener('mousedown', onCanvasMouseDown);
    canvas.addEventListener('mousemove', onCanvasMouseMove);
    canvas.addEventListener('mouseup', onCanvasMouseUp);
    canvas.addEventListener('mouseleave', onCanvasMouseUp);
    canvas.addEventListener('dblclick', onCanvasDblClick);

    // 选择框调整大小
    selectionBox.addEventListener('mousedown', onSelectionMouseDown);
    selectionHandles.forEach(handle => {
        handle.addEventListener('mousedown', onHandleMouseDown);
    });

    // 选择框双击进入编辑
    selectionBox.addEventListener('dblclick', onSelectionDblClick);

    // 内联编辑
    elements.inlineEdit.addEventListener('input', onInlineEditInput);
    elements.inlineEdit.addEventListener('blur', onInlineEditBlur);
    elements.inlineEdit.addEventListener('keydown', onInlineEditKeydown);
    // 阻止内联编辑框的事件冒泡
    elements.inlineEdit.addEventListener('mousedown', (e) => e.stopPropagation());
    elements.inlineEdit.addEventListener('click', (e) => e.stopPropagation());

    // 点击其他地方取消选择或退出编辑
    document.addEventListener('click', (e) => {
        // 点击右侧面板的文本输入区域
        if (e.target.closest('.text-input-area') || e.target.closest('#textInput')) {
            if (state.isInlineEditing) {
                // 先退出内联编辑
                exitInlineEditToPanel();
            }
            return;
        }

        // 点击选区 - 如果正在编辑则退出编辑
        if (e.target.closest('.selection-box')) {
            if (state.isInlineEditing) {
                // 退出内联编辑但不取消选中
                exitInlineEditOnly();
            }
            return;
        }

        // 点击画布空白处
        if (e.target.closest('#canvasWrapper') || e.target.closest('.canvas-area')) {
            if (state.isInlineEditing) {
                exitInlineEditToPanel();
                return;
            }
        }

        // 点击面板外 - 取消选区
        if (!e.target.closest('.selection-box') &&
            !e.target.closest('#canvasWrapper') &&
            !e.target.closest('.left-panel') &&
            !e.target.closest('.right-panel')) {
            if (state.isInlineEditing) {
                exitInlineEditToPanel();
            } else {
                deselectRegion();
            }
        }
    });

    // 键盘删除
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Delete' && state.activeRegionId !== null) {
            onDeleteRegion();
        }
    });
}

// ========================================
// 画布交互
// ========================================

function onCanvasDblClick(e) {
    // 斜切模式下忽略双击
    if (state.skewMode) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 检查是否点击了现有区域
    const clickedRegion = findRegionAt(x, y);

    if (clickedRegion) {
        selectRegion(clickedRegion.id);
        startInlineEdit(clickedRegion.id);
    }
}

function onSelectionDblClick(e) {
    // 防止事件冒泡
    e.stopPropagation();
    // 斜切模式或无选区时忽略
    if (state.skewMode || state.activeRegionId === null) return;
    startInlineEdit(state.activeRegionId);
}

function cloneRegionForFormatting(region) {
    return region ? JSON.parse(JSON.stringify(region)) : null;
}

function startInlineEdit(regionId) {
    const region = state.regions.find(r => r.id === regionId);
    if (!region) return;

    // 标记双击进行中，防止 blur 过早关闭编辑器
    elements.inlineEdit.dataset.dblClickPending = 'true';
    setTimeout(() => {
        elements.inlineEdit.dataset.dblClickPending = 'false';
    }, 300);

    // 标记正在编辑
    state.isInlineEditing = true;
    setCanvasHint('输入文本，Esc 或点击外部退出编辑');

    const inlineRegion = cloneRegionForFormatting(region);
    const inlineEdit = elements.inlineEdit;
    const fontSize = inlineRegion.fontSize || state.font.size;
    const fontFamily = inlineRegion.fontFamily || state.font.current || 'sans-serif';
    const lineHeight = inlineRegion.lineHeight || state.font.lineHeight || 1.5;

    // 设置样式以匹配区域（关键：必须内联设置，因为 CSS 中的 inherit 在这里是无效的）
    inlineEdit.style.fontFamily = fontFamily;
    inlineEdit.style.fontSize = fontSize + 'px';
    inlineEdit.style.lineHeight = String(lineHeight);
    inlineEdit.style.color = '#1a1a1a';

    // 设置对齐方式（默认对齐保持左对齐，但保留原始空格）
    inlineEdit.style.textAlign = 'left';

    // 设置内容（按 Canvas 预览的换行结果格式化，减少编辑框与预览排版差异）
    inlineEdit.value = formatTextForCanvas(inlineRegion);

    // 隐藏选择手柄
    setSelectionHandlesVisible(false);

    // 显示编辑框
    inlineEdit.classList.add('visible');
    inlineEdit.style.display = 'block';

    // 聚焦（不默认全选，保持光标在点击位置）
    setTimeout(() => {
        inlineEdit.focus();
    }, 50);
}

function onInlineEditInput(e) {
    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.text = e.target.value;
        updateRegionInfo(region);
        elements.textInput.value = e.target.value;
        scheduleRender();
    }
}

// 根据 Canvas 渲染逻辑格式化文本，确保 textarea 换行与 Canvas 一致
function formatTextForCanvas(region) {
    if (!region) return '';

    const lines = layoutText(region);
    return lines.map(line => line.text).join('\n');
}

function onInlineEditBlur(e) {
    // 延迟隐藏，以便在双击时保持编辑状态
    setTimeout(() => {
        if (elements.inlineEdit === document.activeElement) return;
        // 检查是否刚刚触发了双击（避免在双击间隔期关闭）
        if (elements.inlineEdit.dataset.dblClickPending === 'true') {
            elements.inlineEdit.dataset.dblClickPending = 'false';
            return;
        }
        endInlineEdit();
    }, 250);
}

function onInlineEditKeydown(e) {
    if (e.key === 'Escape') {
        e.preventDefault();
        endInlineEdit();
    }
}

// 退出内联编辑，切换到右侧面板编辑
function exitInlineEditToPanel() {
    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        // 保存当前编辑内容到 region，trim 避免尾部空行
        region.text = elements.inlineEdit.value.trim();
        updateRegionInfo(region);
    }

    // 隐藏内联编辑框
    elements.inlineEdit.classList.remove('visible');
    elements.inlineEdit.style.display = 'none';

    // 恢复选择手柄
    setSelectionHandlesVisible(true);

    // 取消编辑状态
    state.isInlineEditing = false;

    // 同步文本到右侧面板
    elements.textInput.value = region ? region.text : '';

    // 渲染预览
    setTimeout(() => {
        render();
    }, 10);

    // 聚焦到右侧文本框
    setTimeout(() => {
        elements.textInput.focus();
    }, 50);
}

// 退出内联编辑，但保持选区选中状态
function exitInlineEditOnly() {
    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        // 保存当前编辑内容到 region
        region.text = elements.inlineEdit.value;
        updateRegionInfo(region);
    }

    // 隐藏内联编辑框
    elements.inlineEdit.classList.remove('visible');
    elements.inlineEdit.style.display = 'none';

    // 恢复选择手柄
    setSelectionHandlesVisible(true);

    // 取消编辑状态
    state.isInlineEditing = false;

    // 渲染预览
    setTimeout(() => {
        render();
    }, 10);
}

function endInlineEdit() {
    elements.inlineEdit.classList.remove('visible');
    elements.inlineEdit.style.display = 'none';

    // 恢复选择手柄
    setSelectionHandlesVisible(true);

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        // trim 掉首尾换行符，避免 layoutText 产生空行
        region.text = elements.inlineEdit.value.trim();
        syncRegionHeightToText(region);
        updateRegionInfo(region);
        elements.textInput.value = region.text;
    }

    // 取消编辑状态
    state.isInlineEditing = false;

    if (region) {
        updateSelectionBox(region);
        selectionBox.classList.add('visible');
        setCanvasHint('双击选区进入编辑');
    }

    // 在隐藏编辑器后才 render，确保视觉效果一致
    setTimeout(() => {
        render();
    }, 10);
}

function onCanvasMouseDown(e) {
    // 如果正在编辑文字，忽略画布点击
    if (state.isInlineEditing) {
        return;
    }

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 确保点击在canvas范围内
    if (x < 0 || y < 0 || x > canvas.width || y > canvas.height) {
        return;
    }

    // 斜切模式：检查是否点击在选区内（用于移动）
    if (state.skewMode && state.skewBounds) {
        const { minX, minY, maxX, maxY } = state.skewBounds;
        if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
            state.isDragging = true;
            state.dragStart = { x: e.clientX, y: e.clientY };
            state.skewDragStart = { minX, minY, maxX, maxY };
        }
        return;
    }

    // 检查是否点击了现有区域
    const clickedRegion = findRegionAt(x, y);

    if (clickedRegion) {
        selectRegion(clickedRegion.id);
    } else {
        const region = createRegionAt(x, y);
        selectRegion(region.id);
        render();
    }
}

function onCanvasMouseMove(e) {
    if (!state.isDragging) return;

    state.wasDragged = true; // 标记为已拖动

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (!region) return;

    region.width = Math.abs(x - state.canvasDragStart.x);
    region.height = Math.abs(y - state.canvasDragStart.y);
    region.x = Math.min(x, state.canvasDragStart.x);
    region.y = Math.min(y, state.canvasDragStart.y);

    updateSelectionBox(region);
    scheduleRender();
}

function onCanvasMouseUp(e) {
    if (state.isDragging && state.draggingOnCanvas) {
        state.isDragging = false;
        state.draggingOnCanvas = false;

        const region = state.regions.find(r => r.id === state.activeRegionId);
        if (region && (region.width < 20 || region.height < 20)) {
            // 区域太小（没有真正拖动或拖动太小），删除
            state.regions = state.regions.filter(r => r.id !== state.activeRegionId);
            deselectRegion();
        }
    }
    render();
}

function onSelectionMouseDown(e) {
    // 如果正在编辑文字，忽略拖动
    if (state.isInlineEditing) return;

    if (e.target.classList.contains('selection-handle')) return;

    // 阻止事件冒泡到画布
    e.stopPropagation();

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (!region) return;

    state.isDragging = true;
    state.dragStart = { x: e.clientX, y: e.clientY };
    state.regionStart = { x: region.x, y: region.y };
}

function onHandleMouseDown(e) {
    e.stopPropagation();
    state.isResizing = true;
    // 提取方向时要去掉所有多余 class（nw/ne/se/sw 可能组合 skew）
    const match = e.target.className.match(/^(?:selection-handle\s+)?(nw|ne|se|sw)/);
    state.resizeHandle = match ? match[1].trim() : e.target.className.replace('selection-handle ', '').trim();

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        state.regionStart = { ...region };
        state.dragStart = { x: e.clientX, y: e.clientY };
    }
}

document.addEventListener('mousemove', (e) => {
    // 斜切模式：拖动手柄更新 skewCorners
    if (state.isResizing && state.skewMode && state.skewCorners) {
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        // 手柄到 skewCorners 索引的映射（与 positionSkewHandles 中的 cornerIndices 对应）
        // skewCorners 顺序: TL(0), TR(1), BR(2), BL(3)
        const handleToIndex = { 'nw': 0, 'ne': 1, 'sw': 3, 'se': 2 };
        const idx = handleToIndex[state.resizeHandle];
        if (idx !== undefined) {
            state.skewCorners[idx] = { x: mouseX, y: mouseY };
            positionSkewHandles();
            scheduleRender();
        }
        return;
    }

    // 斜切模式：拖动选区移动
    if (state.isDragging && state.skewMode && state.skewDragStart) {
        const dx = e.clientX - state.dragStart.x;
        const dy = e.clientY - state.dragStart.y;

        const { minX, minY, maxX, maxY } = state.skewDragStart;
        state.skewBounds = {
            minX: minX + dx,
            minY: minY + dy,
            maxX: maxX + dx,
            maxY: maxY + dy
        };

        // 更新四个角点位置
        state.skewCorners = state.skewCorners.map(corner => ({
            x: corner.x + dx - (state.lastDx || 0),
            y: corner.y + dy - (state.lastDy || 0)
        }));
        state.lastDx = dx;
        state.lastDy = dy;

        // 更新选择框位置
        selectionBox.style.left = state.skewBounds.minX + 'px';
        selectionBox.style.top = state.skewBounds.minY + 'px';
        selectionBox.style.width = (state.skewBounds.maxX - state.skewBounds.minX) + 'px';
        selectionBox.style.height = (state.skewBounds.maxY - state.skewBounds.minY) + 'px';

        positionSkewHandles();
        scheduleRender();
        return;
    }

    // 普通模式：选区缩放
    if (state.isResizing && state.activeRegionId !== null) {
        const region = state.regions.find(r => r.id === state.activeRegionId);
        if (!region) return;

        const dx = e.clientX - state.dragStart.x;
        const dy = e.clientY - state.dragStart.y;

        switch (state.resizeHandle) {
            case 'se':
                region.width = Math.max(50, state.regionStart.width + dx);
                region.height = Math.max(30, state.regionStart.height + dy);
                break;
            case 'sw':
                region.x = state.regionStart.x + dx;
                region.width = Math.max(50, state.regionStart.width - dx);
                region.height = Math.max(30, state.regionStart.height + dy);
                break;
            case 'ne':
                region.y = state.regionStart.y + dy;
                region.width = Math.max(50, state.regionStart.width + dx);
                region.height = Math.max(30, state.regionStart.height - dy);
                break;
            case 'nw':
                region.x = state.regionStart.x + dx;
                region.y = state.regionStart.y + dy;
                region.width = Math.max(50, state.regionStart.width - dx);
                region.height = Math.max(30, state.regionStart.height - dy);
                break;
        }

        updateSelectionBox(region);
        scheduleRender();
        return;
    }

    // 普通模式：选区拖动
    if (state.isDragging && state.activeRegionId !== null && !state.resizeHandle) {
        const region = state.regions.find(r => r.id === state.activeRegionId);
        if (!region) return;

        const dx = e.clientX - state.dragStart.x;
        const dy = e.clientY - state.dragStart.y;

        region.x = Math.max(0, Math.min(state.canvas.width - region.width, state.regionStart.x + dx));
        region.y = Math.max(0, Math.min(state.canvas.height - region.height, state.regionStart.y + dy));

        updateSelectionBox(region);
        scheduleRender();
    }
});

document.addEventListener('mouseup', () => {
    if (state.isResizing) {
        state.isResizing = false;
        state.resizeHandle = null;
    }
    if (state.isDragging) {
        state.isDragging = false;
        state.dragStart = { x: 0, y: 0 };
        state.canvasDragStart = { x: 0, y: 0 };
        state.skewDragStart = null;
        state.lastDx = 0;
        state.lastDy = 0;
    }
    if (state.renderScheduled) {
        state.renderScheduled = false;
        render();
    }
});

// ========================================
// 区域管理
// ========================================

function findRegionAt(x, y) {
    for (let i = state.regions.length - 1; i >= 0; i--) {
        const r = state.regions[i];
        if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height) {
            return r;
        }
    }
    return null;
}

function selectRegion(id) {
    state.activeRegionId = id;
    const region = state.regions.find(r => r.id === id);

    if (region) {
        updateSelectionBox(region);
        selectionBox.classList.add('visible');
        elements.textInput.value = region.text || '';
        updateTextInputPlaceholder();
        updateRegionInfo(region);
        if (elements.regionActions) {
            elements.regionActions.style.display = 'block';
        }
        setCanvasHint('双击选区进入编辑');

        // 更新排版控制面板显示当前区域的设置
        updateFontControls(region);

        // 更新旋转控制
        if (elements.regionRotation) {
            elements.regionRotation.value = region.rotation || 0;
        }
        if (elements.regionRotationValue) {
            elements.regionRotationValue.textContent = region.rotation || 0;
        }
        if (elements.regionRotationControl) {
            elements.regionRotationControl.style.display = 'block';
        }
    }
}

// 更新排版控制面板显示指定区域的设置
function updateFontControls(region) {
    // 更新字体选择
    if (region.fontFamily) {
        // 查找匹配的字体验证
        let found = false;
        for (let i = 0; i < elements.fontSelect.options.length; i++) {
            if (elements.fontSelect.options[i].text === region.fontFamily) {
                elements.fontSelect.selectedIndex = i;
                found = true;
                break;
            }
        }
        if (!found && region.fontFamily !== state.font.current) {
            // 如果当前区域的字体不在列表中，但与当前字体不同，需要特殊处理
            elements.fontSelect.selectedIndex = 0;
        }
    } else {
        elements.fontSelect.selectedIndex = 0;
    }

    // 更新字号
    elements.fontSize.value = region.fontSize;
    elements.fontSizeValue.textContent = region.fontSize;

    // 更新行距
    elements.lineHeight.value = region.lineHeight;
    elements.lineHeightValue.textContent = region.lineHeight.toFixed(1);

    // 更新字间距
    elements.letterSpacing.value = region.letterSpacing;
    elements.letterSpacingValue.textContent = region.letterSpacing;

    elements.alignChaosLeft.value = region.alignChaosLeft ?? state.effects.alignChaosLeft ?? 0;
    elements.alignChaosLeftValue.textContent = region.alignChaosLeft ?? state.effects.alignChaosLeft ?? 0;
    elements.charFloat.value = region.charFloat ?? state.effects.charFloat ?? 0;
    elements.charFloatValue.textContent = region.charFloat ?? state.effects.charFloat ?? 0;

    // 更新对齐按钮状态
    document.querySelectorAll('.align-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.align === region.align);
    });
}

function deselectRegion() {
    state.activeRegionId = null;
    resetToIdleCanvas();
    // 清空右侧文本框
    elements.textInput.value = '';
    updateTextInputPlaceholder();
}

function updateSelectionBox(region) {
    // canvas 坐标直接就是 region 的坐标，因为 selection-box 和 canvas 都在 canvas-wrapper 内
    selectionBox.style.left = region.x + 'px';
    selectionBox.style.top = region.y + 'px';
    selectionBox.style.width = region.width + 'px';
    selectionBox.style.height = region.height + 'px';
}

function updateRegionInfo(region) {
    elements.regionInfo.innerHTML = `
        <p>位置: (${Math.round(region.x)}, ${Math.round(region.y)})</p>
        <p>尺寸: ${Math.round(region.width)} x ${Math.round(region.height)}</p>
        <p>字符数: ${region.text ? region.text.length : 0}</p>
    `;
}

function onDeleteRegion() {
    if (state.activeRegionId === null) return;

    state.regions = state.regions.filter(r => r.id !== state.activeRegionId);
    deselectRegion();
    render();
    setStatus('区域已删除');
}

function onCompleteRegion() {
    if (state.activeRegionId === null) return;

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region && region.text) {
        setStatus('区域编辑完成');
    } else if (region) {
        setStatus('区域已创建，请在文本框中输入内容');
    }

    // 取消选中区域，但保留区域
    state.activeRegionId = null;
    selectionBox.classList.remove('visible');
    elements.regionActions.style.display = 'none';

    // 恢复画布提示
    setCanvasHint('双击选区进入编辑');
}

function generateId() {
    return Date.now() + Math.random().toString(36).substr(2, 9);
}

function getRegionReferenceParams() {
    if (state.activeRegionId !== null) {
        const activeRegion = state.regions.find(r => r.id === state.activeRegionId);
        if (activeRegion) return activeRegion;
    }

    if (state.regions.length > 0) {
        return state.regions[state.regions.length - 1];
    }

    return state.font;
}

function createRegionAt(x, y) {
    const defaultWidth = 400;
    const defaultHeight = 200;
    const refParams = getRegionReferenceParams();

    const region = {
        id: generateId(),
        x: Math.max(0, Math.min(canvas.width - defaultWidth, x - defaultWidth / 2)),
        y: Math.max(0, Math.min(canvas.height - defaultHeight, y - defaultHeight / 2)),
        width: defaultWidth,
        height: defaultHeight,
        text: '',
        fontFamily: refParams.fontFamily || state.font.current || '',
        fontSize: refParams.fontSize || state.font.size,
        lineHeight: refParams.lineHeight || state.font.lineHeight,
        letterSpacing: refParams.letterSpacing ?? state.font.letterSpacing,
        alignChaosLeft: refParams.alignChaosLeft ?? state.effects.alignChaosLeft,
        charFloat: refParams.charFloat ?? state.effects.charFloat,
        align: refParams.align || state.font.align,
        rotation: 0
    };

    state.regions.push(region);
    return region;
}

function ensureActiveRegionAtCenter() {
    const activeRegion = state.regions.find(r => r.id === state.activeRegionId);
    if (activeRegion) {
        return activeRegion;
    }

    const region = createRegionAt(canvas.width / 2, canvas.height / 2);
    selectRegion(region.id);
    return region;
}

// ========================================
// 字体管理
// ========================================

async function loadFontFile(file) {
    setStatus(`正在加载字体: ${file.name}...`);
    showLoading('加载字体中...');

    try {
        const fontName = file.name.replace(/\.(ttf|otf|woff|woff2|gfont)/i, '');
        const arrayBuffer = await file.arrayBuffer();

        // 检查是否是 .gfont 文件
        if (file.name.toLowerCase().endsWith('.gfont')) {
            const extractedFonts = await loadGfontFont(arrayBuffer, fontName);
            // 如果 .gfont 解析成功且返回字体，则添加
            if (extractedFonts && extractedFonts.length > 0) {
                for (const fontData of extractedFonts) {
                    state.font.loadedFonts.push(fontData);
                }
                updateFontSelect();
                const newIndex = state.font.loadedFonts.length - 1;
                elements.fontSelect.selectedIndex = newIndex + 1;
                state.font.current = fontName;
                updateFontPreview();
                render();
                setStatus(`字体 "${fontName}" 加载成功`);
                return;
            }
            // 如果 .gfont 解析失败，尝试作为标准字体文件加载
        }

        // 检查是否已存在同名字体，避免重复添加
        const existingFont = state.font.loadedFonts.find(f => f.name === fontName);
        if (existingFont) {
            setStatus(`字体 "${fontName}" 已存在，跳过添加`);
            hideLoading();
            return;
        }

        // 标准字体文件 - 使用 URL.createObjectURL 确保正确加载
        const fontUrl = URL.createObjectURL(file);
        const font = new FontFace(fontName, `url(${fontUrl})`);
        await font.load();
        document.fonts.add(font);

        state.font.loadedFonts.push({
            name: fontName,
            family: fontName,
            file: file
        });

        // 更新字体选择下拉框
        updateFontSelect();

        // 自动选中新加载的字体
        const newIndex = state.font.loadedFonts.length - 1;
        elements.fontSelect.selectedIndex = newIndex + 1; // +1 因为第一个选项是"选择字体..."
        state.font.current = fontName;
        updateFontPreview();
        render();

        setStatus(`字体 "${fontName}" 加载成功`);
        URL.revokeObjectURL(fontUrl);

    } catch (error) {
        console.error('字体加载失败:', error);
        setStatus(`字体加载失败: ${error.message}`);
    } finally {
        hideLoading();
    }
}

async function loadGfontFont(arrayBuffer, fontName) {
    // .gfont 文件实际上是 ZIP 压缩包
    const uint8Array = new Uint8Array(arrayBuffer);

    // 跳过前面的一些额外字节，尝试找到 ZIP 签名
    let startOffset = 0;
    for (let i = 0; i < Math.min(100, uint8Array.length - 4); i++) {
        if (uint8Array[i] === 0x50 && uint8Array[i+1] === 0x4B &&
            uint8Array[i+2] === 0x03 && uint8Array[i+3] === 0x04) {
            startOffset = i;
            break;
        }
    }

    // 提取 ZIP 数据
    const zipData = uint8Array.slice(startOffset);
    const zipBuffer = zipData.buffer.slice(startOffset);

    // 使用 JSZip 解析（如果可用）或手动解析
    try {
        // 简单检查是否有内嵌的标准字体
        const centralDirOffset = findZipCentralDirectory(zipData);

        if (centralDirOffset > 0) {
            // 尝试提取内嵌的 TTF/OTF 文件
            const extractedFonts = await extractFontsFromGfont(zipData);
            return extractedFonts;
        }

        // 如果找不到标准字体，使用降级方案
        console.warn('.gfont 格式解析不完全，使用降级渲染');
        return null;

    } catch (error) {
        console.error('gfont 解析错误:', error);
        return null;
    }
}

function findZipCentralDirectory(data) {
    // 查找 ZIP 中央目录结束标记
    for (let i = data.length - 22; i > 0; i--) {
        if (data[i] === 0x50 && data[i+1] === 0x4B && data[i+2] === 0x05 && data[i+3] === 0x06) {
            return i;
        }
    }
    return -1;
}

async function extractFontsFromGfont(zipData) {
    // .gfont 可能内嵌了标准字体文件，这里需要根据实际情况解析
    // 由于 .gfont 格式可能是手写字体特有的格式，
    // 我们会尝试找到其中的 TTF/OTF 数据

    // 这个实现需要根据实际的 .gfont 格式来调整
    // 目前先返回 null，让用户使用标准字体文件

    console.info('建议使用标准 TTF/OTF/WOFF 字体文件以获得最佳兼容性');
    return null;
}

function updateFontSelect() {
    elements.fontSelect.innerHTML = '<option value="">选择字体...</option>';

    // 获取已加载字体的家族名称集合
    const loadedFamilies = new Set(state.font.loadedFonts.map(f => f.family));

    state.font.loadedFonts.forEach((font, index) => {
        const option = document.createElement('option');
        option.value = index;
        option.textContent = font.name;
        option.style.fontFamily = font.family;
        elements.fontSelect.appendChild(option);
    });

    // 添加系统可用字体（排除已加载的字体，避免重复）
    if (document.fonts) {
        document.fonts.forEach(font => {
            if (font.status === 'loaded' && !loadedFamilies.has(font.family)) {
                const option = document.createElement('option');
                option.value = font.family;
                option.textContent = font.family;
                option.style.fontFamily = font.family;
                option.dataset.system = 'true';
                elements.fontSelect.appendChild(option);
            }
        });
    }

    elements.fontCount.textContent = `已加载字体: ${state.font.loadedFonts.length}`;
}

function onFontChange(e) {
    const value = e.target.value;
    let fontFamily = '';

    if (value === '') {
        fontFamily = '';
    } else if (value === 'system') {
        fontFamily = elements.fontSelect.options[elements.fontSelect.selectedIndex].textContent;
    } else {
        const font = state.font.loadedFonts[parseInt(value)];
        fontFamily = font ? font.family : '';
    }

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.fontFamily = fontFamily;
    } else {
        state.font.current = fontFamily;
    }

    updateFontPreview();
    render();
}

function updateFontPreview() {
    if (state.font.current) {
        elements.fontPreview.style.fontFamily = state.font.current;
        elements.fontPreview.textContent = '预览文字示例';
    } else {
        elements.fontPreview.style.fontFamily = 'inherit';
        elements.fontPreview.textContent = '请选择或上传字体';
    }
}

function showFontUploadDialog() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ttf,.otf,.woff,.woff2,.gfont';
    input.multiple = true;
    input.onchange = async (e) => {
        for (const file of e.target.files) {
            await loadFontFile(file);
        }
    };
    input.click();
}

// ========================================
// 背景管理
// ========================================

function onBackgroundClick(e) {
    const bgItem = e.target.closest('.bg-item');
    if (!bgItem) return;

    // 移除其他选中状态
    elements.backgroundGrid.querySelectorAll('.bg-item').forEach(item => {
        item.classList.remove('active');
    });

    bgItem.classList.add('active');
    const bgKey = bgItem.dataset.bg;
    state.canvas.background = bgKey;

    // 加载对应的背景图片
    loadBackgroundImage(bgKey).then(img => {
        if (img) {
            state.canvas.backgroundImage = img;
        }
        render();
    });

    setStatus(`已选择背景: ${bgItem.querySelector('span').textContent}`);
}

async function loadDefaultBackground() {
    return new Promise((resolve) => {
        const bgPath = './assets/backgrounds/背景.jpg';
        const img = new Image();
        img.onload = () => {
            state.canvas.defaultBackground = img;
            state.canvas.backgroundImage = img;
            state.canvas.background = 'custom';
            resolve();
        };
        img.onerror = () => {
            console.warn('无法加载默认背景图片');
            resolve();
        };
        img.src = bgPath;
    });
}

// 加载指定背景图片
async function loadBackgroundImage(bgKey) {
    const bgMap = {
        'custom': '背景.jpg',
        'custom2': '背景2.jpg',
        'custom3': '背景三.jpg'
    };
    const fileName = bgMap[bgKey];
    if (!fileName) return null;

    return new Promise((resolve) => {
        const bgPath = './assets/backgrounds/' + fileName;
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => {
            console.warn('无法加载背景图片:', bgPath);
            resolve(null);
        };
        img.src = bgPath;
    });
}

function drawBackground() {
    // 填充白色底
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 如果有自定义背景图片
    if (state.canvas.backgroundImage) {
        drawCustomBackground();
    }
}

function drawCustomBackground() {
    const img = state.canvas.backgroundImage;
    if (!img || !img.width || !img.height) return;

    // 使用 Math.max 确保图片覆盖整个画布（可能裁剪边缘）
    const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    const x = (canvas.width - w) / 2;
    const y = (canvas.height - h) / 2;

    ctx.drawImage(img, x, y, w, h);
}

// ========================================
// 排版控制
// ========================================

function onFontSizeChange(e) {
    const size = parseInt(e.target.value);
    elements.fontSizeValue.textContent = size;

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.fontSize = size;
    } else {
        state.font.size = size;
    }
    render();
}

function onLineHeightChange(e) {
    const lineHeight = parseFloat(e.target.value);
    elements.lineHeightValue.textContent = lineHeight.toFixed(1);

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.lineHeight = lineHeight;
    } else {
        state.font.lineHeight = lineHeight;
    }
    render();
}

function onLetterSpacingChange(e) {
    const letterSpacing = parseInt(e.target.value);
    elements.letterSpacingValue.textContent = letterSpacing;

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.letterSpacing = letterSpacing;
    } else {
        state.font.letterSpacing = letterSpacing;
    }
    render();
}

function onAlignChaosLeftChange(e) {
    const alignChaosLeft = parseInt(e.target.value);
    elements.alignChaosLeftValue.textContent = alignChaosLeft;

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.alignChaosLeft = alignChaosLeft;
    } else {
        state.effects.alignChaosLeft = alignChaosLeft;
    }
    render();
}

function onCharFloatChange(e) {
    const charFloat = parseInt(e.target.value);
    elements.charFloatValue.textContent = charFloat;

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.charFloat = charFloat;
    } else {
        state.effects.charFloat = charFloat;
    }
    render();
}

function onAlignClick(e) {
    elements.alignBtns.forEach(btn => btn.classList.remove('active'));
    e.target.classList.add('active');
    const align = e.target.dataset.align;

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.align = align;
    } else {
        state.font.align = align;
    }

    render();
}

// ========================================
// 效果增强
// ========================================

function onJitterChange(e) {
    state.effects.jitter = parseInt(e.target.value);
    elements.jitterValue.textContent = state.effects.jitter;
    render();
}

function onInkSpreadChange(e) {
    state.effects.inkSpread = parseInt(e.target.value);
    elements.inkSpreadValue.textContent = state.effects.inkSpread;
    render();
}

function onSmudgeChange(e) {
    state.effects.smudge = parseInt(e.target.value);
    elements.smudgeValue.textContent = state.effects.smudge;
    render();
}

function onRandomRotateChange(e) {
    state.effects.randomRotate = parseInt(e.target.value);
    elements.randomRotateValue.textContent = state.effects.randomRotate;
    render();
}

function onRegionRotationChange(e) {
    const rotation = parseInt(e.target.value);
    elements.regionRotationValue.textContent = rotation;

    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.rotation = rotation;
        render();
    }
}

// ========================================
// 文本渲染
// ========================================

function onTextInput(e) {
    const region = ensureActiveRegionAtCenter();
    if (region) {
        region.text = e.target.value;
        syncRegionHeightToText(region);
        updateRegionInfo(region);
        render();
    }
}

function onClearText() {
    elements.textInput.value = '';
    const region = state.regions.find(r => r.id === state.activeRegionId);
    if (region) {
        region.text = '';
        syncRegionHeightToText(region);
        updateRegionInfo(region);
        render();
    }
}

function onFileLoad(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        let text = event.target.result;

        // 尝试解码
        try {
            // 检查 BOM
            if (text.charCodeAt(0) === 0xFEFF) {
                text = text.substring(1);
            }
        } catch (err) {
            console.error('文件解码错误:', err);
        }

        elements.textInput.value = text;

        const region = ensureActiveRegionAtCenter();
        if (region) {
            region.text = text;
            syncRegionHeightToText(region);
            updateRegionInfo(region);
            render();
        }

        setStatus(`已加载文件: ${file.name}`);
    };
    reader.readAsText(file);

    // 清空 input 以允许重新选择同一文件
    e.target.value = '';
}

// 节流渲染：在动画帧内最多渲染一次
function scheduleRender() {
    if (state.renderScheduled) return;
    state.renderScheduled = true;
    requestAnimationFrame(() => {
        state.renderScheduled = false;
        render();
    });
}

// ========================================
// 斜切模式
// ========================================

function onToggleSkew() {
    if (state.skewMode) {
        // 已在斜切模式，退出（相当于取消）
        exitSkewMode(false);
    } else {
        enterSkewMode();
    }
}

function enterSkewMode() {
    // 计算所有文字区域的包围框
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    state.regions.forEach(r => {
        if (!r.text) return;
        minX = Math.min(minX, r.x);
        minY = Math.min(minY, r.y);
        maxX = Math.max(maxX, r.x + r.width);
        maxY = Math.max(maxY, r.y + r.height);
    });

    if (minX === Infinity) {
        setStatus('请先创建文本区域');
        return;
    }

    // 初始化四个角为文字区域的四角
    state.skewBounds = { minX, minY, maxX, maxY };
    state.skewCorners = [
        { x: minX, y: minY },      // TL
        { x: maxX, y: minY },      // TR
        { x: maxX, y: maxY },       // BR
        { x: minX, y: maxY }        // BL
    ];
    state.skewMode = true;

    // 让选择框覆盖文字区域，作为斜切手柄的容器
    selectionBox.style.left = minX + 'px';
    selectionBox.style.top = minY + 'px';
    selectionBox.style.width = (maxX - minX) + 'px';
    selectionBox.style.height = (maxY - minY) + 'px';
    selectionBox.style.display = 'block';
    selectionBox.classList.remove('visible');

    // 显示斜切控制栏
    elements.skewControls.style.display = 'flex';

    // 角手柄显示橙色（斜切模式）
    selectionHandles.forEach(h => {
        h.classList.add('skew');
        h.style.display = '';
    });
    // 定位手柄到文字区域四角
    positionSkewHandles();

    // 禁用左右面板
    elements.leftPanel.classList.add('panel-disabled');
    elements.rightPanel.classList.add('panel-disabled');

    // 更新提示
    setCanvasHint('拖动四角锚点调整斜切效果，或拖动选区移动位置');

    render();
}

function exitSkewMode(apply, skipRender = false) {
    state.skewMode = false;

    // 取消：清除斜切状态和样式
    if (!apply) {
        state.skewCorners = null;
        state.skewBounds = null;
    } else {
        state.skewCorners = null;
        state.skewBounds = null;
    }

    exitSkewUi();

    // 恢复提示
    if (state.activeRegionId !== null) {
        setCanvasHint('双击选区进入编辑');
    } else {
        setCanvasHint('直接点击画布创建文本区域');
    }

    if (!skipRender) {
        render();
    }
}

function onCompleteSkew() {
    if (state.skewCorners && state.skewBounds) {
        state.skewMode = true;

        const snapshotUrl = canvas.toDataURL();
        const skewedImage = new Image();

        skewedImage.onload = () => {
            state.canvas.renderedSnapshot = snapshotUrl;
            state.canvas.backgroundImage = skewedImage;
            state.skewMode = false;
            state.skewCorners = null;
            state.skewBounds = null;
            state.regions = [];
            state.activeRegionId = null;
            elements.textInput.value = '';
            updateTextInputPlaceholder();

            exitSkewUi();
            resetToIdleCanvas();
            render();
            setStatus('斜切效果已应用，可直接添加到批量队列');
        };

        skewedImage.onerror = () => {
            state.skewMode = false;
            setStatus('斜切结果加载失败，请重试');
            render();
        };

        skewedImage.src = snapshotUrl;
    }
}

function onCancelSkew() {
    exitSkewMode(false);
}

// 将四个手柄定位到 skewCorners 对应位置
function positionSkewHandles() {
    if (!state.skewCorners || !state.skewBounds) return;
    const handles = selectionHandles;
    // skewCorners 顺序: TL(0), TR(1), BR(2), BL(3)
    // 手柄 DOM 顺序: handles[0]=nw, handles[1]=ne, handles[2]=sw, handles[3]=se
    const cornerIndices = [0, 1, 3, 2]; // nw→TL, ne→TR, sw→BL, se→BR
    handles.forEach((h, i) => {
        const ci = cornerIndices[i];
        const corner = state.skewCorners[ci];
        // 清除所有定位属性，防止残留的 bottom/right 影响
        h.style.removeProperty('right');
        h.style.removeProperty('bottom');
        h.style.left = (corner.x - state.skewBounds.minX - 7) + 'px';
        h.style.top = (corner.y - state.skewBounds.minY - 7) + 'px';
    });
}

// 根据 skewCorners 计算仿射变换矩阵
// 使用三个角点 (TL, TR, BL) 计算，BR 的影响通过平均来近似
function computeSkewMatrix() {
    const [tl, tr, br, bl] = state.skewCorners;
    const { minX, minY, maxX, maxY } = state.skewBounds;
    const W = maxX - minX;
    const H = maxY - minY;

    // 使用 TL, TR, BL 三个点计算基础变换
    const a = (tr.x - tl.x) / W;
    const b = (tr.y - tl.y) / W;
    const c = (bl.x - tl.x) / H;
    const d = (bl.y - tl.y) / H;

    // 计算 BR 的理论位置（基于前三个点）
    const brExpected = {
        x: tl.x + (tr.x - tl.x) + (bl.x - tl.x),
        y: tl.y + (tr.y - tl.y) + (bl.y - tl.y)
    };

    // BR 的偏移量
    const brOffsetX = br.x - brExpected.x;
    const brOffsetY = br.y - brExpected.y;

    // 将 BR 的偏移分配到变换参数中（简单平均）
    const a2 = a + brOffsetX / W * 0.5;
    const c2 = c + brOffsetX / H * 0.5;
    const b2 = b + brOffsetY / W * 0.5;
    const d2 = d + brOffsetY / H * 0.5;

    const e = tl.x - a2 * minX - c2 * minY;
    const f = tl.y - b2 * minX - d2 * minY;

    return [a2, b2, c2, d2, e, f];
}

function hasRenderableRegions() {
    return state.regions.some(region => region.text && region.text.trim().length > 0);
}

function hasCurrentCanvasOutput() {
    return hasRenderableRegions() || !!state.canvas.renderedSnapshot;
}

function resetEditorAfterBatchAdd() {
    state.regions = [];
    state.activeRegionId = null;
    state.canvas.renderedSnapshot = null;
    elements.textInput.value = '';

    state.skewMode = false;
    state.skewCorners = null;
    state.skewBounds = null;
    exitSkewUi();
    resetToIdleCanvas();

    state.canvas.backgroundImage = state.canvas.defaultBackground;
    state.canvas.background = state.canvas.defaultBackground ? 'custom' : 'blank';
}

// ========================================
// 渲染
// ========================================

function render() {
    // 清除并重绘背景
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 斜切模式（拖动中）：只斜切内容，不斜切背景
    if (state.skewMode && state.skewCorners && state.skewBounds) {
        const [a, b, c, d, e, f] = computeSkewMatrix();
        drawBackground();
        ctx.save();
        ctx.transform(a, b, c, d, e, f);
        state.regions.forEach(region => {
            if (region.text) {
                renderTextInRegion(region);
            }
        });
        ctx.restore();
        // 斜切模式下隐藏选区
        selectionBox.classList.remove('visible');
        return;
    }

    drawBackground();

    // 渲染每个文本区域
    state.regions.forEach(region => {
        if (region.text) {
            renderTextInRegion(region);
        }
    });
}

// 获取可用的替代字体
function getAvailableFont(preferredFont) {
    if (!preferredFont) return '';

    // 检查 document.fonts 中是否有该字体
    if (document.fonts && document.fonts.forEach) {
        let fontLoaded = false;
        document.fonts.forEach(font => {
            // 比较时需要处理可能的引号问题
            const fontFamily = font.family.replace(/["']/g, '');
            const prefFamily = preferredFont.replace(/["']/g, '');
            if (fontFamily === prefFamily || font.fullName === prefFamily) {
                fontLoaded = true;
            }
        });
        if (fontLoaded) return preferredFont;
    }

    // 从已加载的字体列表中找替代
    if (state.font.loadedFonts && state.font.loadedFonts.length > 0) {
        // 检查是否是已加载的字体
        const found = state.font.loadedFonts.find(f => f.family === preferredFont);
        if (found) return preferredFont;

        // 没找到，返回已加载的第一个字体作为替代
        return state.font.loadedFonts[0].family;
    }

    return '';
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function getNormalizedEffect(value) {
    return clamp((value || 0) / 100, 0, 1);
}

function mix(a, b, t) {
    return a + (b - a) * t;
}

function createSeededRandom(seed) {
    let stateValue = seed >>> 0;
    return () => {
        stateValue = (stateValue * 1664525 + 1013904223) >>> 0;
        return stateValue / 0x100000000;
    };
}

function hashString(input) {
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function getEffectProfile(effects, fontSize) {
    const jitter = getNormalizedEffect(effects.jitter);
    const rotate = getNormalizedEffect(effects.randomRotate);
    const ink = getNormalizedEffect(effects.inkSpread);
    const smudge = getNormalizedEffect(effects.smudge);
    const alignChaosLeft = getNormalizedEffect(effects.alignChaosLeft);
    const charFloat = getNormalizedEffect(effects.charFloat);

    return {
        baselineAmplitude: fontSize * mix(0.003, 0.174, Math.pow(jitter, 1.75)),
        microJitterX: fontSize * mix(0.0015, 0.039, Math.pow(jitter, 2.1)),
        microJitterY: fontSize * mix(0.002, 0.066, Math.pow(jitter, 1.95)),
        spacingVariance: fontSize * mix(0.002, 0.084, Math.pow(jitter, 1.75)),
        wordWaveAmplitude: fontSize * mix(0.004, 0.09, Math.pow(jitter, 1.45)),
        rotationAmplitude: mix(0.015, 1.8, Math.pow(rotate, 1.75)),
        lineTiltAmplitude: mix(0.01, 0.52, Math.pow(rotate, 1.65)),
        lineIndentLeft: mix(0, 2.6, Math.pow(alignChaosLeft, 1.25)),
        charFloatAmplitude: fontSize * mix(0, 0.36, Math.pow(charFloat, 1.35)),
        inkShadowBlur: mix(0, fontSize * 0.24, Math.pow(ink, 1.95)),
        inkShadowOffset: mix(0, fontSize * 0.054, Math.pow(ink, 1.8)),
        correctionProbability: mix(0, 0.24, Math.pow(smudge, 1.45)),
        correctionOffsetX: fontSize * mix(0.22, 0.95, Math.pow(smudge, 1.3)),
        correctionOffsetY: fontSize * mix(0.04, 0.28, Math.pow(smudge, 1.2)),
        correctionStrokeAlpha: mix(0.08, 0.22, Math.pow(smudge, 1.3)),
        correctionStrokeWidth: mix(1.1, 3.4, Math.pow(smudge, 1.2)),
        correctionDustAlpha: mix(0.04, 0.14, Math.pow(smudge, 1.25))
    };
}

function getLineRhythm(profile, lineIndex, text, regionSeed) {
    const lineSeed = hashString(`${regionSeed}-line-${lineIndex}-${text}-${text.length}`);
    const rand = createSeededRandom(lineSeed);
    const accentPivot = rand();
    const leftRand = createSeededRandom(hashString(`${lineSeed}-indent-left`));
    const leftSkew = Math.max(leftRand(), leftRand(), leftRand());

    return {
        baselinePhase: rand() * Math.PI * 2,
        baselineFrequency: mix(0.45, 0.95, rand()),
        secondaryPhase: rand() * Math.PI * 2,
        wordWaveFrequency: mix(0.18, 0.38, rand()),
        lineTilt: (rand() - 0.5) * profile.lineTiltAmplitude,
        lineDriftX: (rand() - 0.5) * profile.spacingVariance * 0.75,
        lineDriftY: (rand() - 0.5) * profile.baselineAmplitude * 0.55,
        linePressure: mix(0.975, 1.025, rand()),
        leftIndentSpaces: leftSkew * profile.lineIndentLeft,
        widthCompressionRatio: mix(0.4, 1.1, rand()),
        accentPivot,
        accentStrength: mix(0.2, 1, rand()),
        accentWidth: mix(0.08, 0.22, rand())
    };
}

function getCharNaturalOffset(profile, lineRhythm, charIndex, charCount, seed) {
    const rand = createSeededRandom(seed);
    const progress = charCount <= 1 ? 0 : charIndex / (charCount - 1);
    const waveA = Math.sin(progress * Math.PI * 2 * lineRhythm.baselineFrequency + lineRhythm.baselinePhase);
    const waveB = Math.sin(progress * Math.PI * 3 * (lineRhythm.baselineFrequency + 0.12) + lineRhythm.secondaryPhase);
    const wordWave = Math.sin(progress * Math.PI * 2 * lineRhythm.wordWaveFrequency + lineRhythm.baselinePhase * 0.45);
    const curveMix = waveA * 0.78 + waveB * 0.22;
    const baselineOffset = curveMix * profile.baselineAmplitude + wordWave * profile.wordWaveAmplitude + lineRhythm.lineDriftY;
    const floatChooser = rand();
    let floatOffset = 0;
    if (floatChooser > 0.18) {
        const floatDirection = rand() > 0.5 ? 1 : -1;
        const floatMagnitude = profile.charFloatAmplitude * Math.pow(rand(), 0.58) * mix(0.45, 1.15, rand());
        floatOffset = floatDirection * floatMagnitude;
    }
    const microX = Math.sin(progress * Math.PI * 2.1 + lineRhythm.secondaryPhase) * profile.microJitterX * 0.42 + (rand() - 0.5) * profile.microJitterX * 0.38;
    const microY = (rand() - 0.5) * profile.microJitterY * 0.2 + (rand() - 0.5) * profile.charFloatAmplitude * 0.1;
    const distanceToAccent = Math.abs(progress - lineRhythm.accentPivot);
    const accentFalloff = Math.max(0, 1 - distanceToAccent / lineRhythm.accentWidth);
    const accentRotation = accentFalloff * accentFalloff * profile.rotationAmplitude * mix(0.7, 1.4, lineRhythm.accentStrength) * (rand() > 0.5 ? 1 : -1);
    const localRotation = curveMix * profile.rotationAmplitude * 0.45 + wordWave * profile.rotationAmplitude * 0.12 + (rand() - 0.5) * profile.rotationAmplitude * 0.18 + lineRhythm.lineTilt;
    const rotation = localRotation + accentRotation;
    const spacing = wordWave * profile.spacingVariance * 0.52 + Math.sin(progress * Math.PI * 1.2 + lineRhythm.secondaryPhase * 0.6) * profile.spacingVariance * 0.22 + (rand() - 0.5) * profile.spacingVariance * 0.18 + lineRhythm.lineDriftX * 0.12;

    return {
        offsetX: microX,
        offsetY: baselineOffset + floatOffset + microY,
        rotation,
        spacing,
        pressure: lineRhythm.linePressure + (rand() - 0.5) * 0.012,
        accentFalloff
    };
}

function shouldApplyCorrection(profile, charIndex, lineIndex, seed, char) {
    if (!char.trim() || profile.correctionProbability <= 0) return false;
    const rand = createSeededRandom(seed + charIndex * 31 + lineIndex * 131);
    const localBoost = 0.82 + rand() * 0.5;
    return rand() < Math.min(0.42, profile.correctionProbability * localBoost);
}

function drawInkEffect(context, profile) {
    if (profile.inkShadowBlur <= 0) return;
    context.shadowColor = 'rgba(20, 20, 20, 0.22)';
    context.shadowBlur = profile.inkShadowBlur;
    context.shadowOffsetX = profile.inkShadowOffset;
    context.shadowOffsetY = profile.inkShadowOffset * 0.65;
}

function resetInkEffect(context) {
    context.shadowColor = 'transparent';
    context.shadowBlur = 0;
    context.shadowOffsetX = 0;
    context.shadowOffsetY = 0;
}

function drawIncorrectChar(context, effectProfile, drawX, drawY, char, charWidth, fontSize, naturalOffset, correctionTexture) {
    const shrinkX = 0.78 + Math.min(0.12, naturalOffset.accentFalloff * 0.1);
    const shrinkY = 0.82 + Math.min(0.1, naturalOffset.accentFalloff * 0.08);
    const centerX = drawX + charWidth / 2;
    const centerY = drawY + fontSize / 2;

    context.save();
    context.translate(centerX, centerY);
    context.rotate(naturalOffset.rotation * 1.25);
    context.scale(shrinkX, shrinkY);
    context.translate(-centerX, -centerY);
    context.globalAlpha = 0.58;
    drawInkEffect(context, effectProfile);
    context.fillText(char, drawX - charWidth * 0.1, drawY + fontSize * 0.06);
    resetInkEffect(context);

    context.globalCompositeOperation = 'destination-out';
    context.beginPath();
    context.ellipse(
        drawX + charWidth * 0.62,
        drawY + fontSize * 0.48,
        charWidth * 0.2,
        fontSize * 0.18,
        naturalOffset.rotation * 0.6,
        0,
        Math.PI * 2
    );
    context.fill();
    context.restore();

    if (correctionTexture) {
        drawCorrectionTexture(context, correctionTexture, drawX, drawY, charWidth, fontSize, naturalOffset.rotation);
    }
}

function drawCorrectionTexture(context, texture, drawX, drawY, charWidth, fontSize, rotation) {
    const textureWidth = Math.max(charWidth * 1.75, fontSize * 1.3);
    const textureHeight = Math.max(fontSize * 0.78, 10);
    const centerX = drawX + charWidth * 0.5;
    const centerY = drawY + fontSize * 0.52;

    context.save();
    context.translate(centerX, centerY);
    context.rotate(rotation * 0.55);
    context.globalAlpha = 0.8;
    context.drawImage(texture, -textureWidth / 2, -textureHeight / 2, textureWidth, textureHeight);
    context.restore();
}

function drawCorrectionMark(context, profile, correction) {
    const { x, y, charWidth, fontSize, tilt, seed } = correction;
    const rand = createSeededRandom(seed);
    const strokeAngle = tilt * 0.4 + (rand() - 0.5) * 0.12;
    const strokeLength = charWidth * mix(1.05, 1.35, rand());
    const startX = x - charWidth * mix(0.08, 0.18, rand());
    const startY = y + fontSize * mix(0.46, 0.62, rand());
    const dragY = (rand() - 0.5) * fontSize * 0.09;

    context.save();
    context.strokeStyle = `rgba(28, 28, 28, ${Math.min(0.32, profile.correctionStrokeAlpha + 0.05)})`;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = profile.correctionStrokeWidth * mix(1.05, 1.35, rand());

    context.beginPath();
    context.moveTo(startX, startY);
    context.quadraticCurveTo(
        startX + strokeLength * 0.52,
        startY + dragY,
        startX + strokeLength,
        startY + Math.tan(strokeAngle) * strokeLength * 0.18
    );
    context.stroke();

    const scratchCount = 1 + Math.floor(rand() * 2);
    for (let i = 0; i < scratchCount; i++) {
        const scratchStartX = x + charWidth * mix(0.02, 0.24, rand());
        const scratchY = y + fontSize * mix(0.36, 0.7, rand());
        const scratchLength = charWidth * mix(0.18, 0.42, rand());
        context.globalAlpha = 0.08 + rand() * 0.08;
        context.beginPath();
        context.moveTo(scratchStartX, scratchY);
        context.lineTo(scratchStartX + scratchLength, scratchY + (rand() - 0.5) * fontSize * 0.05);
        context.stroke();
    }

    context.restore();
    return true;
}

function drawCorrectedChar(context, profile, correction, effectProfile, lineRhythm, charIndex) {
    const rand = createSeededRandom(correction.seed + 911);
    const gapUnit = correction.spaceWidth || correction.charWidth;
    const rewriteOffsetX = gapUnit * mix(1.05, 1.45, rand()) + correction.charWidth * mix(0.08, 0.22, rand());
    const rewriteOffsetY = (rand() - 0.5) * profile.correctionOffsetY - correction.fontSize * mix(0.05, 0.12, rand());
    const rewriteRotation = correction.tilt * 0.12 + (rand() - 0.5) * effectProfile.rotationAmplitude * 0.42;
    const rewriteJitter = getCharNaturalOffset(effectProfile, lineRhythm, charIndex, Math.max(charIndex + 3, 4), correction.seed + 177);
    const rewriteX = correction.x + rewriteOffsetX + rewriteJitter.offsetX * 0.08;
    const maxX = correction.regionRightBoundary - correction.charWidth * 0.15;

    if (rewriteX + correction.charWidth > maxX) {
        return;
    }

    context.save();
    context.font = `${correction.fontSize}px "${correction.fontFamily}"`;
    context.fillStyle = '#1a1a1a';
    drawInkEffect(context, effectProfile);

    const x = rewriteX;
    const y = correction.y + rewriteOffsetY + rewriteJitter.offsetY * 0.06;
    const centerX = x + correction.charWidth / 2;
    const centerY = y + correction.fontSize / 2;

    context.translate(centerX, centerY);
    context.rotate(rewriteRotation);
    context.translate(-centerX, -centerY);
    context.globalAlpha = 0.96;
    context.fillText(correction.char, x, y);
    resetInkEffect(context);
    context.restore();
}

function renderTextInRegion(region) {
    ctx.save();

    // 应用区域整体的旋转（以区域中心为旋转中心）
    if (region.rotation && region.rotation !== 0) {
        const centerX = region.x + region.width / 2;
        const centerY = region.y + region.height / 2;
        ctx.translate(centerX, centerY);
        ctx.rotate(region.rotation * Math.PI / 180);
        ctx.translate(-centerX, -centerY);
    }

    // 设置裁剪区域
    ctx.beginPath();
    ctx.rect(region.x, region.y, region.width, region.height);
    ctx.clip();

    // 设置字体（使用区域的字体设置，如果不可用则用已加载的手写字体替代）
    const preferredFont = region.fontFamily || state.font.current;
    const fontFamily = getAvailableFont(preferredFont) || 'serif';
    const fontSize = region.fontSize || state.font.size;
    const align = region.align || state.font.align;
    const lineHeight = region.lineHeight || state.font.lineHeight;
    const effectProfile = getEffectProfile({
        ...state.effects,
        alignChaosLeft: region.alignChaosLeft ?? state.effects.alignChaosLeft,
        charFloat: region.charFloat ?? state.effects.charFloat
    }, fontSize);
    const regionSeed = hashString(`${region.id || 'region'}-${region.text}-${fontFamily}-${fontSize}`);

    ctx.font = `${fontSize}px "${fontFamily}"`;
    ctx.textAlign = (align === 'default') ? 'left' : align;
    ctx.textBaseline = 'top';

    const lines = layoutText(region);
    const corrections = [];

    lines.forEach((line, lineIndex) => {
        const baseY = region.y + 10 + lineIndex * fontSize * lineHeight;
        const lineRhythm = getLineRhythm(effectProfile, lineIndex, line.text, regionSeed);

        let lineWidth = 0;
        const charWidths = [];
        for (let i = 0; i < line.text.length; i++) {
            const cw = ctx.measureText(line.text[i]).width;
            charWidths.push(cw);
            lineWidth += cw;
            if (i > 0) {
                lineWidth += charWidths[i - 1] * (region.letterSpacing ?? state.font.letterSpacing) * 0.01;
            }
        }

        const leftBoundary = region.x + 10;
        const rightBoundary = region.x + region.width - 10;
        const indentUnit = Math.max(ctx.measureText(' ').width, fontSize * 0.36);
        const leftIndent = lineRhythm.leftIndentSpaces * indentUnit;
        const effectiveLeftBoundary = leftBoundary + leftIndent;
        const effectiveRightBoundary = rightBoundary;
        const lineAvailableWidth = Math.max(fontSize, effectiveRightBoundary - effectiveLeftBoundary);
        const compressedLineWidth = Math.min(lineWidth, lineAvailableWidth);
        let currentX;

        if (align === 'default') {
            currentX = effectiveLeftBoundary;
        } else if (align === 'center') {
            currentX = effectiveLeftBoundary + (lineAvailableWidth - compressedLineWidth) / 2;
        } else if (align === 'right') {
            currentX = effectiveRightBoundary - compressedLineWidth;
        } else {
            currentX = effectiveLeftBoundary;
        }

        currentX = clamp(currentX, effectiveLeftBoundary, Math.max(effectiveLeftBoundary, effectiveRightBoundary - compressedLineWidth));

        ctx.textAlign = 'left';

        let prevCharWidth = 0;
        let lineCorrections = 0;
        const maxCorrectionsThisLine = Math.max(2, Math.ceil(line.text.replace(/\s+/g, '').length * (0.08 + getNormalizedEffect(state.effects.smudge) * 0.2)));
        for (let charIndex = 0; charIndex < line.text.length; charIndex++) {
            const char = line.text[charIndex];
            const naturalSeed = regionSeed + lineIndex * 4099 + charIndex * 131;
            const naturalOffset = getCharNaturalOffset(effectProfile, lineRhythm, charIndex, line.text.length, naturalSeed);

            let currentFontFamily = fontFamily;
            if (Object.keys(state.font.fontCharMaps).length > 0) {
                const charMap = state.font.fontCharMaps[fontFamily];
                if (charMap && !charMap.has(char)) {
                    const fallbackFont = findFontWithChar(char);
                    if (fallbackFont) {
                        currentFontFamily = fallbackFont;
                    }
                }
            }

            ctx.save();
            ctx.font = `${fontSize}px "${currentFontFamily}"`;

            const charWidth = ctx.measureText(char).width;
            const drawX = currentX + naturalOffset.offsetX;
            const drawY = baseY + naturalOffset.offsetY;
            const nextBaseX = currentX + charWidth + prevCharWidth * (region.letterSpacing ?? state.font.letterSpacing) * 0.01 + naturalOffset.spacing;
            const charCenterX = drawX + charWidth / 2;
            const charCenterY = drawY + fontSize / 2;

            ctx.translate(charCenterX, charCenterY);
            ctx.rotate(naturalOffset.rotation);
            ctx.translate(-charCenterX, -charCenterY);
            drawInkEffect(ctx, effectProfile);

            const shouldCorrect = lineCorrections < maxCorrectionsThisLine && shouldApplyCorrection(effectProfile, charIndex, lineIndex, naturalSeed, char);
            const correctionTexture = shouldCorrect && state.smudgeImages.length > 0
                ? state.smudgeImages[Math.floor(createSeededRandom(naturalSeed + 57)() * state.smudgeImages.length)]
                : null;
            ctx.fillStyle = '#1a1a1a';
            if (shouldCorrect) {
                drawIncorrectChar(ctx, effectProfile, drawX, drawY, char, charWidth, fontSize, naturalOffset, correctionTexture);
            } else {
                ctx.fillText(char, drawX, drawY);
            }
            resetInkEffect(ctx);
            ctx.restore();

            if (shouldCorrect) {
                const correction = {
                    char,
                    x: drawX,
                    y: drawY,
                    charWidth,
                    fontSize,
                    fontFamily: currentFontFamily,
                    tilt: naturalOffset.rotation,
                    seed: naturalSeed + 17,
                    regionRightBoundary: rightBoundary,
                    spaceWidth: Math.max(charWidth, ctx.measureText(' ').width * 2)
                };
                const shouldRewrite = drawCorrectionMark(ctx, effectProfile, correction);
                if (shouldRewrite) {
                    corrections.push({ ...correction, lineIndex, charIndex, lineRhythm });
                }
                lineCorrections++;
            }

            const letterSpacingPx = prevCharWidth * (region.letterSpacing ?? state.font.letterSpacing) * 0.01;
            currentX += charWidth + letterSpacingPx + naturalOffset.spacing;
            prevCharWidth = charWidth;
        }
    });

    corrections.forEach(correction => {
        drawCorrectedChar(ctx, effectProfile, correction, effectProfile, correction.lineRhythm, correction.charIndex);
    });

    ctx.restore();
}

function layoutText(region) {
    const lines = [];
    const paragraphs = region.text.split('\n');
    const letterSpacing = (region.letterSpacing ?? state.font.letterSpacing) * 0.01;
    const maxWidth = region.width - 20;

    let currentLine = '';
    let currentLineWidth = 0;

    paragraphs.forEach((paragraph, pIndex) => {
        if (!paragraph.trim()) {
            if (currentLine) {
                lines.push({ text: currentLine });
                currentLine = '';
                currentLineWidth = 0;
            }
            lines.push({ text: '' });
            return;
        }

        // 将段落分割成字符
        const chars = paragraph.split('');

        chars.forEach(char => {
            let charWidth = ctx.measureText(char).width;
            // CJK 全角符号（如 【 】 （ ）等）和中文常见字符，
            // 如果 measureText 返回宽度过小（字体缺少该字形），使用字号作为最小宽度
            const code = char.codePointAt(0);
            const isCJK = (code >= 0x3000 && code <= 0x9FFF) ||    // CJK 符号/汉字
                          (code >= 0xFF00 && code <= 0xFFEF);       // 全角 ASCII
            if (isCJK && charWidth < fontSize * 0.5) {
                charWidth = fontSize;
            }

            if (currentLine === '') {
                // 行的第一个字符，直接添加
                currentLine = char;
                currentLineWidth = charWidth;
            } else {
                // 后续字符，需要计算字间距
                const lastCharWidth = ctx.measureText(currentLine.slice(-1)).width;
                const charWithSpacing = charWidth + lastCharWidth * letterSpacing;
                const testLineWidth = currentLineWidth + charWithSpacing;

                if (testLineWidth > maxWidth) {
                    // 超过宽度，换行
                    lines.push({ text: currentLine });
                    currentLine = char;
                    currentLineWidth = charWidth;
                } else {
                    currentLine += char;
                    currentLineWidth = testLineWidth;
                }
            }
        });

        if (currentLine) {
            lines.push({ text: currentLine });
            currentLine = '';
            currentLineWidth = 0;
        }
    });

    if (currentLine) {
        lines.push({ text: currentLine });
    }

    return lines;
}

// 自动调整选区高度以容纳所有文字
function autoExpandRegionHeight(region, lines, fontSize, lineHeight) {
    if (!region) return;

    const lineCount = Math.max(lines?.length || 0, 1);
    const requiredHeight = 10 + lineCount * fontSize * lineHeight + fontSize * 0.3 + 10;
    const maxHeight = state.canvas.height - region.y - 10;
    region.height = Math.min(requiredHeight, maxHeight);
    updateSelectionBox(region);
}

function syncRegionHeightToText(region) {
    if (!region || !ctx) return;

    const fontSize = region.fontSize || state.font.size;
    const fontFamily = region.fontFamily || state.font.current || 'sans-serif';
    const lineHeight = region.lineHeight || state.font.lineHeight;

    ctx.save();
    ctx.font = `${fontSize}px "${fontFamily}"`;
    const lines = layoutText(region);
    ctx.restore();

    autoExpandRegionHeight(region, lines, fontSize, lineHeight);
}


// ========================================
// 批量处理
// ========================================

function onAddToBatch() {
    if (!hasCurrentCanvasOutput() && !state.skewMode) {
        setStatus('请先创建文本区域或完成斜切');
        return;
    }

    const batchItem = buildBatchItem();

    state.batchQueue.push(batchItem);
    updateBatchList();

    resetEditorAfterBatchAdd();
    render();

    setStatus('已添加到批量队列，当前队列: ' + state.batchQueue.length + ' 个任务');
}

function updateBatchList() {
    if (state.batchQueue.length === 0) {
        elements.batchList.innerHTML = '<p class="batch-empty">暂无批量任务</p>';
        elements.btnProcessBatch.style.display = 'none';
        return;
    }

    elements.batchList.innerHTML = state.batchQueue.map((item, index) => `
        <div class="batch-item">
            <span>任务 ${index + 1} (${item.regions.length}个区域)</span>
            <span class="remove-btn" data-id="${item.id}">✕</span>
        </div>
    `).join('');

    elements.btnProcessBatch.style.display = 'block';

    // 绑定删除事件
    elements.batchList.querySelectorAll('.remove-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = e.target.dataset.id;
            state.batchQueue = state.batchQueue.filter(item => item.id !== id);
            updateBatchList();
        });
    });
}

async function onProcessBatch() {
    // 如果当前画布有内容，自动添加到批量队列
    if (hasCurrentCanvasOutput()) {
        const batchItem = buildBatchItem();
        state.batchQueue.push(batchItem);

        resetEditorAfterBatchAdd();
        render();
    }

    if (state.batchQueue.length === 0) {
        setStatus('请先创建文本区域');
        return;
    }

    showLoading('正在批量导出...');
    setStatus(`批量导出中... (输出尺寸: ${canvas.width * state.export.scale} x ${canvas.height * state.export.scale} 像素)`);

    const originalRegions = [...state.regions];
    const originalFont = { ...state.font };
    const originalEffects = { ...state.effects };
    const originalBackground = state.canvas.background;
    const originalBackgroundImage = state.canvas.backgroundImage;

    try {
        for (let i = 0; i < state.batchQueue.length; i++) {
            const batch = state.batchQueue[i];
            setStatus(`正在导出 ${i + 1}/${state.batchQueue.length}... (${canvas.width * state.export.scale}x${canvas.height * state.export.scale})`);
            elements.loadingText.textContent = `正在导出 ${i + 1}/${state.batchQueue.length}...`;

            // 恢复状态
            state.regions = JSON.parse(JSON.stringify(batch.regions));
            state.font = { ...batch.font };
            state.effects = { ...batch.effects };
            state.canvas.background = batch.background;

            if (batch.backgroundImage) {
                const img = new Image();
                await new Promise((resolve, reject) => {
                    img.onload = resolve;
                    img.onerror = reject;
                    img.src = batch.backgroundImage;
                });
                state.canvas.backgroundImage = img;
            } else {
                state.canvas.backgroundImage = null;
            }

            elements.textInput.value = batch.textInput || '';

            render();

            // 等待一小段时间确保渲染完成
            await new Promise(resolve => setTimeout(resolve, 100));

            // 导出当前帧
            await exportCurrentCanvas(`batch_${i + 1}`);
        }

        setStatus(`批量导出完成！共 ${state.batchQueue.length} 个文件`);
        state.batchQueue = [];
        updateBatchList();

    } catch (error) {
        console.error('批量导出失败:', error);
        setStatus('批量导出失败');
    } finally {
        // 恢复原始状态
        state.regions = originalRegions;
        state.font = originalFont;
        state.effects = originalEffects;
        state.canvas.background = originalBackground;
        state.canvas.backgroundImage = originalBackgroundImage;
        render();
        hideLoading();
    }
}

// ========================================
// 导出功能
// ========================================

function showExportModal() {
    elements.exportModal.style.display = 'flex';
}

function hideExportModal() {
    elements.exportModal.style.display = 'none';
}

function onConfirmExport() {
    // 保存导出设置
    state.export.format = elements.exportFormat.value;
    state.export.quality = parseInt(elements.exportQuality.value) / 100;
    state.export.scale = parseInt(elements.exportScale.value);
    hideExportModal();
    setStatus(`已保存导出设置: 质量${Math.round(state.export.quality * 100)}%, 缩放${state.export.scale}倍`);
}

async function onExport() {
    // 如果有批量任务，执行批量导出
    if (state.batchQueue.length > 0) {
        await onProcessBatch();
        return;
    }

    // 检查是否有内容可导出
    const hasContent = state.regions.length > 0 && state.regions.some(r => r.text && r.text.trim().length > 0);
    if (!hasContent) {
        setStatus('请先创建文本区域并输入内容后再导出');
        return;
    }

    setStatus(`正在导出 ${canvas.width * state.export.scale} x ${canvas.height * state.export.scale} 像素...`);
    showLoading('正在导出...');

    try {
        // 先渲染画布，确保最新内容被绘制
        render();
        await exportCurrentCanvas('RealHand_' + Date.now());
        setStatus('导出成功！');
    } catch (error) {
        console.error('导出失败:', error);
        setStatus('导出失败');
    } finally {
        hideLoading();
    }
}

async function exportCurrentCanvas(filename) {
    return new Promise((resolve, reject) => {
        try {
            const format = state.export.format;
            const quality = state.export.quality;
            const scale = state.export.scale;

            // 创建临时画布
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = canvas.width * scale;
            tempCanvas.height = canvas.height * scale;
            const tempCtx = tempCanvas.getContext('2d');

            // 缩放渲染
            tempCtx.scale(scale, scale);
            tempCtx.drawImage(canvas, 0, 0);

            // 导出
            const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
            const dataUrl = tempCanvas.toDataURL(mimeType, quality);

            // 下载
            const link = document.createElement('a');
            link.download = `${filename}.${format}`;
            link.href = dataUrl;
            link.click();

            resolve();
        } catch (error) {
            reject(error);
        }
    });
}

// ========================================
// 加载指示器
// ========================================

function showLoading(text = '处理中...') {
    elements.loadingText.textContent = text;
    elements.loadingOverlay.style.display = 'flex';
}

function hideLoading() {
    elements.loadingOverlay.style.display = 'none';
}

// ========================================
// 状态更新
// ========================================

function setStatus(text) {
    elements.statusText.textContent = text;
}

// ========================================
// 字体字符检测
// ========================================

// 隐藏的检测画布
let detectCanvas, detectCtx;

// 初始化检测画布
function initDetectCanvas() {
    detectCanvas = document.createElement('canvas');
    detectCanvas.width = 100;
    detectCanvas.height = 100;
    detectCtx = detectCanvas.getContext('2d');
}

// 检测字符是否在指定字体中存在
function charExistsInFont(char, fontFamily, fontSize = 48) {
    if (!detectCtx) initDetectCanvas();

    const testChar = char || ' ';
    const baseline = fontSize * 0.8;

    // 用被测字体绘制
    detectCtx.clearRect(0, 0, detectCanvas.width, detectCanvas.height);
    detectCtx.font = `${fontSize}px "${fontFamily}"`;
    detectCtx.textBaseline = 'alphabetic';
    detectCtx.fillStyle = '#000';
    detectCtx.fillText(testChar, 10, baseline);
    const data1 = detectCtx.getImageData(0, 0, detectCanvas.width, detectCanvas.height).data;

    // 用标准字体绘制作为对比
    detectCtx.clearRect(0, 0, detectCanvas.width, detectCanvas.height);
    detectCtx.font = `${fontSize}px sans-serif`;
    detectCtx.fillStyle = '#000';
    detectCtx.fillText(testChar, 10, baseline);
    const data2 = detectCtx.getImageData(0, 0, detectCanvas.width, detectCanvas.height).data;

    // 对比像素：如果渲染结果完全相同，说明被测字体没有这个字
    for (let i = 0; i < data1.length; i++) {
        if (data1[i] !== data2[i]) return true;
    }
    return false;
}

// 常用汉字列表（1000个常用字，覆盖大部分日常使用）
const COMMON_CHARS = '的一是不了在人有我他这个们中来上大为和国地到以说时要就出会可也你对生能而子那得于着下自之年过发后作里用道行所然家种事成方多经么去法学如都同现当没动面起看定天分还进好小部其些主样理心她本前开但因只么后所老给世位次度门任常先海通教儿原东声提站立斤孩装广即母药坛丝母曲框幅电系当点都像把机织况品哪服兵酸额船摆胡骑聪粘厨窗汇处分红池丹笔峰班厅勇卫杯脏鸭彩叠棋酒郎潜戴辆氧淡尖祸模式的撒币舞播丹阳柯贷贝金额卧铺饰畏仇隙滨鳞舔虎歧凤切搞拜躲滴哄欣沈沈泼焰纹庙炉沁辙听嗜好车购卧铺舍跃拌醒肥拟妹砍梁蛇瞒骗士卵堡店喷脉煤瓦抱框攀郭丁潭姬眠笑弄影瞳龙超帘翔耿车间罗响顾慕诚毁陪绸督歇惨邓郁撑熟冲猜扶洞抑聘躺锋壳豌盗庙塔铃泳糟潘桃绣樊嗓晨硅裤硅祥析朴腕熄谣贪贸账旱耐撒账扣协析昂绵讽昆页码译夕饵枚飘甜贴败仗剑疮糕躺甲铺叠忘黎躺枚桑卷锐摊泊贯艇豌稀戚抑撑挖苦舱郎徽绩碧飘甜贴败剑卷锐贯舱稀桑扁潜冒稀稀析泛析泛贯绩昂碧舰豌摇贯冒黎卧铺摊卷稀密轨稀卷贯稀扁潜密轨卷';

// 为每种字体建立字符映射表
async function buildFontCharMaps() {
    setStatus('正在检测字体字符...');
    console.log('开始建立字体字符映射表...');

    for (const font of state.font.loadedFonts) {
        const charSet = new Set();
        const testChars = COMMON_CHARS.split('');

        for (const char of testChars) {
            if (charExistsInFont(char, font.family)) {
                charSet.add(char);
            }
        }

        state.font.fontCharMaps[font.family] = charSet;
        console.log(`字体 ${font.name} 检测完成，包含 ${charSet.size} 个常用字`);
    }

    console.log('字体字符映射表建立完成:', state.font.fontCharMaps);
    setStatus(`字体字符检测完成`);
}

// 检测单个字符是否存在于任何已加载的手写字体中
function charExistsInAnyHandwritingFont(char) {
    if (!state.font.loadedFonts || state.font.loadedFonts.length === 0) return false;

    for (const font of state.font.loadedFonts) {
        if (state.font.fontCharMaps[font.family] && state.font.fontCharMaps[font.family].has(char)) {
            return true;
        }
    }
    return false;
}

// 查找包含指定字符的字体
function findFontWithChar(char) {
    if (!state.font.loadedFonts || state.font.loadedFonts.length === 0) return null;

    for (const font of state.font.loadedFonts) {
        if (state.font.fontCharMaps[font.family] && state.font.fontCharMaps[font.family].has(char)) {
            return font.family;
        }
    }
    return null;
}

// ========================================
// 公开 API（供外部扩展）
// ========================================

window.RealHandWriter = {
    getState: () => state,
    getCanvas: () => canvas,
    getCtx: () => ctx,
    render: render,
    loadFont: loadFontFile,
    setStatus: setStatus
};
