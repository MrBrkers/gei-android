/* 3B dünya küresi: harici kütüphane yok, doğrudan WebGL2. Yalnızca görüntü değiştiğinde çizer. */
(function () {
  'use strict';
  const D = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const xyz = (lon, lat) => { const c = Math.cos(lat * D); return [c * Math.cos(lon * D), c * Math.sin(lon * D), Math.sin(lat * D)]; };
  const CAM = `uniform vec3 uE,uN,uP;uniform float uA;uniform vec4 uF;uniform vec2 uR;
    vec4 pj(vec3 q,out float vis){float d=dot(q,uP);vis=d*(1.+uA)-1.;float z=(1.+uA)-d;return vec4(dot(q,uE)*uF.x+uF.z*z,dot(q,uN)*uF.y+uF.w*z,0.,z);}`;
  const H = '#version 300 es\nprecision highp float;precision highp int;\n';
  const SH = {
    sphere: [`in vec2 p;out vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}`,
      `in vec2 v;out vec4 o;uniform vec3 uE,uN,uP;uniform float uA;uniform vec4 uF;uniform sampler2D uT,uD;uniform vec4 uB;uniform float uL,uHasD;uniform vec3 cSea,cLand,cGrid,cGlow,cBg;
      void main(){vec2 s=(v-uF.zw)/uF.xy;float k=1.+uA,a=dot(s,s)+1.,c=uA*(2.+uA),ds=k*k-a*c;
        float px=length(fwidth(s));
        if(ds<=0.){float m=k/sqrt(a);float h=sqrt(max(0.,k*k-m*m));/* en yakın geçiş */ float g=exp(-(h-1.)*22.);o=vec4(cBg+cGlow*g*.55,1.);return;}
        float t=c/(k+sqrt(ds));vec3 h=vec3(s*t,k-t),w=h.x*uE+h.y*uN+h.z*uP;
        float lat=asin(clamp(w.z,-1.,1.)),lon=atan(w.y,w.x);vec2 uv=vec2(lon/6.2831853+.5,.5-lat/3.14159265);
        float l=textureLod(uT,uv,uL).r;float sh=.045;
        if(uHasD>.5){vec2 q=(vec2(lon,lat)-uB.xy);q.x-=6.2831853*floor(q.x/6.2831853);q/=uB.zw;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)l=textureLod(uD,vec2(q.x,1.-q.y),0.).r;}
        l=smoothstep(.5-sh*4.,.5+sh*4.,l);
        vec3 n=vec3(h);float lim=clamp(dot(normalize(vec3(-s,1.)),n),0.,1.);
        vec3 col=mix(cSea,cLand,l);col*=.72+.28*smoothstep(0.,.55,lim);
        float st=uA>.9?30.:uA>.28?10.:uA>.08?5.:1.;vec2 gr=vec2(lon,lat)/.017453293/st;vec2 fw=vec2(t*px*1.1/.017453293/st);fw.x/=max(.05,cos(lat));fw/=max(.15,lim);
        vec2 gd=abs(fract(gr-.5)-.5)/fw;float g=1.-min(min(gd.x,gd.y),1.);if(abs(lat)>1.45)g=0.;col=mix(col,cGrid,g*.38);
        col+=cGlow*pow(1.-lim,4.)*.28;o=vec4(col,1.);}`],
    line: [`layout(location=0)in vec2 q;layout(location=1)in vec3 a;layout(location=2)in vec3 b;uniform float uW;out float vv;out float vd;${CAM}
      void main(){float va,vb;vec4 A=pj(a,va),B=pj(b,vb);vv=mix(va,vb,q.x);if(va<-.02&&vb<-.02){gl_Position=vec4(2.,2.,2.,1.);return;}vec2 sa=A.xy/A.w*uR,sb=B.xy/B.w*uR,d=sb-sa;float L=max(length(d),1e-4);d/=L;
        vec2 p=mix(sa,sb,q.x)+(vec2(-d.y,d.x)*q.y+d*(q.x*2.-1.)*.12)*(uW+1.);vd=q.y*(uW+1.);gl_Position=vec4(p/uR,0.,1.);}`,
      `in float vv,vd;out vec4 o;uniform vec4 uC;uniform float uW;void main(){if(vv<0.)discard;float a=clamp(uW+.5-abs(vd)+.5,0.,1.);o=vec4(uC.rgb,1.)*uC.a*a;}`],
    quake: [`layout(location=0)in vec3 a;layout(location=1)in vec4 m;/* yarıçap, renk, biçim, zaman */uniform float uS,uTc,uTr,uAn,uFr;out vec3 col;out float al,shp,rad,ring;uniform vec3 uCol[6];${CAM}
      void main(){float v;vec4 P=pj(a,v);float r=m.x*uS;ring=0.;al=.86;
        if(uTc<1.5){float g=uTc-m.w;if(g<0.||g>uTr){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}float k=1.-g/uTr;al=.12+.8*k*k;float nw=1.-min(g/(uTr*.06),1.);r*=1.+nw*.8;}
        else if(m.w>uFr)ring=1.;
        if(v<0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
        rad=r;shp=m.z;col=uCol[int(m.y)];gl_Position=vec4(P.xy/P.w,0.,1.);gl_PointSize=(ring>.5?r*6.:r*2.)+4.;}`,
      `in vec3 col;in float al,shp,rad,ring;out vec4 o;uniform float uAn;
      void main(){float S=(ring>.5?rad*6.:rad*2.)+4.;vec2 p=(gl_PointCoord-.5)*S;float d;
        if(shp<.5)d=length(p)-rad;else if(shp<1.5)d=(abs(p.x)+abs(p.y))*.7071-rad*.86;else{vec2 q=vec2(abs(p.x),p.y);d=max(dot(q,vec2(.866,-.5)),q.y)-rad*.62;}
        float f=clamp(.5-d,0.,1.),e=clamp(1.6-abs(d+.6),0.,1.)*f;vec3 c=mix(col,vec3(.05,.09,.12),e*.55);float a=f*al;
        if(ring>.5){float R=rad*(1.+uAn*2.),w=clamp(1.5-abs(length(p)-R),0.,1.)*(1.-uAn);c=mix(c,col,step(a,.01));a=max(a,w*.9);}
        if(a<.004)discard;o=vec4(c*a,a);}`],
    vec: [`layout(location=0)in vec2 q;layout(location=1)in vec3 a;layout(location=2)in vec3 d;layout(location=3)in float L;uniform float uW;out vec2 vq;out float vl;${CAM}
      void main(){float v,v2;vec4 P=pj(a,v),Q=pj(normalize(a+d*.002),v2);if(v<0.){gl_Position=vec4(2.,2.,2.,1.);return;}vec2 s=P.xy/P.w*uR,e=Q.xy/Q.w*uR-s;float n=length(e);e/=max(n,1e-5);
        float hd=min(uW*4.5,L*.6),x,y;if(q.x<1.5){x=q.x*(L-hd);y=q.y*uW*.5;}else{x=L-hd+(q.x-2.)*hd;y=q.y*uW*1.7;}
        vq=vec2(x,q.x);vl=L;gl_Position=vec4((s+e*x+vec2(-e.y,e.x)*y)/uR,0.,1.);}`,
      `in vec2 vq;in float vl;out vec4 o;uniform vec4 uC;uniform float uAn,uDash;void main(){float a=uC.a;vec3 c=uC.rgb;if(uDash>.5){if(vq.y<1.5&&fract(vq.x/uDash)>.55)discard;}else{float w=fract(vq.x/max(vl,1.)-uAn);c=mix(c,vec3(1.),smoothstep(.75,1.,w)*.8);a*=.65+.35*smoothstep(.55,1.,w);}o=vec4(c,1.)*a;}`],
    heat: [`layout(location=0)in vec3 a;layout(location=1)in vec4 m;uniform float uS,uTc,uTr;${CAM}
      void main(){float v;vec4 P=pj(a,v);float g=uTc-m.w;if(v<0.||(uTc<1.5&&(g<0.||g>uTr))){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}gl_Position=vec4(P.xy/P.w,0.,1.);gl_PointSize=uS;}`,
      `out vec4 o;uniform float uK;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;o=vec4(uK*pow(1.-r,2.));}`],
    comp: [`in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`,
      `in vec2 v;out vec4 o;uniform sampler2D uT;uniform vec3 c0,c1;void main(){float x=texture(uT,v).r;float a=smoothstep(.02,.5,x);vec3 c=mix(c0,c1,smoothstep(.1,.95,x));o=vec4(c,1.)*a*.8;}`]
  };
  class Globe {
    constructor(cv, ov, theme) {
      this.cv = cv; this.ov = ov; this.cx = ov.getContext('2d'); this.th = theme; this.cam = { lon: 35, lat: 28, alt: 2.4 }; this.off = 0; this.layers = {}; this.vecs = {}; this.time = { c: 2, tr: 1 }; this.fresh = 2; this.dirty = true; this.anim = false; this.overlay = null; this.ptr = new Map(); this.vel = [0, 0]; this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const gl = this.gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error(($en ? 'WebGL2 is not available on this device' : 'Bu cihazda WebGL2 yok'));
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); cv.addEventListener('webglcontextrestored', () => location.reload());
      this.pr = {}; for (const k in SH) this.pr[k] = this.prog(SH[k][0], SH[k][1]);
      this.quad = this.buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); this.seg = this.buf(new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]));
      this.arw = this.buf(new Float32Array([0, -1, 1, -1, 0, 1, 0, 1, 1, -1, 1, 1, 2, -1, 3, 0, 2, 1]));
      this.vaoQ = this.vao([[0, this.quad, 2, 0, 0, 0]]); this.pMax = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
      this.input(); new ResizeObserver(() => this.resize()).observe(cv); this.resize(); this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
    }
    prog(v, f) { const gl = this.gl, p = gl.createProgram();[[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, H + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }); gl.bindAttribLocation(p, 0, v.includes('in vec2 p;') ? 'p' : 'q'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u }; }
    buf(d) { const gl = this.gl, b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; }
    vao(a) { const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v); a.forEach(([l, b, n, st, of, dv]) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, of); if (dv) gl.vertexAttribDivisor(l, dv); }); gl.bindVertexArray(null); return v; }
    resize() { const d = Math.min(3, devicePixelRatio || 1), w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return; this.w = w; this.h = h; this.d = d; for (const c of [this.cv, this.ov]) { c.width = Math.round(w * d); c.height = Math.round(h * d); } this.hfb = null; this.dirty = true; this.moved(); }
    /* --- veri --- */
    setLand(cvs) { this.tLand = this.tex(cvs, true); this.dirty = true; }
    tex(src, mip, old) { const gl = this.gl, t = old || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, src); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mip ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D); return t; }
    setDetail(cvs, box) { this.tDet = this.tex(cvs, false, this.tDet); this.box = box; this.dirty = true; }
    setLines(k, polys, col, w, o) { // polys: [[lon,lat,lon,lat...]...]
      let n = 0; polys.forEach(p => n += p.length / 2 - 1); const a = new Float32Array(n * 6); let i = 0;
      polys.forEach(p => { let q = xyz(p[0], p[1]); for (let j = 2; j < p.length; j += 2) { const r = xyz(p[j], p[j + 1]); a.set(q, i); a.set(r, i + 3); i += 6; q = r; } });
      const b = this.buf(a), old = this.layers[k]; if (old) this.gl.deleteBuffer(old.b);
      this.layers[k] = Object.assign({ b, n, col, w, on: old ? old.on : true, vao: this.vao([[0, this.seg, 2, 0, 0, 0], [1, b, 3, 24, 0, 1], [2, b, 3, 24, 12, 1]]) }, o); this.dirty = true;
    }
    setQuakes(ev, f) { // f(e)->[r,renk,biçim,zaman 0..1]
      const a = new Float32Array(ev.length * 7); ev.forEach((e, i) => { a.set(xyz(e.lon, e.lat), i * 7); a.set(f(e), i * 7 + 3); });
      if (this.qb) this.gl.deleteBuffer(this.qb); this.qb = this.buf(a); this.qn = ev.length; this.qv = this.vao([[0, this.qb, 3, 28, 0, 0], [1, this.qb, 4, 28, 12, 0]]); this.dirty = true;
    }
    setVectors(k, v, col, w, dash) { // v: [lon,lat,doğu,kuzey,px]
      const a = new Float32Array(v.length * 7); v.forEach((e, i) => { const p = xyz(e[0], e[1]), lo = e[0] * D, la = e[1] * D, n = Math.hypot(e[2], e[3]) || 1, x = e[2] / n, y = e[3] / n; a.set([p[0], p[1], p[2], -Math.sin(lo) * x - Math.sin(la) * Math.cos(lo) * y, Math.cos(lo) * x - Math.sin(la) * Math.sin(lo) * y, Math.cos(la) * y, e[4] * this.d], i * 7); });
      const old = this.vecs[k]; if (old) this.gl.deleteBuffer(old.b); const b = this.buf(a); this.vecs[k] = { b, n: v.length, col, w, dash, on: true, vao: this.vao([[0, this.arw, 2, 0, 0, 0], [1, b, 3, 28, 0, 1], [2, b, 3, 28, 12, 1], [3, b, 1, 28, 24, 1]]) }; this.dirty = true;
    }
    /* --- kamera --- */
    frame() { const c = this.cam, lo = c.lon * D, la = c.lat * D, m = Math.min(this.w, this.h * .8), f = 2.35 * m; return { P: xyz(c.lon, c.lat), E: [-Math.sin(lo), Math.cos(lo), 0], N: [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)], k: 1 + c.alt, fx: f / this.w, fy: f / this.h, oy: 2 * this.off / this.h, f }; }
    project(lon, lat) { const F = this.F || (this.F = this.frame()), q = xyz(lon, lat), d = q[0] * F.P[0] + q[1] * F.P[1] + q[2] * F.P[2]; if (d * F.k < 1) return null; const z = F.k - d, x = (q[0] * F.E[0] + q[1] * F.E[1]) * F.fx / z, y = (q[0] * F.N[0] + q[1] * F.N[1] + q[2] * F.N[2]) * F.fy / z + F.oy; return [(x + 1) * this.w / 2, (1 - y) * this.h / 2]; }
    unproject(px, py) { const F = this.F || (this.F = this.frame()), x = (px / this.w * 2 - 1) / F.fx, y = (1 - py / this.h * 2 - F.oy) / F.fy, a = x * x + y * y + 1, c = this.cam.alt * (2 + this.cam.alt), ds = F.k * F.k - a * c; if (ds < 0) return null; const t = c / (F.k + Math.sqrt(ds)), h = [x * t, y * t, F.k - t], w = [0, 1, 2].map(i => h[0] * F.E[i] + h[1] * F.N[i] + h[2] * F.P[i]); return [Math.atan2(w[1], w[0]) / D, Math.asin(clamp(w[2], -1, 1)) / D]; }
    degPerPx() { return this.cam.alt * 2 / this.frame().f / D; }
    pan(dx, dy) { const s = Math.min(this.degPerPx(), .45); this.cam.lon -= dx * s / Math.max(.25, Math.cos(this.cam.lat * D)); this.cam.lat = clamp(this.cam.lat + dy * s, -86, 86); if (this.cam.lon > 180) this.cam.lon -= 360; if (this.cam.lon < -180) this.cam.lon += 360; this.moved(); }
    zoom(f) { this.cam.alt = clamp(this.cam.alt * f, .012, 4); this.moved(); }
    moved() { this.F = null; this.dirty = true; clearTimeout(this.st); this.st = setTimeout(() => this.onSettle && this.onSettle(), 220); }
    flyTo(lon, lat, alt) { const c = this.cam, s = { ...c }, t0 = performance.now(); let dl = ((lon - s.lon + 540) % 360) - 180; const far = Math.min(1, Math.hypot(dl * Math.cos(lat * D), lat - s.lat) / 90), T = this.reduced ? 1 : 650 + 700 * far, hop = Math.max(s.alt, alt, far * 2); this.vel = [0, 0]; const id = this.fly = {}; const go = now => { if (this.fly !== id) return; const u = clamp((now - t0) / T, 0, 1), e = u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2; c.lon = s.lon + dl * e; c.lat = clamp(s.lat + (lat - s.lat) * e, -86, 86); const base = Math.exp(Math.log(s.alt) * (1 - e) + Math.log(alt) * e); c.alt = base + (hop - Math.max(s.alt, alt)) * Math.sin(Math.PI * e); if (c.lon > 180) c.lon -= 360; if (c.lon < -180) c.lon += 360; this.moved(); if (u < 1) requestAnimationFrame(go); else this.fly = null; }; requestAnimationFrame(go); }
    input() {
      const c = this.ov, P = this.ptr; let dist = 0, mv = 0, t0 = 0, lt = 0, lp = null, last = 0; c.style.touchAction = 'none';
      c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch (_) { } P.set(e.pointerId, [e.clientX, e.clientY]); this.fly = null; this.vel = [0, 0]; if (P.size === 1) { mv = 0; t0 = e.timeStamp; } else { mv = 99; const a = [...P.values()]; dist = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); } });
      c.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; o[0] = e.clientX; o[1] = e.clientY; if (P.size === 1) { mv += Math.abs(dx) + Math.abs(dy); if (mv > 7) { this.pan(dx, dy); const dt = Math.max(1, e.timeStamp - last); this.vel = [this.vel[0] * .5 + dx / dt * 8, this.vel[1] * .5 + dy / dt * 8]; } } else if (P.size === 2) { const a = [...P.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (dist > 0 && d > 0) this.zoom(dist / d); dist = d; this.pan(dx / 2, dy / 2); } last = e.timeStamp; });
      const up = e => { if (!P.delete(e.pointerId)) return; if (e.type === 'pointercancel') return; if (P.size === 0) { const b = c.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; if (mv <= 7 && e.timeStamp - t0 < 600) { this.vel = [0, 0]; if (lp && e.timeStamp - lt < 300 && Math.hypot(x - lp[0], y - lp[1]) < 30) { const q = this.unproject(x, y); clearTimeout(this.tp); if (q) this.flyTo(q[0], q[1], clamp(this.cam.alt * .45, .012, 4)); lp = null; } else { lp = [x, y]; lt = e.timeStamp; clearTimeout(this.tp); this.tp = setTimeout(() => this.onTap && this.onTap(x, y, this.unproject(x, y)), 240); } } else if (e.timeStamp - last > 60 || this.reduced) this.vel = [0, 0]; } };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
    }
    /* --- çizim --- */
    loop(now) { requestAnimationFrame(this.loop); if (this.lost || document.hidden) return; if (!this.ptr.size && Math.hypot(this.vel[0], this.vel[1]) > .15) { this.pan(this.vel[0], this.vel[1]); this.vel[0] *= .94; this.vel[1] *= .94; } const an = this.anim && !this.reduced; if (!this.dirty && !(an && now - (this.lf || 0) > 33)) return; this.lf = now; this.dirty = false; this.draw(now); }
    use(k) { const gl = this.gl, q = this.pr[k], F = this.F, u = q.u; gl.useProgram(q.p); if (u.uE) { gl.uniform3fv(u.uE, F.E); gl.uniform3fv(u.uN, F.N); gl.uniform3fv(u.uP, F.P); gl.uniform1f(u.uA, this.cam.alt); gl.uniform4f(u.uF, F.fx, F.fy, 0, F.oy); } if (u.uR) gl.uniform2f(u.uR, this.cv.width / 2, this.cv.height / 2); return u; }
    draw(now) {
      const gl = this.gl, T = this.th, d = this.d; this.F = this.F || this.frame(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.cv.width, this.cv.height); gl.disable(gl.BLEND);
      let u = this.use('sphere'); for (const k of ['cSea', 'cLand', 'cGrid', 'cGlow', 'cBg']) gl.uniform3fv(u[k], T[k]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tLand || null); gl.uniform1i(u.uT, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tDet || this.tLand || null); gl.uniform1i(u.uD, 1); gl.uniform1f(u.uHasD, this.box ? 1 : 0); if (this.box) gl.uniform4f(u.uB, this.box[0] * D, this.box[1] * D, (this.box[2] - this.box[0]) * D, (this.box[3] - this.box[1]) * D);
      gl.uniform1f(u.uL, clamp(Math.log2(this.degPerPx() / d * 4096 / 360), 0, 4)); gl.bindVertexArray(this.vaoQ); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (this.heatOn && this.qn) this.heat();
      u = this.use('line'); const z = clamp(1.25 - Math.log10(this.cam.alt) * .55, 1, 2.1);
      for (const k in this.layers) { const l = this.layers[k]; if (!l.on || (l.maxAlt && this.cam.alt > l.maxAlt)) continue; gl.uniform4fv(u.uC, k === 'faults' ? [l.col[0], l.col[1], l.col[2], l.col[3] * clamp(1.18 - this.cam.alt * .62, .3, 1)] : k === 'plates' ? [l.col[0], l.col[1], l.col[2], l.col[3] * clamp(1.15 - this.cam.alt * .3, .55, 1)] : l.col); gl.uniform1f(u.uW, l.w * d * z / 2); gl.bindVertexArray(l.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.n); }
      const vk = Object.keys(this.vecs).filter(k => this.vecs[k].on && this.vecs[k].n); if (vk.length) { u = this.use('vec'); gl.uniform1f(u.uAn, this.reduced ? 0 : now / 1800 % 1); vk.forEach(k => { const v = this.vecs[k]; gl.uniform4fv(u.uC, v.col); gl.uniform1f(u.uW, v.w * d); gl.uniform1f(u.uDash, v.dash ? v.dash * d : 0); gl.bindVertexArray(v.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 9, v.n); }); }
      if (this.qn && !this.hideQuakes) { u = this.use('quake'); gl.uniform1f(u.uS, d * clamp(1.05 - Math.log10(this.cam.alt) * .3, .85, 1.7)); gl.uniform1f(u.uTc, this.time.c); gl.uniform1f(u.uTr, this.time.tr); gl.uniform1f(u.uFr, this.fresh); gl.uniform1f(u.uAn, this.reduced ? .4 : now / 1900 % 1); gl.uniform3fv(u.uCol, T.mag.flat()); gl.bindVertexArray(this.qv); gl.drawArrays(gl.POINTS, 0, this.qn); }
      gl.bindVertexArray(null); const c = this.cx; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, this.w, this.h); if (this.overlay) this.overlay(c, this);
    }
    heat() {
      const gl = this.gl, w = this.cv.width >> 2, h = this.cv.height >> 2; if (!this.hfb) { this.ht = this.ht || gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.ht); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);[gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));[gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); this.hfb = this.hfo || (this.hfo = gl.createFramebuffer()); gl.bindFramebuffer(gl.FRAMEBUFFER, this.hfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.ht, 0); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.hfb); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE);
      const px = clamp(3.2 / this.degPerPx(), 26, 130); let u = this.use('heat'); gl.uniform1f(u.uS, Math.min(this.pMax, px * this.d / 4)); gl.uniform1f(u.uK, clamp(2.6 / Math.pow(this.qn, .42), .02, .3)); gl.uniform1f(u.uTc, this.time.c); gl.uniform1f(u.uTr, this.time.tr); gl.bindVertexArray(this.qv); gl.drawArrays(gl.POINTS, 0, this.qn);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.cv.width, this.cv.height); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); u = this.use('comp'); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.ht); gl.uniform1i(u.uT, 0); gl.uniform3fv(u.c0, this.th.heat[0]); gl.uniform3fv(u.c1, this.th.heat[1]); gl.bindVertexArray(this.vaoQ); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  /* sıkıştırılmış çoklu çizgi çözücü */
  Globe.decode = function (g) { const s = atob(g.b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); let i = 0; const vi = () => { let x = 0, m = 1, b; do { b = a[i++]; x += (b & 127) * m; m *= 128; } while (b > 127); return x % 2 ? -(x + 1) / 2 : x / 2; }; const out = []; for (let k = 0; k < g.n; k++) { const n = vi(), p = new Float32Array(n * 2); let x = 0, y = 0; for (let j = 0; j < n; j++) { x += vi(); y += vi(); p[j * 2] = x / 1000; p[j * 2 + 1] = y / 1000; } out.push(p); } return out; };
  Globe.xyz = xyz; window.GEIGlobe = Globe;
})();
