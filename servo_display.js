/**
 * TonyPi Servo Display - Calculates servo positions from Three.js skeleton bones
 * 
 * Adapted from VRM-Motion-Capture-with-MediaPipe/src/lib/tonypiServoCalculations.ts
 * 
 * TonyPi Servo Map:
 * =================
 * RIGHT SIDE:                    LEFT SIDE:
 *   Servo 1:  Right ankle          Servo 9:  Left ankle
 *   Servo 2:  (unused)             Servo 10: (unused)
 *   Servo 3:  Right knee           Servo 11: Left knee
 *   Servo 4:  Right hip (front)    Servo 12: Left hip (front)
 *   Servo 5:  Right hip (side)     Servo 13: Left hip (side)
 *   Servo 6:  Left elbow           Servo 14: Right elbow
 *   Servo 7:  Left shoulder (side) Servo 15: Right shoulder (side)
 *   Servo 8:  Left shoulder (fwd)  Servo 16: Right shoulder (fwd)
 */

import * as THREE from 'three';

// Servo pulse range (safe operating limits)
export const SERVO_MIN = 125;
export const SERVO_MAX = 875;
export const SERVO_NEUTRAL = 500;

// Servo configuration
export const SERVO_CONFIG = {
	1:  { name: 'R_ankle',       group: 'right_leg' },
	2:  { name: 'unused',        group: 'right_leg' },
	3:  { name: 'R_knee',        group: 'right_leg' },
	4:  { name: 'R_hip_front',   group: 'right_leg' },
	5:  { name: 'R_hip_side',    group: 'right_leg' },
	6:  { name: 'L_elbow',       group: 'left_arm' },
	7:  { name: 'L_shoulder_side', group: 'left_arm' },
	8:  { name: 'L_shoulder_fwd',  group: 'left_arm' },
	9:  { name: 'L_ankle',       group: 'left_leg' },
	10: { name: 'unused',        group: 'left_leg' },
	11: { name: 'L_knee',        group: 'left_leg' },
	12: { name: 'L_hip_front',   group: 'left_leg' },
	13: { name: 'L_hip_side',    group: 'left_leg' },
	14: { name: 'R_elbow',       group: 'right_arm' },
	15: { name: 'R_shoulder_side', group: 'right_arm' },
	16: { name: 'R_shoulder_fwd',  group: 'right_arm' },
};

// Group colors for display
const GROUP_COLORS = {
	left_arm:  '#3b82f6',
	right_arm: '#ef4444',
	left_leg:  '#22c55e',
	right_leg: '#f97316',
};

// Helper: Map value from one range to another
function valMap(x, inMin, inMax, outMin, outMax) {
	return (x - inMin) * (outMax - outMin) / (inMax - inMin) + outMin;
}

// Helper: Clamp servo value to safe range
function clampServo(value, minVal = SERVO_MIN, maxVal = SERVO_MAX) {
	return Math.max(minVal, Math.min(maxVal, Math.round(value)));
}

// Helper: Convert radians to degrees
function radToDeg(rad) {
	return rad * (180 / Math.PI);
}

/**
 * Three.js Bone-to-Servo Calculator
 */
export class ThreeJsServoCalculator {
	constructor() {
		this.servoPositions = {};
		this.boneCache = {};
		this.euler = new THREE.Euler();
		this.quaternion = new THREE.Quaternion();
		
		// Initialize all servos to neutral
		for (let i = 1; i <= 16; i++) {
			this.servoPositions[i] = SERVO_NEUTRAL;
		}
	}
	
	/**
	 * Find bones in the skeleton by name patterns
	 */
	cacheBones(skeleton) {
		if (!skeleton || !skeleton.bones) return;
		
		// Mixamo bone name mappings - supports various naming conventions
		// ReadyPlayerMe and standard Mixamo both use "mixamorig" prefix
		const bonePatterns = {
			leftShoulder:  /LeftShoulder/i,
			rightShoulder: /RightShoulder/i,
			leftArm:       /LeftArm$/i,
			rightArm:      /RightArm$/i,
			leftForeArm:   /LeftForeArm/i,
			rightForeArm:  /RightForeArm/i,
			leftHand:      /LeftHand$/i,
			rightHand:     /RightHand$/i,
			hips:          /Hips$/i,
			spine:         /Spine$/i,
			leftUpLeg:     /LeftUpLeg/i,
			rightUpLeg:    /RightUpLeg/i,
			leftLeg:       /LeftLeg$/i,
			rightLeg:      /RightLeg$/i,
			leftFoot:      /LeftFoot$/i,
			rightFoot:     /RightFoot$/i,
		};
		
		this.boneCache = {};
		
		for (const bone of skeleton.bones) {
			for (const [key, pattern] of Object.entries(bonePatterns)) {
				if (pattern.test(bone.name) && !this.boneCache[key]) {
					this.boneCache[key] = bone;
				}
			}
		}
		
		// Debug: Log found bones
		const foundBones = Object.keys(this.boneCache);
		console.log(`[ServoCalculator] Found ${foundBones.length}/${Object.keys(bonePatterns).length} bones:`, foundBones);
		
		// Log missing bones
		const missing = Object.keys(bonePatterns).filter(k => !this.boneCache[k]);
		if (missing.length > 0) {
			console.warn('[ServoCalculator] Missing bones:', missing);
		}
	}
	
	/**
	 * Extract Euler angles from a bone's quaternion rotation
	 */
	getBoneAngles(boneName) {
		const bone = this.boneCache[boneName];
		if (!bone) return { x: 0, y: 0, z: 0 };
		
		// Get the bone's local rotation as Euler angles
		this.euler.setFromQuaternion(bone.quaternion, 'XYZ');
		
		return {
			x: radToDeg(this.euler.x),
			y: radToDeg(this.euler.y),
			z: radToDeg(this.euler.z),
		};
	}
	
	/**
	 * Calculate servo positions from Three.js skeleton
	 */
	calculateFromSkeleton(skeleton) {
		if (!skeleton) return this.servoPositions;
		
		// Cache bones if not already done
		if (Object.keys(this.boneCache).length === 0) {
			this.cacheBones(skeleton);
		}
		
		// LEFT ARM servos (servo 6, 7, 8)
		const leftArm = this.getBoneAngles('leftArm');
		const leftForeArm = this.getBoneAngles('leftForeArm');
		
		// Servo 7: Left shoulder side (arm raise/lower)
		// Map Z rotation to servo - arm down ~0°, arm up ~180°
		this.servoPositions[7] = clampServo(
			valMap(leftArm.z, -90, 90, SERVO_MIN, SERVO_MAX)
		);
		
		// Servo 8: Left shoulder forward (arm forward/back)
		// Map Y rotation to servo
		this.servoPositions[8] = clampServo(
			valMap(leftArm.y, -60, 60, SERVO_MAX, SERVO_MIN)
		);
		
		// Servo 6: Left elbow (bend)
		// Map Y rotation for elbow flexion
		this.servoPositions[6] = clampServo(
			valMap(leftForeArm.y, -90, 90, SERVO_MIN, SERVO_MAX)
		);
		
		// RIGHT ARM servos (servo 14, 15, 16)
		const rightArm = this.getBoneAngles('rightArm');
		const rightForeArm = this.getBoneAngles('rightForeArm');
		
		// Servo 15: Right shoulder side (arm raise/lower)
		this.servoPositions[15] = clampServo(
			valMap(rightArm.z, 90, -90, SERVO_MIN, SERVO_MAX)
		);
		
		// Servo 16: Right shoulder forward (arm forward/back)
		this.servoPositions[16] = clampServo(
			valMap(rightArm.y, -60, 60, SERVO_MIN, SERVO_MAX)
		);
		
		// Servo 14: Right elbow (bend)
		this.servoPositions[14] = clampServo(
			valMap(rightForeArm.y, -90, 90, SERVO_MAX, SERVO_MIN)
		);
		
		// LEFT LEG servos (servo 9, 11, 12, 13)
		const leftUpLeg = this.getBoneAngles('leftUpLeg');
		const leftLeg = this.getBoneAngles('leftLeg');
		const leftFoot = this.getBoneAngles('leftFoot');
		
		// Servo 13: Left hip side
		this.servoPositions[13] = clampServo(
			valMap(leftUpLeg.z, -45, 45, 250, 550)
		);
		
		// Servo 12: Left hip front
		this.servoPositions[12] = clampServo(
			valMap(leftUpLeg.x, -45, 45, 300, 700)
		);
		
		// Servo 11: Left knee
		this.servoPositions[11] = clampServo(
			valMap(leftLeg.x, 0, 90, 850, 610)
		);
		
		// Servo 9: Left ankle
		this.servoPositions[9] = clampServo(
			valMap(leftFoot.x, -30, 30, SERVO_MIN, SERVO_MAX)
		);
		
		// RIGHT LEG servos (servo 1, 3, 4, 5)
		const rightUpLeg = this.getBoneAngles('rightUpLeg');
		const rightLeg = this.getBoneAngles('rightLeg');
		const rightFoot = this.getBoneAngles('rightFoot');
		
		// Servo 5: Right hip side
		this.servoPositions[5] = clampServo(
			valMap(rightUpLeg.z, 45, -45, 450, 750)
		);
		
		// Servo 4: Right hip front
		this.servoPositions[4] = clampServo(
			valMap(rightUpLeg.x, -45, 45, 700, 300)
		);
		
		// Servo 3: Right knee
		this.servoPositions[3] = clampServo(
			valMap(rightLeg.x, 0, 90, 150, 390)
		);
		
		// Servo 1: Right ankle
		this.servoPositions[1] = clampServo(
			valMap(rightFoot.x, -30, 30, SERVO_MAX, SERVO_MIN)
		);
		
		return this.servoPositions;
	}
	
	/**
	 * Reset all servos to neutral
	 */
	reset() {
		for (let i = 1; i <= 16; i++) {
			this.servoPositions[i] = SERVO_NEUTRAL;
		}
		this.boneCache = {};
	}
}

/**
 * Optional WebSocket connection for sending servo data to TonyPi
 */
export class TonyPiConnection {
	constructor() {
		this.ws = null;
		this.url = '';
		this.connected = false;
		this.onStatusChange = null;
		this.lastSendTime = 0;
		this.sendIntervalMs = 50; // 20Hz max
	}
	
	connect(url) {
		if (this.ws) this.disconnect();
		
		this.url = url;
		try {
			this.ws = new WebSocket(url);
			
			this.ws.onopen = () => {
				this.connected = true;
				console.log('[TonyPi] Connected to', url);
				this.onStatusChange?.('connected');
			};
			
			this.ws.onclose = () => {
				this.connected = false;
				console.log('[TonyPi] Disconnected');
				this.onStatusChange?.('disconnected');
			};
			
			this.ws.onerror = (err) => {
				console.error('[TonyPi] WebSocket error:', err);
				this.onStatusChange?.('error');
			};
		} catch (e) {
			console.error('[TonyPi] Failed to connect:', e);
		}
	}
	
	disconnect() {
		if (this.ws) {
			this.ws.close();
			this.ws = null;
		}
		this.connected = false;
	}
	
	/**
	 * Send servo positions to TonyPi (throttled)
	 */
	send(servoPositions) {
		if (!this.connected || !this.ws) return;
		
		const now = Date.now();
		if (now - this.lastSendTime < this.sendIntervalMs) return;
		this.lastSendTime = now;
		
		try {
			// Format: { servos: { id: position, ... }, time: timestamp }
			const msg = {
				type: 'servo_update',
				servos: servoPositions,
				time: Date.now(),
			};
			this.ws.send(JSON.stringify(msg));
		} catch (e) {
			console.error('[TonyPi] Send error:', e);
		}
	}
}

/**
 * Servo Display UI Manager
 */
export class ServoDisplayUI {
	constructor(containerId = 'servo-display') {
		this.container = null;
		this.containerId = containerId;
		this.indicators = {};
		this.visible = true;
		this.connection = new TonyPiConnection();
		this.streaming = false;
	}
	
	/**
	 * Create the display UI
	 */
	create() {
		// Remove existing if present
		const existing = document.getElementById(this.containerId);
		if (existing) existing.remove();
		
		// Create container
		this.container = document.createElement('div');
		this.container.id = this.containerId;
		this.container.innerHTML = `
			<style>
				#${this.containerId} {
					position: fixed;
					top: 10px;
					right: 10px;
					width: 320px;
					max-height: calc(100vh - 20px);
					overflow-y: auto;
					background: rgba(0, 0, 0, 0.85);
					border-radius: 12px;
					padding: 12px;
					font-family: 'Consolas', 'Monaco', monospace;
					font-size: 11px;
					color: #fff;
					z-index: 1000;
					box-shadow: 0 4px 20px rgba(0,0,0,0.5);
					scrollbar-width: thin;
					scrollbar-color: #444 #222;
				}
				#${this.containerId}::-webkit-scrollbar { width: 6px; }
				#${this.containerId}::-webkit-scrollbar-track { background: #222; }
				#${this.containerId}::-webkit-scrollbar-thumb { background: #444; border-radius: 3px; }
				
				#${this.containerId} .header {
					display: flex;
					justify-content: space-between;
					align-items: center;
					margin-bottom: 10px;
					padding-bottom: 8px;
					border-bottom: 1px solid #333;
				}
				#${this.containerId} .header h3 {
					margin: 0;
					font-size: 14px;
					color: #fff;
				}
				#${this.containerId} .header button {
					background: #333;
					border: none;
					color: #888;
					cursor: pointer;
					padding: 4px 8px;
					border-radius: 4px;
					font-size: 10px;
				}
				#${this.containerId} .header button:hover { background: #444; color: #fff; }
				
				#${this.containerId} .connection-panel {
					background: rgba(255,255,255,0.05);
					border-radius: 6px;
					padding: 8px;
					margin-bottom: 10px;
				}
				#${this.containerId} .connection-panel input {
					width: 100%;
					padding: 6px 8px;
					border: none;
					border-radius: 4px;
					background: #222;
					color: #fff;
					font-size: 11px;
					margin-bottom: 6px;
				}
				#${this.containerId} .connection-panel .btn-row {
					display: flex;
					gap: 6px;
				}
				#${this.containerId} .connection-panel button {
					flex: 1;
					padding: 6px 10px;
					border: none;
					border-radius: 4px;
					background: #333;
					color: #fff;
					cursor: pointer;
					font-size: 10px;
					transition: all 0.15s;
				}
				#${this.containerId} .connection-panel button:hover { background: #444; }
				#${this.containerId} .connection-panel button.connect { background: #22c55e; }
				#${this.containerId} .connection-panel button.connect:hover { background: #16a34a; }
				#${this.containerId} .connection-panel button.disconnect { background: #ef4444; }
				#${this.containerId} .connection-panel button.disconnect:hover { background: #dc2626; }
				#${this.containerId} .connection-panel button.stream { background: #3b82f6; }
				#${this.containerId} .connection-panel button.stream:hover { background: #2563eb; }
				#${this.containerId} .connection-panel button.streaming { background: #f97316; }
				#${this.containerId} .connection-panel button:disabled { opacity: 0.5; cursor: not-allowed; }
				#${this.containerId} .status {
					display: flex;
					align-items: center;
					gap: 6px;
					font-size: 10px;
					margin-top: 6px;
				}
				#${this.containerId} .status-dot {
					width: 8px;
					height: 8px;
					border-radius: 50%;
					background: #666;
				}
				#${this.containerId} .status-dot.connected { background: #22c55e; }
				#${this.containerId} .status-dot.streaming { background: #f97316; animation: pulse 1s infinite; }
				@keyframes pulse {
					0%, 100% { opacity: 1; }
					50% { opacity: 0.5; }
				}
				
				#${this.containerId} .group {
					margin-bottom: 10px;
				}
				#${this.containerId} .group-title {
					font-size: 10px;
					font-weight: bold;
					text-transform: uppercase;
					letter-spacing: 1px;
					margin-bottom: 6px;
					padding-left: 4px;
				}
				
				#${this.containerId} .servo {
					display: flex;
					align-items: center;
					gap: 8px;
					margin-bottom: 4px;
					padding: 4px 6px;
					background: rgba(255,255,255,0.03);
					border-radius: 4px;
					border-left: 3px solid;
				}
				#${this.containerId} .servo-id {
					width: 24px;
					font-weight: bold;
					color: #888;
				}
				#${this.containerId} .servo-name {
					flex: 1;
					color: #aaa;
					font-size: 10px;
				}
				#${this.containerId} .servo-value {
					width: 40px;
					text-align: right;
					font-weight: bold;
					font-size: 12px;
				}
				#${this.containerId} .servo-bar {
					width: 80px;
					height: 8px;
					background: #222;
					border-radius: 4px;
					overflow: hidden;
					position: relative;
				}
				#${this.containerId} .servo-bar::after {
					content: '';
					position: absolute;
					left: 50%;
					top: 0;
					bottom: 0;
					width: 1px;
					background: rgba(255,255,0,0.3);
				}
				#${this.containerId} .servo-bar-fill {
					height: 100%;
					transition: width 0.05s ease-out;
					border-radius: 4px;
				}
			</style>
			
			<div class="header">
				<h3>🤖 TonyPi Servos</h3>
				<button id="${this.containerId}-toggle">Hide</button>
			</div>
			
			<div class="connection-panel">
				<input type="text" id="${this.containerId}-url" placeholder="ws://192.168.0.104:8766" value="ws://192.168.0.104:8766" />
				<div class="btn-row">
					<button id="${this.containerId}-connect" class="connect">Connect</button>
					<button id="${this.containerId}-stream" class="stream" disabled>▶ Stream</button>
				</div>
				<div class="status">
					<div class="status-dot" id="${this.containerId}-status-dot"></div>
					<span id="${this.containerId}-status-text">Disconnected</span>
				</div>
			</div>
			
			<div id="${this.containerId}-content"></div>
		`;
		
		document.body.appendChild(this.container);
		
		// Setup toggle button
		document.getElementById(`${this.containerId}-toggle`).addEventListener('click', () => {
			this.toggleContent();
		});
		
		// Setup connection controls
		this.setupConnectionControls();
		
		// Create servo indicators
		this.createServoIndicators();
	}
	
	/**
	 * Setup connection controls
	 */
	setupConnectionControls() {
		const urlInput = document.getElementById(`${this.containerId}-url`);
		const connectBtn = document.getElementById(`${this.containerId}-connect`);
		const streamBtn = document.getElementById(`${this.containerId}-stream`);
		const statusDot = document.getElementById(`${this.containerId}-status-dot`);
		const statusText = document.getElementById(`${this.containerId}-status-text`);
		
		// Update UI when connection status changes
		this.connection.onStatusChange = (status) => {
			if (status === 'connected') {
				connectBtn.textContent = 'Disconnect';
				connectBtn.classList.remove('connect');
				connectBtn.classList.add('disconnect');
				streamBtn.disabled = false;
				statusDot.classList.add('connected');
				statusText.textContent = 'Connected';
				urlInput.disabled = true;
			} else {
				connectBtn.textContent = 'Connect';
				connectBtn.classList.add('connect');
				connectBtn.classList.remove('disconnect');
				streamBtn.disabled = true;
				streamBtn.textContent = '▶ Stream';
				streamBtn.classList.remove('streaming');
				this.streaming = false;
				statusDot.classList.remove('connected', 'streaming');
				statusText.textContent = status === 'error' ? 'Connection Error' : 'Disconnected';
				urlInput.disabled = false;
			}
		};
		
		// Connect/disconnect button
		connectBtn.addEventListener('click', () => {
			if (this.connection.connected) {
				this.connection.disconnect();
			} else {
				this.connection.connect(urlInput.value);
			}
		});
		
		// Stream toggle button
		streamBtn.addEventListener('click', () => {
			this.streaming = !this.streaming;
			if (this.streaming) {
				streamBtn.textContent = '⏸ Stop';
				streamBtn.classList.add('streaming');
				statusDot.classList.add('streaming');
				statusText.textContent = 'Streaming...';
			} else {
				streamBtn.textContent = '▶ Stream';
				streamBtn.classList.remove('streaming');
				statusDot.classList.remove('streaming');
				statusText.textContent = 'Connected';
			}
		});
	}
	
	/**
	 * Create individual servo indicators organized by group
	 */
	createServoIndicators() {
		const content = document.getElementById(`${this.containerId}-content`);
		if (!content) return;
		
		const groups = {
			left_arm:  { title: 'Left Arm',  servos: [8, 7, 6] },
			right_arm: { title: 'Right Arm', servos: [16, 15, 14] },
			left_leg:  { title: 'Left Leg',  servos: [13, 12, 11, 9] },
			right_leg: { title: 'Right Leg', servos: [5, 4, 3, 1] },
		};
		
		let html = '';
		
		for (const [groupId, group] of Object.entries(groups)) {
			const color = GROUP_COLORS[groupId];
			html += `
				<div class="group">
					<div class="group-title" style="color: ${color}">${group.title}</div>
			`;
			
			for (const servoId of group.servos) {
				const config = SERVO_CONFIG[servoId];
				html += `
					<div class="servo" style="border-left-color: ${color}">
						<span class="servo-id">${servoId}</span>
						<span class="servo-name">${config.name}</span>
						<span class="servo-value" id="servo-val-${servoId}">500</span>
						<div class="servo-bar">
							<div class="servo-bar-fill" id="servo-bar-${servoId}" style="width: 50%; background: ${color}"></div>
						</div>
					</div>
				`;
			}
			
			html += '</div>';
		}
		
		content.innerHTML = html;
		
		// Cache references to value/bar elements
		for (let i = 1; i <= 16; i++) {
			this.indicators[i] = {
				value: document.getElementById(`servo-val-${i}`),
				bar: document.getElementById(`servo-bar-${i}`),
			};
		}
	}
	
	/**
	 * Update displayed servo values
	 */
	update(servoPositions) {
		// Update visual display
		if (this.visible) {
			for (const [servoId, position] of Object.entries(servoPositions)) {
				const indicator = this.indicators[servoId];
				if (indicator) {
					if (indicator.value) {
						indicator.value.textContent = Math.round(position);
					}
					if (indicator.bar) {
						// Map 125-875 to 0-100%
						const pct = ((position - SERVO_MIN) / (SERVO_MAX - SERVO_MIN)) * 100;
						indicator.bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
					}
				}
			}
		}
		
		// Send to TonyPi if streaming
		if (this.streaming && this.connection.connected) {
			this.connection.send(servoPositions);
		}
	}
	
	/**
	 * Toggle content visibility
	 */
	toggleContent() {
		const content = document.getElementById(`${this.containerId}-content`);
		const btn = document.getElementById(`${this.containerId}-toggle`);
		if (content && btn) {
			this.visible = !this.visible;
			content.style.display = this.visible ? 'block' : 'none';
			btn.textContent = this.visible ? 'Hide' : 'Show';
		}
	}
	
	/**
	 * Destroy the UI
	 */
	destroy() {
		if (this.container) {
			this.container.remove();
			this.container = null;
		}
		this.indicators = {};
	}
}

// Export singleton instances for convenience
export const servoCalculator = new ThreeJsServoCalculator();
export const servoDisplay = new ServoDisplayUI();
