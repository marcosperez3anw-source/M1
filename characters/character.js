import * as THREE from 'three';

const azar = lista => lista[Math.floor(Math.random() * lista.length)];

export function disenoAleatorio() {
  return {
    piel: azar([0xffd2a6, 0xe8a873, 0xb9774b, 0x7d4a2d, 0x8fd46b]),
    ropa: azar([0xe8434f, 0x2f8cff, 0x24b36b, 0xff8a1f, 0x9b4dff]),
    pantalon: azar([0x2b2d55, 0x4a3426, 0x1f5c66]),
    pelo: azar([0x1c1410, 0xf2c43d, 0xd9472b, 0x35d0d6, 0xf06bc0]),
    peinado: azar(['picos', 'cresta', 'gorra', 'coleta']),
    expresion: azar(['feliz', 'enfadado', 'sorprendido']),
    armadura: Math.random() < 0.5,
    mochila: Math.random() < 0.5
  };
}

export function crearPersonaje(d = disenoAleatorio()) {
  const materiales = new Map();
  const mat = color => {
    if (!materiales.has(color)) {
      materiales.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    }
    return materiales.get(color);
  };
  const pieza = (padre, geo, color, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat(color));
    m.position.set(x, y, z);
    padre.add(m);
    return m;
  };
  const caja = (a, b, c) => new THREE.BoxGeometry(a, b, c);
  const bola = r => new THREE.SphereGeometry(r, 16, 12);
  const capsula = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 10);
  const cono = (r, h) => new THREE.ConeGeometry(r, h, 8);
  // Cada articulación es un Group: al girarlo se mueve todo lo que cuelga de él
  const hueso = (padre, nombre, x, y, z = 0) => {
    const g = new THREE.Group();
    g.name = nombre;
    g.position.set(x, y, z);
    padre.add(g);
    return g;
  };

  const raiz = new THREE.Group();
  raiz.name = 'Personaje';
  const cadera = hueso(raiz, 'Cadera', 0, 0.9);
  const torso = hueso(cadera, 'Torso', 0, 0);
  pieza(torso, capsula(0.3, 0.25), d.ropa, 0, 0.36);
  pieza(torso, new THREE.CylinderGeometry(0.31, 0.31, 0.1, 16), 0x2a1c14, 0, 0.14);
  pieza(torso, caja(0.14, 0.11, 0.05), 0xffc928, 0, 0.14, 0.31);
  if (d.mochila) pieza(torso, caja(0.4, 0.42, 0.22), 0x8a5a2b, 0, 0.42, -0.36);

  // Cabeza y cara (mira hacia +Z)
  const cabeza = hueso(torso, 'Cabeza', 0, 0.76);
  pieza(cabeza, bola(0.38), d.piel, 0, 0.3);
  for (const s of [-1, 1]) {
    pieza(cabeza, bola(0.09), 0xffffff, s * 0.14, 0.34, 0.32);
    pieza(cabeza, bola(0.045), 0x15102b, s * 0.14, 0.34, 0.4);
    const ceja = pieza(cabeza, caja(0.15, 0.035, 0.04), d.pelo, s * 0.14, 0.46, 0.36);
    if (d.expresion === 'enfadado') ceja.rotation.z = s * 0.35;
    if (d.expresion === 'sorprendido') ceja.position.y = 0.49;
  }
  if (d.expresion === 'sorprendido') {
    pieza(cabeza, bola(0.06), 0x5a1420, 0, 0.15, 0.34);
  } else {
    const boca = pieza(cabeza, new THREE.TorusGeometry(0.09, 0.022, 6, 14, Math.PI),
      0x5a1420, 0, d.expresion === 'feliz' ? 0.19 : 0.11, 0.365);
    if (d.expresion === 'feliz') boca.rotation.z = Math.PI;
  }

  // Pelo o gorra
  const casquete = new THREE.SphereGeometry(0.4, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.36);
  const colorBase = d.peinado === 'gorra' ? d.ropa : d.pelo;
  pieza(cabeza, casquete, colorBase, 0, 0.31, -0.01).rotation.x = -0.25;
  if (d.peinado === 'picos') {
    for (let i = -2; i <= 2; i++) {
      pieza(cabeza, cono(0.1, 0.24), d.pelo, i * 0.11, 0.7 - Math.abs(i) * 0.04).rotation.z = -i * 0.3;
    }
  } else if (d.peinado === 'cresta') {
    for (let i = -2; i <= 2; i++) {
      pieza(cabeza, cono(0.08, 0.28), d.pelo, 0, 0.7 - Math.abs(i) * 0.05, i * 0.12).rotation.x = i * 0.35;
    }
  } else if (d.peinado === 'gorra') {
    pieza(cabeza, caja(0.36, 0.05, 0.3), d.ropa, 0, 0.56, 0.38);
  } else {
    pieza(cabeza, capsula(0.12, 0.3), d.pelo, 0, 0.3, -0.46).rotation.x = 0.5;
  }

  // Brazos y piernas. "Izq" es el lado -X de la pantalla visto de frente
  for (const [lado, s] of [['Izq', -1], ['Der', 1]]) {
    const brazo = hueso(torso, 'Brazo' + lado, s * 0.39, 0.6);
    pieza(brazo, capsula(0.11, 0.16), d.ropa, 0, -0.14);
    if (d.armadura) pieza(brazo, bola(0.17), 0xaab4c8, s * 0.02, 0.02);
    const codo = hueso(brazo, 'Codo' + lado, 0, -0.3);
    pieza(codo, capsula(0.095, 0.14), d.piel, 0, -0.12);
    pieza(codo, bola(0.13), 0xffffff, 0, -0.3);

    const pierna = hueso(cadera, 'Pierna' + lado, s * 0.16, 0);
    pieza(pierna, capsula(0.13, 0.2), d.pantalon, 0, -0.2);
    const rodilla = hueso(pierna, 'Rodilla' + lado, 0, -0.42);
    pieza(rodilla, capsula(0.11, 0.18), d.pantalon, 0, -0.18);
    pieza(rodilla, caja(0.25, 0.16, 0.36), 0x2a1c14, 0, -0.4, 0.06);
  }

  return raiz;
}

export function liberarPersonaje(personaje) {
  personaje.traverse(o => {
    if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
  });
}
