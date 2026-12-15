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

const captionLang = document.getElementById('caption-lang');
const captionBtn = document.getElementById('caption-btn');
const burnCaptionsCheck = document.getElementById('burn-captions-check');
const captionBox = document.getElementById('caption-box');
const srtDownload = document.getElementById('srt-download');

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

// Caption state
let recognition = null;
let isRecognizing = false;
let captionsList = [];
let cueStartTime = 0;

function fmt(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${r.toFixed(1).padStart(4, '0')}`;
}

function fmtSRT(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = Math.floor(s % 60);
    const ms = Math.floor((s - Math.floor(s)) * 1000);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

// Wrap long caption lines so text stays well inside frame with padding
function wrapCaptionText(text, maxCharsPerLine = 36) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';

    for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length <= maxCharsPerLine) {
            current = candidate;
        } else {
            if (current) lines.push(current);
            current = word;
        }
    }
    if (current) lines.push(current);
    return lines.slice(0, 2).join('\n');
}

function buildSRTString(trimStart = 0, trimEnd = null) {
    const filtered = captionsList
        .map((c) => {
            const adjStart = Math.max(0, c.start - trimStart);
            const adjEnd = trimEnd !== null ? Math.min(trimEnd - trimStart, c.end - trimStart) : Math.max(adjStart + 0.5, c.end - trimStart);
            return {
                start: adjStart,
                end: adjEnd,
                text: wrapCaptionText(c.text, 36)
            };
        })
        .filter((c) => c.end > c.start + 0.1 && c.text.length > 0);

    return filtered
        .map((c, idx) => `${idx + 1}\n${fmtSRT(c.start)} --> ${fmtSRT(c.end)}\n${c.text}\n`)
        .join('\n');
}

function updateSRTDownloadLink() {
    if (!captionsList.length) return;
    const srtContent = buildSRTString(0, totalDuration || null);
    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
    srtDownload.href = URL.createObjectURL(blob);
    srtDownload.download = `${(selectedFile?.name || 'video').replace(/\.[^/.]+$/, '')}.srt`;
    srtDownload.style.display = 'inline-block';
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

captionBtn.addEventListener('click', () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
        alert("Tamara browser ma Web Speech API support nathi (Chrome ma try karo).");
        return;
    }

    if (isRecognizing) {
        isRecognizing = false;
        recognition.stop();
        captionBtn.textContent = '🎙 Start Auto Captions';
        statusText.textContent = 'Captions saved.';
        updateSRTDownloadLink();
        return;
    }

    captionsList = [];
    srtDownload.style.display = 'none';
    recognition = new SpeechRec();
    recognition.lang = captionLang.value;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
        isRecognizing = true;
        cueStartTime = videoPlayer.currentTime || 0;
        captionBtn.textContent = '⏹ Stop Captions';
        captionBox.style.display = 'block';
        statusText.textContent = `Listening (${captionLang.value})... Video play karo.`;
        if (videoPlayer.paused) {
            videoPlayer.play();
            playBtn.textContent = '❚❚';
        }
    };

    recognition.onresult = (event) => {
        let interimText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript.trim();
            if (event.results[i].isFinal) {
                const endT = Math.max(cueStartTime + 0.5, videoPlayer.currentTime || cueStartTime + 1);
                captionsList.push({
                    start: cueStartTime,
                    end: endT,
                    text: transcript
                });
                cueStartTime = videoPlayer.currentTime || endT;
                captionBox.textContent = wrapCaptionText(transcript, 36);
                updateSRTDownloadLink();
            } else {
                interimText += transcript + ' ';
            }
        }
        if (interimText.trim()) {
            captionBox.textContent = wrapCaptionText(interimText.trim(), 36);
        }
    };

    recognition.onerror = (e) => {
        console.error(e);
        statusText.textContent = `Caption error: ${e.error}`;
    };

    recognition.onend = () => {
        if (isRecognizing) {
            cueStartTime = videoPlayer.currentTime || 0;
            try { recognition.start(); } catch (_) {}
        } else {
            captionBtn.textContent = '🎙 Start Auto Captions';
        }
    };

    try {
        recognition.start();
    } catch (err) {
        console.error(err);
    }
});

selectBtn.addEventListener('click', () => videoUpload.click());
changeFileBtn.addEventListener('click', () => videoUpload.click());

videoUpload.addEventListener('change', (e) => {
    selectedFile = e.target.files[0];
    if (!selectedFile) return;

    captionsList = [];
    captionBox.style.display = 'none';
    captionBox.textContent = '';
    srtDownload.style.display = 'none';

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
    const curT = videoPlayer.currentTime;
    const pct = (curT / totalDuration) * 100;
    playLine.style.left = `${pct}%`;
    curTag.textContent = fmt(curT);

    if (!isRecognizing && captionsList.length > 0) {
        const activeCue = captionsList.find(c => curT >= c.start && curT <= c.end);
        if (activeCue) {
            captionBox.style.display = 'block';
            captionBox.textContent = wrapCaptionText(activeCue.text, 36);
        } else {
            captionBox.style.display = 'none';
        }
    }

    if (curT >= endSec) {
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
    statusText.innerText = "FFmpeg load thai rahyu che...";

    try {
        if (!ffmpeg.isLoaded()) {
            await ffmpeg.load();
        }

        statusText.innerText = "Video trim thai rahyu che...";
        ffmpeg.FS('writeFile', 'input.mp4', await fetchFile(selectedFile));

        const hasCaptions = burnCaptionsCheck.checked && captionsList.length > 0;
        let args;

        if (hasCaptions) {
            const srtTrimmed = buildSRTString(start, end);
            ffmpeg.FS('writeFile', 'subs.srt', new TextEncoder().encode(srtTrimmed));

            // Safe margins (MarginL/R = 45, MarginV = 35) + dark box padding (BorderStyle=3)
            const styleStr = "FontSize=18,PrimaryColour=&H00FFFFFF,BackColour=&H99000000,BorderStyle=3,Outline=6,Shadow=0,Alignment=2,MarginL=45,MarginR=45,MarginV=35";
            args = [
                '-ss', `${start}`,
                '-i', 'input.mp4',
                '-t', `${duration}`,
                '-vf', `subtitles=subs.srt:force_style='${styleStr}'`,
                '-c:v', 'libx264',
                '-preset', 'ultrafast',
                '-c:a', 'aac',
                'output.mp4'
            ];
        } else {
            args = ['-ss', `${start}`, '-i', 'input.mp4', '-t', `${duration}`, '-c', 'copy', 'output.mp4'];
        }

        await ffmpeg.run(...args);

        const data = ffmpeg.FS('readFile', 'output.mp4');
        const videoBlob = new Blob([data.buffer], { type: 'video/mp4' });
        const url = URL.createObjectURL(videoBlob);

        downloadLink.href = url;
        downloadLink.download = `trimmed_${selectedFile.name}`;
        downloadLink.style.display = 'inline-block';
        statusText.innerText = hasCaptions
            ? "Captions sathe video taiyar che! Download dabavo."
            : "Video successfully cut thai gayo che!";
    } catch (error) {
        console.error(error);
        statusText.innerText = "Error aavi: Caption burn filter mate jo error ave to 'Burn Captions in Video' uncheck kari ne try karo.";
    } finally {
        cutBtn.disabled = false;
    }
});
