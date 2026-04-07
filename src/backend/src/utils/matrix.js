/**
 * 矩阵运算工具
 * 用于透视变换计算
 */

/**
 * 2D仿射变换矩阵
 * [a, b, c, d, e, f] 表示:
 * x' = a*x + c*y + e
 * y' = b*x + d*y + f
 */

/**
 * 创建单位矩阵
 */
function identity() {
    return [1, 0, 0, 1, 0, 0];
}

/**
 * 创建平移矩阵
 * @param {number} tx - X方向平移
 * @param {number} ty - Y方向平移
 */
function translation(tx, ty) {
    return [1, 0, 0, 1, tx, ty];
}

/**
 * 创建缩放矩阵
 * @param {number} sx - X方向缩放
 * @param {number} sy - Y方向缩放
 */
function scaling(sx, sy) {
    return [sx, 0, 0, sy, 0, 0];
}

/**
 * 创建旋转矩阵
 * @param {number} angle - 旋转角度（弧度）
 */
function rotation(angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [cos, sin, -sin, cos, 0, 0];
}

/**
 * 矩阵乘法
 * @param {number[]} a - 矩阵A
 * @param {number[]} b - 矩阵B
 */
function multiply(a, b) {
    return [
        a[0] * b[0] + a[2] * b[1],
        a[1] * b[0] + a[3] * b[1],
        a[0] * b[2] + a[2] * b[3],
        a[1] * b[2] + a[3] * b[3],
        a[0] * b[4] + a[2] * b[5] + a[4],
        a[1] * b[4] + a[3] * b[5] + a[5]
    ];
}

/**
 * 计算透视变换矩阵
 * 根据四个角点计算透视变换矩阵
 *
 * @param {Array} corners - 四个角点 [{x, y}, {x, y}, {x, y}, {x, y}] 上左、上右、下右、下左
 * @param {number} width - 原始宽度
 * @param {number} height - 原始高度
 */
function computePerspectiveMatrix(corners, width, height) {
    // 源点（原始矩形四角）
    const src = [
        [0, 0],           // TL
        [width, 0],       // TR
        [width, height],  // BR
        [0, height]       // BL
    ];

    // 目标点
    const dst = corners.map(c => [c.x, c.y]);

    // 使用双线性插值计算透视变换矩阵
    // 这是一个简化版本，实际应该使用更复杂的算法
    const matrix = computeHomography(src, dst);

    return matrix;
}

/**
 * 计算单应性矩阵（简化版）
 */
function computeHomography(src, dst) {
    // 简化的仿射变换
    // 实际需要使用DLT算法计算完整的透视变换

    const x0 = src[0][0], y0 = src[0][1];
    const x1 = src[1][0], y1 = src[1][1];
    const x2 = src[2][0], y2 = src[2][1];
    const x3 = src[3][0], y3 = src[3][1];

    const u0 = dst[0][0], v0 = dst[0][1];
    const u1 = dst[1][0], v1 = dst[1][1];
    const u2 = dst[2][0], v2 = dst[2][1];
    const u3 = dst[3][0], v3 = dst[3][1];

    // 计算缩放和平移（简化版）
    const sx = ((u1 - u0) + (u2 - u3)) / ((x1 - x0) + (x2 - x3));
    const sy = ((v3 - v0) + (v2 - v1)) / ((y3 - y0) + (y2 - y1));

    return [sx, 0, 0, sy, u0 - sx * x0, v0 - sy * y0];
}

/**
 * 应用矩阵变换到点
 * @param {number[]} matrix - 变换矩阵
 * @param {number} x - X坐标
 * @param {number} y - Y坐标
 */
function transformPoint(matrix, x, y) {
    return [
        matrix[0] * x + matrix[2] * y + matrix[4],
        matrix[1] * x + matrix[3] * y + matrix[5]
    ];
}

/**
 * 求逆矩阵
 * @param {number[]} m - 矩阵
 */
function inverse(m) {
    const det = m[0] * m[3] - m[1] * m[2];

    if (Math.abs(det) < 1e-10) {
        return identity();
    }

    const invDet = 1 / det;

    return [
        m[3] * invDet,
        -m[1] * invDet,
        -m[2] * invDet,
        m[0] * invDet,
        (m[2] * m[5] - m[3] * m[4]) * invDet,
        (m[1] * m[4] - m[0] * m[5]) * invDet
    ];
}

module.exports = {
    identity,
    translation,
    scaling,
    rotation,
    multiply,
    computePerspectiveMatrix,
    transformPoint,
    inverse
};
