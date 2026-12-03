/**
 * ============================================================================
 * canvas-renderer.js - Optical Liquid Glass AR Cards (Aceternity / iOS 26)
 * ============================================================================
 * - Translucent optical glass panes with specular lens bevel & subtle prism rim
 * - Quiet sentence-case typography, zero emoji clutter, zero neon stripes
 * - Adaptive layout for Sheet [ANLS 2026]: Mô tả, Lịch sử, Sự thật thú vị
 */

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii) {
    if (!radii) radii = 0;
    const r = typeof radii === 'number' ? radii : (radii[0] || 0);
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.quadraticCurveTo(x + w, y, x + w, y + r);
    this.lineTo(x + w, y + h - r);
    this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    this.lineTo(x + r, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - r);
    this.lineTo(x, y + r);
    this.quadraticCurveTo(x, y, x + r, y);
    this.closePath();
    return this;
  };
}

const CANVAS_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Plus Jakarta Sans", sans-serif';

const REGION_DOT_COLOR = {
  'Miền Bắc': '#6ee7b7',
  'Miền Trung': '#fcd34d',
  'Miền Nam': '#7dd3fc'
};

function getRegionDotColor(data) {
  if (!data) return '#6ee7b7';
  return REGION_DOT_COLOR[data.region] || '#6ee7b7';
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 8) {
  const safeText = String(text || '').replace(/\r/g, '').trim();
  if (!safeText) return y;

  const paragraphs = safeText.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  let linesDrawn = 0;
  let curY = y;

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const words = paragraphs[pIdx].split(/\s+/);
    let line = '';

    for (let n = 0; n < words.length; n++) {
      const testLine = line ? line + ' ' + words[n] : words[n];
      if (ctx.measureText(testLine).width > maxWidth && line) {
        if (linesDrawn >= maxLines - 1) {
          ctx.fillText(line.trim() + '…', x, curY);
          return curY + lineHeight;
        }
        ctx.fillText(line, x, curY);
        line = words[n];
        curY += lineHeight;
        linesDrawn++;
      } else {
        line = testLine;
      }
    }

    if (line) {
      if (linesDrawn >= maxLines - 1 && pIdx < paragraphs.length - 1) {
        ctx.fillText(line.trim() + '…', x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      curY += lineHeight;
      linesDrawn++;
      if (linesDrawn >= maxLines) return curY;
    }
  }
  return curY;
}

let _frostPatternCanvas = null;
function getFrostPattern(ctx) {
  if (!_frostPatternCanvas && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const g = c.getContext('2d');
    const img = g.createImageData(96, 96);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = 215 + Math.floor(Math.random() * 40);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = 255;
      d[i + 3] = Math.floor(Math.random() * 24);
    }
    g.putImageData(img, 0, 0);
    _frostPatternCanvas = c;
  }
  return _frostPatternCanvas ? ctx.createPattern(_frostPatternCanvas, 'repeat') : null;
}

/**
 * Optical Liquid Glass Surface for Canvas 2D — High-frost milky liquid lens feel
 */
function drawLiquidGlassSurface(ctx, x, y, w, h, radius) {
  ctx.save();

  // 1. Thick frosted liquid glass base (higher milky frost + clean contrast over camera)
  const baseGrad = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  baseGrad.addColorStop(0, 'rgba(232, 240, 252, 0.34)');
  baseGrad.addColorStop(0.24, 'rgba(42, 52, 72, 0.56)');
  baseGrad.addColorStop(0.68, 'rgba(24, 32, 48, 0.60)');
  baseGrad.addColorStop(1, 'rgba(210, 226, 248, 0.24)');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();

  // 2. Frosted diffusion haze + fine crystalline frost grain + curved lens highlights
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();

  // Uniform milky frost veil (gives thick frosted-glass diffusion)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.fillRect(x, y, w, h);

  // Subtle crystalline frost micro-grain
  const frostPat = getFrostPattern(ctx);
  if (frostPat) {
    ctx.fillStyle = frostPat;
    ctx.fillRect(x, y, w, h);
  }

  // Top-left luminous water-lens reflection
  const lensSheen = ctx.createRadialGradient(x + w * 0.18, y + h * 0.02, 10, x + w * 0.24, y + h * 0.14, w * 0.90);
  lensSheen.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
  lensSheen.addColorStop(0.35, 'rgba(255, 255, 255, 0.15)');
  lensSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = lensSheen;
  ctx.fillRect(x, y, w, h);

  // Diagonal glossy liquid reflection band
  const diagSheen = ctx.createLinearGradient(x, y, x + w, y + h * 0.65);
  diagSheen.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  diagSheen.addColorStop(0.35, 'rgba(255, 255, 255, 0.04)');
  diagSheen.addColorStop(0.65, 'rgba(186, 230, 253, 0.11)');
  diagSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = diagSheen;
  ctx.fillRect(x, y, w, h);

  // Bottom-right chromatic ice-blue refraction edge
  const prismGlint = ctx.createRadialGradient(x + w * 0.88, y + h * 0.96, 6, x + w * 0.84, y + h * 0.90, w * 0.68);
  prismGlint.addColorStop(0, 'rgba(147, 197, 253, 0.30)');
  prismGlint.addColorStop(0.45, 'rgba(186, 230, 253, 0.09)');
  prismGlint.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = prismGlint;
  ctx.fillRect(x, y, w, h);

  // Inner curved top bevel specular arc
  const innerBevel = ctx.createLinearGradient(x, y, x, y + 52);
  innerBevel.addColorStop(0, 'rgba(255, 255, 255, 0.40)');
  innerBevel.addColorStop(0.5, 'rgba(255, 255, 255, 0.10)');
  innerBevel.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = innerBevel;
  ctx.fillRect(x, y, w, 52);
  ctx.restore();

  // 3. Outer crisp double-bevel glass rim
  const rimGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
  rimGrad.addColorStop(0.30, 'rgba(255, 255, 255, 0.38)');
  rimGrad.addColorStop(0.68, 'rgba(255, 255, 255, 0.20)');
  rimGrad.addColorStop(1, 'rgba(191, 219, 254, 0.58)');

  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.stroke();

  ctx.restore();
}

function drawGlassPill(ctx, x, y, w, h, radius, solid = false) {
  ctx.save();
  if (solid) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
    grad.addColorStop(1, 'rgba(241, 245, 249, 0.84)');
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.07)');
    ctx.fillStyle = grad;
  }
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();

  ctx.strokeStyle = solid ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
}

function drawHairline(ctx, x1, y, x2) {
  const g = ctx.createLinearGradient(x1, y, x2, y);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.02)');
  g.addColorStop(0.5, 'rgba(255, 255, 255, 0.18)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
  ctx.strokeStyle = g;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
}

/**
 * 1. TOP BAR (960x220): Quiet Liquid Glass title pill
 */
function drawTopBar(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  canvas.width = 960;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const dotColor = getRegionDotColor(data);

  ctx.clearRect(0, 0, w, h);
  drawLiquidGlassSurface(ctx, 10, 10, w - 20, h - 20, 38);

  // Row 1: Quiet region pill (sentence case) + province
  const regionText = String(data.region || 'Việt Nam').trim();
  ctx.font = `600 17px ${CANVAS_FONT_STACK}`;
  const regionW = ctx.measureText(regionText).width + 48;
  drawGlassPill(ctx, 34, 28, regionW, 38, 19, false);

  ctx.fillStyle = dotColor;
  ctx.beginPath();
  ctx.arc(54, 47, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(regionText, 68, 47);

  // Province on the right (clean text, no pin emoji)
  const provinceText = String(data.province || data.city || 'Việt Nam').trim();
  ctx.fillStyle = 'rgba(248, 250, 252, 0.68)';
  ctx.font = `500 19px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(provinceText, w - 36, 47);

  // Row 2: Location Name (editorial display)
  const nameText = String(data.name || '').trim();
  let fontSize = 38;
  ctx.font = `700 ${fontSize}px ${CANVAS_FONT_STACK}`;
  while (ctx.measureText(nameText).width > w - 72 && fontSize > 22) {
    fontSize -= 1;
    ctx.font = `700 ${fontSize}px ${CANVAS_FONT_STACK}`;
  }

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameText, 36, 122);

  // Row 3: Quiet hint
  drawHairline(ctx, 36, 166, w - 36);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.54)';
  ctx.font = `500 15px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Chạm vào thẻ để xem đầy đủ thông tin', 36, 188);
}

/**
 * 2. LEFT CARD (520x760): Mô tả (Liquid Glass editorial sheet)
 */
function drawLeftCard(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  canvas.width = 520;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  drawLiquidGlassSurface(ctx, 10, 10, w - 20, h - 20, 38);

  // Clean sentence-case heading
  ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
  ctx.font = `700 22px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Mô tả', 38, 56);

  ctx.fillStyle = 'rgba(248, 250, 252, 0.50)';
  ctx.font = `500 15px ${CANVAS_FONT_STACK}`;
  ctx.fillText('Kiến trúc và nét đặc sắc', 38, 84);

  drawHairline(ctx, 38, 108, w - 38);

  // Body text directly on clean liquid glass (no nested box-in-box!)
  const desc = String(data.description || data.full_desc || 'Đang cập nhật mô tả.').trim();
  let fontSize = 19;
  let lineHeight = 30;
  let maxLines = 16;
  if (desc.length > 320) {
    fontSize = 17;
    lineHeight = 27;
    maxLines = 18;
  }
  if (desc.length > 480) {
    fontSize = 16;
    lineHeight = 25;
    maxLines = 20;
  }

  ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  ctx.font = `400 ${fontSize}px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  wrapText(ctx, desc, 38, 148, w - 76, lineHeight, maxLines);

  // Solid frosted pill CTA
  const btnY = h - 84;
  drawGlassPill(ctx, 36, btnY, w - 72, 52, 26, true);
  ctx.fillStyle = '#090b10';
  ctx.font = `600 17px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Xem chi tiết', w / 2, btnY + 26);
}

/**
 * 3. RIGHT CARD (520x760): Lịch sử & Sự thật thú vị (Adaptive clean layout)
 */
function drawRightCard(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  canvas.width = 520;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  drawLiquidGlassSurface(ctx, 10, 10, w - 20, h - 20, 38);

  const historyText = String(data.history || '').trim();
  const factText = String(data.random_fact || '').trim();

  if (historyText && factText) {
    // Section 1: Lịch sử
    ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
    ctx.font = `700 21px ${CANVAS_FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Lịch sử', 38, 56);

    const hFont = historyText.length > 260 ? 16 : 17;
    const hLine = historyText.length > 260 ? 24 : 26;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.84)';
    ctx.font = `400 ${hFont}px ${CANVAS_FONT_STACK}`;
    ctx.textBaseline = 'alphabetic';
    const nextY = wrapText(ctx, historyText, 38, 96, w - 76, hLine, 10);

    const divY = Math.max(nextY + 14, 365);
    drawHairline(ctx, 38, divY, w - 38);

    // Section 2: Sự thật thú vị
    ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
    ctx.font = `700 21px ${CANVAS_FONT_STACK}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('Sự thật thú vị', 38, divY + 34);

    const fFont = factText.length > 260 ? 16 : 17;
    const fLine = factText.length > 260 ? 24 : 26;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.84)';
    ctx.font = `400 ${fFont}px ${CANVAS_FONT_STACK}`;
    ctx.textBaseline = 'alphabetic';
    const availLines = Math.max(5, Math.floor((h - 108 - (divY + 68)) / fLine));
    wrapText(ctx, factText, 38, divY + 72, w - 76, fLine, availLines);
  } else if (historyText || factText) {
    const isHist = Boolean(historyText);
    const title = isHist ? 'Lịch sử' : 'Sự thật thú vị';
    const sub = isHist ? 'Giai thoại và dấu mốc' : 'Điểm thú vị ít người biết';
    const body = isHist ? historyText : factText;

    ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
    ctx.font = `700 22px ${CANVAS_FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 38, 56);

    ctx.fillStyle = 'rgba(248, 250, 252, 0.50)';
    ctx.font = `500 15px ${CANVAS_FONT_STACK}`;
    ctx.fillText(sub, 38, 84);

    drawHairline(ctx, 38, 108, w - 38);

    const fontS = body.length > 360 ? 17 : 19;
    const lineH = body.length > 360 ? 26 : 30;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.font = `400 ${fontS}px ${CANVAS_FONT_STACK}`;
    ctx.textBaseline = 'alphabetic';
    wrapText(ctx, body, 38, 148, w - 76, lineH, 16);
  } else {
    ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
    ctx.font = `700 22px ${CANVAS_FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Thông tin địa điểm', 38, 56);

    drawHairline(ctx, 38, 92, w - 38);

    ctx.fillStyle = 'rgba(248, 250, 252, 0.82)';
    ctx.font = `500 18px ${CANVAS_FONT_STACK}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Vùng miền: ${data.region || 'Việt Nam'}`, 38, 140);
    ctx.fillText(`Địa phương: ${data.province || data.city || 'Việt Nam'}`, 38, 178);

    ctx.fillStyle = 'rgba(248, 250, 252, 0.52)';
    ctx.font = `400 16px ${CANVAS_FONT_STACK}`;
    wrapText(ctx, 'Lịch sử và sự thật thú vị đang được bổ sung trong hệ thống quản trị.', 38, 236, w - 76, 26, 4);
  }

  // Translucent glass pill CTA
  const btnY = h - 84;
  drawGlassPill(ctx, 36, btnY, w - 72, 52, 26, false);
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 17px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Chỉ đường trên bản đồ', w / 2, btnY + 26);
}

function refreshMeshTexture(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const mesh = el.getObject3D('mesh');
  if (mesh && mesh.material) {
    if (mesh.material.map) mesh.material.map.needsUpdate = true;
    mesh.material.needsUpdate = true;
  }
}

function refreshTargetTextures(targetIdx) {
  refreshMeshTexture(`bar-top-${targetIdx}`);
  refreshMeshTexture(`card-left-${targetIdx}`);
  refreshMeshTexture(`card-right-${targetIdx}`);
}

function refreshAllTextures(count = 19) {
  for (let i = 0; i < count; i++) {
    refreshTargetTextures(i);
  }
}

function renderTargetCanvases(targetIdx, data) {
  if (!data) return;
  drawTopBar(`canvas-top-${targetIdx}`, data);
  drawLeftCard(`canvas-left-${targetIdx}`, data);
  drawRightCard(`canvas-right-${targetIdx}`, data);
  refreshTargetTextures(targetIdx);
}

function renderAllLocationCanvases(locationsMap) {
  if (!locationsMap) return;
  Object.keys(locationsMap).forEach((key) => {
    const loc = locationsMap[key];
    if (loc) {
      const idx = loc.target_index !== undefined ? loc.target_index : Number(key);
      renderTargetCanvases(idx, loc);
    }
  });
}

if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    if (typeof LOCATIONS_DATA !== 'undefined') {
      renderAllLocationCanvases(LOCATIONS_DATA);
      refreshAllTextures(Object.keys(LOCATIONS_DATA).length);
    }
  }).catch(() => {});
}

window.ARCanvasRenderer = {
  drawTopBar,
  drawLeftCard,
  drawRightCard,
  refreshMeshTexture,
  refreshTargetTextures,
  refreshAllTextures,
  renderTargetCanvases,
  renderAllLocationCanvases
};
