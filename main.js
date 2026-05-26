'use strict';

// Application Stage
// This is where we set up all the variables and handle all the user input.
// Things like the emitter positions, wavelength, frequency and the simulation
// time all live here. The input listeners below update these variables when
// the user drags an emitter or moves a slider. The main animation loop also
// lives here - its what keeps calling the geometry and rasterization stages
// over and over using requestAnimationFrame to keep the simulation running.

const canvas = document.getElementById('canvas');
const ctx    = canvas.getContext('2d');

canvas.width  = 900;
canvas.height = 520;

const imageData = ctx.createImageData(canvas.width, canvas.height);
const pixels    = imageData.data;
const SCALE     = 3;

let time        = 0;
let lastTS      = 0;
let paused      = false;
let dragging    = null;

let wavelength  = 80;
let frequency   = 1.2;
let phaseOffset = 0;

const emitters = [
    { x: 270, y: 260, color: '#00CCFF', label: 'Emitter A' },
    { x: 630, y: 260, color: '#FF44AA', label: 'Emitter B' }
];

const defaultPositions = [
    { x: 270, y: 260 },
    { x: 630, y: 260 }
];

canvas.addEventListener('mousedown', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    for (const em of emitters) {
        const dx = mx - em.x, dy = my - em.y;
        if (dx * dx + dy * dy < 32 * 32) { dragging = em; return; }
    }
});

canvas.addEventListener('mousemove', e => {
    if (!dragging) return;
    const rect = canvas.getBoundingClientRect();
    dragging.x = Math.max(0, Math.min(canvas.width,  e.clientX - rect.left));
    dragging.y = Math.max(0, Math.min(canvas.height, e.clientY - rect.top));
});

canvas.addEventListener('mouseup',    () => { dragging = null; });
canvas.addEventListener('mouseleave', () => { dragging = null; });

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const t    = e.touches[0];
    const mx = t.clientX - rect.left, my = t.clientY - rect.top;
    for (const em of emitters) {
        const dx = mx - em.x, dy = my - em.y;
        if (dx * dx + dy * dy < 44 * 44) { dragging = em; return; }
    }
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    if (!dragging) return;
    const rect = canvas.getBoundingClientRect();
    const t    = e.touches[0];
    dragging.x = Math.max(0, Math.min(canvas.width,  t.clientX - rect.left));
    dragging.y = Math.max(0, Math.min(canvas.height, t.clientY - rect.top));
}, { passive: false });

canvas.addEventListener('touchend', () => { dragging = null; });

document.getElementById('wavelengthSlider').addEventListener('input', e => {
    wavelength = +e.target.value;
    document.getElementById('wavelengthValue').textContent = wavelength + ' px';
});

document.getElementById('freqSlider').addEventListener('input', e => {
    frequency = +e.target.value;
    document.getElementById('freqValue').textContent = frequency.toFixed(1) + ' Hz';
});

document.getElementById('phaseSlider').addEventListener('input', e => {
    phaseOffset = (+e.target.value * Math.PI) / 180;
    document.getElementById('phaseValue').textContent = e.target.value + '°';
});

document.getElementById('pauseBtn').addEventListener('click', () => {
    paused = !paused;
    document.getElementById('pauseBtn').textContent = paused ? 'Resume' : 'Pause';
});

document.getElementById('resetBtn').addEventListener('click', () => {
    emitters[0].x = defaultPositions[0].x;
    emitters[0].y = defaultPositions[0].y;
    emitters[1].x = defaultPositions[1].x;
    emitters[1].y = defaultPositions[1].y;
});


// Geometry Stage
// This is where all the maths happens to work out the wave amplitude at
// every point on the screen. For each pixel we use pythagoras to get the
// distance from that pixel to each of the two emitters, then we plug it
// into the wave equation:
//     A = sin(k * r - omega * t)
// where k is the wave number (2*PI / wavelength), r is the distance from
// the pixel to the emitter, omega is the angular frequency (2*PI * freq)
// and t is the elapsed time. We do this for both emitters and add them
// together - that addition is what creates the interference pattern.
// The phase offset shifts emitter B so you can see how phase affects it.

function getWaveParams() {
    return {
        k:     (2 * Math.PI) / wavelength,
        phase: (2 * Math.PI) * frequency * time
    };
}


// Rasterization Stage
// This is where we actually draw everything to the screen pixel by pixel.
// We loop through every position on the canvas, calculate the wave amplitude
// from the geometry stage math, and convert that amplitude into a colour.
// Cyan means positive constructive interference (wave peaks overlap), magenta
// means negative constructive interference (wave troughs overlap), and black
// means destructive interference where the waves cancel each other out.
// We write all those colours directly into the canvas image buffer using
// ImageData and then call putImageData to push it all onto the screen at once.
// After that we draw the emitter circles and the expanding wave ring visuals
// on top using normal canvas drawing calls.

function ampToRGB(A) {
    if (A >= 0) {
        const v = A * 0.5;
        return (Math.round(v * 60)  << 16)
             | (Math.round(v * 200) <<  8)
             |  Math.round(v * 255);
    }
    const v = (-A) * 0.5;
    return (Math.round(v * 230) << 16)
         | (Math.round(v * 30)  <<  8)
         |  Math.round(v * 210);
}

function rasterizeInterference(k, phase) {
    const eAx = emitters[0].x, eAy = emitters[0].y;
    const eBx = emitters[1].x, eBy = emitters[1].y;
    const W   = canvas.width;
    const H   = canvas.height;

    for (let y = 0; y < H; y += SCALE) {
        const cy  = y + 0.5;
        const dAy = cy - eAy;
        const dBy = cy - eBy;

        for (let x = 0; x < W; x += SCALE) {
            const cx  = x + 0.5;

            const dAx = cx - eAx;
            const rA  = Math.sqrt(dAx * dAx + dAy * dAy);

            const dBx = cx - eBx;
            const rB  = Math.sqrt(dBx * dBx + dBy * dBy);

            const A = Math.sin(k * rA - phase)
                    + Math.sin(k * rB - phase + phaseOffset);

            const rgb = ampToRGB(A);
            const r   = (rgb >> 16) & 0xFF;
            const g   = (rgb >>  8) & 0xFF;
            const b   =  rgb        & 0xFF;

            const xEnd = Math.min(x + SCALE, W);
            const yEnd = Math.min(y + SCALE, H);
            for (let fy = y; fy < yEnd; fy++) {
                let idx = (fy * W + x) * 4;
                for (let fx = x; fx < xEnd; fx++, idx += 4) {
                    pixels[idx]     = r;
                    pixels[idx + 1] = g;
                    pixels[idx + 2] = b;
                    pixels[idx + 3] = 255;
                }
            }
        }
    }

    ctx.putImageData(imageData, 0, 0);
}

function drawWaveRings() {
    const waveSpeed = wavelength * frequency;
    const maxR      = Math.hypot(canvas.width, canvas.height);

    for (let e = 0; e < emitters.length; e++) {
        const em     = emitters[e];
        const offset = (time * waveSpeed + (e === 1 ? (phaseOffset / (2 * Math.PI)) * wavelength : 0)) % wavelength;

        for (let r = offset; r < maxR; r += wavelength) {
            const alpha = (1 - r / maxR) * 0.28;
            if (alpha <= 0.004) break;
            ctx.beginPath();
            ctx.arc(em.x, em.y, r, 0, Math.PI * 2);
            ctx.strokeStyle = em.color;
            ctx.globalAlpha = alpha;
            ctx.lineWidth   = 1.2;
            ctx.stroke();
        }
    }
    ctx.globalAlpha = 1;
}

function drawEmitters() {
    for (const em of emitters) {
        const pulse = 0.6 + 0.4 * Math.sin(time * frequency * Math.PI * 2);

        const glow = ctx.createRadialGradient(em.x, em.y, 0, em.x, em.y, 50);
        glow.addColorStop(0.0, em.color + 'BB');
        glow.addColorStop(1.0, 'rgba(0,0,0,0)');
        ctx.beginPath();
        ctx.arc(em.x, em.y, 50 * pulse, 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(em.x, em.y, 13, 0, Math.PI * 2);
        ctx.fillStyle   = em.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth   = 2;
        ctx.stroke();

        ctx.fillStyle    = 'rgba(255,255,255,0.8)';
        ctx.font         = '12px "Courier New", monospace';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(em.label, em.x, em.y - 21);
    }
}

function drawHUD() {
    ctx.fillStyle    = paused ? 'rgba(255,180,60,0.55)' : 'rgba(60,120,220,0.5)';
    ctx.font         = '11px "Courier New", monospace';
    ctx.textAlign    = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('λ = ' + wavelength + ' px   f = ' + frequency.toFixed(1) + ' Hz   φ = ' + Math.round(phaseOffset * 180 / Math.PI) + '°', 14, 22);
    if (paused) {
        ctx.fillStyle  = 'rgba(255,180,60,0.7)';
        ctx.font       = 'bold 13px "Courier New", monospace';
        ctx.textAlign  = 'center';
        ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    }
}


function frame(ts) {
    const dt = Math.min((ts - lastTS) / 1000, 0.05);
    lastTS   = ts;
    if (!paused) time += dt;

    const { k, phase } = getWaveParams();

    rasterizeInterference(k, phase);
    drawWaveRings();
    drawEmitters();
    drawHUD();

    requestAnimationFrame(frame);
}

requestAnimationFrame(ts => { lastTS = ts; requestAnimationFrame(frame); });
