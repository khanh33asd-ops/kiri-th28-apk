    // Color Wheel Pointer (chạm ngoài hình tròn -> nhường cho vuốt cuộn trang)
    const wrap = $('wheelWrap');
    let wheelDragging = false;
    wrap?.addEventListener('pointerdown', (e) => {
      const rect = wrap.getBoundingClientRect();
      const r = rect.width / 2;
      const dist = Math.hypot(e.clientX - rect.left - r, e.clientY - rect.top - r);
      if (dist > r) return;

      wheelDragging = true;
      wrap.setPointerCapture?.(e.pointerId);
      pickWheelColorAt(e.clientX, e.clientY, false);
    });
