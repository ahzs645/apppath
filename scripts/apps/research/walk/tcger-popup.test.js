// Set TCGER_SWIFTSHOT to a local SwiftShot 0.1.0 installation and run
// node --test scripts/apps/research/walk/tcger-popup.test.js. This test
// combines real SDK frame assembly and placement with deterministic
// stand-ins for the screen, renderer and app content. No network or UI.
import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
const shot=process.env.TCGER_SWIFTSHOT;
const sdk=shot&&resolve(shot,'repo/.build/dev/fw/swiftcanvas3/Sources/SwiftUI');
const options={skip:!shot&&'Provide a local SDK in TCGER_SWIFTSHOT'};
function source(name,patched=false){
  const file=resolve(sdk,name);
  if(!patched)return readFileSync(file,'utf8');
  return execFileSync('python3',['-B','-c',`
from pathlib import Path
import sys
from scripts.apps.research.swift_hold import hold_source
from scripts.apps.research.swift_ax import snapshot
file = Path(sys.argv[1])
source = hold_source(file, file.read_text())
print(snapshot(source) if file.name == 'Runtime.swift' else source)
`,file],{cwd:workspace,encoding:'utf8'});
}
function runSwift(...cases){
  const dir=mkdtempSync(resolve(tmpdir(),'tcger-menus-'));
  try{
    const file=resolve(dir,'menus.swift');
    return cases.map(harness=>{
      writeFileSync(file,harness,{mode:0o600});
      return execFileSync(resolve(shot,'toolchain/usr/bin/swift'),['-module-cache-path',dir,file],
        {encoding:'utf8',env:{...process.env,HOME:dir,TMPDIR:dir}});
    });
  }finally{
    rmSync(dir,{recursive:true,force:true});
  }
}
function block(source,start,end){
  const begin=source.indexOf(start),stop=source.indexOf(end,begin);
  assert(begin>=0&&stop>begin,'Unexpected SDK source around '+start);
  return source.slice(begin,stop);
}
function method(name,source){
  return '  func '+name+'(_ content: _SCLayoutNode) {\n        var rootNode = content\n'+
    block(source,'        var overlays: [','        let transitioning = ')+
    '        precondition(rootNode === self.rootNode)\n  }\n';
}

test('late context menus join the rendered and exported root exactly once',options,()=>{
  const original=source('Runtime/Runtime.swift');
  const layout=source('Layout/LayoutNode.swift');
  const patched=source('Runtime/Runtime.swift',true);
  const harness=`
import Foundation
struct ProposedViewSize {
    let size: CGSize
    init(_ size: CGSize) { self.size = size }
}
struct Insets {
    let bottom = CGFloat(21), top = CGFloat(62), leading = CGFloat(0)
    let horizontal = CGFloat(0)
}
let _scScreenRect = CGRect(x: 0, y: 0, width: 402, height: 874)
var _scKeyboardHeight = CGFloat(0)
final class Renderer { var names:[String] = [] }
typealias LayoutNode = _SCLayoutNode
class _SCLayoutNode {
    let path: String
    var frame = CGRect.zero, safeRect = CGRect.infinite
    var placed = false
    var proposal = ProposedViewSize(.zero)
    var children:[_SCLayoutNode] { [] }
    var duringSize: (() -> Void)?
    var duringPlacement: (() -> Void)?
    var placements = 0
    init(path: String) { self.path = path }
    func sizeThatFits(_ p: ProposedViewSize) -> CGSize { computeSize(p) }
    func computeSize(_ p: ProposedViewSize) -> CGSize { duringSize?(); return p.size }
    func layoutChildren() { placements += 1; duringPlacement?() }
    func render(_ r: Renderer) { precondition(placed); r.names.append(path) }
${block(layout,'    final func place(_ rect: CGRect','    /// Convenience: place')}}
${block(original,'final class _SCRootNode:','\n}\n')}
}

func _scResolvePresentation(_ node: LayoutNode) -> LayoutNode { node }
final class Graph {
    var presentations: [LayoutNode] = []
    var popups: [() -> LayoutNode] = []
    var commits = 0
    func endFrame() { commits += 1 }
}
final class Runtime {
    let safeArea = Insets()
    let keyboardHeight = CGFloat(0)
    let screenSize = _scScreenRect.size
    let graph = Graph()
    var rootNode: _SCLayoutNode?
${method('before',original)}${method('after',patched)}
}

// All combinations of a parent sheet, early menu, lazy registration
// during sizing, lazy registration during placement, and a nested popup.
func exercise(_ bits: Int, patched: Bool) {
    let rt = Runtime()
    let g = rt.graph
    let content = LayoutNode(path:"content")
    let pane = LayoutNode(path:"sheet")
    let existing = LayoutNode(path:"early")
    let measured = LayoutNode(path:"measured")
    let placed = LayoutNode(path:"placed")
    let nested = LayoutNode(path:"nested")
    let hasSheet = bits & 1 != 0
    var expected = ["content"]
    if hasSheet { g.presentations = [pane]; expected.append("sheet") }
    if bits & 2 != 0 { g.popups.append { existing }; expected.append("early") }
    if bits & 4 != 0 {
        content.duringSize = { g.popups.append { measured } }
        if patched { expected.append("measured") }
    }
    if bits & 8 != 0 {
        let parent = hasSheet ? pane : content
        parent.duringPlacement = { g.popups.append { placed } }
        if patched { expected.append("placed") }
        if bits & 16 != 0 {
            placed.duringPlacement = { g.popups.append { nested } }
            if patched { expected.append("nested") }
        }
    }
    let frame = patched ? rt.after : rt.before
    frame(content)
    let root = rt.rootNode!
    let renderer = Renderer()
    root.render(renderer)
    precondition(renderer.names == expected)
    precondition(root.placed && root.frame == content.frame && root.safeRect == content.safeRect)
    precondition(root.proposal.size == content.proposal.size && g.commits == 1)
    precondition(content.placements == 1)
    if expected.count == 1 { precondition(root === content) }
    else { precondition(root.children.map { $0.path } == expected) }
    for node in [pane,existing,measured,placed,nested] {
        let visible = expected.contains(node.path)
        precondition(node.placements == (visible ? 1 : 0))
        if visible {
            precondition(node.frame == _scScreenRect && node.safeRect == _scScreenRect)
        }
    }
    g.presentations.removeAll()
    g.popups.removeAll()
    let next = LayoutNode(path:"dismissed")
    frame(next)
    precondition(rt.rootNode === next && g.commits == 2)
}
for bits in 0..<32 {
    exercise(bits,patched:false)
    exercise(bits,patched:true)
}
print("32 before/after comparisons passed, including late and nested menus, placement count, drawing order, root geometry and dismissal.")
`;
  const [output]=runSwift(harness);
  assert.match(output,/32 before\/after comparisons passed/);
});

// Exercise the SDK's concrete hit handlers with independent event and paint
// clocks. A busy WebAssembly frame can be late even after the finger lifts.
test('the long press owns the tap without changing drags and cancellations',options,()=>{
  const definition=(file,prefix)=>block(file,prefix,'\n}')+'\n}';
  const interaction=source('Render/Renderer.swift'),button=source('Controls/Button.swift');
  const harness=patched=>{
    const runtime=source('Runtime/Runtime.swift',patched);
    const picker=source('Controls/Picker.swift',patched);
    return `
import Foundation
${definition(interaction,'public class _SCInteraction')}
${definition(runtime,'struct _SCPointerState')}
${definition(button,'final class _SCPressState')}
${definition(button,'final class _SCButtonInteraction')}
${definition(picker,'final class _SCContextMenuInteraction')}
${block(picker,'final class _SCContextMenuState ','\n')}
final class Platter {
  func dragHighlight(_ point: CGPoint) {}
  func dragRelease(_ point: CGPoint) {}
}
final class _SCPopupState {
  var pressed = -1
  var open = false
  var platter: Platter?
}
func _scOpenPopup(_ m: _SCPopupState){ m.open.toggle() }
final class Host {
  var clock: Double=0
  var haptics=0
  func now()->Double { clock }
  func haptic(_ value:String){ haptics += 1 }
}
let _scHost=Host()
var invalidations=0
func _scScheduleInvalidate(){ invalidations += 1 }
final class Renderer {
  var chain=[_SCInteraction]()
  func hitTest(_ p: CGPoint) -> [_SCInteraction]? { chain }
}
final class Scroller: _SCInteraction {
  var drags=0
  override func wantsDrag(dx:CGFloat,dy:CGFloat)->Bool { true }
  override func pointerUp(_ p:CGPoint,_ start:CGPoint,_ t:Double,inside:Bool){drags+=1}
}
var _scCurrentRuntime: Runtime?
final class Runtime {
  var lastRenderer:Renderer?=Renderer()
  var animators=[String: ()->Bool]()
  var pointers=[Int:_SCPointerState]()
  func frame(){
    for (k, tick) in animators where !tick() { animators[k] = nil }
  }
${block(runtime,'    public func pointerDown(id:','    public func wheel(x:')}
}
func check(_ name:String, duration:Double, timing:Double?=nil, shift:CGFloat=0,
    cancel:Bool=false, context:Bool=true, scroll:Bool=false, button:Bool=true, enabled:Bool=true) {
  let runtime=Runtime()
  _scCurrentRuntime=runtime
  _scHost.clock=0
  _scHost.haptics=0
  invalidations=0
  let menu=_SCPopupState()
  let pressed=_SCPressState()
  var taps=0
  let b=_SCButtonInteraction(action:{ taps += 1 }, state:pressed)
  let m=_SCContextMenuInteraction(state:menu,press:_SCContextMenuState())
  m.isEnabled=enabled
  let drag=Scroller()
  let r=runtime.lastRenderer!
  if button { r.chain.append(b) }
  if context { r.chain.append(m) }
  if scroll { r.chain.append(drag) }
  runtime.pointerDown(id:1,x:0,y:0,t:4000)
  let scheduled=invalidations > 0
  if shift != 0 { runtime.pointerMove(id:1,x:shift,y:0,t:4015) }
  if let tick=timing { _scHost.clock=tick; runtime.frame() }
  _scHost.clock=duration
  runtime.pointerUp(id:1,x:shift,y:0,t:4000+duration,cancelled:cancel)
  _scHost.clock=duration+2000
  runtime.frame()
  precondition(!pressed.pressed && runtime.pointers.isEmpty && runtime.animators.isEmpty)
  precondition(_scHost.haptics == (menu.open ? 1:0))
  print(name,taps,menu.open ? 1:0,drag.drags,scheduled ? 1:0)
}
check("quick",duration:80)
check("boundary",duration:499,timing:480)
check("hold",duration:750,timing:502)
check("threshold",duration:500)
check("delayed",duration:750,timing:391)
check("drift",duration:750,timing:499,shift:10)
check("moved",duration:750,timing:503,shift:11)
check("cancel",duration:490,timing:448,cancel:true)
check("cancelled-after-deadline",duration:750,cancel:true)
check("scroll",duration:750,timing:510,shift:30,scroll:true)
check("ordinary",duration:750,timing:506,context:false)
check("disabled",duration:750,timing:510,enabled:false)
check("plain",duration:705,timing:509,button:false)
`;
  };
  const [before,after]=runSwift(harness(false),harness(true)).map(out=>
    Object.fromEntries(out.trim().split('\n').map(line=>{
      const [name,...counts]=line.split(' ');
      return [name,counts.map(Number)];
    })));
  // Tuple order is normal action, menu opened, drag handled, frame queued.
  for(const name of ['quick','boundary','moved','cancel','cancelled-after-deadline','scroll','ordinary','disabled']){
    assert.deepEqual(after[name],before[name],name);
  }
  for(const name of ['threshold','delayed','drift','hold','plain']){
    assert.deepEqual(after[name],[0,1,0,1],name);
  }
  assert.equal(Object.keys(after).length,13);
  assert.deepEqual(before.hold,[1,1,0,1]);
  assert.deepEqual(before.delayed,[1,0,0,1]);
  assert.deepEqual(after.scroll,[0,0,1,1]);
});
