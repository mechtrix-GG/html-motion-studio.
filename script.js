
const $ = id => document.getElementById(id);

let recorder = null;
let chunks = [];
let recordedBlob = null;
let recordingTimer = null;
let downloadURL = null;

// PREVIEW HTML
function previewHTML() {
  const html = $("source").value;
  $("preview").srcdoc = html;
  updateRatio();
}

$("previewBtn").addEventListener("click", previewHTML);

// RESET HTML
$("sampleBtn").addEventListener("click", () => {
  previewHTML();
});

// RASIO VIDEO
function updateRatio() {
  const ratio = $("ratio").value;
  let value = ratio;

  if (ratio === "custom") {
    value = `${$("ratioW").value}/${$("ratioH").value}`;
  }

  $("preview").style.aspectRatio = value;
}

$("ratio").addEventListener("change", () => {
  $("customRatio").hidden = $("ratio").value !== "custom";
  updateRatio();
});

// MULAI REKAM
$("recordBtn").addEventListener("click", async () => {
  try {
    const duration = Math.max(
      1,
      Math.min(600, Number($("duration").value) || 15)
    );

    if (!navigator.mediaDevices?.getDisplayMedia) {
      alert("Browser tidak mendukung perekaman layar.");
      return;
    }

    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: Number($("fps").value)
      },
      audio: false
    });

    chunks = [];

    recorder = new MediaRecorder(stream);

    recorder.ondataavailable = event => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      recordedBlob = new Blob(chunks, {
        type: "video/webm"
      });

      $("convertBtn").disabled = false;
      $("status").textContent = "Rekaman selesai. Siap dikonversi.";

      stream.getTracks().forEach(track => track.stop());
    };

    recorder.start();

    $("recordBtn").disabled = true;
    $("stopBtn").disabled = false;

    $("status").textContent = "Sedang merekam...";

    recordingTimer = setTimeout(() => {
      stopRecording();
    }, duration * 1000);

  } catch (error) {
    alert("Gagal merekam: " + error.message);
  }
});

// STOP REKAM
function stopRecording() {
  clearTimeout(recordingTimer);

  if (recorder && recorder.state === "recording") {
    recorder.stop();
  }

  $("recordBtn").disabled = false;
  $("stopBtn").disabled = true;
}

$("stopBtn").addEventListener("click", stopRecording);

// KONVERSI MP4
$("convertBtn").addEventListener("click", async () => {
  if (!recordedBlob) return;

  const button = $("convertBtn");
  button.disabled = true;

  try {
    $("status").textContent = "Memuat FFmpeg...";

    const { FFmpeg } = await import(
      "https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js"
    );

    const { toBlobURL } = await import(
      "https://unpkg.com/@ffmpeg/util@0.12.1/dist/esm/index.js"
    );

    const ffmpeg = new FFmpeg();

    const base =
      "https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm";

    await ffmpeg.load({
      coreURL: await toBlobURL(
        base + "/ffmpeg-core.js",
        "text/javascript"
      ),
      wasmURL: await toBlobURL(
        base + "/ffmpeg-core.wasm",
        "application/wasm"
      )
    });

    await ffmpeg.writeFile(
      "input.webm",
      new Uint8Array(await recordedBlob.arrayBuffer())
    );

    // PILIH RESOLUSI
    const resolution = Number($("resolution").value);
    const ratio = $("ratio").value;

    let rw, rh;

    if (ratio === "custom") {
      rw = Number($("ratioW").value);
      rh = Number($("ratioH").value);
    } else {
      [rw, rh] = ratio.split(":").map(Number);
    }

    let width, height;

    if (rw >= rh) {
      width = resolution;
      height = resolution * rh / rw;
    } else {
      height = resolution;
      width = resolution * rw / rh;
    }

    width = Math.round(width / 2) * 2;
    height = Math.round(height / 2) * 2;

    const fps = Number($("fps").value);

    $("status").textContent = "Mengubah video ke MP4...";

    await ffmpeg.exec([
      "-i", "input.webm",
      "-vf",
      `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,fps=${fps}`,
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-pix_fmt", "yuv420p",
      "-movflags", "+faststart",
      "output.mp4"
    ]);

    const output = await ffmpeg.readFile("output.mp4");

    const blob = new Blob([output], {
      type: "video/mp4"
    });

    if (downloadURL) {
      URL.revokeObjectURL(downloadURL);
    }

    downloadURL = URL.createObjectURL(blob);

    const link = $("download");

    link.href = downloadURL;
    link.download = "html-motion-studio.mp4";
    link.hidden = false;

    $("status").textContent = "Video berhasil dibuat!";

    // Download langsung
    link.click();

    await ffmpeg.terminate();

  } catch (error) {
    $("status").textContent =
      "Gagal: " + error.message;
  } finally {
    button.disabled = false;
  }
});

// PREVIEW AWAL
previewHTML();
