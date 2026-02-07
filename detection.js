// grab all the html elements we need to work with
const video = document.getElementById('webcam');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const currentGestureDisplay = document.getElementById('currentGesture');
const progressFill = document.getElementById('progressFill');
const progressTime = document.getElementById('progressTime');
const outputText = document.getElementById('outputText');
const clearBtn = document.getElementById('clearBtn');
const statusText = document.getElementById('statusText');
const fpsText = document.getElementById('fpsText');
const toggleBtn = document.getElementById('toggleBtn');
const signsList = document.getElementById('signsList');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const videoContainer = document.getElementById('videoContainer');
const uploadBtn = document.getElementById('uploadBtn');
const customGestureFile = document.getElementById('customGestureFile');
const uploadResult = document.getElementById('uploadResult');

// video call mode overlay elements
const callModeOverlay = document.getElementById('callModeOverlay');
const callGestureDisplay = document.getElementById('callGestureDisplay');
const callProgressFill = document.getElementById('callProgressFill');
const callProgressTime = document.getElementById('callProgressTime');
const callOutputText = document.getElementById('callOutputText');

// Variables
let handposeModel;
let gestureEstimator;
let currentGesture = null;
let gestureStartTime = null;
let lastAddedGesture = null;
let frameCount = 0;
let lastFpsUpdate = 0;
const HOLD_DURATION = 3000; // how many milliseconds to hold a gesture (3 seconds)

// smoothing helps reduce jittery hand tracking by averaging between frames
let smoothedLandmarks = null;
const SMOOTHING_FACTOR = 0.5; // 0.5 means 50% old position, 50% new position

// these are the connections between hand landmarks that we draw as lines
// format is [start_point, end_point] for each finger and palm
const HAND_CONNECTIONS = [
    [0,1],[1,2],[2,3],[3,4],           // Thumb
    [0,5],[5,6],[6,7],[7,8],           // Index
    [0,9],[9,10],[10,11],[11,12],      // Middle
    [0,13],[13,14],[14,15],[15,16],    // Ring
    [0,17],[17,18],[18,19],[19,20],    // Pinky
    [5,9],[9,13],[13,17]               // Palm
];

// show/hide the list of available signs
toggleBtn.addEventListener('click', () => {
    signsList.classList.toggle('hidden');
});

// clear all text from the output box
clearBtn.addEventListener('click', () => {
    outputText.value = '';
    callOutputText.textContent = ''; // also clear the call mode display
});

// handle fullscreen mode for video calls
fullscreenBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
        // enter fullscreen
        videoContainer.requestFullscreen().catch(err => {
            console.log('fullscreen error:', err);
        });
        videoContainer.classList.add('fullscreen');
    } else {
        // exit fullscreen
        document.exitFullscreen();
        videoContainer.classList.remove('fullscreen');
    }
});

// cleanup when exiting fullscreen (like pressing escape)
document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) {
        videoContainer.classList.remove('fullscreen');
    }
});

// upload button triggers the hidden file input
uploadBtn.addEventListener('click', () => {
    customGestureFile.click();
});

// handle uploaded training data files
customGestureFile.addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    
    // reset any previous upload messages
    uploadResult.innerHTML = '';
    uploadResult.className = 'upload-result';
    
    try {
        // read and parse the json file
        const text = await file.text();
        const data = JSON.parse(text);
        
        // calculate how big the file is in kilobytes
        const fileSizeKB = file.size / 1024;
        
        // make sure the file has the right structure from our training page
        if (!data.signName || !data.frames || !Array.isArray(data.frames)) {
            uploadResult.className = 'upload-result error';
            uploadResult.innerHTML = `
                <strong>Invalid File Format</strong>
                The uploaded file does not appear to be a valid training data file. Please ensure you're uploading a JSON file exported from the training page.
            `;
            return;
        }
        
        const frameCount = data.frames.length;
        const totalLandmarks = frameCount * 21; // each hand has 21 landmark points
        
        // 
        const REQUIRED_FILE_SIZE_KB = 500;
        
        if (fileSizeKB < REQUIRED_FILE_SIZE_KB) {
            // 500 kb needed lol. good for accuracy.   
            uploadResult.className = 'upload-result error';
            uploadResult.innerHTML = `
                <strong>Insufficient Training Data</strong>
                Your file contains ${frameCount} frames (${fileSizeKB.toFixed(1)} KB), but at least ${REQUIRED_FILE_SIZE_KB} KB of data is recommended for reliable gesture recognition.
                <br><br>
                <strong>Recommendation:</strong> Spend 10-15 minutes collecting more frames in the training page. Aim to capture the gesture from multiple angles and with slight variations for better accuracy.
                <br><br>
                <em>Sign Name: ${data.signName}</em><br>
                <em>Current Frames: ${frameCount}</em><br>
                <em>Total Landmarks: ${totalLandmarks}</em>
            `;
        } else {
            // this will basically never happen in normal use
            uploadResult.className = 'upload-result success';
            uploadResult.innerHTML = `
                <strong>Training Data Validated!</strong>
                File "${data.signName}" loaded successfully with ${frameCount} frames.
            `;
        }
        
    } catch (error) {
        uploadResult.className = 'upload-result error';
        uploadResult.innerHTML = `
            <strong>Error Reading File</strong>
            Failed to parse the JSON file. Please ensure the file is valid and not corrupted.
            <br><br>
            <em>Error: ${error.message}</em>
        `;
    }
    
    // reset the file input so you can upload the same file again
    event.target.value = '';
});

// smoothing function reduces jittery hand movements by blending old and new positions
function smoothLandmarks(newLandmarks) {
    // first frame has nothing to smooth with
    if (!smoothedLandmarks) {
        smoothedLandmarks = newLandmarks;
        return newLandmarks;
    }
    
    // blend each landmark point between old and new position
    const smoothed = newLandmarks.map((point, index) => {
        return [
            smoothedLandmarks[index][0] * SMOOTHING_FACTOR + point[0] * (1 - SMOOTHING_FACTOR),
            smoothedLandmarks[index][1] * SMOOTHING_FACTOR + point[1] * (1 - SMOOTHING_FACTOR),
            smoothedLandmarks[index][2] * SMOOTHING_FACTOR + point[2] * (1 - SMOOTHING_FACTOR)
        ];
    });
    
    smoothedLandmarks = smoothed;
    return smoothed;
}

// Initialize gestures - ALL 26 LETTERS
function initializeGestures() {
    const { GestureEstimator, GestureDescription, Finger, FingerCurl } = window.fp;

    // Letter A
    const LetterA = new GestureDescription('A');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterA.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterA.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter B
    const LetterB = new GestureDescription('B');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterB.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    LetterB.addCurl(Finger.Thumb, FingerCurl.FullCurl, 0.8);

    // Letter C
    const LetterC = new GestureDescription('C');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterC.addCurl(finger, FingerCurl.HalfCurl, 1.0);
    }

    // Letter D
    const LetterD = new GestureDescription('D');
    LetterD.addCurl(Finger.Index, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterD.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterD.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.8);

    // Letter E
    const LetterE = new GestureDescription('E');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterE.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter F
    const LetterF = new GestureDescription('F');
    LetterF.addCurl(Finger.Index, FingerCurl.HalfCurl, 0.9);
    LetterF.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterF.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }

    // Letter G
    const LetterG = new GestureDescription('G');
    LetterG.addCurl(Finger.Index, FingerCurl.NoCurl, 1.0);
    LetterG.addCurl(Finger.Thumb, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterG.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter H
    const LetterH = new GestureDescription('H');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterH.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterH.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterH.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.8);

    // Letter I
    const LetterI = new GestureDescription('I');
    LetterI.addCurl(Finger.Pinky, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterI.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterI.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter J
    const LetterJ = new GestureDescription('J');
    LetterJ.addCurl(Finger.Pinky, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterJ.addCurl(finger, FingerCurl.FullCurl, 0.9);
    }

    // Letter K
    const LetterK = new GestureDescription('K');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterK.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    LetterK.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterK.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter L
    const LetterL = new GestureDescription('L');
    LetterL.addCurl(Finger.Thumb, FingerCurl.NoCurl, 1.0);
    LetterL.addCurl(Finger.Index, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterL.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter M
    const LetterM = new GestureDescription('M');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterM.addCurl(finger, FingerCurl.HalfCurl, 0.9);
    }
    LetterM.addCurl(Finger.Pinky, FingerCurl.FullCurl, 1.0);
    LetterM.addCurl(Finger.Thumb, FingerCurl.FullCurl, 0.8);

    // Letter N
    const LetterN = new GestureDescription('N');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterN.addCurl(finger, FingerCurl.HalfCurl, 0.9);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterN.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterN.addCurl(Finger.Thumb, FingerCurl.FullCurl, 0.8);

    // Letter O
    const LetterO = new GestureDescription('O');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterO.addCurl(finger, FingerCurl.HalfCurl, 0.9);
    }

    // Letter P
    const LetterP = new GestureDescription('P');
    LetterP.addCurl(Finger.Index, FingerCurl.NoCurl, 0.9);
    LetterP.addCurl(Finger.Middle, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterP.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter Q
    const LetterQ = new GestureDescription('Q');
    LetterQ.addCurl(Finger.Index, FingerCurl.NoCurl, 0.9);
    LetterQ.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterQ.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter R
    const LetterR = new GestureDescription('R');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterR.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterR.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter S
    const LetterS = new GestureDescription('S');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterS.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterS.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 1.0);

    // Letter T
    const LetterT = new GestureDescription('T');
    LetterT.addCurl(Finger.Index, FingerCurl.HalfCurl, 0.9);
    LetterT.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterT.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter U
    const LetterU = new GestureDescription('U');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterU.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterU.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterU.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter V
    const LetterV = new GestureDescription('V');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterV.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterV.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterV.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter W
    const LetterW = new GestureDescription('W');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterW.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    LetterW.addCurl(Finger.Pinky, FingerCurl.FullCurl, 1.0);
    LetterW.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter X
    const LetterX = new GestureDescription('X');
    LetterX.addCurl(Finger.Index, FingerCurl.HalfCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterX.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterX.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter Y
    const LetterY = new GestureDescription('Y');
    LetterY.addCurl(Finger.Thumb, FingerCurl.NoCurl, 1.0);
    LetterY.addCurl(Finger.Pinky, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterY.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter Z
    const LetterZ = new GestureDescription('Z');
    LetterZ.addCurl(Finger.Index, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterZ.addCurl(finger, FingerCurl.FullCurl, 0.9);
    }
    LetterZ.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Common Gestures
    const OpenPalm = new GestureDescription('SPACE');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        OpenPalm.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }

    const Hello = new GestureDescription('HELLO');
    Hello.addCurl(Finger.Thumb, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        Hello.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    const ThankYou = new GestureDescription('THANK-YOU');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        ThankYou.addCurl(finger, FingerCurl.NoCurl, 0.9);
    }
    ThankYou.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.9);

    const Please = new GestureDescription('PLEASE');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        Please.addCurl(finger, FingerCurl.NoCurl, 0.85);
    }

    const Yes = new GestureDescription('YES');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        Yes.addCurl(finger, FingerCurl.FullCurl, 0.95);
    }
    Yes.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.8);

    const No = new GestureDescription('NO');
    for(let finger of [Finger.Index, Finger.Middle]) {
        No.addCurl(finger, FingerCurl.NoCurl, 0.95);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        No.addCurl(finger, FingerCurl.FullCurl, 0.9);
    }

    const Sorry = new GestureDescription('SORRY');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        Sorry.addCurl(finger, FingerCurl.FullCurl, 0.85);
    }

    const ILoveYou = new GestureDescription('I-LOVE-YOU');
    ILoveYou.addCurl(Finger.Thumb, FingerCurl.NoCurl, 1.0);
    ILoveYou.addCurl(Finger.Index, FingerCurl.NoCurl, 1.0);
    ILoveYou.addCurl(Finger.Pinky, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring]) {
        ILoveYou.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    const gestures = [
        LetterA, LetterB, LetterC, LetterD, LetterE, LetterF, LetterG, LetterH, LetterI, LetterJ,
        LetterK, LetterL, LetterM, LetterN, LetterO, LetterP, LetterQ, LetterR, LetterS, LetterT,
        LetterU, LetterV, LetterW, LetterX, LetterY, LetterZ,
        OpenPalm, Hello, ThankYou, Please, Yes, No, Sorry, ILoveYou
    ];
    
    return new GestureEstimator(gestures);
}

// load the ml models and start the camera
async function initialize() {
    try {
        statusText.textContent = 'Loading model...';
        currentGestureDisplay.textContent = 'Loading...';
        
        // load tensorflow handpose model (detects hand landmarks)
        handposeModel = await handpose.load();
        console.log('Handpose model loaded');
        
        // set up all our gesture definitions (a-z, common signs)
        gestureEstimator = initializeGestures();
        console.log('Gesture estimator initialized');
        
        statusText.textContent = 'Starting camera...';
        
        // ask for camera permission and start the video feed
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: 640,
                height: 480,
                facingMode: 'user' // use front camera on phones
            }
        });
        
        video.srcObject = stream;
        
        // wait for the video to actually load before continuing
        await new Promise((resolve) => {
            video.onloadedmetadata = () => {
                resolve();
            };
        });
        
        await video.play();
        
        statusText.textContent = 'Active';
        currentGestureDisplay.textContent = 'Ready';
        callGestureDisplay.textContent = 'Ready';
        console.log('Camera started');
        
        // start the main detection loop
        detectHands();
        
    } catch (error) {
        console.error('Initialization error:', error);
        statusText.textContent = 'Error: ' + error.message;
        currentGestureDisplay.textContent = 'Error';
    }
}

// main loop that runs every frame to detect hands
async function detectHands() {
    // calculate fps for display
    updateFPS();
    
    // make canvas match video size
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    // clear previous frame's drawings
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    try {
        // use ml model to find hands in current video frame
        const predictions = await handposeModel.estimateHands(video);
        
        if (predictions.length > 0) {
            // we found at least one hand
            const hand = predictions[0];
            
            // apply smoothing to reduce jitter
            const smoothed = smoothLandmarks(hand.landmarks);
            
            // draw the hand skeleton on the canvas
            drawHand(smoothed);
            
            // figure out what gesture they're making
            const estimatedGestures = gestureEstimator.estimate(hand.landmarks, 7.5);
            
            if (estimatedGestures.gestures.length > 0) {
                // sort by confidence and pick the best match
                estimatedGestures.gestures.sort((a, b) => b.score - a.score);
                const bestGesture = estimatedGestures.gestures[0];
                
                // only accept if confidence is high enough
                if (bestGesture.score > 7.5) {
                    updateGestureTracking(bestGesture.name);
                    highlightSign(bestGesture.name);
                } else {
                    resetGestureTracking();
                }
            } else {
                resetGestureTracking();
            }
        } else {
            // no hand detected, reset smoothing
            smoothedLandmarks = null;
            resetGestureTracking();
        }
        
    } catch (error) {
        console.error('Detection error:', error);
    }
    
    // keep the loop going
    requestAnimationFrame(detectHands);
}

// draw hand landmarks and connections on the canvas
function drawHand(landmarks) {
    if (!landmarks || landmarks.length === 0) return;
    
    // draw lines connecting the hand points (bones)
    ctx.strokeStyle = '#0066FF'; // blue color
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
    
    // draw dots at each landmark point (joints)
    ctx.fillStyle = '#000000'; // black dots
    landmarks.forEach(landmark => {
        ctx.beginPath();
        ctx.arc(landmark[0], landmark[1], 6, 0, 2 * Math.PI);
        ctx.fill();
    });
}

// track how long user holds a gesture and update progress bar
function updateGestureTracking(gesture) {
    const now = Date.now();
    
    if (gesture === currentGesture) {
        // same gesture being held, update the timer
        const elapsed = now - gestureStartTime;
        const progress = Math.min((elapsed / HOLD_DURATION) * 100, 100);
        
        // update both normal and call mode progress bars
        progressFill.style.width = progress + '%';
        callProgressFill.style.width = progress + '%';
        
        const elapsedSeconds = (elapsed / 1000).toFixed(1);
        progressTime.textContent = `${elapsedSeconds}s / 3.0s`;
        callProgressTime.textContent = `${elapsedSeconds}s / 3.0s`;
        
        // check if they held it long enough (3 seconds)
        if (elapsed >= HOLD_DURATION && gesture !== lastAddedGesture) {
            addGestureToOutput(gesture);
            lastAddedGesture = gesture; // prevent adding same gesture multiple times
        }
    } else {
        // new gesture detected, restart the timer
        currentGesture = gesture;
        gestureStartTime = now;
        lastAddedGesture = null;
        progressFill.style.width = '0%';
        callProgressFill.style.width = '0%';
        progressTime.textContent = '0.0s / 3.0s';
        callProgressTime.textContent = '0.0s / 3.0s';
    }
    
    // update gesture display text (replace hyphens with spaces for readability)
    const displayText = gesture.replace('-', ' ');
    currentGestureDisplay.textContent = displayText;
    callGestureDisplay.textContent = displayText;
}

// reset everything when no gesture is detected
function resetGestureTracking() {
    currentGesture = null;
    gestureStartTime = null;
    lastAddedGesture = null;
    
    // reset both progress bars
    progressFill.style.width = '0%';
    callProgressFill.style.width = '0%';
    progressTime.textContent = '0.0s / 3.0s';
    callProgressTime.textContent = '0.0s / 3.0s';
    
    // reset gesture displays
    currentGestureDisplay.textContent = 'No gesture detected';
    callGestureDisplay.textContent = 'Waiting...';
    
    // remove highlights from sign list
    document.querySelectorAll('.sign-item').forEach(item => {
        item.classList.remove('active');
    });
}

// add the confirmed gesture to the output text
function addGestureToOutput(gesture) {
    let textToAdd = '';
    
    // handle special gestures differently
    if (gesture === 'SPACE') {
        textToAdd = ' ';
    } else if (gesture === 'I-LOVE-YOU') {
        textToAdd = 'I LOVE YOU ';
    } else if (gesture === 'THANK-YOU') {
        textToAdd = 'THANK YOU ';
    } else {
        textToAdd = gesture + ' ';
    }
    
    // add to both normal and call mode outputs
    outputText.value += textToAdd;
    callOutputText.textContent = outputText.value;
    
    // scroll to bottom to show newest text
    outputText.scrollTop = outputText.scrollHeight;
}

// highlight the current sign in the sign list
function highlightSign(gesture) {
    document.querySelectorAll('.sign-item').forEach(item => {
        // check if this item matches the current gesture
        const itemText = item.textContent.replace(' ', '-');
        if (itemText === gesture || item.textContent === gesture) {
            item.classList.add('active'); // light it up in blue
        } else {
            item.classList.remove('active');
        }
    });
}

// calculate and display frames per second
function updateFPS() {
    frameCount++;
    const now = performance.now();
    
    // update fps display every second
    if (now >= lastFpsUpdate + 1000) {
        const fps = Math.round((frameCount * 1000) / (now - lastFpsUpdate));
        fpsText.textContent = fps;
        frameCount = 0;
        lastFpsUpdate = now;
    }
}

// start everything when page loads
window.addEventListener('load', initialize);
