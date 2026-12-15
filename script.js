const { createFFmpeg, fetchFile } = FFmpeg;
const ffmpeg = createFFmpeg({ log: true });

const selectBtn = document.getElementById('select-btn');
const videoUpload = document.getElementById('video-upload');
const uploadBox = document.getElementById('upload-box');
const editorBox = document.getElementById('editor-box');
const videoPlayer = document.getElementById('video-player');

const startSlider = document.getElementById('start-slider');
const endSlider = document.getElementById('end-slider');
const startLabel = document.getElementById('start-label');
const endLabel = document.getElementById('end-label');
const durationLabel = document.getElementById('duration-label');

const startTimeInput = document.getElementById('start-time');
const endTimeInput = document.getElementById('end-time');
const cutBtn = document.getElementById('cut-btn');
const statusText = document.getElementById('status-text');
const downloadLink = document.getElementById('download-link');

let selectedFile = null;

function syncUI(startVal, endVal, seekTarget = null) {
    const start = Math.max(0, parseFloat(startVal) || 0);
    const end = Math.max(start, parseFloat(endVal) || 0);

    startSlider.value = start;
    endSlider.value = end;
    startTimeInput.value = start.toFixed(1);
    endTimeInput.value = end.toFixed(1);

    startLabel.innerText = `${start.toFixed(1)}s`;
    endLabel.innerText = `${end.toFixed(1)}s`;
    durationLabel.innerText = `${Math.max(0, end - start).toFixed(1)}s`;

    if (seekTarget !== null && !Number.isNaN(seekTarget)) {
        videoPlayer.currentTime = seekTarget;
    }
}

selectBtn.addEventListener('click', () => videoUpload.click());

videoUpload.addEventListener('change', (e) => {
    selectedFile = e.target.files[0];
    if (selectedFile) {
        videoPlayer.src = URL.createObjectURL(selectedFile);
        uploadBox.style.display = 'none';
        editorBox.style.display = 'block';

        videoPlayer.onloadedmetadata = () => {
            const total = Number(videoPlayer.duration.toFixed(1));
            startSlider.max = total;
            endSlider.max = total;
            startTimeInput.max = total;
            endTimeInput.max = total;
            syncUI(0, total);
        };
    }
});

startSlider.addEventListener('input', () => {
    let s = parseFloat(startSlider.value);
    let e = parseFloat(endSlider.value);
    if (s >= e) e = Math.min(parseFloat(startSlider.max), s + 0.5);
    syncUI(s, e, s);
});

endSlider.addEventListener('input', () => {
    let s = parseFloat(startSlider.value);
    let e = parseFloat(endSlider.value);
    if (e <= s) s = Math.max(0, e - 0.5);
    syncUI(s, e, e);
});

startTimeInput.addEventListener('change', () => {
    syncUI(startTimeInput.value, endTimeInput.value, parseFloat(startTimeInput.value));
});

endTimeInput.addEventListener('change', () => {
    syncUI(startTimeInput.value, endTimeInput.value, parseFloat(endTimeInput.value));
});

cutBtn.addEventListener('click', async () => {
    if (!selectedFile) return;

    const start = parseFloat(startTimeInput.value);
    const end = parseFloat(endTimeInput.value);

    if (start >= end) {
        alert("Start time, End time karta ocho hovo joie!");
        return;
    }

    const duration = end - start;
    cutBtn.disabled = true;
    downloadLink.style.display = 'none';
    statusText.innerText = "FFmpeg load thai rahyu che... (Pehli vaar thodo samay lagse)";

    try {
        if (!ffmpeg.isLoaded()) {
            await ffmpeg.load();
        }

        statusText.innerText = "Video cut thai rahyo che, rah juo...";
        ffmpeg.FS('writeFile', 'input.mp4', await fetchFile(selectedFile));
        await ffmpeg.run('-ss', `${start}`, '-i', 'input.mp4', '-t', `${duration}`, '-c', 'copy', 'output.mp4');

        const data = ffmpeg.FS('readFile', 'output.mp4');
        const videoBlob = new Blob([data.buffer], { type: 'video/mp4' });

        downloadLink.href = URL.createObjectURL(videoBlob);
        downloadLink.download = `trimmed_${selectedFile.name}`;
        downloadLink.style.display = 'inline-block';
        statusText.innerText = "Video successfully cut thai gayo che!";
    } catch (error) {
        console.error(error);
        statusText.innerText = "Error aavi: coi-serviceworker.js load thayu che ke nahi te check karo.";
    } finally {
        cutBtn.disabled = false;
    }
});
