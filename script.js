const { createFFmpeg, fetchFile } = FFmpeg;
const ffmpeg = createFFmpeg({ log: true });

const selectBtn = document.getElementById('select-btn');
const videoUpload = document.getElementById('video-upload');
const uploadBox = document.getElementById('upload-box');
const editorBox = document.getElementById('editor-box');
const videoPlayer = document.getElementById('video-player');
const startTimeInput = document.getElementById('start-time');
const endTimeInput = document.getElementById('end-time');
const cutBtn = document.getElementById('cut-btn');
const statusText = document.getElementById('status-text');
const downloadLink = document.getElementById('download-link');

let selectedFile = null;

// File select button click
selectBtn.addEventListener('click', () => videoUpload.click());

// Video upload thay tyare
videoUpload.addEventListener('change', (e) => {
    selectedFile = e.target.files[0];
    if (selectedFile) {
        const fileURL = URL.createObjectURL(selectedFile);
        videoPlayer.src = fileURL;
        
        uploadBox.style.display = 'none';
        editorBox.style.display = 'block';

        // Video load thay etle teni total length end-time ma set karvi
        videoPlayer.onloadedmetadata = () => {
            endTimeInput.value = Math.floor(videoPlayer.duration);
            endTimeInput.max = videoPlayer.duration;
            startTimeInput.max = videoPlayer.duration;
        };
    }
});

// Trim button click thay tyare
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

        // Video file ne FFmpeg memory ma lakhvi
        ffmpeg.FS('writeFile', 'input.mp4', await fetchFile(selectedFile));

        // FFmpeg command video trim karva mate (-c copy thi fast cut thase)
        await ffmpeg.run('-ss', `${start}`, '-i', 'input.mp4', '-t', `${duration}`, '-c', 'copy', 'output.mp4');

        // Output file read karvi
        const data = ffmpeg.FS('readFile', 'output.mp4');

        // Download link banavvi
        const videoBlob = new Blob([data.buffer], { type: 'video/mp4' });
        const url = URL.createObjectURL(videoBlob);

        downloadLink.href = url;
        downloadLink.download = `trimmed_${selectedFile.name}`;
        downloadLink.style.display = 'inline-block';
        statusText.innerText = "Video successfully cut thai gayo che!";
    } catch (error) {
        console.error(error);
        statusText.innerText = "Error aavi: Browser security (SharedArrayBuffer) no issue hoi shake che.";
    } finally {
        cutBtn.disabled = false;
    }
});
