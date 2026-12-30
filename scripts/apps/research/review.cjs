// Source links, test results and limitations shared by the lab and the small report.
const path=require('node:path');
const fs=require('node:fs');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const matrix=name=>read(path.join(__dirname,'../../lab/support',name+'.json'));
const research=[
 ['UIKitWeb + AppPath','iamcgn/swiftui-web','46bd840','PGMaps used its Swift tab callbacks and UIKitWeb sheet sizes. The guide covers all '+require('../pgmaps/inventory.cjs').project+' projects in the published index. TCGer created a binder and updated its dashboard after a card was added.','The map, gestures and symbol artwork use browser components. The TCGer preview uses selected Swift views and sample data.','pair','Try both'],
 ['SwiftAnywhere','Lxvi101/SwiftAnywhere','v0.1.0','All five tabs opened in the adapted iOS target. Adding Black Lotus to a new binder raised the copy count from 12 to 13. Reopening the new wishlist showed 1 of 1 owned. All 15 UIKit samples compiled.','The original build hit 21 diagnostics on the first attempt. The local port adapts navigation and unavailable APIs. Scan reports that it needs a camera.','project','Try app'],
 ['isim','kolabs-dev/isim','v0.36.0','The Swift dashboard went from 12 copies and $129 to 13 and $143. All four PGMaps tabs rendered with their original symbol names. We tested 20 states on Linux.','The PGMaps tab delegate needs an NSObject coordinator. Live input requires a local Linux process. The full project test is listed separately.','isim','See isim'],
 ['TCGer in isim','kolabs-dev/isim','v0.36.0','The adapted 261-file iOS project opened all five tabs. In 34 additional checks we verified the saved binder, wishlist and bulk addition. The collection grew to 13 copies after adding a card. A wishlist alone kept the starting 12.','The original sources hit 86 compiler errors with project settings. The port uses bundled sample data and substitute icons. App Intents, live camera capture and card recognition are unavailable.','iosbuilds','Compare'],
 ['Cacao + AppPath SVG','PureSwift/Cacao','44cd7c3','We wrote a browser renderer for Cacao. It runs both the staged dashboard and the shared card and transit test. All 399 tests in our headless Linux configuration passed.','Cacao implements SwiftUI. The browser port uses English text, default text size and substitute icons. It omits desktop services and preview macros.','svg','Try SVG'],
 ['Rune preview + AppPath HTML','timsonner/swiftui-rune-preview','0b2fa3a','The Swift scene runs as WebAssembly. Our HTML presenter handled card edits, both binders, the pricing switch and the card and transit test.','The UIKit module exposes placeholder types and passed 0 of 15 checks. The adapted SwiftUI views use our HTML layout and substitute icons.','dom','Try HTML'],
 ['OpenUIKit','Vercantez/openuikit','f039b1a','All 15 UIKit examples compiled. Our Linux test selected all four PGMaps tabs. Template images filled in missing icons.','Two direct touches triggered a button, but two programmatic primary actions returned zero callbacks. No top-level license was present in this checkout.','icons','See icons'],
 ['QuillUI','Lore-Hex/QuillUI','006b072','All 15 examples compiled. Button callbacks, a text edit event, constraints and navigation worked in the Linux test.','The PGMaps tab methods require UITabBarDelegate and selectedImage. This build lacked both. No complete app ran.','runtime','See calls'],
 ['ios-runtime','spyboy-dev/ios-runtime','9513dd7','The Linux library passed 250 test runs. Our Rust sample added a card, saved a stop, reversed both actions, edited a field, navigated and selected four tab items.','Four of eight original symbol names resolved. We added template images and dispatched the tab selection from the hit position. No iOS app binary ran.','rust','See Rust'],
 ['Perry','MillerTechnologyPeru/Perry','6f52363','Its Swift layout solver placed the view at 12, 18, 120, 44 and rejected a conflicting required constraint. Its bounce settled in 27 frames at 60 Hz.','We exercised the layout and scrolling libraries on Linux. Testing an iOS binary would require a separate runtime setup.','','Library test'],
 ['SwiftAnywhere tabs','Lxvi101/SwiftAnywhere','v0.1.0','The original PGMaps callbacks switched tabs. Templates replaced the missing selected symbol in the tested bar.','This was an isolated UIKit run. It did not load the Expo app or a native map.','shoticons','See bar'],
 ['MyOpenSim','colin4k/MyOpenSim','e82425c','The React Native client reached the demo dashboard, Binders and First editions. The iOS and Android counter tests passed. A local adapter drew 14 dashboard icons.','Uses Metro and temporary services. Card artwork was incomplete and long descriptions clipped. This test used the separate React Native project.','rh','See client'],
 ['Isomer','AttilaTheFun/isomer','68b33f3','The Linux driver edited a card and saved a stop. With an explicit vertical stack in the binder, the Sunburst tap raised the total to $143.','The original rows overlapped. This SwiftUI test needed Combine, a substitute background and a small layout change. The replay uses browser fonts.','sheets','See rows'],
 ['SwiftOpenUI','codelynx/SwiftOpenUI','128c53f','A browser calculator returned 12 for 7 + 5. The shared SwiftUI test changed the price, saved the stop, then undid both actions.','Enabled the web backend in a Linux manifest and omitted glass styles. The browser exercise is a small SwiftUI sample.','tests','Try test'],
 ['StateUI','idexus/StateUI','40e1edc','The original example compiled to WebAssembly and handled text entry and two button taps. Our port of the card and transit test passed six states including a 320-point phone and dark mode.','StateUI uses its own Swift components. UIKit and SwiftUI apps need a port.','stateui','Try sample'],
 ['SimuWeb','alexandrius/simuweb','682cb40','A browser guest booted and returned ARM64 Linux kernel output, Debian 13 release data and a test marker.','No iOS app ran. Testing an iOS target requires a compatible Simulator build and Apple runtime.','guest','See boot'],
 ['OpenPeach','Indosaram/openpeach','23f4952','Rebuilt UIKit for WebAssembly on December 30, 2026. Six of the 15 examples compiled, the same result as the two earlier revisions.','This set still found gaps in actions, constraints, stack views, collections, alerts, storyboards and glass.','matrix','See probes'],
 ['peek','kimikr/peek','Source review','Builds previews on Linux and renders with Apple’s SwiftUI on an iPhone. Useful for a visual reference.','Needs the iOS SDK, a provisioned device and the host app. No iPhone was attached here.','','Review only'],
 ['sim-remote','plu/sim-remote','Source review','Streams a running Apple simulator and sends browser input to the Mac. This can provide an iOS reference image.','Requires a Mac and Xcode. This Linux lab could review the source only.','','Review only'],
 ['Simcast','simcast-dev/simcast','Source review','Another way to share the display of an iOS Simulator in a browser.','The iOS app still runs on a Mac. No Simulator host was connected.','','Review only'],
 ['simmer','joshdholtz/simmer','Source review','Provides browser access to a simulator on a Mac.','No Mac was available for testing.','','Review only'],
];
const more={
  swiftboard:['Swiftboard compiled 7 of 15 snippets in its separate platform module.','matrix','See checks'],
  piki:['Linux PikiUIKit compiled 5 of 15. The test frame did not change after activating constraints.','matrix','See checks'],
  websim:['Earlier AppPath testing ran a compiled ARM64 sample with Objective-C actions.','','Earlier test'],
  wasmany:['Earlier AppPath testing ran the compiled Records sample. The project also documents storyboard metadata.','','Earlier test'],
  dom:['Earlier AppPath testing ran an Embedded Swift demo with browser elements.','','Earlier test'],
  peach:['The vendor describes a UIKit runtime for existing iOS projects. I did not test its proprietary SDK.','','Review only'],
  crossswift:['The Linux and Windows toolkit has desktop controls. Its browser build exposes SwiftUI.','','Review only'],
  openswiftui:['The project implements SwiftUI and can integrate with UIKit where Apple provides it.','','Review only'],
};
const previous=matrix('projects').filter(p=>more[p.id]).map(p=>{
  const [summary,action,label]=more[p.id];
  const revision=p.repo.includes('/tree/')?p.repo.split('/tree/').pop().slice(0,7):'Vendor site';
  return [p.name,p.repo,revision,summary,p.limits,action,label];
});
research.push(...previous);
research.push(['iOS Android Runtime','Kreijstal/ios-android-runtime','Source review',
  'The Linux port documents a UILabel tree and a Hello World fixture. Its runtime targets ARM64.',
  'The available machine is x86-64. The sample requires an iOS cross-toolchain, an ARM64 sysroot and QEMU. No full SwiftUI app was verified.','','Review only']);
const columns={
  canvas:'UIKitWeb',swift:'SwiftAnywhere',open:'OpenPeach',openkit:'OpenUIKit',quill:'QuillUI',
  scene:'Rune preview',swiftboard:'Swiftboard',piki:'Piki',isim:'isim · 17',isim26:'isim · 26'
};
module.exports=function report(trial){
  const src=name=>read(path.join(trial,name));
  const select=dir=>Object.fromEntries(src(dir+'/results.json').map(row=>[row.key,row.result]));
  const sets=Object.fromEntries(Object.entries({swift:'type',open:'op',openkit:'openkit',quill:'quill',
    scene:'rune',isim:'isim',isim26:'isim/ios26'}).map(([id,dir])=>[id,select(dir)]));
  const wasm=matrix('wasm');
  const linux=matrix('linux');
  const probes=matrix('probes').map(({title,src,key},i)=>{
    const values=Object.fromEntries(Object.entries(sets).map(([name,checks])=>[name,checks[key]]));
    const row={name:title,src,...values,canvas:wasm.UIKitWeb[i],swiftboard:wasm.Swiftboard[i],piki:linux.Piki.checks[i]};
    if(!Object.keys(columns).every(name=>row[name]))throw new Error('Incomplete results for '+key);
    return row;
  });
  const behavior=['canvas','openkit','quill','isim'].map(key=>src(key+'/runtime.json'));
  return {columns,probes,behavior,research};
};
