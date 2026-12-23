// Abendhimmel, Sonne, Umgebungslicht und Wasser.
import * as THREE from '../../lib/three.module.min.js';

export const SONNE = new THREE.Vector3(0.42, 0.33, 0.85).normalize();
export const DUNST = new THREE.Color(0.66, 0.475, 0.36);

const RAUSCH_GLSL = `
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float f2(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.07+vec2(3.1,1.7); a*=.5; } return s; }`;

const HIMMEL_GLSL = `
vec3 himmel(vec3 d, vec3 sonne){
  float h=max(d.y,0.), s=max(dot(d,sonne),0.);
  vec3 oben=vec3(.13,.19,.34), mitte=vec3(.52,.42,.46), unten=vec3(.98,.60,.34);
  vec3 c=mix(unten,mitte,smoothstep(0.,.2,h)); c=mix(c,oben,smoothstep(.1,.62,h));
  float seite=.5+.5*dot(normalize(d.xz+1e-5),normalize(sonne.xz));
  c=mix(c*vec3(.62,.70,.95),c,smoothstep(0.,.9,seite)+.25*h);
  c+=vec3(1.,.5,.18)*pow(s,7.)*.34+vec3(1.,.66,.32)*pow(s,60.)*.7;
  return c;
}`;

export class Himmel {
  constructor(renderer, szene) {
    this.szene = szene;
    const u = (this.u = { sonne: { value: SONNE }, zeit: { value: 0 }, wolken: { value: 1 }, dunst: { value: DUNST } });
    this.kuppel = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: u,
      vertexShader: 'varying vec3 r; void main(){ r=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 r; uniform vec3 sonne,dunst; uniform float zeit,wolken; ${RAUSCH_GLSL}${HIMMEL_GLSL}
        void main(){ vec3 d=normalize(r); vec3 c=himmel(d,sonne);
          float s=max(dot(d,sonne),0.); c+=vec3(1.,.82,.55)*(smoothstep(.99945,.9997,s)*4.+pow(s,900.)*1.2);
          if(wolken>.5 && d.y>.015){
            vec2 p=d.xz/(d.y+.12)*1.15+zeit*.003;
            float a=f2(p*vec2(1.,1.7)), b=f2(p*vec2(1.,1.7)+sonne.xz*.16);
            float m=smoothstep(.47,.75,a)*smoothstep(.015,.16,d.y);
            float rand=clamp((a-b)*4.+.45,0.,1.);
            vec3 w=mix(vec3(.30,.27,.36),vec3(1.12,.62,.36),rand); w+=vec3(1.,.6,.3)*pow(s,10.)*.5;
            c=mix(c,w,m*.8);
          }
          c=mix(c,dunst*1.12,smoothstep(.09,-.02,d.y)*.75);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.kuppel.frustumCulled = false; this.kuppel.renderOrder = -10; szene.add(this.kuppel);

    szene.fog = new THREE.FogExp2(DUNST, 0.00165);
    this.licht = new THREE.DirectionalLight(0xffb478, 3.9); this.licht.position.copy(SONNE).multiplyScalar(200);
    this.fuell = new THREE.HemisphereLight(0x93a4cf, 0x6a4c34, 1.05);
    szene.add(this.licht, this.licht.target, this.fuell);
    const L = this.licht.shadow; L.bias = -0.0004; L.normalBias = 0.055; L.camera.near = 1; L.camera.far = 520;

    // Spiegelungen auf Metall: Himmel einmalig in eine Umgebungskarte rechnen
    const pm = new THREE.PMREMGenerator(renderer), s2 = new THREE.Scene(), k2 = this.kuppel.clone(); s2.add(k2);
    const boden = new THREE.Mesh(new THREE.CircleGeometry(50, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a3d24 })); boden.position.y = -3; s2.add(boden);
    this.umgebung = pm.fromScene(s2, 0.03, 0.1, 100).texture; pm.dispose();
  }
  grafik(g) {
    const L = this.licht;
    L.castShadow = g.schatten > 0; this.weite = g.schattenWeite || 60;
    if (g.schatten) {
      if (L.shadow.mapSize.x !== g.schatten) { L.shadow.mapSize.set(g.schatten, g.schatten); L.shadow.map?.dispose(); L.shadow.map = null; }
      const c = L.shadow.camera; c.left = c.bottom = -this.weite; c.right = c.top = this.weite; c.updateProjectionMatrix();
    }
    this.u.wolken.value = 1;
    this.szene.environment = g.id === 'niedrig' ? null : this.umgebung; this.szene.environmentIntensity = 0.55;
    this.fuell.intensity = g.id === 'niedrig' ? 1.9 : 1.05;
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
  const u = { sonne: { value: SONNE }, zeit: { value: 0 }, dunst: { value: DUNST } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, uniforms: u, depthWrite: false,
    vertexShader: 'varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
    fragmentShader: `varying vec3 w; uniform vec3 sonne,dunst; uniform float zeit; ${RAUSCH_GLSL}${HIMMEL_GLSL}
      float wl(vec2 p){ return n2(p*.55+vec2(zeit*.25,zeit*.9))+.5*n2(p*1.7+vec2(-zeit*.5,zeit*1.2))+.22*n2(p*4.3+vec2(zeit,zeit*1.7)); }
      void main(){ vec3 v=normalize(w-cameraPosition); float e=.12,l=length(w-cameraPosition);
        float a=wl(w.xz); vec3 n=normalize(vec3((a-wl(w.xz+vec2(e,0.)))*.9,1.*(1.+l*.02),(a-wl(w.xz+vec2(0.,e)))*.9));
        vec3 r=reflect(v,n); r.y=abs(r.y); float f=.04+.96*pow(1.-max(dot(-v,n),0.),5.);
        vec3 c=mix(vec3(.045,.075,.065),himmel(r,sonne)*.9,clamp(f+.12,0.,1.));
        c+=vec3(1.,.62,.3)*pow(max(dot(r,sonne),0.),220.)*3.;
        float n0=1.-exp(-pow(l*.00165,2.)); c=mix(c,dunst,n0);
        gl_FragColor=vec4(c,.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 1; m.frustumCulled = false; m.userData.zeit = u.zeit;
  return m;
}
