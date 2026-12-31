import * as THREE from 'three';
const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const depthFn = `uniform sampler2D tD; uniform vec2 px; uniform float near, far, tanF, asp;
float vz(vec2 u){ float d=texture2D(tD,u).x; return near*far/(far-d*(far-near)); }
vec3 vp(vec2 u){ float z=vz(u); return vec3((u*2.-1.)*vec2(asp,1.)*tanF*z,-z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;
const S = (uniforms, fs, defines = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, defines, depthTest: false, depthWrite: false });
const u = v => ({ value: v });

/** depth AO -> depth of field -> bloom -> tone map, grade, ink lines */
export class Post {
  constructor(r, w, h, q) {
    this.r = r; this.w = w; this.h = h; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const rt = (W, H, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, W | 0), Math.max(1, H | 0), { type: THREE.HalfFloatType, ...o });
    this.main = rt(w, h, { samples: q.msaa }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.ao = rt(w / 2, h / 2); this.ao2 = rt(w / 2, h / 2); this.dof = rt(w, h); this.b1 = rt(w / 4, h / 4); this.b2 = rt(w / 4, h / 4); this.b3 = rt(w / 12, h / 12); this.b4 = rt(w / 12, h / 12);
    const D = { tD: u(this.main.depthTexture), px: u(new THREE.Vector2(1 / w, 1 / h)), near: u(.1), far: u(100), tanF: u(1), asp: u(w / h) }; this.D = D;
    this.mAO = S({ ...D, rad: u(.22) }, `${depthFn} uniform float rad; varying vec2 vUv;
      void main(){ vec3 p=vp(vUv); if(-p.z>far*.6){gl_FragColor=vec4(1.);return;}
        vec3 n=normalize(cross(dFdx(p),dFdy(p))); float a=ign(gl_FragCoord.xy)*6.2831, o=0.; float R=rad/(tanF*-p.z)*.5;
        for(int i=0;i<NS;i++){ float f=(float(i)+.5)/float(NS); float t=a+float(i)*2.39996; vec2 uv=vUv+vec2(cos(t)/asp,sin(t))*R*sqrt(f);
          vec3 d=vp(uv)-p; float l=length(d)+1e-5; o+=max(0.,dot(n,d)/l-.12)*smoothstep(rad*2.2,rad*.2,l); }
        gl_FragColor=vec4(vec3(clamp(1.-o*2.3/float(NS),0.,1.)),1.); }`, { NS: q.ao });
    this.mBl = S({ ...D, t: u(null), dir: u(new THREE.Vector2()) }, `${depthFn} uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
      void main(){ float z=vz(vUv), s=0., w=0.; for(int i=-4;i<=4;i++){ vec2 q=vUv+dir*float(i); float k=exp(-float(i*i)/9.)*step(abs(vz(q)-z),.08*z*.6+.03); s+=texture2D(t,q).x*k; w+=k; } gl_FragColor=vec4(vec3(s/max(w,1e-4)),1.); }`);
    this.mDof = S({ ...D, t: u(null), a: u(null), focus: u(5), ap: u(0), aoK: u(1) }, `${depthFn} uniform sampler2D t,a; uniform float focus,ap,aoK; varying vec2 vUv;
      vec3 c(vec2 q){ return texture2D(t,q).rgb*mix(1.,texture2D(a,q).x,aoK); }
      float coc(float z){ return clamp(ap*abs(z-focus)/z,0.,.045); }
      void main(){ float z=vz(vUv), r0=coc(z); vec3 s=c(vUv); float w=1.;
        if(ap>0.){ float a0=ign(gl_FragCoord.xy)*6.2831; for(int i=0;i<ND;i++){ float f=(float(i)+.5)/float(ND), th=a0+float(i)*2.39996; float r=sqrt(f)*.045; vec2 q=vUv+vec2(cos(th)/asp,sin(th))*r;
          r=sqrt(f)*max(r0,.004); vec2 q2=vUv+vec2(cos(th)/asp,sin(th))*r; float z2=vz(q2), rr=coc(z2); float k=(z2>=z-.05)?smoothstep(r*.4,r+.0005,max(rr,r0*.999)):smoothstep(r*.5,r+.0005,rr); vec3 cc=c(q2); k*=1.+1.6*smoothstep(1.,4.,max(cc.r,max(cc.g,cc.b))); s+=cc*k; w+=k;
          float z3=vz(q); if(z3<z-.25){ float r3=coc(z3); float k3=smoothstep(sqrt(f)*.045*.8,sqrt(f)*.045+.0005,r3); s+=c(q)*k3; w+=k3; } } }
        gl_FragColor=vec4(s/w,1.); }`, { ND: q.dof });
    this.mTh = S({ t: u(null), th: u(1) }, `uniform sampler2D t; uniform float th; varying vec2 vUv; void main(){ vec3 c=min(texture2D(t,vUv).rgb,vec3(6.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(th,th+1.2,l),1.); }`);
    this.mG = S({ t: u(null), dir: u(new THREE.Vector2()) }, `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-7;i<=7;i++){ float k=exp(-float(i*i)/18.); s+=texture2D(t,vUv+dir*float(i)).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`);
    this.mF = S({ ...D, t: u(null), b: u(null), c: u(null), exp: u(1), bloom: u(.35), sat: u(1.08), con: u(1.05), tint: u(new THREE.Color(1, 1, 1)), lift: u(new THREE.Color(0, 0, 0)), vig: u(.32), toon: u(0), flash: u(0), fc: u(new THREE.Color(1, 1, 1)), seed: u(0), gray: u(0) },
      `${depthFn} uniform sampler2D t,b,c; uniform float exp,bloom,sat,con,vig,toon,flash,seed,gray; uniform vec3 tint,lift,fc; varying vec2 vUv;
      vec3 aces(vec3 x){ x*=.72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
      vec3 srgb(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c)); }
      void main(){ vec3 x=texture2D(t,vUv).rgb+bloom*(texture2D(b,vUv).rgb+texture2D(c,vUv).rgb*1.2); x=aces(x*exp*tint);
        x=mix(vec3(lum(x)),x,sat); x=mix(x,vec3(lum(x)),gray); x=srgb(clamp(x,0.,1.)); x=clamp((x-.5)*con+.5,0.,1.); x+=lift*(1.-x);
        if(toon>0.){ float l=lum(x); float n=4.; float lf=l*n+.5, fr=fract(lf); float q=(floor(lf)-1.+smoothstep(-.06,.06,fr)+smoothstep(.94,1.06,fr))/n; vec3 y=clamp(x*(q+.06)/(l+.06),0.,1.); y=mix(vec3(lum(y)),y,1.3); x=mix(x,clamp(y,0.,1.),toon*.85);
          vec2 e=px*1.3*(1./(px.y*1280.)); float z=vz(vUv); float s=vz(vUv+vec2(e.x,0.))+vz(vUv-vec2(e.x,0.))+vz(vUv+vec2(0.,e.y))+vz(vUv-vec2(0.,e.y))-4.*z; x*=1.-toon*smoothstep(.012,.05,abs(s)/z*2.2); }
        vec2 d=vUv-.5; x*=1.-vig*smoothstep(.25,.95,length(d*vec2(.9,1.))*1.5); x+=(ign(gl_FragCoord.xy+seed*17.)-.5)*.018; x=mix(x,fc,flash); gl_FragColor=vec4(x,1.); }`);
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  render(scene, cam, o) {
    const { r, w, h, D } = this; D.near.value = cam.near; D.far.value = cam.far; D.tanF.value = Math.tan(cam.fov * Math.PI / 360);
    r.setRenderTarget(this.main); r.clear(); r.render(scene, cam);
    this.mAO.uniforms.rad.value = o.aoR ?? .22; this.pass(this.mAO, this.ao);
    const B = this.mBl.uniforms; B.t.value = this.ao.texture; B.dir.value.set(2 / w, 0); this.pass(this.mBl, this.ao2); B.t.value = this.ao2.texture; B.dir.value.set(0, 2 / h); this.pass(this.mBl, this.ao);
    const F = this.mDof.uniforms; F.t.value = this.main.texture; F.a.value = this.ao.texture; F.focus.value = o.focus; F.ap.value = o.ap ?? 0; F.aoK.value = o.ao ?? .85; this.pass(this.mDof, this.dof);
    this.mTh.uniforms.t.value = this.dof.texture; this.mTh.uniforms.th.value = o.th ?? 1.7; this.pass(this.mTh, this.b1);
    const g = (a, b, W, H) => { const q = this.mG.uniforms; q.t.value = a.texture; q.dir.value.set(1 / W, 0); this.pass(this.mG, b); q.t.value = b.texture; q.dir.value.set(0, 1 / H); this.pass(this.mG, a); };
    g(this.b1, this.b2, w / 4, h / 4); this.mG.uniforms.t.value = this.b1.texture; this.mG.uniforms.dir.value.set(0, 0); this.pass(this.mG, this.b3); g(this.b3, this.b4, w / 12, h / 12);
    const U = this.mF.uniforms; U.t.value = this.dof.texture; U.b.value = this.b1.texture; U.c.value = this.b3.texture;
    const d = { exp: 1, bloom: .16, sat: 1.0, con: 1.06, vig: .3, toon: 0, flash: 0, gray: 0 }; for (const k in d) U[k].value = o[k] ?? d[k];
    U.tint.value.set(o.tint ?? '#fff'); U.lift.value.set(o.lift ?? '#000'); U.fc.value.set(o.fc ?? '#fff'); U.seed.value = o.seed ?? 0; this.pass(this.mF, null);
  }
}
