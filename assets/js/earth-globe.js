// Interactive 3D Earth for the home page, used as the site's navigation.
//
// - Three.js and the day/night textures load from a free CDN at runtime.
// - Progressive enhancement: if the module, WebGL or a texture fails, the page
//   keeps the CSS landscape and cinema screen that are already in the markup.
// - The day/night boundary is computed from the visitor's clock (UTC time and
//   date). No location permission or network request is used for it.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const TEXTURE_BASE = "https://cdn.jsdelivr.net/npm/three-globe@2.31.0/example/img/";
const DEG = Math.PI / 180;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Destinations mirror the world trail in motion.js. Places are symbolic.
const PINS = [
  { label: "Explore", href: "library.html", lat: 48.9, lon: 2.3 },   // Paris
  { label: "Plaza", href: "rooms.html", lat: 0.35, lon: 32.6 },      // Kampala
  { label: "Cinema", href: "watch.html", lat: 34.05, lon: -118.2 },  // Los Angeles
  { label: "Studio", href: "admin.html", lat: 19.1, lon: 72.9 }      // Mumbai
];

const host = document.getElementById("earth-globe");
const stage = host && host.closest(".hero-visual");
if (host && stage) {
  init().catch(error => {
    console.warn("3D Earth unavailable; keeping the CSS landscape.", error);
    stage.classList.remove("has-globe");
    host.replaceChildren();
  });
}

// Convert latitude/longitude (degrees) to a point on a sphere. Longitude 0
// faces +x, matching three.js's default equirectangular sphere mapping.
function latLonToVector(lat, lon, radius = 1) {
  const phi = (90 - lat) * DEG;
  const theta = (lon + 180) * DEG;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

// Approximate direction of the sun for a given moment (ignores the equation of
// time, so the terminator can be off by a few degrees at most).
function sunDirection(date = new Date()) {
  const dayOfYear = (date - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5;
  const declination = -23.44 * Math.cos((2 * Math.PI / 365) * (dayOfYear + 10));
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60;
  return latLonToVector(declination, (12 - utcHours) * 15, 1).normalize();
}

const EARTH_VERTEX = `
  varying vec2 vUv;
  varying vec3 vNormalW;
  void main() {
    vUv = uv;
    vNormalW = normalize(normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const EARTH_FRAGMENT = `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform vec3 sunDir;
  varying vec2 vUv;
  varying vec3 vNormalW;
  void main() {
    float light = dot(normalize(vNormalW), normalize(sunDir));
    float dayMix = smoothstep(-0.12, 0.18, light);
    vec3 day = texture2D(dayMap, vUv).rgb;
    vec3 night = texture2D(nightMap, vUv).rgb;
    // Keep the dark side readable: city lights plus a faint ambient floor.
    vec3 colour = mix(night * 1.15 + day * 0.04, day * (0.35 + 0.65 * max(light, 0.0)), dayMix);
    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }`;

const ATMOSPHERE_VERTEX = `
  varying vec3 vNormalV;
  void main() {
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const ATMOSPHERE_FRAGMENT = `
  varying vec3 vNormalV;
  void main() {
    float glow = pow(max(0.72 - dot(vNormalV, vec3(0.0, 0.0, 1.0)), 0.0), 3.0);
    gl_FragColor = vec4(0.30, 0.62, 1.0, 1.0) * glow * 1.4;
  }`;

async function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  if (!renderer.getContext()) throw new Error("WebGL is not available.");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.setAttribute("aria-hidden", "true");

  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const loadTexture = name => loader.loadAsync(TEXTURE_BASE + name).then(texture => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return texture;
  });
  const [dayMap, nightMap] = await Promise.all([loadTexture("earth-day.jpg"), loadTexture("earth-night.jpg")]);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);

  const sunUniform = { value: sunDirection() };
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 64),
    new THREE.ShaderMaterial({
      uniforms: { dayMap: { value: dayMap }, nightMap: { value: nightMap }, sunDir: sunUniform },
      vertexShader: EARTH_VERTEX,
      fragmentShader: EARTH_FRAGMENT
    })
  );
  scene.add(earth);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.14, 64, 64),
    new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERTEX,
      fragmentShader: ATMOSPHERE_FRAGMENT,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false
    })
  );
  scene.add(atmosphere);
  window.setInterval(() => { sunUniform.value = sunDirection(); }, 60000);

  // Start by facing the visitor's own part of the world, from the clock's time zone.
  const homeLon = Math.max(-180, Math.min(180, -new Date().getTimezoneOffset() / 60 * 15));
  camera.position.copy(latLonToVector(15, homeLon, 3.1));

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 1.7;
  controls.maxDistance = 4.2;
  controls.rotateSpeed = 0.6;
  controls.autoRotate = !reduceMotion;
  controls.autoRotateSpeed = 0.45;
  // Let a vertical swipe scroll the page; horizontal drags rotate the globe.
  renderer.domElement.style.touchAction = "pan-y";

  let resumeTimer = 0;
  controls.addEventListener("start", () => {
    window.clearTimeout(resumeTimer);
    controls.autoRotate = false;
    flight = null;
  });
  controls.addEventListener("end", () => {
    if (reduceMotion) return;
    resumeTimer = window.setTimeout(() => { controls.autoRotate = true; }, 4000);
  });

  // Pins are real links, so they work with a keyboard and screen readers.
  const pinLayer = document.createElement("nav");
  pinLayer.className = "globe-pins";
  pinLayer.setAttribute("aria-label", "Explore the world: choose a destination");
  const pins = PINS.map(pin => {
    const link = document.createElement("a");
    link.className = "globe-pin";
    link.href = pin.href;
    const dot = document.createElement("span");
    dot.className = "globe-pin-dot";
    dot.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.className = "globe-pin-label";
    label.textContent = pin.label;
    link.append(dot, label);
    link.addEventListener("click", event => {
      if (reduceMotion || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      flyTo(item.position, () => { window.location.href = pin.href; });
    });
    pinLayer.appendChild(link);
    const item = { link, position: latLonToVector(pin.lat, pin.lon, 1.0) };
    return item;
  });
  host.append(renderer.domElement, pinLayer);

  // Smoothly swing the camera over a pin, then run a callback.
  let flight = null;
  function flyTo(target, done) {
    controls.autoRotate = false;
    const fromDir = camera.position.clone().normalize();
    const toDir = target.clone().normalize();
    flight = {
      start: performance.now(),
      duration: 900,
      fromDir, toDir,
      fromDistance: camera.position.length(),
      toDistance: 2.0,
      quaternion: new THREE.Quaternion().setFromUnitVectors(fromDir, toDir),
      done
    };
  }
  const identity = new THREE.Quaternion();
  const stepFlight = now => {
    if (!flight) return;
    const t = Math.min(1, (now - flight.start) / flight.duration);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const rotation = identity.clone().slerp(flight.quaternion, eased);
    const distance = flight.fromDistance + (flight.toDistance - flight.fromDistance) * eased;
    camera.position.copy(flight.fromDir).applyQuaternion(rotation).multiplyScalar(distance);
    if (t >= 1) {
      const finish = flight.done;
      flight = null;
      if (finish) finish();
    }
  };

  const projected = new THREE.Vector3();
  const updatePins = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    const viewDir = camera.position.clone().normalize();
    pins.forEach(({ link, position }) => {
      const facing = position.dot(viewDir) > 0.18;
      projected.copy(position).project(camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      link.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
      link.classList.toggle("is-hidden", !facing);
      link.tabIndex = facing ? 0 : -1;
    });
  };

  const resize = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  // Only draw while the globe is on screen and the tab is visible.
  let frame = 0;
  let inView = true;
  const draw = now => {
    frame = window.requestAnimationFrame(draw);
    stepFlight(now);
    controls.update();
    updatePins();
    renderer.render(scene, camera);
  };
  const syncLoop = () => {
    const shouldRun = inView && !document.hidden;
    if (shouldRun && !frame) frame = window.requestAnimationFrame(draw);
    if (!shouldRun && frame) { window.cancelAnimationFrame(frame); frame = 0; }
  };
  new IntersectionObserver(entries => { inView = entries[0].isIntersecting; syncLoop(); }).observe(host);
  document.addEventListener("visibilitychange", syncLoop);

  controls.update();
  updatePins();
  renderer.render(scene, camera);
  stage.classList.add("has-globe");
  syncLoop();
}
