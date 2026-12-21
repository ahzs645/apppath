(() => {
  // .runtimes/lab-web-sim/runtime/oil-refs.mjs
  function oilRefs({ preserveNull = false } = {}) {
    const refs2 = [void 0];
    const pin = (value2) => value2 === void 0 || !preserveNull && value2 === null ? 0 : refs2.push(value2) - 1;
    function call(fn, ...args) {
      const mark = refs2.length;
      try {
        return fn(...args.map(pin));
      } finally {
        refs2.length = mark;
      }
    }
    function value(fn, ...args) {
      return call((...handles) => refs2[fn(...handles)], ...args);
    }
    const invoke = (i, key, ...args) => pin(refs2[i][key](...args.map((j) => refs2[j])));
    const methods = { invoke0: invoke, invoke1: invoke, invoke2: invoke, invoke3: invoke };
    const access2 = {
      prop: (i, k) => pin(refs2[i]?.[k]),
      put: (i, k, v) => {
        refs2[i][k] = refs2[v];
      },
      number: (i, k) => Number.isSafeInteger(refs2[i]?.[k]) ? refs2[i][k] : 0,
      put_number: (i, k, n) => {
        refs2[i][k] = n;
      },
      text: pin,
      boolean_ref: pin,
      signed_ref: pin,
      is_boolean: (i) => typeof refs2[i] === "boolean",
      format: (pattern, ...args) => pin(pattern.replace(/%([1-3])/g, (_, n) => refs2[args[n - 1]])),
      is_text: (i, s) => refs2[i] === s,
      truth: (i) => !!refs2[i],
      same: (a, b) => refs2[a] === refs2[b],
      same_field: (a, b, k) => refs2[a]?.[k] === refs2[b]?.[k],
      replace: (i, j, v) => {
        refs2[i][j] = refs2[v];
      },
      size: (i) => refs2[i]?.length ?? 0,
      item: (i, j) => pin(refs2[i][j]),
      object: () => pin({}),
      new_map: () => pin(/* @__PURE__ */ new Map()),
      map_get: (i, key) => pin(refs2[i].get(refs2[key])),
      map_set: (i, key, value2) => refs2[i].set(refs2[key], refs2[value2]),
      map_delete: (i, key) => refs2[i].delete(refs2[key]),
      map_clear: (i) => refs2[i].clear(),
      map_keys: (i) => pin([...refs2[i].keys()]),
      map_values: (i) => pin([...refs2[i].values()]),
      map_size: (i) => refs2[i].size,
      concat: (a, b) => pin(refs2[a] + refs2[b]),
      map_has: (i, key) => refs2[i].has(refs2[key]),
      entries: (i) => pin(Object.fromEntries(refs2[i])),
      put_bool: (i, k, v) => {
        refs2[i][k] = v;
      },
      put_null: (i, k) => {
        refs2[i][k] = null;
      },
      includes: (i, term) => refs2[i].includes(refs2[term]),
      copy: (i) => pin({ ...refs2[i] }),
      keys: (i) => pin(Object.keys(refs2[i])),
      drop_key: (i, k) => {
        delete refs2[i][refs2[k]];
      },
      has_prefix: (i, s) => refs2[i].startsWith(s),
      array: () => pin([]),
      join: (i, s) => pin(refs2[i].join(s)),
      integer: pin,
      is_integer: (i) => Number.isSafeInteger(refs2[i]),
      is_date: (i) => refs2[i] instanceof Date,
      is_array: (i) => Array.isArray(refs2[i]),
      is_string: (i) => typeof refs2[i] === "string",
      append: (i, v) => refs2[i].push(refs2[v]),
      slice: (i, start, end) => pin(refs2[i].slice(start, end)),
      code_unit: (i, index) => refs2[i].charCodeAt(index),
      lower: (i) => pin(refs2[i].toLowerCase()),
      stringify: (i) => pin(String(refs2[i])),
      by_key: (i, k) => pin(refs2[i][refs2[k]])
    };
    return { refs: refs2, pin, call, value, access: access2, methods };
  }

  // .runtimes/lab-web-sim/runtime/oil-host.mjs
  var text = typeof TextEncoder === "function" ? new TextEncoder() : null;
  var decoder = typeof TextDecoder === "function" ? new TextDecoder() : null;
  function unpack(encoded) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(encoded);
    if (typeof atob === "function") return Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const out = new Uint8Array(encoded.replace(/=+$/, "").length * 3 >> 2);
    let n = 0, bits = 0, offset = 0;
    for (const c of encoded) {
      if (c === "=") break;
      n = n << 6 | alphabet.indexOf(c);
      bits += 6;
      if (bits >= 8) out[offset++] = n >> (bits -= 8);
    }
    return out;
  }
  function signatures(module) {
    const data = new Uint8Array(WebAssembly.Module.customSections(module, "oil.abi")[0]);
    if (data[0] !== 1) throw new Error("Unsupported Oil interface");
    let pos = 1;
    const read = ({ name }) => {
      const arity = data[pos++], output = data[pos++], inputs = data.subarray(pos, pos += arity);
      return { name, inputs, output };
    };
    const imports = WebAssembly.Module.imports(module).map(read);
    const exports = WebAssembly.Module.exports(module).filter((item) => item.kind === "function").map(read);
    if (pos !== data.length) throw new Error("Inconsistent Oil interface");
    const sections = WebAssembly.Module.customSections(module, "oil.literal-pages");
    const pages = sections.length ? new Uint8Array(sections[0])[0] : 1;
    if (sections.length > 1 || sections.length && sections[0].byteLength !== 1 || !(pages >= 1 && pages <= 4))
      throw new Error("Invalid Oil literal page count");
    const bounds = WebAssembly.Module.customSections(module, "oil.workspace-pages");
    const capacity = bounds.length && bounds[0].byteLength === 2 ? new DataView(bounds[0]).getUint16(0, true) : 512;
    if (bounds.length && (bounds.length !== 1 || capacity <= 512 || capacity > 2048))
      throw new Error("Invalid Oil workspace page count");
    return { imports, exports, workspace: (pages + 1) * 65536, capacity: capacity * 8192 };
  }
  var span = 3;
  var word = 4;
  var signed = 8;
  var unit = 64;
  var unsigned = 126;
  var boolean = 127;
  var spanLen = Array.from({ length: 129 }, (_, i) => BigInt(i) << 32n);
  var hostUnit = () => {
  };
  var hostBool = (n) => !!n;
  var hostSigned = Number;
  var hostUnsigned = (n) => n < 0n ? Number(BigInt.asUintN(64, n)) : Number(n);
  var hostUnknown = () => {
    throw new TypeError("Unknown Oil result type");
  };
  var oilUnit = () => {
  };
  var oilBool = (v) => v ? 1 : 0;
  var oilWord = (v) => v >>> 0;
  var oilInt = BigInt;
  var oilUnknown = () => {
    throw new TypeError("Unknown Oil parameter type");
  };
  function isInt(t) {
    return t === unsigned || t === signed;
  }
  function allInt(inputs) {
    for (let i = 0; i < inputs.length; i++) if (!isInt(inputs[i])) return false;
    return true;
  }
  function hasSpan(inputs) {
    for (let i = 0; i < inputs.length; i++) if (inputs[i] === span) return true;
    return false;
  }
  function oilModule(encoded) {
    let module, abi;
    return (host = {}) => {
      module ??= new WebAssembly.Module(unpack(encoded));
      abi ??= signatures(module);
      let memory, page0, cursor = 0;
      const { workspace } = abi;
      const literals = /* @__PURE__ */ new Map();
      function readSpan(n) {
        const cached = literals.get(n);
        if (cached !== void 0) return cached;
        if (n >= 0n && n < 0x100000000n) {
          const first2 = Number(n);
          if (first2 > memory.length) throw new RangeError("Invalid Oil string");
          if (first2 >= 65536 && first2 <= workspace) literals.set(n, "");
          return "";
        }
        const first = Number(n & 0xffffffffn), size = Number(n >> 32n);
        if (size < 0 || first + size > memory.length) throw new RangeError("Invalid Oil string");
        const part = memory.subarray(first, first + size);
        const result = decoder ? decoder.decode(part) : decodeURIComponent(Array.from(part, (v) => "%" + v.toString(16).padStart(2, "0")).join(""));
        if (first >= 65536 && first + size <= workspace) literals.set(n, result);
        return result;
      }
      function writeSpan(value) {
        const start = cursor;
        if (typeof value === "string") {
          const len2 = value.length;
          if (len2 === 0) return start === 0 ? 0n : BigInt(start);
          if (len2 <= 128 && start + len2 <= 65536) {
            let i = 0;
            for (; i < len2; i++) {
              const c = value.charCodeAt(i);
              if (c > 127) break;
              memory[start + i] = c;
            }
            if (i === len2) {
              cursor = start + len2;
              return start === 0 ? spanLen[len2] : spanLen[len2] | BigInt(start);
            }
          }
          if (text?.encodeInto) {
            const { read, written } = text.encodeInto(value, start === 0 ? page0 : memory.subarray(start, 65536));
            if (read !== len2) throw new RangeError("Oil input spans exceed 64 KiB");
            cursor = start + written;
            return written <= 128 && start === 0 ? spanLen[written] : BigInt(written) << 32n | BigInt(start);
          }
          const bytes = Uint8Array.from(unescape(encodeURIComponent(value)), (c) => c.charCodeAt(0));
          if (start + bytes.length > 65536) throw new RangeError("Oil input spans exceed 64 KiB");
          memory.set(bytes, start);
          cursor = start + bytes.length;
          return BigInt(bytes.length) << 32n | BigInt(start);
        }
        if (!ArrayBuffer.isView(value) || value.BYTES_PER_ELEMENT !== 1) throw new TypeError("Oil expects a string or byte view");
        const len = value.length;
        if (start + len > 65536) throw new RangeError("Oil input spans exceed 64 KiB");
        memory.set(value, start);
        cursor = start + len;
        return len <= 128 && start === 0 ? spanLen[len] : BigInt(len) << 32n | BigInt(start);
      }
      function hostConv(t) {
        if (t === unsigned) return hostUnsigned;
        if (t === signed) return hostSigned;
        if (t === boolean) return hostBool;
        if (t === span) return readSpan;
        if (t === unit) return hostUnit;
        return hostUnknown;
      }
      function oilConv(t) {
        if (t === unsigned || t === signed) return oilInt;
        if (t === boolean) return oilBool;
        if (t === word) return oilWord;
        if (t === span) return writeSpan;
        if (t === unit) return oilUnit;
        return oilUnknown;
      }
      function wrapImport(invoke, inputs, output) {
        const n = inputs.length;
        const out = oilConv(output);
        if (n === 0) {
          if (output === unit) return () => {
            invoke();
          };
          if (isInt(output)) return () => BigInt(invoke());
          if (output === boolean) return () => invoke() ? 1 : 0;
          return () => out(invoke());
        }
        if (n === 1 && inputs[0] === unsigned) {
          if (output === unsigned || output === signed) return (a) => BigInt(invoke(a < 0n ? Number(BigInt.asUintN(64, a)) : Number(a)));
          if (output === unit) return (a) => {
            invoke(a < 0n ? Number(BigInt.asUintN(64, a)) : Number(a));
          };
          if (output === boolean) return (a) => invoke(a < 0n ? Number(BigInt.asUintN(64, a)) : Number(a)) ? 1 : 0;
          return (a) => out(invoke(a < 0n ? Number(BigInt.asUintN(64, a)) : Number(a)));
        }
        if (n === 2 && inputs[0] === unsigned && inputs[1] === unsigned) {
          if (output === unsigned || output === signed) return (a, b) => BigInt(invoke(a < 0n ? Number(BigInt.asUintN(64, a)) : Number(a), b < 0n ? Number(BigInt.asUintN(64, b)) : Number(b)));
          if (output === unit) return (a, b) => {
            invoke(a < 0n ? Number(BigInt.asUintN(64, a)) : Number(a), b < 0n ? Number(BigInt.asUintN(64, b)) : Number(b));
          };
          if (output === boolean) return (a, b) => invoke(a < 0n ? Number(BigInt.asUintN(64, a)) : Number(a), b < 0n ? Number(BigInt.asUintN(64, b)) : Number(b)) ? 1 : 0;
        }
        const c = Array.from(inputs, hostConv);
        if (output === unit) {
          if (n === 1) {
            const c0 = c[0];
            return (a) => {
              invoke(c0(a));
            };
          }
          if (n === 2) {
            const c0 = c[0], c1 = c[1];
            return (a, b) => {
              invoke(c0(a), c1(b));
            };
          }
          if (n === 3) {
            const c0 = c[0], c1 = c[1], c2 = c[2];
            return (a, b, d) => {
              invoke(c0(a), c1(b), c2(d));
            };
          }
          if (n === 4) {
            const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3];
            return (a, b, d, e) => {
              invoke(c0(a), c1(b), c2(d), c3(e));
            };
          }
          if (n === 5) {
            const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3], c4 = c[4];
            return (a, b, d, e, f) => {
              invoke(c0(a), c1(b), c2(d), c3(e), c4(f));
            };
          }
          if (n === 6) {
            const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3], c4 = c[4], c5 = c[5];
            return (a, b, d, e, f, g) => {
              invoke(c0(a), c1(b), c2(d), c3(e), c4(f), c5(g));
            };
          }
          return (...args) => {
            for (let i = 0; i < n; i++) args[i] = c[i](args[i]);
            invoke(...args);
          };
        }
        if (n === 1) {
          const c0 = c[0];
          return (a) => out(invoke(c0(a)));
        }
        if (n === 2) {
          const c0 = c[0], c1 = c[1];
          return (a, b) => out(invoke(c0(a), c1(b)));
        }
        if (n === 3) {
          const c0 = c[0], c1 = c[1], c2 = c[2];
          return (a, b, d) => out(invoke(c0(a), c1(b), c2(d)));
        }
        if (n === 4) {
          const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3];
          return (a, b, d, e) => out(invoke(c0(a), c1(b), c2(d), c3(e)));
        }
        if (n === 5) {
          const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3], c4 = c[4];
          return (a, b, d, e, f) => out(invoke(c0(a), c1(b), c2(d), c3(e), c4(f)));
        }
        if (n === 6) {
          const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3], c4 = c[4], c5 = c[5];
          return (a, b, d, e, f, g) => out(invoke(c0(a), c1(b), c2(d), c3(e), c4(f), c5(g)));
        }
        return (...args) => {
          for (let i = 0; i < n; i++) args[i] = c[i](args[i]);
          return out(invoke(...args));
        };
      }
      function wrapExport(call, inputs, output) {
        const n = inputs.length;
        const out = hostConv(output);
        if (n === 0) {
          if (output === unit) return () => {
            call();
          };
          if (output === boolean) return () => !!call();
          if (output === signed) return () => Number(call());
          if (output === unsigned) return () => {
            const r = call();
            return r < 0n ? Number(BigInt.asUintN(64, r)) : Number(r);
          };
          if (output === span) return () => readSpan(call());
          return () => out(call());
        }
        if (!hasSpan(inputs)) {
          if (allInt(inputs)) {
            if (n === 1) {
              if (output === unsigned) return (a) => {
                const r = call(BigInt(a));
                return r < 0n ? Number(BigInt.asUintN(64, r)) : Number(r);
              };
              if (output === signed) return (a) => Number(call(BigInt(a)));
              if (output === unit) return (a) => {
                call(BigInt(a));
              };
              if (output === boolean) return (a) => !!call(BigInt(a));
              if (output === span) return (a) => readSpan(call(BigInt(a)));
            }
            if (n === 2) {
              if (output === unsigned) return (a, b) => {
                const r = call(BigInt(a), BigInt(b));
                return r < 0n ? Number(BigInt.asUintN(64, r)) : Number(r);
              };
              if (output === signed) return (a, b) => Number(call(BigInt(a), BigInt(b)));
              if (output === unit) return (a, b) => {
                call(BigInt(a), BigInt(b));
              };
              if (output === boolean) return (a, b) => !!call(BigInt(a), BigInt(b));
              if (output === span) return (a, b) => readSpan(call(BigInt(a), BigInt(b)));
            }
            if (n === 3) {
              if (output === unsigned) return (a, b, d) => {
                const r = call(BigInt(a), BigInt(b), BigInt(d));
                return r < 0n ? Number(BigInt.asUintN(64, r)) : Number(r);
              };
              if (output === unit) return (a, b, d) => {
                call(BigInt(a), BigInt(b), BigInt(d));
              };
              if (output === boolean) return (a, b, d) => !!call(BigInt(a), BigInt(b), BigInt(d));
            }
          }
          const c2 = Array.from(inputs, oilConv);
          if (output === unit) {
            if (n === 1) {
              const c0 = c2[0];
              return (a) => {
                call(c0(a));
              };
            }
            if (n === 2) {
              const c0 = c2[0], c1 = c2[1];
              return (a, b) => {
                call(c0(a), c1(b));
              };
            }
            if (n === 3) {
              const c0 = c2[0], c1 = c2[1], c22 = c2[2];
              return (a, b, d) => {
                call(c0(a), c1(b), c22(d));
              };
            }
            if (n === 4) {
              const c0 = c2[0], c1 = c2[1], c22 = c2[2], c3 = c2[3];
              return (a, b, d, e) => {
                call(c0(a), c1(b), c22(d), c3(e));
              };
            }
            if (n === 5) {
              const c0 = c2[0], c1 = c2[1], c22 = c2[2], c3 = c2[3], c4 = c2[4];
              return (a, b, d, e, f) => {
                call(c0(a), c1(b), c22(d), c3(e), c4(f));
              };
            }
            if (n === 6) {
              const c0 = c2[0], c1 = c2[1], c22 = c2[2], c3 = c2[3], c4 = c2[4], c5 = c2[5];
              return (a, b, d, e, f, g) => {
                call(c0(a), c1(b), c22(d), c3(e), c4(f), c5(g));
              };
            }
            return (...args) => {
              for (let i = 0; i < n; i++) args[i] = c2[i](args[i]);
              call(...args);
            };
          }
          if (n === 1) {
            const c0 = c2[0];
            return (a) => out(call(c0(a)));
          }
          if (n === 2) {
            const c0 = c2[0], c1 = c2[1];
            return (a, b) => out(call(c0(a), c1(b)));
          }
          if (n === 3) {
            const c0 = c2[0], c1 = c2[1], c22 = c2[2];
            return (a, b, d) => out(call(c0(a), c1(b), c22(d)));
          }
          if (n === 4) {
            const c0 = c2[0], c1 = c2[1], c22 = c2[2], c3 = c2[3];
            return (a, b, d, e) => out(call(c0(a), c1(b), c22(d), c3(e)));
          }
          if (n === 5) {
            const c0 = c2[0], c1 = c2[1], c22 = c2[2], c3 = c2[3], c4 = c2[4];
            return (a, b, d, e, f) => out(call(c0(a), c1(b), c22(d), c3(e), c4(f)));
          }
          if (n === 6) {
            const c0 = c2[0], c1 = c2[1], c22 = c2[2], c3 = c2[3], c4 = c2[4], c5 = c2[5];
            return (a, b, d, e, f, g) => out(call(c0(a), c1(b), c22(d), c3(e), c4(f), c5(g)));
          }
          return (...args) => {
            for (let i = 0; i < n; i++) args[i] = c2[i](args[i]);
            return out(call(...args));
          };
        }
        const c = Array.from(inputs, oilConv);
        if (n === 1) {
          const c0 = c[0];
          return (a) => {
            const m = cursor;
            try {
              return out(call(c0(a)));
            } finally {
              cursor = m;
            }
          };
        }
        if (n === 2) {
          const c0 = c[0], c1 = c[1];
          return (a, b) => {
            const m = cursor;
            try {
              return out(call(c0(a), c1(b)));
            } finally {
              cursor = m;
            }
          };
        }
        if (n === 3) {
          const c0 = c[0], c1 = c[1], c2 = c[2];
          return (a, b, d) => {
            const m = cursor;
            try {
              return out(call(c0(a), c1(b), c2(d)));
            } finally {
              cursor = m;
            }
          };
        }
        if (n === 4) {
          const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3];
          return (a, b, d, e) => {
            const m = cursor;
            try {
              return out(call(c0(a), c1(b), c2(d), c3(e)));
            } finally {
              cursor = m;
            }
          };
        }
        if (n === 5) {
          const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3], c4 = c[4];
          return (a, b, d, e, f) => {
            const m = cursor;
            try {
              return out(call(c0(a), c1(b), c2(d), c3(e), c4(f)));
            } finally {
              cursor = m;
            }
          };
        }
        if (n === 6) {
          const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3], c4 = c[4], c5 = c[5];
          return (a, b, d, e, f, g) => {
            const m = cursor;
            try {
              return out(call(c0(a), c1(b), c2(d), c3(e), c4(f), c5(g)));
            } finally {
              cursor = m;
            }
          };
        }
        return (...args) => {
          const m = cursor;
          try {
            for (let i = 0; i < n; i++) args[i] = c[i](args[i]);
            return out(call(...args));
          } finally {
            cursor = m;
          }
        };
      }
      const bindings = /* @__PURE__ */ Object.create(null);
      for (const { name, inputs, output } of abi.imports) {
        const invoke = host[name];
        if (typeof invoke !== "function") throw new TypeError("Missing Oil host service " + name);
        bindings[name] = wrapImport(invoke, inputs, output);
      }
      const { exports: raw } = new WebAssembly.Instance(module, { host: bindings });
      memory = raw.memory && new Uint8Array(raw.memory.buffer);
      page0 = memory && memory.subarray(0, 65536);
      if (abi.capacity > 4194304 && memory?.length !== workspace + abi.capacity * 8)
        throw new Error("Invalid Oil workspace capacity");
      const cells = memory?.length > workspace ? new BigUint64Array(memory.buffer, workspace, Math.min(abi.capacity, (memory.length - workspace) / 8)) : void 0;
      const api = { raw, cells, bytes: cells && new Uint8Array(memory.buffer, workspace, cells.byteLength) };
      for (const { name, inputs, output } of abi.exports) {
        if (name in api) throw new Error("Reserved Oil binding " + name);
        api[name] = wrapExport(raw[name], inputs, output);
      }
      return api;
    };
  }

  // .runtimes/lab-web-sim/runtime/wasm/paint.mjs
  var paint_default = oilModule("AGFzbQEAAAABUAxgAX4AYAd+fn5+fn5+AGABfwBgAX4BfmAGfn5+fn5+AX9gAn5+AX9gA35+fgF+YAJ+fgF+YAABfmAGfn5+fn5+AGADfn5+AGAEfn5+fwF+AqgBCwRob3N0BmNvbG9ycwAABGhvc3QFbGF5ZXIAAQRob3N0BGl0ZW0ABwRob3N0BHNpemUAAwRob3N0BWFycmF5AAgEaG9zdAVmaWVsZAAHBGhvc3QGbnVtYmVyAAcEaG9zdAthZGRfY29udHJvbAAJBGhvc3QMcHJlZml4X3dpZHRoAAMEaG9zdAt3b3Jkc193aWR0aAAHBGhvc3QKZHJhd193b3JkcwAKAw4NAgMEBQMGBwcFBQsHCgUEAQECAgeBAQwGbWVtb3J5AgAJbGFuZHNjYXBlAAsDaGl0AA0HY2FuX2JveAAODGNsYW1wX3JhZGl1cwAPBXBpeGVsABAGdGFyZ2V0ABEHcHJvamVjdAASCWNhbl9sYWJlbAATC3Nob3VsZF90cmltABQIZWxsaXBzaXMAFglwYXJhZ3JhcGgAFwqYDw3MBAAgAEVFIQAgAARAQoCAhIDwAxAAQp+AhIDwBELGgISA8AJCHkIAQsMBQpADQt2ABBABQt2AhIDwB0KcgYSA8ARCI0KWAUK0AUKoBULDgYSAkAEQAULMgYSAkAlClYKEgPAFQh1ClAJCuAFCoAZCxIKEgJABEAFCzYKEgIAHQoWDhIDwBEKlAULYAUK4A0LCBEKsg4SAkAEQAUK1g4SAkAdC7oOEgPAFQooBQqMDQrwDQssFQp2EhICQARABQqaEhICABULOhISA8ARCAEK2A0LkAELuBkL1hISAkAEQAUL+hISA8ARCpYWEgPAEQh5CxQRC8gBCngdCzIWEgJABEAFC1YWEgJAFQv6FhIDwA0KCAUKIBUL5AUKQB0KdhoSAkAEQAQVCpoaEgPACEABCvYaEgOAGQvOGhIDwAkKPAUKpAULRAkLLA0KKhwQQAUKKh4SAwAZCvoeEgPACQgVCgAFC2wFC5ANC1YcEEAFC1YeEgOAGQouIhIDwAkIAQr8CQoICQuoDQqKIBBABQqKIhICQB0LbiISA8ANC1AJCwQFC8gJCpgVC+ogEEAFC+oiEgPAGQrGJhIDwAkLPAEK3A0KbAUKnBULIiQQQAULIiYSAkApCmYqEgPACQqQCQsgDQpMDQpsGQrCKBBABQrCKhICQBULZioSA8AJCFUKhBEKAAkLMBkLwigQQAULwioSAgAVCmIuEgPADQtAAQvQEQvcAQqsHQreLBBABQreLhICwBULii4SA8ANC5QFCrwVC3gJChQdCgYwEEAELCyoAIABCgYCAgHxTBH5CgYCAgHwFIABC/////wNVBH5C/////wMFIAALCwvYAQEBfiAAIAJZBH8gASADWQVBAAsEfyAAIAIhBiAGQoGAgIB8UwR+QoGAgIB8BSAGQv////8DVQR+Qv////8DBSAGCwsgBCEGIAZCgYCAgHxTBH5CgYCAgHwFIAZC/////wNVBH5C/////wMFIAYLC3xTBUEACwR/IAEgAyEGIAZCgYCAgHxTBH5CgYCAgHwFIAZC/////wNVBH5C/////wMFIAYLCyAFIQYgBkKBgICAfFMEfkKBgICAfAUgBkL/////A1UEfkL/////AwUgBgsLfFMFQQALCxIAIABCAFUEfyABQgBVBUEACwsPACAAQgBTBH5CAAUgAAsL3QEBAn4gAkIAVwR+QgAFIAAhAyADQoGAgIB8UwR+QoGAgIB8BSADQv////8DVQR+Qv////8DBSADCwsgASEDIANCgYCAgHxTBH5CgYCAgHwFIANC/////wNVBH5C/////wMFIAMLC34gAiEDIANCgYCAgHxTBH5CgYCAgHwFIANC/////wNVBH5C/////wMFIAMLC0ICf3whAyADQgBTBH4gAyACIQQgBEKBgICAfFMEfkKBgICAfAUgBEL/////A1UEfkL/////AwUgBAsLfUIBfCACfwUgAyACfwsLC7wBAQl+IAFCgYyEgBAQBSECIAFCgoyEgBAQBSEDIAAQA0L/////D4MhBCAEIgVCgICACFYEQAALIAUhBkIAIQdCACEIAkADQCAIIAZaDQEgB0IAUgR+IAcFIAAgBCAIQgF8IQUiCSAFfUIAIAkgBVobEAIhCiACIAMgCkKDjISAEBAFIApChIyEgBAQBSAKQoWMhIDQABAFIApCioyEgOAAEAUQDQR+IAoFQgALCyEHIAhCAXwhCAwACwsgBwvBAQEJfhAEIQIgAUKQjISA0AAQBSEDIAFClYyEgOAAEAUhBCABQpuMhIAgEAYhBSABQp2MhIAgEAYhBiAAEANC/////w+DIgdCgICACFYEQAALIAchCEIAIQkCQANAIAkgCFoNASAAIAkQAiEKIAIgCiAKQp+MhIAQEAUgBSADEBAgCkKgjISAEBAFIAYgBBAQIApCoYyEgNAAEAUgBSADEBAgCkKmjISA4AAQBSAGIAQQEBAHIAlCAXwhCQwACwsgAgsTACAAQgBSBH8gAULQD1kFQQALC2UBAX4gACECIAJCgYCAgHxTBH5CgYCAgHwFIAJC/////wNVBH5C/////wMFIAILC0LkAH4gASECIAJCgYCAgHxTBH5CgYCAgHwFIAJC/////wNVBH5C/////wMFIAILC0LzAH5VC8kBAQx+IAFC/////w+DIQQgAEL/////D4MhBULAACAEIAUhByIGIAd9QgAgBiAHWht5fSEIIAghCSAFQiCGIAR8IQpCACELAkADQCALIAlaDQEgCkIgiCEMIApC/////w+DIQ0gDCANWgR+IAoFIAwgDXxCAXxCAYghDiADBH4gACAOEAkFIA4QCAshDyAPIAJXBH4gDkIghiANfAUgDEIghiAOIgZCAX1CACAGQgFaG3wLCyEKIAtCAXwhCwwACwsgCiEJIAlCIIgLDABCASAAIAFBABAVC24BBn4gAkL//wODIQNCACEEQgAhBQJAA0AgBSADWg0BIAQgAFoEfiAEBSAEIAAgAUEBEBUhBiAGIARYBH4gBCIHQgF8Qn8gB0J+WBsFIAYLIQggBCAIIAUQCiAICyEEIAVCAXwhBQwACwsgBCEDCwu1DAEAQYCABAusDCMyMDI0NTEgIzQ5NmRiYSAjMTk0NTgzICMxMjI1NDZNLTIwIDBINDUwVjM1MEMyMDQgMjYwIDE2OSA0ODcgLTIwIDQzM1ojM2Y0NDk5ICM1MDhmZTQgIzk3ZTZmYU0tMTUgMTA5QzExMiAyMzMgODAgNjAwIDQ0OSAzMDVMNDQ5IDY3NkMxNzEgNDY4IDc4IDc5OCAtMTUgNTMwWiM5ZWJkZmEgIzY2OWJmNSAjMjYzZWIzICMxNDE5NDYgIzAyMGUzMCNmZmZmZmY3NU0tMjUgMjQ3QzE2NCAzOTkgMTI4IDYyNiAzNTIgNTQ3QzQzNCA1MTMgNDc2IDM1NiA0NzggMzE4TDQ1MCA4MzRMLTI1IDgzMFojMmE2ZmM2ICM5MGUzZmQgIzc2ODllZSAjMzk0NGE2ICMxODIxNjEgIzEyMTY0NiNlZWZhZmY2Nk00NTAgNzRDMzMzIDI3NSAyMjIgMzY1IDIwMiA0NzdDMTYzIDY4NCAzNTggODExIDQ3NCA3ODdaI2RhZDdmZSAjOTFiMGZmICM0MTZjZGIgIzA5MWU1YiAjMDIwYzMxI2JkZGJmZjc3TTQ1NSAxOTdDMzM2IDQwMCAyMTEgNDM3IDE4MCA1MzlDMTQyIDY1MCAyODQgODI4IDQ1MiA3MTZaIzM1NDk5ZiAjN2E4OGY4ICNiNGRkZmYgIzQyODBkNSAjMTIzMzcyICMwNzEzMzUjYjZlNWZmOTZNLTE0IDQzNEMxODMgNTI5IDkyIDgxNyA0NjMgNjQwVjkxOUgtMTRaI2I4ZjRmZiAjNjg5MGZjICM0NjVjY2QgIzIyMmU4ZSAjMTMxZTVjI2QyZmFmZmNjTS05IDU3OEMxNjUgNzc3IDI5NSA4MTAgNDQ5IDU1OFY5MzBILTlaI2UwZjNmZiAjNjNiY2Y4ICMzYjU4YmIgIzI0MjM2NiAjMGQxMTM3I2RjZmZmZmIzTS0yMCA3MzJDMTU0IDgwMiAzMzQgNzIyIDQ1MSA1MDFWOTMxSC0yMFojNjQ2NmM2ICM2MzdiZTEgIzIwMzk4NiAjMGMxMjNiI2IwZTdmZmEzIzEzMmM0MyAjMzk1MzY4ICMxMTFlMzJNNDM1IDU5QzM3MyAxMzAgMTg1IDEzOSA5OCAzMTZDMTcgNTEyIDI0MCA1NDUgNDQzIDQwMVojMjMzODQ4ICMyMzQ4NGEgIzQzOGM4M00tMyA3MkMxNCAyNDEgMzAwIDI2NiA0MTMgNDMzQzI4MCA1MTQgODMgNTAzIC00IDQzNlojNWE5YjkzICM3Y2I3YWEgI2RhZThhZk0tOCAyNTFDOTMgMzk0IDI2MCAzNTkgMzM0IDUzNEMzNDMgNTY0IDEzMiA1NzUgLTggNDgyWiMyNzU3NjcgIzUzODg4MCAjY2ZlNWM3TTQzNCAxNjBDMjg3IDI0MiAyMTIgNDU5IDI1NyA2ODNDMzQwIDY5MSA0MzQgNTE5IDQzNCA0NTNaIzliYjc4YyAjYzVkNmE0ICM1ZjkxNmYgIzM2NTM2ZE0tNiA0MjJDMTIwIDQzMSAyNTIgNTM3IDMwMSA2NDBDMjI4IDcwOCAyNCA3MjIgLTEwIDY3MFojZTVjN2ExICNiZWE0OGUgIzk4NjE4MU00MzMgMzc4QzM1MCA0MjcgMjg2IDU4MCAxNjQgNjEyQzE0NCA2NDEgMTg2IDcxMiAyNjIgNzM1QzMzMSA3NzUgNDA4IDc1OCA0NDQgNzAyWiM0ZTc4NmUgIzgzYjZhOSAjMjYzZDRjTS0xMCA0OTVDMTUwIDUwMiAyOTAgNjE5IDMzNSA4NDBMLTE2IDkzMFojMjQzMjQ3ICM0NTVlNmIgIzgzYjE5Zk00MjggNjExQzI4OSA2NzUgMTIyIDY1MSAtNyA1NjdWOTE4SDQzNVojNjY5MDg5ICMyYzViNjIgIzExMmIzZiAjMTAxZTMwTTQzMyA2NjRDMjU2IDcxMiAyMjUgOTI2IDE3IDgyMEwtOCA5MTNINDY1WiNkNWJmN2IgIzkyYjI4MSAjNDg3NjZhICMxOTM3NDZ4eXh5d2lkdGhoZWlnaHR3aWR0aGhlaWdodHB4cHl4eXdpZHRoaGVpZ2h0AGoHb2lsLmFiaQEBQAMHQAMDCAgICAMCfn5+AX5+AH4CCH4DAgh+AwZAfn4ICAgIAQh+Agh+fgNAfn5+AUB/Bn8ICAgICAgCfwgIAQgIAwgICAgCfn5+An5+fgJ/fggCfwgIAn5+CANAfgh+");

  // .runtimes/lab-web-sim/web/ios-oil.ts
  var fixed = (value) => Math.round(value * 1e3);

  // .runtimes/lab-web-sim/web/paint.ts
  var namedColors = {
    blue: [10, 132, 255],
    red: [255, 69, 58],
    green: [48, 209, 88],
    orange: [255, 159, 10],
    yellow: [255, 214, 10],
    purple: [191, 90, 242],
    pink: [255, 55, 95],
    teal: [64, 200, 224],
    indigo: [94, 92, 230],
    mint: [102, 212, 207],
    cyan: [100, 210, 255],
    brown: [172, 142, 104],
    gray: [142, 142, 147],
    grey: [142, 142, 147],
    white: [255, 255, 255],
    black: [0, 0, 0],
    accent: [10, 132, 255],
    tint: [10, 132, 255]
  };
  function clampByte(n) {
    return Math.max(0, Math.min(255, Math.round(n)));
  }
  function clampAlpha(n) {
    return Math.max(0, Math.min(1, n));
  }
  function rgbaStr(r, g, b, a) {
    return `rgba(${clampByte(r)},${clampByte(g)},${clampByte(b)},${Number(clampAlpha(a).toFixed(3))})`;
  }
  function parseCssColor(input) {
    if (typeof input !== "string") return;
    const s = input.trim().toLowerCase();
    if (!s || s === "none" || s === "transparent") return;
    if (s[0] === "#") {
      const hex = s.slice(1);
      if (!/^[0-9a-f]+$/.test(hex)) return;
      if (hex.length === 3 || hex.length === 4) {
        const r = parseInt(hex[0] + hex[0], 16), g = parseInt(hex[1] + hex[1], 16), b = parseInt(hex[2] + hex[2], 16);
        const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
        return { r, g, b, a };
      }
      if (hex.length === 6 || hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
        const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
        return { r, g, b, a };
      }
      return;
    }
    const m = s.match(/^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/);
    if (m) {
      const ch = (v) => v.endsWith("%") ? parseFloat(v) * 2.55 : parseFloat(v);
      const r = ch(m[1]), g = ch(m[2]), b = ch(m[3]);
      const a = m[4] === void 0 ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      if ([r, g, b, a].every(Number.isFinite)) return { r: clampByte(r), g: clampByte(g), b: clampByte(b), a: clampAlpha(a) };
      return;
    }
    const named = namedColors[s];
    if (named) return { r: named[0], g: named[1], b: named[2], a: 1 };
  }
  var { refs, access, value: resolve } = oilRefs();
  var run;
  var prefix = (end) => run.parts.slice(0, end).join("") + "\u2026";
  var words = (start, end) => run.parts.slice(start, end).join(" ");
  var widths = /* @__PURE__ */ new WeakMap();
  if (typeof document !== "undefined") document.fonts?.addEventListener?.("loadingdone", () => {
    widths = /* @__PURE__ */ new WeakMap();
  });
  function measure(ctx, font, text2) {
    let byFont = widths.get(ctx.measureText);
    if (!byFont) widths.set(ctx.measureText, byFont = /* @__PURE__ */ new Map());
    let map = byFont.get(font);
    if (!map) {
      if (byFont.size >= 64) byFont.clear();
      byFont.set(font, map = /* @__PURE__ */ new Map());
    }
    let w = map.get(text2);
    if (w === void 0) {
      if (map.size >= 512) map.clear();
      w = ctx.measureText(text2).width;
      map.set(text2, w);
    }
    return w;
  }
  function fit(ctx, font, text2, width, draw2, limit = 0) {
    const previous = run, parts = draw2 ? text2.split(" ") : Array.from(text2);
    run = { ctx, font, parts, draw: draw2 };
    try {
      if (!draw2) return prefix(brush.ellipsis(parts.length, width));
      brush.paragraph(parts.length, width, limit);
      return "";
    } finally {
      run = previous;
    }
  }
  var backdrop;
  var brush = paint_default({
    ...access,
    field: (i, key) => fixed(refs[i][key]),
    add_control: (out, i, x, y, width, height) => refs[out].push({ label: refs[i].label, x, y, width, height }),
    prefix_width: (n) => fixed(measure(run.ctx, run.font, prefix(n))),
    words_width: (start, end) => fixed(measure(run.ctx, run.font, words(start, end))),
    draw_words: (start, end, row) => run.draw(words(start, end), row),
    colors(stops) {
      const c = backdrop;
      c.fillStyle = vertical(c, 900, stops.split(" "));
      c.fillRect(0, 0, 420, 900);
    },
    layer(d, palette, x, y, x2, y2, edge) {
      const c = backdrop, path = new Path2D(d), g = c.createLinearGradient(x, y, x2, y2), colors = palette.split(" ");
      colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
      c.fillStyle = g;
      c.fill(path);
      if (edge) {
        c.lineWidth = 1;
        c.strokeStyle = edge;
        c.stroke(path);
      }
    }
  });
  function vertical(ctx, height, stops, start = 0) {
    const g = ctx.createLinearGradient(0, start, 0, start + height);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  }
  var glassScratch;
  var glassCtx = null;
  function scratchSurface(w, h) {
    if (typeof document === "undefined" || typeof document.createElement !== "function") return;
    if (!glassScratch) {
      glassScratch = document.createElement("canvas");
      glassCtx = glassScratch.getContext?.("2d") ?? null;
    }
    if (!glassCtx) return;
    if (glassScratch.width < w) glassScratch.width = Math.max(w, glassScratch.width * 2, 128);
    if (glassScratch.height < h) glassScratch.height = Math.max(h, glassScratch.height * 2, 128);
    return { canvas: glassScratch, ctx: glassCtx };
  }
  var Paint = class {
    constructor(canvas2, m) {
      this.canvas = canvas2;
      this.m = m;
      if (canvas2.width !== m.px || canvas2.height !== m.py) {
        canvas2.width = m.px;
        canvas2.height = m.py;
      }
      const c = this.ctx = canvas2.getContext("2d");
      c.setTransform(m.px / m.width, 0, 0, m.py / m.height, 0, 0);
      c.clearRect(0, 0, m.width, m.height);
      c.textBaseline = "middle";
      if (c.imageSmoothingQuality !== "high") c.imageSmoothingQuality = "high";
    }
    canvas;
    m;
    ctx;
    controls = [];
    text = [];
    _font;
    _fill;
    _stroke;
    _lw;
    _lc;
    _ta;
    _alpha;
    _sp = 0;
    _sFont = [];
    _sFill = [];
    _sStroke = [];
    _sLw = [];
    _sLc = [];
    _sTa = [];
    _sAlpha = [];
    get currentFont() {
      return this._font;
    }
    save() {
      const i = this._sp++;
      this._sFont[i] = this._font;
      this._sFill[i] = this._fill;
      this._sStroke[i] = this._stroke;
      this._sLw[i] = this._lw;
      this._sLc[i] = this._lc;
      this._sTa[i] = this._ta;
      this._sAlpha[i] = this._alpha;
      this.ctx.save();
    }
    restore() {
      this.ctx.restore();
      if (this._sp > 0) {
        const i = --this._sp;
        this._font = this._sFont[i];
        this._fill = this._sFill[i];
        this._stroke = this._sStroke[i];
        this._lw = this._sLw[i];
        this._lc = this._sLc[i];
        this._ta = this._sTa[i];
        this._alpha = this._sAlpha[i];
      } else this.invalidate();
    }
    invalidate() {
      this._font = this._fill = this._stroke = this._lw = this._lc = this._ta = this._alpha = void 0;
    }
    setFont(spec) {
      if (this._font === spec) return spec;
      this.ctx.font = spec;
      this._font = spec;
      return spec;
    }
    setFill(color) {
      if (this._fill === color) return;
      this.ctx.fillStyle = color;
      this._fill = color;
    }
    setStroke(color) {
      if (this._stroke === color) return;
      this.ctx.strokeStyle = color;
      this._stroke = color;
    }
    setLineWidth(w) {
      if (this._lw === w) return;
      this.ctx.lineWidth = w;
      this._lw = w;
    }
    setLineCap(cap) {
      if (this._lc === cap) return;
      this.ctx.lineCap = cap;
      this._lc = cap;
    }
    setTextAlign(align) {
      if (this._ta === align) return;
      this.ctx.textAlign = align;
      this._ta = align;
    }
    setAlpha(alpha) {
      if (this._alpha === alpha) return;
      this.ctx.globalAlpha = alpha;
      this._alpha = alpha;
    }
    box(x, y, w, h, r, color, stroke) {
      if (!brush.can_box(fixed(w), fixed(h))) return;
      const c = this.ctx, radius2 = brush.clamp_radius(fixed(r)) / 1e3;
      if (radius2 <= 0 && !stroke && c.fillRect) {
        this.setFill(color);
        c.fillRect(x, y, w, h);
        return;
      }
      c.beginPath();
      c.roundRect(x, y, w, h, radius2);
      this.setFill(color);
      c.fill();
      if (stroke) {
        this.setStroke(stroke);
        this.setLineWidth(0.8);
        c.stroke();
      }
    }
    // True iOS 26 Liquid Glass: samples the live backdrop behind the rounded
    // surface into a pooled half-res scratch buffer, blurs with saturation
    // boost, layers translucent (regular / clear / tinted) glass + curved top
    // dome sheen + interactive specular bloom + prismatic diagonal rim.
    glass(x, y, w, h, r, dark, elevation = 1, opts) {
      if (!brush.can_box(fixed(w), fixed(h))) return;
      if (opts?.style === "identity") return;
      const c = this.ctx;
      if (!c || typeof c.beginPath !== "function" || typeof c.fill !== "function") return;
      const clear = opts?.style === "clear";
      const tint = opts?.tint ? parseCssColor(opts.tint) : void 0;
      const pressed = Boolean(opts?.pressed);
      const radius2 = Math.min(brush.clamp_radius(fixed(r)) / 1e3, w / 2, h / 2);
      const scale = this.m?.scale ?? 1;
      const trace = (rx, ry, rw, rh, rr) => {
        c.beginPath();
        if (typeof c.roundRect === "function") c.roundRect(rx, ry, rw, rh, rr);
        else if (typeof c.rect === "function") c.rect(rx, ry, rw, rh);
      };
      let sampled;
      const realCanvas = typeof HTMLCanvasElement !== "undefined" && this.canvas instanceof HTMLCanvasElement && this.canvas.width > 0 && this.canvas.height > 0 && typeof c.drawImage === "function";
      if (realCanvas) {
        const mW = this.m?.width || 1, mH = this.m?.height || 1;
        const t = typeof c.getTransform === "function" ? c.getTransform() : { a: (this.m?.px || mW) / mW, b: 0, c: 0, d: (this.m?.py || mH) / mH, e: 0, f: 0 };
        if (t.a > 0 && t.d > 0 && t.b === 0 && t.c === 0) {
          const bleedX = 18 * t.a, bleedY = 18 * t.d;
          const sx = Math.max(0, Math.floor(t.a * x + t.e - bleedX));
          const sy = Math.max(0, Math.floor(t.d * y + t.f - bleedY));
          const sx2 = Math.min(this.canvas.width, Math.ceil(t.a * (x + w) + t.e + bleedX));
          const sy2 = Math.min(this.canvas.height, Math.ceil(t.d * (y + h) + t.f + bleedY));
          const sw = sx2 - sx, sh = sy2 - sy;
          if (sw > 0 && sh > 0) {
            const gw = Math.max(1, Math.round(sw * 0.5)), gh = Math.max(1, Math.round(sh * 0.5));
            const buf = scratchSurface(gw, gh);
            if (buf) {
              buf.ctx.filter = "none";
              buf.ctx.clearRect(0, 0, gw, gh);
              buf.ctx.drawImage(this.canvas, sx, sy, sw, sh, 0, 0, gw, gh);
              sampled = { canvas: buf.canvas, gw, gh, dx: (sx - t.e) / t.a, dy: (sy - t.f) / t.d, dw: sw / t.a, dh: sh / t.d };
            }
          }
        }
      }
      if (elevation > 0) {
        this.save();
        const high = elevation >= 1.5;
        c.shadowBlur = (high ? 42 : 18 * elevation) * scale;
        c.shadowOffsetY = (high ? 18 : 7 * elevation) * scale;
        c.shadowColor = dark ? high ? "rgba(0,0,0,0.44)" : "rgba(0,0,0,0.28)" : high ? "rgba(0,0,0,0.16)" : "rgba(0,0,0,0.10)";
        trace(x, y, w, h, radius2);
        this.setFill(clear ? dark ? "rgba(24,24,28,0.12)" : "rgba(255,255,255,0.18)" : dark ? "rgba(24,24,28,0.24)" : "rgba(255,255,255,0.34)");
        c.fill();
        this.restore();
      }
      if (sampled && typeof c.clip === "function") {
        this.save();
        trace(x, y, w, h, radius2);
        c.clip();
        c.filter = clear ? "blur(8px) saturate(155%) brightness(1.08)" : dark ? "blur(14px) saturate(185%) brightness(1.06)" : "blur(14px) saturate(185%) brightness(1.04)";
        c.drawImage(sampled.canvas, 0, 0, sampled.gw, sampled.gh, sampled.dx, sampled.dy, sampled.dw, sampled.dh);
        c.filter = "none";
        this.restore();
      }
      const fillGrad = c.createLinearGradient?.(x, y, x + w * 0.18, y + h);
      if (fillGrad) {
        if (clear) {
          if (dark) {
            fillGrad.addColorStop(0, "rgba(44,44,50,0.16)");
            fillGrad.addColorStop(0.5, "rgba(34,34,40,0.14)");
            fillGrad.addColorStop(1, "rgba(26,26,32,0.12)");
          } else {
            fillGrad.addColorStop(0, "rgba(255,255,255,0.26)");
            fillGrad.addColorStop(0.5, "rgba(250,250,255,0.22)");
            fillGrad.addColorStop(1, "rgba(244,246,252,0.18)");
          }
        } else if (dark) {
          fillGrad.addColorStop(0, "rgba(44,44,48,0.62)");
          fillGrad.addColorStop(0.5, "rgba(34,34,38,0.58)");
          fillGrad.addColorStop(1, "rgba(26,26,30,0.56)");
        } else {
          fillGrad.addColorStop(0, "rgba(255,255,255,0.72)");
          fillGrad.addColorStop(0.5, "rgba(250,250,253,0.68)");
          fillGrad.addColorStop(1, "rgba(244,244,248,0.64)");
        }
      }
      trace(x, y, w, h, radius2);
      const fallbackFill = clear ? dark ? "rgba(34,34,40,0.14)" : "rgba(250,250,255,0.22)" : dark ? "rgba(34,34,38,0.60)" : "rgba(250,250,253,0.68)";
      this.setFill(fillGrad || fallbackFill);
      c.fill();
      if (tint) {
        const topA = (clear ? 0.28 : 0.36) * tint.a, midA = (clear ? 0.22 : 0.31) * tint.a, botA = (clear ? 0.18 : 0.26) * tint.a;
        const tintGrad = c.createLinearGradient?.(x, y, x + w * 0.12, y + h);
        if (tintGrad) {
          tintGrad.addColorStop(0, rgbaStr(tint.r, tint.g, tint.b, topA));
          tintGrad.addColorStop(0.5, rgbaStr(tint.r, tint.g, tint.b, midA));
          tintGrad.addColorStop(1, rgbaStr(tint.r, tint.g, tint.b, botA));
        }
        trace(x, y, w, h, radius2);
        this.setFill(tintGrad || rgbaStr(tint.r, tint.g, tint.b, midA));
        c.fill();
      }
      const baseSheen = clear ? dark ? 0.2 : 0.52 : dark ? 0.09 : 0.42;
      const sheenAlpha = clampAlpha(baseSheen + (pressed ? 0.14 : 0));
      const sheen = c.createLinearGradient?.(x, y, x, y + Math.min(h, h * (pressed ? 0.56 : 0.42)));
      if (sheen) {
        sheen.addColorStop(0, rgbaStr(255, 255, 255, sheenAlpha));
        if (pressed) sheen.addColorStop(0.45, rgbaStr(255, 255, 255, clampAlpha(sheenAlpha * 0.45)));
        sheen.addColorStop(1, "rgba(255,255,255,0)");
        trace(x, y, w, h, radius2);
        this.setFill(sheen);
        c.fill();
      }
      if (pressed) {
        const bloomR = Math.max(w, h) * 0.65;
        const bloom = typeof c.createRadialGradient === "function" ? c.createRadialGradient(x + w * 0.5, y + h * 0.36, 0, x + w * 0.5, y + h * 0.36, bloomR) : c.createLinearGradient?.(x, y, x, y + h);
        const br = tint ? Math.round(tint.r + (255 - tint.r) * 0.65) : 255;
        const bg = tint ? Math.round(tint.g + (255 - tint.g) * 0.65) : 255;
        const bb = tint ? Math.round(tint.b + (255 - tint.b) * 0.65) : 255;
        if (bloom) {
          bloom.addColorStop(0, rgbaStr(br, bg, bb, dark ? 0.22 : 0.26));
          bloom.addColorStop(0.55, rgbaStr(br, bg, bb, 0.14));
          bloom.addColorStop(1, rgbaStr(br, bg, bb, 0));
        }
        trace(x, y, w, h, radius2);
        this.setFill(bloom || rgbaStr(br, bg, bb, 0.14));
        c.fill();
      }
      if (typeof c.stroke === "function") {
        if (!dark && !clear && !tint) {
          trace(x, y, w, h, radius2);
          this.setStroke("rgba(0,0,0,0.08)");
          this.setLineWidth(0.6);
          c.stroke();
        }
        const boost = pressed ? 0.16 : 0;
        const rim = c.createLinearGradient?.(x, y, x + w, y + h);
        if (rim) {
          if (tint) {
            const lr = Math.round(tint.r + (255 - tint.r) * 0.55);
            const lg = Math.round(tint.g + (255 - tint.g) * 0.55);
            const lb = Math.round(tint.b + (255 - tint.b) * 0.55);
            rim.addColorStop(0, rgbaStr(lr, lg, lb, (dark ? 0.72 : 0.88) + boost));
            rim.addColorStop(0.48, rgbaStr(tint.r, tint.g, tint.b, (dark ? 0.32 : 0.38) + boost * 0.75));
            rim.addColorStop(1, rgbaStr(lr, lg, lb, (dark ? 0.48 : 0.56) + boost * 0.85));
          } else if (clear) {
            if (dark) {
              rim.addColorStop(0, rgbaStr(255, 255, 255, 0.58 + boost));
              rim.addColorStop(0.46, rgbaStr(210, 232, 255, 0.22 + boost * 0.5));
              rim.addColorStop(1, rgbaStr(255, 255, 255, 0.38 + boost * 0.75));
            } else {
              rim.addColorStop(0, rgbaStr(255, 255, 255, 0.98));
              rim.addColorStop(0.48, rgbaStr(220, 236, 255, 0.54 + boost * 0.5));
              rim.addColorStop(1, rgbaStr(255, 255, 255, 0.64 + boost * 0.75));
            }
          } else if (dark) {
            rim.addColorStop(0, rgbaStr(255, 255, 255, 0.36 + boost));
            rim.addColorStop(0.45, rgbaStr(255, 255, 255, 0.08 + boost * 0.5));
            rim.addColorStop(1, rgbaStr(255, 255, 255, 0.2 + boost * 0.75));
          } else {
            rim.addColorStop(0, rgbaStr(255, 255, 255, 0.92 + boost));
            rim.addColorStop(0.48, rgbaStr(255, 255, 255, 0.38 + boost));
            rim.addColorStop(1, "rgba(0,0,0,0.08)");
          }
        }
        if (w > 1 && h > 1) {
          trace(x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0, radius2 - 0.5));
          const fallbackStroke = tint ? rgbaStr(Math.round(tint.r + (255 - tint.r) * 0.5), Math.round(tint.g + (255 - tint.g) * 0.5), Math.round(tint.b + (255 - tint.b) * 0.5), 0.65 + boost) : clear ? "rgba(255,255,255,0.55)" : dark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.08)";
          this.setStroke(rim || fallbackStroke);
          this.setLineWidth(clear || tint ? 1.1 : 1);
          c.stroke();
        }
      }
    }
    line(x, y, x2, y2, color, stroke = 1) {
      const c = this.ctx;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x2, y2);
      this.setStroke(color);
      this.setLineWidth(stroke);
      this.setLineCap("round");
      c.stroke();
    }
    label(value, x, y, size, weight, ink, align = "left", maxWidth = 2e3, font) {
      const width = fixed(maxWidth);
      if (!brush.can_label(value.length, width)) return;
      this.text.push(value);
      const c = this.ctx, spec = this.setFont(font ?? weight + " " + size + "px Inter, sans-serif");
      this.setTextAlign(align);
      this.setFill(ink);
      const line = brush.should_trim(fixed(measure(c, spec, value)), width) ? fit(c, spec, value, width) : value;
      c.fillText(line, x, y, maxWidth);
    }
    wrap(value, x, y, w, size, weight, color, maxLines = 3) {
      const spec = this.setFont(weight + " " + size + "px Inter, sans-serif");
      fit(this.ctx, spec, value, fixed(w), (line, row) => this.label(line, x, y + row * (size + 5), size, weight, color, "center", w), maxLines);
    }
    image(img, x, y, w, h, r = 0) {
      const c = this.ctx;
      this.save();
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.clip();
      c.drawImage(img, x, y, w, h);
      this.restore();
    }
    hit(label, x, y, width, height, perform, action) {
      this.controls.push({ label, x, y, width, height, perform, action });
    }
    target(point) {
      return resolve(brush.target, this.controls, point);
    }
    inspect() {
      return { text: [...new Set(this.text)], controls: resolve(brush.project, this.controls, this.m) };
    }
  };

  // scripts/lab/paint.js
  var buttons = [...document.querySelectorAll("button")];
  var canvas = document.querySelector("canvas");
  var material = "original";
  var radius = 23;
  window.setPaintStyle = (style, r) => {
    material = style;
    radius = r;
    draw();
  };
  function draw(pressed) {
    const paint = new Paint(canvas, { width: 402, height: 874, px: 804, py: 1748, scale: 2 });
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#f5f7fa";
    ctx.fillRect(0, 0, 402, 874);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(16, 478, 370, 280, 28);
    ctx.clip();
    const gradient = ctx.createLinearGradient(16, 478, 386, 758);
    ["#5856d6", "#007aff", "#32ade6", "#00c7be"].forEach((c, i) => gradient.addColorStop(i / 3, c));
    ctx.fillStyle = gradient;
    ctx.fillRect(16, 478, 370, 280);
    for (const [x, y, r, color] of [[91, 562, 75, "#ffffff38"], [333, 696, 95, "#ff2d5573"]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
    for (const b of buttons) paint.glass(b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight, radius, false, 1, { style: material === "original" ? b.dataset.style || "regular" : material, tint: b.dataset.tint, interactive: true, pressed: pressed === b });
  }
  var copies = 1;
  var saved = false;
  var taps = 0;
  buttons.forEach((b, index) => {
    b.onpointerdown = () => draw(b);
    b.onclick = () => {
      if (index < 2) {
        copies = Math.max(0, copies + (index === 0 ? -1 : 1));
        document.querySelector("#count").textContent = "Copies: " + copies + " \xB7 $" + 42 * copies;
      } else if (index === 2) {
        saved = !saved;
        b.textContent = saved ? "Remove stop" : "Save stop";
        document.querySelector("#stop").textContent = "Stop 180053" + (saved ? " saved" : "");
      } else document.querySelector("#taps").textContent = "Button taps: " + ++taps;
    };
  });
  for (const event of ["pointerup", "pointercancel", "blur"]) window.addEventListener(event, () => draw());
  draw();
})();
