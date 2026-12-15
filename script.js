const { createFFmpeg, fetchFile } = FFmpeg;
const ffmpeg = createFFmpeg({ log: true });

const selectBtn = document.getElementById('select-btn');
const changeFileBtn = document.getElementById('change-file-btn');
const resetBtn = document.getElementById('reset-btn');
const videoUpload = document.getElementById('video-upload');
const uploadBox = document.getElementById('upload-box');
const editorBox = document.getElementById('editor-box');
const fileTitle = document.getElementById('file-title');
const videoPlayer = document.getElementById('video-player');

const timelineBar = document.getElementById('timeline-bar');
const canvas = document.getElementById('filmstrip-canvas');
const ctx = canvas.getContext('2d');
const shadeLeft = document.getElementById('shade-left');
const shadeRight = document.getElementById('shade-right');
const trimWindow = document.getElementById('trim-window');
const handleLeft = document.getElementById('handle-left');
const handleRight = document.getElementById('handle-right');
const playLine = document.getElementById('play-line');

const startTag = document.getElementById('start-tag');
const curTag = document.getElementById('cur-tag');
const endTag = document.getElementById('end-tag');

const playBtn = document.getElementById('play-btn');
const startTimeInput = document.getElementById('start-time');
const endTimeInput = document.getElementById('end-time');
const cutBtn = document.getElementById('cut-btn');
const statusText = document.getElementById('status-text');
const downloadLink = document.getElementById('download-link');

let selectedFile = null;
let totalDuration = 0;
let startSec = 0;
let endSec = 0;
let dragMode = null;

function fmt(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${r.toFixed(1).padStart(4, '0')}`;
}

function syncTrim(seekTo = null) {
    if (!totalDuration) return;
    startSec = Math.max(0, Math.min(startSec, endSec - 0.2));
    endSec = Math.min(totalDuration, Math.max(endSec, startSec + 0.2));

    const leftPct = (startSec / totalDuration) * 100;
    const rightPct = (endSec / totalDuration) * 100;

    shadeLeft.style.width = `${leftPct}%`;
    shadeRight.style.width = `${100 - rightPct}%`;
    trimWindow.style.left = `${leftPct}%`;
    trimWindow.style.width = `${Math.max(0, rightPct - leftPct)}%`;

    handleLeft.style.left = `calc(${leftPct}% - 7px)`;
    handleRight.style.left = `calc(${rightPct}% - 7px)`;

    startTag.textContent = fmt(startSec);
    endTag.textContent = fmt(endSec);

    if (document.activeElement !== startTimeInput) startTimeInput.value = startSec.toFixed(1);
    if (document.activeElement !== endTimeInput) endTimeInput.value = endSec.toFixed(1);

    if (seekTo !== null && !Number.isNaN(seekTo)) {
        videoPlayer.currentTime = seekTo;
    }
}

async function buildFilmstrip(file) {
    const tempVid = document.createElement('video');
    tempVid.src = URL.createObjectURL(file);
    tempVid.muted = true;
    tempVid.playsInline = true;

    await new Promise((res) => { tempVid.onloadedmetadata = res; });

    const rect = timelineBar.getBoundingClientRect();
    const w = Math.max(500, Math.floor(rect.width || 800));
    const h = 62;
    canvas.width = w;
    canvas.height = h;

    const count = Math.max(8, Math.floor(w / 62));
    const stepW = w / count;

    for (let i = 0; i < count; i++) {
        const t = Math.min(tempVid.duration - 0.05, (i / count) * tempVid.duration);
        tempVid.currentTime = Math.max(0, t);
        await new Promise((res) => { tempVid.onseeked = res; });
        ctx.drawImage(tempVid, i * stepW, 0, stepW, h);
    }

    URL.revokeObjectURL(tempVid.src);
}

selectBtn.addEventListener('click', () => videoUpload.click());
changeFileBtn.addEventListener('click', () => videoUpload.click());

videoUpload.addEventListener('change', (e) => {
    selectedFile = e.target.files[0];
    if (!selectedFile) return;

    fileTitle.textContent = selectedFile.name;
    videoPlayer.src = URL.createObjectURL(selectedFile);
    uploadBox.style.display = 'none';
    editorBox.style.display = 'block';
    downloadLink.style.display = 'none';
    statusText.textContent = 'Timeline frames banavi rahya che...';

    videoPlayer.onloadedmetadata = async () => {
        totalDuration = videoPlayer.duration;
        startSec = 0;
        endSec = totalDuration;
        startTimeInput.max = totalDuration;
        endTimeInput.max = totalDuration;
        syncTrim(0);
        await buildFilmstrip(selectedFile);
        statusText.textContent = '';
    };
});

resetBtn.addEventListener('click', () => {
    if (!totalDuration) return;
    startSec = 0;
    endSec = totalDuration;
    syncTrim(0);
    statusText.textContent = 'Reset thayu';
});

playBtn.addEventListener('click', () => {
    if (videoPlayer.paused) {
        if (videoPlayer.currentTime < startSec || videoPlayer.currentTime >= endSec) {
            videoPlayer.currentTime = startSec;
        }
        videoPlayer.play();
        playBtn.textContent = '❚❚';
    } else {
        videoPlayer.pause();
        playBtn.textContent = '▶';
    }
});

videoPlayer.addEventListener('timeupdate', () => {
    if (!totalDuration) return;
    const pct = (videoPlayer.currentTime / totalDuration) * 100;
    playLine.style.left = `${pct}%`;
    curTag.textContent = fmt(videoPlayer.currentTime);

    if (videoPlayer.currentTime >= endSec) {
        videoPlayer.pause();
        playBtn.textContent = '▶';
        videoPlayer.currentTime = startSec;
    }
});

handleLeft.addEventListener('mousedown', () => { dragMode = 'start'; });
handleRight.addEventListener('mousedown', () => { dragMode = 'end'; });

timelineBar.addEventListener('mousedown', (e) => {
    if (e.target === handleLeft || e.target === handleRight || !totalDuration) return;
    const rect = timelineBar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    videoPlayer.currentTime = ratio * totalDuration;
});

window.addEventListener('mousemove', (e) => {
    if (!dragMode || !totalDuration) return;
    const rect = timelineBar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const sec = ratio * totalDuration;

    if (dragMode === 'start') {
        startSec = sec;
        syncTrim(startSec);
    } else if (dragMode === 'end') {
        endSec = sec;
        syncTrim(endSec);
    }
});

window.addEventListener('mouseup', () => {
    dragMode = null;
});

startTimeInput.addEventListener('change', () => {
    startSec = parseFloat(startTimeInput.value) || 0;
    syncTrim(startSec);
});

endTimeInput.addEventListener('change', () => {
    endSec = parseFloat(endTimeInput.value) || 0;
    syncTrim(endSec);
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
        const url = URL.createObjectURL(videoBlob);

        downloadLink.href = url;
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
