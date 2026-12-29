// Himmel, Sonne oder Mond, Umgebungslicht, Regen und Wasser. Das Wetter ändert nur Werte, die sich alle Shader teilen.
import * as THREE from '../../lib/three.module.min.js';

export const SONNE = new THREE.Vector3(0.42, 0.33, 0.85).normalize();
const F = (r, g, b) => new THREE.Color(r, g, b), W = (f) => ({ value: f });
/** Von Himmel, Wasser, Gras und Rauch gemeinsam benutzt. */
export const LUFT = { oben: W(F(0, 0, 0)), mitte: W(F(0, 0, 0)), unten: W(F(0, 0, 0)), glut: W(F(0, 0, 0)), scheibe: W(F(0, 0, 0)), wolkeA: W(F(0, 0, 0)), wolkeB: W(F(0, 0, 0)), dunst: W(F(0, 0, 0)), dichte: W(0.00165), trueb: W(0), sterne: W(0),
  hell: W(F(1, 1, 1)), lampeOrt: W(new THREE.Vector3()), lampeRicht: W(new THREE.Vector3(0, 0, 1)), lampeKraft: W(0) };
const AUSSEHEN = {
  abend: { oben: [0.13, 0.19, 0.34], mitte: [0.52, 0.42, 0.46], unten: [0.98, 0.6, 0.34], glut: [1, 0.5, 0.18], scheibe: [1, 0.82, 0.55], wolkeA: [0.3, 0.27, 0.36], wolkeB: [1.12, 0.62, 0.36], dunst: [0.66, 0.475, 0.36], dichte: 0.00165, trueb: 0, sterne: 0, hell: [1, 1, 1],
    licht: 0xffb478, kraft: 3.9, fuellO: 0x93a4cf, fuellU: 0x6a4c34, fuell: 1.05, spiegel: 0.55, belichtung: 1.06 },
  regen: { oben: [0.17, 0.195, 0.23], mitte: [0.27, 0.295, 0.325], unten: [0.38, 0.395, 0.4], glut: [0.1, 0.09, 0.08], scheibe: [0, 0, 0], wolkeA: [0.13, 0.145, 0.17], wolkeB: [0.36, 0.38, 0.4], dunst: [0.31, 0.33, 0.35], dichte: 0.0042, trueb: 0.25, sterne: 0, hell: [0.55, 0.6, 0.66],
    licht: 0xc4d0e0, kraft: 1.35, fuellO: 0xa9b6cc, fuellU: 0x4d4a45, fuell: 1.5, spiegel: 0.7, belichtung: 1.12 },
  nebel: { oben: [0.5, 0.45, 0.42], mitte: [0.58, 0.5, 0.45], unten: [0.64, 0.53, 0.45], glut: [0.5, 0.3, 0.14], scheibe: [0.25, 0.2, 0.13], wolkeA: [0.5, 0.45, 0.42], wolkeB: [0.62, 0.52, 0.45], dunst: [0.56, 0.475, 0.415], dichte: 0.0105, trueb: 0.9, sterne: 0, hell: [0.72, 0.7, 0.7],
    licht: 0xffcfa0, kraft: 1.7, fuellO: 0xc9c2bd, fuellU: 0x6a5a4a, fuell: 1.5, spiegel: 0.5, belichtung: 1.04 },
  nacht: { oben: [0.01, 0.018, 0.045], mitte: [0.022, 0.036, 0.08], unten: [0.045, 0.066, 0.12], glut: [0.09, 0.13, 0.22], scheibe: [0.8, 0.9, 1.1], wolkeA: [0.012, 0.018, 0.035], wolkeB: [0.1, 0.13, 0.2], dunst: [0.03, 0.044, 0.08], dichte: 0.0026, trueb: 0, sterne: 1, hell: [0.2, 0.25, 0.4],
    licht: 0x9fbaff, kraft: 1.0, fuellO: 0x5a74b8, fuellU: 0x1c1f2c, fuell: 0.95, spiegel: 0.8, belichtung: 1.45 },
};
const LUFT_GLSL = 'uniform vec3 oben,mitte,unten,glut,scheibe,wolkeA,wolkeB; uniform float trueb,sterne,dichte;';

const RAUSCH_GLSL = `
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float f2(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.07+vec2(3.1,1.7); a*=.5; } return s; }`;

const HIMMEL_GLSL = `
vec3 himmel(vec3 d, vec3 sonne){
  float h=max(d.y,0.), s=max(dot(d,sonne),0.);
  vec3 c=mix(unten,mitte,smoothstep(0.,.2,h)); c=mix(c,oben,smoothstep(.1,.62,h));
  float seite=.5+.5*dot(normalize(d.xz+1e-5),normalize(sonne.xz));
  c=mix(c*vec3(.62,.70,.95),c,smoothstep(0.,.9,seite)+.25*h);
  c+=glut*pow(s,7.)*.34+glut*vec3(1.,1.3,1.75)*pow(s,60.)*.7;
  return c;
}`;

export class Himmel {
  constructor(renderer, szene) {
    this.szene = szene;
    const u = (this.u = { ...LUFT, sonne: { value: SONNE }, zeit: { value: 0 }, wolken: { value: 1 } });
    this.kuppel = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: u,
      vertexShader: 'varying vec3 r; void main(){ r=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 r; uniform vec3 sonne,dunst; uniform float zeit,wolken; ${LUFT_GLSL} ${RAUSCH_GLSL}${HIMMEL_GLSL}
        void main(){ vec3 d=normalize(r); vec3 c=himmel(d,sonne);
          float s=max(dot(d,sonne),0.); c+=scheibe*(smoothstep(.99945,.9997,s)*4.+pow(s,900.)*1.2);
          if(sterne>.5 && d.y>.02){ vec2 q=d.xz/(d.y+.35)*95.; vec2 z=floor(q); float w=h2(z); c+=vec3(.75,.85,1.)*step(.972,w)*smoothstep(.24,.0,length(fract(q)-.5))*(.35+.5*h2(z+7.))*smoothstep(.02,.25,d.y); }
          if(wolken>.5 && d.y>.015){
            vec2 p=d.xz/(d.y+.12)*1.15+zeit*.003;
            float a=f2(p*vec2(1.,1.7)), b=f2(p*vec2(1.,1.7)+sonne.xz*.16);
            float m=smoothstep(.47,.75,a)*smoothstep(.015,.16,d.y);
            float rand=clamp((a-b)*4.+.45,0.,1.);
            vec3 w=mix(wolkeA,wolkeB,rand); w+=glut*pow(s,10.)*.5;
            c=mix(c,w,m*.8);
          }
          c=mix(c,dunst*1.12,max(smoothstep(.09,-.02,d.y)*.75,trueb*(1.-.5*smoothstep(.1,.8,d.y))));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.kuppel.frustumCulled = false; this.kuppel.renderOrder = -10; szene.add(this.kuppel);

    szene.fog = new THREE.FogExp2(0x000000, 0.00165);
    this.licht = new THREE.DirectionalLight(0xffb478, 3.9); this.licht.position.copy(SONNE).multiplyScalar(200);
    this.fuell = new THREE.HemisphereLight(0x93a4cf, 0x6a4c34, 1.05);
    szene.add(this.licht, this.licht.target, this.fuell);
    const L = this.licht.shadow; L.bias = -0.0004; L.normalBias = 0.055; L.camera.near = 1; L.camera.far = 520;

    // Scheinwerfer des eigenen Panzers, nur nachts im Bild
    this.lampe = new THREE.SpotLight(0xffe2b0, 0, 95, 0.42, 0.55, 1.15); this.lampe.visible = false; szene.add(this.lampe, this.lampe.target);
    this.#regenBauen(); this.renderer = renderer; this.umgebungen = {}; this.wetter('abend');
  }
  /** Spiegelungen auf Metall: Himmel je Wetter einmalig in eine Umgebungskarte rechnen. */
  #umgebungBauen() {
    const pm = new THREE.PMREMGenerator(this.renderer), s2 = new THREE.Scene(), k2 = this.kuppel.clone(); s2.add(k2);
    const boden = new THREE.Mesh(new THREE.CircleGeometry(50, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a3d24 })); boden.position.y = -3; s2.add(boden);
    const t = pm.fromScene(s2, 0.03, 0.1, 100).texture; pm.dispose(); return t;
  }
  wetter(id) {
    const A = AUSSEHEN[id]; this.art = id; this.aussehen = A;
    for (const n of ['oben', 'mitte', 'unten', 'glut', 'scheibe', 'wolkeA', 'wolkeB', 'dunst', 'hell']) LUFT[n].value.setRGB(...A[n]);
    for (const n of ['dichte', 'trueb', 'sterne']) LUFT[n].value = A[n];
    this.szene.fog.color.copy(LUFT.dunst.value); this.szene.fog.density = A.dichte; this.licht.color.set(A.licht); this.licht.intensity = A.kraft; this.fuell.color.set(A.fuellO); this.fuell.groundColor.set(A.fuellU);
    this.renderer.toneMappingExposure = A.belichtung; this.umgebung = this.umgebungen[id] ||= this.#umgebungBauen(); this.lampe.visible = id === 'nacht'; this.regen.visible = id === 'regen'; if (this.stufe) this.#stufeSetzen(this.stufe);
  }
  /** Lichtkegel des eigenen Panzers mitführen. */
  leuchten(f) {
    const an = !!f?.lampe && f.lebt && this.lampe.visible; LUFT.lampeKraft.value = an ? 1 : 0; this.lampe.intensity = an ? 420 : 0; if (!an) return; const w = f.typ.wanne, o = LUFT.lampeOrt.value, z = LUFT.lampeRicht.value;
    o.set(0, w.yM + 0.6, w.zB + f.typ.rohr.l * 0.8).applyMatrix4(f.mWanne); this.lampe.position.copy(o); this.lampe.target.position.set(0, w.yM - 1.6, w.zB + 26).applyMatrix4(f.mWanne); this.lampe.target.updateMatrixWorld(); z.subVectors(this.lampe.target.position, o).normalize();
  }
  /** Regen: Striche in einem Kasten um die Kamera, die im Shader fallen. Ein einziger Zeichenaufruf. */
  #regenBauen() {
    const n = 4200, P = new Float32Array(n * 6), E = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const p = [Math.random() * 44, Math.random() * 26, Math.random() * 44]; P.set(p, i * 6); P.set(p, i * 6 + 3); E[i * 2 + 1] = 0.6 + Math.random() * 0.7; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('ende', new THREE.BufferAttribute(E, 1));
    this.regenU = { zeit: { value: 0 }, auge: { value: new THREE.Vector3() }, farbe: { value: new THREE.Color(0.62, 0.68, 0.75) } };
    this.regen = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: this.regenU,
      vertexShader: `attribute float ende; uniform float zeit; uniform vec3 auge; varying float a; void main(){ vec3 k=vec3(44.,26.,44.), v=vec3(2.2,-24.,1.1);
        vec3 p=mod(position+v*zeit-auge,k)-k*.5+auge; float d=length(p-auge); p-=v*.03*ende; a=smoothstep(22.,10.,d)*smoothstep(1.,3.,d)*(ende>0.?0.:.42); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'uniform vec3 farbe; varying float a; void main(){ gl_FragColor=vec4(farbe,a); }' }));
    this.regen.frustumCulled = false; this.regen.renderOrder = 8; this.regen.visible = false; this.szene.add(this.regen);
  }
  bild(dt, kamera) { if (this.regen.visible) { this.regenU.zeit.value += dt; this.regenU.auge.value.copy(kamera.position); } }
  grafik(g) { this.stufe = g; this.#stufeSetzen(g); }
  #stufeSetzen(g) {
    const L = this.licht;
    L.castShadow = g.schatten > 0; this.weite = g.schattenWeite || 60;
    if (g.schatten) {
      if (L.shadow.mapSize.x !== g.schatten) { L.shadow.mapSize.set(g.schatten, g.schatten); L.shadow.map?.dispose(); L.shadow.map = null; }
      const c = L.shadow.camera; c.left = c.bottom = -this.weite; c.right = c.top = this.weite; c.updateProjectionMatrix();
    }
    this.u.wolken.value = 1;
    this.szene.environment = g.id === 'niedrig' ? null : this.umgebung; this.szene.environmentIntensity = this.aussehen.spiegel;
    this.fuell.intensity = this.aussehen.fuell * (g.id === 'niedrig' ? 1.8 : 1); this.regen.geometry.setDrawRange(0, g.regen * 2);
  }
  /** Schattenbereich mitführen und auf Texel einrasten, damit Schatten nicht flimmern. */
  folgen(mitte, blick, dt) {
    this.u.zeit.value += dt;
    const L = this.licht, w = this.weite, z = (this._z ||= new THREE.Vector3()), t = (2 * w) / (L.shadow.mapSize.x || 1024);
    z.copy(mitte).addScaledVector(blick, w * 0.55);
    const r = (this._r ||= new THREE.Vector3(0, 1, 0).cross(SONNE).normalize()), o = (this._o ||= SONNE.clone().cross(r).normalize());
    const a = Math.round(z.dot(r) / t) * t, b = Math.round(z.dot(o) / t) * t, c = z.dot(SONNE);
    z.set(0, 0, 0).addScaledVector(r, a).addScaledVector(o, b).addScaledVector(SONNE, c);
    L.target.position.copy(z); L.position.copy(z).addScaledVector(SONNE, 260); L.target.updateMatrixWorld();
  }
}

/** Flussband auf Höhe 0. */
export function wasserBauen(flussX) {
  const P = [], I = []; let n = 0;
  for (let z = -900; z <= 900; z += 15, n++) {
    const x = flussX(z); P.push(x - 26, 0, z, x + 26, 0, z);
    if (n) { const q = n * 2; I.push(q - 2, q, q - 1, q - 1, q, q + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const u = { ...LUFT, sonne: { value: SONNE }, zeit: { value: 0 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, uniforms: u, depthWrite: false,
    vertexShader: 'varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
    fragmentShader: `varying vec3 w; uniform vec3 sonne,dunst; uniform float zeit; ${LUFT_GLSL} ${RAUSCH_GLSL}${HIMMEL_GLSL}
      float wl(vec2 p){ return n2(p*.55+vec2(zeit*.25,zeit*.9))+.5*n2(p*1.7+vec2(-zeit*.5,zeit*1.2))+.22*n2(p*4.3+vec2(zeit,zeit*1.7)); }
      void main(){ vec3 v=normalize(w-cameraPosition); float e=.12,l=length(w-cameraPosition);
        float a=wl(w.xz); vec3 n=normalize(vec3((a-wl(w.xz+vec2(e,0.)))*.9,1.*(1.+l*.02),(a-wl(w.xz+vec2(0.,e)))*.9));
        vec3 r=reflect(v,n); r.y=abs(r.y); float f=.04+.96*pow(1.-max(dot(-v,n),0.),5.);
        vec3 c=mix(vec3(.045,.075,.065)*min(1.,unten.g*1.7),himmel(r,sonne)*.9,clamp(f+.12,0.,1.));
        c+=(glut+scheibe*.12)*pow(max(dot(r,sonne),0.),220.)*3.;
        float n0=1.-exp(-pow(l*dichte,2.)); c=mix(c,dunst,n0);
        gl_FragColor=vec4(c,.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 1; m.frustumCulled = false; m.userData.zeit = u.zeit;
  return m;
}
