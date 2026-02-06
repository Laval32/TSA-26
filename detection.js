// Elements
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

// Variables
let handposeModel;
let gestureEstimator;
let currentGesture = null;
let gestureStartTime = null;
let lastAddedGesture = null;
let frameCount = 0;
let lastFpsUpdate = 0;
const HOLD_DURATION = 4000; // 4 seconds

// Hand connections for drawing
const HAND_CONNECTIONS = [
    [0,1],[1,2],[2,3],[3,4],           // Thumb
    [0,5],[5,6],[6,7],[7,8],           // Index
    [0,9],[9,10],[10,11],[11,12],      // Middle
    [0,13],[13,14],[14,15],[15,16],    // Ring
    [0,17],[17,18],[18,19],[19,20],    // Pinky
    [5,9],[9,13],[13,17]               // Palm
];

// Toggle signs list
toggleBtn.addEventListener('click', () => {
    signsList.classList.toggle('hidden');
});

// Clear button
clearBtn.addEventListener('click', () => {
    outputText.value = '';
});

// Initialize gestures
function initializeGestures() {
    const { GestureEstimator, GestureDescription, Finger, FingerCurl, FingerDirection } = window.fp;

    // ========== ALL 26 ASL LETTERS ==========
    
    // Letter A - Fist with thumb to side
    const LetterA = new GestureDescription('A');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterA.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterA.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter B - Four fingers up, thumb folded
    const LetterB = new GestureDescription('B');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterB.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    LetterB.addCurl(Finger.Thumb, FingerCurl.FullCurl, 0.8);

    // Letter C - C shape
    const LetterC = new GestureDescription('C');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterC.addCurl(finger, FingerCurl.HalfCurl, 1.0);
    }

    // Letter D - Index finger up, thumb touching other fingers
    const LetterD = new GestureDescription('D');
    LetterD.addCurl(Finger.Index, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterD.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterD.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.8);

    // Letter E - All fingers curled tight
    const LetterE = new GestureDescription('E');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterE.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter F - Three fingers up, thumb and index forming circle
    const LetterF = new GestureDescription('F');
    LetterF.addCurl(Finger.Index, FingerCurl.HalfCurl, 0.9);
    LetterF.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterF.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }

    // Letter G - Index and thumb pointing sideways
    const LetterG = new GestureDescription('G');
    LetterG.addCurl(Finger.Index, FingerCurl.NoCurl, 1.0);
    LetterG.addCurl(Finger.Thumb, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterG.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter H - Index and middle extended sideways
    const LetterH = new GestureDescription('H');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterH.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterH.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterH.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.8);

    // Letter I - Pinky up
    const LetterI = new GestureDescription('I');
    LetterI.addCurl(Finger.Pinky, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterI.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterI.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter J - Pinky up with motion (same as I for static)
    const LetterJ = new GestureDescription('J');
    LetterJ.addCurl(Finger.Pinky, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterJ.addCurl(finger, FingerCurl.FullCurl, 0.9);
    }

    // Letter K - Index and middle up, thumb between
    const LetterK = new GestureDescription('K');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterK.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    LetterK.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterK.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter L - L shape (thumb and index)
    const LetterL = new GestureDescription('L');
    LetterL.addCurl(Finger.Thumb, FingerCurl.NoCurl, 1.0);
    LetterL.addCurl(Finger.Index, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterL.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter M - Three fingers over thumb
    const LetterM = new GestureDescription('M');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterM.addCurl(finger, FingerCurl.HalfCurl, 0.9);
    }
    LetterM.addCurl(Finger.Pinky, FingerCurl.FullCurl, 1.0);
    LetterM.addCurl(Finger.Thumb, FingerCurl.FullCurl, 0.8);

    // Letter N - Two fingers over thumb
    const LetterN = new GestureDescription('N');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterN.addCurl(finger, FingerCurl.HalfCurl, 0.9);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterN.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterN.addCurl(Finger.Thumb, FingerCurl.FullCurl, 0.8);

    // Letter O - Circle with all fingers
    const LetterO = new GestureDescription('O');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterO.addCurl(finger, FingerCurl.HalfCurl, 0.9);
    }

    // Letter P - Index down, middle extended
    const LetterP = new GestureDescription('P');
    LetterP.addCurl(Finger.Index, FingerCurl.NoCurl, 0.9);
    LetterP.addCurl(Finger.Middle, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterP.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter Q - Index and thumb down
    const LetterQ = new GestureDescription('Q');
    LetterQ.addCurl(Finger.Index, FingerCurl.NoCurl, 0.9);
    LetterQ.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterQ.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter R - Index and middle crossed
    const LetterR = new GestureDescription('R');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterR.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterR.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter S - Fist with thumb in front
    const LetterS = new GestureDescription('S');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterS.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterS.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 1.0);

    // Letter T - Thumb between index and middle
    const LetterT = new GestureDescription('T');
    LetterT.addCurl(Finger.Index, FingerCurl.HalfCurl, 0.9);
    LetterT.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.9);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterT.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter U - Index and middle up together
    const LetterU = new GestureDescription('U');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterU.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterU.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterU.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter V - Peace sign (index and middle apart)
    const LetterV = new GestureDescription('V');
    for(let finger of [Finger.Index, Finger.Middle]) {
        LetterV.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        LetterV.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterV.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter W - Three fingers up
    const LetterW = new GestureDescription('W');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterW.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }
    LetterW.addCurl(Finger.Pinky, FingerCurl.FullCurl, 1.0);
    LetterW.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter X - Index bent
    const LetterX = new GestureDescription('X');
    LetterX.addCurl(Finger.Index, FingerCurl.HalfCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterX.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }
    LetterX.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // Letter Y - Thumb and pinky out (hang loose)
    const LetterY = new GestureDescription('Y');
    LetterY.addCurl(Finger.Thumb, FingerCurl.NoCurl, 1.0);
    LetterY.addCurl(Finger.Pinky, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
        LetterY.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // Letter Z - Index extended for writing Z (same as pointing)
    const LetterZ = new GestureDescription('Z');
    LetterZ.addCurl(Finger.Index, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Middle, Finger.Ring, Finger.Pinky]) {
        LetterZ.addCurl(finger, FingerCurl.FullCurl, 0.9);
    }
    LetterZ.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.9);

    // ========== COMMON GESTURES ==========

    // Open Palm (SPACE)
    const OpenPalm = new GestureDescription('SPACE');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        OpenPalm.addCurl(finger, FingerCurl.NoCurl, 1.0);
    }

    // HELLO (Thumbs up)
    const Hello = new GestureDescription('HELLO');
    Hello.addCurl(Finger.Thumb, FingerCurl.NoCurl, 1.0);
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        Hello.addCurl(finger, FingerCurl.FullCurl, 1.0);
    }

    // THANK YOU (Open hand moving from chin)
    const ThankYou = new GestureDescription('THANK-YOU');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        ThankYou.addCurl(finger, FingerCurl.NoCurl, 0.9);
    }
    ThankYou.addCurl(Finger.Thumb, FingerCurl.NoCurl, 0.9);

    // PLEASE (Open palm circular motion)
    const Please = new GestureDescription('PLEASE');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        Please.addCurl(finger, FingerCurl.NoCurl, 0.85);
    }

    // YES (Fist nodding)
    const Yes = new GestureDescription('YES');
    for(let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        Yes.addCurl(finger, FingerCurl.FullCurl, 0.95);
    }
    Yes.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 0.8);

    // NO (Index and middle extended sideways)
    const No = new GestureDescription('NO');
    for(let finger of [Finger.Index, Finger.Middle]) {
        No.addCurl(finger, FingerCurl.NoCurl, 0.95);
    }
    for(let finger of [Finger.Ring, Finger.Pinky]) {
        No.addCurl(finger, FingerCurl.FullCurl, 0.9);
    }

    // SORRY (Fist on chest)
    const Sorry = new GestureDescription('SORRY');
    for(let finger of [Finger.Thumb, Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
        Sorry.addCurl(finger, FingerCurl.FullCurl, 0.85);
    }

    // I LOVE YOU (Thumb, index, pinky extended)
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

// Initialize camera and model
async function initialize() {
    try {
        statusText.textContent = 'Loading model...';
        currentGestureDisplay.textContent = 'Loading...';
        
        // Load handpose model
        handposeModel = await handpose.load();
        console.log('Handpose model loaded');
        
        // Initialize gestures
        gestureEstimator = initializeGestures();
        console.log('Gesture estimator initialized');
        
        statusText.textContent = 'Starting camera...';
        
        // Start webcam
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: 640,
                height: 480,
                facingMode: 'user'
            }
        });
        
        video.srcObject = stream;
        
        // Wait for video to be ready
        await new Promise((resolve) => {
            video.onloadedmetadata = () => {
                resolve();
            };
        });
        
        await video.play();
        
        statusText.textContent = 'Active';
        currentGestureDisplay.textContent = 'Ready';
        console.log('Camera started');
        
        // Start detection loop
        detectHands();
        
    } catch (error) {
        console.error('Initialization error:', error);
        statusText.textContent = 'Error: ' + error.message;
        currentGestureDisplay.textContent = 'Error';
    }
}

// Main detection loop
async function detectHands() {
    // Update FPS
    updateFPS();
    
    // Set canvas size to match video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    try {
        // Detect hands
        const predictions = await handposeModel.estimateHands(video);
        
        if (predictions.length > 0) {
            const hand = predictions[0];
            
            // Draw hand landmarks
            drawHand(hand.landmarks);
            
            // Estimate gesture
            const estimatedGestures = gestureEstimator.estimate(hand.landmarks, 7.5);
            
            if (estimatedGestures.gestures.length > 0) {
                // Sort by confidence
                estimatedGestures.gestures.sort((a, b) => b.score - a.score);
                const bestGesture = estimatedGestures.gestures[0];
                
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
            resetGestureTracking();
        }
        
    } catch (error) {
        console.error('Detection error:', error);
    }
    
    // Continue loop
    requestAnimationFrame(detectHands);
}

// Draw hand landmarks
function drawHand(landmarks) {
    if (!landmarks || landmarks.length === 0) return;
    
    // Draw connections (lines)
    ctx.strokeStyle = '#0066FF';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    
    HAND_CONNECTIONS.forEach(([startIdx, endIdx]) => {
        const start = landmarks[startIdx];
        const end = landmarks[endIdx];
        
        ctx.beginPath();
        ctx.moveTo(start[0], start[1]);
        ctx.lineTo(end[0], end[1]);
        ctx.stroke();
    });
    
    // Draw landmarks (dots)
    ctx.fillStyle = '#000000';
    landmarks.forEach(landmark => {
        ctx.beginPath();
        ctx.arc(landmark[0], landmark[1], 5, 0, 2 * Math.PI);
        ctx.fill();
    });
}

// Update gesture tracking with hold time
function updateGestureTracking(gesture) {
    const now = Date.now();
    
    if (gesture === currentGesture) {
        // Same gesture - update progress
        const elapsed = now - gestureStartTime;
        const progress = Math.min((elapsed / HOLD_DURATION) * 100, 100);
        progressFill.style.width = progress + '%';
        
        const elapsedSeconds = (elapsed / 1000).toFixed(1);
        progressTime.textContent = `${elapsedSeconds}s / 4.0s`;
        
        // Check if hold duration met
        if (elapsed >= HOLD_DURATION && gesture !== lastAddedGesture) {
            addGestureToOutput(gesture);
            lastAddedGesture = gesture;
        }
    } else {
        // New gesture detected
        currentGesture = gesture;
        gestureStartTime = now;
        lastAddedGesture = null;
        progressFill.style.width = '0%';
        progressTime.textContent = '0.0s / 4.0s';
    }
    
    // Update display
    currentGestureDisplay.textContent = gesture.replace('-', ' ');
}

function resetGestureTracking() {
    currentGesture = null;
    gestureStartTime = null;
    lastAddedGesture = null;
    progressFill.style.width = '0%';
    progressTime.textContent = '0.0s / 4.0s';
    currentGestureDisplay.textContent = 'No gesture detected';
    
    // Remove all highlights
    document.querySelectorAll('.sign-item').forEach(item => {
        item.classList.remove('active');
    });
}

function addGestureToOutput(gesture) {
    if (gesture === 'SPACE') {
        outputText.value += ' ';
    } else if (gesture === 'I-LOVE-YOU') {
        outputText.value += 'I LOVE YOU ';
    } else if (gesture === 'THANK-YOU') {
        outputText.value += 'THANK YOU ';
    } else {
        outputText.value += gesture + ' ';
    }
    
    // Scroll to bottom
    outputText.scrollTop = outputText.scrollHeight;
}

// Highlight active sign in list
function highlightSign(gesture) {
    document.querySelectorAll('.sign-item').forEach(item => {
        const itemText = item.textContent.replace(' ', '-');
        if (itemText === gesture || item.textContent === gesture) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
}

// Update FPS
function updateFPS() {
    frameCount++;
    const now = performance.now();
    
    if (now >= lastFpsUpdate + 1000) {
        const fps = Math.round((frameCount * 1000) / (now - lastFpsUpdate));
        fpsText.textContent = fps;
        frameCount = 0;
        lastFpsUpdate = now;
    }
}

// Start when page loads
window.addEventListener('load', initialize);
