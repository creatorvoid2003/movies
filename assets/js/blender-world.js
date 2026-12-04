import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";

const host = document.querySelector(".earth-landscape");
if (!host) {
  console.info("[MOVIES 3D] No world container on this page.");
} else {
  const canvas = document.createElement("canvas");
  canvas.className = "movies-world-canvas";
  Object.assign(canvas.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    display: "block",
    pointerEvents: "none"
  });
  host.appendChild(canvas);

  try {
    const scene = new THREE.Scene();
    scene.background = null;
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1000);
    camera.position.set(0, 2, 8);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: "low-power"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    scene.add(new THREE.HemisphereLight(0xddeeff, 0x263044, 2));
    const sunlight = new THREE.DirectionalLight(0xffe2b5, 2.2);
    sunlight.position.set(-4, 7, 5);
    scene.add(sunlight);

    let mixer = null;
    const clock = new THREE.Clock();
    const resize = () => {
      const width = Math.max(host.clientWidth, 1);
      const height = Math.max(host.clientHeight, 1);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    // Export the Blender scene as glTF Binary (.glb) to this exact location.
    const loader = new GLTFLoader();
    loader.load(
      "./assets/3d/movies-world.glb",
      (gltf) => {
        const model = gltf.scene;
        const bounds = new THREE.Box3().setFromObject(model);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        model.position.sub(center);

        const largestSide = Math.max(size.x, size.y, size.z, 1);
        const fitScale = 5 / largestSide;
        model.scale.setScalar(fitScale);
        scene.add(model);

        camera.position.set(0, Math.max(1.5, size.y * fitScale * 0.55), 8);
        camera.lookAt(0, 0, 0);
        if (gltf.animations.length) {
          mixer = new THREE.AnimationMixer(model);
          gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
        }
        host.dataset.blenderWorld = "loaded";
        console.info("[MOVIES 3D] Blender world loaded.");
      },
      undefined,
      (error) => {
        host.dataset.blenderWorld = "waiting-for-asset";
        console.info("[MOVIES 3D] Waiting for assets/3d/movies-world.glb. The existing scene remains visible.", error);
      }
    );

    let frame = 0;
    const render = () => {
      frame = requestAnimationFrame(render);
      if (mixer) mixer.update(Math.min(clock.getDelta(), 0.05));
      renderer.render(scene, camera);
    };
    render();

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) cancelAnimationFrame(frame);
      else render();
    });
  } catch (error) {
    canvas.remove();
    console.warn("[MOVIES 3D] WebGL could not start; keeping the existing page experience.", error);
  }
}
