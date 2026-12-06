import * as THREE from "../vendor/three.module.js";

const quadGeo = new THREE.PlaneGeometry(2, 2);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function pass(fragment) {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      uTexel: { value: new THREE.Vector2(1, 1) },
      uDir: { value: new THREE.Vector2(1, 0) },
    },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: fragment,
  });
}

const extractFrag = `
varying vec2 vUv;
uniform sampler2D tDiffuse;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(c * smoothstep(0.45, 0.9, l), 1.0);
}`;

const blurFrag = `
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform vec2 uDir;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227;
  c += texture2D(tDiffuse, vUv + uTexel * uDir * 1.4).rgb * 0.194;
  c += texture2D(tDiffuse, vUv - uTexel * uDir * 1.4).rgb * 0.194;
  c += texture2D(tDiffuse, vUv + uTexel * uDir * 3.2).rgb * 0.122;
  c += texture2D(tDiffuse, vUv - uTexel * uDir * 3.2).rgb * 0.122;
  c += texture2D(tDiffuse, vUv + uTexel * uDir * 5.5).rgb * 0.07;
  c += texture2D(tDiffuse, vUv - uTexel * uDir * 5.5).rgb * 0.07;
  gl_FragColor = vec4(c, 1.0);
}`;

const gradeFrag = `
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform sampler2D tBloom;
uniform float uBloom;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  vec3 b = texture2D(tBloom, vUv).rgb;
  c += b * uBloom;
  // Warm the lights, keep the shadows dusty and slightly teal, like the pitch plates.
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 grade = mix(vec3(0.55, 0.62, 0.7), vec3(1.08, 0.9, 0.72), smoothstep(0.15, 0.75, l));
  c = pow(max(c * grade, 0.0), vec3(0.92));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

function target(w, h) {
  const rt = new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h));
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  rt.texture.minFilter = THREE.LinearFilter;
  rt.texture.magFilter = THREE.LinearFilter;
  return rt;
}

/**
 * Scene pass plus a half-resolution bloom and a warm grade.
 * Phones skip the blur and only grade, so the frame cost stays small.
 */
export function createPresentation(renderer, scene, camera) {
  const sceneRT = target(2, 2);
  const bloomA = target(2, 2);
  const bloomB = target(2, 2);
  const extractMat = pass(extractFrag);
  const blurMat = pass(blurFrag);
  const gradeMat = pass(gradeFrag);
  gradeMat.uniforms.tBloom = { value: bloomB.texture };
  gradeMat.uniforms.uBloom = { value: 0.45 };
  const extractQuad = new THREE.Mesh(quadGeo, extractMat);
  const blurQuad = new THREE.Mesh(quadGeo, blurMat);
  const gradeQuad = new THREE.Mesh(quadGeo, gradeMat);
  const quadScene = new THREE.Scene();
  let bloom = true;
  let width = 2;
  let height = 2;

  function resize(w, h, useBloom) {
    width = Math.max(2, w | 0);
    height = Math.max(2, h | 0);
    bloom = useBloom;
    sceneRT.setSize(width, height);
    const bw = Math.max(2, width >> 1);
    const bh = Math.max(2, height >> 1);
    bloomA.setSize(bw, bh);
    bloomB.setSize(bw, bh);
    blurMat.uniforms.uTexel.value.set(1 / bw, 1 / bh);
    gradeMat.uniforms.uBloom.value = useBloom ? 0.42 : 0;
  }

  function blit(mat, src, dst, dir) {
    mat.uniforms.tDiffuse.value = src;
    if (dir) mat.uniforms.uDir.value.copy(dir);
    quadScene.children[0].material = mat;
    renderer.setRenderTarget(dst);
    renderer.render(quadScene, ortho);
  }

  quadScene.add(gradeQuad);

  return {
    resize,
    render() {
      const prevTarget = renderer.getRenderTarget();
      const prevAuto = renderer.autoClear;
      renderer.autoClear = true;
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      if (bloom) {
        blit(extractMat, sceneRT.texture, bloomA, null);
        blit(blurMat, bloomA.texture, bloomB, blurMat.uniforms.uDir.value.set(1, 0));
        blit(blurMat, bloomB.texture, bloomA, blurMat.uniforms.uDir.value.set(0, 1));
        gradeMat.uniforms.tBloom.value = bloomA.texture;
      }
      gradeMat.uniforms.tDiffuse.value = sceneRT.texture;
      quadScene.children[0].material = gradeMat;
      renderer.setRenderTarget(null);
      renderer.render(quadScene, ortho);
      renderer.setRenderTarget(prevTarget);
      renderer.autoClear = prevAuto;
    },
    dispose() {
      sceneRT.dispose();
      bloomA.dispose();
      bloomB.dispose();
      extractMat.dispose();
      blurMat.dispose();
      gradeMat.dispose();
    },
  };
}
