// Expo DOM renders into its own document on iOS. Keep React and event
// dispatch in the host, and look up the canvas in the owning document.
// Passing ownerDocument through Winwheel's options scopes this per
// widget, including when two previews mount the same generated id.
import {readFileSync as read} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {guardWheelIdle} from './wheel-loader.js';

function checked(source,before,after,n=1){
  if(source.split(before).length!==n+1)throw Error('Review widget bridge for '+before);
  return source.replaceAll(before,after);
}
import { outdoorPaths } from './campus-loader.js';
// Used with the existing Field timeout and accessible progress indicator.
export function rideScreenErrors(source){
  source=checked(source,"'failed' | 'loading'","'failed' | 'loading' | 'graphics-failed'");
  const error="const [error, setError] = useState('')";
  source=checked(source,error,error+'\n  const [graphicsFailed, setGraphicsFailed] = useState(false)');
  source=checked(source,"else setError(message || 'Could not load this hill.')",`else {
      setGraphicsFailed(status === 'graphics-failed')
      setError(message || 'Could not load this hill.')
    }`);
  const loading='<View style={[StyleSheet.absoluteFill, styles.loading,';
  source=checked(source,loading,loading.replace('<View ',
    "<View testID={graphicsFailed ? 'ride-graphics-error' : undefined} "));
  // An online copy of the same hill cannot repair a WebGL context.
  return checked(source,'{!!error && (','{!!error && !graphicsFailed && (');
}
export function widgets(build,repo,current=false) {
  // Field's own renderer switch defaults to local Three.js in the preview.
  // Only the current map gets the option to request an online renderer.
  if(current){
    build.onResolve({filter:/^apppath-ride-engine$/},()=>({
      path:fileURLToPath(new URL('./ride-engine.js',import.meta.url))
    }));
    build.onLoad({filter:/\/apps\/mobile\/src\/ski\/SkiMap\.tsx$/},({path})=>{
      if(path!==join(repo,'apps/mobile/src/ski/SkiMap.tsx'))return;
      let source=read(path,'utf8');
      source=checked(source,"import { preferRideEngine } from './rideControls'",
        "import { canOfferRideEngine } from 'apppath-ride-engine'");
      source=checked(source,"import { RideButton } from '../components/native/RideButton'",
        "import { RideButton, nativeThumbs } from '../components/native/RideButton'");
      source=checked(source,'useState(preferRideEngine)','useState(false)');
      source=checked(source,'{preferRideEngine && (','{nativeThumbs && canOfferRideEngine() && (');
      const hint='Your next ride downloads SmartImposter and forest models from PGMaps.';
      source=checked(source,'Applies to your next ride.',hint);
      source=checked(source,'testID="ski-engine"','testID="ski-engine" accessibilityHint="'+hint+'"');
      return {contents:source,loader:'tsx'};
    });
    // A worker can fail long after SkiRide's startup promise resolved.
    // Report an unavailable WebGL fallback through the same ride surface.
    build.onLoad({filter:/\/src\/pages\/dev-ski-hills\/engineRide\.ts$/},({path})=>{
      if(path!==join(repo,'src/pages/dev-ski-hills/engineRide.ts'))return;
      let source=read(path,'utf8');
      source=checked(source,'export type EngineRideStatus =',
        "export type EngineRideStatus =\n  | { phase: 'graphics-failed'; reason: string }");
      source=checked(source,'const stage = createRideStage({ ...this.setup, conditions: this.conditions })',`
    let stage: RideRenderer | undefined
    try {
      stage = createRideStage({ ...this.setup, conditions: this.conditions })`);
      source=checked(source,'this.fallback = stage',`this.fallback = stage
    } catch {
      try { stage?.dispose() } catch {}
      this.options.onStatus({
        phase: 'graphics-failed',
        reason: reason + ' Three.js could not start. Check WebGL support in your browser.'
      })
      return
    }`);
      return {contents:source,loader:'ts'};
    });
  }
  build.onResolve({filter:/^apppath-software-ride$/},()=>({
    path:fileURLToPath(new URL('./software-ride.js',import.meta.url))
  }));
  // Running this Three.js scene through a CPU rasterizer can stall even
  // the pause controls. Use the ride's own reduced-effects path only for
  // known software renderers. Keep the hill, physics and controls intact.
  build.onLoad({filter:/\/hart-ski-hill\/src\/game\/world\/rideStage\.ts$/},({path})=>{
    let source="import {softwareRide} from 'apppath-software-ride';\n"+read(path,'utf8');
    source=checked(source,'private lastDraw = 0;',
      'private lastDraw = 0; private readonly software: ReturnType<typeof softwareRide>;');
    source=checked(source,'this.renderer.shadowMap.enabled = true;',[
      'this.software = softwareRide(this.renderer.getContext());',
      'if (this.software) lowPower = true;',
      'this.renderer.shadowMap.enabled = !this.software;',
    ].join('\n'));
    const draw='this.post.render(this.scene, this.camera)';
    source=checked(source,draw,'if (this.software) this.software.draw(() => '+draw+'); else '+draw);
    source=checked(source,'this.post.dispose();','this.software?.dispose(); this.post.dispose();');
    source=checked(source,'samples: lowPower ? 2 : 4','samples: this.software ? 0 : lowPower ? 2 : 4');
    source=checked(source,'paintSize: lowPower ? 1024 : 2048','paintSize: this.software ? 512 : lowPower ? 1024 : 2048');
    source=checked(source,'if (detail) {',[
      'if (this.software) {',
      '  pixelRatio = Math.min(0.8, pixelRatio);',
      '  detail = { ratio: pixelRatio, nearM: 36, farM: 350, shadowSize: 512, contactShading: false, reduceEffects: true };',
      '}',
      'if (detail) {',
    ].join('\n'));
    return {contents:source,loader:'ts'};
  });
  // React starts fetching the campus model before the browser finishes
  // compiling the 3D widget. Preserve cancellation when the user moves
  // away, and keep the existing fallback drawing and retry controls.
  build.onLoad({filter:/\/apps\/mobile\/src\/indoor\/useCampus\.ts$/},({path})=>{
    const source=read(path,'utf8');
    return {contents:checked(current ? outdoorPaths(source) : source,
      "else fail('The campus map took too long to open.')\n    }, 30000)",
      "else fail('The campus map took too long to open.')\n    }, 130000)"),loader:'ts'};
  });
  // The web preview can be decoding terrain and rendering the map on the
  // same CPU. Keep the source abort path for panning, unmounts and retries.
  // Allow time for three batches of the elevation loader's 30 s requests.
  build.onLoad({filter:/\/src\/components\/map\/cloudburst\/scene\.ts$/},({path})=>{
    const source=read(path,'utf8');
    return {contents:checked(source,'window.setTimeout(request.abort, 16000)',
      'window.setTimeout(request.abort, 96000)'),loader:'ts'};
  });
  const wheel='vendor/spinnerwheel/packages/spinner-wheel/src';
  build.onLoad({filter:/\/spinner-wheel\/src\/hooks\/useWinwheel\.ts$/},({path})=>{
    let source=read(path,'utf8');
    if(current&&path===join(repo,wheel,'hooks/useWinwheel.ts'))source=guardWheelIdle(source);
    const start='export function useWinwheel(options: UseWinwheelOptions): UseWinwheelReturn {';
    source=checked(source,start,'import {useDOMWindow} from "expo/dom";\n'+start+'\n  const document = useDOMWindow().document;');
    source=checked(source,'new Winwheel({','new Winwheel({ownerDocument:document,',2);
    return {contents:source,loader:'ts'};
  });
  build.onLoad({filter:/\/spinner-wheel\/src\/lib\/Winwheel\.js$/},({path})=>{
    let source=read(path,'utf8');
    // This is the app's only GSAP client. The wheel's host uses elapsed
    // wall time to detect failed animations. Keep its animation clock on
    // that timeline too, even if a browser misses a half-second of frames.
    const ticker="import { gsap } from 'gsap'";
    source=checked(source,ticker,ticker+'\ngsap.ticker.lagSmoothing(0)');
    source=checked(source,'document.getElementById(this.canvasId)',
      '(this.ownerDocument || document).getElementById(this.canvasId)',2);
    source=checked(source,'document.createElement(\'canvas\')','(this.ownerDocument || document).createElement(\'canvas\')');
    return {contents:source,loader:'js'};
  });
  build.onLoad({filter:/\/apps\/mobile\/src\/.*(?:DOM|SkiRide)\.tsx$/},({path})=>{
    let source=read(path,'utf8');
    if(!/^['"]use dom['"]/.test(source))return;
    const name=source.match(/export default function (\w+)\(/)?.[1];
    if(!name)throw Error('Check the Expo widget export in '+path);
    let css='';
    if(current&&name==='SkiRide'){
      // styleWidget registers the host's faces in this frame. The simulator
      // has its own font stack and reads --ride-font instead of inheriting.
      css=':root{--ride-font:var(--app-font)}';
      source=checked(source,"import { fieldRidePlan, localWorkerEntry, type RideDisplay } from './rideEngine'",
        "import { fieldRidePlan, type RideDisplay } from './rideEngine'\nimport { verifiedRideEntry } from 'apppath-ride-engine'");
      source=checked(source,'.then(({ hill, start }) => {','.then(async ({ hill, start }) => {');
      source=checked(source,'const plan = localWorkerEntry(','const plan = await verifiedRideEntry(');
      const start='const renderer = engineRideRenderer(plan, {';
      source=checked(source,start,'if (stop.signal.aborted) return\n        '+start);
      source=checked(source,"'failed' | 'loading'","'failed' | 'loading' | 'graphics-failed'");
      source=checked(source,'onStatus(next) {',
        "onStatus(next) {\n            if (next.phase === 'graphics-failed') return send('graphics-failed', next.reason)");
    }
    if(name==='WheelDOM'){
      const anchor='const [scale, setScale] = useState(0.5)';
      source=checked(source,anchor,anchor+'\n  const window=useDOMWindow()');
      css=['SpinButton','Canvas'].map(component=>
        read(join(repo,wheel,'components','SpinnerWheel'+component+'.css'),'utf8')).join('\n');
    }
    // TerrainPlan's utility classes and the map-pane-controls rules from
    // src/index.css don't cross the iframe boundary. Keep the zoom pair
    // above the interactive SVG with independent touch targets.
    if(name==='SceneDOM')css=`
      .map-pane-controls{position:absolute;bottom:6px;right:6px;display:flex;gap:4px}
      .map-pane-controls>button{position:relative;width:32px;height:32px}
      @media (pointer:coarse){
        .map-pane-controls{gap:8px}
        .map-pane-controls>button{width:36px;height:36px}
        .map-pane-controls>button::after{content:'';position:absolute;inset:-4px}
      }`;
    return {
      contents: source.replace('export default function ', 'function ') +
        '\nimport {isolateWidget,useDOMWindow} from "expo/dom";\n' +
        'export default isolateWidget(' + name + ', ' + JSON.stringify(name) + ', '+JSON.stringify(css)+');\n',
      loader:'tsx',
    };
  });
}
