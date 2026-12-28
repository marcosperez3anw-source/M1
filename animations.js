import * as THREE from 'three';

const ARTICULACIONES = ['Torso', 'Cabeza', 'BrazoIzq', 'BrazoDer', 'CodoIzq', 'CodoDer',
  'PiernaIzq', 'PiernaDer', 'RodillaIzq', 'RodillaDer'];

// pose(f) recibe el avance 0..1 y devuelve giros [x, y, z] y la altura de la cadera
function crearClip(nombre, duracion, pose, pasos = 24) {
  const tiempos = [];
  const giros = Object.fromEntries(ARTICULACIONES.map(n => [n, []]));
  const posiciones = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i <= pasos; i++) {
    const f = i / pasos;
    const p = pose(f);
    tiempos.push(f * duracion);
    for (const n of ARTICULACIONES) {
      q.setFromEuler(e.set(...(p[n] || [0, 0, 0])));
      giros[n].push(q.x, q.y, q.z, q.w);
    }
    posiciones.push(0, 0.9 + (p.altura || 0), 0);
  }
  const pistas = ARTICULACIONES.map(n =>
    new THREE.QuaternionKeyframeTrack(n + '.quaternion', tiempos, giros[n]));
  pistas.push(new THREE.VectorKeyframeTrack('Cadera.position', tiempos, posiciones));
  return new THREE.AnimationClip(nombre, duracion, pistas);
}

function zancada(f, paso, brazo, codo, inclinacion, rebote) {
  const a = f * Math.PI * 2;
  const s = Math.sin(a);
  return {
    altura: Math.abs(Math.cos(a)) * rebote,
    Torso: [inclinacion, s * 0.1, 0],
    PiernaIzq: [s * paso, 0, 0], PiernaDer: [-s * paso, 0, 0],
    RodillaIzq: [Math.max(0, -Math.cos(a)) * paso * 1.5, 0, 0],
    RodillaDer: [Math.max(0, Math.cos(a)) * paso * 1.5, 0, 0],
    BrazoIzq: [-s * brazo, 0, -0.1], BrazoDer: [s * brazo, 0, 0.1],
    CodoIzq: [-codo, 0, 0], CodoDer: [-codo, 0, 0]
  };
}

export function crearAnimaciones() {
  const pi = Math.PI;
  return [
    crearClip('Quieto', 2, f => {
      const r = Math.sin(f * pi * 2);
      return { altura: r * 0.015, Cabeza: [r * 0.04, 0, 0],
        BrazoIzq: [0, 0, -0.15 - r * 0.04], BrazoDer: [0, 0, 0.15 + r * 0.04] };
    }),
    crearClip('Caminar', 1, f => zancada(f, 0.5, 0.45, 0.2, 0.05, 0.04)),
    crearClip('Correr', 0.6, f => zancada(f, 0.9, 1, 1.3, 0.3, 0.12)),
    crearClip('Saltar', 1, f => {
      const aire = Math.sin(Math.max(0, Math.min(1, (f - 0.2) / 0.6)) * pi);
      const agacha = f < 0.2 ? Math.sin(f / 0.2 * pi) : f > 0.8 ? Math.sin((f - 0.8) / 0.2 * pi) : 0;
      return { altura: aire * 0.7 - agacha * 0.18,
        PiernaIzq: [-agacha * 0.7 - aire * 0.5, 0, 0], PiernaDer: [-agacha * 0.7 - aire * 0.2, 0, 0],
        RodillaIzq: [agacha * 1.3 + aire * 0.9, 0, 0], RodillaDer: [agacha * 1.3 + aire * 0.4, 0, 0],
        BrazoIzq: [0, 0, -aire * 2.3], BrazoDer: [0, 0, aire * 2.3] };
    }),
    crearClip('Atacar', 0.6, f => {
      const g = Math.sin(f * pi);
      return { Torso: [g * 0.15, -g * 0.5, 0],
        BrazoDer: [-g * 1.6, 0, 0.1], CodoDer: [-(1 - g) * g * 2, 0, 0],
        BrazoIzq: [g * 0.5, 0, -0.2], CodoIzq: [-g, 0, 0],
        PiernaIzq: [-g * 0.3, 0, 0], PiernaDer: [g * 0.3, 0, 0] };
    }),
    crearClip('Celebrar', 1.2, f => {
      const s = Math.sin(f * pi * 4);
      return { altura: Math.abs(s) * 0.25, Cabeza: [-0.2, s * 0.2, 0],
        BrazoIzq: [0, 0, -2.6 - s * 0.25], BrazoDer: [0, 0, 2.6 - s * 0.25],
        RodillaIzq: [(1 - Math.abs(s)) * 0.3, 0, 0], RodillaDer: [(1 - Math.abs(s)) * 0.3, 0, 0] };
    })
  ];
}
