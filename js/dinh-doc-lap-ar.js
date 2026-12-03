/**
 * ============================================================================
 * dinh-doc-lap-ar.js - Trải nghiệm AR 3D Dinh Độc Lập (Khung Tường 4:3)
 * ============================================================================
 * Kiến trúc không gian:
 * 1. Quét ảnh Dinh Độc Lập tỉ lệ 4:3 treo thẳng đứng trên tường (hỗ trợ cả bản 1:1 cũ).
 * 2. Dựng 1 mặt phẳng sân khấu vuông góc 90° nhô thẳng ra khỏi bức tường (+Z).
 * 3. Render mô hình 3D GLB Dinh Độc Lập trực tiếp trên mặt phẳng vuông góc đó
 *    (tự động ẩn skybox thừa trong GLB, tự căn giữa, tự chuẩn tỉ lệ).
 * 4. 5 thẻ thông tin nổi kiểu Kivicube (viền màu phát sáng + icon + tiêu đề chấm bi)
 *    với các đường kẻ nét đứt 3D phát sáng chỉ thẳng vào từng bộ phận của Dinh.
 * 5. Hỗ trợ kéo ngang xoay 360°, bấm vào thẻ để xem chi tiết, và chế độ Xem trước 3D.
 */

(function () {
  'use strict';

  // ==========================================================================
  // 1. NÂNG CẤP CAMERA STREAM LÊN 720p HD ĐỂ BẮT ẢNH TƯỜNG 4:3 SIÊU NHẠY
  // ==========================================================================
  if (typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    const _origGUM = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = function (constraints) {
      if (constraints && constraints.video && typeof constraints.video === 'object') {
        constraints.video.width = { ideal: 1280, min: 640 };
        constraints.video.height = { ideal: 720, min: 480 };
      }
      return _origGUM(constraints);
    };
  }

  // ==========================================================================
  // 2. 5 ARCHITECTURAL & HISTORICAL DATA POINTS (ENGLISH UI)
  // ==========================================================================
  const CALLOUT_DATA = [
    {
      id: 'callout-flag',
      title: 'Flagpole & Rooftop',
      shortDesc: 'Features the UH-1 helipad and national flagpole — iconic symbol of Vietnam\'s reunification on April 30, 1975.',
      fullDesc: 'The rooftop of Independence Palace houses the national flagpole and the UH-1 helipad that marked the historic events of April 30, 1975. The roof pavilion is designed after the character symbolizing universal peace and stability.',
      badge: 'April 30, 1975 Symbol',
      accent: '#f59e0b',
      accentSoft: '#fef3c7',
      iconType: 'flag',
      rawAnchor: { x: 16.0, y: 28.0, z: 78.2 },
      cardPos: { x: 0.62, y: 0.42, z: -0.04 },
      cardRot: { x: 0, y: -14, z: 0 },
      cardEdgeOffset: { x: -0.22, y: -0.04, z: 0 }
    },
    {
      id: 'callout-facade',
      title: 'Bamboo Stone Facade',
      shortDesc: 'White stone louvers shaped like bamboo stalks embody Architect Ngo Viet Thu\'s auspicious "Cat" philosophy.',
      fullDesc: 'The front facade is distinguished by its sculpted white stone brise-soleil modeled after stylized bamboo stalks. Architect Ngo Viet Thu wove Eastern feng shui philosophy into modernist engineering to shade sunlight and invite natural airflow.',
      badge: 'Architect Ngo Viet Thu',
      accent: '#a855f7',
      accentSoft: '#f3e8ff',
      iconType: 'facade',
      rawAnchor: { x: -14.0, y: 15.5, z: 77.6 },
      cardPos: { x: -0.62, y: 0.42, z: -0.04 },
      cardRot: { x: 0, y: 14, z: 0 },
      cardEdgeOffset: { x: 0.22, y: -0.04, z: 0 }
    },
    {
      id: 'callout-portico',
      title: 'Ceremonial Portico',
      shortDesc: 'Second-floor ceremonial balcony and flag line leading directly into the 500-seat State Banquet Hall.',
      fullDesc: 'Rising above the grand front steps, the central ceremonial portico connects directly to the opulent State Banquet Hall and Credentials Presentation Room, hosting heads of state and major diplomatic events.',
      badge: 'Central Grand Hall',
      accent: '#06b6d4',
      accentSoft: '#cffafe',
      iconType: 'portico',
      rawAnchor: { x: 16.0, y: 11.5, z: 82.0 },
      cardPos: { x: -0.64, y: 0.12, z: 0.14 },
      cardRot: { x: 0, y: 16, z: 0 },
      cardEdgeOffset: { x: 0.22, y: 0.0, z: 0 }
    },
    {
      id: 'callout-lawn',
      title: 'Crescent Lawn',
      shortDesc: 'Semi-circular green lawn and fountain inside a 12-hectare park, symbolizing vitality and open perspective.',
      fullDesc: 'In front of the palace lies a sweeping crescent-shaped lawn and fountain set within a 12-hectare tree-lined park in the heart of District 1, creating harmonious balance and welcoming energy.',
      badge: '12-Hectare Park',
      accent: '#10b981',
      accentSoft: '#d1fae5',
      iconType: 'lawn',
      rawAnchor: { x: 20.0, y: 2.0, z: 168.0 },
      cardPos: { x: 0.64, y: 0.12, z: 0.14 },
      cardRot: { x: 0, y: -16, z: 0 },
      cardEdgeOffset: { x: -0.22, y: 0.0, z: 0 }
    },
    {
      id: 'callout-hall',
      title: 'Historic Landmark 1966',
      shortDesc: 'Completed in 1966 with over 100 functional rooms, grand staircases, and a reinforced underground bunker.',
      fullDesc: 'Constructed between 1962 and 1966 on the grounds of the former Norodom Palace, the landmark features over 100 ceremonial and working rooms alongside a bomb-proof underground command bunker with original communications gear.',
      badge: '100+ Functional Rooms',
      accent: '#3b82f6',
      accentSoft: '#dbeafe',
      iconType: 'hall',
      rawAnchor: { x: 16.0, y: 2.5, z: 92.0 },
      cardPos: { x: 0.62, y: -0.18, z: 0.28 },
      cardRot: { x: -6, y: -16, z: 0 },
      cardEdgeOffset: { x: -0.22, y: 0.02, z: 0 }
    }
  ];

  // Global state for Independence Palace AR
  const state = {
    isTargetFound: false,
    isPreviewMode: false,
    isAutoRotate: false, // Auto-rotate OFF by default
    targetRotationZ: -Math.PI / 2, // -90° counters 8th Wall's +90° rotation for 720x540 landscape targets
    showCallouts: true,
    openCallouts: [true, true, true, true, true], // Individual toggle state for each of the 5 data points
    anchorHitMeshes: [], // Raycast targets for tapping individual hotspot dots
    isModelLoaded: false,
    activeTargetName: null,
    activeCalloutIdx: -1,
    turntableAngleY: 0,
    targetAngleY: 0,
    isDraggingRotate: false,
    dragStartX: 0,
    dragStartY: 0,
    hasMovedDrag: false
  };

  // ==========================================================================
  // 3. TIỆN ÍCH VẼ CANVAS HIGH-DPI (KIỂU KIVICUBE SẮC NÉT)
  // ==========================================================================
  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    const words = text.split(' ');
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? current + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines - 1) break;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, maxLines);
  }

  /**
   * Vẽ icon kiến trúc mini trong ô vuông bên trái mỗi thẻ Callout (giống hình mẫu)
   */
  function drawCalloutIcon(ctx, type, x, y, size, accent, accentSoft) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, 18);
    ctx.fillStyle = accentSoft;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = accent + '55';
    ctx.stroke();

    const cx = x + size / 2;
    const cy = y + size / 2;

    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (type === 'flag') {
      // Cột cờ & Lá cờ đỏ sao vàng trên mái
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - 24, cy + 42);
      ctx.lineTo(cx - 24, cy - 38);
      ctx.stroke();
      // Lá cờ
      ctx.fillStyle = '#ef4444';
      drawRoundedRect(ctx, cx - 21, cy - 36, 56, 36, 5);
      ctx.fill();
      // Ngôi sao vàng
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        const a2 = a1 + Math.PI / 5;
        const r1 = 11, r2 = 4.8;
        const sx = cx + 7, sy = cy - 18;
        if (i === 0) ctx.moveTo(sx + Math.cos(a1) * r1, sy + Math.sin(a1) * r1);
        else ctx.lineTo(sx + Math.cos(a1) * r1, sy + Math.sin(a1) * r1);
        ctx.lineTo(sx + Math.cos(a2) * r2, sy + Math.sin(a2) * r2);
      }
      ctx.closePath();
      ctx.fill();
      // Bệ mái
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, cx - 44, cy + 28, 88, 16, 6);
      ctx.fill();
    } else if (type === 'facade') {
      // Rèm đá hoa gió hình đốt trúc
      ctx.lineWidth = 5;
      drawRoundedRect(ctx, cx - 44, cy - 34, 88, 68, 8);
      ctx.stroke();
      for (let col = -30; col <= 30; col += 20) {
        ctx.beginPath();
        ctx.moveTo(cx + col, cy - 34);
        ctx.lineTo(cx + col, cy + 34);
        ctx.stroke();
        // Hình đốt trúc cách điệu
        ctx.fillStyle = accent + '40';
        ctx.beginPath();
        ctx.ellipse(cx + col, cy, 5.5, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (type === 'portico') {
      // Khán đài & Bậc thang đối xứng
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, cx - 42, cy - 34, 84, 14, 5);
      ctx.fill();
      ctx.lineWidth = 5;
      for (let col = -30; col <= 30; col += 20) {
        ctx.beginPath();
        ctx.moveTo(cx + col, cy - 20);
        ctx.lineTo(cx + col, cy + 16);
        ctx.stroke();
      }
      // Bậc tam cấp
      drawRoundedRect(ctx, cx - 46, cy + 16, 92, 10, 4);
      ctx.fill();
      drawRoundedRect(ctx, cx - 52, cy + 29, 104, 10, 4);
      ctx.fill();
    } else if (type === 'lawn') {
      // Đài phun nước & Sân cỏ bán nguyệt
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(cx, cy + 36, 46, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      // Tia nước phun lên
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 12);
      ctx.lineTo(cx, cy - 32);
      ctx.moveTo(cx, cy - 6);
      ctx.quadraticCurveTo(cx - 26, cy - 28, cx - 32, cy + 8);
      ctx.moveTo(cx, cy - 6);
      ctx.quadraticCurveTo(cx + 26, cy - 28, cx + 32, cy + 8);
      ctx.stroke();
    } else {
      // Toàn cảnh kiến trúc 1966
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, cx - 46, cy - 16, 92, 46, 6);
      ctx.fill();
      drawRoundedRect(ctx, cx - 22, cy - 34, 44, 18, 5);
      ctx.fill();
      // Cửa sổ sáng
      ctx.fillStyle = '#ffffff';
      for (let wx = -34; wx <= 26; wx += 18) {
        drawRoundedRect(ctx, cx + wx, cy - 6, 10, 14, 2);
        ctx.fill();
        drawRoundedRect(ctx, cx + wx, cy + 12, 10, 10, 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * 1. Render Texture cho 5 Thẻ Thông Tin Nổi (Phong cách Kivicube: Nền trắng bo tròn, viền màu phát sáng, tiêu đề chấm bi)
   */
  function renderCalloutCanvas(canvasId, item) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;   // 760
    const H = canvas.height;  // 340

    ctx.clearRect(0, 0, W, H);

    const pad = 18;
    const cardW = W - pad * 2;
    const cardH = H - pad * 2;

    // 1. Hào quang phát sáng quanh viền màu (Outer Neon Glow)
    ctx.save();
    ctx.shadowColor = item.accent;
    ctx.shadowBlur = 22;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    drawRoundedRect(ctx, pad, pad, cardW, cardH, 30);
    ctx.fill();
    ctx.restore();

    // 2. Viền màu sắc nét dày 7px (giống viền tím / vàng / xanh trong mẫu Kivicube)
    ctx.save();
    drawRoundedRect(ctx, pad, pad, cardW, cardH, 30);
    ctx.lineWidth = 7.5;
    ctx.strokeStyle = item.accent;
    ctx.stroke();
    ctx.restore();

    // 3. Viền sáng nhẹ phía trong
    ctx.save();
    drawRoundedRect(ctx, pad + 6, pad + 6, cardW - 12, cardH - 12, 24);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.stroke();
    ctx.restore();

    // 4. Dòng tiêu đề trên đỉnh với đường chấm bi hai bên (······· Title ·······)
    const headerY = pad + 48;
    ctx.font = '800 32px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillStyle = item.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleWidth = ctx.measureText(item.title).width;
    ctx.fillText(item.title, W / 2, headerY);

    // Vẽ hàng chấm bi 2 bên tiêu đề
    ctx.save();
    ctx.strokeStyle = item.accent + '99';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([4, 7]);
    const leftDotStart = pad + 34;
    const leftDotEnd = W / 2 - titleWidth / 2 - 16;
    if (leftDotEnd > leftDotStart + 10) {
      ctx.beginPath();
      ctx.moveTo(leftDotStart, headerY);
      ctx.lineTo(leftDotEnd, headerY);
      ctx.stroke();
    }
    const rightDotStart = W / 2 + titleWidth / 2 + 16;
    const rightDotEnd = W - pad - 34;
    if (rightDotEnd > rightDotStart + 10) {
      ctx.beginPath();
      ctx.moveTo(rightDotStart, headerY);
      ctx.lineTo(rightDotEnd, headerY);
      ctx.stroke();
    }
    ctx.restore();

    // 5. Ô vuông Icon / Hình minh họa bên trái
    const iconSize = 152;
    const iconX = pad + 30;
    const iconY = pad + 88;
    drawCalloutIcon(ctx, item.iconType, iconX, iconY, iconSize, item.accent, item.accentSoft);

    // 6. Nội dung mô tả bên phải (chữ đậm rõ ràng, dễ đọc qua màn hình điện thoại)
    const textX = iconX + iconSize + 24;
    const textMaxW = W - pad - 30 - textX;
    ctx.font = '600 24px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillStyle = '#1e293b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const lines = wrapLines(ctx, item.shortDesc, textMaxW, 5);
    lines.forEach((line, idx) => {
      ctx.fillText(line, textX, iconY + 4 + idx * 33);
    });

    // 7. Footer hint: "Tap for details ›"
    ctx.font = '700 18px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillStyle = item.accent;
    ctx.textAlign = 'right';
    ctx.fillText('Tap for details ›', W - pad - 30, H - pad - 34);
  }

  /**
   * 2. Render Texture Khung Nền 4:3 Dựng Đứng Trên Tường (Backdrop Board kiểu Kivicube)
   */
  function renderWallBackdropCanvas() {
    const canvas = document.getElementById('canvas-wall-backdrop');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;  // 1280
    const H = canvas.height; // 960 (Exact 4:3!)

    ctx.clearRect(0, 0, W, H);

    const pad = 16;
    const w = W - pad * 2;
    const h = H - pad * 2;

    // Nền kính tối bán trong suốt gradient sang trọng
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, 'rgba(6, 17, 32, 0.80)');
    grad.addColorStop(0.5, 'rgba(10, 26, 44, 0.68)');
    grad.addColorStop(1, 'rgba(5, 22, 28, 0.84)');

    drawRoundedRect(ctx, pad, pad, w, h, 44);
    ctx.fillStyle = grad;
    ctx.fill();

    // Họa tiết lưới kiến trúc mờ bên trong khung 4:3
    ctx.save();
    drawRoundedRect(ctx, pad, pad, w, h, 44);
    ctx.clip();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1.5;
    for (let gx = pad; gx < W; gx += 64) {
      ctx.beginPath();
      ctx.moveTo(gx, pad);
      ctx.lineTo(gx, H - pad);
      ctx.stroke();
    }
    for (let gy = pad; gy < H; gy += 64) {
      ctx.beginPath();
      ctx.moveTo(pad, gy);
      ctx.lineTo(W - pad, gy);
      ctx.stroke();
    }

    // Vầng sáng hào quang phía sau khu vực mô hình 3D
    const radial = ctx.createRadialGradient(W / 2, H * 0.56, 40, W / 2, H * 0.56, 420);
    radial.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
    radial.addColorStop(0.55, 'rgba(6, 182, 212, 0.10)');
    radial.addColorStop(1, 'rgba(6, 182, 212, 0.0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // Viền phát sáng của khung 4:3
    ctx.save();
    drawRoundedRect(ctx, pad, pad, w, h, 44);
    const borderGrad = ctx.createLinearGradient(0, 0, W, H);
    borderGrad.addColorStop(0, 'rgba(16, 185, 129, 0.85)');
    borderGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.65)');
    borderGrad.addColorStop(1, 'rgba(245, 158, 11, 0.80)');
    ctx.lineWidth = 5;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();
    ctx.restore();

    // Header phía trên cùng khung 4:3
    ctx.save();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    drawRoundedRect(ctx, W / 2 - 220, 44, 440, 46, 23);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#6ee7b7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★  DI TÍCH LỊCH SỬ QUỐC GIA ĐẶC BIỆT  ★', W / 2, 67);

    ctx.font = '800 62px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(6, 182, 212, 0.5)';
    ctx.shadowBlur = 18;
    ctx.fillText('DINH ĐỘC LẬP', W / 2, 138);

    ctx.shadowBlur = 0;
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
    ctx.fillText('INDEPENDENCE PALACE  •  TP. HỒ CHÍ MINH  •  FRAME 4:3 AR', W / 2, 186);
    ctx.restore();

    // 4 góc ngắm quang học (Corner Brackets)
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    const b = 52;
    const m = pad + 26;
    // Top-left
    ctx.beginPath(); ctx.moveTo(m, m + b); ctx.lineTo(m, m); ctx.lineTo(m + b, m); ctx.stroke();
    // Top-right
    ctx.beginPath(); ctx.moveTo(W - m - b, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + b); ctx.stroke();
    // Bottom-left
    ctx.beginPath(); ctx.moveTo(m, H - m - b); ctx.lineTo(m, H - m); ctx.lineTo(m + b, H - m); ctx.stroke();
    // Bottom-right
    ctx.beginPath(); ctx.moveTo(W - m - b, H - m); ctx.lineTo(W - m, H - m); ctx.lineTo(W - m, H - m - b); ctx.stroke();
    ctx.restore();
  }

  /**
   * 3. Render Texture Mặt Phẳng Sân Khấu Vuông Góc Nhô Ra Khỏi Tường (+Z)
   */
  function renderPerpendicularStageCanvas() {
    const canvas = document.getElementById('canvas-stage-floor');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;  // 1280
    const H = canvas.height; // 1120

    ctx.clearRect(0, 0, W, H);

    const pad = 18;
    const w = W - pad * 2;
    const h = H - pad * 2;

    // 1. Nền kính hologram sâu và hiện đại
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, 'rgba(7, 20, 36, 0.90)');
    bgGrad.addColorStop(0.55, 'rgba(10, 30, 48, 0.82)');
    bgGrad.addColorStop(1, 'rgba(6, 24, 38, 0.92)');

    drawRoundedRect(ctx, pad, pad, w, h, 38);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // 2. Lưới tọa độ kiến trúc & Vòng tròn định vị 360° dưới chân Dinh Độc Lập
    ctx.save();
    drawRoundedRect(ctx, pad, pad, w, h, 38);
    ctx.clip();

    // Grid vuông
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1.5;
    for (let x = pad; x <= W - pad; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, pad); ctx.lineTo(x, H - pad); ctx.stroke();
    }
    for (let y = pad; y <= H - pad; y += 64) {
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
    }

    // Concentric compass rings (sized cleanly for 1280x960 4:3 base)
    const cx = W / 2;
    const cy = H * 0.48;
    [175, 275, 370].forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = idx === 2 ? 'rgba(16, 185, 129, 0.42)' : 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = idx === 2 ? 3 : 2;
      if (idx === 1) ctx.setLineDash([12, 10]);
      else ctx.setLineDash([]);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Soft drop shadow beneath model
    const shadow = ctx.createRadialGradient(cx, cy, 35, cx, cy, 340);
    shadow.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    shadow.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // 3. Glowing outer border
    ctx.save();
    drawRoundedRect(ctx, pad, pad, w, h, 38);
    ctx.lineWidth = 6;
    const edgeGrad = ctx.createLinearGradient(0, 0, W, H);
    edgeGrad.addColorStop(0, '#10b981');
    edgeGrad.addColorStop(0.5, '#06b6d4');
    edgeGrad.addColorStop(1, '#f59e0b');
    ctx.strokeStyle = edgeGrad;
    ctx.stroke();
    ctx.restore();

    // 4. Front edge label (English)
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#a5f3fc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('◆  INDEPENDENCE PALACE 3D  •  SWIPE TO ROTATE 360°  ◆', W / 2, H - 50);
  }

  /**
   * Vẽ toàn bộ Canvas textures và ép Three.js cập nhật GPU texture ngay lập tức
   */
  function refreshThreeCanvasMaps() {
    const ids = [
      'ddl-stage-top',
      'callout-card-0',
      'callout-card-1',
      'callout-card-2',
      'callout-card-3',
      'callout-card-4'
    ];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.object3D) {
        el.object3D.traverse((ch) => {
          if (ch.isMesh && ch.material && ch.material.map) {
            ch.material.map.needsUpdate = true;
          }
        });
      }
    });
  }

  function renderAllTextures() {
    renderPerpendicularStageCanvas();
    CALLOUT_DATA.forEach((item, idx) => {
      renderCalloutCanvas(`canvas-callout-${idx}`, item);
    });
    refreshThreeCanvasMaps();
  }

  // ==========================================================================
  // 4. A-FRAME COMPONENT: CHUẨN HOÁ GLB & CẮM ĐƯỜNG NÉT ĐỨT 3D PHÁT SÁNG
  // ==========================================================================
  if (typeof AFRAME !== 'undefined') {
    /**
     * Component gắn lên entity chứa GLB Dinh Độc Lập:
     * - Ẩn mặt phẳng skybox thừa (Object_33 / white-cloud-blue-sky-sea)
     * - Tự căn giữa X/Z và đặt đáy model chạm đúng y = 0 trên mặt phẳng vuông góc
     * - Tạo 5 điểm neo phát sáng (Anchor Spheres) đúng vị trí từng chi tiết kiến trúc
     * - Tạo 5 đường kẻ nét đứt 3D bằng ống trụ phát sáng nối từ model -> 5 thẻ thông tin
     */
    AFRAME.registerComponent('dinh-doc-lap-stage', {
      init: function () {
        this.anchors = [];
        this.dashGroups = [];
        this.cardEntities = [];
        this.modelReady = false;
        this.pulseTime = 0;

        this.tmpStartWorld = new THREE.Vector3();
        this.tmpEndWorld = new THREE.Vector3();
        this.tmpStartLocal = new THREE.Vector3();
        this.tmpEndLocal = new THREE.Vector3();
        this.tmpDir = new THREE.Vector3();
        this.tmpMid = new THREE.Vector3();
        this.upVec = new THREE.Vector3(0, 1, 0);

        this.stageGroupEl = document.getElementById('ddl-stage-group');
        this.turntableEl = document.getElementById('ddl-model-turntable');
        this.modelEl = document.getElementById('ddl-glb-model');
        this.linesContainer = document.getElementById('ddl-leader-lines');

        // Tạo 5 nhóm nét đứt 3D (mỗi đường gồm 11 thanh capsule phát sáng rõ nét trên mọi GPU/iOS)
        this.buildDashedLines();

        if (this.modelEl) {
          this.modelEl.addEventListener('model-loaded', (e) => {
            this.onModelLoaded(e.detail.model);
          });
          this.modelEl.addEventListener('model-error', (err) => {
            console.error('❌ Failed to load Independence Palace GLB:', err);
            const loadingText = document.getElementById('model-loading-text');
            if (loadingText) loadingText.textContent = 'Failed to load 3D model. Please reload.';
          });
          // Nếu model đã nạp xong từ trước khi component init
          const existingMesh = this.modelEl.getObject3D('mesh');
          if (existingMesh) {
            this.onModelLoaded(existingMesh);
          }
        }
      },

      buildDashedLines: function () {
        const containerObj = this.linesContainer ? this.linesContainer.object3D : this.el.object3D;
        const SEGMENTS = 11;

        CALLOUT_DATA.forEach((item, idx) => {
          const cardEl = document.getElementById(`callout-card-${idx}`);
          this.cardEntities.push(cardEl);

          const group = new THREE.Group();
          const color = new THREE.Color(item.accent);
          const dashMat = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 0.95
          });
          const dashGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 1.0, 6);

          const segMeshes = [];
          for (let s = 0; s < SEGMENTS; s++) {
            const m = new THREE.Mesh(dashGeo, dashMat);
            group.add(m);
            segMeshes.push(m);
          }

          // Hạt cầu nhỏ phát sáng tại đầu nối vào viền thẻ
          const tipMat = new THREE.MeshBasicMaterial({ color: color });
          const tipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), tipMat);
          group.add(tipMesh);

          containerObj.add(group);
          this.dashGroups.push({
            group,
            segMeshes,
            tipMesh,
            item,
            cardEl
          });
        });
      },

      onModelLoaded: function (rootMesh) {
        if (!rootMesh || this.modelReady) return;

        // 1. Ẩn skybox phẳng thừa (white-cloud-blue-sky-sea / Object_33) để không che Camera AR
        rootMesh.traverse((child) => {
          if (child.isMesh) {
            const matName = (child.material && child.material.name) ? child.material.name.toLowerCase() : '';
            const nodeName = (child.name || '').toLowerCase();
            if (
              matName.includes('sky') ||
              matName.includes('cloud') ||
              nodeName === 'object_33'
            ) {
              child.visible = false;
              return;
            }
            // Cải thiện độ tương phản màu sắc dưới ánh sáng WebAR
            if (child.material) {
              child.material.needsUpdate = true;
              if (typeof child.material.roughness === 'number') {
                child.material.roughness = Math.min(child.material.roughness, 0.85);
              }
            }
          }
        });

        // 2. Tính Bounding Box độc lập với parent hierarchy
        // Cô lập rootMesh trong 1 Group trung gian có scale=1, pos=0, rot=0 để matrixWorld không bị scale=0 của cha làm sập
        const dummyGroup = new THREE.Group();
        dummyGroup.add(rootMesh);
        rootMesh.scale.set(1, 1, 1);
        rootMesh.position.set(0, 0, 0);
        rootMesh.rotation.set(0, 0, 0);
        dummyGroup.updateMatrixWorld(true);

        const box = new THREE.Box3();
        rootMesh.traverse((child) => {
          if (child.isMesh && child.visible) {
            box.expandByObject(child);
          }
        });

        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        // Fallback an toàn tuyệt đối nếu box bị rỗng hoặc bất thường
        // Kích thước thật đo chính xác từ file GLB: [158.82, 29.77, 221.63], center: [16.09, 14.58, 123.65], min.y = -0.304
        if (size.x < 1 || size.z < 1) {
          size.set(158.820, 29.767, 221.628);
          center.set(16.092, 14.579, 123.650);
          box.min.set(-63.318, -0.304, 12.836);
        }

        // Đưa rootMesh trở lại container A-Frame của nó
        if (this.modelEl && this.modelEl.object3D) {
          this.modelEl.object3D.add(rootMesh);
        }

        // Normalize size: targetSpan = 0.68m on the 1.0 x 0.75 base (fits cleanly during 360° rotation)
        const maxHorizontal = Math.max(size.x, size.z);
        const targetSpan = 0.68;
        const scaleFactor = targetSpan / maxHorizontal;
        // Slight vertical lift (1.15x) so facade & flagpole details pop clearly
        const scaleY = scaleFactor * 1.15;

        // Apply scale and center at (0, 0, 0) with base flush on y = 0
        rootMesh.scale.set(scaleFactor, scaleY, scaleFactor);
        rootMesh.position.set(
          -center.x * scaleFactor,
          -box.min.y * scaleY,
          -center.z * scaleFactor
        );

        console.log(
          `🏛️ [Independence Palace 3D]: Normalized! Raw size=(${size.x.toFixed(1)}, ${size.y.toFixed(1)}, ${size.z.toFixed(1)}), scaleFactor=${scaleFactor.toFixed(6)}`
        );

        // 3. Place 5 clickable glowing hotspot anchors on the 3D model
        if (this.anchors) {
          this.anchors.forEach((a) => {
            if (a.group && a.group.parent) a.group.parent.remove(a.group);
          });
        }
        this.anchors = [];
        state.anchorHitMeshes = [];
        const turntableObj = this.turntableEl ? this.turntableEl.object3D : null;
        if (!turntableObj) return;

        CALLOUT_DATA.forEach((item, idx) => {
          const ax = (item.rawAnchor.x - center.x) * scaleFactor;
          const ay = (item.rawAnchor.y - box.min.y) * scaleY;
          const az = (item.rawAnchor.z - center.z) * scaleFactor;

          const anchorGroup = new THREE.Group();
          anchorGroup.position.set(ax, ay, az);

          const color = new THREE.Color(item.accent);

          // Glowing white core
          const core = new THREE.Mesh(
            new THREE.SphereGeometry(0.014, 14, 14),
            new THREE.MeshBasicMaterial({ color: 0xffffff })
          );
          core.userData.anchorIdx = idx;
          anchorGroup.add(core);

          // Colored pulsing halo
          const haloMat = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 0.6
          });
          const halo = new THREE.Mesh(
            new THREE.SphereGeometry(0.025, 14, 14),
            haloMat
          );
          halo.userData.anchorIdx = idx;
          anchorGroup.add(halo);

          // Generous invisible touch hit-sphere so tapping each dot on mobile is effortless
          const hitSphere = new THREE.Mesh(
            new THREE.SphereGeometry(0.058, 10, 10),
            new THREE.MeshBasicMaterial({
              transparent: true,
              opacity: 0.0,
              depthWrite: false
            })
          );
          hitSphere.userData.anchorIdx = idx;
          anchorGroup.add(hitSphere);
          state.anchorHitMeshes.push(hitSphere);

          turntableObj.add(anchorGroup);
          this.anchors.push({ group: anchorGroup, halo, haloMat, core });
        });

        this.modelReady = true;
        state.isModelLoaded = true;

        // Ẩn thanh loading model
        const loadingPill = document.getElementById('model-loading-pill');
        if (loadingPill) {
          loadingPill.classList.add('loaded');
          setTimeout(() => loadingPill.classList.add('hidden'), 600);
        }
      },

      tick: function (time, delta) {
        const dt = Math.min(delta || 16, 50) / 1000;
        this.pulseTime += dt * 3.2;

        // 1. Xoay mượt bệ mô hình 3D (Auto-rotate hoặc người dùng vuốt ngang)
        if (this.turntableEl && this.turntableEl.object3D) {
          if (state.isAutoRotate && !state.isDraggingRotate) {
            state.targetAngleY += dt * 0.42;
          }
          state.turntableAngleY += (state.targetAngleY - state.turntableAngleY) * 0.14;
          this.turntableEl.object3D.rotation.y = state.turntableAngleY;
        }

        if (!this.modelReady || this.anchors.length === 0) return;

        // 2. Per-point visibility for each callout card & dashed leader line
        const calloutsGroup = document.getElementById('ddl-callouts-group');
        if (calloutsGroup) {
          calloutsGroup.object3D.visible = true;
        }
        if (this.linesContainer) {
          this.linesContainer.object3D.visible = true;
        }

        // 3. Update anchor pulse & active 3D dashed leader lines in real time
        const containerObj = this.linesContainer ? this.linesContainer.object3D : this.el.object3D;
        containerObj.updateMatrixWorld(true);

        for (let i = 0; i < this.dashGroups.length; i++) {
          const dg = this.dashGroups[i];
          const anchor = this.anchors[i];
          if (!anchor || !dg.cardEl || !dg.cardEl.object3D) continue;

          const isOpen = !!state.openCallouts[i];

          // Anchor dot stays visible so user can tap it anytime to open/close its info card
          const pulse = isOpen
            ? 1.0 + Math.sin(this.pulseTime + i * 1.1) * 0.25
            : 0.88 + Math.sin(this.pulseTime * 0.7 + i * 1.1) * 0.12;
          anchor.halo.scale.set(pulse, pulse, pulse);
          if (anchor.haloMat) {
            anchor.haloMat.opacity = isOpen ? 0.62 : 0.32;
          }

          dg.cardEl.object3D.visible = isOpen;
          dg.group.visible = isOpen;
          if (!isOpen) continue;

          // Điểm bắt đầu: Tâm hạt neo gắn trên mô hình 3D
          anchor.group.getWorldPosition(this.tmpStartWorld);

          // Điểm kết thúc: Mép viền của thẻ thông tin tương ứng
          const edge = dg.item.cardEdgeOffset;
          this.tmpEndWorld.set(edge.x, edge.y, edge.z);
          dg.cardEl.object3D.updateMatrixWorld(true);
          dg.cardEl.object3D.localToWorld(this.tmpEndWorld);

          // Chuyển về toạ độ cục bộ của container chứa đường nét đứt
          this.tmpStartLocal.copy(this.tmpStartWorld);
          this.tmpEndLocal.copy(this.tmpEndWorld);
          containerObj.worldToLocal(this.tmpStartLocal);
          containerObj.worldToLocal(this.tmpEndLocal);

          // Đặt hạt cầu nhỏ ở đầu nối vào thẻ
          dg.tipMesh.position.copy(this.tmpEndLocal);

          // Phân bố 11 đoạn nét đứt phát sáng dọc theo đoạn thẳng Start -> End
          this.tmpDir.subVectors(this.tmpEndLocal, this.tmpStartLocal);
          const totalLen = this.tmpDir.length();
          if (totalLen < 0.001) continue;

          const dirNorm = this.tmpDir.clone().divideScalar(totalLen);
          const quat = new THREE.Quaternion().setFromUnitVectors(this.upVec, dirNorm);

          const count = dg.segMeshes.length;
          const step = totalLen / count;
          const dashLen = step * 0.56;

          for (let s = 0; s < count; s++) {
            const seg = dg.segMeshes[s];
            const t = (s + 0.5) / count;
            this.tmpMid.lerpVectors(this.tmpStartLocal, this.tmpEndLocal, t);
            seg.position.copy(this.tmpMid);
            seg.quaternion.copy(quat);
            seg.scale.set(1, dashLen, 1);
          }
        }
      }
    });
  }

  // ==========================================================================
  // 5. KHỞI TẠO 8TH WALL SLAM ENGINE (HỖ TRỢ CẢ 4:3 MỚI VÀ 1:1 CŨ)
  // ==========================================================================
  function init8thWallTargets() {
    if (typeof XR8 === 'undefined' || !XR8.XrController) return;

    Promise.all([
      fetch('./image-targets/dinhdoclap-43.json').then((r) => r.json()).catch(() => null),
      fetch('./image-targets/target-1.json').then((r) => r.json()).catch(() => null)
    ]).then(([target43, target11]) => {
      const list = [];
      if (target43) list.push(target43);
      if (target11) list.push(target11);

      if (list.length > 0) {
        XR8.XrController.configure({ imageTargetData: list });
        console.log(`✨ [Dinh Độc Lập AR]: Đã nạp ${list.length} ảnh mục tiêu (Ưu tiên Khung Tường 4:3)!`);
      }
    });
  }

  if (typeof window !== 'undefined') {
    if (window.XR8) init8thWallTargets();
    else window.addEventListener('xrloaded', init8thWallTargets);
  }

  // ==========================================================================
  // 6. ĐIỀU KHIỂN CHÍNH: TRACKING, PREVIEW MODE, POPUP CHI TIẾT & TƯƠNG TÁC
  // ==========================================================================
  window.addEventListener('DOMContentLoaded', () => {
    renderAllTextures();

    const statusDot = document.getElementById('ddl-status-dot');
    const statusText = document.getElementById('ddl-status-text');
    const reticle = document.getElementById('ddl-reticle');
    const sceneEl = document.querySelector('a-scene');

    const rootStage = document.getElementById('ddl-ar-root');
    const target43El = document.getElementById('target-ddl-43');
    const target11El = document.getElementById('target-ddl-11');
    const previewAnchor = document.getElementById('ddl-preview-anchor');

    const btnPreview = document.getElementById('btn-preview-3d');
    const btnRotate = document.getElementById('btn-auto-rotate');
    const btnCallouts = document.getElementById('btn-toggle-callouts');

    const detailDrawer = document.getElementById('callout-detail-drawer');
    const btnCloseDrawer = document.getElementById('btn-close-drawer');

    // Đảm bảo vẽ lại sắc nét sau khi A-Frame scene và Google Fonts đã nạp xong
    if (sceneEl) {
      if (sceneEl.hasLoaded) {
        setTimeout(renderAllTextures, 150);
      } else {
        sceneEl.addEventListener('loaded', () => {
          setTimeout(renderAllTextures, 150);
        });
      }
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        renderAllTextures();
      });
    }

    // Gắn Three.js Object3D của rootStage sang đúng anchor (KHÔNG reparent DOM để tránh reload 27MB GLB!)
    function attachSceneTo(parentEl, show) {
      if (!rootStage || !parentEl || !rootStage.object3D || !parentEl.object3D) return;
      if (rootStage.object3D.parent !== parentEl.object3D) {
        parentEl.object3D.add(rootStage.object3D);
        rootStage.object3D.position.set(0, 0, 0);
      }

      // Đặt rotation Z theo state.targetRotationZ (mặc định 0 rad = 0 độ, thẳng đứng)
      const degZ = THREE.MathUtils.radToDeg(state.targetRotationZ);
      if (parentEl.id === 'target-ddl-43' || parentEl.id === 'target-ddl-11') {
        rootStage.object3D.rotation.set(0, 0, state.targetRotationZ);
        rootStage.setAttribute('rotation', `0 0 ${degZ}`);
      } else {
        rootStage.object3D.rotation.set(0, 0, 0);
        rootStage.setAttribute('rotation', '0 0 0');
      }

      if (show) {
        rootStage.setAttribute('visible', 'true');
        rootStage.object3D.visible = true;
        refreshThreeCanvasMaps();
      } else {
        rootStage.setAttribute('visible', 'false');
        rootStage.object3D.visible = false;
        // KHÔNG set scale="0 0 0" vì sẽ làm hỏng matrix tính toán của Three.js
      }
    }

    // Xử lý tìm thấy ảnh trên tường (hỗ trợ cả 4:3 và 1:1)
    function bindTargetEvents(targetEl, labelName) {
      if (!targetEl) return;

      const onFound = (e) => {
        if (state.isPreviewMode) return;
        state.isTargetFound = true;
        state.activeTargetName = labelName;

        // Gắn mô hình 3D + mặt phẳng vuông góc lên đúng target vừa quét
        attachSceneTo(targetEl, true);

        // Hiệu ứng bung lò xo mượt mà khi quét trúng tường (scale từ 0.75 -> 1.0)
        rootStage.removeAttribute('animation__pop');
        rootStage.setAttribute('scale', '0.75 0.75 0.75');
        rootStage.setAttribute(
          'animation__pop',
          'property: scale; to: 1 1 1; dur: 450; easing: easeOutBack'
        );

        if (statusDot) statusDot.classList.add('active');
        if (statusText) statusText.textContent = `🏛️ Đã nhận diện Dinh Độc Lập (${labelName})`;
        if (reticle) reticle.classList.add('hidden');
        if (navigator.vibrate) navigator.vibrate(25);
      };

      const onLost = () => {
        if (state.isPreviewMode) return;
        if (state.activeTargetName !== labelName) return;

        state.isTargetFound = false;
        state.activeTargetName = null;
        attachSceneTo(targetEl, false);

        if (statusDot) statusDot.classList.remove('active');
        if (statusText) statusText.textContent = '📷 Hướng camera vào ảnh Dinh Độc Lập (4:3) trên tường';
        if (reticle) reticle.classList.remove('hidden');
      };

      targetEl.addEventListener('xrextrasfound', onFound);
      targetEl.addEventListener('targetFound', onFound);
      targetEl.addEventListener('xrextraslost', onLost);
      targetEl.addEventListener('targetLost', onLost);
    }

    bindTargetEvents(target43El, 'Khung 4:3');
    bindTargetEvents(target11El, 'Khung 1:1');

    // Nút Chế độ Xem trước 3D (Preview Mode — xem trước không gian không cần quét)
    if (btnPreview) {
      btnPreview.addEventListener('click', (e) => {
        e.stopPropagation();
        state.isPreviewMode = !state.isPreviewMode;
        btnPreview.classList.toggle('active', state.isPreviewMode);

        if (state.isPreviewMode) {
          attachSceneTo(previewAnchor, true);
          rootStage.removeAttribute('animation__pop');
          rootStage.setAttribute('scale', '0.75 0.75 0.75');
          rootStage.setAttribute(
            'animation__pop',
            'property: scale; to: 1 1 1; dur: 450; easing: easeOutBack'
          );
          if (statusDot) statusDot.classList.add('active');
          if (statusText) statusText.textContent = '👁️ Chế độ xem trước 3D • Vuốt ngang để xoay';
          if (reticle) reticle.classList.add('hidden');
          btnPreview.innerHTML = '<span>📷</span><span id="txt-preview">Quét AR</span>';
        } else {
          attachSceneTo(target43El, false);
          if (statusDot) statusDot.classList.remove('active');
          if (statusText) statusText.textContent = '📷 Hướng camera vào ảnh Dinh Độc Lập (4:3) trên tường';
          if (reticle) reticle.classList.remove('hidden');
          btnPreview.innerHTML = '<span>👁️</span><span id="txt-preview">Xem trước 3D</span>';
        }
        if (navigator.vibrate) navigator.vibrate(15);
      });
    }

    // Helper to sync the global Info button with individual point states
    function syncInfoButtonUI() {
      const anyOpen = state.openCallouts.some(Boolean);
      state.showCallouts = anyOpen;
      if (btnCallouts) {
        btnCallouts.classList.toggle('active', anyOpen);
        btnCallouts.innerHTML = anyOpen
          ? '<span id="txt-callouts">Info: ON</span>'
          : '<span id="txt-callouts">Info: OFF</span>';
      }
    }

    // Toggle 360° Auto-Rotate (OFF by default, text only)
    if (btnRotate) {
      btnRotate.addEventListener('click', (e) => {
        e.stopPropagation();
        state.isAutoRotate = !state.isAutoRotate;
        btnRotate.classList.toggle('active', state.isAutoRotate);
        btnRotate.innerHTML = state.isAutoRotate
          ? '<span id="txt-rotate">Rotate: ON</span>'
          : '<span id="txt-rotate">Rotate: OFF</span>';
        if (navigator.vibrate) navigator.vibrate(15);
      });
    }

    // Toggle All Info Cards ON/OFF (text only)
    if (btnCallouts) {
      btnCallouts.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextOpen = !state.openCallouts.some(Boolean);
        state.openCallouts = state.openCallouts.map(() => nextOpen);
        syncInfoButtonUI();
        if (navigator.vibrate) navigator.vibrate(15);
      });
    }

    // Drawer chi tiết khi chạm vào bất kỳ thẻ Callout nào
    function openCalloutDetail(idx) {
      const item = CALLOUT_DATA[idx];
      if (!item || !detailDrawer) return;

      state.activeCalloutIdx = idx;
      const badgeEl = document.getElementById('drawer-badge');
      const titleEl = document.getElementById('drawer-title');
      const descEl = document.getElementById('drawer-desc');

      if (badgeEl) {
        badgeEl.textContent = item.badge;
        badgeEl.style.color = item.accent;
        badgeEl.style.borderColor = item.accent + '66';
        badgeEl.style.background = item.accent + '1c';
      }
      if (titleEl) titleEl.textContent = item.title;
      if (descEl) descEl.textContent = item.fullDesc;

      detailDrawer.classList.add('open');
      if (navigator.vibrate) navigator.vibrate(20);
    }

    function closeCalloutDetail() {
      if (detailDrawer) detailDrawer.classList.remove('open');
      state.activeCalloutIdx = -1;
    }

    if (btnCloseDrawer) {
      btnCloseDrawer.addEventListener('click', closeCalloutDetail);
    }
    if (detailDrawer) {
      detailDrawer.addEventListener('click', (e) => {
        if (e.target === detailDrawer) closeCalloutDetail();
      });
    }

    // ========================================================================
    // 7. TƯƠNG TÁC VUỐT NGANG XOAY 360° + CHẠM THẺ CALLOUT ĐỂ MỞ THÔNG TIN
    // ========================================================================
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();

    function checkCalloutTap(clientX, clientY) {
      if (!sceneEl || !sceneEl.camera) return;
      if (!state.isTargetFound && !state.isPreviewMode) return;

      const canvas = sceneEl.canvas;
      let x = clientX, y = clientY, w = window.innerWidth, h = window.innerHeight;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        x = clientX - rect.left;
        y = clientY - rect.top;
        w = rect.width;
        h = rect.height;
      }

      pointerNDC.x = (x / w) * 2 - 1;
      pointerNDC.y = -(y / h) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, sceneEl.camera);

      // 1. Check hotspot anchor points on the 3D model first -> toggle that individual point's card ON/OFF
      if (state.anchorHitMeshes && state.anchorHitMeshes.length > 0) {
        const anchorHits = raycaster.intersectObjects(state.anchorHitMeshes, false);
        if (anchorHits.length > 0 && anchorHits[0].object.userData.anchorIdx !== undefined) {
          const idx = anchorHits[0].object.userData.anchorIdx;
          state.openCallouts[idx] = !state.openCallouts[idx];
          syncInfoButtonUI();
          if (navigator.vibrate) navigator.vibrate(18);
          return;
        }
      }

      // 2. Check visible callout cards -> open detail drawer
      const meshes = [];
      CALLOUT_DATA.forEach((_, idx) => {
        if (!state.openCallouts[idx]) return;
        const cardEl = document.getElementById(`callout-card-${idx}`);
        if (cardEl && cardEl.object3D && cardEl.object3D.visible) {
          cardEl.object3D.traverse((ch) => {
            if (ch.isMesh) {
              ch.userData.calloutIdx = idx;
              meshes.push(ch);
            }
          });
        }
      });

      const hits = raycaster.intersectObjects(meshes, true);
      if (hits.length > 0 && hits[0].object.userData.calloutIdx !== undefined) {
        openCalloutDetail(hits[0].object.userData.calloutIdx);
      }
    }

    // Tương tác chạm logo TuananhDo ở góc dưới bên trái để xoay 90° nếu cần đổi hướng
    const brandLogo = document.getElementById('ddl-brand-logo');
    if (brandLogo) {
      const rotSteps = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
      let rotIdx = 0;
      brandLogo.addEventListener('click', (e) => {
        e.stopPropagation();
        rotIdx = (rotIdx + 1) % rotSteps.length;
        state.targetRotationZ = rotSteps[rotIdx];
        const degZ = THREE.MathUtils.radToDeg(state.targetRotationZ);
        if (rootStage && rootStage.object3D && (state.isTargetFound || !state.isPreviewMode)) {
          rootStage.object3D.rotation.set(0, 0, state.targetRotationZ);
          rootStage.setAttribute('rotation', `0 0 ${degZ}`);
        }
        if (navigator.vibrate) navigator.vibrate(20);
      });
    }

    window.addEventListener('pointerdown', (e) => {
      if (e.target && (e.target.closest('.ddl-bottom-hud') || e.target.closest('#ddl-brand-logo') || e.target.closest('.callout-detail-drawer'))) {
        return;
      }
      state.isDraggingRotate = true;
      state.dragStartX = e.clientX;
      state.dragStartY = e.clientY;
      state.hasMovedDrag = false;
    });

    window.addEventListener('pointermove', (e) => {
      if (!state.isDraggingRotate) return;
      const dx = e.clientX - state.dragStartX;
      const dy = e.clientY - state.dragStartY;
      if (Math.hypot(dx, dy) > 8) {
        state.hasMovedDrag = true;
      }
      if (state.hasMovedDrag) {
        state.targetAngleY += dx * 0.0085;
        state.dragStartX = e.clientX;
        state.dragStartY = e.clientY;
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!state.isDraggingRotate) return;
      state.isDraggingRotate = false;
      if (!state.hasMovedDrag) {
        checkCalloutTap(e.clientX, e.clientY);
      }
    });

    // Hỗ trợ mở thẳng chế độ xem trước nếu URL có ?preview=1
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview') === '1' && btnPreview) {
      setTimeout(() => btnPreview.click(), 400);
    }
  });
})();
