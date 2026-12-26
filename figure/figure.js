/* Фигурата на началния екран: 3D тяло над морския хоризонт.
   Изгревът показва колко от деня е изпълнено, светещите мускули са тренираните.
   Моделът е от MakeHuman (CC0), мускулите са моделирани отделно за PRIME PHYSIQUE. */
(function () {
  'use strict';
  const GROUPS = ['', 'Chest', 'Back', 'Shoulders', 'Rear Delts', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core'];
  // точки за надписите: x, y, z върху лявата половина
  const ANCHORS = {
    Chest: [1.0, 5.45, 1.58], Shoulders: [2.6, 5.7, .85], Biceps: [2.65, 4.5, .81], Core: [.35, 3.4, 1.31], Quads: [1.35, -.6, 1.37],
    Back: [1.35, 4.2, -.84], 'Rear Delts': [2.6, 5.7, -.55], Triceps: [2.75, 4.6, -.61], Glutes: [.85, 1.2, -.98], Hamstrings: [1.1, -1, -.51], Calves: [1.35, -4.1, -.85]
  };
  const SOLE = -8.2, TOP = 9.32, PIVOT = .3, DIST = 62, EYE = -3.1;

  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv;
  uniform vec3 uLo, uHi; uniform float uSide, uYaw, uFlip; uniform vec4 uCam; uniform vec2 uRes;
  out vec2 vUv; out vec3 vP; out float vY;
  void main(){
    vec3 p = mix(uLo, uHi, aPos); p.x *= uSide; vY = p.y; p.z -= ${PIVOT.toFixed(2)};
    float c = cos(uYaw), s = sin(uYaw); vec3 q = vec3(c*p.x + s*p.z, p.y, c*p.z - s*p.x);
    if (uFlip > .5) q.y = 2.*(${SOLE.toFixed(2)}) - q.y;
    vP = q; vUv = aUv; float w = (uCam.z - q.z)/uCam.z;
    gl_Position = vec4(q.x*uCam.x*2./uRes.x, (q.y - uCam.w)*uCam.x*2./uRes.y + (1. - 2.*uCam.y/uRes.y)*w, -q.z/8.*w, w);
  }`;

  const SKY = `
  uniform float uDay, uTime; uniform vec2 uSun;
  float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  vec3 L(vec3 c){ return pow(c, vec3(2.2)); }
  vec3 tri(vec3 a, vec3 b, vec3 c, float t){ return t < .5 ? mix(a, b, t*2.) : mix(b, c, t*2. - 1.); }
  // h: настрани, v: над хоризонта, в единици на фигурата
  vec3 sky(float h, float v, float soft){
    float d = uDay;
    vec3 top = tri(L(vec3(.020,.055,.085)), L(vec3(.028,.085,.130)), L(vec3(.055,.195,.270)), d);
    vec3 mid = tri(L(vec3(.045,.130,.180)), L(vec3(.115,.190,.265)), L(vec3(.215,.395,.470)), d);
    vec3 hor = tri(L(vec3(.110,.270,.320)), L(vec3(.880,.370,.265)), L(vec3(1.00,.690,.400)), d);
    float side = exp(-h*h/90.);
    vec3 c = mix(mid, top, smoothstep(3., 15., v));
    c = mix(c, hor, exp(-max(v,0.)/(1.1 + 1.7*d))*mix(.30, .92, side));
    c = mix(c, L(vec3(.960,.600,.480)), .50*d*d*exp(-pow((v - 2.6)/3.1, 2.))*mix(.55, 1., side));
    vec2 q = vec2(h, v) - uSun; float r = length(q);
    vec3 warm = mix(vec3(1.,.36,.20), vec3(1.,.62,.30), d);
    c = mix(c, warm*vec3(.95,.86,.80), (.40*exp(-max(r - 2.8, 0.)/1.15) + .10*exp(-max(r - 2.8, 0.)/3.6))*smoothstep(-3., 1.2, uSun.y));
    float disc = 1. - smoothstep(3.05 - soft, 3.05 + soft, r);
    vec3 dc = mix(vec3(.90,.20,.085), vec3(1.,.66,.30), clamp((q.y + 3.)/6.*.6 + d*.5 - .1, 0., 1.));
    c = mix(c, dc, disc*step(0., v));
    // тънки пластове мъгла през слънцето
    float band = smoothstep(.52,.78, noise(vec2(h*.10 + uTime*.012, v*1.35)))*exp(-max(v,0.)/3.2);
    c = mix(c, hor*.55, band*.5);
    return c;
  }`;

  const FS_BG = `#version 300 es
  precision highp float; out vec4 o; uniform vec4 uCam; uniform vec2 uRes; uniform sampler2D uRefl; uniform vec3 uPage; ${SKY}
  void main(){
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    float h = (px.x - uRes.x*.5)/uCam.x, v = (uCam.y - px.y)/uCam.x; vec3 c;
    if (v >= 0.) {
      c = sky(h, v, .05);
      vec2 g = floor(vec2(h, v)*2.6); float s = hash(g); vec2 f = fract(vec2(h, v)*2.6) - .5;
      c += vec3(.7,.85,.9)*step(.972, s)*(1. - smoothstep(.0, .09, length(f - (vec2(hash(g+3.), hash(g+7.)) - .5)*.6)))*(1. - smoothstep(.05,.45,uDay))*smoothstep(4., 9., v)*(.4 + .6*hash(g+1.));
    } else {
      float w = -v, dist = 5.1/max(w, .02);                 // 1 при фигурата
      vec2 p = vec2(h*dist, dist*9.);
      float t = uTime;
      float n1 = noise(vec2(p.x*.55 + t*.05, p.y*1.1 - t*.42)) - .5, n2 = noise(vec2(p.x*1.7 - t*.08, p.y*2.9 + t*.62)) - .5, n3 = noise(vec2(p.x*4.6 + t*.1, p.y*7.1 - t*.9)) - .5;
      float amp = smoothstep(0., 2.2, w);
      float n4 = noise(vec2(p.x*11. - t*.2, p.y*17. + t*1.3)) - .5, far = 1./(1. + w*.42);
      vec2 d = vec2(n1*1.2*far + n2*1.1*far + n3*.8 + n4*.5, n1*1.1*far + n2*1.6*far + n3*1.5 + n4*1.1)*amp;
      vec3 rs = sky(h + d.x*2.2, max(w*1.05 + d.y*3.2, .02), .35 + w*.32);
      float fr = mix(.82, .20, smoothstep(0., 6.5, w));
      vec3 deep = mix(L(vec3(.030,.095,.130)), L(vec3(.050,.150,.190)), uDay);
      c = mix(deep, rs*vec3(.82,.90,.95), fr);
      vec2 uv = vec2(gl_FragCoord.x, gl_FragCoord.y)/uRes; uv += vec2(d.x*.020, d.y*.012)*smoothstep(4.9, 7.5, w);
      vec4 r = texture(uRefl, uv); c = mix(c, r.rgb, r.a*mix(.78, .18, smoothstep(5., 11., w)));
      float rip = abs(length(vec2(h*.42, (w - 5.1)*1.7)) - .95 - .12*sin(t*.7)); c += vec3(.35,.5,.52)*.035*exp(-rip*rip*60.);
      c = mix(c, uPage, smoothstep(6.8, 11.5, w));
    }
    c = c/(1. + max(c - .82, 0.)*.55);
    o = vec4(pow(c, vec3(1./2.2)) + (hash(gl_FragCoord.xy) - .5)/255., 1.);
  }`;

  const LIT = `
  uniform sampler2D uNor, uLit; uniform highp sampler2D uId; uniform float uGlow[12], uMark[12]; uniform float uSide, uYaw;
  in vec2 vUv; in vec3 vP; in float vY;
  vec3 nrm(){ vec3 n = texture(uNor, vUv).xyz*2. - 1.; n.x *= uSide; n = normalize(n); float c = cos(uYaw), s = sin(uYaw); return vec3(c*n.x + s*n.z, n.y, c*n.z - s*n.x); }
  vec3 ember(float h, float g){ // тъмен жар, корал, злато
    float k = clamp(h*(.52 + .50*g), 0., 1.1);
    vec3 c = mix(vec3(.10,.008,.004), vec3(.72,.070,.022), smoothstep(.0,.42,k)); c = mix(c, vec3(1.02,.25,.050), smoothstep(.36,.70,k)); return mix(c, vec3(1.15,.62,.20), smoothstep(.70,1.02,k)); }`;

  const FS_BODY = `#version 300 es
  precision highp float; precision highp int; out vec4 o; uniform float uFlip; uniform float uFade; ${SKY} ${LIT}
  vec3 studio(vec3 d, vec3 sunC){ // меки светлини около фигурата
    float y = d.y; vec3 c = mix(vec3(.030,.070,.085), vec3(.110,.200,.235), smoothstep(-.5,.7,y));
    c += vec3(.92,1.02,1.06)*2.6*smoothstep(.58,1.0, dot(d, normalize(vec3(-.55,.62,.62))));
    c += vec3(.50,.66,.72)*1.0*smoothstep(.60,1.0, dot(d, normalize(vec3(.85,.18,.50))));
    c += vec3(.55,.70,.74)*.30*smoothstep(.10,.0,abs(y - .02))*smoothstep(-.2,.6,d.z);
    c += sunC*3.4*smoothstep(.30,.96, dot(d, normalize(vec3(.0,.12,-1.))));
    c += sunC*.55*smoothstep(.72,1., dot(d, normalize(vec3(-.95,.10,-.25)))) + sunC*.55*smoothstep(.72,1., dot(d, normalize(vec3(.95,.10,-.25))));
    return c; }
  void main(){
    vec3 n = nrm(); vec3 l = texture(uLit, vUv).rgb; int id = int(texture(uId, vUv).r*255./20. + .5);
    if (uFlip > .5) n.y = -n.y;
    vec3 v = normalize(vec3(-vP.x, ${EYE.toFixed(2)} - vP.y, uDIST - vP.z)); float nv = clamp(dot(n, v), 0., 1.);
    float ao = l.r*l.r; vec3 r = reflect(-v, n);
    vec3 sunC = mix(vec3(.10,.26,.32), mix(vec3(1.,.34,.18), vec3(1.,.60,.30), uDay), smoothstep(.02,.35,uDay))*(.45 + .75*uDay);
    float g = uGlow[id], h = l.g;
    vec3 metal = mix(vec3(.060,.076,.086), vec3(.120,.142,.154), smoothstep(-8.,9.,vY));
    vec3 fres = metal + (1. - metal)*pow(1. - nv, 4.5)*.85;
    vec3 c = studio(r, sunC)*fres*mix(.10, 1., ao);
    float key = max(dot(n, normalize(vec3(-.50,.66,.56))), 0.), fill = max(dot(n, normalize(vec3(.78,.12,.60))), 0.);
    c += vec3(.030,.040,.046)*(key*1.6 + fill*.45 + .30*(n.y*.5 + .5))*ao;
    float rim = pow(1. - nv, 2.6)*smoothstep(-.25,.7, dot(n, vec3(0.,.15,-1.)) + .75); c += sunC*rim*.80*(.4 + .6*l.r);
    float m = uMark[id]*l.b; c += vec3(.30,.44,.47)*m*(.35 + 1.1*pow(1. - nv, 1.5))*(.5 + .5*l.r);
    c = mix(c, vec3(dot(c, vec3(.3,.5,.2)))*vec3(.62,.30,.26), smoothstep(0.,.40,g)*l.b*.85);
    c += ember(h, g)*smoothstep(0.,.10,h)*g;
    c = c/(1. + max(max(c.r, max(c.g, c.b)) - .85, 0.)*.45);
    float a = uFlip > .5 ? uFade*(1. - smoothstep(-8.2, 1.5, vY)*.75) : 1.;
    o = vec4(uFlip > .5 ? c*.8 : pow(c, vec3(1./2.2)), a);
  }`.replace(/uDIST/g, DIST.toFixed(1));

  const FS_GLOW = `#version 300 es
  precision highp float; precision highp int; out vec4 o; ${LIT}
  void main(){ vec3 l = texture(uLit, vUv).rgb; int id = int(texture(uId, vUv).r*255./20. + .5); float g = uGlow[id]; o = vec4(ember(l.g, g)*g*smoothstep(.05,.5,l.g), 1.); }`;
  const VS_Q = `#version 300 es
  layout(location=0) in vec2 a; out vec2 u; void main(){ u = a*.5 + .5; gl_Position = vec4(a, 0., 1.); }`;
  const FS_BLUR = `#version 300 es
  precision highp float; in vec2 u; out vec4 o; uniform sampler2D uT; uniform vec2 uDir;
  void main(){ vec3 c = texture(uT, u).rgb*.1633; float w[6] = float[](.1531,.1225,.0835,.0489,.0243,.0100); for (int i = 0; i < 6; i++) { vec2 d = uDir*(float(i) + 1.); c += (texture(uT, u + d).rgb + texture(uT, u - d).rgb)*w[i]; } o = vec4(c, 1.); }`;
  const FS_ADD = `#version 300 es
  precision highp float; in vec2 u; out vec4 o; uniform sampler2D uT, uT2; void main(){ vec3 c = texture(uT, u).rgb*.20 + texture(uT2, u).rgb*.34; o = vec4(c, 0.); }`;

  function compile(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  // през fetch и blob, за да е сигурно, че WebGL има право да чете пикселите
  const picture = async src => {
    const r = await fetch(src); if (!r.ok) throw new Error(src); const b = await r.blob();
    try { return await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch (e) { return createImageBitmap(b); }
  };

  /** canvas, base: папка с файловете, onFrame(project): за надписите */
  window.PrimeFigure = async function (canvas, base, onFrame) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('no webgl2');
    const [buf, nor, lit, ids] = await Promise.all([
      fetch(base + 'body.json').then(r => { if (!r.ok) throw new Error('body'); return r.json(); }).then(j => Uint8Array.from(atob(j.data), c => c.charCodeAt(0)).buffer), picture(base + 'body-normal.jpg'), picture(base + 'body-light.jpg'), picture(base + 'body-id.png')]);
    const [nv, nt] = new Uint32Array(buf, 0, 2), box = new Float32Array(buf, 8, 6), at = 32;
    const body = compile(gl, VS, FS_BODY), glow = compile(gl, VS, FS_GLOW), bg = compile(gl, VS_Q, FS_BG), blur = compile(gl, VS_Q, FS_BLUR), add = compile(gl, VS_Q, FS_ADD);

    const mesh = gl.createVertexArray(); gl.bindVertexArray(mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, at, nv * 10), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 6, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, 4, nv * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(buf, at + nv * 10, nt * 6), gl.STATIC_DRAW);
    const quad = gl.createVertexArray(); gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    function tex(img, nearest) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (nearest) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
      else { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
      return t;
    }
    const tNor = tex(nor), tLit = tex(lit), tId = tex(ids, true);
    function target(w, h, depth) {
      const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      let d = null; if (depth) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { t, f, w, h, d };
    }
    const drop = r => { if (r) { gl.deleteTexture(r.t); gl.deleteFramebuffer(r.f); if (r.d) gl.deleteRenderbuffer(r.d); } };

    // състояние: стойностите се движат плавно към целта
    const st = { yaw: 0, vel: 0, goal: 0, drag: false, day: 0, dayTo: 0, glow: new Float32Array(12), to: new Float32Array(12), mark: new Float32Array(12), markTo: new Float32Array(12), t: 0, page: [.00026, .0041, .0084] };
    let W = 0, H = 0, dpr = 1, quality = 1, fast = 1, slow = 0, S = 20, horizon = 0, refl, b0, b1, b2, b3, layout = { feet: 520, height: 400 };
    function size() {
      const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return false;
      dpr = Math.min(window.devicePixelRatio || 1, 2.25)*quality; const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (pw !== canvas.width || ph !== canvas.height || !refl) {
        canvas.width = pw; canvas.height = ph; [refl, b0, b1, b2, b3].forEach(drop);
        refl = target(pw >> 1, ph >> 1, true); const q = 4; b0 = target(Math.round(pw / q), Math.round(ph / q), true); b1 = target(b0.w, b0.h); b2 = target(b0.w >> 1, b0.h >> 1); b3 = target(b0.w >> 1, b0.h >> 1);
      }
      W = w; H = h; S = layout.height / (TOP - SOLE); horizon = layout.feet - (EYE - SOLE) * S; return true;
    }
    const sunY = () => -3.4 + 10.6 * st.day;
    function cam(u, pw, ph) { const k = pw / W; gl.uniform4f(u.uCam, S * k, horizon * k, DIST, EYE); gl.uniform2f(u.uRes, pw, ph); }
    function sky(u) { gl.uniform1f(u.uDay, st.day); gl.uniform1f(u.uTime, st.t); gl.uniform2f(u.uSun, 0, sunY()); }
    function bindTex(u, name, t, unit) { if (!u[name]) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[name], unit); }
    function drawBody(pr, pw, ph, flip) {
      const u = pr.u; gl.useProgram(pr.p); cam(u, pw, ph); sky(u); gl.uniform3f(u.uLo, box[0], box[1], box[2]); gl.uniform3f(u.uHi, box[3], box[4], box[5]);
      gl.uniform1f(u.uYaw, st.yaw); gl.uniform1f(u.uFlip, flip ? 1 : 0); gl.uniform1f(u.uFade, 1); gl.uniform1fv(u.uGlow, st.glow); if (u.uMark) gl.uniform1fv(u.uMark, st.mark);
      bindTex(u, 'uNor', tNor, 0); bindTex(u, 'uLit', tLit, 1); bindTex(u, 'uId', tId, 2); gl.bindVertexArray(mesh); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
      for (const s of [1, -1]) { gl.uniform1f(u.uSide, s); gl.frontFace((s > 0) !== !!flip ? gl.CCW : gl.CW); gl.drawElements(gl.TRIANGLES, nt * 3, gl.UNSIGNED_SHORT, 0); }
      gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);
    }
    function pass(dst, src, dx, dy) { gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h); gl.useProgram(blur.p); bindTex(blur.u, 'uT', src.t, 0); gl.uniform2f(blur.u.uDir, dx / dst.w, dy / dst.h); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    function render() {
      if (!size()) return; const pw = canvas.width, ph = canvas.height; gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, refl.f); gl.viewport(0, 0, refl.w, refl.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawBody(body, refl.w, refl.h, true);
      const hot = st.glow.some(g => g > .01);
      if (hot) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, b0.f); gl.viewport(0, 0, b0.w, b0.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawBody(glow, b0.w, b0.h, false);
        pass(b1, b0, 1.1, 0); pass(b0, b1, 0, 1.1); pass(b2, b0, 1.9, 0); pass(b3, b2, 0, 1.9);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, pw, ph); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(bg.p); cam(bg.u, pw, ph); sky(bg.u); gl.uniform3fv(bg.u.uPage, st.page); bindTex(bg.u, 'uRefl', refl.t, 0); gl.bindVertexArray(quad); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLES, 0, 3);
      drawBody(body, pw, ph, false);
      if (hot) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(add.p); bindTex(add.u, 'uT', b0.t, 0); bindTex(add.u, 'uT2', b3.t, 1); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); }
      if (onFrame) onFrame(api);
    }
    /** екранна позиция на точка върху тялото, front: гледа ли към нас */
    function project(name, side) {
      const a = ANCHORS[name]; if (!a) return null; const x = a[0] * side, z = a[2] - PIVOT, c = Math.cos(st.yaw), s = Math.sin(st.yaw), X = c * x + s * z, Z = c * z - s * x, w = (DIST - Z) / DIST;
      return { x: W / 2 + X * S / w, y: horizon - (a[1] - EYE) * S / w, front: Math.cos(st.yaw) * Math.sign(a[2]) };
    }
    function pick(px, py) { // коя група е под пръста
      if (!b0) return ''; const w = b0.w, h = b0.h;
      gl.bindFramebuffer(gl.FRAMEBUFFER, b0.f); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!pick.pr) pick.pr = compile(gl, VS, `#version 300 es
        precision highp float; out vec4 o; in vec2 vUv; in vec3 vP; in float vY; uniform highp sampler2D uId; void main(){ o = vec4(texture(uId, vUv).r, 1., 0., 1.); }`);
      drawBody(pick.pr, w, h, false); const cx = Math.round(px / W * w), cy = Math.round((1 - py / H) * h), R = 3, d = new Uint8Array((2 * R + 1) ** 2 * 4);
      gl.readPixels(cx - R, cy - R, 2 * R + 1, 2 * R + 1, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const n = {}; let best = 0, body_ = false; for (let i = 0; i < d.length; i += 4) { if (d[i + 1]) body_ = true; const k = Math.round(d[i] / 20); if (k && d[i + 1]) { n[k] = (n[k] || 0) + 1; if (n[k] > (n[best] || 0)) best = k; } }
      return best ? GROUPS[best] : body_ ? 'body' : '';
    }
    let raf = 0, last = 0, awake = 0; const calm = matchMedia('(prefers-reduced-motion: reduce)');
    function step(now) {
      raf = 0; const raw = last ? now - last : 0, dt = Math.min(raw / 1000, .05);
      // по-слаб телефон: по-малко пиксели, същата плавност
      if (raw > 34 && raw < 400) { if (++slow > 20 && fast > .7) { fast *= .8; slow = 0; } } else if (raw) slow = Math.max(0, slow - 1);
      last = now; let moving = st.drag;
      const ease = (a, b, k) => { const d = b - a; return Math.abs(d) < .0015 ? b : a + d * (1 - Math.exp(-dt * k)); };
      if (!st.drag) { const d = st.goal - st.yaw; st.vel += (d * 46 - st.vel * 12.5) * dt; st.yaw += st.vel * dt; if (Math.abs(d) < .0008 && Math.abs(st.vel) < .004) { st.yaw = st.goal; st.vel = 0; } else moving = true; }
      const d0 = st.day; st.day = ease(st.day, st.dayTo, 1.9); if (st.day !== d0) moving = true;
      for (let i = 0; i < 12; i++) { const g = st.glow[i], m = st.mark[i]; st.glow[i] = ease(g, st.to[i], 2.6); st.mark[i] = ease(m, st.markTo[i], 9); if (st.glow[i] !== g || st.mark[i] !== m) moving = true; }
      if (!calm.matches) st.t += dt; quality = fast; render();
      // водата се движи още малко след последното действие, после екранът почива
      if (moving) awake = now + 9000; if ((moving || now < awake && !calm.matches) && !document.hidden && canvas.offsetParent) wake(); else if (fast < 1 && canvas.offsetParent) { quality = 1; render(); }   // спре ли, последният кадър е с пълна острота
    }
    function wake() { if (!raf) raf = requestAnimationFrame(step); }
    const api = {
      groups: GROUPS.slice(1), project, pick, state: st, get width() { return W; }, get height() { return H; },
      set({ day, glow, instant }) {
        if (day != null) st.dayTo = Math.max(0, Math.min(1, day)); if (glow) GROUPS.forEach((g, i) => { st.to[i] = i ? Math.max(0, Math.min(1, glow[g] || 0)) : 0; });
        if (instant || calm.matches) { st.day = st.dayTo; st.glow.set(st.to); } last = 0; awake = performance.now() + 9000; wake();
      },
      mark(name) { GROUPS.forEach((g, i) => { st.markTo[i] = i && g === name ? 1 : 0; }); last = 0; wake(); },
      turn(rad, snap) { st.goal = rad; if (snap || calm.matches) { st.yaw = rad; st.vel = 0; } last = 0; wake(); },
      dragBy(dx) { st.drag = true; st.yaw += dx * .0125; st.goal = st.yaw; wake(); },
      release(v) { st.drag = false; st.vel = v * 12.5; const to = st.yaw + st.vel * .16; st.goal = Math.round(to / Math.PI) * Math.PI; last = 0; wake(); },
      layout(l) { layout = l; last = 0; wake(); }, wake() { last = 0; awake = performance.now() + 9000; wake(); }, render
    };
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); raf = 1; canvas.dispatchEvent(new Event('figure-lost')); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) api.wake(); });
    size(); render(); return api;
  };
})();
