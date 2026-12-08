/**
 * ============================================================================
 * ar-app.js - Bộ Điều Khiển Chính WebAR Không Gian (MindAR + A-Frame)
 * ============================================================================
 * Chức năng:
 * - Khởi tạo dữ liệu từ SQLite API hoặc offline fallback
 * - Quản lý vòng đời Camera AR an toàn (chống xung đột trên iOS Safari)
 * - Lắng nghe sự kiện theo dõi đa mục tiêu (quét tối đa 2 ảnh cùng lúc)
 * - Tự động co giãn giao diện 3D responsive theo màn hình điện thoại
 * - Tối ưu hoá triệt để: Chống rò rỉ bộ nhớ, chống giật modal, bám dính siêu mượt 60 FPS
 */

const FALLBACK_TARGET_IMAGES = {
  0: 'assets/card-hoian.jpg',
  1: 'assets/card-dinhdoclap.jpg',
  2: 'assets/card-benthanh.jpg',
  3: 'assets/card-hanoi.jpg',
  4: 'assets/card-halong.jpg'
};

// ============================================================================
// 1. NÂNG CẤP CAMERA STREAM LÊN 720p HD (BÍ QUYẾT BÁM DÍNH SẮC NÉT NHƯ STORIES AR)
// ============================================================================
// Mặc định MindAR chỉ yêu cầu camera thông thường (thường bị trình duyệt ép về 640x480).
// Nâng lên 720p HD (1280x720) giúp độ phân giải điểm ảnh tăng gấp 3 lần,
// thuật toán nhận diện điểm đặc trưng (keypoints) với độ chính xác sub-pixel,
// loại bỏ hoàn toàn hiện tượng trượt gốc (homography slip).
if (typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
  const _origGUM = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = function (constraints) {
    if (constraints && constraints.video) {
      if (typeof constraints.video === 'object') {
        constraints.video.width = { ideal: 1280, min: 640 };
        constraints.video.height = { ideal: 720, min: 480 };
      }
    }
    return _origGUM(constraints);
  };
}

// ============================================================================
// 2. HỆ THỐNG ANCHOR LOCK VỮNG CHẮC 60 FPS (DYNAMIC HYSTERESIS ANCHOR LOCK)
// ============================================================================
// Khắc phục triệt để hiện tượng thẻ bị "trôi lết / bồng bềnh" khi ngắm vào ảnh:
// - Khi người dùng giữ máy tương đối yên: KHÓA CỨNG MA TRẬN 100% (Đóng đinh vào ảnh).
// - Khi người dùng lia máy: Mở khóa và bắt dính tức thì với tốc độ cao (Zero-lag).

const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
const isAuthorMode = urlParams ? urlParams.get('mode') === 'author' : false;

(function initStabilization() {
  if (typeof AFRAME === 'undefined' || isAuthorMode) {
    if (isAuthorMode) {
      console.log('📌 [AR Tracking]: Đang chạy chế độ NGUYÊN BẢN TÁC GIẢ (Author Raw Mode - MindAR defaults)');
    }
    return;
  }

  const targetComp = AFRAME.components['mindar-image-target'];
  if (!targetComp || !targetComp.Component) {
    console.warn('⚠️ [AR Stabilizer]: Không tìm thấy component mindar-image-target để áp dụng khử rung.');
    return;
  }

  const originalInit = targetComp.Component.prototype.init;
  const originalUpdateWorldMatrix = targetComp.Component.prototype.updateWorldMatrix;

  targetComp.Component.prototype.init = function () {
    originalInit.call(this);

    // Vector và Quaternion lưu trữ mục tiêu từ MindAR (15-25 FPS)
    this.targetPos = new AFRAME.THREE.Vector3();
    this.targetQuat = new AFRAME.THREE.Quaternion();
    this.targetScale = new AFRAME.THREE.Vector3(1, 1, 1);

    // Vector và Quaternion mượt mà hiển thị trên màn hình (60-120 FPS)
    this.currentPos = new AFRAME.THREE.Vector3();
    this.currentQuat = new AFRAME.THREE.Quaternion();
    this.currentScale = new AFRAME.THREE.Vector3(1, 1, 1);

    this.tempMat = new AFRAME.THREE.Matrix4();
    this.hasInitialPose = false;
    this.isTrackingVisible = false;
    this.isAnchorLocked = false;

    // Đăng ký component này vào chu kỳ render 60 FPS của A-Frame
    if (this.el && this.el.sceneEl && this.el.sceneEl.addBehavior) {
      this.el.sceneEl.addBehavior(this);
    }
  };

  targetComp.Component.prototype.updateWorldMatrix = function (worldMatrix) {
    this.el.emit('targetUpdate');
    if (!this.el.object3D.visible && worldMatrix !== null) {
      this.el.emit('targetFound');
    } else if (this.el.object3D.visible && worldMatrix === null) {
      this.el.emit('targetLost');
    }

    if (worldMatrix === null) {
      this.isTrackingVisible = false;
      this.hasInitialPose = false;
      this.isAnchorLocked = false;
      this.el.object3D.visible = false;
      this.el.object3D.matrix = this.invisibleMatrix;
      this.el.object3D.matrixWorldNeedsUpdate = true;
      return;
    }

    this.isTrackingVisible = true;
    this.el.object3D.visible = true;

    // Tính toán ma trận mục tiêu
    this.tempMat.elements = worldMatrix;
    this.tempMat.multiply(this.postMatrix);
    this.tempMat.decompose(this.targetPos, this.targetQuat, this.targetScale);

    // Snap tức thì ở khung hình đầu tiên để không có độ trễ xuất hiện
    if (!this.hasInitialPose) {
      this.currentPos.copy(this.targetPos);
      this.currentQuat.copy(this.targetQuat);
      this.currentScale.copy(this.targetScale);
      this.hasInitialPose = true;
      this.isAnchorLocked = true; // Khóa cứng ngay từ đầu
      this.el.object3D.matrix.compose(this.currentPos, this.currentQuat, this.currentScale);
      this.el.object3D.matrixWorldNeedsUpdate = true;
    }
  };

  targetComp.Component.prototype.tick = function (time, timeDelta) {
    if (!this.isTrackingVisible || !this.hasInitialPose) return;

    // Giới hạn delta time giữa 1ms và 100ms
    const dt = Math.min(Math.max((timeDelta || 16.6) / 1000, 0.001), 0.1);

    // 1. Tính độ lệch vị trí (khoảng cách Euclid)
    const posDist = this.currentPos.distanceTo(this.targetPos);

    // 2. Tính độ lệch góc xoay Quaternion (rad)
    const dot = Math.abs(this.currentQuat.dot(this.targetQuat));
    const clampedDot = Math.min(Math.max(dot, -1.0), 1.0);
    const angleDiff = 2 * Math.acos(clampedDot);

    // 3. ROCK-SOLID HYSTERESIS ANCHOR LOCK (Khóa Chặt Đứng Yên 100% Như Stories AR / 8th Wall)
    // Ngưỡng khóa (Lock): Dao động rung tay tự nhiên < 3.2mm và < 0.55 độ (~0.0096 rad)
    // Ngưỡng mở khóa (Breakout): Người dùng thực sự lia máy > 5.5mm hoặc > 0.90 độ (~0.015 rad)
    const LOCK_POS_THRESH = 0.0032;   // 3.2mm
    const LOCK_ROT_THRESH = 0.0096;   // ~0.55 độ
    const UNLOCK_POS_THRESH = 0.0055; // 5.5mm
    const UNLOCK_ROT_THRESH = 0.015;  // ~0.90 độ

    if (this.isAnchorLocked) {
      // Khi đã khóa cứng: Chỉ mở khóa khi người dùng THỰC SỰ lia máy đi góc khác
      if (posDist > UNLOCK_POS_THRESH || angleDiff > UNLOCK_ROT_THRESH) {
        this.isAnchorLocked = false;
      }
    } else {
      // Khi đang lia máy: Ngay khi máy dừng lại ở vị trí tương đối ổn định -> KHÓA CHẶT NGAY
      if (posDist < LOCK_POS_THRESH && angleDiff < LOCK_ROT_THRESH) {
        this.isAnchorLocked = true;
      }
    }

    if (this.isAnchorLocked) {
      // ĐÃ KHÓA CHẶT: 100% ROCK-SOLID!
      // Không nhúc nhích dù chỉ 1 pixel, thẻ bám dính chắc nịch như đóng đinh vào bức ảnh thật!
      return;
    }

    // Khi người dùng đang lia máy thật sự: Bắt dính tức thì (Zero-Lag Snappy Catch-up)
    // Tốc độ cao giúp thẻ bám sát theo camera trong 2-3 frame mà không bị trôi lết phía sau
    const speedPos = Math.min(36.0 + posDist * 40.0, 55.0);
    const speedRot = Math.min(34.0 + angleDiff * 35.0, 50.0);
    const posFactor = 1.0 - Math.exp(-speedPos * dt);
    const rotFactor = 1.0 - Math.exp(-speedRot * dt);

    this.currentPos.lerp(this.targetPos, posFactor);
    this.currentQuat.slerp(this.targetQuat, rotFactor);
    this.currentScale.lerp(this.targetScale, posFactor);

    // Cập nhật lại ma trận 3D của Target Entity ở tần số 60 FPS
    this.el.object3D.matrix.compose(this.currentPos, this.currentQuat, this.currentScale);
    this.el.object3D.matrixWorldNeedsUpdate = true;
  };

  console.log('✨ [AR Stabilizer]: Đã kích hoạt 720p HD Camera & Rock-Solid Anchor Lock');
})();

document.addEventListener('DOMContentLoaded', async () => {
  // Trạng thái ứng dụng (Hỗ trợ động toàn bộ 19 địa điểm theo Sheet ANLS 2026)
  let dbLocations = {};
  let totalTargetSlots = 19;
  const activeTargets = new Set();
  const targetVisibleState = new Array(32).fill(false);
  const targetRotationMap = {};
  let currentDetectedTarget = null;
  let activeCardIdx = 0;
  let isModalOpening = false;
  let isModalOpen = false;
  let arSystemStarted = false;
  let lastTriggerTime = 0;

  // DOM Elements
  const sceneEl = document.querySelector('a-scene');
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const reticle = document.getElementById('reticle');
  const cameraToast = document.getElementById('camera-toast');

  // Modal Elements (Video 16:9 tự phát + 3 mục dữ liệu di sản)
  const fullscreenModal = document.getElementById('fullscreen-modal');
  const fullscreenCard = document.getElementById('fullscreen-card');
  const btnCloseModal = document.getElementById('btn-close-modal');
  const modalVideo = document.getElementById('modal-video');
  const modalTitle = document.getElementById('modal-title');
  const modalBadge = document.getElementById('modal-badge');
  const modalCity = document.getElementById('modal-city');
  const modalDesc = document.getElementById('modal-desc');
  const modalHistorySection = document.getElementById('modal-history-section');
  const modalHistory = document.getElementById('modal-history');
  const modalFactSection = document.getElementById('modal-fact-section');
  const modalFact = document.getElementById('modal-fact');
  const modalNoteSection = document.getElementById('modal-note-section');
  const modalNote = document.getElementById('modal-note');

  // ==========================================================================
  // 0. LOADING PROGRESS CONTROLLER (0% -> 100% REAL STAGE TRACKER)
  // ==========================================================================
  const loaderOverlay = document.getElementById('ar-loader-overlay');
  const loaderPctEl = document.getElementById('ar-loader-pct');
  const loaderFillEl = document.getElementById('ar-loader-fill');
  const loaderStageEl = document.getElementById('ar-loader-stage');

  let loaderCurrent = 8;
  let loaderTarget = 12;
  let loaderDone = false;

  function setLoaderProgress(pct, stageText) {
    if (loaderDone) return;
    if (pct > loaderTarget) loaderTarget = Math.min(100, pct);
    if (stageText && loaderStageEl && loaderStageEl.textContent !== stageText) {
      loaderStageEl.textContent = stageText;
      // Chạy lại hiệu ứng chữ trượt lên mỗi khi đổi bước
      loaderStageEl.classList.remove('stage-swap');
      void loaderStageEl.offsetWidth;
      loaderStageEl.classList.add('stage-swap');
    }
  }

  function finishLoader() {
    if (loaderDone) return;
    loaderDone = true;
    loaderTarget = 100;
    loaderCurrent = 100;
    if (loaderPctEl) loaderPctEl.textContent = '100%';
    if (loaderFillEl) loaderFillEl.style.width = '100%';
    if (loaderStageEl) loaderStageEl.textContent = 'Sẵn sàng quét';
    if (loaderOverlay) loaderOverlay.classList.add('is-done');
    // Giữ "Sẵn sàng quét" một nhịp rồi mở màn hình ra camera (hiệu ứng xem trong poster-theme.css)
    setTimeout(() => {
      // KHÔNG dùng class 'hidden': xrextras (8th Wall) có sẵn .hidden { display:none !important } -> mất hết hiệu ứng
      if (loaderOverlay) loaderOverlay.classList.add('loader-out');
    }, 450);
  }

  // Smoothly animate percentage & creep slowly during heavy WASM downloads so UI never looks frozen
  const loaderTicker = setInterval(() => {
    if (loaderDone) {
      clearInterval(loaderTicker);
      return;
    }
    if (loaderCurrent < loaderTarget) {
      loaderCurrent += Math.max(1, (loaderTarget - loaderCurrent) * 0.28);
    } else if (loaderCurrent < 92) {
      loaderCurrent += 0.35; // gentle creep while waiting for 8th Wall WASM / camera
    }
    const displayPct = Math.min(99, Math.round(loaderCurrent));
    if (loaderPctEl) loaderPctEl.textContent = `${displayPct}%`;
    if (loaderFillEl) loaderFillEl.style.width = `${displayPct}%`;
  }, 80);

  // ==========================================================================
  // 1. NẠP DỮ LIỆU ĐỊA DANH & RENDER TEXTURE CANVAS
  // ==========================================================================
  async function initDatabase() {
    setLoaderProgress(18, 'Đang tải dữ liệu 19 địa điểm...');
    try {
      const res = await fetch('/api/locations');
      if (res.ok) {
        dbLocations = await res.json();
      }
    } catch (e) {
      console.warn('Đang sử dụng dữ liệu fallback offline LOCATIONS_DATA');
    }

    if (!dbLocations || Object.keys(dbLocations).length === 0) {
      if (typeof LOCATIONS_DATA !== 'undefined') {
        dbLocations = LOCATIONS_DATA;
      }
    }

    totalTargetSlots = Math.max(19, Object.keys(dbLocations).length);
    setLoaderProgress(34, 'Đang dựng thẻ giao diện AR...');

    // Vẽ toàn bộ Canvas (3 thẻ x số địa điểm)
    if (window.ARCanvasRenderer) {
      window.ARCanvasRenderer.renderAllLocationCanvases(dbLocations);
    }
    setLoaderProgress(48, 'Đang tải AR engine...');
  }

  await initDatabase();

  // Tự động vẽ lại toàn bộ Texture Canvas ngay khi Google Fonts nạp xong 100%
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (window.ARCanvasRenderer && dbLocations) {
        window.ARCanvasRenderer.renderAllLocationCanvases(dbLocations);
        window.ARCanvasRenderer.refreshAllTextures();
      }
    }).catch(() => {});
  }

  // Đảm bảo sau khi A-Frame load scene xong, Texture sẽ được Three.js nạp vào GPU đúng 1 lần
  if (sceneEl) {
    sceneEl.addEventListener('realityready', () => {
      setLoaderProgress(96, 'Camera đã sẵn sàng...');
      finishLoader();
    });
    if (sceneEl.hasLoaded) {
      if (window.ARCanvasRenderer) window.ARCanvasRenderer.refreshAllTextures();
      setLoaderProgress(62, 'Đang nạp mục tiêu AR...');
    } else {
      sceneEl.addEventListener('loaded', () => {
        if (window.ARCanvasRenderer) window.ARCanvasRenderer.refreshAllTextures();
        setLoaderProgress(62, 'Đang nạp mục tiêu AR...');
      });
    }
  }

  // Theo dõi khi camera video thực sự xuất hiện trên màn hình (phòng trường hợp sự kiện realityready đến sớm/trễ)
  const camReadyPoll = setInterval(() => {
    if (loaderDone) {
      clearInterval(camReadyPoll);
      return;
    }
    const camVideo = document.querySelector('video:not([id^="video-"])');
    if (camVideo && camVideo.readyState >= 2) {
      clearInterval(camReadyPoll);
      finishLoader();
    }
  }, 250);

  // Bảo hiểm tối đa 12s để không bao giờ kẹt màn hình loading
  setTimeout(() => {
    if (!loaderDone) finishLoader();
  }, 12000);

  // ==========================================================================
  // 2. KHỞI CHẠY CAMERA AR AN TOÀN (CHỐNG LỖI PERMISSION / DOUBLE START)
  // ==========================================================================
  function startARDirectly() {
    if (arSystemStarted || !sceneEl) return;
    const arSystem = sceneEl.systems && sceneEl.systems['mindar-image-system'];
    if (arSystem) {
      if (isAuthorMode) {
        // Áp dụng thông số nguyên bản của tác giả MindAR (hiukim)
        arSystem.filterMinCF = null; // Tác giả mặc định: DEFAULT_FILTER_CUTOFF = 0.001
        arSystem.filterBeta = null;   // Tác giả mặc định: DEFAULT_FILTER_BETA = 1000
        arSystem.warmupTolerance = null; // Tác giả mặc định: 5
        arSystem.missTolerance = null;   // Tác giả mặc định: 5
      }
      try {
        arSystem.start();
        arSystemStarted = true;
        if (statusText) {
          statusText.textContent = isAuthorMode
            ? 'Hướng camera vào ảnh (Chế độ gốc MindAR)'
            : 'Hướng camera vào ảnh trên bảng';
        }
        if (cameraToast) cameraToast.style.display = 'none';
      } catch (err) {
        console.warn('Cần cử chỉ chạm của người dùng để mở camera:', err);
        if (cameraToast) cameraToast.style.display = 'flex';
      }
    }
  }

  // Chỉ tải video khi quét trúng mục tiêu đó (không prewarm tất cả 18 video lúc mở trang để điện thoại load cực nhanh)
  function prewarmVideos() {}

  // Tự động start khi scene đã load hoặc chờ event loaded
  if (sceneEl.hasLoaded) {
    startARDirectly();
    setTimeout(prewarmVideos, 300);
  } else {
    sceneEl.addEventListener('loaded', () => {
      startARDirectly();
      setTimeout(prewarmVideos, 300);
    });
  }

  // Fallback mở camera bằng cử chỉ chạm màn hình đầu tiên (iOS Safari)
  window.addEventListener(
    'touchstart',
    function handleFirstUserTouch() {
      if (!arSystemStarted) {
        startARDirectly();
      }
      window.removeEventListener('touchstart', handleFirstUserTouch);
    },
    { passive: true }
  );

  if (cameraToast) {
    cameraToast.addEventListener('click', () => {
      startARDirectly();
      cameraToast.style.display = 'none';
    });
  }

  // ==========================================================================
  // 3. TỶ LỆ CHUẨN 1:1 ĐỒNG NHẤT VỚI HÌNH ẢNH THẬT NGOÀI ĐỜI
  // ==========================================================================
  function getResponsiveScale() {
    // Luôn giữ tỉ lệ 1.0 để mặt phẳng video đè tràn viền 100% khớp tuyệt đối với bức ảnh thật
    return 1.0;
  }

  window.addEventListener('resize', () => {
    activeTargets.forEach((targetIdx) => {
      const group = document.getElementById(`spatial-group-${targetIdx}`);
      if (group && targetVisibleState[targetIdx]) {
        group.setAttribute('scale', '1 1 1');
      }
    });
  });

  // ==========================================================================
  // 4. LẮNG NGHE SỰ KIỆN QUÉT ẢNH TARGET (HỖ TRỢ CẢ 8TH WALL VÀ MINDAR)
  // ==========================================================================
  const videoLoadingPill = document.getElementById('video-loading-pill');
  const videoLoadingText = document.getElementById('video-loading-text');
  const bufferingTargets = new Set();

  function updateVideoLoadingUI(targetIdx, isBuffering, customText) {
    if (isBuffering) {
      bufferingTargets.add(targetIdx);
    } else {
      bufferingTargets.delete(targetIdx);
    }

    if (!videoLoadingPill) return;
    if (bufferingTargets.size > 0) {
      const activeIdx = Array.from(bufferingTargets)[bufferingTargets.size - 1];
      const loc = dbLocations[activeIdx] || dbLocations[String(activeIdx)];
      if (videoLoadingText) {
        videoLoadingText.textContent = customText || (loc ? `Đang tải video ${loc.name}...` : 'Đang tải video...');
      }
      videoLoadingPill.classList.add('visible');
    } else {
      videoLoadingPill.classList.remove('visible');
    }
  }

  // Quản lý video playback: Hiện Liquid Glass loading pill khi video chưa tải xong, ẩn ngay khi có frame
  function playTargetVideo(targetIdx) {
    const vid = document.getElementById(`video-${targetIdx}`);
    const videoPlane = document.getElementById(`target-video-${targetIdx}`);
    if (!vid || !videoPlane) return;

    const loc = dbLocations[targetIdx] || dbLocations[String(targetIdx)];
    const locName = loc ? loc.name : '';

    const revealVideo = () => {
      // Chỉ hiện video khi ảnh này ĐANG là tiêu điểm (tránh video ảnh phụ bật lại & đè lên thẻ của ảnh khác)
      if (targetDisplayMode[targetIdx] !== 'full') return;
      if (targetVisibleState[targetIdx] && vid.currentTime > 0.08 && vid.readyState >= 2) {
        videoPlane.setAttribute('visible', 'true');
        videoPlane.setAttribute('material', 'shader: flat; transparent: true; opacity: 1.0;');
        updateVideoLoadingUI(targetIdx, false);
      }
    };

    // Nếu video đã có frame sẵn và đang chạy
    if (vid.readyState >= 2 && vid.currentTime > 0.08 && !vid.paused) {
      revealVideo();
      return;
    }

    // Hiện trạng thái đang tải video
    updateVideoLoadingUI(targetIdx, true, locName ? `Đang tải video · ${locName}` : 'Đang tải video...');

    if (!vid.dataset.loaderBound) {
      vid.dataset.loaderBound = '1';
      vid.addEventListener('waiting', () => {
        if (targetVisibleState[targetIdx]) {
          updateVideoLoadingUI(targetIdx, true, locName ? `Đang đệm video · ${locName}` : 'Đang đệm video...');
        }
      });
      vid.addEventListener('progress', () => {
        if (!targetVisibleState[targetIdx] || !bufferingTargets.has(targetIdx)) return;
        if (vid.duration > 0 && vid.buffered && vid.buffered.length > 0) {
          const end = vid.buffered.end(vid.buffered.length - 1);
          const pct = Math.min(99, Math.max(1, Math.round((end / vid.duration) * 100)));
          updateVideoLoadingUI(targetIdx, true, `Đang tải video ${pct}%`);
        }
      });
      vid.addEventListener('playing', () => {
        updateVideoLoadingUI(targetIdx, false);
      });
      vid.addEventListener('error', () => {
        updateVideoLoadingUI(targetIdx, false);
      });
    }

    const onTimeUpdate = () => {
      if (vid.currentTime > 0.08 && vid.readyState >= 2) {
        revealVideo();
        vid.removeEventListener('timeupdate', onTimeUpdate);
        vid._pendingReveal = null;
      }
    };

    if (vid._pendingReveal) vid.removeEventListener('timeupdate', vid._pendingReveal);
    vid._pendingReveal = onTimeUpdate;
    vid.addEventListener('timeupdate', onTimeUpdate);

    if (vid.readyState === 0) {
      try {
        vid.load();
      } catch (e) {}
    }

    const playPromise = vid.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        updateVideoLoadingUI(targetIdx, false);
      });
    }
  }

  function stopTargetVideo(targetIdx) {
    updateVideoLoadingUI(targetIdx, false);
    const vid = document.getElementById(`video-${targetIdx}`);
    const videoPlane = document.getElementById(`target-video-${targetIdx}`);
    if (vid) {
      // Huỷ lệnh "chờ có hình thì hiện" còn treo, rồi mới dừng video
      if (vid._pendingReveal) {
        vid.removeEventListener('timeupdate', vid._pendingReveal);
        vid._pendingReveal = null;
      }
      vid.pause();
    }
    if (videoPlane) {
      // Ẩn hoàn toàn plane video lập tức khi mất dấu để không che ảnh ngoài đời
      videoPlane.setAttribute('visible', 'false');
      videoPlane.setAttribute('material', 'shader: flat; transparent: true; opacity: 0.0;');
    }
  }

  // Khởi tạo 8th Wall Image Targets + Tự động căn tỉ lệ 16:9 / 4:3 / 1:1 & góc xoay chuẩn
  const init8thWall = () => {
    if (typeof XR8 !== 'undefined' && XR8.XrController) {
      setLoaderProgress(72, 'Đang nạp 19 ảnh mục tiêu AR...');
      fetch('./image-targets/all-targets.json')
        .then((res) => res.json())
        .then((targets) => {
          XR8.XrController.configure({
            imageTargetData: targets,
          });
          setLoaderProgress(88, 'Đang mở camera AR...');
          // Tự động khớp tỉ lệ mặt phẳng & góc xoay theo kích thước thật của từng target trong all-targets.json
          if (Array.isArray(targets)) {
            targets.forEach((t) => {
              const m = String(t.name || '').match(/^target-(\d+)$/);
              if (!m) return;
              const idx = Number(m[1]);
              const w = (t.properties && t.properties.width) || 16;
              const h = (t.properties && t.properties.height) || 9;
              const aspectH = w > 0 ? h / w : 0.5625;
              const isLandscape = w > h;
              targetRotationMap[idx] = isLandscape ? '0 0 -90' : '0 0 0';

              const group = document.getElementById(`spatial-group-${idx}`);
              const frame = document.getElementById(`target-frame-${idx}`);
              const vidPlane = document.getElementById(`target-video-${idx}`);
              const barTop = document.getElementById(`bar-top-${idx}`);
              const cardLeft = document.getElementById(`card-left-${idx}`);
              const cardRight = document.getElementById(`card-right-${idx}`);
              if (group) group.setAttribute('rotation', targetRotationMap[idx]);
              if (frame) frame.setAttribute('height', aspectH.toFixed(4));
              if (vidPlane) vidPlane.setAttribute('height', (aspectH * 1.02).toFixed(4));
              if (barTop) barTop.setAttribute('position', `0 ${(aspectH / 2 + 0.17).toFixed(3)} 0.04`);
              if (cardLeft) cardLeft.setAttribute('position', `-0.82 0 0.045`);
              if (cardRight) cardRight.setAttribute('position', `0.82 0 0.045`);
              if (window.ARCanvasRenderer && window.ARCanvasRenderer.syncBottomCard) window.ARCanvasRenderer.syncBottomCard(idx);
            });
          }
          console.log(`✨ [8th Wall SLAM Engine]: Đã cấu hình thành công ${targets.length} Image Targets!`);
        })
        .catch((err) => {
          console.warn('Lỗi khi nạp all-targets.json cho 8th Wall:', err);
        });
    }
  };

  if (typeof window !== 'undefined') {
    if (window.XR8) {
      init8thWall();
    } else {
      window.addEventListener('xrloaded', init8thWall);
    }
  }

  // ==========================================================================
  // 4.5. CHỐNG ĐÈ THẺ + NÚT CHỌN NHANH (MINI PIN) CHO CÁC ẢNH XUNG QUANH
  // ==========================================================================
  // - Ảnh tiêu điểm (focusedTargetIdx): hiện Video 16:9 + 3 thẻ thông tin Di sản.
  // - Các ảnh khác xung quanh trong khung hình: chỉ hiện 1 nút gọn (mini-pin) nằm trong ảnh;
  //   người dùng chạm vào nút đó -> lập tức chuyển tiêu điểm & mở full 3 thẻ + video của ảnh đó!
  let focusedTargetIdx = null;
  let manualLockUntil = 0;
  const _projVec = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;

  function getTargetCenterDist(idx) {
    if (!_projVec || !sceneEl || !sceneEl.camera) return 999;
    const el = document.getElementById(`target-entity-${idx}`);
    if (!el || !el.object3D) return 999;
    el.object3D.getWorldPosition(_projVec);
    _projVec.project(sceneEl.camera);
    return Math.hypot(_projVec.x, _projVec.y);
  }

  const targetDisplayMode = {};
  const cardBaseTopY = {};
  const texturesUploaded = new Set();
  const pinTextureUploaded = new Set();
  // Grace period khi mất dấu: 8th Wall hay "nháy" lost/found khi nhiều ảnh cùng khung -> giữ focus, không nhảy lung tung
  const LOST_GRACE_MS = 450;
  const lostTimers = {};

  function animateOpenCards(idx) {
    const barTop = document.getElementById(`bar-top-${idx}`);
    const cardLeft = document.getElementById(`card-left-${idx}`);
    const cardRight = document.getElementById(`card-right-${idx}`);
    const cardBottom = document.getElementById(`card-bottom-${idx}`);

    if (cardBottom && cardBottom.dataset.empty !== '1' && window.ARCanvasRenderer) {
      const y = window.ARCanvasRenderer.bottomCardY(idx);
      cardBottom.removeAttribute('animation__scale');
      cardBottom.removeAttribute('animation__pos');
      cardBottom.setAttribute('scale', '0.86 0.2 1');
      cardBottom.setAttribute('position', `0 ${(y + 0.08).toFixed(3)} 0.045`);
      cardBottom.setAttribute('animation__scale', 'property: scale; to: 1 1 1; dur: 380; delay: 140; easing: easeOutBack');
      cardBottom.setAttribute('animation__pos', `property: position; to: 0 ${y.toFixed(3)} 0.045; dur: 380; delay: 140; easing: easeOutCubic`);
    }

    if (barTop && barTop.object3D) {
      if (cardBaseTopY[idx] === undefined) cardBaseTopY[idx] = barTop.object3D.position.y;
      const topY = cardBaseTopY[idx];
      barTop.removeAttribute('animation__scale');
      barTop.removeAttribute('animation__pos');
      barTop.setAttribute('scale', '0.68 0.68 1');
      barTop.setAttribute('position', `0 ${(topY - 0.10).toFixed(3)} 0.04`);
      barTop.setAttribute('animation__scale', 'property: scale; to: 1 1 1; dur: 320; easing: easeOutBack');
      barTop.setAttribute('animation__pos', `property: position; to: 0 ${topY.toFixed(3)} 0.04; dur: 300; easing: easeOutCubic`);
    }
    if (cardLeft) {
      cardLeft.removeAttribute('animation__scale');
      cardLeft.removeAttribute('animation__pos');
      cardLeft.setAttribute('scale', '0.12 0.88 1');
      cardLeft.setAttribute('position', '-0.58 0 0.045');
      cardLeft.setAttribute('animation__scale', 'property: scale; to: 1 1 1; dur: 360; delay: 60; easing: easeOutCubic');
      cardLeft.setAttribute('animation__pos', 'property: position; to: -0.82 0 0.045; dur: 360; delay: 60; easing: easeOutCubic');
    }
    if (cardRight) {
      cardRight.removeAttribute('animation__scale');
      cardRight.removeAttribute('animation__pos');
      cardRight.setAttribute('scale', '0.12 0.88 1');
      cardRight.setAttribute('position', '0.58 0 0.045');
      cardRight.setAttribute('animation__scale', 'property: scale; to: 1 1 1; dur: 360; delay: 60; easing: easeOutCubic');
      cardRight.setAttribute('animation__pos', 'property: position; to: 0.82 0 0.045; dur: 360; delay: 60; easing: easeOutCubic');
    }
  }

  function animatePinPop(miniPin) {
    if (!miniPin) return;
    miniPin.removeAttribute('animation__pin');
    miniPin.removeAttribute('animation__pulse');
    miniPin.setAttribute('scale', '0.2 0.2 1');
    miniPin.setAttribute('animation__pin', 'property: scale; to: 1 1 1; dur: 280; easing: easeOutBack');
    // Nhịp "thở" nhẹ liên tục để người dùng biết có thể chạm vào dấu +
    miniPin.setAttribute('animation__pulse', 'property: scale; from: 1 1 1; to: 1.14 1.14 1; dur: 900; delay: 320; dir: alternate; loop: true; easing: easeInOutSine');
  }

  // Thứ tự vẽ cố định cho lớp trong suốt (three.js mặc định sắp theo khoảng cách -> video ảnh bên cạnh
  // có thể bị vẽ đè lên thẻ). Video < pin < thẻ của ảnh đang tiêu điểm.
  const RENDER_ORDER = { 'target-video-': 1, 'mini-pin-': 2, 'bar-top-': 5, 'card-left-': 5, 'card-right-': 5, 'card-bottom-': 6 };

  function applyRenderOrder(idx, boost) {
    Object.keys(RENDER_ORDER).forEach((prefix) => {
      const el = document.getElementById(prefix + idx);
      const mesh = el && el.getObject3D && el.getObject3D('mesh');
      if (mesh) {
        const isCard = RENDER_ORDER[prefix] >= 5;
        mesh.renderOrder = RENDER_ORDER[prefix] + (isCard && boost ? 10 : 0);
      }
    });
  }

  function setTargetDisplayMode(idx, mode) {
    // mode: 'full' | 'pin' | 'hidden'
    const prevMode = targetDisplayMode[idx];
    const group = document.getElementById(`spatial-group-${idx}`);
    const barTop = document.getElementById(`bar-top-${idx}`);
    const cardLeft = document.getElementById(`card-left-${idx}`);
    const cardRight = document.getElementById(`card-right-${idx}`);
    const cardBottom = document.getElementById(`card-bottom-${idx}`);
    const miniPin = document.getElementById(`mini-pin-${idx}`);
    if (!group) return;
    // Bỏ qua nếu mode không đổi: tránh re-upload texture & gọi play() lặp lại mỗi lần có ảnh mới vào khung
    if (prevMode === mode) return;

    targetDisplayMode[idx] = mode;

    if (mode === 'hidden') {
      group.setAttribute('scale', '0 0 0');
      group.setAttribute('visible', 'false');
      if (miniPin) {
        miniPin.setAttribute('visible', 'false');
        miniPin.removeAttribute('animation__pulse');
      }
      stopTargetVideo(idx);
      return;
    }

    group.setAttribute('rotation', targetRotationMap[idx] || '0 0 -90');
    group.setAttribute('scale', '1 1 1');
    group.setAttribute('visible', 'true');

    const showFull = mode === 'full';
    applyRenderOrder(idx, showFull);
    if (showFull) {
      if (miniPin) {
        miniPin.setAttribute('visible', 'false');
        miniPin.removeAttribute('animation__pulse');
      }
      if (barTop) barTop.setAttribute('visible', 'true');
      if (cardLeft) cardLeft.setAttribute('visible', 'true');
      if (cardRight) cardRight.setAttribute('visible', 'true');
      if (cardBottom) cardBottom.setAttribute('visible', cardBottom.dataset.empty === '1' ? 'false' : 'true');
      if (window.ARCanvasRenderer && !texturesUploaded.has(idx)) {
        texturesUploaded.add(idx);
        window.ARCanvasRenderer.refreshTargetTextures(idx);
      }
      if (prevMode !== 'full') {
        animateOpenCards(idx);
      }
      playTargetVideo(idx);
    } else {
      // Thu gọn điểm cũ về Mini Pin kèm hiệu ứng mượt
      stopTargetVideo(idx);
      if (prevMode === 'full') {
        if (barTop) {
          barTop.removeAttribute('animation__scale');
          barTop.setAttribute('animation__scale', 'property: scale; to: 0.01 0.01 1; dur: 200; easing: easeInCubic');
        }
        if (cardLeft) {
          cardLeft.removeAttribute('animation__scale');
          cardLeft.removeAttribute('animation__pos');
          cardLeft.setAttribute('animation__scale', 'property: scale; to: 0.01 0.8 1; dur: 200; easing: easeInCubic');
          cardLeft.setAttribute('animation__pos', 'property: position; to: -0.58 0 0.045; dur: 200; easing: easeInCubic');
        }
        if (cardRight) {
          cardRight.removeAttribute('animation__scale');
          cardRight.removeAttribute('animation__pos');
          cardRight.setAttribute('animation__scale', 'property: scale; to: 0.01 0.8 1; dur: 200; easing: easeInCubic');
          cardRight.setAttribute('animation__pos', 'property: position; to: 0.58 0 0.045; dur: 200; easing: easeInCubic');
        }
        if (cardBottom) {
          cardBottom.removeAttribute('animation__scale');
          cardBottom.setAttribute('animation__scale', 'property: scale; to: 0.8 0.01 1; dur: 200; easing: easeInCubic');
        }
        setTimeout(() => {
          if (targetDisplayMode[idx] !== 'pin') return;
          if (barTop) barTop.setAttribute('visible', 'false');
          if (cardLeft) cardLeft.setAttribute('visible', 'false');
          if (cardRight) cardRight.setAttribute('visible', 'false');
          if (cardBottom) cardBottom.setAttribute('visible', 'false');
        }, 210);
      } else {
        if (barTop) barTop.setAttribute('visible', 'false');
        if (cardLeft) cardLeft.setAttribute('visible', 'false');
        if (cardRight) cardRight.setAttribute('visible', 'false');
        if (cardBottom) cardBottom.setAttribute('visible', 'false');
      }

      if (miniPin) {
        miniPin.setAttribute('visible', 'true');
        if (window.ARCanvasRenderer && !pinTextureUploaded.has(idx)) {
          pinTextureUploaded.add(idx);
          window.ARCanvasRenderer.refreshMeshTexture(`mini-pin-${idx}`);
        }
        if (prevMode !== 'pin') {
          animatePinPop(miniPin);
        }
      }
    }
  }

  function applyFocusedTarget(newFocusIdx, isManualSelect = false) {
    if (isManualSelect) {
      manualLockUntil = Date.now() + 3000;
    }

    focusedTargetIdx = newFocusIdx;
    currentDetectedTarget = newFocusIdx;

    // Cập nhật hiển thị cho toàn bộ các ảnh đang nằm trong tầm camera
    activeTargets.forEach((idx) => {
      if (idx === focusedTargetIdx) {
        setTargetDisplayMode(idx, 'full');
      } else {
        setTargetDisplayMode(idx, 'pin');
      }
    });

    if (focusedTargetIdx !== null) {
      const loc = dbLocations[focusedTargetIdx] || dbLocations[String(focusedTargetIdx)];
      const locName = loc ? loc.name : `Địa điểm #${focusedTargetIdx + 1}`;
      const others = activeTargets.size - 1;
      if (statusText) {
        statusText.textContent = others > 0
          ? `Đã nhận diện: ${locName} · chạm dấu + để xem ${others} ảnh khác`
          : `Đã nhận diện: ${locName}`;
      }
    }
  }

  function evaluateFocusedTarget() {
    if (activeTargets.size === 0) {
      focusedTargetIdx = null;
      currentDetectedTarget = null;
      return;
    }

    // Nếu điểm đang mở vẫn nằm trong khung camera -> GIỮ NGUYÊN (chỉ đổi khi user bấm Mini Pin điểm khác hoặc điểm cũ ra khỏi khung hình)
    if (focusedTargetIdx !== null && activeTargets.has(focusedTargetIdx)) {
      applyFocusedTarget(focusedTargetIdx, false);
      return;
    }

    // Nếu chưa có điểm nào đang mở (hoặc điểm cũ vừa mất dấu) -> mở điểm gần tâm màn hình nhất
    let bestIdx = null;
    let bestDist = Infinity;
    activeTargets.forEach((idx) => {
      const d = getTargetCenterDist(idx);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    applyFocusedTarget(bestIdx, false);
  }

  function setupTracking(targetIdx) {
    const el = document.getElementById(`target-entity-${targetIdx}`);
    const group = document.getElementById(`spatial-group-${targetIdx}`);
    if (!el || !group) return;

    const getTargetRotation = () => targetRotationMap[targetIdx] || '0 0 -90';

    // Khởi tạo góc xoay chuẩn xác theo tỷ lệ target
    group.setAttribute('rotation', getTargetRotation());

    const onFound = () => {
      // Tìm lại trong grace period -> huỷ lệnh ẩn, giữ nguyên trạng thái (không reset video/animation)
      if (lostTimers[targetIdx]) {
        clearTimeout(lostTimers[targetIdx]);
        lostTimers[targetIdx] = null;
      }
      if (targetVisibleState[targetIdx]) return;
      targetVisibleState[targetIdx] = true;

      group.setAttribute('rotation', getTargetRotation());
      activeTargets.add(targetIdx);

      if (statusDot) statusDot.classList.add('active');
      if (reticle) reticle.classList.add('hidden');

      evaluateFocusedTarget();
    };

    const onLost = () => {
      if (!targetVisibleState[targetIdx] || lostTimers[targetIdx]) return;
      lostTimers[targetIdx] = setTimeout(() => {
        lostTimers[targetIdx] = null;
        commitLost();
      }, LOST_GRACE_MS);
    };

    const commitLost = () => {
      if (!targetVisibleState[targetIdx]) return;
      targetVisibleState[targetIdx] = false;

      activeTargets.delete(targetIdx);
      setTargetDisplayMode(targetIdx, 'hidden');

      if (focusedTargetIdx === targetIdx) {
        focusedTargetIdx = null;
      }
      evaluateFocusedTarget();

      if (activeTargets.size === 0) {
        if (statusDot) statusDot.classList.remove('active');
        if (statusText) {
          statusText.textContent = isAuthorMode
            ? 'Hướng camera vào ảnh (Chế độ gốc MindAR)'
            : 'Hướng camera vào ảnh trên bảng';
        }
        if (reticle) reticle.classList.remove('hidden');
      }
    };

    // Hỗ trợ cả sự kiện chuẩn của MindAR (targetFound/Lost) và 8th Wall (xrextrasfound/lost)
    el.addEventListener('targetFound', onFound);
    el.addEventListener('xrextrasfound', onFound);
    el.addEventListener('targetLost', onLost);
    el.addEventListener('xrextraslost', onLost);
  }

  // Khởi tạo tracking cho toàn bộ các target slots (19 địa điểm theo Sheet)
  for (let i = 0; i < totalTargetSlots; i++) {
    setupTracking(i);
  }

  // ==========================================================================
  // 5. HIỆU ỨNG PHÓNG TO MODAL CHI TIẾT (MƯỢT MÀ 60 FPS, KHÔNG GIẬT LAG)
  // ==========================================================================
  window.openFullView = function (targetIdx) {
    if (isModalOpening || isModalOpen) return;
    isModalOpening = true;
    isModalOpen = true;
    activeCardIdx = targetIdx;

    try {
      // Phản hồi rung nhẹ nhàng
      if (navigator.vibrate) {
        try {
          navigator.vibrate(18);
        } catch (e) {}
      }

      const data =
        dbLocations[targetIdx] ||
        dbLocations[String(targetIdx)] ||
        (typeof LOCATIONS_DATA !== 'undefined' ? LOCATIONS_DATA[targetIdx] : null);

      if (!data) {
        isModalOpening = false;
        isModalOpen = false;
        return;
      }

      // Điền dữ liệu vào Modal: Video 16:9 chạy trực tiếp ở đầu thẻ + 3 phần thông tin di sản
      if (modalVideo) {
        const posterUrl = data.image_url || data.imageUrl || FALLBACK_TARGET_IMAGES[targetIdx] || 'assets/locations/loc-00.jpg';
        const videoSrc = data.video_url || data.videoUrl || '';
        modalVideo.poster = posterUrl;
        if (videoSrc) {
          if (modalVideo.getAttribute('src') !== videoSrc) {
            modalVideo.setAttribute('src', videoSrc);
            modalVideo.load();
          }
          modalVideo.currentTime = 0;
          const p = modalVideo.play();
          if (p !== undefined) p.catch(() => {});
        } else {
          modalVideo.removeAttribute('src');
          modalVideo.load();
        }
      }
      if (modalTitle) modalTitle.textContent = data.name || `Địa điểm #${targetIdx + 1}`;
      if (modalBadge) {
        const reg = data.region || 'Việt Nam';
        const regionColor = reg === 'Miền Trung' ? '#DA900E' : (reg === 'Miền Nam' ? '#3A7B30' : '#AA221B');
        modalBadge.textContent = reg;
        modalBadge.style.background = regionColor;
        if (fullscreenCard) {
          fullscreenCard.style.setProperty('--heritage-accent', regionColor);
        }
      }

      if (modalCity) {
        modalCity.textContent = data.province || data.city || 'Việt Nam';
      }
      if (modalDesc) {
        modalDesc.textContent = data.description || data.full_desc || data.short_desc || 'Đang cập nhật mô tả...';
      }

      const histText = String(data.history || '').trim();
      if (modalHistorySection && modalHistory) {
        if (histText) {
          modalHistorySection.style.display = 'block';
          modalHistory.textContent = histText;
        } else {
          modalHistorySection.style.display = 'none';
        }
      }

      const factText = String(data.random_fact || '').trim();
      if (modalFactSection && modalFact) {
        if (factText) {
          modalFactSection.style.display = 'block';
          modalFact.textContent = factText;
        } else {
          modalFactSection.style.display = 'none';
        }
      }

      const noteText = String(data.note || '').trim();
      if (modalNoteSection && modalNote) {
        if (noteText) {
          modalNoteSection.style.display = 'block';
          if (/^https?:\/\//i.test(noteText)) {
            modalNote.innerHTML = `<a href="${noteText}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;word-break:break-all;">${noteText}</a>`;
          } else {
            modalNote.textContent = noteText;
          }
        } else {
          modalNoteSection.style.display = 'none';
        }
      }

      // Hiển thị modal với hiệu ứng Scale & Fade mượt mà chuẩn 60 FPS
      if (fullscreenCard && fullscreenModal) {
        const modalBodyEl = fullscreenCard.querySelector('.modal-body');
        if (modalBodyEl) modalBodyEl.scrollTop = 0;

        fullscreenCard.classList.remove('active');
        fullscreenCard.style.transition = 'none';
        fullscreenCard.style.transform = 'translateY(16px) scale(0.96)';
        fullscreenCard.style.opacity = '0';

        fullscreenModal.classList.add('active');
        fullscreenCard.offsetHeight; // Kích hoạt reflow

        requestAnimationFrame(() => {
          fullscreenCard.style.transition = 'transform 0.32s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.26s ease';
          fullscreenCard.style.transform = 'translateY(0) scale(1)';
          fullscreenCard.style.opacity = '1';
          fullscreenCard.classList.add('active');

          setTimeout(() => {
            isModalOpening = false;
          }, 340);
        });
      } else {
        isModalOpening = false;
      }
    } catch (err) {
      console.error('Lỗi khi mở modal chi tiết:', err);
      isModalOpening = false;
      isModalOpen = false;
    }
  };

  // ==========================================================================
  // 6. ĐÓNG MODAL CHI TIẾT
  // ==========================================================================
  function closeFullView() {
    if (!isModalOpen) return;
    isModalOpening = true;

    if (modalVideo) {
      try {
        modalVideo.pause();
      } catch (e) {}
    }

    fullscreenCard.style.transition = 'transform 0.22s cubic-bezier(0.25, 1, 0.35, 1), opacity 0.18s ease';
    fullscreenCard.style.transform = 'translateY(12px) scale(0.96)';
    fullscreenCard.style.opacity = '0';
    fullscreenCard.classList.remove('active');

    setTimeout(() => {
      fullscreenModal.classList.remove('active');
      fullscreenCard.style.transform = 'none';
      isModalOpen = false;
      isModalOpening = false;
    }, 230);
  }

  btnCloseModal.addEventListener('click', closeFullView);
  fullscreenModal.addEventListener('click', (e) => {
    if (e.target === fullscreenModal) closeFullView();
  });

  // Hỗ trợ phím Escape để đóng modal trên PC
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isModalOpen) {
      closeFullView();
    }
  });

  // ==========================================================================
  // 7. TƯƠNG TÁC CHẠM CẢM ỨNG (TOUCH / CLICK) VÀO CỤM THẺ AR 3D & NÚT EXTEND
  // ==========================================================================
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const candidateMeshes = [];

  function triggerCardOpen(targetIdx) {
    if (isModalOpen || isModalOpening) return;
    const now = Date.now();
    if (now - lastTriggerTime < 450) return; // Debounce 450ms chống kích hoạt kép
    lastTriggerTime = now;
    openFullView(targetIdx);
  }

  function handleScreenTouch(clientX, clientY) {
    if (isModalOpen || isModalOpening) return;
    if (!sceneEl) return;
    const camera = sceneEl.camera;
    if (!camera) return;

    // Chuẩn hoá toạ độ chạm màn hình sang NDC [-1, 1] chính xác theo khung Canvas
    const canvas = sceneEl.canvas;
    let x = clientX;
    let y = clientY;
    let width = window.innerWidth;
    let height = window.innerHeight;

    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      x = clientX - rect.left;
      y = clientY - rect.top;
      width = rect.width;
      height = rect.height;
    }

    pointer.x = (x / width) * 2 - 1;
    pointer.y = -(y / height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    // 1. Ưu tiên kiểm tra xem người dùng có chạm vào Mini Pin hoặc vùng ảnh của các điểm xung quanh không
    const pinMeshes = [];
    activeTargets.forEach((idx) => {
      if (idx === focusedTargetIdx) return;
      ['mini-pin-', 'target-frame-'].forEach((prefix) => {
        const el = document.getElementById(prefix + idx);
        if (el && el.object3D) {
          el.object3D.traverse((child) => {
            if (child.isMesh) {
              child.userData.pinIdx = idx;
              pinMeshes.push(child);
            }
          });
        }
      });
    });

    if (pinMeshes.length > 0) {
      const pinHits = raycaster.intersectObjects(pinMeshes, true);
      if (pinHits.length > 0 && pinHits[0].object.userData.pinIdx !== undefined) {
        const nextIdx = pinHits[0].object.userData.pinIdx;
        lastTriggerTime = Date.now(); // Chặn sự kiện click dự phòng mở nhầm Modal chi tiết!
        if (navigator.vibrate) {
          try { navigator.vibrate(15); } catch (e) {}
        }
        applyFocusedTarget(nextIdx, true);
        return;
      }
    }

    // 2. Kiểm tra va chạm trên 3 thẻ của ảnh đang tiêu điểm -> mở Modal chi tiết
    candidateMeshes.length = 0;
    const indicesToCheck = focusedTargetIdx !== null ? [focusedTargetIdx] : [];
    for (let k = 0; k < indicesToCheck.length; k++) {
      const idx = indicesToCheck[k];
      const group = document.getElementById(`spatial-group-${idx}`);
      if (!group) continue;
      if (group.getAttribute('visible') === 'true') {
        ['bar-top-', 'card-left-', 'card-right-', 'card-bottom-', 'target-frame-', 'target-poster-', 'target-video-'].forEach((prefix) => {
          const el = document.getElementById(prefix + idx);
          if (el && el.object3D) {
            el.object3D.traverse((child) => {
              if (child.isMesh) {
                child.userData.cardIdx = idx;
                candidateMeshes.push(child);
              }
            });
          }
        });
      }
    }

    // Nếu vì lý do nào đó targetVisibleState chưa kịp cập nhật, fallback kiểm tra toàn bộ targets
    if (candidateMeshes.length === 0) {
      for (let idx = 0; idx < totalTargetSlots; idx++) {
        ['bar-top-', 'card-left-', 'card-right-', 'card-bottom-', 'target-frame-', 'target-poster-', 'target-video-'].forEach((prefix) => {
          const el = document.getElementById(prefix + idx);
          if (el && el.object3D) {
            el.object3D.traverse((child) => {
              if (child.isMesh) {
                child.userData.cardIdx = idx;
                candidateMeshes.push(child);
              }
            });
          }
        });
      }
    }

    if (candidateMeshes.length === 0) return;

    const intersects = raycaster.intersectObjects(candidateMeshes, true);
    if (intersects.length > 0) {
      const hit = intersects[0].object.userData;
      if (hit && hit.cardIdx !== undefined) {
        triggerCardOpen(hit.cardIdx);
      }
    }
  }

  // Theo dõi toạ độ bắt đầu chạm để phân biệt Tap và Drag (vuốt)
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;

  window.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches && e.touches.length > 0) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartTime = Date.now();
      }
    },
    { passive: true }
  );

  // Bắt touchend trên điện thoại (đảm bảo bấm nút Extend / mở rộng siêu nhạy)
  window.addEventListener(
    'touchend',
    (e) => {
      if (isModalOpen || isModalOpening) return;
      if (
        e.target &&
        (e.target.closest('.top-bar') || e.target.closest('.fullscreen-modal') || e.target.closest('#camera-toast') || e.target.closest('.brand-logo-pill') || e.target.closest('.record-ar-btn') || e.target.closest('.nearby-switcher-bar'))
      ) {
        return;
      }
      if (!e.changedTouches || e.changedTouches.length === 0) return;
      const t = e.changedTouches[0];
      const deltaX = Math.abs(t.clientX - touchStartX);
      const deltaY = Math.abs(t.clientY - touchStartY);
      const touchDuration = Date.now() - touchStartTime;

      // Ngưỡng phát hiện Tap: ngón tay di chuyển < 25px và thời gian giữ < 600ms
      if (deltaX < 25 && deltaY < 25 && touchDuration < 600) {
        handleScreenTouch(t.clientX, t.clientY);
      }
    },
    { passive: true }
  );

  // Bắt chuột click trên máy tính (Pointerup)
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') return; // Đã xử lý qua touchend
    if (isModalOpen || isModalOpening) return;
    if (
      e.target &&
      (e.target.closest('.top-bar') || e.target.closest('.fullscreen-modal') || e.target.closest('#camera-toast') || e.target.closest('.record-ar-btn') || e.target.closest('.nearby-switcher-bar'))
    ) {
      return;
    }
    handleScreenTouch(e.clientX, e.clientY);
  });

  // Lớp bảo hiểm click A-Frame: nếu bấm vào điểm phụ -> chuyển AR sang điểm đó (KHÔNG mở Modal!)
  for (let i = 0; i < totalTargetSlots; i++) {
    const handleTargetClick = () => {
      if (isModalOpen || isModalOpening) return;
      if (Date.now() - lastTriggerTime < 550) return;
      if (i !== focusedTargetIdx) {
        lastTriggerTime = Date.now();
        if (navigator.vibrate) {
          try { navigator.vibrate(15); } catch (err) {}
        }
        applyFocusedTarget(i, true);
      } else {
        triggerCardOpen(i);
      }
    };

    ['bar-top-', 'card-left-', 'card-right-', 'card-bottom-', 'target-frame-', 'target-video-', 'mini-pin-'].forEach((prefix) => {
      const el = document.getElementById(prefix + i);
      if (el) {
        el.addEventListener('click', handleTargetClick);
      }
    });

    const groupEl = document.getElementById(`spatial-group-${i}`);
    if (groupEl) {
      groupEl.addEventListener('click', handleTargetClick);
    }
  }

  // ==========================================================================
  // 8. QUAY VIDEO MÀN HÌNH AR (CAPTURE STREAM + MEDIARECORDER CHO iOS & ANDROID)
  // ==========================================================================
  const btnRecordAR = document.getElementById('btn-record-ar');
  const btnRecordText = document.getElementById('btn-record-text');
  const recPreviewModal = document.getElementById('record-preview-modal');
  const recPreviewVideo = document.getElementById('rec-preview-video');
  const btnCloseRecPreview = document.getElementById('btn-close-rec-preview');
  const btnRecDiscard = document.getElementById('btn-rec-discard');
  const btnRecSave = document.getElementById('btn-rec-save');

  let mediaRecorder = null;
  let recordedChunks = [];
  let recordedBlob = null;
  let recordedUrl = null;
  let recordedMime = 'video/mp4';
  let recordTimerInterval = null;
  let recordStartTime = 0;
  let isRecordingAR = false;

  function formatRecTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function pickSupportedMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = [
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(candidates[i])) {
        return candidates[i];
      }
    }
    return '';
  }

  function closeRecPreview() {
    if (recPreviewVideo) {
      recPreviewVideo.pause();
      recPreviewVideo.removeAttribute('src');
    }
    if (recPreviewModal) recPreviewModal.classList.remove('active');
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      recordedUrl = null;
    }
    recordedBlob = null;
    isModalOpen = false;
  }

  function openRecPreview(blob, mime) {
    recordedBlob = blob;
    recordedMime = mime || blob.type || 'video/mp4';
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    recordedUrl = URL.createObjectURL(blob);

    if (recPreviewVideo) {
      recPreviewVideo.src = recordedUrl;
      recPreviewVideo.play().catch(() => {});
    }
    if (recPreviewModal) {
      isModalOpen = true;
      recPreviewModal.classList.add('active');
    }
  }

  function startARRecording() {
    const canvas = sceneEl && sceneEl.canvas ? sceneEl.canvas : document.querySelector('canvas.a-canvas');
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      alert('Trình duyệt hiện tại không hỗ trợ quay video trực tiếp từ WebAR.');
      return;
    }

    try {
      const stream = canvas.captureStream(30);
      const mime = pickSupportedMime();
      const options = mime ? { mimeType: mime, videoBitsPerSecond: 4500000 } : { videoBitsPerSecond: 4500000 };
      recordedChunks = [];
      mediaRecorder = new MediaRecorder(stream, options);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordedChunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        clearInterval(recordTimerInterval);
        isRecordingAR = false;
        if (btnRecordAR) btnRecordAR.classList.remove('recording');
        if (btnRecordText) btnRecordText.textContent = 'Quay video';
        stream.getTracks().forEach((t) => t.stop());

        if (recordedChunks.length > 0) {
          const finalMime = (mediaRecorder && mediaRecorder.mimeType) || mime || 'video/mp4';
          const blob = new Blob(recordedChunks, { type: finalMime });
          openRecPreview(blob, finalMime);
        }
      };

      mediaRecorder.start(250);
      isRecordingAR = true;
      recordStartTime = Date.now();
      if (btnRecordAR) btnRecordAR.classList.add('recording');
      if (btnRecordText) btnRecordText.textContent = 'Dừng · 00:00';
      if (navigator.vibrate) navigator.vibrate(20);

      recordTimerInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartTime) / 1000);
        if (btnRecordText) btnRecordText.textContent = `Dừng · ${formatRecTime(elapsed)}`;
      }, 500);
    } catch (err) {
      console.error('Lỗi bắt đầu quay video AR:', err);
      alert('Không thể bắt đầu quay video: ' + err.message);
    }
  }

  function stopARRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
      if (navigator.vibrate) navigator.vibrate(15);
    }
  }

  if (btnRecordAR) {
    btnRecordAR.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isRecordingAR) stopARRecording();
      else startARRecording();
    });
  }

  if (btnCloseRecPreview) btnCloseRecPreview.addEventListener('click', closeRecPreview);
  if (btnRecDiscard) btnRecDiscard.addEventListener('click', closeRecPreview);
  if (recPreviewModal) {
    recPreviewModal.addEventListener('click', (e) => {
      if (e.target === recPreviewModal) closeRecPreview();
    });
  }

  if (btnRecSave) {
    btnRecSave.addEventListener('click', async () => {
      if (!recordedBlob) return;
      const ext = recordedMime.includes('mp4') ? 'mp4' : 'webm';
      const filename = `ANLS2026_AR_${Date.now()}.${ext}`;
      const file = new File([recordedBlob], filename, { type: recordedMime });

      // Ưu tiên Web Share API trên iPhone/Android (cho phép bấm "Lưu video" thẳng vào Thư viện ảnh)
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'Video AR Di sản Việt Nam 2026'
          });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      // Fallback tải trực tiếp tệp video
      const a = document.createElement('a');
      a.href = recordedUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  }
});
