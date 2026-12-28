//go:build js && wasm

// A narrow WasmAny worker for the same local ARM64 fixture as the Web Sim pane.
package main

import (
	"encoding/json"
	"syscall/js"

	"github.com/felix021/wasmany/pkg/ios/frameworks"
	"github.com/felix021/wasmany/pkg/ios/macho"
	"github.com/felix021/wasmany/pkg/ios/mem"
	"github.com/felix021/wasmany/pkg/ios/objc"
)

func boot(ipa []byte) (*frameworks.Env, error) {
	memory := mem.New()
	rt := objc.New(memory)
	fs := frameworks.NewVFS("")
	binary, name, err := fs.MountIPA(ipa)
	if err != nil {
		return nil, err
	}
	env := frameworks.NewEnv(rt, fs)
	image, err := macho.Load(binary, memory, rt.ResolveMachODataSymbol)
	if err != nil {
		return nil, err
	}
	if err := rt.AttachImage(image); err != nil {
		return nil, err
	}
	rt.CPU.MaxSteps = 80_000_000
	if err := rt.RunInitAndLoad(); err != nil {
		return nil, err
	}
	argv := memory.Calloc(2, 8)
	memory.Write64(argv, memory.AllocCString(fs.BundleDir+"/"+name))
	_, err = rt.CPU.Call(image.EntryPoint, 1, argv)
	return env, err
}

func main() {
	guest := js.Global().Get("recordsIPA")
	ipa := make([]byte, guest.Length())
	js.CopyBytesToGo(ipa, guest)
	env, err := boot(ipa)
	if err != nil {
		panic(err)
	}
	draw := func() {
		snapshot, err := json.Marshal(env.ExportUI().Root)
		if err != nil {
			panic(err)
		}
		js.Global().Call("postMessage", string(snapshot))
	}
	js.Global().Set("onmessage", js.FuncOf(func(_ js.Value, args []js.Value) any {
		env.TapView(uint64(args[0].Get("data").Float()))
		draw()
		return nil
	}))
	draw()
	select {}
}
