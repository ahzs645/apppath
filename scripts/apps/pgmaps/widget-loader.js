// Expo DOM renders into its own document on iOS. Keep React and event
// dispatch in the host, and look up the canvas in the owning document.
// Passing ownerDocument through Winwheel's options scopes this per
// widget, including when two previews mount the same generated id.
import {readFileSync as read} from 'node:fs';
import {join} from 'node:path';

function checked(source,before,after,n=1){
  if(source.split(before).length!==n+1)throw Error('Review widget bridge for '+before);
  return source.replaceAll(before,after);
}
export function widgets(build,repo) {
  // React starts fetching the campus model before the browser finishes
  // compiling the 3D widget. Preserve cancellation when the user moves
  // away, and keep the existing fallback drawing and retry controls.
  build.onLoad({filter:/\/apps\/mobile\/src\/indoor\/useCampus\.ts$/},({path})=>{
    const source=read(path,'utf8');
    return {contents:checked(source,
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
