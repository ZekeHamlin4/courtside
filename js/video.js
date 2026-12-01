/* Courtside: turn a play into a video file (MP4 where the browser can, otherwise WebM). */
(function () {
  const { h } = CS;
  const STEP = 1600, GAP = 350, HOLD_START = 1200, HOLD_END = 1600;

  const pickType = () => {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return null;
    return ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
      .find((m) => MediaRecorder.isTypeSupported(m)) || null;
  };
  CS.canRecordVideo = () => !!pickType();

  /* SVG drawn as an image can't see the page's CSS, so swap CSS variables for real values */
  const DISPLAY_FONT = "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
  function svgToImage(svg, w, hgt) {
    const clone = svg.cloneNode(true);
    clone.setAttribute('width', w);
    clone.setAttribute('height', hgt);
    let xml = new XMLSerializer().serializeToString(clone);
    xml = xml.replace(/var\(--font-display\)/g, DISPLAY_FONT).replace(/var\(--[\w-]+,\s*([^)]+)\)/g, '$1');
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    return img.decode().then(() => img);
  }

  function wrapText(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines.slice(0, 2);
  }

  CS.recordVideo = async (play, onProgress) => {
    const type = pickType();
    if (!type) throw new Error('This browser cannot make videos.');
    const N = play.phases.length;
    const full = CS.isFull(play);
    const W = full ? 720 : 1080;
    const courtH = Math.round((W * CS.courtHeight(play)) / 500);
    const top = full ? 96 : 130, bottom = full ? 120 : 150;
    const H = (top + courtH + bottom) & ~1;
    const canvas = h('canvas', { width: W, height: H });
    const ctx = canvas.getContext('2d');
    const svg = CS.newCourtSvg();
    const total = HOLD_START + N * (STEP + GAP) + HOLD_END;
    const font = (size, weight = 700) => `${weight} ${size}px ${DISPLAY_FONT}`;

    async function frame(t) {
      let label, note;
      if (t < HOLD_START) {
        CS.drawStep(svg, play, 0);
        label = 'Step 1 of ' + N;
        note = play.phases[0].note;
      } else if (t < HOLD_START + N * (STEP + GAP)) {
        const k = t - HOLD_START;
        const i = Math.min(N - 1, Math.floor(k / (STEP + GAP)));
        CS.drawScene(svg, play, CS.frameAt(play, i, (k - i * (STEP + GAP)) / STEP));
        label = 'Step ' + (i + 1) + ' of ' + N;
        note = play.phases[i].note;
      } else {
        CS.drawStep(svg, play, N);
        label = 'Finished';
        note = '';
      }
      const img = await svgToImage(svg, W, courtH);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#123f78');
      g.addColorStop(1, '#051427');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(img, 0, top, W, courtH);
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      ctx.font = font(full ? 44 : 60, 800);
      ctx.fillText(play.name || 'Play', 28, top / 2, W - 56);
      ctx.fillStyle = '#66ccff';
      ctx.font = font(full ? 34 : 44);
      ctx.fillText(label, 28, top + courtH + (full ? 32 : 40), W - 56);
      ctx.fillStyle = '#e6f2ff';
      ctx.font = font(full ? 26 : 34, 600);
      wrapText(ctx, note, W - 56).forEach((ln, j) => ctx.fillText(ln, 28, top + courtH + (full ? 72 : 88) + j * (full ? 30 : 40)));
    }

    await frame(0);
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4000000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((res) => (rec.onstop = res));
    rec.start(250);
    const t0 = performance.now();
    for (;;) {
      const t = performance.now() - t0;
      await frame(Math.min(t, total));
      onProgress && onProgress(Math.min(1, t / total));
      if (t >= total) break;
      await new Promise((r) => requestAnimationFrame(r));
    }
    rec.stop();
    await stopped;
    stream.getTracks().forEach((tr) => tr.stop());
    const blob = new Blob(chunks, { type: type.split(';')[0] });
    if (!blob.size) throw new Error('The video came out empty.');
    return blob;
  };

  /* dialog: make the video, then share or save it */
  CS.videoDialog = (play) => {
    if (!CS.canRecordVideo()) {
      CS.modal('Save as video', h('p', {}, 'This browser can\'t make videos. Try Chrome, Edge, or Safari on a recent iPhone.'),
        h('p', { class: 'muted' }, 'You can still send the play with Share: it opens as an animation for whoever you send it to.'));
      return;
    }
    const fill = h('div', { class: 'bar-fill' });
    const status = h('p', {}, 'Making the video. Keep this screen open, it takes about as long as the play.');
    const body = h('div', { class: 'video-make' }, status, h('div', { class: 'bar big video-bar' }, fill));
    let cancelled = false;
    const close = CS.modal('Save as video', body);
    const wrapClose = () => { cancelled = true; close(); };
    body.closest('.modal-wrap').querySelector('.modal-head .btn').onclick = wrapClose;
    CS.recordVideo(play, (p) => (fill.style.width = Math.round(p * 100) + '%')).then((blob) => {
      if (cancelled) return;
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const fname = (play.name || 'play').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.' + ext;
      const file = new File([blob], fname, { type: blob.type });
      const url = URL.createObjectURL(blob);
      const canShare = navigator.canShare && navigator.canShare({ files: [file] });
      body.replaceChildren(
        h('video', { class: 'video-preview', src: url, controls: true, playsinline: true, muted: true, autoplay: true, loop: true }),
        h('div', { class: 'row gap wrap' },
          canShare && h('button', { class: 'btn primary', onclick: () => navigator.share({ files: [file], title: play.name }).catch(() => {}) }, 'Send video…'),
          h('a', { class: 'btn' + (canShare ? '' : ' primary'), href: url, download: fname }, 'Save to device')),
        h('p', { class: 'muted small' }, canShare
          ? '"Send video" opens your phone\'s share menu so you can text it or post it to the team chat.'
          : 'Saved videos go to your Downloads folder.' + (ext === 'webm' ? ' This browser makes WebM videos, which play on most phones and computers.' : '')));
    }).catch((err) => {
      if (cancelled) return;
      body.replaceChildren(h('p', {}, 'Sorry, the video could not be made: ' + err.message));
    });
  };
})();
