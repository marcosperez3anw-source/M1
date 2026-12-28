import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { crearPersonaje, liberarPersonaje } from './characters/character.js';
import { crearAnimaciones } from './characters/animations.js';

const contenedor = document.getElementById('escena');
const estado = document.getElementById('estado');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // ahorra memoria en el iPhone
contenedor.appendChild(renderer.domElement);

const escena = new THREE.Scene();
escena.background = new THREE.Color(0x3b2a78);
escena.add(new THREE.HemisphereLight(0xffffff, 0x554488, 2));
const sol = new THREE.DirectionalLight(0xffffff, 1.5);
sol.position.set(3, 5, 4);
escena.add(sol);

const suelo = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.2, 32),
  new THREE.MeshStandardMaterial({ color: 0x6b56c4 }));
suelo.position.y = -0.12;
escena.add(suelo);

const camara = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
camara.position.set(0, 2.6, 6);
camara.lookAt(0, 1.1, 0);

new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = contenedor;
  renderer.setSize(w, h);
  camara.aspect = w / h;
  camara.updateProjectionMatrix();
}).observe(contenedor);

const clips = crearAnimaciones();
let personaje, mixer, accion;
let actual = 'Quieto';
let giro = 0.4;

function animar(nombre) {
  const siguiente = mixer.clipAction(THREE.AnimationClip.findByName(clips, nombre));
  if (siguiente !== accion) {
    siguiente.reset().play();
    if (accion) accion.crossFadeTo(siguiente, 0.2, false);
    accion = siguiente;
  }
  actual = nombre;
  for (const b of document.querySelectorAll('#animaciones button')) {
    b.classList.toggle('activo', b.textContent === nombre);
  }
}

function nuevoLuchador() {
  if (personaje) {
    mixer.stopAllAction();
    escena.remove(personaje);
    liberarPersonaje(personaje);
  }
  personaje = crearPersonaje();
  escena.add(personaje);
  mixer = new THREE.AnimationMixer(personaje);
  accion = null;
  animar(actual);
}

for (const clip of clips) {
  const b = document.createElement('button');
  b.textContent = clip.name;
  b.onclick = () => animar(clip.name);
  document.getElementById('animaciones').appendChild(b);
}
document.getElementById('nuevo').onclick = nuevoLuchador;

document.getElementById('exportar').onclick = () => {
  estado.textContent = 'Creando GLB…';
  // Se exporta una copia en pose neutra, con todas las animaciones
  const copia = personaje.clone(true);
  copia.traverse(o => { if (o.isGroup) o.quaternion.identity(); });
  copia.getObjectByName('Cadera').position.set(0, 0.9, 0);
  new GLTFExporter().parse(copia, datos => {
    const url = URL.createObjectURL(new Blob([datos], { type: 'model/gltf-binary' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'luchador.glb';
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    estado.textContent = 'GLB listo. Revisa las descargas de Safari.';
  }, error => {
    estado.textContent = 'No se pudo exportar: ' + error.message;
  }, { binary: true, animations: clips });
};

// Arrastra con el dedo para girar el personaje
let ultimoX = null;
renderer.domElement.addEventListener('pointerdown', e => { ultimoX = e.clientX; });
window.addEventListener('pointermove', e => {
  if (ultimoX === null) return;
  giro += (e.clientX - ultimoX) * 0.012;
  ultimoX = e.clientX;
});
for (const tipo of ['pointerup', 'pointercancel']) {
  window.addEventListener(tipo, () => { ultimoX = null; });
}

nuevoLuchador();
estado.textContent = 'Desliza el dedo para girarlo.';

const reloj = new THREE.Clock();
renderer.setAnimationLoop(() => {
  mixer.update(Math.min(reloj.getDelta(), 0.05));
  personaje.rotation.y = giro;
  renderer.render(escena, camara);
});
