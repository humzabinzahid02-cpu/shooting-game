
    // System setup
    const isMobile = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    if(isMobile) document.getElementById('mobile-controls').style.display = 'block';

    let gameState = 'START'; // START, PLAYING, GAMEOVER
    let score = 0;
    
    // THREE.js Core
    const scene = new THREE.Scene();
    const skyColor = 0x5bc2e7; // Vibrant blue sky
    scene.background = new THREE.Color(skyColor);
    // Removed fog for un-detailed retro flat look

    const camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.rotation.order = 'YXZ';
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('game-container').appendChild(renderer.domElement);

    // Audio Engine
    let audioCtx;
    function initAudio() {
        if(!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if(audioCtx.state === 'suspended') audioCtx.resume();
    }
    
    function playShootSound() {
        if(!audioCtx) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.1);
        
        // Noise Burst
        const bufferSize = audioCtx.sampleRate * 0.1; 
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        const noise = audioCtx.createBufferSource();
        noise.buffer = buffer;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'highpass'; filter.frequency.value = 800;
        const nGain = audioCtx.createGain();
        nGain.gain.setValueAtTime(0.4, audioCtx.currentTime);
        nGain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        noise.connect(filter); filter.connect(nGain); nGain.connect(audioCtx.destination);
        noise.start();
    }

    function playHitSound() {
        if(!audioCtx) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(800, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(2000, audioCtx.currentTime + 0.05);
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.05);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(); osc.stop(audioCtx.currentTime + 0.05);
    }

    function playHurtSound() {
        if(!audioCtx) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(200, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.5, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(); osc.stop(audioCtx.currentTime + 0.2);
    }

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xaaaaaa, 0.9); // Bright un-detailed ambient
    hemiLight.position.set(0, 100, 0);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.6); // Flat sharp shadows
    dirLight.position.set(-30, 50, 40);
    dirLight.castShadow = true;
    dirLight.shadow.camera.top = 60;
    dirLight.shadow.camera.bottom = -60;
    dirLight.shadow.camera.left = -60;
    dirLight.shadow.camera.right = 60;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    // Map Design
    const mapBoxes = [];
    const mapMeshes = [];

    function addBox(x, y, z, w, h, d, color) {
        const geo = new THREE.BoxGeometry(w, h, d);
        const mat = new THREE.MeshLambertMaterial({color: color});
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y + h/2, z);
        mesh.castShadow = true; mesh.receiveShadow = true;
        scene.add(mesh);
        mapMeshes.push(mesh);
        mapBoxes.push({
            min: { x: x - w/2, y: y, z: z - d/2 },
            max: { x: x + w/2, y: y + h, z: z + d/2 }
        });
    }

    // Ground Setup
    const floorGeo = new THREE.PlaneGeometry(100, 100);
    const floorMat = new THREE.MeshLambertMaterial({color: 0x769b61}); // Krunker Green ground
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    
    // Path / Tracks (adds character)
    const trackGeo = new THREE.PlaneGeometry(24, 100);
    const trackMat = new THREE.MeshLambertMaterial({color: 0x876a4f}); // Brown path
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.position.y = 0.05; track.rotation.x = -Math.PI / 2; track.receiveShadow = true;
    scene.add(track);

    // Arena Bounds (Detailed Sandstone Walls) - EXPANDED MAP
    addBox(0, 0, -150, 300, 25, 2, 0xdfd3b6); // North
    addBox(0, 0, 150, 300, 25, 2, 0xdfd3b6); // South
    addBox(-150, 0, 0, 2, 25, 300, 0xdfd3b6); // West
    addBox(150, 0, 0, 2, 25, 300, 0xdfd3b6); // East
    
    // Wall Pillars (Decorations)
    for(let i=-140; i<=140; i+=20) {
        addBox(i, 0, -149, 4, 26, 4, 0x4a4f55);
        addBox(i, 0, 149, 4, 26, 4, 0x4a4f55);
        addBox(-149, 0, i, 4, 26, 4, 0x4a4f55);
        addBox(149, 0, i, 4, 26, 4, 0x4a4f55);
    }

    // Central Temple Ground Level
    addBox(0, 0, 0, 18, 1.5, 18, 0x8a9299); // Concrete Base
    addBox(0, 1.5, 0, 16, 1.5, 16, 0x9ba4ab); // Concrete Tier 2
    
    // Temple Pillars
    const pColor = 0xebeee8; // White stone
    addBox(-6, 3, -6, 2, 6, 2, pColor);
    addBox(6, 3, -6, 2, 6, 2, pColor);
    addBox(-6, 3, 6, 2, 6, 2, pColor);
    addBox(6, 3, 6, 2, 6, 2, pColor);
    
    // Temple Roof
    addBox(0, 9, 0, 16, 1.0, 16, 0x3b4249); // Dark Roof base
    addBox(0, 10, 0, 14, 1.5, 14, 0x4c555e); // Dark Roof top

    // Large Shipping crates (Red & Blue)
    addBox(20, 0, 20, 4, 4, 10, 0x9b3b3b);
    addBox(-20, 0, -20, 10, 4, 4, 0x3b6b9b);
    addBox(80, 0, 80, 12, 6, 8, 0x9b3b3b);
    addBox(-80, 0, 40, 10, 5, 10, 0x3b6b9b);
    addBox(60, 0, -60, 8, 6, 12, 0x775533);
    
    // Small Wooden Box Stacks with Trims
    const wColor = 0x8b6540; // Wood
    const wTrim = 0x5e4125;
    // Box 1
    addBox(15, 0, -15, 3, 3, 3, wColor);
    addBox(15, 1.5, -15, 3.2, 0.4, 3.2, wTrim); // Middle rim
    // Box 2 (on top)
    addBox(15, 3, -15, 2, 2, 2, wColor);
    
    // Half walls / Sandbags
    addBox(-15, 0, 15, 8, 3, 2, 0x727964);
    addBox(-11, 0, 18, 2, 3, 4, 0x727964);
    
    // Access Ramps
    addBox(0, 0, 11, 4, 0.75, 4, 0x888888);
    addBox(0, 0, 8, 4, 1.5, 2, 0x888888);
    addBox(0, 0, -11, 4, 0.75, 4, 0x888888);
    addBox(0, 0, -8, 4, 1.5, 2, 0x888888);

    // Player State
    const player = {
        radius: 0.5, height: 1.5, eyeHeight: 1.3, stepHeight: 0.7,
        pos: new THREE.Vector3(0, 5, 20), vel: new THREE.Vector3(0, 0, 0),
        jumpForce: 13, gravity: 35, yaw: 0, pitch: 0, health: 100, isGrounded: false
    };
    scene.add(camera);

    // Weapon Models & System
    const weaponGroup = new THREE.Group();
    camera.add(weaponGroup);
    
    const arGroup = new THREE.Group();
    const sniperGroup = new THREE.Group();
    const uziGroup = new THREE.Group();
    weaponGroup.add(arGroup, sniperGroup, uziGroup);
    
    const darkMetal = new THREE.MeshLambertMaterial({color: 0x2d2d2d});
    const lightMetal = new THREE.MeshLambertMaterial({color: 0x4a4a4a});
    const wood = new THREE.MeshLambertMaterial({color: 0x5c3a21});
    const darkWood = new THREE.MeshLambertMaterial({color: 0x3d2514});
    const skinMat = new THREE.MeshLambertMaterial({color: 0xebb48b});
    const shirtMat = new THREE.MeshLambertMaterial({color: 0x5a6370});
    
    function addArm(group, x, y, z, rx, ry, hx, hy, hz) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.4), shirtMat);
        arm.position.set(x,y,z); arm.rotation.set(rx,ry,0); group.add(arm);
        const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), skinMat);
        hand.position.set(hx,hy,hz); group.add(hand);
    }

    // --- AR ---
    const arRec = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.4), darkMetal);
    const arMag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.1), lightMetal); arMag.position.set(0, -0.12, 0.05); arMag.rotation.x = 0.1;
    const arBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.35), darkMetal); arBar.position.set(0, 0.02, -0.35);
    const arGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.08), darkMetal); arGrip.position.set(0, -0.1, 0.18); arGrip.rotation.x = -0.2;
    const arStock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.3), wood); arStock.position.set(0, -0.05, 0.35);
    const arHandg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.25), wood); arHandg.position.set(0, 0, -0.15);
    const arSight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.08), lightMetal); arSight.position.set(0, 0.07, 0.05);
    arGroup.add(arRec, arMag, arBar, arGrip, arStock, arHandg, arSight);
    addArm(arGroup, -0.15, -0.15, -0.1, 0.3, 0.5, -0.05, -0.05, -0.15); // L Arm
    addArm(arGroup, 0.15, -0.25, 0.3, -0.4, -0.2, 0.02, -0.1, 0.2); // R Arm

    // --- SNIPER (Highly Detailed) ---
    const snRec = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.5), darkMetal);
    const snMag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.15), lightMetal); snMag.position.set(0, -0.1, 0.1);
    const snBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.0), darkMetal); snBar.position.set(0, 0.02, -0.7);
    const snBrake = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.1), lightMetal); snBrake.position.set(0, 0.02, -1.25);
    const snScopeBase = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.15), lightMetal); snScopeBase.position.set(0, 0.08, 0.0);
    const snScopeTube = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.35), darkMetal); snScopeTube.position.set(0, 0.1, 0.05);
    const snScopeLens = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.08), new THREE.MeshBasicMaterial({color: 0x00ffff})); snScopeLens.position.set(0, 0.1, -0.1);
    const snStock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.45), darkWood); snStock.position.set(0, -0.06, 0.45);
    const snBolt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.02), lightMetal); snBolt.position.set(0.03, 0.04, 0.15);
    sniperGroup.add(snRec, snMag, snBar, snBrake, snScopeBase, snScopeTube, snScopeLens, snStock, snBolt);
    addArm(sniperGroup, -0.15, -0.15, -0.3, 0.3, 0.5, -0.05, -0.05, -0.3); // Far left support
    addArm(sniperGroup, 0.15, -0.25, 0.3, -0.4, -0.2, 0.02, -0.1, 0.2); // Right trigger arm

    // --- UZI (Highly Detailed) ---
    const uzRec = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.25), darkMetal);
    const uzGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.08), darkMetal); uzGrip.position.set(0, -0.1, 0.05); uzGrip.rotation.x = -0.1;
    const uzMag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.05), lightMetal); uzMag.position.set(0, -0.18, 0.06); uzMag.rotation.x = -0.1;
    const uzBar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.15), darkMetal); uzBar.position.set(0, 0.02, -0.2);
    const uzSight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.03), lightMetal); uzSight.position.set(0, 0.08, -0.1);
    const uzStock = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.2), darkMetal); uzStock.position.set(0, -0.05, 0.2);
    uziGroup.add(uzRec, uzGrip, uzMag, uzBar, uzSight, uzStock);
    addArm(uziGroup, -0.1, -0.2, 0.1, 0.1, 0.8, -0.05, -0.1, 0.05); // Left hand support
    addArm(uziGroup, 0.15, -0.25, 0.2, -0.4, -0.2, 0.02, -0.15, 0.1); // Right trigger close

    const weaponsConfig = [
        { name: 'AR (1)', fireRate: 0.12, damage: 34, group: arGroup, recoil: 0.15 },
        { name: 'SNIPER (2)', fireRate: 1.2, damage: 105, group: sniperGroup, recoil: 0.4 },
        { name: 'UZI (3)', fireRate: 0.06, damage: 13, group: uziGroup, recoil: 0.08 }
    ];
    let currentWeaponIdx = 0; let currentWeapon = weaponsConfig[0];
    function switchWeapon(idx) {
        currentWeaponIdx = idx; currentWeapon = weaponsConfig[idx];
        weaponsConfig.forEach((w, i) => w.group.visible = (i === idx));
        document.getElementById('score-display').innerText = `WPN: ${currentWeapon.name} | KILLS: ${score}`;
        isAiming = false; // reset aiming so you don't get stuck in scope
    }
    switchWeapon(0);

    // Procedural Muzzle Flash Star
    const mfGeo = new THREE.PlaneGeometry(0.6, 0.6);
    const mfCnv = document.createElement('canvas'); mfCnv.width=64; mfCnv.height=64;
    const mfc = mfCnv.getContext('2d'); mfc.fillStyle='white'; mfc.translate(32,32);
    for(let i=0; i<8; i++) { mfc.rotate(Math.PI/4); mfc.fillRect(-2,-32,4,64); }
    const mfTex = new THREE.CanvasTexture(mfCnv);
    const mfMat = new THREE.MeshBasicMaterial({color: 0xffd700, transparent: true, opacity: 0.9, map: mfTex, side: THREE.DoubleSide, depthWrite: false});
    const muzzleFlash = new THREE.Mesh(mfGeo, mfMat);
    muzzleFlash.position.set(0, 0.02, -0.6); muzzleFlash.visible = false;
    weaponGroup.add(muzzleFlash);

    // Particle System
    const particles = [];
    const particleGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    function spawnParticles(pos, colorHex, count = 5) {
        const mat = new THREE.MeshBasicMaterial({color: colorHex});
        for(let i=0; i<count; i++) {
            const mesh = new THREE.Mesh(particleGeo, mat);
            mesh.position.copy(pos); scene.add(mesh);
            particles.push({ mesh: mesh, life: 1.0, vel: new THREE.Vector3((Math.random()-0.5)*15, Math.random()*10, (Math.random()-0.5)*15) });
        }
    }

    // Enemies
    const enemies = [];
    class Enemy {
        constructor(x, y, z) {
            this.mesh = new THREE.Group(); this.mesh.position.set(x, y, z);
            
            // Detailed Voxel Enemy Design
            const skinMat = new THREE.MeshLambertMaterial({color: 0xebb48b});
            const shirtMat = new THREE.MeshLambertMaterial({color: 0x769b61}); // light green shirt
            const vestMat = new THREE.MeshLambertMaterial({color: 0x2b332b}); // dark tactical vest
            const pantMat = new THREE.MeshLambertMaterial({color: 0x486b36}); // dark green pants
            const darkMat = new THREE.MeshLambertMaterial({color: 0x1a1a1a}); // black
            
            // 0: Left Leg Group
            const leftLeg = new THREE.Group();
            const llMesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 0.35), pantMat); llMesh.position.y = -0.05;
            const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.45), darkMat); lShoe.position.set(0, -0.4, 0.05);
            leftLeg.add(llMesh, lShoe);
            leftLeg.position.set(-0.2, 0.4, 0); this.mesh.add(leftLeg);
            
            // 1: Right Leg Group
            const rightLeg = new THREE.Group();
            const rlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 0.35), pantMat); rlMesh.position.y = -0.05;
            const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.45), darkMat); rShoe.position.set(0, -0.4, 0.05);
            rightLeg.add(rlMesh, rShoe);
            rightLeg.position.set(0.2, 0.4, 0); this.mesh.add(rightLeg);
            
            // 2: Torso Group (Shirt, Vest, Belt, Backpack)
            const torso = new THREE.Group();
            const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.45), shirtMat);
            const vest = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.8, 0.48), vestMat); vest.position.y = 0.05;
            const belt = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.5), darkMat); belt.position.y = -0.4;
            const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.3), darkMat); backpack.position.set(0, 0.1, -0.35);
            torso.add(shirt, vest, belt, backpack);
            torso.position.y = 1.25; this.mesh.add(torso);
            
            // 3: Head Group (Head, Shades)
            const head = new THREE.Group();
            const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), skinMat);
            const shadesFront = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.15, 0.1), darkMat); shadesFront.position.set(0, 0.05, 0.3);
            const shadesSide = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.4), darkMat); shadesSide.position.set(0, 0.05, 0.15);
            head.add(headBox, shadesFront, shadesSide);
            head.children.forEach(c => c.userData.isHead = true); // Headshot logic
            head.position.y = 1.95; this.mesh.add(head);
            
            // 4: Hair Group
            const hair = new THREE.Group();
            const hairBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.15, 0.66), darkMat);
            hair.add(hairBox);
            hair.children.forEach(c => c.userData.isHead = true); // Hair is also headshot!
            hair.position.y = 2.3; this.mesh.add(hair);
            
            // 5: Left Arm Idle (Empty group to keep child indices exact for walk cycle)
            const leftArmIdle = new THREE.Group();
            leftArmIdle.position.set(-0.55, 1.2, 0); this.mesh.add(leftArmIdle);
            
            // 6: Gun & Arms Group (Hold weapon center)
            this.armGroup = new THREE.Group();
            this.armGroup.position.set(0, 1.3, 0); // Center at chest
            
            // Realistic Enemy Gun Model
            const gunMeshGroup = new THREE.Group();
            gunMeshGroup.position.set(0.15, -0.1, 0.6); // sticking forward from chest
            const gunMetal = new THREE.MeshLambertMaterial({color: 0x222222});
            const gunGrey = new THREE.MeshLambertMaterial({color: 0x444444});
            
            const eReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.5), gunMetal);
            const eMag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.15), gunGrey); 
            eMag.position.set(0, -0.15, 0.1); eMag.rotation.x = 0.1;
            const eBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.4), gunGrey); 
            eBarrel.position.set(0, 0.02, 0.45);
            const eStock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.3), gunMetal); 
            eStock.position.set(0, -0.05, -0.4);
            const eSight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.08), gunGrey); 
            eSight.position.set(0, 0.1, -0.1);
            
            gunMeshGroup.add(eReceiver, eMag, eBarrel, eStock, eSight);
            this.armGroup.add(gunMeshGroup);
            
            // Right arm (gripping trigger)
            const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.5), shirtMat);
            rArm.position.set(0.3, -0.15, 0.2); rArm.rotation.y = -0.3;
            const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), skinMat);
            rHand.position.set(0.15, -0.2, 0.45);
            this.armGroup.add(rArm, rHand);
            
            // Left arm (gripping front)
            const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.6), shirtMat);
            lArm.position.set(-0.3, -0.15, 0.3); lArm.rotation.y = 0.5;
            const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), skinMat);
            lHand.position.set(-0.1, -0.15, 0.55);
            this.armGroup.add(lArm, lHand);
            
            // Enemy muzzle flash
            const mfGeo = new THREE.PlaneGeometry(0.6, 0.6);
            const mfCnv = document.createElement('canvas'); mfCnv.width=32; mfCnv.height=32;
            const mfc = mfCnv.getContext('2d'); mfc.fillStyle='white'; mfc.translate(16,16);
            for(let i=0; i<8; i++) { mfc.rotate(Math.PI/4); mfc.fillRect(-1,-16,2,32); }
            const mfTex = new THREE.CanvasTexture(mfCnv);
            const mfMat = new THREE.MeshBasicMaterial({color: 0xffaa00, transparent: true, opacity: 0.9, map: mfTex, side: THREE.DoubleSide, depthWrite: false});
            this.muzzleFlash = new THREE.Mesh(mfGeo, mfMat);
            this.muzzleFlash.position.set(0.15, -0.08, 1.3); this.muzzleFlash.visible = false;
            this.armGroup.add(this.muzzleFlash);

            this.mesh.add(this.armGroup);
            
            // Cast shadows & user data setup
            this.mesh.traverse(c => { if(c.isMesh) { c.userData.enemy = this; c.castShadow = true; } });
            scene.add(this.mesh);
            
            this.health = 100; this.speed = 3 + Math.random() * 2;
            this.radius = 0.5; this.height = 2.4; 
            this.attackTimer = Math.random() * 0.5; this.bobTimer = Math.random() * 10;
        }
        takeDamage(amt) {
            this.health -= amt;
            this.mesh.traverse(c => { 
                if(c.isMesh && c.material && c.material.emissive) c.material.emissive.setHex(0x550000); 
            });
            setTimeout(() => { if(this.mesh) this.mesh.traverse(c => { if(c.isMesh && c.material && c.material.emissive) c.material.emissive.setHex(0x000000); }); }, 80);
            if(this.health <= 0) this.die();
        }
        die() {
            scene.remove(this.mesh);
            enemies.splice(enemies.indexOf(this), 1);
            score++; document.getElementById('score-display').innerText = `WPN: ${currentWeapon.name} | KILLS: ${score}`;
            spawnParticles(this.mesh.position, 0xff3300, 12);
        }
        update(dt) {
            if(this.health <= 0) return;
            let dir = new THREE.Vector3().subVectors(player.pos, this.mesh.position);
            
            // Look at player (body only rotates on Y)
            let lookTarget = new THREE.Vector3(player.pos.x, this.mesh.position.y, player.pos.z);
            this.mesh.lookAt(lookTarget);
            
            // Fix dist after lookAt to ensure purely horizontal measure
            dir.y = 0;
            let dist = dir.length();

            // Arm aims at player pitch (adjust height diff)
            let pitchRange = Math.atan2(player.pos.y - this.mesh.position.y - 1.5, dist);
            this.armGroup.rotation.x = -pitchRange;

            // Attack AI: Stop and shoot. Keep distance if too close. Crowd separation.
            let isWalking = false;
            let moveX = 0; let moveZ = 0;
            
            if (dist > 14) {
                isWalking = true;
                dir.normalize();
                moveX += dir.x * this.speed * dt; 
                moveZ += dir.z * this.speed * dt;
                this.bobTimer += dt * 15;
            } else if (dist < 8) {
                isWalking = true;
                dir.normalize(); // back away
                moveX -= dir.x * this.speed * 0.5 * dt; 
                moveZ -= dir.z * this.speed * 0.5 * dt;
                this.bobTimer += dt * 8;
            } else {
                this.bobTimer += dt * 2; 
            }
            
            // Crowd separation (repulse from other enemies)
            for (let e of enemies) {
                if (e !== this && e.health > 0) {
                    let dx = this.mesh.position.x - e.mesh.position.x;
                    let dz = this.mesh.position.z - e.mesh.position.z;
                    let edist = Math.sqrt(dx*dx + dz*dz);
                    if (edist > 0.001 && edist < 3.5) { // 3.5 units spacing
                        isWalking = true;
                        let pushStr = (3.5 - edist) * 2.5 * dt; // Strong separation
                        moveX += (dx/edist) * pushStr;
                        moveZ += (dz/edist) * pushStr;
                    }
                }
            }
            
            // Apply Movement with Map Collision
            if (Math.abs(moveX) > 0) {
                this.mesh.position.x += moveX;
                if(collide(this.mesh.position, this.radius, this.height)) this.mesh.position.x -= moveX;
            }
            if (Math.abs(moveZ) > 0) {
                this.mesh.position.z += moveZ;
                if(collide(this.mesh.position, this.radius, this.height)) this.mesh.position.z -= moveZ;
            }
            
            // Update positions / walk cycle animations
            let boffset = Math.abs(Math.sin(this.bobTimer)) * 0.05;
            let legSwing = isWalking ? Math.sin(this.bobTimer) * 0.4 : 0;
            
            // children array: 0=leftLeg, 1=rightLeg, 2=torso, 3=head, 4=hair, 5=leftArmIdle, 6=armGroup
            this.mesh.children[0].rotation.x = legSwing; // rightLeg
            this.mesh.children[1].rotation.x = -legSwing; // leftLeg
            
            this.mesh.children[2].position.y = 1.25 + boffset; // torso
            this.mesh.children[3].position.y = 1.95 + boffset; // head
            this.mesh.children[4].position.y = 2.3 + boffset; // hair
            this.mesh.children[5].position.y = 1.2 + boffset; // left arm idle
            this.armGroup.position.y = 1.5 + boffset;
            
            // Settle gun position toward zero naturally
            this.armGroup.position.z += (0 - this.armGroup.position.z) * dt * 10;
            
            // Shooting
            if (dist < 20) {
                this.attackTimer += dt;
                if (this.attackTimer > 1.5) { // attack rate slightly slower to allow breathing
                    // add random stagger so group volleys aren't perfectly synchronized
                    this.attackTimer = Math.random() * 0.5;
                    this.shoot();
                }
            }
        }
        
        shoot() {
            // Muzzle flash
            this.muzzleFlash.visible = true;
            this.muzzleFlash.rotation.z = Math.random() * Math.PI;
            
            // Gun recoil visual
            this.armGroup.position.z = -0.3; // kick back
            
            setTimeout(() => { if(this.muzzleFlash) this.muzzleFlash.visible = false; }, 50);
            
            // Simple Line of sight check
            const raycaster = new THREE.Raycaster();
            let origin = new THREE.Vector3();
            this.muzzleFlash.getWorldPosition(origin);
            let targetDir = new THREE.Vector3().subVectors(player.pos, origin).normalize();
            raycaster.set(origin, targetDir);
            
            const hits = raycaster.intersectObjects(mapMeshes, false);
            let hitWallDist = hits.length > 0 ? hits[0].distance : Infinity;
            let playerDist = origin.distanceTo(player.pos);
            
            // If no wall blocking
            if (playerDist < hitWallDist) {
                // Play enemy shoot sound
                if (audioCtx && audioCtx.state === 'running') {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(100, audioCtx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
                    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
                    osc.connect(gain); gain.connect(audioCtx.destination);
                    osc.start(); osc.stop(audioCtx.currentTime + 0.1);
                }
                
                // deal damage with some randomly delayed travel time
                setTimeout(() => { playerTakeDamage(3, this.mesh.position); }, playerDist * 5); 
            }
        }
    }

    function spawnEnemy() {
        let attempts = 0;
        while(attempts < 10) {
            let limit = 40;
            let angle = Math.random() * Math.PI * 2;
            let dist = 15 + Math.random() * 20;
            let x = Math.max(-limit, Math.min(limit, player.pos.x + Math.cos(angle) * dist));
            let z = Math.max(-limit, Math.min(limit, player.pos.z + Math.sin(angle) * dist));
            if(!collide({x: x, y: 0.5, z: z}, 0.5, 2)) {
                enemies.push(new Enemy(x, 0, z)); break;
            }
            attempts++;
        }
    }

    // Collisions
    function collide(pos, radius, height) {
        let pMin = {x: pos.x - radius, y: pos.y, z: pos.z - radius};
        let pMax = {x: pos.x + radius, y: pos.y + height, z: pos.z + radius};
        for(let b of mapBoxes) {
            if (pMin.x < b.max.x && pMax.x > b.min.x && pMin.y < b.max.y && pMax.y > b.min.y && pMin.z < b.max.z && pMax.z > b.min.z) {
                return true;
            }
        }
        return false;
    }

    function movePlayer(dt) {
        player.vel.y -= player.gravity * dt;
        let mX = player.vel.x * dt; let mY = player.vel.y * dt; let mZ = player.vel.z * dt;
        
        // Auto-step logic
        const checkStep = (axisVal, resetCallback) => {
            if (collide(player.pos, player.radius, player.height)) {
                let stepped = false;
                if (player.isGrounded) {
                    for(let s = 0.1; s <= player.stepHeight; s += 0.1) {
                        if (!collide({...player.pos, y: player.pos.y + s}, player.radius, player.height)) {
                            player.pos.y += s; stepped = true; break;
                        }
                    }
                }
                if (!stepped) resetCallback();
            }
        };

        player.pos.x += mX; checkStep(mX, () => { player.pos.x -= mX; player.vel.x = 0; });
        player.pos.z += mZ; checkStep(mZ, () => { player.pos.z -= mZ; player.vel.z = 0; });
        
        player.pos.y += mY; player.isGrounded = false;
        if (collide(player.pos, player.radius, player.height)) {
            if (player.vel.y < 0) player.isGrounded = true;
            player.pos.y -= mY; player.vel.y = 0;
        }
        
        if (player.pos.y < 0) { player.pos.y = 0; player.vel.y = 0; player.isGrounded = true; }
        
        camera.position.copy(player.pos); camera.position.y += player.eyeHeight;
    }

    // Gameplay Feedback
    function showDamageIndicator(sourcePos) {
        let dx = sourcePos.x - player.pos.x;
        let dz = sourcePos.z - player.pos.z;
        let angleToEnemy = Math.atan2(dx, dz);
        let relativeAngle = player.yaw - angleToEnemy + Math.PI;
        
        const ind = document.createElement('div');
        ind.className = 'damage-indicator';
        ind.style.transform = `rotate(${relativeAngle}rad)`;
        ind.style.opacity = 1;
        document.getElementById('hud').appendChild(ind);
        
        setTimeout(() => { 
            ind.style.opacity = 0; 
            setTimeout(() => { if(ind.parentNode) ind.remove(); }, 500); 
        }, 500);
    }

    function playerTakeDamage(amt, sourcePos) {
        player.health -= amt;
        if(player.health < 0) player.health = 0;
        document.getElementById('health-bar').style.width = player.health + '%';
        if(player.health > 50) document.getElementById('health-bar').style.background = '#10b981';
        else if(player.health > 25) document.getElementById('health-bar').style.background = '#f59e0b';
        else document.getElementById('health-bar').style.background = '#ef4444';

        const overlay = document.getElementById('damage-overlay');
        overlay.style.opacity = 1; setTimeout(() => { overlay.style.opacity = 0; }, 200);
        
        if (sourcePos) showDamageIndicator(sourcePos);
        
        playHurtSound();
        if (player.health <= 0 && gameState === 'PLAYING') gameOver();
    }

    function gameOver() {
        gameState = 'GAMEOVER';
        if(document.pointerLockElement === document.body) document.exitPointerLock();
        document.getElementById('hud').style.display = 'none';
        document.getElementById('ui-layer').style.display = 'flex';
        document.getElementById('start-screen').style.display = 'none';
        document.getElementById('game-over-screen').style.display = 'flex';
        document.getElementById('final-score').innerText = score;
    }

    function resetGame() {
        player.pos.set(0, 5, 45); player.vel.set(0,0,0); player.yaw = 0; player.pitch = 0;
        player.health = 100; document.getElementById('health-bar').style.width = '100%'; document.getElementById('health-bar').style.background = '#10b981';
        score = 0; document.getElementById('score-display').innerText = `WPN: ${currentWeapon.name} | KILLS: ${score}`;
        enemies.forEach(e => scene.remove(e.mesh)); enemies.length = 0;
        particles.forEach(p => scene.remove(p.mesh)); particles.length = 0;
        
        spawnEnemy(); // Start with just 1 enemy so player isn't overwhelmed instantly
        
        gameState = 'PLAYING';
        document.getElementById('ui-layer').style.display = 'none';
        document.getElementById('hud').style.display = 'block';
    }

    // Input Handling
    const keys = {}; window.addEventListener('keydown', e => keys[e.code] = true); window.addEventListener('keyup', e => keys[e.code] = false);

    document.addEventListener('mousemove', (e) => {
        if (document.pointerLockElement === document.body) {
            player.yaw -= e.movementX * 0.002;
            player.pitch -= e.movementY * 0.002;
            player.pitch = Math.max(-Math.PI/2, Math.min(Math.PI/2, player.pitch));
        }
    });

    let isShooting = false;
    let isAiming = false;
    let lastShootTime = 0;

    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('mousedown', (e) => { 
        if(document.pointerLockElement === document.body) {
            if(e.button === 0) isShooting = true; 
            if(e.button === 2) isAiming = true;
        }
    });
    document.addEventListener('mouseup', (e) => { 
        if(e.button === 0) isShooting = false; 
        if(e.button === 2) isAiming = false;
    });

    // Touch Handling Layer
    let joyTouchId = null; let joyStart = {x:0, y:0}; let joyCurr = {x:0, y:0};
    const joyRing = document.getElementById('joy-ring'); const joyKnob = document.getElementById('joy-knob');
    const leftZone = document.getElementById('mobile-left');
    
    leftZone.addEventListener('touchstart', e => {
        e.preventDefault();
        if(joyTouchId === null) {
            let t = e.changedTouches[0]; joyTouchId = t.identifier;
            joyStart = {x: t.clientX, y: t.clientY}; joyCurr = joyStart;
            joyRing.style.display = 'block'; joyRing.style.left = joyStart.x + 'px'; joyRing.style.top = joyStart.y + 'px';
            joyKnob.style.transform = `translate(-50%, -50%)`;
        }
    });
    leftZone.addEventListener('touchmove', e => {
        e.preventDefault();
        for(let t of e.changedTouches) {
            if(t.identifier === joyTouchId) {
                joyCurr = {x: t.clientX, y: t.clientY};
                let dx = joyCurr.x - joyStart.x; let dy = joyCurr.y - joyStart.y;
                let dist = Math.sqrt(dx*dx + dy*dy); if(dist > 40) { dx = dx/dist*40; dy = dy/dist*40; }
                joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
            }
        }
    });
    leftZone.addEventListener('touchend', e => {
        for(let t of e.changedTouches) if(t.identifier === joyTouchId) { joyTouchId = null; joyRing.style.display = 'none'; }
    });

    let lookTouchId = null; let lookLast = {x:0, y:0};
    const rightZone = document.getElementById('mobile-right');
    rightZone.addEventListener('touchstart', e => {
        e.preventDefault();
        if(lookTouchId === null) {
            let t = e.changedTouches[0]; lookTouchId = t.identifier; lookLast = {x: t.clientX, y: t.clientY};
        }
    });
    rightZone.addEventListener('touchmove', e => {
        e.preventDefault();
        for(let t of e.changedTouches) {
            if(t.identifier === lookTouchId) {
                player.yaw -= (t.clientX - lookLast.x) * 0.005;
                player.pitch -= (t.clientY - lookLast.y) * 0.005;
                player.pitch = Math.max(-Math.PI/2, Math.min(Math.PI/2, player.pitch));
                lookLast = {x: t.clientX, y: t.clientY};
            }
        }
    });
    rightZone.addEventListener('touchend', e => {
        for(let t of e.changedTouches) if(t.identifier === lookTouchId) lookTouchId = null;
    });

    const shootBtn = document.getElementById('mobile-shoot-btn');
    const jumpBtn = document.getElementById('mobile-jump-btn');
    ['touchstart', 'touchend', 'touchmove'].forEach(evt => {
        shootBtn.addEventListener(evt, e => e.stopPropagation());
        jumpBtn.addEventListener(evt, e => e.stopPropagation());
    });
    shootBtn.addEventListener('touchstart', e => { e.preventDefault(); isShooting = true; });
    shootBtn.addEventListener('touchend', e => { e.preventDefault(); isShooting = false; });
    shootBtn.addEventListener('touchcancel', e => { e.preventDefault(); isShooting = false; });
    jumpBtn.addEventListener('touchstart', e => {
        e.preventDefault();
        if(player.isGrounded && gameState === 'PLAYING') { player.vel.y = player.jumpForce; player.isGrounded = false; }
    });

    // Action Methods
    let recoilTarget = new THREE.Vector3(); let recoilCurrent = new THREE.Vector3(); let bobbingTimer = 0;
    
    function showHitMarker() {
        const hm = document.getElementById('hitmarker');
        hm.classList.add('hit'); playHitSound();
        setTimeout(() => hm.classList.remove('hit'), 100);
    }

    function shoot() {
        playShootSound();
        recoilTarget.z += currentWeapon.recoil; 
        recoilTarget.x -= currentWeapon.recoil * 0.7; 
        recoilTarget.y += (Math.random()-0.5)*currentWeapon.recoil*0.5;
        player.pitch += currentWeapon.recoil * 0.1; // camera punch
        
        muzzleFlash.visible = true; muzzleFlash.rotation.z = Math.random() * Math.PI;
        setTimeout(() => { muzzleFlash.visible = false; }, 40);

        const raycaster = new THREE.Raycaster(); raycaster.setFromCamera(new THREE.Vector2(0,0), camera);
        const enemyMeshesList = enemies.map(e => e.mesh);
        const intersects = raycaster.intersectObjects(enemyMeshesList, true); // Check inside body groups
        
        if (intersects.length > 0) {
            let enemy = intersects[0].object.userData.enemy;
            let isHead = intersects[0].object.userData.isHead === true;
            if(enemy) {
                let dmg = currentWeapon.damage;
                if(isHead) {
                    dmg = 1000; // instant headshot kill
                    let hsMsg = document.getElementById('headshot-msg');
                    hsMsg.classList.add('show');
                    setTimeout(() => hsMsg.classList.remove('show'), 600);
                }
                enemy.takeDamage(dmg);
                showHitMarker();
                spawnParticles(intersects[0].point, isHead ? 0xff0000 : 0xffaa00, 4);
            }
        } else {
            const wallHits = raycaster.intersectObjects(mapMeshes, false);
            if(wallHits.length > 0) spawnParticles(wallHits[0].point, 0xdddddd, 5);
        }
    }

    // Main Game Loop
    let globalTime = 0;
    let spawnTimer = 0;
    function animate(t) {
        requestAnimationFrame(animate);
        let now = t / 1000; let dt = Math.min(now - globalTime, 0.1); globalTime = now;
        
        if(gameState === 'PLAYING') {
            let acc = 180 * dt; let friction = 12 * dt; let moveDir = new THREE.Vector3();
            if (keys['KeyW']) moveDir.z -= 1; if (keys['KeyS']) moveDir.z += 1;
            if (keys['KeyA']) moveDir.x -= 1; if (keys['KeyD']) moveDir.x += 1;
            
            if(joyTouchId !== null) {
                let dx = joyCurr.x - joyStart.x; let dy = joyCurr.y - joyStart.y;
                let dist = Math.sqrt(dx*dx + dy*dy); if(dist > 40) { dx = dx/dist*40; dy = dy/dist*40; }
                moveDir.x += dx / 40; moveDir.z += dy / 40;
            }

            if(moveDir.lengthSq() > 0) {
                moveDir.normalize(); moveDir.applyAxisAngle(new THREE.Vector3(0,1,0), player.yaw);
                player.vel.x += moveDir.x * acc; player.vel.z += moveDir.z * acc;
            }
            
            player.vel.x -= player.vel.x * friction; player.vel.z -= player.vel.z * friction;
            
            if (keys['Space'] && player.isGrounded) { player.vel.y = player.jumpForce; player.isGrounded = false; }
            
            if(isShooting && globalTime - lastShootTime > currentWeapon.fireRate) { shoot(); lastShootTime = globalTime; }
            
            // Switch weapon mappings 1, 2, 3
            if(keys['Digit1'] && currentWeaponIdx !== 0) switchWeapon(0);
            if(keys['Digit2'] && currentWeaponIdx !== 1) switchWeapon(1);
            if(keys['Digit3'] && currentWeaponIdx !== 2) switchWeapon(2);
            
            if (isAiming && currentWeaponIdx === 1) { // Sniper Aim
                camera.fov += (20 - camera.fov) * dt * 15;
                document.getElementById('scope-overlay').style.display = 'block';
                weaponGroup.visible = false;
                document.getElementById('crosshair').style.display = 'none';
            } else {
                camera.fov += (75 - camera.fov) * dt * 15;
                document.getElementById('scope-overlay').style.display = 'none';
                weaponGroup.visible = true;
                document.getElementById('crosshair').style.display = 'block';
            }
            camera.updateProjectionMatrix();
            
            movePlayer(dt);
            camera.rotation.y = player.yaw; camera.rotation.x = player.pitch;

            enemies.forEach(e => e.update(dt));
            
            for(let i = particles.length - 1; i >= 0; i--) {
                let p = particles[i]; p.life -= dt * 3; p.vel.y -= 30 * dt; 
                p.mesh.position.addScaledVector(p.vel, dt); p.mesh.scale.setScalar(p.life);
                if(p.life <= 0) { scene.remove(p.mesh); particles.splice(i, 1); }
            }
            
            spawnTimer += dt;
            let spawnDelay = Math.max(2.5, 4.5 - (score * 0.02)); // slower scale, maxes out at 1 spawn per 2.5s
            if(spawnTimer > spawnDelay && enemies.length < 7) { spawnEnemy(); spawnTimer = 0; }
            
            recoilTarget.lerp(new THREE.Vector3(0,0,0), dt * 15);
            recoilCurrent.lerp(recoilTarget, dt * 25);
            if (player.isGrounded && (Math.abs(player.vel.x) > 1 || Math.abs(player.vel.z) > 1)) bobbingTimer += dt * 14;
            else bobbingTimer += (0 - bobbingTimer) * dt * 5; 
            
            weaponGroup.position.set(0.25 + Math.sin(bobbingTimer/2)*0.015 + recoilCurrent.x, -0.3 + Math.abs(Math.sin(bobbingTimer))*0.025 + recoilCurrent.y, -0.4 + recoilCurrent.z);
            weaponGroup.rotation.x = recoilCurrent.x; 

            renderer.render(scene, camera);
        } else {
            renderer.render(scene, camera); // render frozen state behind UI
        }
    }
    requestAnimationFrame(animate);

    // Menu Bound Events
    document.getElementById('start-btn').addEventListener('click', () => {
        initAudio();
        if(!isMobile) document.body.requestPointerLock();
        resetGame();
    });
    document.getElementById('restart-btn').addEventListener('click', () => {
        initAudio();
        if(!isMobile) document.body.requestPointerLock();
        resetGame();
    });

    document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement !== document.body && gameState === 'PLAYING') {
            document.getElementById('ui-layer').style.display = 'flex';
            document.getElementById('start-screen').style.display = 'flex';
            document.querySelector('#start-screen h1').innerText = 'PAUSED';
            document.querySelector('#start-btn').innerText = 'RESUME';
            gameState = 'START'; // Pause state essentially
        } else if (document.pointerLockElement === document.body && gameState === 'START' && score >= 0) {
            document.getElementById('ui-layer').style.display = 'none';
            document.getElementById('start-screen').style.display = 'none';
            gameState = 'PLAYING';
        }
    });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
  