// grab all html elements we need
const video = document.getElementById('webcam');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const statusText = document.getElementById('statusText');
const frameCount = document.getElementById('frameCount');
const signName = document.getElementById('signName');
const signDescription = document.getElementById('signDescription');
const lastKey = document.getElementById('lastKey');
const resetBtn = document.getElementById('resetBtn');
const downloadBtn = document.getElementById('downloadBtn');
const framesList = document.getElementById('framesList');

// array to store all captured training frames
let handposeModel;
let capturedFrames = [];

// hand bone connections for drawing the skeleton
const HAND_CONNECTIONS = [
    [0,1],[1,2],[2,3],[3,4],
    [0,5],[5,6],[6,7],[7,8],
    [0,9],[9,10],[10,11],[11,12],
    [0,13],[13,14],[14,15],[15,16],
    [0,17],[17,18],[18,19],[19,20],
    [5,9],[9,13],[13,17]
];

// listen for any key press to capture current hand pose
document.addEventListener('keydown', async (event) => {
    if (event.repeat) return; // ignore when key is held down
    
    // show which key was pressed
    lastKey.textContent = event.key.toUpperCase();
    
    // grab and save the current hand position
    await captureFrame(event.key);
});

// clear all captured frames
resetBtn.addEventListener('click', () => {
    capturedFrames = [];
    updateFramesList();
    updateFrameCount();
    lastKey.textContent = 'None';
});

// export training data as downloadable json file
downloadBtn.addEventListener('click', () => {
    // make sure they actually captured some frames
    if (capturedFrames.length === 0) {
        alert('No frames captured yet! Press any key while showing your hand sign to capture frames.');
        return;
    }
    
    // make sure they named the gesture
    if (!signName.value.trim()) {
        alert('Please enter a sign name before downloading.');
        return;
    }
    
    // bundle everything into a nice data package
    const trainingData = {
        signName: signName.value.trim().toUpperCase(),
        description: signDescription.value.trim() || '',
        capturedDate: new Date().toISOString(),
        totalFrames: capturedFrames.length,
        frames: capturedFrames
    };
    
    // turn the data into json and download it
    const dataStr = JSON.stringify(trainingData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${signName.value.trim().toLowerCase()}_training_data.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url); // clean up memory
    
    console.log('Downloaded training data:', trainingData);
});

// load ml model and start camera
async function initialize() {
    try {
        statusText.textContent = 'Loading model...';
        
        // load the hand detection model
        handposeModel = await handpose.load();
        console.log('Handpose model loaded');
        
        statusText.textContent = 'Starting camera...';
        
        // request camera access
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: 640,
                height: 480,
                facingMode: 'user'
            }
        });
        
        video.srcObject = stream;
        
        // wait for video to be ready
        await new Promise((resolve) => {
            video.onloadedmetadata = () => {
                resolve();
            };
        });
        
        await video.play();
        
        statusText.textContent = 'Active - Press any key to capture';
        console.log('Camera started');
        
        // start the continuous detection loop
        detectHands();
        
    } catch (error) {
        console.error('Initialization error:', error);
        statusText.textContent = 'Error: ' + error.message;
    }
}

// continuously detect and draw hands
async function detectHands() {
    // match canvas size to video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    // clear previous frame
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    try {
        // detect hand in current frame
        const predictions = await handposeModel.estimateHands(video);
        
        if (predictions.length > 0) {
            const hand = predictions[0];
            
            // draw the hand skeleton
            drawHand(hand.landmarks);
        }
        
    } catch (error) {
        console.error('Detection error:', error);
    }
    
    // keep looping
    requestAnimationFrame(detectHands);
}

// draw hand landmarks and connections
function drawHand(landmarks) {
    if (!landmarks || landmarks.length === 0) return;
    
    // draw connecting lines (bones)
    ctx.strokeStyle = '#0066FF';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    HAND_CONNECTIONS.forEach(([startIdx, endIdx]) => {
        const start = landmarks[startIdx];
        const end = landmarks[endIdx];
        
        ctx.beginPath();
        ctx.moveTo(start[0], start[1]);
        ctx.lineTo(end[0], end[1]);
        ctx.stroke();
    });
    
    // draw dots at joint positions
    ctx.fillStyle = '#000000';
    landmarks.forEach(landmark => {
        ctx.beginPath();
        ctx.arc(landmark[0], landmark[1], 6, 0, 2 * Math.PI);
        ctx.fill();
    });
}

// capture the current hand position when key is pressed
async function captureFrame(key) {
    try {
        const predictions = await handposeModel.estimateHands(video);
        
        if (predictions.length > 0) {
            const hand = predictions[0];
            
            // save all the xyz coordinates with metadata
            const frameData = {
                frameNumber: capturedFrames.length + 1,
                timestamp: new Date().toISOString(),
                keyPressed: key,
                landmarks: hand.landmarks.map(point => ({
                    x: point[0],
                    y: point[1],
                    z: point[2] // depth information
                }))
            };
            
            // add to our collection
            capturedFrames.push(frameData);
            updateFramesList();
            updateFrameCount();
            
            console.log(`Frame ${frameData.frameNumber} captured with key "${key}"`);
        } else {
            // no hand visible, can't capture
            console.log('No hand detected - frame not captured');
        }
        
    } catch (error) {
        console.error('Capture error:', error);
    }
}

// update the list showing all captured frames
function updateFramesList() {
    if (capturedFrames.length === 0) {
        framesList.innerHTML = '<div class="empty-state">No frames captured yet. Press any key while showing your hand sign.</div>';
        return;
    }
    
    // build html for each frame
    let html = '';
    capturedFrames.forEach((frame) => {
        html += `
            <div class="frame-item">
                <span class="frame-number">Frame ${frame.frameNumber}</span>
                <span class="frame-landmarks">${frame.landmarks.length} landmarks | Key: ${frame.keyPressed}</span>
            </div>
        `;
    });
    
    framesList.innerHTML = html;
}

// update the frame counter display
function updateFrameCount() {
    frameCount.textContent = capturedFrames.length;
}

// start when page loads
window.addEventListener('load', initialize);
