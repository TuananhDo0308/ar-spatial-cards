/**
 * ============================================================================
 * canvas-renderer.js - Thẻ AR 3D Phong Cách Di Sản (Backdrop ANLS.pdf)
 * ============================================================================
 * Thiết kế đồng bộ 100% với Backdrop ANLS 2026:
 * - Nền giấy dó kem vàng ấm (#FDF7E4 -> #F2E2B6) + hoa văn Trống Đồng Đông Sơn mờ
 * - Bảng màu 3 miền chuẩn chú thích trên Backdrop:
 *     + Miền Bắc:   Đỏ Son Di Sản  (#941B1E)
 *     + Miền Trung: Vàng Đất Di Sản (#C7832B)
 *     + Miền Nam:   Xanh Lá Di Sản  (#286936)
 * - Khung viền kép truyền thống + dải tiêu đề đặc màu vùng miền + chữ nâu mực (#2B1E14)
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

const HERITAGE_SANS =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const HERITAGE_SERIF =
  'Georgia, "Times New Roman", "Noto Serif", serif';

const REGION_PALETTE = {
  'Miền Bắc': {
    primary: '#941B1E',
    dark: '#6D1114',
    gold: '#C69749',
    soft: 'rgba(148, 27, 30, 0.10)'
  },
  'Miền Trung': {
    primary: '#C7832B',
    dark: '#925B16',
    gold: '#C69749',
    soft: 'rgba(199, 131, 43, 0.12)'
  },
  'Miền Nam': {
    primary: '#286936',
    dark: '#1B4A25',
    gold: '#C69749',
    soft: 'rgba(40, 105, 54, 0.10)'
  }
};

function getRegionTheme(data) {
  const reg = data && data.region ? data.region : 'Miền Bắc';
  return REGION_PALETTE[reg] || REGION_PALETTE['Miền Bắc'];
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

/**
 * Vẽ hoa văn Trống Đồng Đông Sơn mờ chìm trên nền giấy dó (giống Backdrop ANLS.pdf)
 */
function drawDongSonWatermark(ctx, cx, cy, maxR) {
  ctx.save();
  ctx.strokeStyle = 'rgba(186, 139, 54, 0.14)';
  ctx.fillStyle = 'rgba(186, 139, 54, 0.10)';

  // Các vòng tròn đồng tâm
  [0.24, 0.42, 0.62, 0.80, 0.96].forEach((ratio, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * ratio, 0, Math.PI * 2);
    ctx.lineWidth = idx % 2 === 0 ? 2 : 1.2;
    ctx.stroke();
  });

  // Ngôi sao mặt trời 12 cánh ở tâm
  const rays = 12;
  ctx.beginPath();
  for (let i = 0; i < rays * 2; i++) {
    const r = i % 2 === 0 ? maxR * 0.23 : maxR * 0.10;
    const angle = (i * Math.PI) / rays - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Họa tiết răng cưa trên vành trống
  const teeth = 36;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a1 = (i * 2 * Math.PI) / teeth;
    const a2 = ((i + 0.5) * 2 * Math.PI) / teeth;
    const a3 = ((i + 1) * 2 * Math.PI) / teeth;
    ctx.moveTo(cx + Math.cos(a1) * maxR * 0.63, cy + Math.sin(a1) * maxR * 0.63);
    ctx.lineTo(cx + Math.cos(a2) * maxR * 0.78, cy + Math.sin(a2) * maxR * 0.78);
    ctx.lineTo(cx + Math.cos(a3) * maxR * 0.63, cy + Math.sin(a3) * maxR * 0.63);
  }
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

/**
 * Vẽ khung thẻ giấy dó truyền thống (Nền kem vàng ấm + viền kép + 4 góc di sản)
 */
function drawHeritagePanel(ctx, x, y, w, h, radius, theme, headerH = 0) {
  ctx.save();

  // 1. Nền giấy dó kem vàng ấm (chuẩn nền Backdrop ANLS.pdf)
  const paperGrad = ctx.createLinearGradient(x, y, x + w * 0.25, y + h);
  paperGrad.addColorStop(0, '#FDF8E7');
  paperGrad.addColorStop(0.55, '#F8ECC9');
  paperGrad.addColorStop(1, '#F1DFB0');
  ctx.fillStyle = paperGrad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();

  // 2. Clip bên trong để vẽ hoa văn Trống Đồng + dải header màu vùng miền
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();

  // Hoa văn Trống Đồng mờ đặt lệch tinh tế
  drawDongSonWatermark(ctx, x + w * 0.5, y + h * 0.58, Math.min(w, h) * 0.58);

  // Dải Header đặc màu vùng miền (giống thanh chú thích dưới ảnh trong Backdrop ANLS.pdf)
  if (headerH > 0) {
    const hdrGrad = ctx.createLinearGradient(x, y, x + w, y + headerH);
    hdrGrad.addColorStop(0, theme.primary);
    hdrGrad.addColorStop(1, theme.dark);
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(x, y, w, headerH);

    // Đường chỉ vàng kim tách dải header với nền giấy dó
    ctx.fillStyle = '#D4A853';
    ctx.fillRect(x, y + headerH - 3, w, 3);
  }
  ctx.restore();

  // 3. Viền ngoài màu vùng miền sắc nét
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.stroke();

  // 4. Viền trong màu vàng đồng truyền thống
  ctx.strokeStyle = 'rgba(198, 151, 73, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x + 9, y + 9, w - 18, h - 18, Math.max(4, radius - 6));
  ctx.stroke();

  // 5. 4 góc trang trí chữ L vàng đồng ở phần thân thẻ
  const m = 18;
  const cLen = 14;
  const topCornerY = headerH > 0 ? y + headerH + 14 : y + m;
  ctx.strokeStyle = 'rgba(176, 128, 48, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  // Top-left (dưới header)
  ctx.moveTo(x + m, topCornerY + cLen);
  ctx.lineTo(x + m, topCornerY);
  ctx.lineTo(x + m + cLen, topCornerY);
  // Top-right
  ctx.moveTo(x + w - m - cLen, topCornerY);
  ctx.lineTo(x + w - m, topCornerY);
  ctx.lineTo(x + w - m, topCornerY + cLen);
  // Bottom-left
  ctx.moveTo(x + m, y + h - m - cLen);
  ctx.lineTo(x + m, y + h - m);
  ctx.lineTo(x + m + cLen, y + h - m);
  // Bottom-right
  ctx.moveTo(x + w - m - cLen, y + h - m);
  ctx.lineTo(x + w - m, y + h - m);
  ctx.lineTo(x + w - m, y + h - m - cLen);
  ctx.stroke();

  ctx.restore();
}

function drawGoldDivider(ctx, x1, y, x2) {
  ctx.save();
  const g = ctx.createLinearGradient(x1, y, x2, y);
  g.addColorStop(0, 'rgba(198, 151, 73, 0.08)');
  g.addColorStop(0.5, 'rgba(176, 128, 48, 0.65)');
  g.addColorStop(1, 'rgba(198, 151, 73, 0.08)');
  ctx.strokeStyle = g;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();

  // Hình thoi nhỏ ở chính giữa đường phân cách
  const midX = (x1 + x2) / 2;
  ctx.fillStyle = '#C69749';
  ctx.beginPath();
  ctx.moveTo(midX, y - 4);
  ctx.lineTo(midX + 5, y);
  ctx.lineTo(midX, y + 4);
  ctx.lineTo(midX - 5, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeritageButton(ctx, x, y, w, h, label, theme, filled = true) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  if (filled) {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, theme.primary);
    grad.addColorStop(1, theme.dark);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#D4A853';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FDF8E7';
  } else {
    ctx.fillStyle = 'rgba(253, 248, 231, 0.72)';
    ctx.fill();
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = theme.primary;
  }

  ctx.font = `800 28px ${HERITAGE_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.restore();
}

/**
 * 1. TOP BAR (960x224): Bảng danh hiệu Di sản gọn đẹp, chữ to rõ nét
 */
function drawTopBar(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  canvas.width = 960;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const theme = getRegionTheme(data);

  ctx.clearRect(0, 0, w, h);
  drawHeritagePanel(ctx, 8, 8, w - 16, h - 16, 18, theme, 62);

  // Dải Header: Vùng miền (trái) & Tỉnh/TP (phải)
  const regionText = String(data.region || 'Việt Nam').trim().toUpperCase();
  const provinceText = String(data.province || data.city || 'Việt Nam').trim();

  ctx.fillStyle = '#FDF8E7';
  ctx.font = `800 25px ${HERITAGE_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(regionText, 32, 39);

  ctx.fillStyle = '#FDF8E7';
  ctx.font = `700 24px ${HERITAGE_SANS}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(provinceText, w - 32, 39);

  // Tên địa điểm lớn, tự co chữ vừa khít lề
  const nameText = String(data.name || '').trim();
  let fontSize = 50;
  ctx.font = `700 ${fontSize}px ${HERITAGE_SERIF}`;
  while (ctx.measureText(nameText).width > w - 72 && fontSize > 28) {
    fontSize -= 2;
    ctx.font = `700 ${fontSize}px ${HERITAGE_SERIF}`;
  }

  ctx.fillStyle = '#1E140C';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameText, w / 2, 124);

  drawGoldDivider(ctx, 44, 166, w - 44);

  ctx.fillStyle = '#4E3824';
  ctx.font = `700 20px ${HERITAGE_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Chạm vào thẻ để đọc chi tiết', w / 2, 192);
}

/**
 * 2. LEFT CARD (640x800): MÔ TẢ (Đặt dưới ảnh, chữ to 26-29px vừa khít khung)
 */
function drawLeftCard(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  canvas.width = 640;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const theme = getRegionTheme(data);

  ctx.clearRect(0, 0, w, h);
  drawHeritagePanel(ctx, 8, 8, w - 16, h - 16, 18, theme, 94);

  ctx.fillStyle = '#FDF8E7';
  ctx.font = `700 36px ${HERITAGE_SERIF}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Mô tả di sản', 32, 55);

  const desc = String(data.description || data.full_desc || 'Đang cập nhật mô tả.').trim();
  let fontSize = 29;
  let lineHeight = 41;
  let maxLines = 12;
  if (desc.length > 260) {
    fontSize = 26.5;
    lineHeight = 38;
    maxLines = 13;
  }

  ctx.fillStyle = '#1E140C';
  ctx.font = `600 ${fontSize}px ${HERITAGE_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  wrapText(ctx, desc, 32, 152, w - 64, lineHeight, maxLines);

  drawHeritageButton(ctx, 32, h - 94, w - 64, 60, 'Xem chi tiết', theme, true);
}

/**
 * 3. RIGHT CARD (640x800): LỊCH SỬ & SỰ THẬT THÚ VỊ (Đặt dưới ảnh, chữ to 25-29px)
 */
function drawRightCard(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  canvas.width = 640;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const theme = getRegionTheme(data);

  ctx.clearRect(0, 0, w, h);
  drawHeritagePanel(ctx, 8, 8, w - 16, h - 16, 18, theme, 94);

  ctx.fillStyle = '#FDF8E7';
  ctx.font = `700 36px ${HERITAGE_SERIF}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Lịch sử & Dấu ấn', 32, 55);

  const historyText = String(data.history || '').trim();
  const factText = String(data.random_fact || '').trim();

  if (historyText && factText) {
    ctx.fillStyle = theme.primary;
    ctx.font = `700 28px ${HERITAGE_SERIF}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Lịch sử & Giai thoại', 32, 144);

    ctx.fillStyle = '#1E140C';
    ctx.font = `600 25.5px ${HERITAGE_SANS}`;
    const nextY = wrapText(ctx, historyText, 32, 184, w - 64, 35, 5);

    const divY = Math.max(nextY + 12, 392);
    drawGoldDivider(ctx, 32, divY, w - 32);

    ctx.fillStyle = theme.primary;
    ctx.font = `700 28px ${HERITAGE_SERIF}`;
    ctx.fillText('Sự thật thú vị', 32, divY + 42);

    ctx.fillStyle = '#1E140C';
    ctx.font = `600 25.5px ${HERITAGE_SANS}`;
    const availLines = Math.max(4, Math.floor((h - 106 - (divY + 80)) / 35));
    wrapText(ctx, factText, 32, divY + 80, w - 64, 35, availLines);
  } else if (historyText || factText) {
    const isHist = Boolean(historyText);
    const label = isHist ? 'Lịch sử & Giai thoại' : 'Sự thật thú vị';
    const body = isHist ? historyText : factText;

    ctx.fillStyle = theme.primary;
    ctx.font = `700 30px ${HERITAGE_SERIF}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(label, 32, 148);

    const fontS = body.length > 260 ? 27 : 29;
    const lineH = body.length > 260 ? 39 : 42;
    ctx.fillStyle = '#1E140C';
    ctx.font = `600 ${fontS}px ${HERITAGE_SANS}`;
    wrapText(ctx, body, 32, 194, w - 64, lineH, 11);
  } else {
    ctx.fillStyle = theme.primary;
    ctx.font = `700 30px ${HERITAGE_SERIF}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Thông tin địa phương', 32, 150);

    ctx.fillStyle = '#1E140C';
    ctx.font = `700 28px ${HERITAGE_SANS}`;
    ctx.fillText(`Vùng miền: ${data.region || 'Việt Nam'}`, 32, 206);
    ctx.fillText(`Địa phương: ${data.province || data.city || 'Việt Nam'}`, 32, 256);

    ctx.fillStyle = '#5C432D';
    ctx.font = `600 24px ${HERITAGE_SANS}`;
    wrapText(ctx, 'Tư liệu lịch sử và sự thật thú vị đang được bổ sung.', 32, 324, w - 64, 35, 4);
  }

  drawHeritageButton(ctx, 32, h - 94, w - 64, 60, 'Xem chi tiết', theme, true);
}

/**
 * 4. MINI PIN (256x256): Nút tròn Di sản tinh tế (vòng vàng đồng + biểu tượng dấu cộng mở AR, gọn đẹp)
 */
function drawMiniPin(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const cx = 128;
  const cy = 128;
  const theme = getRegionTheme(data);

  ctx.clearRect(0, 0, 256, 256);

  // Vòng hào quang vàng đồng dịu bên ngoài
  const halo = ctx.createRadialGradient(cx, cy, 64, cx, cy, 122);
  halo.addColorStop(0, 'rgba(212, 168, 83, 0.50)');
  halo.addColorStop(0.6, 'rgba(212, 168, 83, 0.16)');
  halo.addColorStop(1, 'rgba(212, 168, 83, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 122, 0, Math.PI * 2);
  ctx.fill();

  // Viền ngoài đặc màu vùng miền
  ctx.fillStyle = theme.primary;
  ctx.beginPath();
  ctx.arc(cx, cy, 80, 0, Math.PI * 2);
  ctx.fill();

  // Vòng chỉ vàng đồng sang trọng
  ctx.strokeStyle = '#E5BE67';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 72, 0, Math.PI * 2);
  ctx.stroke();

  // Tâm giấy dó kem sáng
  const innerBg = ctx.createRadialGradient(cx - 12, cy - 12, 6, cx, cy, 62);
  innerBg.addColorStop(0, '#FFFDF6');
  innerBg.addColorStop(1, '#F5E6BE');
  ctx.fillStyle = innerBg;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fill();

  // Biểu tượng dấu cộng (+) bo tròn tối giản màu vùng miền ở chính giữa
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 24);
  ctx.lineTo(cx, cy + 24);
  ctx.moveTo(cx - 24, cy);
  ctx.lineTo(cx + 24, cy);
  ctx.stroke();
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
  refreshMeshTexture(`mini-pin-${targetIdx}`);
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
  drawMiniPin(`canvas-pin-${targetIdx}`, data);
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
