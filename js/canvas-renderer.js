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

// Màu lấy chính xác từ dải nhãn dưới ảnh trên Backdrop ANLS.pdf
const POSTER_BG = '#FBF3C9';
const POSTER_INK = '#2A1A0E';
const REGION_PALETTE = {
  'Miền Bắc': {
    primary: '#AA221B',
    dark: '#7E1813',
    ink: '#AA221B',
    gold: '#C69749',
    soft: 'rgba(170, 34, 27, 0.10)'
  },
  'Miền Trung': {
    primary: '#DA900E',
    dark: '#A86A05',
    ink: '#A86A05', // chữ màu trên nền kem cần đậm hơn để đủ tương phản
    gold: '#C69749',
    soft: 'rgba(218, 144, 14, 0.12)'
  },
  'Miền Nam': {
    primary: '#3A7B30',
    dark: '#285A21',
    ink: '#3A7B30',
    gold: '#C69749',
    soft: 'rgba(58, 123, 48, 0.10)'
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
 * Tách văn bản thành các dòng vừa maxWidth - KHÔNG cắt bớt (không "…")
 */
function layoutLines(ctx, text, maxWidth) {
  const out = [];
  String(text || '').replace(/\r/g, '').trim().split(/\n+/).map((p) => p.trim()).filter(Boolean).forEach((para, pi) => {
    if (pi > 0) out.push('');
    let line = '';
    para.split(/\s+/).forEach((word) => {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) out.push(line);
  });
  return out;
}

/**
 * Chọn cỡ chữ lớn nhất (31px -> 20px) sao cho các mục vừa chiều cao tối đa của thẻ.
 * sections: [{label?, text}] ; trả về {font, lineH, height, blocks}
 */
const CARD_W = 640;
const CARD_MIN_H = 800;
const CARD_MAX_H = 1240;

function fitSections(ctx, sections, top, bottomReserve) {
  const maxW = CARD_W - 72;
  let result = null;
  for (let font = 31; font >= 20; font -= 1) {
    const lineH = Math.round(font * 1.42);
    const labelH = sections.length > 1 ? Math.round(font * 1.6) : 0;
    ctx.font = `600 ${font}px ${HERITAGE_SANS}`;
    let y = top;
    const blocks = sections.map((sec, i) => {
      const lines = layoutLines(ctx, sec.text, maxW);
      const b = { label: sec.label, labelY: y, textY: y + labelH + (labelH ? 6 : 0), lines };
      y = b.textY + lines.length * lineH + (i < sections.length - 1 ? 30 : 0);
      return b;
    });
    const height = Math.max(CARD_MIN_H, Math.ceil(y + bottomReserve));
    result = { font, lineH, height, blocks };
    if (height <= CARD_MAX_H) return result;
  }
  return result;
}

function drawFittedSections(ctx, fit, theme) {
  fit.blocks.forEach((b, i) => {
    if (b.label) {
      if (i > 0) drawGoldDivider(ctx, 36, b.labelY - 18, CARD_W - 36, 'rgba(217, 164, 65, 0.6)');
      ctx.fillStyle = theme.ink;
      ctx.font = `800 ${Math.round(fit.font * 0.92)}px ${HERITAGE_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(b.label.toUpperCase(), 36, b.labelY + fit.font);
    }
    ctx.fillStyle = POSTER_INK;
    ctx.font = `600 ${fit.font}px ${HERITAGE_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    b.lines.forEach((ln, k) => {
      if (ln) ctx.fillText(ln, 36, b.textY + fit.font + k * fit.lineH);
    });
  });
}

/**
 * Hoạ tiết Trống Đồng Đông Sơn (assets/ornaments/trong-dong.png) vẽ mờ trên nền thẻ.
 * Ảnh nạp bất đồng bộ: khi nạp xong sẽ vẽ lại toàn bộ thẻ để có hoạ tiết.
 */
const DRUM_IMG = typeof Image !== 'undefined' ? new Image() : null;
let drumReady = false;
if (DRUM_IMG) {
  DRUM_IMG.onload = () => {
    drumReady = true;
    if (lastRenderedLocations) renderAllLocationCanvases(lastRenderedLocations);
  };
  DRUM_IMG.src = 'assets/ornaments/trong-dong.png';
}
let lastRenderedLocations = null;

function drawDongSonWatermark(ctx, cx, cy, maxR) {
  if (!drumReady) return;
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.drawImage(DRUM_IMG, cx - maxR, cy - maxR, maxR * 2, maxR * 2);
  ctx.restore();
}

/**
 * Khung thẻ phong cách poster: nền kem phẳng + trống đồng mờ, dải header màu miền đặc, góc gần vuông
 */
function drawHeritagePanel(ctx, x, y, w, h, radius, theme, headerH = 0) {
  ctx.save();
  ctx.fillStyle = POSTER_BG;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  drawDongSonWatermark(ctx, x + w * 0.5, y + h * 0.6, Math.min(w, h) * 0.6);
  if (headerH > 0) {
    ctx.fillStyle = theme.primary;
    ctx.fillRect(x, y, w, headerH);
  }
  ctx.restore();

  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.stroke();
  ctx.restore();
}

function drawGoldDivider(ctx, x1, y, x2, color = 'rgba(176, 128, 48, 0.55)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function drawHeritageButton(ctx, x, y, w, h, label, theme) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fillStyle = theme.primary;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 28px ${HERITAGE_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label + '  →', x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

/**
 * 1. TOP BAR (960x224): Y HỆT DẢI NHÃN DƯỚI ẢNH TRÊN POSTER
 *    Khối màu miền đặc, tên địa điểm trắng đậm căn giữa, tỉnh/thành nhỏ bên dưới.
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
  const x = 8, y = 30, bw = w - 16, bh = h - 46;
  ctx.fillStyle = theme.primary;
  ctx.beginPath();
  ctx.roundRect(x, y, bw, bh, 6);
  ctx.fill();

  // Nhãn vùng miền dạng tab nhỏ phía trên (như chú thích màu trên poster)
  const regionText = String(data.region || 'Việt Nam').trim().toUpperCase();
  ctx.font = `800 22px ${HERITAGE_SANS}`;
  const tabW = ctx.measureText(regionText).width + 36;
  ctx.fillStyle = POSTER_BG;
  ctx.beginPath();
  ctx.roundRect(w / 2 - tabW / 2, 6, tabW, 40, 6);
  ctx.fill();
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = theme.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(regionText, w / 2, 27);

  const nameText = String(data.name || '').trim();
  let fontSize = 58;
  ctx.font = `800 ${fontSize}px ${HERITAGE_SANS}`;
  while (ctx.measureText(nameText).width > bw - 60 && fontSize > 30) {
    fontSize -= 2;
    ctx.font = `800 ${fontSize}px ${HERITAGE_SANS}`;
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(nameText, w / 2, 112);

  const provinceText = String(data.province || data.city || 'Việt Nam').trim();
  ctx.font = `600 28px ${HERITAGE_SANS}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fillText(provinceText, w / 2, 168);
}

/**
 * 2. LEFT CARD: MÔ TẢ DI SẢN - hiện ĐẦY ĐỦ, tự co chữ & tự cao thêm khi nội dung dài
 */
function drawLeftCard(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const theme = getRegionTheme(data);
  const desc = String(data.description || data.full_desc || 'Đang cập nhật mô tả.').trim();

  const ctx = canvas.getContext('2d');
  const fit = fitSections(ctx, [{ text: desc }], 124, 96);
  canvas.width = CARD_W;
  canvas.height = fit.height;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  drawHeritagePanel(ctx, 8, 8, w - 16, h - 16, 8, theme, 92);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 36px ${HERITAGE_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Mô tả di sản', 36, 55);

  drawFittedSections(ctx, fit, theme);

  ctx.fillStyle = theme.ink;
  ctx.font = `800 26px ${HERITAGE_SANS}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Chạm để xem video & chi tiết  →', 36, h - 44);
}

/**
 * 3. RIGHT CARD: LỊCH SỬ & GIAI THOẠI - hiện đầy đủ
 */
function drawRightCard(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const theme = getRegionTheme(data);

  const historyText = String(data.history || '').trim()
    || `${data.name || 'Địa điểm'} thuộc ${data.province || data.city || 'Việt Nam'}. Tư liệu lịch sử đang được bổ sung.`;

  const ctx = canvas.getContext('2d');
  const fit = fitSections(ctx, [{ text: historyText }], 124, 124);
  canvas.width = CARD_W;
  canvas.height = fit.height;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  drawHeritagePanel(ctx, 8, 8, w - 16, h - 16, 8, theme, 92);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 36px ${HERITAGE_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Lịch sử & Giai thoại', 36, 55);

  drawFittedSections(ctx, fit, theme);

  drawHeritageButton(ctx, 36, h - 100, w - 72, 64, 'Xem chi tiết', theme);
}

/**
 * 3b. BOTTOM CARD (960 x auto): "CÓ THỂ BẠN CHƯA BIẾT" - thẻ ngang dưới ảnh, nổi bật kiểu ghi chú:
 *     nền trắng, dải màu miền bên trái, huy hiệu tròn "?" và tiêu đề màu miền.
 */
const BOTTOM_W = 960;

function drawBottomCard(canvasId, data) {
  if (!data) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const theme = getRegionTheme(data);
  const factText = String(data.random_fact || '').trim();

  const ctx = canvas.getContext('2d');
  if (!factText) {
    canvas.width = BOTTOM_W;
    canvas.height = 8;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.dataset.empty = '1';
    return;
  }
  canvas.dataset.empty = '';

  const textX = 150;
  const maxW = BOTTOM_W - textX - 40;
  let font = 30;
  let lines = [];
  for (; font >= 20; font -= 1) {
    ctx.font = `600 ${font}px ${HERITAGE_SANS}`;
    lines = layoutLines(ctx, factText, maxW);
    if (lines.length * font * 1.4 <= 360) break;
  }
  const lineH = Math.round(font * 1.4);
  const top = 92;
  const height = Math.max(220, top + lines.length * lineH + 30);

  canvas.width = BOTTOM_W;
  canvas.height = height;
  const w = canvas.width;
  const h = height;
  ctx.clearRect(0, 0, w, h);

  // Nền trắng ngà + viền màu miền
  ctx.fillStyle = '#FFFDF6';
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 8);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 8);
  ctx.clip();
  drawDongSonWatermark(ctx, w - 120, h * 0.5, 230);
  // Dải màu miền bên trái
  ctx.fillStyle = theme.primary;
  ctx.fillRect(6, 6, 16, h - 12);
  ctx.restore();
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 8);
  ctx.stroke();

  // Huy hiệu tròn "?"
  const bx = 84, by = 74;
  ctx.fillStyle = theme.primary;
  ctx.beginPath();
  ctx.arc(bx, by, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(bx, by, 32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 44px ${HERITAGE_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', bx, by + 2);

  // Tiêu đề
  ctx.fillStyle = theme.ink;
  ctx.font = `900 30px ${HERITAGE_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CÓ THỂ BẠN CHƯA BIẾT', textX, 56);

  // Nội dung đầy đủ
  ctx.fillStyle = POSTER_INK;
  ctx.font = `600 ${font}px ${HERITAGE_SANS}`;
  ctx.textBaseline = 'alphabetic';
  lines.forEach((ln, k) => {
    if (ln) ctx.fillText(ln, textX, top + font + k * lineH);
  });
}

// Toạ độ y (tâm) của thẻ dưới: sát ngay mép dưới video (video cao hơn ảnh 2%, chừa thêm khe 0.012)
const BOTTOM_CARD_GAP = 0.012;
function bottomCardY(targetIdx) {
  const frame = document.getElementById(`target-frame-${targetIdx}`);
  const card = document.getElementById(`card-bottom-${targetIdx}`);
  const frameH = frame ? Number(frame.getAttribute('height')) || 0.5625 : 0.5625;
  const cardH = card ? Number(card.getAttribute('height')) || 0.3 : 0.3;
  return -(frameH * 1.02 / 2 + BOTTOM_CARD_GAP + cardH / 2);
}

function syncBottomCard(targetIdx) {
  const el = document.getElementById(`card-bottom-${targetIdx}`);
  const canvas = document.getElementById(`canvas-bottom-${targetIdx}`);
  if (!el || !canvas) return;
  el.dataset.empty = canvas.dataset.empty || '';
  syncCardPlaneHeight(`card-bottom-${targetIdx}`, `canvas-bottom-${targetIdx}`, 1.0);
  el.setAttribute('position', `0 ${bottomCardY(targetIdx).toFixed(4)} 0.045`);
}

/**
 * 4. MINI PIN (256x256): Giống chấm địa danh trên bản đồ poster - tròn trắng, viền màu miền, dấu + màu miền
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

  // Bóng mềm để nổi trên ảnh
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.arc(cx, cy + 6, 86, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = theme.primary;
  ctx.beginPath();
  ctx.arc(cx, cy, 84, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 30);
  ctx.lineTo(cx, cy + 30);
  ctx.moveTo(cx - 30, cy);
  ctx.lineTo(cx + 30, cy);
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
  refreshMeshTexture(`card-bottom-${targetIdx}`);
  refreshMeshTexture(`mini-pin-${targetIdx}`);
}

function refreshAllTextures(count = 19) {
  for (let i = 0; i < count; i++) {
    refreshTargetTextures(i);
  }
}

// Thẻ bên tự cao thêm theo nội dung: đặt lại chiều cao mặt phẳng 3D đúng tỉ lệ canvas (rộng 0.56)
function syncCardPlaneHeight(elementId, canvasId, planeW = 0.56) {
  const el = document.getElementById(elementId);
  const canvas = document.getElementById(canvasId);
  if (!el || !canvas || !canvas.width) return;
  const planeH = (planeW * canvas.height / canvas.width).toFixed(4);
  if (String(el.getAttribute('height')) !== planeH) el.setAttribute('height', planeH);
  // Canvas đổi kích thước sau khi đã nạp GPU -> huỷ texture cũ để three.js cấp phát lại đúng kích thước mới
  const sizeKey = `${canvas.width}x${canvas.height}`;
  if (canvas.dataset.gpuSize && canvas.dataset.gpuSize !== sizeKey) {
    const mesh = el.getObject3D && el.getObject3D('mesh');
    if (mesh && mesh.material && mesh.material.map) mesh.material.map.dispose();
  }
  canvas.dataset.gpuSize = sizeKey;
}

function renderTargetCanvases(targetIdx, data) {
  if (!data) return;
  drawTopBar(`canvas-top-${targetIdx}`, data);
  drawLeftCard(`canvas-left-${targetIdx}`, data);
  drawRightCard(`canvas-right-${targetIdx}`, data);
  drawBottomCard(`canvas-bottom-${targetIdx}`, data);
  drawMiniPin(`canvas-pin-${targetIdx}`, data);
  syncBottomCard(targetIdx);
  syncCardPlaneHeight(`card-left-${targetIdx}`, `canvas-left-${targetIdx}`);
  syncCardPlaneHeight(`card-right-${targetIdx}`, `canvas-right-${targetIdx}`);
  refreshTargetTextures(targetIdx);
}

function renderAllLocationCanvases(locationsMap) {
  if (!locationsMap) return;
  lastRenderedLocations = locationsMap;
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
  renderAllLocationCanvases,
  bottomCardY,
  syncBottomCard
};
