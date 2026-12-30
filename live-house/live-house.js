/* Wareef A28, the live 3D house (2026-12-30): one model drawn live, for the turning house and for the ground floor's plan with
   the floors above lifted off. The model (model.bin) and its drawing (the two shaders, the camera's fit, the parting of the
   floors) come from the owner's own page "وريف A28 · تجربة المجسم الحي". app.js drives it (docs/LIVE-HOUSE.md).

   Places in the model: X across the plot, Y from the street back, Z up (metres). The site's own places (tour.json, content.js)
   are x = X - 4.98, y = Z, z = 15.01 - Y.
   The angle is in degrees round the house: 0 looks at the front from the street, -90 from the side with the street on the
   right. The slow turn makes it smaller. */

const POST = `precision highp float;
precision highp sampler2D;
in vec2 coord;out vec4 pix;
uniform sampler2D surface,depth,baseTex,baseZ,frontMap;uniform float trans,reveal;
uniform vec2 pixel,planes;uniform float amount;
uniform float isolation, contrast, focal,quality;uniform sampler2D neighbourMap;uniform float neighbourMix;
float viewDepth(vec2 uv){
 float z=textureLod(depth,uv,0.).x;
 return planes.x*planes.y/(planes.y-z*(planes.y-planes.x));
}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 aa(vec2 v){
 vec3 ul=texture(surface,v-pixel).rgb,ur=texture(surface,v+vec2(pixel.x,-pixel.y)).rgb;
 vec3 bl=texture(surface,v+vec2(-pixel.x,pixel.y)).rgb,br=texture(surface,v+pixel).rgb;
 vec3 c=texture(surface,v).rgb;float ax=lum(ul),bx=lum(ur),cx=lum(bl),dx=lum(br);
 float low=min(min(ax,bx),min(cx,dx)),high=max(max(ax,bx),max(cx,dx));
 if(high-low<.055)return c;
 vec2 dir=vec2(-ax-bx+cx+dx,ax+cx-bx-dx);dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+max(.008,(ax+bx+cx+dx)*.032)),vec2(-6.),vec2(6.))*pixel;
 vec3 t=.5*(texture(surface,v-dir/6.).rgb+texture(surface,v+dir/6.).rgb);
 vec3 s=t*.5+.25*(texture(surface,v+.5*dir).rgb+texture(surface,v-.5*dir).rgb);
 return mix(c,(lum(s)<low||lum(s)>high)?t:s,.84);
}
void main(){
 vec2 uv=coord;float z=viewDepth(uv);
 vec2 xy=uv*2.-1.;
 vec3 bg=mix(vec3(.153,.183,.205),vec3(.028,.037,.044),smoothstep(.03,1.33,length((xy-vec2(.0,.1))*vec2(.84,.84))));
 bg+=vec3(.019,.013,.003)*(1.-smoothstep(.0,.66,abs(xy.y+.12)));
 bg=mix(mix(vec3(.908,.876,.828),vec3(.55,.701,.854),smoothstep(.25,1.,uv.y)),bg,isolation);
 if(neighbourMix>.001){
  vec4 district=textureLod(neighbourMap,uv,0.);
  float l=dot(district.rgb,vec3(.2126,.7152,.0722));
  vec3 matte=mix(vec3(l)*vec3(.88,.976,1.03),district.rgb,.38)*.64;
  bg=mix(bg,matte,district.a*.395*neighbourMix);
 }
 vec4 c=texture(surface,uv);
 if(trans>.0){
   vec4 clearLayer=textureLod(baseTex,uv,0.);
   float v1=textureLod(depth,uv,0.).r,v2=textureLod(baseZ,uv,0.).r;
   if(abs(v1-v2)>.000001){
    vec3 under=mix(bg,clearLayer.rgb,clearLayer.a);
    vec3 over=mix(bg,c.rgb,c.a);pix=vec4(mix(over,under,trans),amount);return;
   }
 }
 vec3 realColor=vec3(0.);
 if(reveal<1.){
   realColor=textureLod(frontMap,uv,0.).rgb;
   float wave=clamp(1.-length(xy*vec2(.89,.68)),0.,1.);
   float mist=smoothstep(0.,.65,reveal-.19*wave);
   bg=mix(realColor,bg,mist);
 }
 if(c.a<.004){pix=vec4(bg,amount);return;}
 vec3 col=aa(uv);
 if(z>=planes.y-.8){
  vec3 ref=col*.54+textureLod(surface,uv+vec2(.0,-.0065),0.).rgb*.23+textureLod(surface,uv+vec2(.0,-.003),0.).rgb*.23;
  col=bg*.85+ref*.62*smoothstep(.02,.3,c.a)*smoothstep(.02,.33,uv.y);
  pix=vec4(col,amount);return;
 }
 float occ=0.;
 float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float radius=clamp(.69*focal/z,3.,52.);
 vec2 dir=vec2(cos(seed*6.283),sin(seed*6.283));
 for(int i=0;i<8;i++){
   float frac=(float(i)+seed+.55)*.123;
   vec2 d=dir*pixel*(1.25+frac*frac*radius);
   float a=z-viewDepth(uv+d),b=z-viewDepth(uv-d);
   float ma=smoothstep(.002,.048+frac*.02,a)*(1.-smoothstep(.27,1.46,abs(a)));
   float mb=smoothstep(.002,.048+frac*.02,b)*(1.-smoothstep(.27,1.46,abs(b)));
   float edge=smoothstep(.008,.06+frac*.03,a+b);
   occ+=((ma+mb)*edge+max(ma,mb)*.07);
   dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
 }
 col*=1.-clamp(occ*.068,0.,.465);
 col=mix(col,(col-.41)*1.045+.41,contrast);
 col=mix(bg,col,smoothstep(0.,.8,c.a));
 if(reveal<1.)col=mix(realColor,col,smoothstep(.30,.86,reveal));
 pix=vec4(col,amount);
}
`;
const FINISH = `precision highp float;
in vec3 p,local,albedo;
out vec4 pix;
uniform vec3 cameraPosition, sun;
uniform float rise, open, storey, shell, contextFade, cut, lid, split, part, glass, pass,mirror,lamp,ghost,day;
uniform vec3 glow;
uniform sampler2D shadowMapA;
uniform mat4 shadowTransform;
float hsh(vec2 x){vec3 q=fract(x.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 x){
 vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(hsh(i),hsh(i+vec2(1.,0.)),f.x),mix(hsh(i+vec2(0.,1.)),hsh(i+1.),f.x),f.y);
}
float shade(vec3 n){
 vec3 v=(shadowTransform*vec4(p-vec3(0.,0.,rise)+.021*n,1.)).xyz*.5+.5;
 if(v.x<=0.||v.x>=1.||v.y<=0.||v.y>=1.)return 1.;
 float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
 s+=smoothstep(-.00055,.00055,textureLod(shadowMapA,v.xy+vec2(i,j)*.00049,0.).r-v.z+.00025);
 return mix(s/9.,.72,4.*split*(1.-split));
}
float spot(vec2 t,vec2 c,vec2 r){
 vec2 d=(t-c)/r;return 1./(1.+dot(d,d)*1.64);
}
float strip(vec2 t,vec2 c,vec2 r){
 vec2 d=max(abs(t-c)-r,vec2(0.));return exp(-3.8*length(d));
}
void main(){
 bool env=part>2.5,upper=part>1.5&&!env;
 float pz=p.z-rise; /* the height in the floor itself, wherever the house stands on its way */
 vec3 norm=normalize(cross(dFdx(p),dFdy(p)));
 float sectionMask=smoothstep(.28,.93,split);
 bool built=(p.y>=6.225&&p.x>=1.925&&p.y<=10.82)||
             (p.x>=5.78&&p.y>=10.40&&p.y<=15.79)||
             (p.x>=1.92&&p.y>=15.36&&p.y<=20.74)||
             (p.x>=4.29&&p.y>=20.2&&p.y<=22.33)||
             (p.x>=5.77&&p.y>=22.12&&p.y<=30.13);
 /* the first floor or the roof open as a plan: cut like the ground floor's walls, with only the stairs of the floors below */
 bool plan=open>.5&&!env;
 if(plan&&(pz>cut||(storey<open-.5&&(local.x<7.2||local.x>9.81||local.y<15.3||local.y>20.3))))discard;
 float top=built?min(cut,lid):cut;
 if(!plan&&!env&&!upper&&pz>top)discard;
 if(!plan&&!env&&!upper&&!built&&sectionMask>.01&&pz>mix(7.52,.34,sectionMask))discard;
 if(upper&&ghost>0.&&hsh(floor(gl_FragCoord.xy))<ghost) discard;
 if(pass>0.5){pix=vec4(1.);return;}
 vec3 n=norm,view=normalize(cameraPosition-p);
 if(dot(n,view)<0.)n=-n;
 vec3 base=albedo;
 vec2 uv=vec2(abs(n.x)>.65?local.y:local.x,abs(n.z)>.65?local.y:local.z);
 float timber=smoothstep(.050,.118,base.r-base.g)*smoothstep(.045,.15,base.r-base.b)*(1.-smoothstep(.62,.86,base.r));
 float leaf=smoothstep(.016,.072,base.g-base.r);
 float grain=noise(uv*vec2(43.,1.7))*.12+noise(uv*vec2(123.,3.8))*.08-.10;
 base*=1.+grain*timber+.038*(noise(uv*39.)-.5);
 base=mix(base,base*vec3(.78,1.03,.91),leaf*.72);
 vec3 lin=pow(max(base,vec3(.01)),vec3(2.2));
 float nl=max(0.,dot(n,sun)),sh=shade(n);
 float f=pow(1.-max(dot(view,n),0.),4.);
 float edge=pow(max(dot(reflect(-view,n),normalize(vec3(.74,.64,.86))),0.),32.);
 vec3 hemi=mix(vec3(.29,.237,.195),vec3(.61,.65,.72),n.z*.5+.5);
 float fill=max(0.,dot(n,normalize(vec3(.59,.59,.65))));
 vec3 light=hemi+vec3(1.39,1.205,.98)*nl*sh+vec3(.42,.46,.47)*fill;
 float internal=smoothstep(.05,.95,split);
 float acc=0.;
 if(!env&&lamp>.001){
   vec2 t=local.xy;
   acc=spot(t,vec2(6.91,1.7),vec2(.52,.51))*2.1+spot(t,vec2(3.27,.64),vec2(.72,.48))*.8+spot(t,vec2(7.03,6.46),vec2(.54,.85))*1.55;
   if(plan){
    acc=0.;
    if(open<1.5){
     acc=spot(t,vec2(4.,7.2),vec2(1.6,1.6))*1.2+spot(t,vec2(7.8,9.6),vec2(1.5,.8))*.9+spot(t,vec2(7.8,7.),vec2(1.3,1.))*1.05+
        spot(t,vec2(7.9,13.1),vec2(1.4,1.6))*1.4+spot(t,vec2(6.6,18.),vec2(.6,2.4))*.8+spot(t,vec2(4.,17.7),vec2(1.4,1.5))*1.15+
        spot(t,vec2(4.,22.3),vec2(1.4,1.4))*1.15+spot(t,vec2(7.7,25.8),vec2(1.4,1.5))*1.2+spot(t,vec2(8.6,22.1),vec2(.9,1.4))*.8;
    }else acc=spot(t,vec2(7.8,13.2),vec2(1.5,1.7))*1.4+spot(t,vec2(6.6,18.),vec2(.6,2.4))*.8+spot(t,vec2(8.6,22.2),vec2(.9,1.4))*.8+
        spot(t,vec2(4.4,8.9),vec2(1.6,1.3))*.55+spot(t,vec2(4.4,6.2),vec2(1.6,1.2))*.45;
   }else if(upper)acc=.42*strip(t,vec2(7.61,4.02),vec2(1.88,.09))+.32*strip(t,vec2(4.13,15.61),vec2(2.1,.08));
   if(!upper&&!plan){
    acc+=spot(t,vec2(4.2,8.45),vec2(1.38,1.37))*1.2+spot(t,vec2(7.81,12.7),vec2(1.24,1.62))*1.65+
        spot(t,vec2(4.27,17.56),vec2(1.64,1.62))*1.25+spot(t,vec2(7.63,24.7),vec2(.84,1.82))*1.35+
        spot(t,vec2(2.8,27.5),vec2(1.2,1.2))*.99+spot(t,vec2(3.19,13.47),vec2(.68,.89))*.94;
    acc+=strip(t,vec2(2.52,8.47),vec2(.05,1.44))*.93+strip(t,vec2(7.73,15.02),vec2(1.58,.07))+
       strip(t,vec2(4.21,19.89),vec2(1.53,.05))*1.34+strip(t,vec2(9.31,25.),vec2(.08,2.6))*1.18+
       strip(t,vec2(6.14,18.66),vec2(.05,1.94))*.74;
    acc+=spot(vec2(t.x,mod(t.y+.25,3.92)),vec2(.48,2.07),vec2(.50,.56))*1.78;
   }
   acc*=lamp;
   if(!plan&&!built&&!upper)acc*=1.-sectionMask;
   light*=1.-.40*internal*lamp;light+=vec3(1.17,.65,.238)*acc*(1.-smoothstep(2.6,4.5,plan?pz:local.z)*.67);
 }
 vec3 c=lin*light+(vec3(.032,.035,.04)*edge+vec3(.029,.035,.047)*f)*(1.-leaf);
 if(part<.5&&pz>cut-.022&&cut<2.7)c=vec3(.065,.047,.032);
 if(upper&&n.z<-.82)c*=.78;
 float a=1.;
 if(glass>.5){
  vec3 d=reflect(-view,n);
  float sky=smoothstep(-.3,.30,d.z);
  c=mix(vec3(.038,.042,.044),vec3(.159,.232,.286),sky)+vec3(.086,.079,.071)*noise(13.*d.xy);
  c+=lamp*vec3(.22,.12,.037)*(1.-sky)*(.4+.51*noise(vec2(d.x*55.,.0)))+f*.37;
  a=.47+f*.43;
 }
 c=pow(max(vec3(0.),c/(1.+.29*c)),vec3(.45455));
 c=mix(vec3(.018),vec3(1.02),c);c+=vec3(.014,.002,-.007);
 if(!plan&&!env&&!upper&&!built&&sectionMask>0.){
   float deep=min(p.y-1.2,min(p.x-1.55,30.1-p.y));
   float fade=smoothstep(-4.,1.5,deep);
   vec3 grey=vec3(.125,.144,.157)+mix(vec3(dot(c,vec3(.3,.58,.12))),c,.24)*(.092+.115*fade);
   c=mix(c,grey,sectionMask);
   if(sectionMask>.99&&p.x<1.32)discard;
 }
 if(plan){
  c*=1.045;
  /* the cut through a wall: what shows of its inside is the cut itself */
  if(shell>.5&&!gl_FrontFacing)c=vec3(.80,.71,.59);
 }
 if(!plan&&!env&&built&&!upper&&sectionMask>.0){
  c*=1.+.045*sectionMask;
  if(pz>top-.045&&part<.5)c=mix(c,vec3(.24,.163,.107),.90*sectionMask);
 }
 if(env&&contextFade<-.1){
   float radius=length((p.xy-vec2(5.,15.))*vec2(1.,.81));
   if(radius>51.||length(p-cameraPosition)<12.)discard;
   a*=1.-smoothstep(24.,51.,radius);
 }
 if(env&&contextFade>=-.1){
   float dist=length((p.xy-vec2(5.,14.9))*vec2(1.,.53));
   float dissolve=smoothstep(0.,1.,clamp((dist-12.)*.008+contextFade*1.25-.13+noise(p.xy*.05)*.09,0.,1.));
   c=mix(c,mix(vec3(.055,.067,.078),vec3(.80,.82,.83),day),dissolve);
   a*=1.-smoothstep(.82,1.,dissolve);
   if(a<.002)discard;
 }
 if(!env){
  /* the floor pointed at (ground, first, roof), lit in the site's own accent */
  float g=upper?(local.z<6.93?glow.y:glow.z):(built?glow.x:0.);
  c=mix(c,c*.72+vec3(.369,.561,.651)*.55,g*.62);
 }
 if(mirror>.5){c*=.18*exp(-max(local.z,0.)*.36);a*=.84;}
 pix=vec4(c,a);
}
`;

const D = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const v = clamp((x - a) / (b - a)); return v * v * (3 - 2 * v); };
/* the same angle, written so that it is the short way from another */
export const closeTo = (a, to) => to + (((a - to) % 360 + 540) % 360 - 180);
const LIFT = 10.3; // metres the upper floors rise
const UNDER_CEILING = 3.25; // metres, just below the ground floor's ceiling
const CUT = 1.77; // the height the ground floor's walls are cut at in the plan
/* The floors as boxes [x0, y0, z0, x1, y1, z1], for the pointer. */
const FLOORS = [
  [[1.9, 5.9, 0, 10, 30.1, 3.6], [0, 0.2, 0, 10, 30.1, 0.4]],
  [[1.9, 3.9, 3.6, 10, 30.1, 6.95]],
  [[1.9, 4.0, 6.95, 10, 28.1, 10.2]],
];
const FOOT = { x0: 0.6, x1: 9.95, y0: 1, y1: 30.2 }; // the plan's own ground, kept in view

/* The floors' own ground, and how far each is brought down so that its floor lies where the ground floor's does: the plan's
   camera, its cut and the rooms' names are then the same for all three (2026-12-30, owner: the first floor from the model too). */
const SPANS = [FOOT, { x0: 1.9, x1: 10, y0: 3.9, y1: 30.1 }, { x0: 1.9, x1: 10, y0: 4, y1: 28.1 }];
const DOWN = [0, 3.86 - 0.32, 7.21 - 0.32];

/* The camera for an angle, a height above the ground (degrees), a nearness and how far the floors are parted (s, 0 to 1),
   for a picture of the shape asp. margins: how much of the picture the plan may take, across and down. */
export function orbital(a, e, near, s, asp, margins = [0.96, 0.95], floor = 0) {
  const own = floor > 0.5 ? SPANS[Math.round(floor)] : null; // an upper floor's plan is fitted to that floor
  const lifted = LIFT * smooth(0, 0.825, s);
  const height = mix(10.8 + lifted, 1.95, smooth(0.65, 0.993, s));
  const fov = asp < 0.8 ? 44 : 35;
  const h = Math.tan(D * 0.5 * fov);
  const t = [5 + 1.01 * smooth(0.7, 0.995, s), 15.05 + 0.55 * smooth(0.7, 0.995, s), mix(4.50 + lifted * 0.465, 0.86, smooth(0.65, 0.993, s))];
  if (own) { t[0] = (own.x0 + own.x1) / 2; t[1] = (own.y0 + own.y1) / 2; }
  const x = Math.sin(a * D); const y = Math.cos(a * D); const u = Math.cos(e * D); const v = Math.sin(e * D);
  const cutFit = smooth(0.73, 1, s);
  const across = mix(asp < 0.72 ? 0.885 : 0.895, margins[0], cutFit);
  const down = mix(asp < 0.72 ? 0.71 : 0.745, margins[1], cutFit);
  let dist = 0;
  for (const i of own ? [own.x0 - t[0], own.x1 - t[0]] : [-5.05 + cutFit * 0.70, 5.05 - cutFit * 0.84]) for (const j of own ? [own.y0 - t[1], own.y1 - t[1]] : [-15.08 + 0.48 * cutFit, 15.08 - 0.48 * cutFit]) for (const k of [-t[2], height - t[2]]) {
    const depth = u * (i * x - j * y) + v * k;
    dist = Math.max(dist, depth + Math.abs(y * i + x * j) / (h * asp * across), depth + Math.abs(k * u - v * (i * x - j * y)) / (h * down));
  }
  if (s < 1) { const stable = asp < 0.8 ? Math.max(48, 18.2 / (asp * h)) : Math.max(49, 17.95 / (asp * h)); dist = mix(Math.max(stable, dist), dist, s); }
  dist /= near;
  return { p: [t[0] + dist * x * u, t[1] - dist * y * u, t[2] + dist * v], d: [-x * u, y * u, -v], reach: dist, fov };
}

/**
 * @param {object} o
 * @param {object} o.THREE         three.js (r128 or later)
 * @param {HTMLCanvasElement} o.canvas  fills the stage
 * @param {boolean} [o.small]      a phone or tablet: a smaller shadow map
 * @param {number} [o.maxPixels]   the most pixels drawn
 * @param {number} [o.slowMs]      frames slower than this while it moves are drawn smaller, down to o.minScale
 * @param {function} [o.onPresent] called for every frame drawn
 * @param {function} [o.onError]   called once if the browser takes the 3D away
 */
export function createLiveHouse(o) {
  const T = o.THREE;
  const canvas = o.canvas;
  const R = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', alpha: false, antialias: false });
  if (!R.capabilities.isWebGL2) { R.dispose(); throw new Error('webgl2 unavailable'); }
  R.autoClear = false;
  R.setClearColor(0x000000, 0);
  let maxPixels = o.maxPixels || 1920 * 1080;
  let stage = { w: 1, h: 1 };
  const minScale = o.minScale || 0.5; const slowMs = o.slowMs || 24; const fastMs = o.fastMs || 18;
  let scale = o.motionScale || 1; let drawScale = 1;

  /* ---------- the scene ---------- */
  const uni = (list) => Object.fromEntries(Object.entries(list).map(([k, value]) => [k, { value }]));
  const screenCam = new T.Camera();
  const cam = new T.PerspectiveCamera(38, 1, 0.2, 450);
  cam.up.set(0, 0, 1);
  const world = new T.Scene(); const house = new T.Group(); const upper = new T.Group(); const lower = new T.Group(); const first = new T.Group(); const roof = new T.Group(); const around = new T.Group();
  world.add(house, around); house.add(lower, upper); upper.add(first, roof);
  const target = (w, h, linear = false) => {
    const filter = linear ? T.LinearFilter : T.NearestFilter;
    const t = new T.WebGLRenderTarget(w, h, { minFilter: filter, magFilter: filter, generateMipmaps: false, depthBuffer: true, stencilBuffer: false });
    t.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
    return t;
  };
  const shadowSize = o.small ? 1536 : 3072;
  const basePass = target(4, 4, true); const buffer = target(4, 4, true); const district = target(4, 4, true); const shadow = target(shadowSize, shadowSize);
  const lightCam = new T.OrthographicCamera(-18.7, 18.7, 18.7, -18.7, 0.5, 93);
  const U = uni({ rise: 0, open: 0, contextFade: 1, cut: 45, lid: 60, split: 0, pass: 0, mirror: 0, lamp: 1, ghost: 0, day: 0, sun: new T.Vector3(-0.58, -0.68, 0.99).normalize(), shadowMapA: null, shadowTransform: new T.Matrix4(), palette: null, glow: new T.Vector3() });
  const P = uni({ surface: buffer.texture, depth: buffer.depthTexture, baseTex: basePass.texture, baseZ: basePass.depthTexture, trans: 0, pixel: new T.Vector2(), planes: new T.Vector2(), isolation: 1, contrast: 1, focal: 1200, quality: 1, reveal: 1, amount: 1, frontMap: null, neighbourMap: district.texture, neighbourMix: 0 });
  const post = new T.Scene();
  {
    const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: P, vertexShader: 'in vec3 position;out vec2 coord;void main(){coord=.5+.5*position.xy;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: POST, transparent: true, depthTest: false, depthWrite: false }));
    m.frustumCulled = false;
    post.add(m);
  }
  lightCam.up.set(0, 0, 1);
  lightCam.position.copy(U.sun.value).multiplyScalar(43).add(new T.Vector3(5, 15, 3));
  lightCam.lookAt(5, 15, 3);
  lightCam.updateMatrixWorld();
  U.shadowTransform.value.multiplyMatrices(lightCam.projectionMatrix, lightCam.matrixWorldInverse);
  /* The points as they are stored: three whole numbers on a grid (lo + step * n) and the number of their colour. */
  const VERTEX = 'in vec3 position;in float tone;uniform vec3 lo,step_;uniform sampler2D palette;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;uniform float mirror;out vec3 p,local,albedo;'
    + 'void main(){vec3 at=lo+position*step_;vec4 w=modelMatrix*vec4(at,1.);p=w.xyz;local=at;albedo=texelFetch(palette,ivec2(int(tone+.5),0),0).rgb;if(mirror>.5)w.z=-w.z-.07;gl_Position=projectionMatrix*viewMatrix*w;}';
  const glassParts = []; const meshes = [];
  const STOREY = (id) => (/^roof/.test(id) ? 2 : /^l1/.test(id) ? 1 : 0);
  /* What an open floor shows: 0 the whole house (the ground floor's plan and the parting), 1 or 2 that floor and the stairs. */
  const showFloor = (floor, alone = false) => meshes.forEach((m) => {
    if (m.parent === around) return;
    const own = STOREY(m.name);
    m.visible = alone ? own === floor : !floor || own === floor || (own < floor && /^(gf|l1)$/.test(m.name));
  });
  const component = (id, points, index, lo, step, part, isGlass = false) => {
    const g = new T.BufferGeometry();
    const data = new T.InterleavedBuffer(points, 4);
    g.setAttribute('position', new T.InterleavedBufferAttribute(data, 3, 0));
    g.setAttribute('tone', new T.InterleavedBufferAttribute(data, 1, 3));
    g.setIndex(new T.BufferAttribute(index, 1));
    const mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...uni({ part, storey: STOREY(id), shell: /^(l1|roof)$/.test(id) ? 1 : 0, glass: isGlass ? 1 : 0, lo: new T.Vector3(...lo), step_: new T.Vector3(...step) }) }, vertexShader: VERTEX, fragmentShader: FINISH, side: T.DoubleSide, transparent: isGlass || part === 3, depthWrite: !isGlass });
    const m = new T.Mesh(g, mat);
    m.frustumCulled = false; m.name = id; m.renderOrder = isGlass ? 3 : part === 3 ? 2 : 1;
    (part === 3 ? around : part === 2 ? (STOREY(id) === 2 ? roof : first) : lower).add(m);
    if (isGlass) glassParts.push(m);
    meshes.push(m);
  };

  /* ---------- the view ----------
     angle, elev (degrees), near, sec (the floors' parting); box: where the picture the camera is fitted to lies on the stage
     (CSS px), which the drawing goes on beyond, to the stage's edges; zoom and pan: that box made larger and moved.
     still: another camera { p, d, reach (how far off what it looks at is), fov, box }, and k, how much of it is in the view (1: all).
     day: the daylight street coming in round the house, 0 (the house alone, in the dark) to 1. */
  /* floor: whose plan it is with sec 1 (0, 1, 2). go: on the way between two of them (passage), or null */
  const view = { go: null, floor: 0, angle: -37, elev: 23, near: 1, sec: 0, box: null, zoom: 1, panX: 0, panY: 0, still: null, k: 0, day: 0 };
  let ready = false; let disposed = false; let failed = false; let suspended = true; let rate = 0;
  let raf = 0; let last = 0; let dirty = false; let movedAt = -1e9;
  const whole = () => ({ x: 0, y: 0, w: stage.w, h: stage.h });
  /* the camera and its box for a view */
  const pose = (v) => {
    const b = v.box || whole();
    const at = orbital(v.angle, v.elev, v.near, v.go ? v.go.from.sec : v.sec, b.w / b.h, undefined, v.go ? v.go.from.floor : v.sec === 1 ? v.floor : 0);
    if (v.go) {
      const to = orbital(v.angle, v.elev, v.near, v.go.to.sec, b.w / b.h, undefined, v.go.to.floor);
      const reach = mix(at.reach, to.reach, v.go.k) * (1 + 0.36 * v.go.wide); // further off while the house is apart, to see all of it
      at.p = at.p.map((n, i) => mix(n + at.d[i] * at.reach, to.p[i] + to.d[i] * to.reach, v.go.k) - at.d[i] * reach);
      at.p[2] += 2.6 * v.go.wide;
      at.reach = reach;
    }
    const w = b.w * v.zoom; const h = b.h * v.zoom;
    let box = { x: b.x + b.w / 2 + v.panX - w / 2, y: b.y + b.h / 2 + v.panY - h / 2, w, h };
    if (v.still && v.k > 0) {
      const s = v.still; const k = v.k;
      /* what each camera looks at, carried from one to the other, and not the turn alone */
      const to = at.p.map((n, i) => mix(n + at.d[i] * at.reach, s.p[i] + s.d[i] * s.reach, k));
      at.p = at.p.map((n, i) => mix(n, s.p[i], k));
      const d = to.map((n, i) => n - at.p[i]);
      const l = Math.hypot(...d); at.d = d.map((n) => n / l);
      at.fov = mix(at.fov, s.fov, k);
      box = { x: mix(box.x, s.box.x, k), y: mix(box.y, s.box.y, k), w: mix(box.w, s.box.w, k), h: mix(box.h, s.box.h, k) };
    }
    return { ...at, box };
  };
  const aim = (c, q) => {
    c.position.set(...q.p);
    c.fov = q.fov; c.aspect = q.box.w / q.box.h;
    c.setViewOffset(q.box.w, q.box.h, -q.box.x, -q.box.y, stage.w, stage.h);
    c.updateProjectionMatrix();
    c.lookAt(q.p[0] + q.d[0], q.p[1] + q.d[1], q.p[2] + q.d[2]);
    c.updateMatrixWorld();
  };
  const eye = new T.PerspectiveCamera(38, 1, 0.1, 450); // for places on the screen, apart from the drawing
  eye.up.set(0, 0, 1);
  const spot = new T.Vector3();
  const project = (points, v = view) => { aim(eye, pose(v)); return points.map((p) => { spot.set(...p).project(eye); return [(spot.x + 1) / 2 * stage.w, (1 - spot.y) / 2 * stage.h]; }); };

  /* ---------- drawing ---------- */
  /* The shadows of the house as a whole, of the ground floor's plan, or of an upper floor's, each drawn once with the house in
     its own place. A second picture of them is kept only while the house is between two floors. */
  const shadows = [{ map: shadow, key: '' }];
  const drawShadow = (key, floor, between) => {
    let at = shadows.find((item) => item.key === key);
    if (!at) {
      if (between && shadows.length < 2) shadows.push({ map: target(shadowSize, shadowSize), key: '' });
      at = shadows.find((item) => item.map.depthTexture !== U.shadowMapA.value) || shadows[0];
      const [cut, lid, rise] = [U.cut.value, U.lid.value, U.rise.value];
      showFloor(floor);
      around.visible = false; upper.visible = key !== 'section';
      lower.position.z = upper.position.z = -DOWN[floor]; roof.position.z = 0;
      glassParts.forEach((m) => { m.visible = false; });
      U.cut.value = key === 'exterior' ? 60 : CUT; U.lid.value = 60; U.rise.value = 0;
      U.pass.value = 1; U.shadowMapA.value = null;
      R.setRenderTarget(at.map); R.clear(); R.render(world, lightCam); R.setRenderTarget(null);
      glassParts.forEach((m) => { m.visible = true; });
      U.pass.value = 0; U.cut.value = cut; U.lid.value = lid; U.rise.value = rise;
      at.key = key;
    }
    U.shadowMapA.value = at.map.depthTexture;
    if (!between && shadows.length > 1) {
      shadows.filter((item) => item !== at).forEach((item) => { item.map.depthTexture.dispose(); item.map.dispose(); });
      shadows.splice(0, shadows.length, at);
    }
  };
  const size = () => {
    const k = Math.min(window.devicePixelRatio || 1, Math.sqrt(maxPixels / (stage.w * stage.h))) * drawScale;
    const w = Math.max(16, Math.round(stage.w * k)); const h = Math.max(16, Math.round(stage.h * k));
    if (canvas.width !== w || canvas.height !== h) R.setSize(w, h, false);
  };
  /* One picture of the house: sec and floor as in the view; rise: how far the whole of it stands from its place (metres); lift: how
     far what is above its first floor is raised off it; cut: the height an open upper floor's walls are cut at; hood: how much of
     the faint neighbourhood is there; amount: how much of the picture is laid over the one before it.
     The house taken apart: up: how far the first floor and all above it stand off the ground floor; only: the highest floor drawn
     so; grow: the height the ground floor's walls stand to; also: floors drawn apart, each { floor, rise, plan (open, in its own
     light, its walls cut at cut), or closed }. */
  const paint = (w, h, q, { sec: s, floor: open = 0, rise = 0, lift = 0, up = 0, cut = CUT, hood = 1, only = 9, grow = 0, also = [] }, amount = 1) => {
    const between = !!view.go;
    const floor = s === 1 ? Math.round(open) : 0;
    U.split.value = s; U.open.value = floor; U.rise.value = rise;
    drawShadow(floor ? `floor${floor}` : s > 0.52 ? 'section' : 'exterior', floor, between);
    U.cut.value = floor ? cut : mix(7.5, CUT, smooth(0.12, 0.79, s)); U.contextFade.value = 1; around.visible = false;
    P.trans.value = floor ? 0 : smooth(0.55, 0.913, s);
    upper.visible = floor > 0 || s < 0.913;
    lower.position.z = rise - DOWN[floor];
    upper.position.z = lower.position.z + up + LIFT * (floor ? 0 : smooth(0, 0.825, s));
    roof.position.z = lift;
    around.position.z = rise;
    const show = () => { showFloor(floor); if (only < 2) meshes.forEach((m) => { if (m.parent !== around && STOREY(m.name) > only) m.visible = false; }); };
    show();
    /* the ground floor's ceiling goes with the floors above as they leave it, so the rooms are open to view at once
       (2026-12-30, owner: "see directly the rooms, not a white cover") */
    U.lid.value = s > 0 ? mix(3.75, UNDER_CEILING, smooth(0, 0.05, s)) : 60;
    if (grow) U.cut.value = grow;
    /* the neighbourhood, faint behind the turning house */
    const day = clamp(view.day || 0);
    U.day.value = day; U.lamp.value = 1 - 0.8 * day; P.isolation.value = 1 - day;
    const near = (1 - day) * (1 - smooth(0, 0.10, s)) * hood * smooth(0.1, 0.69, P.reveal.value);
    P.neighbourMix.value = near;
    if (near > 0.001) {
      const part = o.small ? 0.55 : 0.68;
      district.setSize(Math.round(w * part), Math.round(h * part));
      around.visible = true; house.visible = false; U.contextFade.value = -1;
      R.setRenderTarget(district); R.clear(); R.render(world, cam);
      house.visible = true; around.visible = false; U.contextFade.value = 1;
    }
    if (day > 0) { around.visible = true; U.contextFade.value = 0.92 * (1 - day); }
    const pass = (out) => {
      R.setRenderTarget(out); R.clear();
      if (q.p[2] > 6 && s < 0.999 && near < 0.01 && s > 0.05 && !day) { U.mirror.value = 1; R.render(world, cam); R.clearDepth(); U.mirror.value = 0; }
      R.render(world, cam);
      if (!also.length) return;
      const was = [U.split.value, U.open.value, U.rise.value, U.cut.value, U.lid.value, U.shadowMapA.value];
      also.forEach((one) => {
        U.split.value = one.plan ? 1 : 0; U.open.value = one.plan ? one.floor : 0; U.lid.value = 60;
        drawShadow(one.plan ? `floor${one.floor}` : 'exterior', one.plan ? one.floor : 0, between);
        U.rise.value = one.rise; U.cut.value = one.plan ? one.cut : 7.5;
        lower.position.z = upper.position.z = one.rise - (one.plan ? DOWN[one.floor] : 0); roof.position.z = 0; upper.visible = true;
        around.visible = false;
        showFloor(one.floor, true);
        R.setRenderTarget(out); R.render(world, cam);
      });
      [U.split.value, U.open.value, U.rise.value, U.cut.value, U.lid.value, U.shadowMapA.value] = was;
    };
    P.amount.value = amount;
    if (P.trans.value > 0 && P.trans.value < 1) {
      if (basePass.width !== w || basePass.height !== h) basePass.setSize(w, h);
      upper.visible = false; pass(basePass); upper.visible = true;
    } else P.trans.value = 0;
    pass(buffer);
    R.setRenderTarget(null); if (amount === 1) R.clear();
    P.focal.value = (q.box.h * (h / stage.h)) / (2 * Math.tan(cam.fov * 0.5 * D)); P.pixel.value.set(1 / w, 1 / h); P.planes.value.set(cam.near, cam.far);
    R.render(post, screenCam);
  };
  const draw = () => {
    size();
    const w = canvas.width; const h = canvas.height;
    const q = pose(view);
    buffer.setSize(w, h);
    const far = Math.hypot(...q.p);
    cam.near = q.p[2] > 10 ? 2.2 : 0.095; cam.far = Math.max(165, far + 40);
    aim(cam, q);
    const go = view.go;
    if (!go) { paint(w, h, q, view); return; }
    /* the one, the house taken apart, then the other */
    const [a, b, over] = go.over < 1 ? [go.from, go.both, go.over] : [go.both, go.to, go.gone];
    if (over < 1) paint(w, h, q, a);
    if (over > 0) paint(w, h, q, b, over);
  };

  /* ---------- frames, only when something changed ---------- */
  const STILL_MS = 120;
  const times = [];
  const adapt = (now) => {
    if (times.length && now - times[times.length - 1] > 150) times.length = 0;
    times.push(now);
    if (times.length < 25) return;
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    const slow = gaps[Math.floor(gaps.length * 0.8)];
    times.length = 0;
    if (slow > slowMs) scale = Math.max(minScale, scale * 0.85);
    else if (slow < fastMs) scale = Math.min(o.motionScale || 1, scale / 0.93);
  };
  const tick = (now) => {
    raf = 0;
    if (suspended || disposed || failed || !ready) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (rate) { view.angle -= rate * 360 * dt; dirty = true; }
    if (dirty) movedAt = now;
    const moving = now - movedAt < STILL_MS;
    const want = moving ? scale : 1;
    if (want !== drawScale) { drawScale = want; dirty = true; }
    if (dirty) { dirty = false; draw(); if (moving) adapt(now); if (o.onPresent) o.onPresent(); }
    if (rate || moving || dirty) start(); else last = 0;
  };
  function start() { if (!raf && !suspended && !disposed && ready) raf = requestAnimationFrame(tick); }
  const changed = () => { dirty = true; start(); };

  const fail = (why) => { if (failed || disposed) return; failed = true; if (raf) cancelAnimationFrame(raf); raf = 0; if (o.onError) o.onError(why); };
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); if (!disposed) fail('context-lost'); });

  const api = {
    canvas,
    view,
    /** the packed model (ArrayBuffer, gzip) read, and given to the graphics card a part at a time so the page keeps moving */
    async load(data) {
      const bytes = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const n = new Uint32Array(bytes, 0, 1)[0];
      const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n)));
      const from = 4 + n;
      const tones = new Uint8Array((head.pal.length + 1) * 4);
      [...head.pal, [88, 76, 63]].forEach((c, i) => tones.set([c[0], c[1], c[2], 255], i * 4));
      U.palette.value = new T.DataTexture(tones, head.pal.length + 1, 1, T.RGBAFormat, T.UnsignedByteType);
      U.palette.value.needsUpdate = true;
      for (const [k, p] of Object.entries(head.parts)) {
        const at = from + p.o;
        component(k, new Uint16Array(bytes.slice(at, at + p.nv * 8)), new Uint32Array(bytes.slice(at + p.nv * 8, at + p.nv * 8 + p.nt * 12)), p.lo, [p.sc, p.sc, p.sc], /^(env|trees)/.test(k) ? 3 : /^(l1|roof)/.test(k) ? 2 : /^(gfw|site)$/.test(k) ? 0 : 1, k.endsWith('_glass'));
      }
      /* the slab under the house */
      const tone = head.pal.length;
      const corners = new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [i & 1, (i >> 1) & 1, (i >> 2) & 1, tone]));
      component('foundation', corners, new Uint32Array([0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 3, 7, 1, 7, 5]), [-0.04, 0.005, -0.0895], [10.08, 30.17, 0.155], 1);
      const tiny = target(4, 4);
      const pause = () => new Promise((done) => setTimeout(done, 16));
      for (const m of meshes) {
        if (disposed || failed) return false;
        const was = meshes.map((other) => other.visible);
        meshes.forEach((other) => { other.visible = other === m; });
        R.setRenderTarget(tiny); R.render(world, lightCam); R.setRenderTarget(null);
        meshes.forEach((other, i) => { other.visible = was[i]; });
        await pause();
      }
      tiny.depthTexture.dispose(); tiny.dispose();
      if (disposed || failed) return false;
      ready = true;
      return true;
    },
    get ready() { return ready && !failed && !disposed; },
    resize(w, h) { if (!(w > 0 && h > 0) || (stage.w === w && stage.h === h)) return; stage = { w, h }; changed(); },
    /** any of the view's values changed */
    set(values) { Object.assign(view, values); changed(); },
    /** the slow turn, in turns per second (0 = still) */
    play(turns) { if (turns === rate) return; rate = suspended ? 0 : turns; if (rate) start(); },
    setMaxPixels(n) { if (n !== maxPixels) { maxPixels = n; changed(); } },
    setGlow(list) { const g = U.glow.value; if (g.x === list[0] && g.y === list[1] && g.z === list[2]) return; g.set(...list); changed(); },
    suspend() { suspended = true; rate = 0; if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; },
    resume() { if (failed || disposed || !suspended) return; suspended = false; changed(); },
    /** where places of the model are on the stage (CSS px), in the view now or in another */
    project,
    /** a picture the model comes out of (a canvas the size of the stage), and how far it has: 0 the picture, 1 the model */
    setFront(image, k) {
      if (image && P.frontMap.value && P.frontMap.value.image !== image) { P.frontMap.value.dispose(); P.frontMap.value = null; }
      if (image && !P.frontMap.value) { const t = new T.CanvasTexture(image); t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter; P.frontMap.value = t; }
      if (!image && P.frontMap.value) { P.frontMap.value.dispose(); P.frontMap.value = null; }
      P.reveal.value = k;
      changed();
    },
    /** the floor under a place of the stage: 0, 1, 2 or null */
    floorAt(x, y) {
      aim(eye, pose(view));
      const from = eye.position;
      const way = spot.set((x / stage.w) * 2 - 1, 1 - (y / stage.h) * 2, 0.5).unproject(eye).sub(from).normalize();
      let best = null; let nearest = Infinity;
      FLOORS.forEach((boxes, level) => boxes.forEach((b) => {
        let a = 0; let z = Infinity;
        ['x', 'y', 'z'].forEach((axis, i) => {
          const t0 = (b[i] - from[axis]) / way[axis]; const t1 = (b[i + 3] - from[axis]) / way[axis];
          a = Math.max(a, Math.min(t0, t1)); z = Math.min(z, Math.max(t0, t1));
        });
        if (a <= z && a < nearest) { nearest = a; best = level; }
      }));
      return best;
    },
    /** a floor's front corner on the stage (the guide's floor names point at it) */
    cornerOf(level) { return project([[10, 6.2, [1.9, 5.3, 8.6][level]]])[0]; },
    /** how much of the stage the plan takes in a view at its own angle, across and down */
    planSize(v) {
      const list = [];
      const f = SPANS[Math.round(v.floor || 0)];
      for (const x of [f.x0, f.x1]) for (const y of [f.y0, f.y1]) for (const z of [0, CUT]) list.push([x, y, z]);
      const at = project(list, v);
      const xs = at.map((p) => p[0]); const ys = at.map((p) => p[1]);
      return { ew: Math.max(...xs) - Math.min(...xs), eh: Math.max(...ys) - Math.min(...ys) };
    },
    stats() { return { width: canvas.width, height: canvas.height, scale, drawScale, ready, suspended, rate, calls: R.info.render.calls }; },
    dispose() {
      if (disposed) return;
      disposed = true; suspended = true;
      if (raf) cancelAnimationFrame(raf);
      meshes.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
      [basePass, buffer, district, ...shadows.map((item) => item.map)].forEach((t) => { t.depthTexture.dispose(); t.dispose(); });
      if (U.palette.value) U.palette.value.dispose();
      R.dispose();
    },
  };
  return api;
}

/* The ground floor's plan as it opens: across a wide place the street is on the right, in an upright one at the bottom. */
export const planAngle = (wide) => (wide ? -90 : 0);
export const planTilt = (wide) => (wide ? 62 : 68);
/* How far the floors are parted at a moment (0 to 1) of the move: up first, then away. */
export const parting = (t) => (t < 0.49 ? 0.535 * smooth(0, 0.49, t) : 0.535 + 0.465 * smooth(0.54, 0.98, t));
/* The way between two of the house's states, at a moment t (0 to 1) of it: the whole house (-1) or a floor's plan (0, 1, 2)
   (2026-12-30, owner: "make the upper floors' transition 3D too, like the ground floor", then: "it is not like the ground floor,
   the house does not come apart and the ceiling does not lift"). From the house: the floors come apart, the floor gone to standing
   clear of the ones below and what is above it lifting high off, its rooms lit at once; then all but that floor goes. From a lower
   floor's plan: what stands over it comes down onto it, closed, and then the ceiling lifts off in the same way. Meanwhile the house
   goes down by the floor's height, so the plan lands where every plan lies. Downwards it is the same the other way. */
const TALL = 3.4; // metres, a floor's walls whole
export function passage(from, to, t) {
  if (from > to) return passage(to, from, 1 - t);
  const k = 0.5 - 0.5 * Math.cos(Math.PI * clamp(t));
  const home = from < 0;
  const drop = DOWN[to] - (home ? 0 : DOWN[from]);
  /* how far the floor gone to stands off the one below it, and its ceiling off it */
  const up = home ? 3 * smooth(0.04, 0.46, t) * (1 - smooth(0.62, 1, t)) : 11 * (1 - smooth(0, 0.42, t)) + 2 * smooth(0.46, 0.74, t) * (1 - smooth(0.78, 1, t));
  const lift = 9.5 * (home ? smooth(0, 0.56, t) : smooth(0.4, 0.8, t));
  const rise = drop * (1 - k) + up;
  const cut = mix(TALL, CUT, home ? smooth(0.4, 0.94, t) : smooth(0.6, 0.97, t));
  const also = [{ floor: to, plan: true, rise, cut }];
  if (to < 2) also.push({ floor: 2, plan: false, rise: rise - DOWN[to] + lift });
  const hood = home ? 1 - smooth(0, 0.3, t) : 0;
  const below = home ? { sec: 0, floor: 0, rise: -drop * k, hood } : { sec: 1, floor: from, rise: -drop * k, hood: 0 };
  return {
    k,
    wide: smooth(0, 0.42, t) * (1 - smooth(0.55, 1, t)),
    over: home ? smooth(0.01, 0.12, t) : smooth(0.02, 0.24, t),
    gone: home ? smooth(0.56, 0.86, t) : smooth(0.74, 0.98, t),
    from: home ? { ...below, up, lift: to < 2 ? lift : 0 } : below,
    both: { ...below, only: to - 1, also, ...(home || from ? {} : { grow: mix(CUT, TALL, smooth(0.06, 0.4, t)) }) },
    to: { sec: 1, floor: to, rise, cut, hood: 0 },
  };
}
export { smooth };
