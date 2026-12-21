const Ka = "1.0.8";
let te = class ar extends Error {
  constructor(t, n = {}) {
    const r = n.cause instanceof ar ? n.cause.details : n.cause?.message ? n.cause.message : n.details, s = n.cause instanceof ar && n.cause.docsPath || n.docsPath, o = [
      t || "An error occurred.",
      "",
      ...n.metaMessages ? [...n.metaMessages, ""] : [],
      ...s ? [`Docs: https://abitype.dev${s}`] : [],
      ...r ? [`Details: ${r}`] : [],
      `Version: abitype@${Ka}`
    ].join(`
`);
    super(o), Object.defineProperty(this, "details", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "docsPath", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "metaMessages", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "shortMessage", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "AbiTypeError"
    }), n.cause && (this.cause = n.cause), this.details = r, this.docsPath = s, this.metaMessages = n.metaMessages, this.shortMessage = t;
  }
};
function ze(e, t) {
  return e.exec(t)?.groups;
}
const Co = /^bytes([1-9]|1[0-9]|2[0-9]|3[0-2])?$/, Fo = /^u?int(8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248|256)?$/, Ro = /^\(.+?\).*?$/, Ss = /^tuple(?<array>(\[(\d*)\])*)$/;
function cr(e) {
  let t = e.type;
  if (Ss.test(e.type) && "components" in e) {
    t = "(";
    const n = e.components.length;
    for (let s = 0; s < n; s++) {
      const o = e.components[s];
      t += cr(o), s < n - 1 && (t += ", ");
    }
    const r = ze(Ss, e.type);
    return t += `)${r?.array ?? ""}`, cr({
      ...e,
      type: t
    });
  }
  return "indexed" in e && e.indexed && (t = `${t} indexed`), e.name ? `${t} ${e.name}` : t;
}
function St(e) {
  let t = "";
  const n = e.length;
  for (let r = 0; r < n; r++) {
    const s = e[r];
    t += cr(s), r !== n - 1 && (t += ", ");
  }
  return t;
}
function gn(e) {
  return e.type === "function" ? `function ${e.name}(${St(e.inputs)})${e.stateMutability && e.stateMutability !== "nonpayable" ? ` ${e.stateMutability}` : ""}${e.outputs?.length ? ` returns (${St(e.outputs)})` : ""}` : e.type === "event" ? `event ${e.name}(${St(e.inputs)})` : e.type === "error" ? `error ${e.name}(${St(e.inputs)})` : e.type === "constructor" ? `constructor(${St(e.inputs)})${e.stateMutability === "payable" ? " payable" : ""}` : e.type === "fallback" ? `fallback() external${e.stateMutability === "payable" ? " payable" : ""}` : "receive() external payable";
}
const zo = /^error (?<name>[a-zA-Z$_][a-zA-Z0-9$_]*)\((?<parameters>.*?)\)$/;
function Ya(e) {
  return zo.test(e);
}
function Ja(e) {
  return ze(zo, e);
}
const Mo = /^event (?<name>[a-zA-Z$_][a-zA-Z0-9$_]*)\((?<parameters>.*?)\)$/;
function Xa(e) {
  return Mo.test(e);
}
function Qa(e) {
  return ze(Mo, e);
}
const Lo = /^function (?<name>[a-zA-Z$_][a-zA-Z0-9$_]*)\((?<parameters>.*?)\)(?: (?<scope>external|public{1}))?(?: (?<stateMutability>pure|view|nonpayable|payable{1}))?(?: returns\s?\((?<returns>.*?)\))?$/;
function ec(e) {
  return Lo.test(e);
}
function tc(e) {
  return ze(Lo, e);
}
const Uo = /^struct (?<name>[a-zA-Z$_][a-zA-Z0-9$_]*) \{(?<properties>.*?)\}$/;
function Pn(e) {
  return Uo.test(e);
}
function nc(e) {
  return ze(Uo, e);
}
const jo = /^constructor\((?<parameters>.*?)\)(?:\s(?<stateMutability>payable{1}))?$/;
function rc(e) {
  return jo.test(e);
}
function sc(e) {
  return ze(jo, e);
}
const _o = /^fallback\(\) external(?:\s(?<stateMutability>payable{1}))?$/;
function oc(e) {
  return _o.test(e);
}
function ic(e) {
  return ze(_o, e);
}
const ac = /^receive\(\) external payable$/;
function cc(e) {
  return ac.test(e);
}
const ks = /* @__PURE__ */ new Set([
  "memory",
  "indexed",
  "storage",
  "calldata"
]), uc = /* @__PURE__ */ new Set(["indexed"]), ur = /* @__PURE__ */ new Set([
  "calldata",
  "memory",
  "storage"
]);
class fc extends te {
  constructor({ signature: t }) {
    super("Failed to parse ABI item.", {
      details: `parseAbiItem(${JSON.stringify(t, null, 2)})`,
      docsPath: "/api/human#parseabiitem-1"
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "InvalidAbiItemError"
    });
  }
}
class dc extends te {
  constructor({ type: t }) {
    super("Unknown type.", {
      metaMessages: [
        `Type "${t}" is not a valid ABI type. Perhaps you forgot to include a struct signature?`
      ]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "UnknownTypeError"
    });
  }
}
class lc extends te {
  constructor({ type: t }) {
    super("Unknown type.", {
      metaMessages: [`Type "${t}" is not a valid ABI type.`]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "UnknownSolidityTypeError"
    });
  }
}
class hc extends te {
  constructor({ params: t }) {
    super("Failed to parse ABI parameters.", {
      details: `parseAbiParameters(${JSON.stringify(t, null, 2)})`,
      docsPath: "/api/human#parseabiparameters-1"
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "InvalidAbiParametersError"
    });
  }
}
class pc extends te {
  constructor({ param: t }) {
    super("Invalid ABI parameter.", {
      details: t
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "InvalidParameterError"
    });
  }
}
class bc extends te {
  constructor({ param: t, name: n }) {
    super("Invalid ABI parameter.", {
      details: t,
      metaMessages: [
        `"${n}" is a protected Solidity keyword. More info: https://docs.soliditylang.org/en/latest/cheatsheet.html`
      ]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "SolidityProtectedKeywordError"
    });
  }
}
class mc extends te {
  constructor({ param: t, type: n, modifier: r }) {
    super("Invalid ABI parameter.", {
      details: t,
      metaMessages: [
        `Modifier "${r}" not allowed${n ? ` in "${n}" type` : ""}.`
      ]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "InvalidModifierError"
    });
  }
}
class yc extends te {
  constructor({ param: t, type: n, modifier: r }) {
    super("Invalid ABI parameter.", {
      details: t,
      metaMessages: [
        `Modifier "${r}" not allowed${n ? ` in "${n}" type` : ""}.`,
        `Data location can only be specified for array, struct, or mapping types, but "${r}" was given.`
      ]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "InvalidFunctionModifierError"
    });
  }
}
class gc extends te {
  constructor({ abiParameter: t }) {
    super("Invalid ABI parameter.", {
      details: JSON.stringify(t, null, 2),
      metaMessages: ["ABI parameter type is invalid."]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "InvalidAbiTypeParameterError"
    });
  }
}
class vt extends te {
  constructor({ signature: t, type: n }) {
    super(`Invalid ${n} signature.`, {
      details: t
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "InvalidSignatureError"
    });
  }
}
class wc extends te {
  constructor({ signature: t }) {
    super("Unknown signature.", {
      details: t
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "UnknownSignatureError"
    });
  }
}
class xc extends te {
  constructor({ signature: t }) {
    super("Invalid struct signature.", {
      details: t,
      metaMessages: ["No properties exist."]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "InvalidStructSignatureError"
    });
  }
}
class vc extends te {
  constructor({ type: t }) {
    super("Circular reference detected.", {
      metaMessages: [`Struct "${t}" is a circular reference.`]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "CircularReferenceError"
    });
  }
}
class Ec extends te {
  constructor({ current: t, depth: n }) {
    super("Unbalanced parentheses.", {
      metaMessages: [
        `"${t.trim()}" has too many ${n > 0 ? "opening" : "closing"} parentheses.`
      ],
      details: `Depth "${n}"`
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "InvalidParenthesisError"
    });
  }
}
function $c(e, t, n) {
  let r = "";
  if (n)
    for (const s of Object.entries(n)) {
      if (!s)
        continue;
      let o = "";
      for (const i of s[1])
        o += `[${i.type}${i.name ? `:${i.name}` : ""}]`;
      r += `(${s[0]}{${o}})`;
    }
  return t ? `${t}:${e}${r}` : e;
}
const qn = /* @__PURE__ */ new Map([
  // Unnamed
  ["address", { type: "address" }],
  ["bool", { type: "bool" }],
  ["bytes", { type: "bytes" }],
  ["bytes32", { type: "bytes32" }],
  ["int", { type: "int256" }],
  ["int256", { type: "int256" }],
  ["string", { type: "string" }],
  ["uint", { type: "uint256" }],
  ["uint8", { type: "uint8" }],
  ["uint16", { type: "uint16" }],
  ["uint24", { type: "uint24" }],
  ["uint32", { type: "uint32" }],
  ["uint64", { type: "uint64" }],
  ["uint96", { type: "uint96" }],
  ["uint112", { type: "uint112" }],
  ["uint160", { type: "uint160" }],
  ["uint192", { type: "uint192" }],
  ["uint256", { type: "uint256" }],
  // Named
  ["address owner", { type: "address", name: "owner" }],
  ["address to", { type: "address", name: "to" }],
  ["bool approved", { type: "bool", name: "approved" }],
  ["bytes _data", { type: "bytes", name: "_data" }],
  ["bytes data", { type: "bytes", name: "data" }],
  ["bytes signature", { type: "bytes", name: "signature" }],
  ["bytes32 hash", { type: "bytes32", name: "hash" }],
  ["bytes32 r", { type: "bytes32", name: "r" }],
  ["bytes32 root", { type: "bytes32", name: "root" }],
  ["bytes32 s", { type: "bytes32", name: "s" }],
  ["string name", { type: "string", name: "name" }],
  ["string symbol", { type: "string", name: "symbol" }],
  ["string tokenURI", { type: "string", name: "tokenURI" }],
  ["uint tokenId", { type: "uint256", name: "tokenId" }],
  ["uint8 v", { type: "uint8", name: "v" }],
  ["uint256 balance", { type: "uint256", name: "balance" }],
  ["uint256 tokenId", { type: "uint256", name: "tokenId" }],
  ["uint256 value", { type: "uint256", name: "value" }],
  // Indexed
  [
    "event:address indexed from",
    { type: "address", name: "from", indexed: !0 }
  ],
  ["event:address indexed to", { type: "address", name: "to", indexed: !0 }],
  [
    "event:uint indexed tokenId",
    { type: "uint256", name: "tokenId", indexed: !0 }
  ],
  [
    "event:uint256 indexed tokenId",
    { type: "uint256", name: "tokenId", indexed: !0 }
  ]
]);
function fr(e, t = {}) {
  if (ec(e))
    return Bc(e, t);
  if (Xa(e))
    return Pc(e, t);
  if (Ya(e))
    return Ac(e, t);
  if (rc(e))
    return Ic(e, t);
  if (oc(e))
    return Sc(e);
  if (cc(e))
    return {
      type: "receive",
      stateMutability: "payable"
    };
  throw new wc({ signature: e });
}
function Bc(e, t = {}) {
  const n = tc(e);
  if (!n)
    throw new vt({ signature: e, type: "function" });
  const r = se(n.parameters), s = [], o = r.length;
  for (let a = 0; a < o; a++)
    s.push(ke(r[a], {
      modifiers: ur,
      structs: t,
      type: "function"
    }));
  const i = [];
  if (n.returns) {
    const a = se(n.returns), c = a.length;
    for (let u = 0; u < c; u++)
      i.push(ke(a[u], {
        modifiers: ur,
        structs: t,
        type: "function"
      }));
  }
  return {
    name: n.name,
    type: "function",
    stateMutability: n.stateMutability ?? "nonpayable",
    inputs: s,
    outputs: i
  };
}
function Pc(e, t = {}) {
  const n = Qa(e);
  if (!n)
    throw new vt({ signature: e, type: "event" });
  const r = se(n.parameters), s = [], o = r.length;
  for (let i = 0; i < o; i++)
    s.push(ke(r[i], {
      modifiers: uc,
      structs: t,
      type: "event"
    }));
  return { name: n.name, type: "event", inputs: s };
}
function Ac(e, t = {}) {
  const n = Ja(e);
  if (!n)
    throw new vt({ signature: e, type: "error" });
  const r = se(n.parameters), s = [], o = r.length;
  for (let i = 0; i < o; i++)
    s.push(ke(r[i], { structs: t, type: "error" }));
  return { name: n.name, type: "error", inputs: s };
}
function Ic(e, t = {}) {
  const n = sc(e);
  if (!n)
    throw new vt({ signature: e, type: "constructor" });
  const r = se(n.parameters), s = [], o = r.length;
  for (let i = 0; i < o; i++)
    s.push(ke(r[i], { structs: t, type: "constructor" }));
  return {
    type: "constructor",
    stateMutability: n.stateMutability ?? "nonpayable",
    inputs: s
  };
}
function Sc(e) {
  const t = ic(e);
  if (!t)
    throw new vt({ signature: e, type: "fallback" });
  return {
    type: "fallback",
    stateMutability: t.stateMutability ?? "nonpayable"
  };
}
const kc = /^(?<type>[a-zA-Z$_][a-zA-Z0-9$_]*)(?<array>(?:\[\d*?\])+?)?(?:\s(?<modifier>calldata|indexed|memory|storage{1}))?(?:\s(?<name>[a-zA-Z$_][a-zA-Z0-9$_]*))?$/, Tc = /^\((?<type>.+?)\)(?<array>(?:\[\d*?\])+?)?(?:\s(?<modifier>calldata|indexed|memory|storage{1}))?(?:\s(?<name>[a-zA-Z$_][a-zA-Z0-9$_]*))?$/, Nc = /^u?int$/;
function ke(e, t) {
  const n = $c(e, t?.type, t?.structs);
  if (qn.has(n))
    return qn.get(n);
  const r = Ro.test(e), s = ze(r ? Tc : kc, e);
  if (!s)
    throw new pc({ param: e });
  if (s.name && Cc(s.name))
    throw new bc({ param: e, name: s.name });
  const o = s.name ? { name: s.name } : {}, i = s.modifier === "indexed" ? { indexed: !0 } : {}, a = t?.structs ?? {};
  let c, u = {};
  if (r) {
    c = "tuple";
    const f = se(s.type), l = [], h = f.length;
    for (let y = 0; y < h; y++)
      l.push(ke(f[y], { structs: a }));
    u = { components: l };
  } else if (s.type in a)
    c = "tuple", u = { components: a[s.type] };
  else if (Nc.test(s.type))
    c = `${s.type}256`;
  else if (c = s.type, t?.type !== "struct" && !Ho(c))
    throw new lc({ type: c });
  if (s.modifier) {
    if (!t?.modifiers?.has?.(s.modifier))
      throw new mc({
        param: e,
        type: t?.type,
        modifier: s.modifier
      });
    if (ur.has(s.modifier) && !Fc(c, !!s.array))
      throw new yc({
        param: e,
        type: t?.type,
        modifier: s.modifier
      });
  }
  const d = {
    type: `${c}${s.array ?? ""}`,
    ...o,
    ...i,
    ...u
  };
  return qn.set(n, d), d;
}
function se(e, t = [], n = "", r = 0) {
  const s = e.trim().length;
  for (let o = 0; o < s; o++) {
    const i = e[o], a = e.slice(o + 1);
    switch (i) {
      case ",":
        return r === 0 ? se(a, [...t, n.trim()]) : se(a, t, `${n}${i}`, r);
      case "(":
        return se(a, t, `${n}${i}`, r + 1);
      case ")":
        return se(a, t, `${n}${i}`, r - 1);
      default:
        return se(a, t, `${n}${i}`, r);
    }
  }
  if (n === "")
    return t;
  if (r !== 0)
    throw new Ec({ current: n, depth: r });
  return t.push(n.trim()), t;
}
function Ho(e) {
  return e === "address" || e === "bool" || e === "function" || e === "string" || Co.test(e) || Fo.test(e);
}
const Oc = /^(?:after|alias|anonymous|apply|auto|byte|calldata|case|catch|constant|copyof|default|defined|error|event|external|false|final|function|immutable|implements|in|indexed|inline|internal|let|mapping|match|memory|mutable|null|of|override|partial|private|promise|public|pure|reference|relocatable|return|returns|sizeof|static|storage|struct|super|supports|switch|this|true|try|typedef|typeof|var|view|virtual)$/;
function Cc(e) {
  return e === "address" || e === "bool" || e === "function" || e === "string" || e === "tuple" || Co.test(e) || Fo.test(e) || Oc.test(e);
}
function Fc(e, t) {
  return t || e === "bytes" || e === "string" || e === "tuple";
}
function Dr(e) {
  const t = {}, n = e.length;
  for (let i = 0; i < n; i++) {
    const a = e[i];
    if (!Pn(a))
      continue;
    const c = nc(a);
    if (!c)
      throw new vt({ signature: a, type: "struct" });
    const u = c.properties.split(";"), d = [], f = u.length;
    for (let l = 0; l < f; l++) {
      const y = u[l].trim();
      if (!y)
        continue;
      const b = ke(y, {
        type: "struct"
      });
      d.push(b);
    }
    if (!d.length)
      throw new xc({ signature: a });
    t[c.name] = d;
  }
  const r = {}, s = Object.entries(t), o = s.length;
  for (let i = 0; i < o; i++) {
    const [a, c] = s[i];
    r[a] = Do(c, t);
  }
  return r;
}
const Rc = /^(?<type>[a-zA-Z$_][a-zA-Z0-9$_]*)(?<array>(?:\[\d*?\])+?)?$/;
function Do(e, t, n = /* @__PURE__ */ new Set()) {
  const r = [], s = e.length;
  for (let o = 0; o < s; o++) {
    const i = e[o];
    if (Ro.test(i.type))
      r.push(i);
    else {
      const c = ze(Rc, i.type);
      if (!c?.type)
        throw new gc({ abiParameter: i });
      const { array: u, type: d } = c;
      if (d in t) {
        if (n.has(d))
          throw new vc({ type: d });
        r.push({
          ...i,
          type: `tuple${u ?? ""}`,
          components: Do(t[d] ?? [], t, /* @__PURE__ */ new Set([...n, d]))
        });
      } else if (Ho(d))
        r.push(i);
      else
        throw new dc({ type: d });
    }
  }
  return r;
}
function Te(e) {
  const t = Dr(e), n = [], r = e.length;
  for (let s = 0; s < r; s++) {
    const o = e[s];
    Pn(o) || n.push(fr(o, t));
  }
  return n;
}
function Ts(e) {
  let t;
  if (typeof e == "string")
    t = fr(e);
  else {
    const n = Dr(e), r = e.length;
    for (let s = 0; s < r; s++) {
      const o = e[s];
      if (!Pn(o)) {
        t = fr(o, n);
        break;
      }
    }
  }
  if (!t)
    throw new fc({ signature: e });
  return t;
}
function Ue(e) {
  const t = [];
  if (typeof e == "string") {
    const n = se(e), r = n.length;
    for (let s = 0; s < r; s++)
      t.push(ke(n[s], { modifiers: ks }));
  } else {
    const n = Dr(e), r = e.length;
    for (let s = 0; s < r; s++) {
      const o = e[s];
      if (Pn(o))
        continue;
      const i = se(o), a = i.length;
      for (let c = 0; c < a; c++)
        t.push(ke(i[c], { modifiers: ks, structs: n }));
    }
  }
  if (t.length === 0)
    throw new hc({ params: e });
  return t;
}
function R(e, t, n) {
  const r = e[t.name];
  if (typeof r == "function")
    return r;
  const s = e[n];
  return typeof s == "function" ? s : (o) => t(e, o);
}
function Ne(e, { includeName: t = !1 } = {}) {
  if (e.type !== "function" && e.type !== "event" && e.type !== "error")
    throw new Wc(e.type);
  return `${e.name}(${An(e.inputs, { includeName: t })})`;
}
function An(e, { includeName: t = !1 } = {}) {
  return e ? e.map((n) => zc(n, { includeName: t })).join(t ? ", " : ",") : "";
}
function zc(e, { includeName: t }) {
  return e.type.startsWith("tuple") ? `(${An(e.components, { includeName: t })})${e.type.slice(5)}` : e.type + (t && e.name ? ` ${e.name}` : "");
}
function ue(e, { strict: t = !0 } = {}) {
  return !e || typeof e != "string" ? !1 : t ? /^0x[0-9a-fA-F]*$/.test(e) : e.startsWith("0x");
}
function D(e) {
  return ue(e, { strict: !1 }) ? Math.ceil((e.length - 2) / 2) : e.length;
}
const Go = "2.26.3";
let Vn = {
  getDocsUrl: ({ docsBaseUrl: e, docsPath: t = "", docsSlug: n }) => t ? `${e ?? "https://viem.sh"}${t}${n ? `#${n}` : ""}` : void 0,
  version: `viem@${Go}`
}, x = class dr extends Error {
  constructor(t, n = {}) {
    const r = n.cause instanceof dr ? n.cause.details : n.cause?.message ? n.cause.message : n.details, s = n.cause instanceof dr && n.cause.docsPath || n.docsPath, o = Vn.getDocsUrl?.({ ...n, docsPath: s }), i = [
      t || "An error occurred.",
      "",
      ...n.metaMessages ? [...n.metaMessages, ""] : [],
      ...o ? [`Docs: ${o}`] : [],
      ...r ? [`Details: ${r}`] : [],
      ...Vn.version ? [`Version: ${Vn.version}`] : []
    ].join(`
`);
    super(i, n.cause ? { cause: n.cause } : void 0), Object.defineProperty(this, "details", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "docsPath", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "metaMessages", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "shortMessage", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "version", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "BaseError"
    }), this.details = r, this.docsPath = s, this.metaMessages = n.metaMessages, this.name = n.name ?? this.name, this.shortMessage = t, this.version = Go;
  }
  walk(t) {
    return qo(this, t);
  }
};
function qo(e, t) {
  return t?.(e) ? e : e && typeof e == "object" && "cause" in e && e.cause !== void 0 ? qo(e.cause, t) : t ? null : e;
}
class Mc extends x {
  constructor({ docsPath: t }) {
    super([
      "A constructor was not found on the ABI.",
      "Make sure you are using the correct ABI and that the constructor exists on it."
    ].join(`
`), {
      docsPath: t,
      name: "AbiConstructorNotFoundError"
    });
  }
}
class Ns extends x {
  constructor({ docsPath: t }) {
    super([
      "Constructor arguments were provided (`args`), but a constructor parameters (`inputs`) were not found on the ABI.",
      "Make sure you are using the correct ABI, and that the `inputs` attribute on the constructor exists."
    ].join(`
`), {
      docsPath: t,
      name: "AbiConstructorParamsNotFoundError"
    });
  }
}
class Vo extends x {
  constructor({ data: t, params: n, size: r }) {
    super([`Data size of ${r} bytes is too small for given parameters.`].join(`
`), {
      metaMessages: [
        `Params: (${An(n, { includeName: !0 })})`,
        `Data:   ${t} (${r} bytes)`
      ],
      name: "AbiDecodingDataSizeTooSmallError"
    }), Object.defineProperty(this, "data", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "params", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "size", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.data = t, this.params = n, this.size = r;
  }
}
class Kt extends x {
  constructor() {
    super('Cannot decode zero data ("0x") with ABI parameters.', {
      name: "AbiDecodingZeroDataError"
    });
  }
}
class Lc extends x {
  constructor({ expectedLength: t, givenLength: n, type: r }) {
    super([
      `ABI encoding array length mismatch for type ${r}.`,
      `Expected length: ${t}`,
      `Given length: ${n}`
    ].join(`
`), { name: "AbiEncodingArrayLengthMismatchError" });
  }
}
class Uc extends x {
  constructor({ expectedSize: t, value: n }) {
    super(`Size of bytes "${n}" (bytes${D(n)}) does not match expected size (bytes${t}).`, { name: "AbiEncodingBytesSizeMismatchError" });
  }
}
class jc extends x {
  constructor({ expectedLength: t, givenLength: n }) {
    super([
      "ABI encoding params/values length mismatch.",
      `Expected length (params): ${t}`,
      `Given length (values): ${n}`
    ].join(`
`), { name: "AbiEncodingLengthMismatchError" });
  }
}
class Zo extends x {
  constructor(t, { docsPath: n }) {
    super([
      `Encoded error signature "${t}" not found on ABI.`,
      "Make sure you are using the correct ABI and that the error exists on it.",
      `You can look up the decoded signature here: https://openchain.xyz/signatures?query=${t}.`
    ].join(`
`), {
      docsPath: n,
      name: "AbiErrorSignatureNotFoundError"
    }), Object.defineProperty(this, "signature", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.signature = t;
  }
}
class _c extends x {
  constructor({ docsPath: t }) {
    super("Cannot extract event signature from empty topics.", {
      docsPath: t,
      name: "AbiEventSignatureEmptyTopicsError"
    });
  }
}
class Wo extends x {
  constructor(t, { docsPath: n }) {
    super([
      `Encoded event signature "${t}" not found on ABI.`,
      "Make sure you are using the correct ABI and that the event exists on it.",
      `You can look up the signature here: https://openchain.xyz/signatures?query=${t}.`
    ].join(`
`), {
      docsPath: n,
      name: "AbiEventSignatureNotFoundError"
    });
  }
}
class Os extends x {
  constructor(t, { docsPath: n } = {}) {
    super([
      `Event ${t ? `"${t}" ` : ""}not found on ABI.`,
      "Make sure you are using the correct ABI and that the event exists on it."
    ].join(`
`), {
      docsPath: n,
      name: "AbiEventNotFoundError"
    });
  }
}
class wn extends x {
  constructor(t, { docsPath: n } = {}) {
    super([
      `Function ${t ? `"${t}" ` : ""}not found on ABI.`,
      "Make sure you are using the correct ABI and that the function exists on it."
    ].join(`
`), {
      docsPath: n,
      name: "AbiFunctionNotFoundError"
    });
  }
}
class Hc extends x {
  constructor(t, { docsPath: n }) {
    super([
      `Function "${t}" does not contain any \`outputs\` on ABI.`,
      "Cannot decode function result without knowing what the parameter types are.",
      "Make sure you are using the correct ABI and that the function exists on it."
    ].join(`
`), {
      docsPath: n,
      name: "AbiFunctionOutputsNotFoundError"
    });
  }
}
class Dc extends x {
  constructor(t, n) {
    super("Found ambiguous types in overloaded ABI items.", {
      metaMessages: [
        `\`${t.type}\` in \`${Ne(t.abiItem)}\`, and`,
        `\`${n.type}\` in \`${Ne(n.abiItem)}\``,
        "",
        "These types encode differently and cannot be distinguished at runtime.",
        "Remove one of the ambiguous items in the ABI."
      ],
      name: "AbiItemAmbiguityError"
    });
  }
}
let Gc = class extends x {
  constructor({ expectedSize: t, givenSize: n }) {
    super(`Expected bytes${t}, got bytes${n}.`, {
      name: "BytesSizeMismatchError"
    });
  }
};
class Ot extends x {
  constructor({ abiItem: t, data: n, params: r, size: s }) {
    super([
      `Data size of ${s} bytes is too small for non-indexed event parameters.`
    ].join(`
`), {
      metaMessages: [
        `Params: (${An(r, { includeName: !0 })})`,
        `Data:   ${n} (${s} bytes)`
      ],
      name: "DecodeLogDataMismatch"
    }), Object.defineProperty(this, "abiItem", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "data", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "params", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "size", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.abiItem = t, this.data = n, this.params = r, this.size = s;
  }
}
class In extends x {
  constructor({ abiItem: t, param: n }) {
    super([
      `Expected a topic for indexed event parameter${n.name ? ` "${n.name}"` : ""} on event "${Ne(t, { includeName: !0 })}".`
    ].join(`
`), { name: "DecodeLogTopicsMismatch" }), Object.defineProperty(this, "abiItem", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.abiItem = t;
  }
}
class qc extends x {
  constructor(t, { docsPath: n }) {
    super([
      `Type "${t}" is not a valid encoding type.`,
      "Please provide a valid ABI type."
    ].join(`
`), { docsPath: n, name: "InvalidAbiEncodingType" });
  }
}
class Vc extends x {
  constructor(t, { docsPath: n }) {
    super([
      `Type "${t}" is not a valid decoding type.`,
      "Please provide a valid ABI type."
    ].join(`
`), { docsPath: n, name: "InvalidAbiDecodingType" });
  }
}
let Zc = class extends x {
  constructor(t) {
    super([`Value "${t}" is not a valid array.`].join(`
`), {
      name: "InvalidArrayError"
    });
  }
};
class Wc extends x {
  constructor(t) {
    super([
      `"${t}" is not a valid definition type.`,
      'Valid types: "function", "event", "error"'
    ].join(`
`), { name: "InvalidDefinitionTypeError" });
  }
}
class Kc extends x {
  constructor(t) {
    super(`Filter type "${t}" is not supported.`, {
      name: "FilterTypeNotSupportedError"
    });
  }
}
let Ko = class extends x {
  constructor({ offset: t, position: n, size: r }) {
    super(`Slice ${n === "start" ? "starting" : "ending"} at offset "${t}" is out-of-bounds (size: ${r}).`, { name: "SliceOffsetOutOfBoundsError" });
  }
}, Yo = class extends x {
  constructor({ size: t, targetSize: n, type: r }) {
    super(`${r.charAt(0).toUpperCase()}${r.slice(1).toLowerCase()} size (${t}) exceeds padding size (${n}).`, { name: "SizeExceedsPaddingSizeError" });
  }
};
class Cs extends x {
  constructor({ size: t, targetSize: n, type: r }) {
    super(`${r.charAt(0).toUpperCase()}${r.slice(1).toLowerCase()} is expected to be ${n} ${r} long, but is ${t} ${r} long.`, { name: "InvalidBytesLengthError" });
  }
}
function Et(e, { dir: t, size: n = 32 } = {}) {
  return typeof e == "string" ? je(e, { dir: t, size: n }) : Yc(e, { dir: t, size: n });
}
function je(e, { dir: t, size: n = 32 } = {}) {
  if (n === null)
    return e;
  const r = e.replace("0x", "");
  if (r.length > n * 2)
    throw new Yo({
      size: Math.ceil(r.length / 2),
      targetSize: n,
      type: "hex"
    });
  return `0x${r[t === "right" ? "padEnd" : "padStart"](n * 2, "0")}`;
}
function Yc(e, { dir: t, size: n = 32 } = {}) {
  if (n === null)
    return e;
  if (e.length > n)
    throw new Yo({
      size: e.length,
      targetSize: n,
      type: "bytes"
    });
  const r = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    const o = t === "right";
    r[o ? s : n - s - 1] = e[o ? s : e.length - s - 1];
  }
  return r;
}
let Jo = class extends x {
  constructor({ max: t, min: n, signed: r, size: s, value: o }) {
    super(`Number "${o}" is not in safe ${s ? `${s * 8}-bit ${r ? "signed" : "unsigned"} ` : ""}integer range ${t ? `(${n} to ${t})` : `(above ${n})`}`, { name: "IntegerOutOfRangeError" });
  }
};
class Jc extends x {
  constructor(t) {
    super(`Bytes value "${t}" is not a valid boolean. The bytes array must contain a single byte of either a 0 or 1 value.`, {
      name: "InvalidBytesBooleanError"
    });
  }
}
class Xc extends x {
  constructor(t) {
    super(`Hex value "${t}" is not a valid boolean. The hex value must be "0x0" (false) or "0x1" (true).`, { name: "InvalidHexBooleanError" });
  }
}
let Qc = class extends x {
  constructor({ givenSize: t, maxSize: n }) {
    super(`Size cannot exceed ${n} bytes. Given size: ${t} bytes.`, { name: "SizeOverflowError" });
  }
};
function Ze(e, { dir: t = "left" } = {}) {
  let n = typeof e == "string" ? e.replace("0x", "") : e, r = 0;
  for (let s = 0; s < n.length - 1 && n[t === "left" ? s : n.length - s - 1].toString() === "0"; s++)
    r++;
  return n = t === "left" ? n.slice(r) : n.slice(0, n.length - r), typeof e == "string" ? (n.length === 1 && t === "right" && (n = `${n}0`), `0x${n.length % 2 === 1 ? `0${n}` : n}`) : n;
}
function le(e, { size: t }) {
  if (D(e) > t)
    throw new Qc({
      givenSize: D(e),
      maxSize: t
    });
}
function ge(e, t = {}) {
  const { signed: n } = t;
  t.size && le(e, { size: t.size });
  const r = BigInt(e);
  if (!n)
    return r;
  const s = (e.length - 2) / 2, o = (1n << BigInt(s) * 8n - 1n) - 1n;
  return r <= o ? r : r - BigInt(`0x${"f".padStart(s * 2, "f")}`) - 1n;
}
function eu(e, t = {}) {
  let n = e;
  if (t.size && (le(n, { size: t.size }), n = Ze(n)), Ze(n) === "0x00")
    return !1;
  if (Ze(n) === "0x01")
    return !0;
  throw new Xc(n);
}
function Oe(e, t = {}) {
  return Number(ge(e, t));
}
const tu = /* @__PURE__ */ Array.from({ length: 256 }, (e, t) => t.toString(16).padStart(2, "0"));
function Ce(e, t = {}) {
  return typeof e == "number" || typeof e == "bigint" ? F(e, t) : typeof e == "string" ? Ct(e, t) : typeof e == "boolean" ? Xo(e, t) : V(e, t);
}
function Xo(e, t = {}) {
  const n = `0x${Number(e)}`;
  return typeof t.size == "number" ? (le(n, { size: t.size }), Et(n, { size: t.size })) : n;
}
function V(e, t = {}) {
  let n = "";
  for (let s = 0; s < e.length; s++)
    n += tu[e[s]];
  const r = `0x${n}`;
  return typeof t.size == "number" ? (le(r, { size: t.size }), Et(r, { dir: "right", size: t.size })) : r;
}
function F(e, t = {}) {
  const { signed: n, size: r } = t, s = BigInt(e);
  let o;
  r ? n ? o = (1n << BigInt(r) * 8n - 1n) - 1n : o = 2n ** (BigInt(r) * 8n) - 1n : typeof e == "number" && (o = BigInt(Number.MAX_SAFE_INTEGER));
  const i = typeof o == "bigint" && n ? -o - 1n : 0;
  if (o && s > o || s < i) {
    const c = typeof e == "bigint" ? "n" : "";
    throw new Jo({
      max: o ? `${o}${c}` : void 0,
      min: `${i}${c}`,
      signed: n,
      size: r,
      value: `${e}${c}`
    });
  }
  const a = `0x${(n && s < 0 ? (1n << BigInt(r * 8)) + BigInt(s) : s).toString(16)}`;
  return r ? Et(a, { size: r }) : a;
}
const nu = /* @__PURE__ */ new TextEncoder();
function Ct(e, t = {}) {
  const n = nu.encode(e);
  return V(n, t);
}
const ru = /* @__PURE__ */ new TextEncoder();
function $t(e, t = {}) {
  return typeof e == "number" || typeof e == "bigint" ? ou(e, t) : typeof e == "boolean" ? su(e, t) : ue(e) ? fe(e, t) : We(e, t);
}
function su(e, t = {}) {
  const n = new Uint8Array(1);
  return n[0] = Number(e), typeof t.size == "number" ? (le(n, { size: t.size }), Et(n, { size: t.size })) : n;
}
const Ee = {
  zero: 48,
  nine: 57,
  A: 65,
  F: 70,
  a: 97,
  f: 102
};
function Fs(e) {
  if (e >= Ee.zero && e <= Ee.nine)
    return e - Ee.zero;
  if (e >= Ee.A && e <= Ee.F)
    return e - (Ee.A - 10);
  if (e >= Ee.a && e <= Ee.f)
    return e - (Ee.a - 10);
}
function fe(e, t = {}) {
  let n = e;
  t.size && (le(n, { size: t.size }), n = Et(n, { dir: "right", size: t.size }));
  let r = n.slice(2);
  r.length % 2 && (r = `0${r}`);
  const s = r.length / 2, o = new Uint8Array(s);
  for (let i = 0, a = 0; i < s; i++) {
    const c = Fs(r.charCodeAt(a++)), u = Fs(r.charCodeAt(a++));
    if (c === void 0 || u === void 0)
      throw new x(`Invalid byte sequence ("${r[a - 2]}${r[a - 1]}" in "${r}").`);
    o[i] = c * 16 + u;
  }
  return o;
}
function ou(e, t) {
  const n = F(e, t);
  return fe(n);
}
function We(e, t = {}) {
  const n = ru.encode(e);
  return typeof t.size == "number" ? (le(n, { size: t.size }), Et(n, { dir: "right", size: t.size })) : n;
}
function xn(e) {
  if (!Number.isSafeInteger(e) || e < 0)
    throw new Error("positive integer expected, got " + e);
}
function iu(e) {
  return e instanceof Uint8Array || ArrayBuffer.isView(e) && e.constructor.name === "Uint8Array";
}
function Yt(e, ...t) {
  if (!iu(e))
    throw new Error("Uint8Array expected");
  if (t.length > 0 && !t.includes(e.length))
    throw new Error("Uint8Array expected of length " + t + ", got length=" + e.length);
}
function au(e) {
  if (typeof e != "function" || typeof e.create != "function")
    throw new Error("Hash should be wrapped by utils.wrapConstructor");
  xn(e.outputLen), xn(e.blockLen);
}
function pt(e, t = !0) {
  if (e.destroyed)
    throw new Error("Hash instance has been destroyed");
  if (t && e.finished)
    throw new Error("Hash#digest() has already been called");
}
function Qo(e, t) {
  Yt(e);
  const n = t.outputLen;
  if (e.length < n)
    throw new Error("digestInto() expects output buffer of length at least " + n);
}
const fn = /* @__PURE__ */ BigInt(2 ** 32 - 1), Rs = /* @__PURE__ */ BigInt(32);
function cu(e, t = !1) {
  return t ? { h: Number(e & fn), l: Number(e >> Rs & fn) } : { h: Number(e >> Rs & fn) | 0, l: Number(e & fn) | 0 };
}
function uu(e, t = !1) {
  let n = new Uint32Array(e.length), r = new Uint32Array(e.length);
  for (let s = 0; s < e.length; s++) {
    const { h: o, l: i } = cu(e[s], t);
    [n[s], r[s]] = [o, i];
  }
  return [n, r];
}
const fu = (e, t, n) => e << n | t >>> 32 - n, du = (e, t, n) => t << n | e >>> 32 - n, lu = (e, t, n) => t << n - 32 | e >>> 64 - n, hu = (e, t, n) => e << n - 32 | t >>> 64 - n, it = typeof globalThis == "object" && "crypto" in globalThis ? globalThis.crypto : void 0;
/*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) */
function pu(e) {
  return new Uint32Array(e.buffer, e.byteOffset, Math.floor(e.byteLength / 4));
}
function Zn(e) {
  return new DataView(e.buffer, e.byteOffset, e.byteLength);
}
function me(e, t) {
  return e << 32 - t | e >>> t;
}
const zs = new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68;
function bu(e) {
  return e << 24 & 4278190080 | e << 8 & 16711680 | e >>> 8 & 65280 | e >>> 24 & 255;
}
function Ms(e) {
  for (let t = 0; t < e.length; t++)
    e[t] = bu(e[t]);
}
function mu(e) {
  if (typeof e != "string")
    throw new Error("utf8ToBytes expected string, got " + typeof e);
  return new Uint8Array(new TextEncoder().encode(e));
}
function Sn(e) {
  return typeof e == "string" && (e = mu(e)), Yt(e), e;
}
function yu(...e) {
  let t = 0;
  for (let r = 0; r < e.length; r++) {
    const s = e[r];
    Yt(s), t += s.length;
  }
  const n = new Uint8Array(t);
  for (let r = 0, s = 0; r < e.length; r++) {
    const o = e[r];
    n.set(o, s), s += o.length;
  }
  return n;
}
let Gr = class {
  // Safe version that clones internal state
  clone() {
    return this._cloneInto();
  }
};
function ei(e) {
  const t = (r) => e().update(Sn(r)).digest(), n = e();
  return t.outputLen = n.outputLen, t.blockLen = n.blockLen, t.create = () => e(), t;
}
function gu(e = 32) {
  if (it && typeof it.getRandomValues == "function")
    return it.getRandomValues(new Uint8Array(e));
  if (it && typeof it.randomBytes == "function")
    return it.randomBytes(e);
  throw new Error("crypto.getRandomValues must be defined");
}
const ti = [], ni = [], ri = [], wu = /* @__PURE__ */ BigInt(0), kt = /* @__PURE__ */ BigInt(1), xu = /* @__PURE__ */ BigInt(2), vu = /* @__PURE__ */ BigInt(7), Eu = /* @__PURE__ */ BigInt(256), $u = /* @__PURE__ */ BigInt(113);
for (let e = 0, t = kt, n = 1, r = 0; e < 24; e++) {
  [n, r] = [r, (2 * n + 3 * r) % 5], ti.push(2 * (5 * r + n)), ni.push((e + 1) * (e + 2) / 2 % 64);
  let s = wu;
  for (let o = 0; o < 7; o++)
    t = (t << kt ^ (t >> vu) * $u) % Eu, t & xu && (s ^= kt << (kt << /* @__PURE__ */ BigInt(o)) - kt);
  ri.push(s);
}
const [Bu, Pu] = /* @__PURE__ */ uu(ri, !0), Ls = (e, t, n) => n > 32 ? lu(e, t, n) : fu(e, t, n), Us = (e, t, n) => n > 32 ? hu(e, t, n) : du(e, t, n);
function Au(e, t = 24) {
  const n = new Uint32Array(10);
  for (let r = 24 - t; r < 24; r++) {
    for (let i = 0; i < 10; i++)
      n[i] = e[i] ^ e[i + 10] ^ e[i + 20] ^ e[i + 30] ^ e[i + 40];
    for (let i = 0; i < 10; i += 2) {
      const a = (i + 8) % 10, c = (i + 2) % 10, u = n[c], d = n[c + 1], f = Ls(u, d, 1) ^ n[a], l = Us(u, d, 1) ^ n[a + 1];
      for (let h = 0; h < 50; h += 10)
        e[i + h] ^= f, e[i + h + 1] ^= l;
    }
    let s = e[2], o = e[3];
    for (let i = 0; i < 24; i++) {
      const a = ni[i], c = Ls(s, o, a), u = Us(s, o, a), d = ti[i];
      s = e[d], o = e[d + 1], e[d] = c, e[d + 1] = u;
    }
    for (let i = 0; i < 50; i += 10) {
      for (let a = 0; a < 10; a++)
        n[a] = e[i + a];
      for (let a = 0; a < 10; a++)
        e[i + a] ^= ~n[(a + 2) % 10] & n[(a + 4) % 10];
    }
    e[0] ^= Bu[r], e[1] ^= Pu[r];
  }
  n.fill(0);
}
let Iu = class si extends Gr {
  // NOTE: we accept arguments in bytes instead of bits here.
  constructor(t, n, r, s = !1, o = 24) {
    if (super(), this.blockLen = t, this.suffix = n, this.outputLen = r, this.enableXOF = s, this.rounds = o, this.pos = 0, this.posOut = 0, this.finished = !1, this.destroyed = !1, xn(r), 0 >= this.blockLen || this.blockLen >= 200)
      throw new Error("Sha3 supports only keccak-f1600 function");
    this.state = new Uint8Array(200), this.state32 = pu(this.state);
  }
  keccak() {
    zs || Ms(this.state32), Au(this.state32, this.rounds), zs || Ms(this.state32), this.posOut = 0, this.pos = 0;
  }
  update(t) {
    pt(this);
    const { blockLen: n, state: r } = this;
    t = Sn(t);
    const s = t.length;
    for (let o = 0; o < s; ) {
      const i = Math.min(n - this.pos, s - o);
      for (let a = 0; a < i; a++)
        r[this.pos++] ^= t[o++];
      this.pos === n && this.keccak();
    }
    return this;
  }
  finish() {
    if (this.finished)
      return;
    this.finished = !0;
    const { state: t, suffix: n, pos: r, blockLen: s } = this;
    t[r] ^= n, (n & 128) !== 0 && r === s - 1 && this.keccak(), t[s - 1] ^= 128, this.keccak();
  }
  writeInto(t) {
    pt(this, !1), Yt(t), this.finish();
    const n = this.state, { blockLen: r } = this;
    for (let s = 0, o = t.length; s < o; ) {
      this.posOut >= r && this.keccak();
      const i = Math.min(r - this.posOut, o - s);
      t.set(n.subarray(this.posOut, this.posOut + i), s), this.posOut += i, s += i;
    }
    return t;
  }
  xofInto(t) {
    if (!this.enableXOF)
      throw new Error("XOF is not possible for this instance");
    return this.writeInto(t);
  }
  xof(t) {
    return xn(t), this.xofInto(new Uint8Array(t));
  }
  digestInto(t) {
    if (Qo(t, this), this.finished)
      throw new Error("digest() was already called");
    return this.writeInto(t), this.destroy(), t;
  }
  digest() {
    return this.digestInto(new Uint8Array(this.outputLen));
  }
  destroy() {
    this.destroyed = !0, this.state.fill(0);
  }
  _cloneInto(t) {
    const { blockLen: n, suffix: r, outputLen: s, rounds: o, enableXOF: i } = this;
    return t || (t = new si(n, r, s, i, o)), t.state32.set(this.state32), t.pos = this.pos, t.posOut = this.posOut, t.finished = this.finished, t.rounds = o, t.suffix = r, t.outputLen = s, t.enableXOF = i, t.destroyed = this.destroyed, t;
  }
};
const Su = (e, t, n) => ei(() => new Iu(t, e, n)), ku = /* @__PURE__ */ Su(1, 136, 256 / 8);
function G(e, t) {
  const n = t || "hex", r = ku(ue(e, { strict: !1 }) ? $t(e) : e);
  return n === "bytes" ? r : Ce(r);
}
const Tu = (e) => G($t(e));
function Nu(e) {
  return Tu(e);
}
function Ou(e) {
  let t = !0, n = "", r = 0, s = "", o = !1;
  for (let i = 0; i < e.length; i++) {
    const a = e[i];
    if (["(", ")", ","].includes(a) && (t = !0), a === "(" && r++, a === ")" && r--, !!t) {
      if (r === 0) {
        if (a === " " && ["event", "function", ""].includes(s))
          s = "";
        else if (s += a, a === ")") {
          o = !0;
          break;
        }
        continue;
      }
      if (a === " ") {
        e[i - 1] !== "," && n !== "," && n !== ",(" && (n = "", t = !1);
        continue;
      }
      s += a, n += a;
    }
  }
  if (!o)
    throw new x("Unable to normalize signature.");
  return s;
}
const Cu = (e) => {
  const t = typeof e == "string" ? e : gn(e);
  return Ou(t);
};
function oi(e) {
  return Nu(Cu(e));
}
const kn = oi;
let _e = class extends x {
  constructor({ address: t }) {
    super(`Address "${t}" is invalid.`, {
      metaMessages: [
        "- Address must be a hex value of 20 bytes (40 hex characters).",
        "- Address must match its checksum counterpart."
      ],
      name: "InvalidAddressError"
    });
  }
}, qr = class extends Map {
  constructor(t) {
    super(), Object.defineProperty(this, "maxSize", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.maxSize = t;
  }
  get(t) {
    const n = super.get(t);
    return super.has(t) && n !== void 0 && (this.delete(t), super.set(t, n)), n;
  }
  set(t, n) {
    if (super.set(t, n), this.maxSize && this.size > this.maxSize) {
      const r = this.keys().next().value;
      r && this.delete(r);
    }
    return this;
  }
};
const Wn = /* @__PURE__ */ new qr(8192);
function Tn(e, t) {
  if (Wn.has(`${e}.${t}`))
    return Wn.get(`${e}.${t}`);
  const n = e.substring(2).toLowerCase(), r = G(We(n), "bytes"), s = n.split("");
  for (let i = 0; i < 40; i += 2)
    r[i >> 1] >> 4 >= 8 && s[i] && (s[i] = s[i].toUpperCase()), (r[i >> 1] & 15) >= 8 && s[i + 1] && (s[i + 1] = s[i + 1].toUpperCase());
  const o = `0x${s.join("")}`;
  return Wn.set(`${e}.${t}`, o), o;
}
function ii(e, t) {
  if (!de(e, { strict: !1 }))
    throw new _e({ address: e });
  return Tn(e, t);
}
const Fu = /^0x[a-fA-F0-9]{40}$/, Kn = /* @__PURE__ */ new qr(8192);
function de(e, t) {
  const { strict: n = !0 } = t ?? {}, r = `${e}.${n}`;
  if (Kn.has(r))
    return Kn.get(r);
  const s = Fu.test(e) ? e.toLowerCase() === e ? !0 : n ? Tn(e) === e : !0 : !1;
  return Kn.set(r, s), s;
}
function we(e) {
  return typeof e[0] == "string" ? Jt(e) : Ru(e);
}
function Ru(e) {
  let t = 0;
  for (const s of e)
    t += s.length;
  const n = new Uint8Array(t);
  let r = 0;
  for (const s of e)
    n.set(s, r), r += s.length;
  return n;
}
function Jt(e) {
  return `0x${e.reduce((t, n) => t + n.replace("0x", ""), "")}`;
}
function vn(e, t, n, { strict: r } = {}) {
  return ue(e, { strict: !1 }) ? fi(e, t, n, {
    strict: r
  }) : ui(e, t, n, {
    strict: r
  });
}
function ai(e, t) {
  if (typeof t == "number" && t > 0 && t > D(e) - 1)
    throw new Ko({
      offset: t,
      position: "start",
      size: D(e)
    });
}
function ci(e, t, n) {
  if (typeof t == "number" && typeof n == "number" && D(e) !== n - t)
    throw new Ko({
      offset: n,
      position: "end",
      size: D(e)
    });
}
function ui(e, t, n, { strict: r } = {}) {
  ai(e, t);
  const s = e.slice(t, n);
  return r && ci(s, t, n), s;
}
function fi(e, t, n, { strict: r } = {}) {
  ai(e, t);
  const s = `0x${e.replace("0x", "").slice((t ?? 0) * 2, (n ?? e.length) * 2)}`;
  return r && ci(s, t, n), s;
}
const zu = /^bytes([1-9]|1[0-9]|2[0-9]|3[0-2])?$/, di = /^(u?int)(8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248|256)?$/;
function J(e, t) {
  if (e.length !== t.length)
    throw new jc({
      expectedLength: e.length,
      givenLength: t.length
    });
  const n = Mu({
    params: e,
    values: t
  }), r = Zr(n);
  return r.length === 0 ? "0x" : r;
}
function Mu({ params: e, values: t }) {
  const n = [];
  for (let r = 0; r < e.length; r++)
    n.push(Vr({ param: e[r], value: t[r] }));
  return n;
}
function Vr({ param: e, value: t }) {
  const n = Wr(e.type);
  if (n) {
    const [r, s] = n;
    return Uu(t, { length: r, param: { ...e, type: s } });
  }
  if (e.type === "tuple")
    return Gu(t, {
      param: e
    });
  if (e.type === "address")
    return Lu(t);
  if (e.type === "bool")
    return _u(t);
  if (e.type.startsWith("uint") || e.type.startsWith("int")) {
    const r = e.type.startsWith("int"), [, , s = "256"] = di.exec(e.type) ?? [];
    return Hu(t, {
      signed: r,
      size: Number(s)
    });
  }
  if (e.type.startsWith("bytes"))
    return ju(t, { param: e });
  if (e.type === "string")
    return Du(t);
  throw new qc(e.type, {
    docsPath: "/docs/contract/encodeAbiParameters"
  });
}
function Zr(e) {
  let t = 0;
  for (let o = 0; o < e.length; o++) {
    const { dynamic: i, encoded: a } = e[o];
    i ? t += 32 : t += D(a);
  }
  const n = [], r = [];
  let s = 0;
  for (let o = 0; o < e.length; o++) {
    const { dynamic: i, encoded: a } = e[o];
    i ? (n.push(F(t + s, { size: 32 })), r.push(a), s += D(a)) : n.push(a);
  }
  return we([...n, ...r]);
}
function Lu(e) {
  if (!de(e))
    throw new _e({ address: e });
  return { dynamic: !1, encoded: je(e.toLowerCase()) };
}
function Uu(e, { length: t, param: n }) {
  const r = t === null;
  if (!Array.isArray(e))
    throw new Zc(e);
  if (!r && e.length !== t)
    throw new Lc({
      expectedLength: t,
      givenLength: e.length,
      type: `${n.type}[${t}]`
    });
  let s = !1;
  const o = [];
  for (let i = 0; i < e.length; i++) {
    const a = Vr({ param: n, value: e[i] });
    a.dynamic && (s = !0), o.push(a);
  }
  if (r || s) {
    const i = Zr(o);
    if (r) {
      const a = F(o.length, { size: 32 });
      return {
        dynamic: !0,
        encoded: o.length > 0 ? we([a, i]) : a
      };
    }
    if (s)
      return { dynamic: !0, encoded: i };
  }
  return {
    dynamic: !1,
    encoded: we(o.map(({ encoded: i }) => i))
  };
}
function ju(e, { param: t }) {
  const [, n] = t.type.split("bytes"), r = D(e);
  if (!n) {
    let s = e;
    return r % 32 !== 0 && (s = je(s, {
      dir: "right",
      size: Math.ceil((e.length - 2) / 2 / 32) * 32
    })), {
      dynamic: !0,
      encoded: we([je(F(r, { size: 32 })), s])
    };
  }
  if (r !== Number.parseInt(n))
    throw new Uc({
      expectedSize: Number.parseInt(n),
      value: e
    });
  return { dynamic: !1, encoded: je(e, { dir: "right" }) };
}
function _u(e) {
  if (typeof e != "boolean")
    throw new x(`Invalid boolean value: "${e}" (type: ${typeof e}). Expected: \`true\` or \`false\`.`);
  return { dynamic: !1, encoded: je(Xo(e)) };
}
function Hu(e, { signed: t, size: n = 256 }) {
  if (typeof n == "number") {
    const r = 2n ** (BigInt(n) - (t ? 1n : 0n)) - 1n, s = t ? -r - 1n : 0n;
    if (e > r || e < s)
      throw new Jo({
        max: r.toString(),
        min: s.toString(),
        signed: t,
        size: n / 8,
        value: e.toString()
      });
  }
  return {
    dynamic: !1,
    encoded: F(e, {
      size: 32,
      signed: t
    })
  };
}
function Du(e) {
  const t = Ct(e), n = Math.ceil(D(t) / 32), r = [];
  for (let s = 0; s < n; s++)
    r.push(je(vn(t, s * 32, (s + 1) * 32), {
      dir: "right"
    }));
  return {
    dynamic: !0,
    encoded: we([
      je(F(D(t), { size: 32 })),
      ...r
    ])
  };
}
function Gu(e, { param: t }) {
  let n = !1;
  const r = [];
  for (let s = 0; s < t.components.length; s++) {
    const o = t.components[s], i = Array.isArray(e) ? s : o.name, a = Vr({
      param: o,
      value: e[i]
    });
    r.push(a), a.dynamic && (n = !0);
  }
  return {
    dynamic: n,
    encoded: n ? Zr(r) : we(r.map(({ encoded: s }) => s))
  };
}
function Wr(e) {
  const t = e.match(/^(.*)\[(\d+)?\]$/);
  return t ? (
    // Return `null` if the array is dynamic.
    [t[2] ? Number(t[2]) : null, t[1]]
  ) : void 0;
}
const Kr = (e) => vn(oi(e), 0, 4);
function Xt(e) {
  const { abi: t, args: n = [], name: r } = e, s = ue(r, { strict: !1 }), o = t.filter((a) => s ? a.type === "function" ? Kr(a) === r : a.type === "event" ? kn(a) === r : !1 : "name" in a && a.name === r);
  if (o.length === 0)
    return;
  if (o.length === 1)
    return o[0];
  let i;
  for (const a of o) {
    if (!("inputs" in a))
      continue;
    if (!n || n.length === 0) {
      if (!a.inputs || a.inputs.length === 0)
        return a;
      continue;
    }
    if (!a.inputs || a.inputs.length === 0 || a.inputs.length !== n.length)
      continue;
    if (n.every((u, d) => {
      const f = "inputs" in a && a.inputs[d];
      return f ? lr(u, f) : !1;
    })) {
      if (i && "inputs" in i && i.inputs) {
        const u = li(a.inputs, i.inputs, n);
        if (u)
          throw new Dc({
            abiItem: a,
            type: u[0]
          }, {
            abiItem: i,
            type: u[1]
          });
      }
      i = a;
    }
  }
  return i || o[0];
}
function lr(e, t) {
  const n = typeof e, r = t.type;
  switch (r) {
    case "address":
      return de(e, { strict: !1 });
    case "bool":
      return n === "boolean";
    case "function":
      return n === "string";
    case "string":
      return n === "string";
    default:
      return r === "tuple" && "components" in t ? Object.values(t.components).every((s, o) => lr(Object.values(e)[o], s)) : /^u?int(8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248|256)?$/.test(r) ? n === "number" || n === "bigint" : /^bytes([1-9]|1[0-9]|2[0-9]|3[0-2])?$/.test(r) ? n === "string" || e instanceof Uint8Array : /[a-z]+[1-9]{0,3}(\[[0-9]{0,}\])+$/.test(r) ? Array.isArray(e) && e.every((s) => lr(s, {
        ...t,
        // Pop off `[]` or `[M]` from end of type
        type: r.replace(/(\[[0-9]{0,}\])$/, "")
      })) : !1;
  }
}
function li(e, t, n) {
  for (const r in e) {
    const s = e[r], o = t[r];
    if (s.type === "tuple" && o.type === "tuple" && "components" in s && "components" in o)
      return li(s.components, o.components, n[r]);
    const i = [s.type, o.type];
    if (i.includes("address") && i.includes("bytes20") ? !0 : i.includes("address") && i.includes("string") ? de(n[r], { strict: !1 }) : i.includes("address") && i.includes("bytes") ? de(n[r], { strict: !1 }) : !1)
      return i;
  }
}
const js = "/docs/contract/encodeEventTopics";
function Qt(e) {
  const { abi: t, eventName: n, args: r } = e;
  let s = t[0];
  if (n) {
    const c = Xt({ abi: t, name: n });
    if (!c)
      throw new Os(n, { docsPath: js });
    s = c;
  }
  if (s.type !== "event")
    throw new Os(void 0, { docsPath: js });
  const o = Ne(s), i = kn(o);
  let a = [];
  if (r && "inputs" in s) {
    const c = s.inputs?.filter((d) => "indexed" in d && d.indexed), u = Array.isArray(r) ? r : Object.values(r).length > 0 ? c?.map((d) => r[d.name]) ?? [] : [];
    u.length > 0 && (a = c?.map((d, f) => Array.isArray(u[f]) ? u[f].map((l, h) => _s({ param: d, value: u[f][h] })) : typeof u[f] < "u" && u[f] !== null ? _s({ param: d, value: u[f] }) : null) ?? []);
  }
  return [i, ...a];
}
function _s({ param: e, value: t }) {
  if (e.type === "string" || e.type === "bytes")
    return G($t(t));
  if (e.type === "tuple" || e.type.match(/^(.*)\[(\d+)?\]$/))
    throw new Kc(e.type);
  return J([e], [t]);
}
function Nn(e, { method: t }) {
  const n = {};
  return e.transport.type === "fallback" && e.transport.onResponse?.(({ method: r, response: s, status: o, transport: i }) => {
    o === "success" && t === r && (n[s] = i.request);
  }), (r) => n[r] || e.request;
}
async function hi(e, t) {
  const { address: n, abi: r, args: s, eventName: o, fromBlock: i, strict: a, toBlock: c } = t, u = Nn(e, {
    method: "eth_newFilter"
  }), d = o ? Qt({
    abi: r,
    args: s,
    eventName: o
  }) : void 0, f = await e.request({
    method: "eth_newFilter",
    params: [
      {
        address: n,
        fromBlock: typeof i == "bigint" ? F(i) : i,
        toBlock: typeof c == "bigint" ? F(c) : c,
        topics: d
      }
    ]
  });
  return {
    abi: r,
    args: s,
    eventName: o,
    id: f,
    request: u(f),
    strict: !!a,
    type: "event"
  };
}
function he(e) {
  return typeof e == "string" ? { address: e, type: "json-rpc" } : e;
}
const Hs = "/docs/contract/encodeFunctionData";
function qu(e) {
  const { abi: t, args: n, functionName: r } = e;
  let s = t[0];
  if (r) {
    const o = Xt({
      abi: t,
      args: n,
      name: r
    });
    if (!o)
      throw new wn(r, { docsPath: Hs });
    s = o;
  }
  if (s.type !== "function")
    throw new wn(void 0, { docsPath: Hs });
  return {
    abi: [s],
    functionName: Kr(Ne(s))
  };
}
function pe(e) {
  const { args: t } = e, { abi: n, functionName: r } = e.abi.length === 1 && e.functionName?.startsWith("0x") ? e : qu(e), s = n[0], o = r, i = "inputs" in s && s.inputs ? J(s.inputs, t ?? []) : void 0;
  return Jt([o, i ?? "0x"]);
}
const pi = {
  1: "An `assert` condition failed.",
  17: "Arithmetic operation resulted in underflow or overflow.",
  18: "Division or modulo by zero (e.g. `5 / 0` or `23 % 0`).",
  33: "Attempted to convert to an invalid type.",
  34: "Attempted to access a storage byte array that is incorrectly encoded.",
  49: "Performed `.pop()` on an empty array",
  50: "Array index is out of bounds.",
  65: "Allocated too much memory or created an array which is too large.",
  81: "Attempted to call a zero-initialized variable of internal function type."
}, Vu = {
  inputs: [
    {
      name: "message",
      type: "string"
    }
  ],
  name: "Error",
  type: "error"
}, Zu = {
  inputs: [
    {
      name: "reason",
      type: "uint256"
    }
  ],
  name: "Panic",
  type: "error"
};
class Ds extends x {
  constructor({ offset: t }) {
    super(`Offset \`${t}\` cannot be negative.`, {
      name: "NegativeOffsetError"
    });
  }
}
class bi extends x {
  constructor({ length: t, position: n }) {
    super(`Position \`${n}\` is out of bounds (\`0 < position < ${t}\`).`, { name: "PositionOutOfBoundsError" });
  }
}
class Wu extends x {
  constructor({ count: t, limit: n }) {
    super(`Recursive read limit of \`${n}\` exceeded (recursive read count: \`${t}\`).`, { name: "RecursiveReadLimitExceededError" });
  }
}
const Ku = {
  bytes: new Uint8Array(),
  dataView: new DataView(new ArrayBuffer(0)),
  position: 0,
  positionReadCount: /* @__PURE__ */ new Map(),
  recursiveReadCount: 0,
  recursiveReadLimit: Number.POSITIVE_INFINITY,
  assertReadLimit() {
    if (this.recursiveReadCount >= this.recursiveReadLimit)
      throw new Wu({
        count: this.recursiveReadCount + 1,
        limit: this.recursiveReadLimit
      });
  },
  assertPosition(e) {
    if (e < 0 || e > this.bytes.length - 1)
      throw new bi({
        length: this.bytes.length,
        position: e
      });
  },
  decrementPosition(e) {
    if (e < 0)
      throw new Ds({ offset: e });
    const t = this.position - e;
    this.assertPosition(t), this.position = t;
  },
  getReadCount(e) {
    return this.positionReadCount.get(e || this.position) || 0;
  },
  incrementPosition(e) {
    if (e < 0)
      throw new Ds({ offset: e });
    const t = this.position + e;
    this.assertPosition(t), this.position = t;
  },
  inspectByte(e) {
    const t = e ?? this.position;
    return this.assertPosition(t), this.bytes[t];
  },
  inspectBytes(e, t) {
    const n = t ?? this.position;
    return this.assertPosition(n + e - 1), this.bytes.subarray(n, n + e);
  },
  inspectUint8(e) {
    const t = e ?? this.position;
    return this.assertPosition(t), this.bytes[t];
  },
  inspectUint16(e) {
    const t = e ?? this.position;
    return this.assertPosition(t + 1), this.dataView.getUint16(t);
  },
  inspectUint24(e) {
    const t = e ?? this.position;
    return this.assertPosition(t + 2), (this.dataView.getUint16(t) << 8) + this.dataView.getUint8(t + 2);
  },
  inspectUint32(e) {
    const t = e ?? this.position;
    return this.assertPosition(t + 3), this.dataView.getUint32(t);
  },
  pushByte(e) {
    this.assertPosition(this.position), this.bytes[this.position] = e, this.position++;
  },
  pushBytes(e) {
    this.assertPosition(this.position + e.length - 1), this.bytes.set(e, this.position), this.position += e.length;
  },
  pushUint8(e) {
    this.assertPosition(this.position), this.bytes[this.position] = e, this.position++;
  },
  pushUint16(e) {
    this.assertPosition(this.position + 1), this.dataView.setUint16(this.position, e), this.position += 2;
  },
  pushUint24(e) {
    this.assertPosition(this.position + 2), this.dataView.setUint16(this.position, e >> 8), this.dataView.setUint8(this.position + 2, e & 255), this.position += 3;
  },
  pushUint32(e) {
    this.assertPosition(this.position + 3), this.dataView.setUint32(this.position, e), this.position += 4;
  },
  readByte() {
    this.assertReadLimit(), this._touch();
    const e = this.inspectByte();
    return this.position++, e;
  },
  readBytes(e, t) {
    this.assertReadLimit(), this._touch();
    const n = this.inspectBytes(e);
    return this.position += t ?? e, n;
  },
  readUint8() {
    this.assertReadLimit(), this._touch();
    const e = this.inspectUint8();
    return this.position += 1, e;
  },
  readUint16() {
    this.assertReadLimit(), this._touch();
    const e = this.inspectUint16();
    return this.position += 2, e;
  },
  readUint24() {
    this.assertReadLimit(), this._touch();
    const e = this.inspectUint24();
    return this.position += 3, e;
  },
  readUint32() {
    this.assertReadLimit(), this._touch();
    const e = this.inspectUint32();
    return this.position += 4, e;
  },
  get remaining() {
    return this.bytes.length - this.position;
  },
  setPosition(e) {
    const t = this.position;
    return this.assertPosition(e), this.position = e, () => this.position = t;
  },
  _touch() {
    if (this.recursiveReadLimit === Number.POSITIVE_INFINITY)
      return;
    const e = this.getReadCount();
    this.positionReadCount.set(this.position, e + 1), e > 0 && this.recursiveReadCount++;
  }
};
function Yr(e, { recursiveReadLimit: t = 8192 } = {}) {
  const n = Object.create(Ku);
  return n.bytes = e, n.dataView = new DataView(e.buffer, e.byteOffset, e.byteLength), n.positionReadCount = /* @__PURE__ */ new Map(), n.recursiveReadLimit = t, n;
}
function Yu(e, t = {}) {
  typeof t.size < "u" && le(e, { size: t.size });
  const n = V(e, t);
  return ge(n, t);
}
function Ju(e, t = {}) {
  let n = e;
  if (typeof t.size < "u" && (le(n, { size: t.size }), n = Ze(n)), n.length > 1 || n[0] > 1)
    throw new Jc(n);
  return !!n[0];
}
function Se(e, t = {}) {
  typeof t.size < "u" && le(e, { size: t.size });
  const n = V(e, t);
  return Oe(n, t);
}
function Xu(e, t = {}) {
  let n = e;
  return typeof t.size < "u" && (le(n, { size: t.size }), n = Ze(n, { dir: "right" })), new TextDecoder().decode(n);
}
function en(e, t) {
  const n = typeof t == "string" ? fe(t) : t, r = Yr(n);
  if (D(n) === 0 && e.length > 0)
    throw new Kt();
  if (D(t) && D(t) < 32)
    throw new Vo({
      data: typeof t == "string" ? t : V(t),
      params: e,
      size: D(t)
    });
  let s = 0;
  const o = [];
  for (let i = 0; i < e.length; ++i) {
    const a = e[i];
    r.setPosition(s);
    const [c, u] = lt(r, a, {
      staticPosition: 0
    });
    s += u, o.push(c);
  }
  return o;
}
function lt(e, t, { staticPosition: n }) {
  const r = Wr(t.type);
  if (r) {
    const [s, o] = r;
    return ef(e, { ...t, type: o }, { length: s, staticPosition: n });
  }
  if (t.type === "tuple")
    return sf(e, t, { staticPosition: n });
  if (t.type === "address")
    return Qu(e);
  if (t.type === "bool")
    return tf(e);
  if (t.type.startsWith("bytes"))
    return nf(e, t, { staticPosition: n });
  if (t.type.startsWith("uint") || t.type.startsWith("int"))
    return rf(e, t);
  if (t.type === "string")
    return of(e, { staticPosition: n });
  throw new Vc(t.type, {
    docsPath: "/docs/contract/decodeAbiParameters"
  });
}
const Gs = 32, hr = 32;
function Qu(e) {
  const t = e.readBytes(32);
  return [Tn(V(ui(t, -20))), 32];
}
function ef(e, t, { length: n, staticPosition: r }) {
  if (!n) {
    const i = Se(e.readBytes(hr)), a = r + i, c = a + Gs;
    e.setPosition(a);
    const u = Se(e.readBytes(Gs)), d = Ft(t);
    let f = 0;
    const l = [];
    for (let h = 0; h < u; ++h) {
      e.setPosition(c + (d ? h * 32 : f));
      const [y, b] = lt(e, t, {
        staticPosition: c
      });
      f += b, l.push(y);
    }
    return e.setPosition(r + 32), [l, 32];
  }
  if (Ft(t)) {
    const i = Se(e.readBytes(hr)), a = r + i, c = [];
    for (let u = 0; u < n; ++u) {
      e.setPosition(a + u * 32);
      const [d] = lt(e, t, {
        staticPosition: a
      });
      c.push(d);
    }
    return e.setPosition(r + 32), [c, 32];
  }
  let s = 0;
  const o = [];
  for (let i = 0; i < n; ++i) {
    const [a, c] = lt(e, t, {
      staticPosition: r + s
    });
    s += c, o.push(a);
  }
  return [o, s];
}
function tf(e) {
  return [Ju(e.readBytes(32), { size: 32 }), 32];
}
function nf(e, t, { staticPosition: n }) {
  const [r, s] = t.type.split("bytes");
  if (!s) {
    const i = Se(e.readBytes(32));
    e.setPosition(n + i);
    const a = Se(e.readBytes(32));
    if (a === 0)
      return e.setPosition(n + 32), ["0x", 32];
    const c = e.readBytes(a);
    return e.setPosition(n + 32), [V(c), 32];
  }
  return [V(e.readBytes(Number.parseInt(s), 32)), 32];
}
function rf(e, t) {
  const n = t.type.startsWith("int"), r = Number.parseInt(t.type.split("int")[1] || "256"), s = e.readBytes(32);
  return [
    r > 48 ? Yu(s, { signed: n }) : Se(s, { signed: n }),
    32
  ];
}
function sf(e, t, { staticPosition: n }) {
  const r = t.components.length === 0 || t.components.some(({ name: i }) => !i), s = r ? [] : {};
  let o = 0;
  if (Ft(t)) {
    const i = Se(e.readBytes(hr)), a = n + i;
    for (let c = 0; c < t.components.length; ++c) {
      const u = t.components[c];
      e.setPosition(a + o);
      const [d, f] = lt(e, u, {
        staticPosition: a
      });
      o += f, s[r ? c : u?.name] = d;
    }
    return e.setPosition(n + 32), [s, 32];
  }
  for (let i = 0; i < t.components.length; ++i) {
    const a = t.components[i], [c, u] = lt(e, a, {
      staticPosition: n
    });
    s[r ? i : a?.name] = c, o += u;
  }
  return [s, o];
}
function of(e, { staticPosition: t }) {
  const n = Se(e.readBytes(32)), r = t + n;
  e.setPosition(r);
  const s = Se(e.readBytes(32));
  if (s === 0)
    return e.setPosition(t + 32), ["", 32];
  const o = e.readBytes(s, 32), i = Xu(Ze(o));
  return e.setPosition(t + 32), [i, 32];
}
function Ft(e) {
  const { type: t } = e;
  if (t === "string" || t === "bytes" || t.endsWith("[]"))
    return !0;
  if (t === "tuple")
    return e.components?.some(Ft);
  const n = Wr(e.type);
  return !!(n && Ft({ ...e, type: n[1] }));
}
function mi(e) {
  const { abi: t, data: n } = e, r = vn(n, 0, 4);
  if (r === "0x")
    throw new Kt();
  const o = [...t || [], Vu, Zu].find((i) => i.type === "error" && r === Kr(Ne(i)));
  if (!o)
    throw new Zo(r, {
      docsPath: "/docs/contract/decodeErrorResult"
    });
  return {
    abiItem: o,
    args: "inputs" in o && o.inputs && o.inputs.length > 0 ? en(o.inputs, vn(n, 4)) : void 0,
    errorName: o.name
  };
}
const q = (e, t, n) => JSON.stringify(e, (r, s) => typeof s == "bigint" ? s.toString() : s, n);
function yi({ abiItem: e, args: t, includeFunctionName: n = !0, includeName: r = !1 }) {
  if ("name" in e && "inputs" in e && e.inputs)
    return `${n ? e.name : ""}(${e.inputs.map((s, o) => `${r && s.name ? `${s.name}: ` : ""}${typeof t[o] == "object" ? q(t[o]) : t[o]}`).join(", ")})`;
}
const gi = {
  gwei: 9,
  wei: 18
}, af = {
  ether: -9,
  wei: 9
};
function wi(e, t) {
  let n = e.toString();
  const r = n.startsWith("-");
  r && (n = n.slice(1)), n = n.padStart(t, "0");
  let [s, o] = [
    n.slice(0, n.length - t),
    n.slice(n.length - t)
  ];
  return o = o.replace(/(0+)$/, ""), `${r ? "-" : ""}${s || "0"}${o ? `.${o}` : ""}`;
}
function xi(e, t = "wei") {
  return wi(e, gi[t]);
}
function ce(e, t = "wei") {
  return wi(e, af[t]);
}
class cf extends x {
  constructor({ address: t }) {
    super(`State for account "${t}" is set multiple times.`, {
      name: "AccountStateConflictError"
    });
  }
}
class uf extends x {
  constructor() {
    super("state and stateDiff are set on the same account.", {
      name: "StateAssignmentConflictError"
    });
  }
}
function qs(e) {
  return e.reduce((t, { slot: n, value: r }) => `${t}        ${n}: ${r}
`, "");
}
function ff(e) {
  return e.reduce((t, { address: n, ...r }) => {
    let s = `${t}    ${n}:
`;
    return r.nonce && (s += `      nonce: ${r.nonce}
`), r.balance && (s += `      balance: ${r.balance}
`), r.code && (s += `      code: ${r.code}
`), r.state && (s += `      state:
`, s += qs(r.state)), r.stateDiff && (s += `      stateDiff:
`, s += qs(r.stateDiff)), s;
  }, `  State Override:
`).slice(0, -1);
}
function On(e) {
  const t = Object.entries(e).map(([r, s]) => s === void 0 || s === !1 ? null : [r, s]).filter(Boolean), n = t.reduce((r, [s]) => Math.max(r, s.length), 0);
  return t.map(([r, s]) => `  ${`${r}:`.padEnd(n + 1)}  ${s}`).join(`
`);
}
class df extends x {
  constructor() {
    super([
      "Cannot specify both a `gasPrice` and a `maxFeePerGas`/`maxPriorityFeePerGas`.",
      "Use `maxFeePerGas`/`maxPriorityFeePerGas` for EIP-1559 compatible networks, and `gasPrice` for others."
    ].join(`
`), { name: "FeeConflictError" });
  }
}
class lf extends x {
  constructor({ transaction: t }) {
    super("Cannot infer a transaction type from provided transaction.", {
      metaMessages: [
        "Provided Transaction:",
        "{",
        On(t),
        "}",
        "",
        "To infer the type, either provide:",
        "- a `type` to the Transaction, or",
        "- an EIP-1559 Transaction with `maxFeePerGas`, or",
        "- an EIP-2930 Transaction with `gasPrice` & `accessList`, or",
        "- an EIP-4844 Transaction with `blobs`, `blobVersionedHashes`, `sidecars`, or",
        "- an EIP-7702 Transaction with `authorizationList`, or",
        "- a Legacy Transaction with `gasPrice`"
      ],
      name: "InvalidSerializableTransactionError"
    });
  }
}
class vi extends x {
  constructor({ blockHash: t, blockNumber: n, blockTag: r, hash: s, index: o }) {
    let i = "Transaction";
    r && o !== void 0 && (i = `Transaction at block time "${r}" at index "${o}"`), t && o !== void 0 && (i = `Transaction at block hash "${t}" at index "${o}"`), n && o !== void 0 && (i = `Transaction at block number "${n}" at index "${o}"`), s && (i = `Transaction with hash "${s}"`), super(`${i} could not be found.`, {
      name: "TransactionNotFoundError"
    });
  }
}
class Ei extends x {
  constructor({ hash: t }) {
    super(`Transaction receipt with hash "${t}" could not be found. The Transaction may not be processed on a block yet.`, {
      name: "TransactionReceiptNotFoundError"
    });
  }
}
class hf extends x {
  constructor({ hash: t }) {
    super(`Timed out while waiting for transaction with hash "${t}" to be confirmed.`, { name: "WaitForTransactionReceiptTimeoutError" });
  }
}
const pf = (e) => e, tn = (e) => e;
class $i extends x {
  constructor(t, { account: n, docsPath: r, chain: s, data: o, gas: i, gasPrice: a, maxFeePerGas: c, maxPriorityFeePerGas: u, nonce: d, to: f, value: l, stateOverride: h }) {
    const y = n ? he(n) : void 0;
    let b = On({
      from: y?.address,
      to: f,
      value: typeof l < "u" && `${xi(l)} ${s?.nativeCurrency?.symbol || "ETH"}`,
      data: o,
      gas: i,
      gasPrice: typeof a < "u" && `${ce(a)} gwei`,
      maxFeePerGas: typeof c < "u" && `${ce(c)} gwei`,
      maxPriorityFeePerGas: typeof u < "u" && `${ce(u)} gwei`,
      nonce: d
    });
    h && (b += `
${ff(h)}`), super(t.shortMessage, {
      cause: t,
      docsPath: r,
      metaMessages: [
        ...t.metaMessages ? [...t.metaMessages, " "] : [],
        "Raw Call Arguments:",
        b
      ].filter(Boolean),
      name: "CallExecutionError"
    }), Object.defineProperty(this, "cause", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.cause = t;
  }
}
class bf extends x {
  constructor(t, { abi: n, args: r, contractAddress: s, docsPath: o, functionName: i, sender: a }) {
    const c = Xt({ abi: n, args: r, name: i }), u = c ? yi({
      abiItem: c,
      args: r,
      includeFunctionName: !1,
      includeName: !1
    }) : void 0, d = c ? Ne(c, { includeName: !0 }) : void 0, f = On({
      address: s && pf(s),
      function: d,
      args: u && u !== "()" && `${[...Array(i?.length ?? 0).keys()].map(() => " ").join("")}${u}`,
      sender: a
    });
    super(t.shortMessage || `An unknown error occurred while executing the contract function "${i}".`, {
      cause: t,
      docsPath: o,
      metaMessages: [
        ...t.metaMessages ? [...t.metaMessages, " "] : [],
        f && "Contract Call:",
        f
      ].filter(Boolean),
      name: "ContractFunctionExecutionError"
    }), Object.defineProperty(this, "abi", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "args", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "cause", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "contractAddress", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "formattedArgs", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "functionName", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "sender", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.abi = n, this.args = r, this.cause = t, this.contractAddress = s, this.functionName = i, this.sender = a;
  }
}
class pr extends x {
  constructor({ abi: t, data: n, functionName: r, message: s }) {
    let o, i, a, c;
    if (n && n !== "0x")
      try {
        i = mi({ abi: t, data: n });
        const { abiItem: d, errorName: f, args: l } = i;
        if (f === "Error")
          c = l[0];
        else if (f === "Panic") {
          const [h] = l;
          c = pi[h];
        } else {
          const h = d ? Ne(d, { includeName: !0 }) : void 0, y = d && l ? yi({
            abiItem: d,
            args: l,
            includeFunctionName: !1,
            includeName: !1
          }) : void 0;
          a = [
            h ? `Error: ${h}` : "",
            y && y !== "()" ? `       ${[...Array(f?.length ?? 0).keys()].map(() => " ").join("")}${y}` : ""
          ];
        }
      } catch (d) {
        o = d;
      }
    else s && (c = s);
    let u;
    o instanceof Zo && (u = o.signature, a = [
      `Unable to decode signature "${u}" as it was not found on the provided ABI.`,
      "Make sure you are using the correct ABI and that the error exists on it.",
      `You can look up the decoded signature here: https://openchain.xyz/signatures?query=${u}.`
    ]), super(c && c !== "execution reverted" || u ? [
      `The contract function "${r}" reverted with the following ${u ? "signature" : "reason"}:`,
      c || u
    ].join(`
`) : `The contract function "${r}" reverted.`, {
      cause: o,
      metaMessages: a,
      name: "ContractFunctionRevertedError"
    }), Object.defineProperty(this, "data", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "raw", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "reason", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "signature", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.data = i, this.raw = n, this.reason = c, this.signature = u;
  }
}
class mf extends x {
  constructor({ functionName: t }) {
    super(`The contract function "${t}" returned no data ("0x").`, {
      metaMessages: [
        "This could be due to any of the following:",
        `  - The contract does not have the function "${t}",`,
        "  - The parameters passed to the contract function may be invalid, or",
        "  - The address is not a contract."
      ],
      name: "ContractFunctionZeroDataError"
    });
  }
}
class yf extends x {
  constructor({ factory: t }) {
    super(`Deployment for counterfactual contract call failed${t ? ` for factory "${t}".` : ""}`, {
      metaMessages: [
        "Please ensure:",
        "- The `factory` is a valid contract deployment factory (ie. Create2 Factory, ERC-4337 Factory, etc).",
        "- The `factoryData` is a valid encoded function call for contract deployment function on the factory."
      ],
      name: "CounterfactualDeploymentFailedError"
    });
  }
}
class Cn extends x {
  constructor({ data: t, message: n }) {
    super(n || "", { name: "RawContractError" }), Object.defineProperty(this, "code", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: 3
    }), Object.defineProperty(this, "data", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.data = t;
  }
}
class Ke extends x {
  constructor({ body: t, cause: n, details: r, headers: s, status: o, url: i }) {
    super("HTTP request failed.", {
      cause: n,
      details: r,
      metaMessages: [
        o && `Status: ${o}`,
        `URL: ${tn(i)}`,
        t && `Request body: ${q(t)}`
      ].filter(Boolean),
      name: "HttpRequestError"
    }), Object.defineProperty(this, "body", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "headers", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "status", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "url", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.body = t, this.headers = s, this.status = o, this.url = i;
  }
}
class Jr extends x {
  constructor({ body: t, error: n, url: r }) {
    super("RPC Request failed.", {
      cause: n,
      details: n.message,
      metaMessages: [`URL: ${tn(r)}`, `Request body: ${q(t)}`],
      name: "RpcRequestError"
    }), Object.defineProperty(this, "code", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "data", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.code = n.code, this.data = n.data;
  }
}
class Vs extends x {
  constructor({ body: t, url: n }) {
    super("The request took too long to respond.", {
      details: "The request timed out.",
      metaMessages: [`URL: ${tn(n)}`, `Request body: ${q(t)}`],
      name: "TimeoutError"
    });
  }
}
const gf = -1;
class ne extends x {
  constructor(t, { code: n, docsPath: r, metaMessages: s, name: o, shortMessage: i }) {
    super(i, {
      cause: t,
      docsPath: r,
      metaMessages: s || t?.metaMessages,
      name: o || "RpcError"
    }), Object.defineProperty(this, "code", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.name = o || t.name, this.code = t instanceof Jr ? t.code : n ?? gf;
  }
}
class Bt extends ne {
  constructor(t, n) {
    super(t, n), Object.defineProperty(this, "data", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.data = n.data;
  }
}
class Rt extends ne {
  constructor(t) {
    super(t, {
      code: Rt.code,
      name: "ParseRpcError",
      shortMessage: "Invalid JSON was received by the server. An error occurred on the server while parsing the JSON text."
    });
  }
}
Object.defineProperty(Rt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32700
});
class zt extends ne {
  constructor(t) {
    super(t, {
      code: zt.code,
      name: "InvalidRequestRpcError",
      shortMessage: "JSON is not a valid request object."
    });
  }
}
Object.defineProperty(zt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32600
});
class Mt extends ne {
  constructor(t, { method: n } = {}) {
    super(t, {
      code: Mt.code,
      name: "MethodNotFoundRpcError",
      shortMessage: `The method${n ? ` "${n}"` : ""} does not exist / is not available.`
    });
  }
}
Object.defineProperty(Mt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32601
});
class Lt extends ne {
  constructor(t) {
    super(t, {
      code: Lt.code,
      name: "InvalidParamsRpcError",
      shortMessage: [
        "Invalid parameters were provided to the RPC method.",
        "Double check you have provided the correct parameters."
      ].join(`
`)
    });
  }
}
Object.defineProperty(Lt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32602
});
class Xe extends ne {
  constructor(t) {
    super(t, {
      code: Xe.code,
      name: "InternalRpcError",
      shortMessage: "An internal error was received."
    });
  }
}
Object.defineProperty(Xe, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32603
});
class Qe extends ne {
  constructor(t) {
    super(t, {
      code: Qe.code,
      name: "InvalidInputRpcError",
      shortMessage: [
        "Missing or invalid parameters.",
        "Double check you have provided the correct parameters."
      ].join(`
`)
    });
  }
}
Object.defineProperty(Qe, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32e3
});
class Ut extends ne {
  constructor(t) {
    super(t, {
      code: Ut.code,
      name: "ResourceNotFoundRpcError",
      shortMessage: "Requested resource not found."
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "ResourceNotFoundRpcError"
    });
  }
}
Object.defineProperty(Ut, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32001
});
class jt extends ne {
  constructor(t) {
    super(t, {
      code: jt.code,
      name: "ResourceUnavailableRpcError",
      shortMessage: "Requested resource not available."
    });
  }
}
Object.defineProperty(jt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32002
});
class _t extends ne {
  constructor(t) {
    super(t, {
      code: _t.code,
      name: "TransactionRejectedRpcError",
      shortMessage: "Transaction creation failed."
    });
  }
}
Object.defineProperty(_t, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32003
});
class Ve extends ne {
  constructor(t, { method: n } = {}) {
    super(t, {
      code: Ve.code,
      name: "MethodNotSupportedRpcError",
      shortMessage: `Method${n ? ` "${n}"` : ""} is not supported.`
    });
  }
}
Object.defineProperty(Ve, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32004
});
class bt extends ne {
  constructor(t) {
    super(t, {
      code: bt.code,
      name: "LimitExceededRpcError",
      shortMessage: "Request exceeds defined limit."
    });
  }
}
Object.defineProperty(bt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32005
});
class Ht extends ne {
  constructor(t) {
    super(t, {
      code: Ht.code,
      name: "JsonRpcVersionUnsupportedError",
      shortMessage: "Version of JSON-RPC protocol is not supported."
    });
  }
}
Object.defineProperty(Ht, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: -32006
});
class ht extends Bt {
  constructor(t) {
    super(t, {
      code: ht.code,
      name: "UserRejectedRequestError",
      shortMessage: "User rejected the request."
    });
  }
}
Object.defineProperty(ht, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: 4001
});
class Dt extends Bt {
  constructor(t) {
    super(t, {
      code: Dt.code,
      name: "UnauthorizedProviderError",
      shortMessage: "The requested method and/or account has not been authorized by the user."
    });
  }
}
Object.defineProperty(Dt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: 4100
});
class Gt extends Bt {
  constructor(t, { method: n } = {}) {
    super(t, {
      code: Gt.code,
      name: "UnsupportedProviderMethodError",
      shortMessage: `The Provider does not support the requested method${n ? ` " ${n}"` : ""}.`
    });
  }
}
Object.defineProperty(Gt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: 4200
});
class qt extends Bt {
  constructor(t) {
    super(t, {
      code: qt.code,
      name: "ProviderDisconnectedError",
      shortMessage: "The Provider is disconnected from all chains."
    });
  }
}
Object.defineProperty(qt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: 4900
});
class Vt extends Bt {
  constructor(t) {
    super(t, {
      code: Vt.code,
      name: "ChainDisconnectedError",
      shortMessage: "The Provider is not connected to the requested chain."
    });
  }
}
Object.defineProperty(Vt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: 4901
});
class Zt extends Bt {
  constructor(t) {
    super(t, {
      code: Zt.code,
      name: "SwitchChainError",
      shortMessage: "An error occurred when attempting to switch chain."
    });
  }
}
Object.defineProperty(Zt, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: 4902
});
class wf extends ne {
  constructor(t) {
    super(t, {
      name: "UnknownRpcError",
      shortMessage: "An unknown RPC error occurred."
    });
  }
}
const xf = 3;
function mt(e, { abi: t, address: n, args: r, docsPath: s, functionName: o, sender: i }) {
  const a = e instanceof Cn ? e : e instanceof x ? e.walk((y) => "data" in y) || e.walk() : {}, { code: c, data: u, details: d, message: f, shortMessage: l } = a, h = e instanceof Kt ? new mf({ functionName: o }) : [xf, Xe.code].includes(c) && (u || d || f || l) ? new pr({
    abi: t,
    data: typeof u == "object" ? u.data : u,
    functionName: o,
    message: a instanceof Jr ? d : l ?? f
  }) : e;
  return new bf(h, {
    abi: t,
    args: r,
    contractAddress: n,
    docsPath: s,
    functionName: o,
    sender: i
  });
}
function vf(e) {
  const t = G(`0x${e.substring(4)}`).substring(26);
  return Tn(`0x${t}`);
}
async function Ef({ hash: e, signature: t }) {
  const n = ue(e) ? e : Ce(e), { secp256k1: r } = await Promise.resolve().then(() => jh);
  return `0x${(() => {
    if (typeof t == "object" && "r" in t && "s" in t) {
      const { r: u, s: d, v: f, yParity: l } = t, h = Number(l ?? f), y = Zs(h);
      return new r.Signature(ge(u), ge(d)).addRecoveryBit(y);
    }
    const i = ue(t) ? t : Ce(t), a = Oe(`0x${i.slice(130)}`), c = Zs(a);
    return r.Signature.fromCompact(i.substring(2, 130)).addRecoveryBit(c);
  })().recoverPublicKey(n.substring(2)).toHex(!1)}`;
}
function Zs(e) {
  if (e === 0 || e === 1)
    return e;
  if (e === 27)
    return 0;
  if (e === 28)
    return 1;
  throw new Error("Invalid yParityOrV value");
}
async function Bi({ hash: e, signature: t }) {
  return vf(await Ef({ hash: e, signature: t }));
}
function $f(e, t = "hex") {
  const n = Pi(e), r = Yr(new Uint8Array(n.length));
  return n.encode(r), t === "hex" ? V(r.bytes) : r.bytes;
}
function Pi(e) {
  return Array.isArray(e) ? Bf(e.map((t) => Pi(t))) : Pf(e);
}
function Bf(e) {
  const t = e.reduce((s, o) => s + o.length, 0), n = Ai(t);
  return {
    length: t <= 55 ? 1 + t : 1 + n + t,
    encode(s) {
      t <= 55 ? s.pushByte(192 + t) : (s.pushByte(247 + n), n === 1 ? s.pushUint8(t) : n === 2 ? s.pushUint16(t) : n === 3 ? s.pushUint24(t) : s.pushUint32(t));
      for (const { encode: o } of e)
        o(s);
    }
  };
}
function Pf(e) {
  const t = typeof e == "string" ? fe(e) : e, n = Ai(t.length);
  return {
    length: t.length === 1 && t[0] < 128 ? 1 : t.length <= 55 ? 1 + t.length : 1 + n + t.length,
    encode(s) {
      t.length === 1 && t[0] < 128 ? s.pushBytes(t) : t.length <= 55 ? (s.pushByte(128 + t.length), s.pushBytes(t)) : (s.pushByte(183 + n), n === 1 ? s.pushUint8(t.length) : n === 2 ? s.pushUint16(t.length) : n === 3 ? s.pushUint24(t.length) : s.pushUint32(t.length), s.pushBytes(t));
    }
  };
}
function Ai(e) {
  if (e < 2 ** 8)
    return 1;
  if (e < 2 ** 16)
    return 2;
  if (e < 2 ** 24)
    return 3;
  if (e < 2 ** 32)
    return 4;
  throw new x("Length is too large.");
}
function Af(e) {
  const { chainId: t, nonce: n, to: r } = e, s = e.contractAddress ?? e.address, o = G(Jt([
    "0x05",
    $f([
      t ? F(t) : "0x",
      s,
      n ? F(n) : "0x"
    ])
  ]));
  return r === "bytes" ? fe(o) : o;
}
async function If(e) {
  const { authorization: t, signature: n } = e;
  return Bi({
    hash: Af(t),
    signature: n ?? t
  });
}
class Sf extends x {
  constructor(t, { account: n, docsPath: r, chain: s, data: o, gas: i, gasPrice: a, maxFeePerGas: c, maxPriorityFeePerGas: u, nonce: d, to: f, value: l }) {
    const h = On({
      from: n?.address,
      to: f,
      value: typeof l < "u" && `${xi(l)} ${s?.nativeCurrency?.symbol || "ETH"}`,
      data: o,
      gas: i,
      gasPrice: typeof a < "u" && `${ce(a)} gwei`,
      maxFeePerGas: typeof c < "u" && `${ce(c)} gwei`,
      maxPriorityFeePerGas: typeof u < "u" && `${ce(u)} gwei`,
      nonce: d
    });
    super(t.shortMessage, {
      cause: t,
      docsPath: r,
      metaMessages: [
        ...t.metaMessages ? [...t.metaMessages, " "] : [],
        "Estimate Gas Arguments:",
        h
      ].filter(Boolean),
      name: "EstimateGasExecutionError"
    }), Object.defineProperty(this, "cause", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.cause = t;
  }
}
class ut extends x {
  constructor({ cause: t, message: n } = {}) {
    const r = n?.replace("execution reverted: ", "")?.replace("execution reverted", "");
    super(`Execution reverted ${r ? `with reason: ${r}` : "for an unknown reason"}.`, {
      cause: t,
      name: "ExecutionRevertedError"
    });
  }
}
Object.defineProperty(ut, "code", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: 3
});
Object.defineProperty(ut, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /execution reverted/
});
class En extends x {
  constructor({ cause: t, maxFeePerGas: n } = {}) {
    super(`The fee cap (\`maxFeePerGas\`${n ? ` = ${ce(n)} gwei` : ""}) cannot be higher than the maximum allowed value (2^256-1).`, {
      cause: t,
      name: "FeeCapTooHighError"
    });
  }
}
Object.defineProperty(En, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /max fee per gas higher than 2\^256-1|fee cap higher than 2\^256-1/
});
class br extends x {
  constructor({ cause: t, maxFeePerGas: n } = {}) {
    super(`The fee cap (\`maxFeePerGas\`${n ? ` = ${ce(n)}` : ""} gwei) cannot be lower than the block base fee.`, {
      cause: t,
      name: "FeeCapTooLowError"
    });
  }
}
Object.defineProperty(br, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /max fee per gas less than block base fee|fee cap less than block base fee|transaction is outdated/
});
class mr extends x {
  constructor({ cause: t, nonce: n } = {}) {
    super(`Nonce provided for the transaction ${n ? `(${n}) ` : ""}is higher than the next one expected.`, { cause: t, name: "NonceTooHighError" });
  }
}
Object.defineProperty(mr, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /nonce too high/
});
class yr extends x {
  constructor({ cause: t, nonce: n } = {}) {
    super([
      `Nonce provided for the transaction ${n ? `(${n}) ` : ""}is lower than the current nonce of the account.`,
      "Try increasing the nonce or find the latest nonce with `getTransactionCount`."
    ].join(`
`), { cause: t, name: "NonceTooLowError" });
  }
}
Object.defineProperty(yr, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /nonce too low|transaction already imported|already known/
});
class gr extends x {
  constructor({ cause: t, nonce: n } = {}) {
    super(`Nonce provided for the transaction ${n ? `(${n}) ` : ""}exceeds the maximum allowed nonce.`, { cause: t, name: "NonceMaxValueError" });
  }
}
Object.defineProperty(gr, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /nonce has max value/
});
class wr extends x {
  constructor({ cause: t } = {}) {
    super([
      "The total cost (gas * gas fee + value) of executing this transaction exceeds the balance of the account."
    ].join(`
`), {
      cause: t,
      metaMessages: [
        "This error could arise when the account does not have enough funds to:",
        " - pay for the total gas fee,",
        " - pay for the value to send.",
        " ",
        "The cost of the transaction is calculated as `gas * gas fee + value`, where:",
        " - `gas` is the amount of gas needed for transaction to execute,",
        " - `gas fee` is the gas fee,",
        " - `value` is the amount of ether to send to the recipient."
      ],
      name: "InsufficientFundsError"
    });
  }
}
Object.defineProperty(wr, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /insufficient funds|exceeds transaction sender account balance/
});
class xr extends x {
  constructor({ cause: t, gas: n } = {}) {
    super(`The amount of gas ${n ? `(${n}) ` : ""}provided for the transaction exceeds the limit allowed for the block.`, {
      cause: t,
      name: "IntrinsicGasTooHighError"
    });
  }
}
Object.defineProperty(xr, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /intrinsic gas too high|gas limit reached/
});
class vr extends x {
  constructor({ cause: t, gas: n } = {}) {
    super(`The amount of gas ${n ? `(${n}) ` : ""}provided for the transaction is too low.`, {
      cause: t,
      name: "IntrinsicGasTooLowError"
    });
  }
}
Object.defineProperty(vr, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /intrinsic gas too low/
});
class Er extends x {
  constructor({ cause: t }) {
    super("The transaction type is not supported for this chain.", {
      cause: t,
      name: "TransactionTypeNotSupportedError"
    });
  }
}
Object.defineProperty(Er, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /transaction type not valid/
});
class $n extends x {
  constructor({ cause: t, maxPriorityFeePerGas: n, maxFeePerGas: r } = {}) {
    super([
      `The provided tip (\`maxPriorityFeePerGas\`${n ? ` = ${ce(n)} gwei` : ""}) cannot be higher than the fee cap (\`maxFeePerGas\`${r ? ` = ${ce(r)} gwei` : ""}).`
    ].join(`
`), {
      cause: t,
      name: "TipAboveFeeCapError"
    });
  }
}
Object.defineProperty($n, "nodeMessage", {
  enumerable: !0,
  configurable: !0,
  writable: !0,
  value: /max priority fee per gas higher than max fee per gas|tip higher than fee cap/
});
class Fn extends x {
  constructor({ cause: t }) {
    super(`An error occurred while executing: ${t?.shortMessage}`, {
      cause: t,
      name: "UnknownNodeError"
    });
  }
}
function Xr(e, t) {
  const n = (e.details || "").toLowerCase(), r = e instanceof x ? e.walk((s) => s?.code === ut.code) : e;
  return r instanceof x ? new ut({
    cause: e,
    message: r.details
  }) : ut.nodeMessage.test(n) ? new ut({
    cause: e,
    message: e.details
  }) : En.nodeMessage.test(n) ? new En({
    cause: e,
    maxFeePerGas: t?.maxFeePerGas
  }) : br.nodeMessage.test(n) ? new br({
    cause: e,
    maxFeePerGas: t?.maxFeePerGas
  }) : mr.nodeMessage.test(n) ? new mr({ cause: e, nonce: t?.nonce }) : yr.nodeMessage.test(n) ? new yr({ cause: e, nonce: t?.nonce }) : gr.nodeMessage.test(n) ? new gr({ cause: e, nonce: t?.nonce }) : wr.nodeMessage.test(n) ? new wr({ cause: e }) : xr.nodeMessage.test(n) ? new xr({ cause: e, gas: t?.gas }) : vr.nodeMessage.test(n) ? new vr({ cause: e, gas: t?.gas }) : Er.nodeMessage.test(n) ? new Er({ cause: e }) : $n.nodeMessage.test(n) ? new $n({
    cause: e,
    maxFeePerGas: t?.maxFeePerGas,
    maxPriorityFeePerGas: t?.maxPriorityFeePerGas
  }) : new Fn({
    cause: e
  });
}
function kf(e, { docsPath: t, ...n }) {
  const r = (() => {
    const s = Xr(e, n);
    return s instanceof Fn ? e : s;
  })();
  return new Sf(r, {
    docsPath: t,
    ...n
  });
}
function Qr(e, { format: t }) {
  if (!t)
    return {};
  const n = {};
  function r(o) {
    const i = Object.keys(o);
    for (const a of i)
      a in e && (n[a] = e[a]), o[a] && typeof o[a] == "object" && !Array.isArray(o[a]) && r(o[a]);
  }
  const s = t(e || {});
  return r(s), n;
}
const Tf = {
  legacy: "0x0",
  eip2930: "0x1",
  eip1559: "0x2",
  eip4844: "0x3",
  eip7702: "0x4"
};
function Rn(e) {
  const t = {};
  return typeof e.authorizationList < "u" && (t.authorizationList = Nf(e.authorizationList)), typeof e.accessList < "u" && (t.accessList = e.accessList), typeof e.blobVersionedHashes < "u" && (t.blobVersionedHashes = e.blobVersionedHashes), typeof e.blobs < "u" && (typeof e.blobs[0] != "string" ? t.blobs = e.blobs.map((n) => V(n)) : t.blobs = e.blobs), typeof e.data < "u" && (t.data = e.data), typeof e.from < "u" && (t.from = e.from), typeof e.gas < "u" && (t.gas = F(e.gas)), typeof e.gasPrice < "u" && (t.gasPrice = F(e.gasPrice)), typeof e.maxFeePerBlobGas < "u" && (t.maxFeePerBlobGas = F(e.maxFeePerBlobGas)), typeof e.maxFeePerGas < "u" && (t.maxFeePerGas = F(e.maxFeePerGas)), typeof e.maxPriorityFeePerGas < "u" && (t.maxPriorityFeePerGas = F(e.maxPriorityFeePerGas)), typeof e.nonce < "u" && (t.nonce = F(e.nonce)), typeof e.to < "u" && (t.to = e.to), typeof e.type < "u" && (t.type = Tf[e.type]), typeof e.value < "u" && (t.value = F(e.value)), t;
}
function Nf(e) {
  return e.map((t) => ({
    address: t.address,
    r: t.r ? F(BigInt(t.r)) : t.r,
    s: t.s ? F(BigInt(t.s)) : t.s,
    chainId: F(t.chainId),
    nonce: F(t.nonce),
    ...typeof t.yParity < "u" ? { yParity: F(t.yParity) } : {},
    ...typeof t.v < "u" && typeof t.yParity > "u" ? { v: F(t.v) } : {}
  }));
}
function Ws(e) {
  if (!(!e || e.length === 0))
    return e.reduce((t, { slot: n, value: r }) => {
      if (n.length !== 66)
        throw new Cs({
          size: n.length,
          targetSize: 66,
          type: "hex"
        });
      if (r.length !== 66)
        throw new Cs({
          size: r.length,
          targetSize: 66,
          type: "hex"
        });
      return t[n] = r, t;
    }, {});
}
function Of(e) {
  const { balance: t, nonce: n, state: r, stateDiff: s, code: o } = e, i = {};
  if (o !== void 0 && (i.code = o), t !== void 0 && (i.balance = F(t)), n !== void 0 && (i.nonce = F(n)), r !== void 0 && (i.state = Ws(r)), s !== void 0) {
    if (i.state)
      throw new uf();
    i.stateDiff = Ws(s);
  }
  return i;
}
function es(e) {
  if (!e)
    return;
  const t = {};
  for (const { address: n, ...r } of e) {
    if (!de(n, { strict: !1 }))
      throw new _e({ address: n });
    if (t[n])
      throw new cf({ address: n });
    t[n] = Of(r);
  }
  return t;
}
const Cf = 2n ** 256n - 1n;
function nn(e) {
  const { account: t, gasPrice: n, maxFeePerGas: r, maxPriorityFeePerGas: s, to: o } = e, i = t ? he(t) : void 0;
  if (i && !de(i.address))
    throw new _e({ address: i.address });
  if (o && !de(o))
    throw new _e({ address: o });
  if (typeof n < "u" && (typeof r < "u" || typeof s < "u"))
    throw new df();
  if (r && r > Cf)
    throw new En({ maxFeePerGas: r });
  if (s && r && s > r)
    throw new $n({ maxFeePerGas: r, maxPriorityFeePerGas: s });
}
class Ff extends x {
  constructor() {
    super("`baseFeeMultiplier` must be greater than 1.", {
      name: "BaseFeeScalarError"
    });
  }
}
class ts extends x {
  constructor() {
    super("Chain does not support EIP-1559 fees.", {
      name: "Eip1559FeesNotSupportedError"
    });
  }
}
class Rf extends x {
  constructor({ maxPriorityFeePerGas: t }) {
    super(`\`maxFeePerGas\` cannot be less than the \`maxPriorityFeePerGas\` (${ce(t)} gwei).`, { name: "MaxFeePerGasTooLowError" });
  }
}
class Ii extends x {
  constructor({ blockHash: t, blockNumber: n }) {
    let r = "Block";
    t && (r = `Block at hash "${t}"`), n && (r = `Block at number "${n}"`), super(`${r} could not be found.`, { name: "BlockNotFoundError" });
  }
}
const Si = {
  "0x0": "legacy",
  "0x1": "eip2930",
  "0x2": "eip1559",
  "0x3": "eip4844",
  "0x4": "eip7702"
};
function ki(e) {
  const t = {
    ...e,
    blockHash: e.blockHash ? e.blockHash : null,
    blockNumber: e.blockNumber ? BigInt(e.blockNumber) : null,
    chainId: e.chainId ? Oe(e.chainId) : void 0,
    gas: e.gas ? BigInt(e.gas) : void 0,
    gasPrice: e.gasPrice ? BigInt(e.gasPrice) : void 0,
    maxFeePerBlobGas: e.maxFeePerBlobGas ? BigInt(e.maxFeePerBlobGas) : void 0,
    maxFeePerGas: e.maxFeePerGas ? BigInt(e.maxFeePerGas) : void 0,
    maxPriorityFeePerGas: e.maxPriorityFeePerGas ? BigInt(e.maxPriorityFeePerGas) : void 0,
    nonce: e.nonce ? Oe(e.nonce) : void 0,
    to: e.to ? e.to : null,
    transactionIndex: e.transactionIndex ? Number(e.transactionIndex) : null,
    type: e.type ? Si[e.type] : void 0,
    typeHex: e.type ? e.type : void 0,
    value: e.value ? BigInt(e.value) : void 0,
    v: e.v ? BigInt(e.v) : void 0
  };
  return e.authorizationList && (t.authorizationList = zf(e.authorizationList)), t.yParity = (() => {
    if (e.yParity)
      return Number(e.yParity);
    if (typeof t.v == "bigint") {
      if (t.v === 0n || t.v === 27n)
        return 0;
      if (t.v === 1n || t.v === 28n)
        return 1;
      if (t.v >= 35n)
        return t.v % 2n === 0n ? 1 : 0;
    }
  })(), t.type === "legacy" && (delete t.accessList, delete t.maxFeePerBlobGas, delete t.maxFeePerGas, delete t.maxPriorityFeePerGas, delete t.yParity), t.type === "eip2930" && (delete t.maxFeePerBlobGas, delete t.maxFeePerGas, delete t.maxPriorityFeePerGas), t.type === "eip1559" && delete t.maxFeePerBlobGas, t;
}
function zf(e) {
  return e.map((t) => ({
    address: t.address,
    chainId: Number(t.chainId),
    nonce: Number(t.nonce),
    r: t.r,
    s: t.s,
    yParity: Number(t.yParity)
  }));
}
function Ti(e) {
  const t = (e.transactions ?? []).map((n) => typeof n == "string" ? n : ki(n));
  return {
    ...e,
    baseFeePerGas: e.baseFeePerGas ? BigInt(e.baseFeePerGas) : null,
    blobGasUsed: e.blobGasUsed ? BigInt(e.blobGasUsed) : void 0,
    difficulty: e.difficulty ? BigInt(e.difficulty) : void 0,
    excessBlobGas: e.excessBlobGas ? BigInt(e.excessBlobGas) : void 0,
    gasLimit: e.gasLimit ? BigInt(e.gasLimit) : void 0,
    gasUsed: e.gasUsed ? BigInt(e.gasUsed) : void 0,
    hash: e.hash ? e.hash : null,
    logsBloom: e.logsBloom ? e.logsBloom : null,
    nonce: e.nonce ? e.nonce : null,
    number: e.number ? BigInt(e.number) : null,
    size: e.size ? BigInt(e.size) : void 0,
    timestamp: e.timestamp ? BigInt(e.timestamp) : void 0,
    transactions: t,
    totalDifficulty: e.totalDifficulty ? BigInt(e.totalDifficulty) : null
  };
}
async function ye(e, { blockHash: t, blockNumber: n, blockTag: r, includeTransactions: s } = {}) {
  const o = r ?? "latest", i = s ?? !1, a = n !== void 0 ? F(n) : void 0;
  let c = null;
  if (t ? c = await e.request({
    method: "eth_getBlockByHash",
    params: [t, i]
  }, { dedupe: !0 }) : c = await e.request({
    method: "eth_getBlockByNumber",
    params: [a || o, i]
  }, { dedupe: !!a }), !c)
    throw new Ii({ blockHash: t, blockNumber: n });
  return (e.chain?.formatters?.block?.format || Ti)(c);
}
async function ns(e) {
  const t = await e.request({
    method: "eth_gasPrice"
  });
  return BigInt(t);
}
async function Mf(e, t) {
  return Ni(e, t);
}
async function Ni(e, t) {
  const { block: n, chain: r = e.chain, request: s } = t || {};
  try {
    const o = r?.fees?.maxPriorityFeePerGas ?? r?.fees?.defaultPriorityFee;
    if (typeof o == "function") {
      const a = n || await R(e, ye, "getBlock")({}), c = await o({
        block: a,
        client: e,
        request: s
      });
      if (c === null)
        throw new Error();
      return c;
    }
    if (typeof o < "u")
      return o;
    const i = await e.request({
      method: "eth_maxPriorityFeePerGas"
    });
    return ge(i);
  } catch {
    const [o, i] = await Promise.all([
      n ? Promise.resolve(n) : R(e, ye, "getBlock")({}),
      R(e, ns, "getGasPrice")({})
    ]);
    if (typeof o.baseFeePerGas != "bigint")
      throw new ts();
    const a = i - o.baseFeePerGas;
    return a < 0n ? 0n : a;
  }
}
async function Lf(e, t) {
  return $r(e, t);
}
async function $r(e, t) {
  const { block: n, chain: r = e.chain, request: s, type: o = "eip1559" } = t || {}, i = await (async () => typeof r?.fees?.baseFeeMultiplier == "function" ? r.fees.baseFeeMultiplier({
    block: n,
    client: e,
    request: s
  }) : r?.fees?.baseFeeMultiplier ?? 1.2)();
  if (i < 1)
    throw new Ff();
  const c = 10 ** (i.toString().split(".")[1]?.length ?? 0), u = (l) => l * BigInt(Math.ceil(i * c)) / BigInt(c), d = n || await R(e, ye, "getBlock")({});
  if (typeof r?.fees?.estimateFeesPerGas == "function") {
    const l = await r.fees.estimateFeesPerGas({
      block: n,
      client: e,
      multiply: u,
      request: s,
      type: o
    });
    if (l !== null)
      return l;
  }
  if (o === "eip1559") {
    if (typeof d.baseFeePerGas != "bigint")
      throw new ts();
    const l = typeof s?.maxPriorityFeePerGas == "bigint" ? s.maxPriorityFeePerGas : await Ni(e, {
      block: d,
      chain: r,
      request: s
    }), h = u(d.baseFeePerGas);
    return {
      maxFeePerGas: s?.maxFeePerGas ?? h + l,
      maxPriorityFeePerGas: l
    };
  }
  return {
    gasPrice: s?.gasPrice ?? u(await R(e, ns, "getGasPrice")({}))
  };
}
async function Oi(e, { address: t, blockTag: n = "latest", blockNumber: r }) {
  const s = await e.request({
    method: "eth_getTransactionCount",
    params: [t, r ? F(r) : n]
  }, { dedupe: !!r });
  return Oe(s);
}
function Ci(e) {
  const { kzg: t } = e, n = e.to ?? (typeof e.blobs[0] == "string" ? "hex" : "bytes"), r = typeof e.blobs[0] == "string" ? e.blobs.map((o) => fe(o)) : e.blobs, s = [];
  for (const o of r)
    s.push(Uint8Array.from(t.blobToKzgCommitment(o)));
  return n === "bytes" ? s : s.map((o) => V(o));
}
function Fi(e) {
  const { kzg: t } = e, n = e.to ?? (typeof e.blobs[0] == "string" ? "hex" : "bytes"), r = typeof e.blobs[0] == "string" ? e.blobs.map((i) => fe(i)) : e.blobs, s = typeof e.commitments[0] == "string" ? e.commitments.map((i) => fe(i)) : e.commitments, o = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], c = s[i];
    o.push(Uint8Array.from(t.computeBlobKzgProof(a, c)));
  }
  return n === "bytes" ? o : o.map((i) => V(i));
}
function Uf(e, t, n, r) {
  if (typeof e.setBigUint64 == "function")
    return e.setBigUint64(t, n, r);
  const s = BigInt(32), o = BigInt(4294967295), i = Number(n >> s & o), a = Number(n & o), c = r ? 4 : 0, u = r ? 0 : 4;
  e.setUint32(t + c, i, r), e.setUint32(t + u, a, r);
}
function jf(e, t, n) {
  return e & t ^ ~e & n;
}
function _f(e, t, n) {
  return e & t ^ e & n ^ t & n;
}
class Hf extends Gr {
  constructor(t, n, r, s) {
    super(), this.blockLen = t, this.outputLen = n, this.padOffset = r, this.isLE = s, this.finished = !1, this.length = 0, this.pos = 0, this.destroyed = !1, this.buffer = new Uint8Array(t), this.view = Zn(this.buffer);
  }
  update(t) {
    pt(this);
    const { view: n, buffer: r, blockLen: s } = this;
    t = Sn(t);
    const o = t.length;
    for (let i = 0; i < o; ) {
      const a = Math.min(s - this.pos, o - i);
      if (a === s) {
        const c = Zn(t);
        for (; s <= o - i; i += s)
          this.process(c, i);
        continue;
      }
      r.set(t.subarray(i, i + a), this.pos), this.pos += a, i += a, this.pos === s && (this.process(n, 0), this.pos = 0);
    }
    return this.length += t.length, this.roundClean(), this;
  }
  digestInto(t) {
    pt(this), Qo(t, this), this.finished = !0;
    const { buffer: n, view: r, blockLen: s, isLE: o } = this;
    let { pos: i } = this;
    n[i++] = 128, this.buffer.subarray(i).fill(0), this.padOffset > s - i && (this.process(r, 0), i = 0);
    for (let f = i; f < s; f++)
      n[f] = 0;
    Uf(r, s - 8, BigInt(this.length * 8), o), this.process(r, 0);
    const a = Zn(t), c = this.outputLen;
    if (c % 4)
      throw new Error("_sha2: outputLen should be aligned to 32bit");
    const u = c / 4, d = this.get();
    if (u > d.length)
      throw new Error("_sha2: outputLen bigger than state");
    for (let f = 0; f < u; f++)
      a.setUint32(4 * f, d[f], o);
  }
  digest() {
    const { buffer: t, outputLen: n } = this;
    this.digestInto(t);
    const r = t.slice(0, n);
    return this.destroy(), r;
  }
  _cloneInto(t) {
    t || (t = new this.constructor()), t.set(...this.get());
    const { blockLen: n, buffer: r, length: s, finished: o, destroyed: i, pos: a } = this;
    return t.length = s, t.pos = a, t.finished = o, t.destroyed = i, s % n && t.buffer.set(r), t;
  }
}
const Df = /* @__PURE__ */ new Uint32Array([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]), Me = /* @__PURE__ */ new Uint32Array([
  1779033703,
  3144134277,
  1013904242,
  2773480762,
  1359893119,
  2600822924,
  528734635,
  1541459225
]), Le = /* @__PURE__ */ new Uint32Array(64);
class Gf extends Hf {
  constructor() {
    super(64, 32, 8, !1), this.A = Me[0] | 0, this.B = Me[1] | 0, this.C = Me[2] | 0, this.D = Me[3] | 0, this.E = Me[4] | 0, this.F = Me[5] | 0, this.G = Me[6] | 0, this.H = Me[7] | 0;
  }
  get() {
    const { A: t, B: n, C: r, D: s, E: o, F: i, G: a, H: c } = this;
    return [t, n, r, s, o, i, a, c];
  }
  // prettier-ignore
  set(t, n, r, s, o, i, a, c) {
    this.A = t | 0, this.B = n | 0, this.C = r | 0, this.D = s | 0, this.E = o | 0, this.F = i | 0, this.G = a | 0, this.H = c | 0;
  }
  process(t, n) {
    for (let f = 0; f < 16; f++, n += 4)
      Le[f] = t.getUint32(n, !1);
    for (let f = 16; f < 64; f++) {
      const l = Le[f - 15], h = Le[f - 2], y = me(l, 7) ^ me(l, 18) ^ l >>> 3, b = me(h, 17) ^ me(h, 19) ^ h >>> 10;
      Le[f] = b + Le[f - 7] + y + Le[f - 16] | 0;
    }
    let { A: r, B: s, C: o, D: i, E: a, F: c, G: u, H: d } = this;
    for (let f = 0; f < 64; f++) {
      const l = me(a, 6) ^ me(a, 11) ^ me(a, 25), h = d + l + jf(a, c, u) + Df[f] + Le[f] | 0, b = (me(r, 2) ^ me(r, 13) ^ me(r, 22)) + _f(r, s, o) | 0;
      d = u, u = c, c = a, a = i + h | 0, i = o, o = s, s = r, r = h + b | 0;
    }
    r = r + this.A | 0, s = s + this.B | 0, o = o + this.C | 0, i = i + this.D | 0, a = a + this.E | 0, c = c + this.F | 0, u = u + this.G | 0, d = d + this.H | 0, this.set(r, s, o, i, a, c, u, d);
  }
  roundClean() {
    Le.fill(0);
  }
  destroy() {
    this.set(0, 0, 0, 0, 0, 0, 0, 0), this.buffer.fill(0);
  }
}
const Ri = /* @__PURE__ */ ei(() => new Gf());
function qf(e, t) {
  return Ri(ue(e, { strict: !1 }) ? $t(e) : e);
}
function Vf(e) {
  const { commitment: t, version: n = 1 } = e, r = e.to ?? (typeof t == "string" ? "hex" : "bytes"), s = qf(t);
  return s.set([n], 0), r === "bytes" ? s : V(s);
}
function Zf(e) {
  const { commitments: t, version: n } = e, r = e.to, s = [];
  for (const o of t)
    s.push(Vf({
      commitment: o,
      to: r,
      version: n
    }));
  return s;
}
const Ks = 6, zi = 32, rs = 4096, Mi = zi * rs, Ys = Mi * Ks - // terminator byte (0x80).
1 - // zero byte (0x00) appended to each field element.
1 * rs * Ks;
class Wf extends x {
  constructor({ maxSize: t, size: n }) {
    super("Blob size is too large.", {
      metaMessages: [`Max: ${t} bytes`, `Given: ${n} bytes`],
      name: "BlobSizeTooLargeError"
    });
  }
}
class Kf extends x {
  constructor() {
    super("Blob data must not be empty.", { name: "EmptyBlobError" });
  }
}
function Yf(e) {
  const t = typeof e.data == "string" ? fe(e.data) : e.data, n = D(t);
  if (!n)
    throw new Kf();
  if (n > Ys)
    throw new Wf({
      maxSize: Ys,
      size: n
    });
  const r = [];
  let s = !0, o = 0;
  for (; s; ) {
    const i = Yr(new Uint8Array(Mi));
    let a = 0;
    for (; a < rs; ) {
      const c = t.slice(o, o + (zi - 1));
      if (i.pushByte(0), i.pushBytes(c), c.length < 31) {
        i.pushByte(128), s = !1;
        break;
      }
      a++, o += 31;
    }
    r.push(i);
  }
  return r.map((i) => V(i.bytes));
}
function Jf(e) {
  const { data: t, kzg: n, to: r } = e, s = e.blobs ?? Yf({ data: t }), o = e.commitments ?? Ci({ blobs: s, kzg: n, to: r }), i = e.proofs ?? Fi({ blobs: s, commitments: o, kzg: n, to: r }), a = [];
  for (let c = 0; c < s.length; c++)
    a.push({
      blob: s[c],
      commitment: o[c],
      proof: i[c]
    });
  return a;
}
function Xf(e) {
  if (e.type)
    return e.type;
  if (typeof e.authorizationList < "u")
    return "eip7702";
  if (typeof e.blobs < "u" || typeof e.blobVersionedHashes < "u" || typeof e.maxFeePerBlobGas < "u" || typeof e.sidecars < "u")
    return "eip4844";
  if (typeof e.maxFeePerGas < "u" || typeof e.maxPriorityFeePerGas < "u")
    return "eip1559";
  if (typeof e.gasPrice < "u")
    return typeof e.accessList < "u" ? "eip2930" : "legacy";
  throw new lf({ transaction: e });
}
async function Li(e) {
  const t = await e.request({
    method: "eth_chainId"
  }, { dedupe: !0 });
  return Oe(t);
}
const Qf = [
  "blobVersionedHashes",
  "chainId",
  "fees",
  "gas",
  "nonce",
  "type"
], Js = /* @__PURE__ */ new Map();
async function Ui(e, t) {
  const { account: n = e.account, blobs: r, chain: s, gas: o, kzg: i, nonce: a, nonceManager: c, parameters: u = Qf, type: d } = t, f = n && he(n), l = { ...t, ...f ? { from: f?.address } : {} };
  let h;
  async function y() {
    return h || (h = await R(e, ye, "getBlock")({ blockTag: "latest" }), h);
  }
  let b;
  async function p() {
    return b || (s ? s.id : typeof t.chainId < "u" ? t.chainId : (b = await R(e, Li, "getChainId")({}), b));
  }
  if (u.includes("nonce") && typeof a > "u" && f)
    if (c) {
      const m = await p();
      l.nonce = await c.consume({
        address: f.address,
        chainId: m,
        client: e
      });
    } else
      l.nonce = await R(e, Oi, "getTransactionCount")({
        address: f.address,
        blockTag: "pending"
      });
  if ((u.includes("blobVersionedHashes") || u.includes("sidecars")) && r && i) {
    const m = Ci({ blobs: r, kzg: i });
    if (u.includes("blobVersionedHashes")) {
      const g = Zf({
        commitments: m,
        to: "hex"
      });
      l.blobVersionedHashes = g;
    }
    if (u.includes("sidecars")) {
      const g = Fi({ blobs: r, commitments: m, kzg: i }), w = Jf({
        blobs: r,
        commitments: m,
        proofs: g,
        to: "hex"
      });
      l.sidecars = w;
    }
  }
  if (u.includes("chainId") && (l.chainId = await p()), (u.includes("fees") || u.includes("type")) && typeof d > "u")
    try {
      l.type = Xf(l);
    } catch {
      let m = Js.get(e.uid);
      typeof m > "u" && (m = typeof (await y())?.baseFeePerGas == "bigint", Js.set(e.uid, m)), l.type = m ? "eip1559" : "legacy";
    }
  if (u.includes("fees"))
    if (l.type !== "legacy" && l.type !== "eip2930") {
      if (typeof l.maxFeePerGas > "u" || typeof l.maxPriorityFeePerGas > "u") {
        const m = await y(), { maxFeePerGas: g, maxPriorityFeePerGas: w } = await $r(e, {
          block: m,
          chain: s,
          request: l
        });
        if (typeof t.maxPriorityFeePerGas > "u" && t.maxFeePerGas && t.maxFeePerGas < w)
          throw new Rf({
            maxPriorityFeePerGas: w
          });
        l.maxPriorityFeePerGas = w, l.maxFeePerGas = g;
      }
    } else {
      if (typeof t.maxFeePerGas < "u" || typeof t.maxPriorityFeePerGas < "u")
        throw new ts();
      if (typeof t.gasPrice > "u") {
        const m = await y(), { gasPrice: g } = await $r(e, {
          block: m,
          chain: s,
          request: l,
          type: "legacy"
        });
        l.gasPrice = g;
      }
    }
  return u.includes("gas") && typeof o > "u" && (l.gas = await R(e, ss, "estimateGas")({
    ...l,
    account: f && { address: f.address, type: "json-rpc" }
  })), nn(l), delete l.parameters, l;
}
async function ji(e, { address: t, blockNumber: n, blockTag: r = "latest" }) {
  const s = n ? F(n) : void 0, o = await e.request({
    method: "eth_getBalance",
    params: [t, s || r]
  });
  return BigInt(o);
}
async function ss(e, t) {
  const { account: n = e.account } = t, r = n ? he(n) : void 0;
  try {
    let N = function(U) {
      const { block: $, request: k, rpcStateOverride: S } = U;
      return e.request({
        method: "eth_estimateGas",
        params: S ? [k, $ ?? "latest", S] : $ ? [k, $] : [k]
      });
    };
    const { accessList: s, authorizationList: o, blobs: i, blobVersionedHashes: a, blockNumber: c, blockTag: u, data: d, gas: f, gasPrice: l, maxFeePerBlobGas: h, maxFeePerGas: y, maxPriorityFeePerGas: b, nonce: p, value: m, stateOverride: g, ...w } = await Ui(e, {
      ...t,
      parameters: (
        // Some RPC Providers do not compute versioned hashes from blobs. We will need
        // to compute them.
        r?.type === "local" ? void 0 : ["blobVersionedHashes"]
      )
    }), I = (c ? F(c) : void 0) || u, B = es(g), v = await (async () => {
      if (w.to)
        return w.to;
      if (o && o.length > 0)
        return await If({
          authorization: o[0]
        }).catch(() => {
          throw new x("`to` is required. Could not infer from `authorizationList`");
        });
    })();
    nn(t);
    const A = e.chain?.formatters?.transactionRequest?.format, C = (A || Rn)({
      // Pick out extra data that might exist on the chain's transaction request type.
      ...Qr(w, { format: A }),
      from: r?.address,
      accessList: s,
      authorizationList: o,
      blobs: i,
      blobVersionedHashes: a,
      data: d,
      gas: f,
      gasPrice: l,
      maxFeePerBlobGas: h,
      maxFeePerGas: y,
      maxPriorityFeePerGas: b,
      nonce: p,
      to: v,
      value: m
    });
    let O = BigInt(await N({ block: I, request: C, rpcStateOverride: B }));
    if (o) {
      const U = await ji(e, { address: C.from }), $ = await Promise.all(o.map(async (k) => {
        const { address: S } = k, z = await N({
          block: I,
          request: {
            authorizationList: void 0,
            data: d,
            from: r?.address,
            to: S,
            value: F(U)
          },
          rpcStateOverride: B
        }).catch(() => 100000n);
        return 2n * BigInt(z);
      }));
      O += $.reduce((k, S) => k + S, 0n);
    }
    return O;
  } catch (s) {
    throw kf(s, {
      ...t,
      account: r,
      chain: e.chain
    });
  }
}
async function ed(e, t) {
  const { abi: n, address: r, args: s, functionName: o, dataSuffix: i, ...a } = t, c = pe({
    abi: n,
    args: s,
    functionName: o
  });
  try {
    return await R(e, ss, "estimateGas")({
      data: `${c}${i ? i.replace("0x", "") : ""}`,
      to: r,
      ...a
    });
  } catch (u) {
    const d = a.account ? he(a.account) : void 0;
    throw mt(u, {
      abi: n,
      address: r,
      args: s,
      docsPath: "/docs/contract/estimateContractGas",
      functionName: o,
      sender: d?.address
    });
  }
}
function Ae(e, t) {
  if (!de(e, { strict: !1 }))
    throw new _e({ address: e });
  if (!de(t, { strict: !1 }))
    throw new _e({ address: t });
  return e.toLowerCase() === t.toLowerCase();
}
const Xs = "/docs/contract/decodeEventLog";
function os(e) {
  const { abi: t, data: n, strict: r, topics: s } = e, o = r ?? !0, [i, ...a] = s;
  if (!i)
    throw new _c({ docsPath: Xs });
  const c = t.length === 1 ? t[0] : t.find((b) => b.type === "event" && i === kn(Ne(b)));
  if (!(c && "name" in c) || c.type !== "event")
    throw new Wo(i, { docsPath: Xs });
  const { name: u, inputs: d } = c, f = d?.some((b) => !("name" in b && b.name));
  let l = f ? [] : {};
  const h = d.filter((b) => "indexed" in b && b.indexed);
  for (let b = 0; b < h.length; b++) {
    const p = h[b], m = a[b];
    if (!m)
      throw new In({
        abiItem: c,
        param: p
      });
    l[f ? b : p.name || b] = td({ param: p, value: m });
  }
  const y = d.filter((b) => !("indexed" in b && b.indexed));
  if (y.length > 0) {
    if (n && n !== "0x")
      try {
        const b = en(y, n);
        if (b)
          if (f)
            l = [...l, ...b];
          else
            for (let p = 0; p < y.length; p++)
              l[y[p].name] = b[p];
      } catch (b) {
        if (o)
          throw b instanceof Vo || b instanceof bi ? new Ot({
            abiItem: c,
            data: n,
            params: y,
            size: D(n)
          }) : b;
      }
    else if (o)
      throw new Ot({
        abiItem: c,
        data: "0x",
        params: y,
        size: 0
      });
  }
  return {
    eventName: u,
    args: Object.values(l).length > 0 ? l : void 0
  };
}
function td({ param: e, value: t }) {
  return e.type === "string" || e.type === "bytes" || e.type === "tuple" || e.type.match(/^(.*)\[(\d+)?\]$/) ? t : (en([e], t) || [])[0];
}
function is(e) {
  const { abi: t, args: n, logs: r, strict: s = !0 } = e, o = (() => {
    if (e.eventName)
      return Array.isArray(e.eventName) ? e.eventName : [e.eventName];
  })();
  return r.map((i) => {
    try {
      const a = t.find((u) => u.type === "event" && i.topics[0] === kn(u));
      if (!a)
        return null;
      const c = os({
        ...i,
        abi: [a],
        strict: s
      });
      return o && !o.includes(c.eventName) || !nd({
        args: c.args,
        inputs: a.inputs,
        matchArgs: n
      }) ? null : { ...c, ...i };
    } catch (a) {
      let c, u;
      if (a instanceof Wo)
        return null;
      if (a instanceof Ot || a instanceof In) {
        if (s)
          return null;
        c = a.abiItem.name, u = a.abiItem.inputs?.some((d) => !("name" in d && d.name));
      }
      return { ...i, args: u ? [] : {}, eventName: c };
    }
  }).filter(Boolean);
}
function nd(e) {
  const { args: t, inputs: n, matchArgs: r } = e;
  if (!r)
    return !0;
  if (!t)
    return !1;
  function s(o, i, a) {
    try {
      return o.type === "address" ? Ae(i, a) : o.type === "string" || o.type === "bytes" ? G($t(i)) === a : i === a;
    } catch {
      return !1;
    }
  }
  return Array.isArray(t) && Array.isArray(r) ? r.every((o, i) => {
    if (o == null)
      return !0;
    const a = n[i];
    return a ? (Array.isArray(o) ? o : [o]).some((u) => s(a, u, t[i])) : !1;
  }) : typeof t == "object" && !Array.isArray(t) && typeof r == "object" && !Array.isArray(r) ? Object.entries(r).every(([o, i]) => {
    if (i == null)
      return !0;
    const a = n.find((u) => u.name === o);
    return a ? (Array.isArray(i) ? i : [i]).some((u) => s(a, u, t[o])) : !1;
  }) : !1;
}
function Fe(e, { args: t, eventName: n } = {}) {
  return {
    ...e,
    blockHash: e.blockHash ? e.blockHash : null,
    blockNumber: e.blockNumber ? BigInt(e.blockNumber) : null,
    logIndex: e.logIndex ? Number(e.logIndex) : null,
    transactionHash: e.transactionHash ? e.transactionHash : null,
    transactionIndex: e.transactionIndex ? Number(e.transactionIndex) : null,
    ...n ? { args: t, eventName: n } : {}
  };
}
async function as(e, { address: t, blockHash: n, fromBlock: r, toBlock: s, event: o, events: i, args: a, strict: c } = {}) {
  const u = c ?? !1, d = i ?? (o ? [o] : void 0);
  let f = [];
  d && (f = [d.flatMap((b) => Qt({
    abi: [b],
    eventName: b.name,
    args: i ? void 0 : a
  }))], o && (f = f[0]));
  let l;
  n ? l = await e.request({
    method: "eth_getLogs",
    params: [{ address: t, topics: f, blockHash: n }]
  }) : l = await e.request({
    method: "eth_getLogs",
    params: [
      {
        address: t,
        topics: f,
        fromBlock: typeof r == "bigint" ? F(r) : r,
        toBlock: typeof s == "bigint" ? F(s) : s
      }
    ]
  });
  const h = l.map((y) => Fe(y));
  return d ? is({
    abi: d,
    args: a,
    logs: h,
    strict: u
  }) : h;
}
async function _i(e, t) {
  const { abi: n, address: r, args: s, blockHash: o, eventName: i, fromBlock: a, toBlock: c, strict: u } = t, d = i ? Xt({ abi: n, name: i }) : void 0, f = d ? void 0 : n.filter((l) => l.type === "event");
  return R(e, as, "getLogs")({
    address: r,
    args: s,
    blockHash: o,
    event: d,
    events: f,
    fromBlock: a,
    toBlock: c,
    strict: u
  });
}
const Yn = "/docs/contract/decodeFunctionResult";
function rt(e) {
  const { abi: t, args: n, functionName: r, data: s } = e;
  let o = t[0];
  if (r) {
    const a = Xt({ abi: t, args: n, name: r });
    if (!a)
      throw new wn(r, { docsPath: Yn });
    o = a;
  }
  if (o.type !== "function")
    throw new wn(void 0, { docsPath: Yn });
  if (!o.outputs)
    throw new Hc(o.name, { docsPath: Yn });
  const i = en(o.outputs, s);
  if (i && i.length > 1)
    return i;
  if (i && i.length === 1)
    return i[0];
}
const Br = [
  {
    inputs: [
      {
        components: [
          {
            name: "target",
            type: "address"
          },
          {
            name: "allowFailure",
            type: "bool"
          },
          {
            name: "callData",
            type: "bytes"
          }
        ],
        name: "calls",
        type: "tuple[]"
      }
    ],
    name: "aggregate3",
    outputs: [
      {
        components: [
          {
            name: "success",
            type: "bool"
          },
          {
            name: "returnData",
            type: "bytes"
          }
        ],
        name: "returnData",
        type: "tuple[]"
      }
    ],
    stateMutability: "view",
    type: "function"
  }
], Hi = [
  {
    inputs: [],
    name: "ResolverNotFound",
    type: "error"
  },
  {
    inputs: [],
    name: "ResolverWildcardNotSupported",
    type: "error"
  },
  {
    inputs: [],
    name: "ResolverNotContract",
    type: "error"
  },
  {
    inputs: [
      {
        name: "returnData",
        type: "bytes"
      }
    ],
    name: "ResolverError",
    type: "error"
  },
  {
    inputs: [
      {
        components: [
          {
            name: "status",
            type: "uint16"
          },
          {
            name: "message",
            type: "string"
          }
        ],
        name: "errors",
        type: "tuple[]"
      }
    ],
    name: "HttpError",
    type: "error"
  }
], Di = [
  ...Hi,
  {
    name: "resolve",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "name", type: "bytes" },
      { name: "data", type: "bytes" }
    ],
    outputs: [
      { name: "", type: "bytes" },
      { name: "address", type: "address" }
    ]
  },
  {
    name: "resolve",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "name", type: "bytes" },
      { name: "data", type: "bytes" },
      { name: "gateways", type: "string[]" }
    ],
    outputs: [
      { name: "", type: "bytes" },
      { name: "address", type: "address" }
    ]
  }
], rd = [
  ...Hi,
  {
    name: "reverse",
    type: "function",
    stateMutability: "view",
    inputs: [{ type: "bytes", name: "reverseName" }],
    outputs: [
      { type: "string", name: "resolvedName" },
      { type: "address", name: "resolvedAddress" },
      { type: "address", name: "reverseResolver" },
      { type: "address", name: "resolver" }
    ]
  },
  {
    name: "reverse",
    type: "function",
    stateMutability: "view",
    inputs: [
      { type: "bytes", name: "reverseName" },
      { type: "string[]", name: "gateways" }
    ],
    outputs: [
      { type: "string", name: "resolvedName" },
      { type: "address", name: "resolvedAddress" },
      { type: "address", name: "reverseResolver" },
      { type: "address", name: "resolver" }
    ]
  }
], Qs = [
  {
    name: "text",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "name", type: "bytes32" },
      { name: "key", type: "string" }
    ],
    outputs: [{ name: "", type: "string" }]
  }
], eo = [
  {
    name: "addr",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "name", type: "bytes32" }],
    outputs: [{ name: "", type: "address" }]
  },
  {
    name: "addr",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "name", type: "bytes32" },
      { name: "coinType", type: "uint256" }
    ],
    outputs: [{ name: "", type: "bytes" }]
  }
], to = [
  {
    inputs: [
      {
        name: "_signer",
        type: "address"
      },
      {
        name: "_hash",
        type: "bytes32"
      },
      {
        name: "_signature",
        type: "bytes"
      }
    ],
    stateMutability: "nonpayable",
    type: "constructor"
  },
  {
    inputs: [
      {
        name: "_signer",
        type: "address"
      },
      {
        name: "_hash",
        type: "bytes32"
      },
      {
        name: "_signature",
        type: "bytes"
      }
    ],
    outputs: [
      {
        type: "bool"
      }
    ],
    stateMutability: "nonpayable",
    type: "function",
    name: "isValidSig"
  }
], sd = "0x82ad56cb", Gi = "0x608060405234801561001057600080fd5b5060405161018e38038061018e83398101604081905261002f91610124565b6000808351602085016000f59050803b61004857600080fd5b6000808351602085016000855af16040513d6000823e81610067573d81fd5b3d81f35b634e487b7160e01b600052604160045260246000fd5b600082601f83011261009257600080fd5b81516001600160401b038111156100ab576100ab61006b565b604051601f8201601f19908116603f011681016001600160401b03811182821017156100d9576100d961006b565b6040528181528382016020018510156100f157600080fd5b60005b82811015610110576020818601810151838301820152016100f4565b506000918101602001919091529392505050565b6000806040838503121561013757600080fd5b82516001600160401b0381111561014d57600080fd5b61015985828601610081565b602085015190935090506001600160401b0381111561017757600080fd5b61018385828601610081565b915050925092905056fe", od = "0x608060405234801561001057600080fd5b506040516102c03803806102c083398101604081905261002f916101e6565b836001600160a01b03163b6000036100e457600080836001600160a01b03168360405161005c9190610270565b6000604051808303816000865af19150503d8060008114610099576040519150601f19603f3d011682016040523d82523d6000602084013e61009e565b606091505b50915091508115806100b857506001600160a01b0386163b155b156100e1578060405163101bb98d60e01b81526004016100d8919061028c565b60405180910390fd5b50505b6000808451602086016000885af16040513d6000823e81610103573d81fd5b3d81f35b80516001600160a01b038116811461011e57600080fd5b919050565b634e487b7160e01b600052604160045260246000fd5b60005b8381101561015457818101518382015260200161013c565b50506000910152565b600082601f83011261016e57600080fd5b81516001600160401b0381111561018757610187610123565b604051601f8201601f19908116603f011681016001600160401b03811182821017156101b5576101b5610123565b6040528181528382016020018510156101cd57600080fd5b6101de826020830160208701610139565b949350505050565b600080600080608085870312156101fc57600080fd5b61020585610107565b60208601519094506001600160401b0381111561022157600080fd5b61022d8782880161015d565b93505061023c60408601610107565b60608601519092506001600160401b0381111561025857600080fd5b6102648782880161015d565b91505092959194509250565b60008251610282818460208701610139565b9190910192915050565b60208152600082518060208401526102ab816040850160208701610139565b601f01601f1916919091016040019291505056fe", id = "0x608060405234801561001057600080fd5b5060405161069438038061069483398101604081905261002f9161051e565b600061003c848484610048565b9050806000526001601ff35b60007f64926492649264926492649264926492649264926492649264926492649264926100748361040c565b036101e7576000606080848060200190518101906100929190610577565b60405192955090935091506000906001600160a01b038516906100b69085906105dd565b6000604051808303816000865af19150503d80600081146100f3576040519150601f19603f3d011682016040523d82523d6000602084013e6100f8565b606091505b50509050876001600160a01b03163b60000361016057806101605760405162461bcd60e51b815260206004820152601e60248201527f5369676e617475726556616c696461746f723a206465706c6f796d656e74000060448201526064015b60405180910390fd5b604051630b135d3f60e11b808252906001600160a01b038a1690631626ba7e90610190908b9087906004016105f9565b602060405180830381865afa1580156101ad573d6000803e3d6000fd5b505050506040513d601f19601f820116820180604052508101906101d19190610633565b6001600160e01b03191614945050505050610405565b6001600160a01b0384163b1561027a57604051630b135d3f60e11b808252906001600160a01b03861690631626ba7e9061022790879087906004016105f9565b602060405180830381865afa158015610244573d6000803e3d6000fd5b505050506040513d601f19601f820116820180604052508101906102689190610633565b6001600160e01b031916149050610405565b81516041146102df5760405162461bcd60e51b815260206004820152603a602482015260008051602061067483398151915260448201527f3a20696e76616c6964207369676e6174757265206c656e6774680000000000006064820152608401610157565b6102e7610425565b5060208201516040808401518451859392600091859190811061030c5761030c61065d565b016020015160f81c9050601b811480159061032b57508060ff16601c14155b1561038c5760405162461bcd60e51b815260206004820152603b602482015260008051602061067483398151915260448201527f3a20696e76616c6964207369676e617475726520762076616c756500000000006064820152608401610157565b60408051600081526020810180835289905260ff83169181019190915260608101849052608081018390526001600160a01b0389169060019060a0016020604051602081039080840390855afa1580156103ea573d6000803e3d6000fd5b505050602060405103516001600160a01b0316149450505050505b9392505050565b600060208251101561041d57600080fd5b508051015190565b60405180606001604052806003906020820280368337509192915050565b6001600160a01b038116811461045857600080fd5b50565b634e487b7160e01b600052604160045260246000fd5b60005b8381101561048c578181015183820152602001610474565b50506000910152565b600082601f8301126104a657600080fd5b81516001600160401b038111156104bf576104bf61045b565b604051601f8201601f19908116603f011681016001600160401b03811182821017156104ed576104ed61045b565b60405281815283820160200185101561050557600080fd5b610516826020830160208701610471565b949350505050565b60008060006060848603121561053357600080fd5b835161053e81610443565b6020850151604086015191945092506001600160401b0381111561056157600080fd5b61056d86828701610495565b9150509250925092565b60008060006060848603121561058c57600080fd5b835161059781610443565b60208501519093506001600160401b038111156105b357600080fd5b6105bf86828701610495565b604086015190935090506001600160401b0381111561056157600080fd5b600082516105ef818460208701610471565b9190910192915050565b828152604060208201526000825180604084015261061e816060850160208701610471565b601f01601f1916919091016060019392505050565b60006020828403121561064557600080fd5b81516001600160e01b03198116811461040557600080fd5b634e487b7160e01b600052603260045260246000fdfe5369676e617475726556616c696461746f72237265636f7665725369676e6572";
class Pr extends x {
  constructor({ blockNumber: t, chain: n, contract: r }) {
    super(`Chain "${n.name}" does not support contract "${r.name}".`, {
      metaMessages: [
        "This could be due to any of the following:",
        ...t && r.blockCreated && r.blockCreated > t ? [
          `- The contract "${r.name}" was not deployed until block ${r.blockCreated} (current block ${t}).`
        ] : [
          `- The chain does not have the contract "${r.name}" configured.`
        ]
      ],
      name: "ChainDoesNotSupportContract"
    });
  }
}
class qi extends x {
  constructor() {
    super("No chain was provided to the Client.", {
      name: "ClientChainNotConfiguredError"
    });
  }
}
const Jn = "/docs/contract/encodeDeployData";
function cs(e) {
  const { abi: t, args: n, bytecode: r } = e;
  if (!n || n.length === 0)
    return r;
  const s = t.find((i) => "type" in i && i.type === "constructor");
  if (!s)
    throw new Mc({ docsPath: Jn });
  if (!("inputs" in s))
    throw new Ns({ docsPath: Jn });
  if (!s.inputs || s.inputs.length === 0)
    throw new Ns({ docsPath: Jn });
  const o = J(s.inputs, n);
  return Jt([r, o]);
}
function Pt({ blockNumber: e, chain: t, contract: n }) {
  const r = t?.contracts?.[n];
  if (!r)
    throw new Pr({
      chain: t,
      contract: { name: n }
    });
  if (e && r.blockCreated && r.blockCreated > e)
    throw new Pr({
      blockNumber: e,
      chain: t,
      contract: {
        name: n,
        blockCreated: r.blockCreated
      }
    });
  return r.address;
}
function Vi(e, { docsPath: t, ...n }) {
  const r = (() => {
    const s = Xr(e, n);
    return s instanceof Fn ? e : s;
  })();
  return new $i(r, {
    docsPath: t,
    ...n
  });
}
function Zi() {
  let e = () => {
  }, t = () => {
  };
  return { promise: new Promise((r, s) => {
    e = r, t = s;
  }), resolve: e, reject: t };
}
const Xn = /* @__PURE__ */ new Map();
function Wi({ fn: e, id: t, shouldSplitBatch: n, wait: r = 0, sort: s }) {
  const o = async () => {
    const d = c();
    i();
    const f = d.map(({ args: l }) => l);
    f.length !== 0 && e(f).then((l) => {
      s && Array.isArray(l) && l.sort(s);
      for (let h = 0; h < d.length; h++) {
        const { resolve: y } = d[h];
        y?.([l[h], l]);
      }
    }).catch((l) => {
      for (let h = 0; h < d.length; h++) {
        const { reject: y } = d[h];
        y?.(l);
      }
    });
  }, i = () => Xn.delete(t), a = () => c().map(({ args: d }) => d), c = () => Xn.get(t) || [], u = (d) => Xn.set(t, [...c(), d]);
  return {
    flush: i,
    async schedule(d) {
      const { promise: f, resolve: l, reject: h } = Zi();
      return n?.([...a(), d]) && o(), c().length > 0 ? (u({ args: d, resolve: l, reject: h }), f) : (u({ args: d, resolve: l, reject: h }), setTimeout(o, r), f);
    }
  };
}
async function rn(e, t) {
  const { account: n = e.account, batch: r = !!e.batch?.multicall, blockNumber: s, blockTag: o = "latest", accessList: i, blobs: a, code: c, data: u, factory: d, factoryData: f, gas: l, gasPrice: h, maxFeePerBlobGas: y, maxFeePerGas: b, maxPriorityFeePerGas: p, nonce: m, to: g, value: w, stateOverride: E, ...I } = t, B = n ? he(n) : void 0;
  if (c && (d || f))
    throw new x("Cannot provide both `code` & `factory`/`factoryData` as parameters.");
  if (c && g)
    throw new x("Cannot provide both `code` & `to` as parameters.");
  const v = c && u, A = d && f && g && u, P = v || A, C = v ? ud({
    code: c,
    data: u
  }) : A ? fd({
    data: u,
    factory: d,
    factoryData: f,
    to: g
  }) : u;
  try {
    nn(t);
    const O = (s ? F(s) : void 0) || o, U = es(E), $ = e.chain?.formatters?.transactionRequest?.format, S = ($ || Rn)({
      // Pick out extra data that might exist on the chain's transaction request type.
      ...Qr(I, { format: $ }),
      from: B?.address,
      accessList: i,
      blobs: a,
      data: C,
      gas: l,
      gasPrice: h,
      maxFeePerBlobGas: y,
      maxFeePerGas: b,
      maxPriorityFeePerGas: p,
      nonce: m,
      to: P ? void 0 : g,
      value: w
    });
    if (r && ad({ request: S }) && !U)
      try {
        return await cd(e, {
          ...S,
          blockNumber: s,
          blockTag: o
        });
      } catch (M) {
        if (!(M instanceof qi) && !(M instanceof Pr))
          throw M;
      }
    const z = await e.request({
      method: "eth_call",
      params: U ? [
        S,
        O,
        U
      ] : [S, O]
    });
    return z === "0x" ? { data: void 0 } : { data: z };
  } catch (N) {
    const O = dd(N), { offchainLookup: U, offchainLookupSignature: $ } = await Promise.resolve().then(() => cl);
    if (e.ccipRead !== !1 && O?.slice(0, 10) === $ && g)
      return { data: await U(e, { data: O, to: g }) };
    throw P && O?.slice(0, 10) === "0x101bb98d" ? new yf({ factory: d }) : Vi(N, {
      ...t,
      account: B,
      chain: e.chain
    });
  }
}
function ad({ request: e }) {
  const { data: t, to: n, ...r } = e;
  return !(!t || t.startsWith(sd) || !n || Object.values(r).filter((s) => typeof s < "u").length > 0);
}
async function cd(e, t) {
  const { batchSize: n = 1024, wait: r = 0 } = typeof e.batch?.multicall == "object" ? e.batch.multicall : {}, { blockNumber: s, blockTag: o = "latest", data: i, multicallAddress: a, to: c } = t;
  let u = a;
  if (!u) {
    if (!e.chain)
      throw new qi();
    u = Pt({
      blockNumber: s,
      chain: e.chain,
      contract: "multicall3"
    });
  }
  const f = (s ? F(s) : void 0) || o, { schedule: l } = Wi({
    id: `${e.uid}.${f}`,
    wait: r,
    shouldSplitBatch(b) {
      return b.reduce((m, { data: g }) => m + (g.length - 2), 0) > n * 2;
    },
    fn: async (b) => {
      const p = b.map((w) => ({
        allowFailure: !0,
        callData: w.data,
        target: w.to
      })), m = pe({
        abi: Br,
        args: [p],
        functionName: "aggregate3"
      }), g = await e.request({
        method: "eth_call",
        params: [
          {
            data: m,
            to: u
          },
          f
        ]
      });
      return rt({
        abi: Br,
        args: [p],
        functionName: "aggregate3",
        data: g || "0x"
      });
    }
  }), [{ returnData: h, success: y }] = await l({ data: i, to: c });
  if (!y)
    throw new Cn({ data: h });
  return h === "0x" ? { data: void 0 } : { data: h };
}
function ud(e) {
  const { code: t, data: n } = e;
  return cs({
    abi: Te(["constructor(bytes, bytes)"]),
    bytecode: Gi,
    args: [t, n]
  });
}
function fd(e) {
  const { data: t, factory: n, factoryData: r, to: s } = e;
  return cs({
    abi: Te(["constructor(address, bytes, address, bytes)"]),
    bytecode: od,
    args: [s, t, n, r]
  });
}
function dd(e) {
  if (!(e instanceof x))
    return;
  const t = e.walk();
  return typeof t?.data == "object" ? t.data?.data : t.data;
}
async function Re(e, t) {
  const { abi: n, address: r, args: s, functionName: o, ...i } = t, a = pe({
    abi: n,
    args: s,
    functionName: o
  });
  try {
    const { data: c } = await R(e, rn, "call")({
      ...i,
      data: a,
      to: r
    });
    return rt({
      abi: n,
      args: s,
      functionName: o,
      data: c || "0x"
    });
  } catch (c) {
    throw mt(c, {
      abi: n,
      address: r,
      args: s,
      docsPath: "/docs/contract/readContract",
      functionName: o
    });
  }
}
async function ld(e, t) {
  const { abi: n, address: r, args: s, dataSuffix: o, functionName: i, ...a } = t, c = a.account ? he(a.account) : e.account, u = pe({ abi: n, args: s, functionName: i });
  try {
    const { data: d } = await R(e, rn, "call")({
      batch: !1,
      data: `${u}${o ? o.replace("0x", "") : ""}`,
      to: r,
      ...a,
      account: c
    }), f = rt({
      abi: n,
      args: s,
      functionName: i,
      data: d || "0x"
    }), l = n.filter((h) => "name" in h && h.name === t.functionName);
    return {
      result: f,
      request: {
        abi: l,
        address: r,
        args: s,
        dataSuffix: o,
        functionName: i,
        ...a,
        account: c
      }
    };
  } catch (d) {
    throw mt(d, {
      abi: n,
      address: r,
      args: s,
      docsPath: "/docs/contract/simulateContract",
      functionName: i,
      sender: c?.address
    });
  }
}
const Qn = /* @__PURE__ */ new Map(), no = /* @__PURE__ */ new Map();
let hd = 0;
function He(e, t, n) {
  const r = ++hd, s = () => Qn.get(e) || [], o = () => {
    const d = s();
    Qn.set(e, d.filter((f) => f.id !== r));
  }, i = () => {
    const d = s();
    if (!d.some((l) => l.id === r))
      return;
    const f = no.get(e);
    d.length === 1 && f && f(), o();
  }, a = s();
  if (Qn.set(e, [
    ...a,
    { id: r, fns: t }
  ]), a && a.length > 0)
    return i;
  const c = {};
  for (const d in t)
    c[d] = (...f) => {
      const l = s();
      if (l.length !== 0)
        for (const h of l)
          h.fns[d]?.(...f);
    };
  const u = n(c);
  return typeof u == "function" && no.set(e, u), i;
}
async function Ar(e) {
  return new Promise((t) => setTimeout(t, e));
}
function sn(e, { emitOnBegin: t, initialWaitTime: n, interval: r }) {
  let s = !0;
  const o = () => s = !1;
  return (async () => {
    let a;
    t && (a = await e({ unpoll: o }));
    const c = await n?.(a) ?? r;
    await Ar(c);
    const u = async () => {
      s && (await e({ unpoll: o }), await Ar(r), u());
    };
    u();
  })(), o;
}
const pd = /* @__PURE__ */ new Map(), bd = /* @__PURE__ */ new Map();
function md(e) {
  const t = (s, o) => ({
    clear: () => o.delete(s),
    get: () => o.get(s),
    set: (i) => o.set(s, i)
  }), n = t(e, pd), r = t(e, bd);
  return {
    clear: () => {
      n.clear(), r.clear();
    },
    promise: n,
    response: r
  };
}
async function yd(e, { cacheKey: t, cacheTime: n = Number.POSITIVE_INFINITY }) {
  const r = md(t), s = r.response.get();
  if (s && n > 0 && (/* @__PURE__ */ new Date()).getTime() - s.created.getTime() < n)
    return s.data;
  let o = r.promise.get();
  o || (o = e(), r.promise.set(o));
  try {
    const i = await o;
    return r.response.set({ created: /* @__PURE__ */ new Date(), data: i }), i;
  } finally {
    r.promise.clear();
  }
}
const gd = (e) => `blockNumber.${e}`;
async function on(e, { cacheTime: t = e.cacheTime } = {}) {
  const n = await yd(() => e.request({
    method: "eth_blockNumber"
  }), { cacheKey: gd(e.uid), cacheTime: t });
  return BigInt(n);
}
async function zn(e, { filter: t }) {
  const n = "strict" in t && t.strict, r = await t.request({
    method: "eth_getFilterChanges",
    params: [t.id]
  });
  if (typeof r[0] == "string")
    return r;
  const s = r.map((o) => Fe(o));
  return !("abi" in t) || !t.abi ? s : is({
    abi: t.abi,
    logs: s,
    strict: n
  });
}
async function Mn(e, { filter: t }) {
  return t.request({
    method: "eth_uninstallFilter",
    params: [t.id]
  });
}
function wd(e, t) {
  const { abi: n, address: r, args: s, batch: o = !0, eventName: i, fromBlock: a, onError: c, onLogs: u, poll: d, pollingInterval: f = e.pollingInterval, strict: l } = t;
  return (typeof d < "u" ? d : typeof a == "bigint" ? !0 : !(e.transport.type === "webSocket" || e.transport.type === "fallback" && e.transport.transports[0].config.type === "webSocket")) ? (() => {
    const p = l ?? !1, m = q([
      "watchContractEvent",
      r,
      s,
      o,
      e.uid,
      i,
      f,
      p,
      a
    ]);
    return He(m, { onLogs: u, onError: c }, (g) => {
      let w;
      a !== void 0 && (w = a - 1n);
      let E, I = !1;
      const B = sn(async () => {
        if (!I) {
          try {
            E = await R(e, hi, "createContractEventFilter")({
              abi: n,
              address: r,
              args: s,
              eventName: i,
              strict: p,
              fromBlock: a
            });
          } catch {
          }
          I = !0;
          return;
        }
        try {
          let v;
          if (E)
            v = await R(e, zn, "getFilterChanges")({ filter: E });
          else {
            const A = await R(e, on, "getBlockNumber")({});
            w && w < A ? v = await R(e, _i, "getContractEvents")({
              abi: n,
              address: r,
              args: s,
              eventName: i,
              fromBlock: w + 1n,
              toBlock: A,
              strict: p
            }) : v = [], w = A;
          }
          if (v.length === 0)
            return;
          if (o)
            g.onLogs(v);
          else
            for (const A of v)
              g.onLogs([A]);
        } catch (v) {
          E && v instanceof Qe && (I = !1), g.onError?.(v);
        }
      }, {
        emitOnBegin: !0,
        interval: f
      });
      return async () => {
        E && await R(e, Mn, "uninstallFilter")({ filter: E }), B();
      };
    });
  })() : (() => {
    const p = l ?? !1, m = q([
      "watchContractEvent",
      r,
      s,
      o,
      e.uid,
      i,
      f,
      p
    ]);
    let g = !0, w = () => g = !1;
    return He(m, { onLogs: u, onError: c }, (E) => ((async () => {
      try {
        const I = (() => {
          if (e.transport.type === "fallback") {
            const A = e.transport.transports.find((P) => P.config.type === "webSocket");
            return A ? A.value : e.transport;
          }
          return e.transport;
        })(), B = i ? Qt({
          abi: n,
          eventName: i,
          args: s
        }) : [], { unsubscribe: v } = await I.subscribe({
          params: ["logs", { address: r, topics: B }],
          onData(A) {
            if (!g)
              return;
            const P = A.result;
            try {
              const { eventName: C, args: N } = os({
                abi: n,
                data: P.data,
                topics: P.topics,
                strict: l
              }), O = Fe(P, {
                args: N,
                eventName: C
              });
              E.onLogs([O]);
            } catch (C) {
              let N, O;
              if (C instanceof Ot || C instanceof In) {
                if (l)
                  return;
                N = C.abiItem.name, O = C.abiItem.inputs?.some(($) => !("name" in $ && $.name));
              }
              const U = Fe(P, {
                args: O ? [] : {},
                eventName: N
              });
              E.onLogs([U]);
            }
          },
          onError(A) {
            E.onError?.(A);
          }
        });
        w = v, g || w();
      } catch (I) {
        c?.(I);
      }
    })(), () => w()));
  })();
}
async function xd(e, { serializedTransaction: t }) {
  return e.request({
    method: "eth_sendRawTransaction",
    params: [t]
  }, { retryCount: 0 });
}
class vd extends x {
  constructor({ address: t }) {
    super(`No EIP-712 domain found on contract "${t}".`, {
      metaMessages: [
        "Ensure that:",
        `- The contract is deployed at the address "${t}".`,
        "- `eip712Domain()` function exists on the contract.",
        "- `eip712Domain()` function matches signature to ERC-5267 specification."
      ],
      name: "Eip712DomainNotFoundError"
    });
  }
}
async function Ed(e, t) {
  const { address: n, factory: r, factoryData: s } = t;
  try {
    const [o, i, a, c, u, d, f] = await R(e, Re, "readContract")({
      abi: $d,
      address: n,
      functionName: "eip712Domain",
      factory: r,
      factoryData: s
    });
    return {
      domain: {
        name: i,
        version: a,
        chainId: Number(c),
        verifyingContract: u,
        salt: d
      },
      extensions: f,
      fields: o
    };
  } catch (o) {
    const i = o;
    throw i.name === "ContractFunctionExecutionError" && i.cause.name === "ContractFunctionZeroDataError" ? new vd({ address: n }) : i;
  }
}
const $d = [
  {
    inputs: [],
    name: "eip712Domain",
    outputs: [
      { name: "fields", type: "bytes1" },
      { name: "name", type: "string" },
      { name: "version", type: "string" },
      { name: "chainId", type: "uint256" },
      { name: "verifyingContract", type: "address" },
      { name: "salt", type: "bytes32" },
      { name: "extensions", type: "uint256[]" }
    ],
    stateMutability: "view",
    type: "function"
  }
], Ir = 256;
let dn = Ir, ln;
function Ki(e = 11) {
  if (!ln || dn + e > Ir * 2) {
    ln = "", dn = 0;
    for (let t = 0; t < Ir; t++)
      ln += (256 + Math.random() * 256 | 0).toString(16).substring(1);
  }
  return ln.substring(dn, dn++ + e);
}
function Bd(e) {
  const { batch: t, cacheTime: n = e.pollingInterval ?? 4e3, ccipRead: r, key: s = "base", name: o = "Base Client", pollingInterval: i = 4e3, type: a = "base" } = e, c = e.chain, u = e.account ? he(e.account) : void 0, { config: d, request: f, value: l } = e.transport({
    chain: c,
    pollingInterval: i
  }), h = { ...d, ...l }, y = {
    account: u,
    batch: t,
    cacheTime: n,
    ccipRead: r,
    chain: c,
    key: s,
    name: o,
    pollingInterval: i,
    request: f,
    transport: h,
    type: a,
    uid: Ki()
  };
  function b(p) {
    return (m) => {
      const g = m(p);
      for (const E in y)
        delete g[E];
      const w = { ...p, ...g };
      return Object.assign(w, { extend: b(w) });
    };
  }
  return Object.assign(y, { extend: b(y) });
}
const hn = /* @__PURE__ */ new qr(8192);
function Pd(e, { enabled: t = !0, id: n }) {
  if (!t || !n)
    return e();
  if (hn.get(n))
    return hn.get(n);
  const r = e().finally(() => hn.delete(n));
  return hn.set(n, r), r;
}
function Sr(e, { delay: t = 100, retryCount: n = 2, shouldRetry: r = () => !0 } = {}) {
  return new Promise((s, o) => {
    const i = async ({ count: a = 0 } = {}) => {
      const c = async ({ error: u }) => {
        const d = typeof t == "function" ? t({ count: a, error: u }) : t;
        d && await Ar(d), i({ count: a + 1 });
      };
      try {
        const u = await e();
        s(u);
      } catch (u) {
        if (a < n && await r({ count: a, error: u }))
          return c({ error: u });
        o(u);
      }
    };
    i();
  });
}
function Ad(e, t = {}) {
  return async (n, r = {}) => {
    const { dedupe: s = !1, methods: o, retryDelay: i = 150, retryCount: a = 3, uid: c } = {
      ...t,
      ...r
    }, { method: u } = n;
    if (o?.exclude?.includes(u))
      throw new Ve(new Error("method not supported"), {
        method: u
      });
    if (o?.include && !o.include.includes(u))
      throw new Ve(new Error("method not supported"), {
        method: u
      });
    const d = s ? Ct(`${c}.${q(n)}`) : void 0;
    return Pd(() => Sr(async () => {
      try {
        return await e(n);
      } catch (f) {
        const l = f;
        switch (l.code) {
          // -32700
          case Rt.code:
            throw new Rt(l);
          // -32600
          case zt.code:
            throw new zt(l);
          // -32601
          case Mt.code:
            throw new Mt(l, { method: n.method });
          // -32602
          case Lt.code:
            throw new Lt(l);
          // -32603
          case Xe.code:
            throw new Xe(l);
          // -32000
          case Qe.code:
            throw new Qe(l);
          // -32001
          case Ut.code:
            throw new Ut(l);
          // -32002
          case jt.code:
            throw new jt(l);
          // -32003
          case _t.code:
            throw new _t(l);
          // -32004
          case Ve.code:
            throw new Ve(l, {
              method: n.method
            });
          // -32005
          case bt.code:
            throw new bt(l);
          // -32006
          case Ht.code:
            throw new Ht(l);
          // 4001
          case ht.code:
            throw new ht(l);
          // 4100
          case Dt.code:
            throw new Dt(l);
          // 4200
          case Gt.code:
            throw new Gt(l);
          // 4900
          case qt.code:
            throw new qt(l);
          // 4901
          case Vt.code:
            throw new Vt(l);
          // 4902
          case Zt.code:
            throw new Zt(l);
          // CAIP-25: User Rejected Error
          // https://docs.walletconnect.com/2.0/specs/clients/sign/error-codes#rejected-caip-25
          case 5e3:
            throw new ht(l);
          default:
            throw f instanceof x ? f : new wf(l);
        }
      }
    }, {
      delay: ({ count: f, error: l }) => {
        if (l && l instanceof Ke) {
          const h = l?.headers?.get("Retry-After");
          if (h?.match(/\d/))
            return Number.parseInt(h) * 1e3;
        }
        return ~~(1 << f) * i;
      },
      retryCount: a,
      shouldRetry: ({ error: f }) => Id(f)
    }), { enabled: s, id: d });
  };
}
function Id(e) {
  return "code" in e && typeof e.code == "number" ? e.code === -1 || e.code === bt.code || e.code === Xe.code : e instanceof Ke && e.status ? e.status === 403 || e.status === 408 || e.status === 413 || e.status === 429 || e.status === 500 || e.status === 502 || e.status === 503 || e.status === 504 : !0;
}
function Sd({ key: e, methods: t, name: n, request: r, retryCount: s = 3, retryDelay: o = 150, timeout: i, type: a }, c) {
  const u = Ki();
  return {
    config: {
      key: e,
      methods: t,
      name: n,
      request: r,
      retryCount: s,
      retryDelay: o,
      timeout: i,
      type: a
    },
    request: Ad(r, { methods: t, retryCount: s, retryDelay: o, uid: u }),
    value: c
  };
}
function kd(e, { errorInstance: t = new Error("timed out"), timeout: n, signal: r }) {
  return new Promise((s, o) => {
    (async () => {
      let i;
      try {
        const a = new AbortController();
        n > 0 && (i = setTimeout(() => {
          r && a.abort();
        }, n)), s(await e({ signal: a?.signal || null }));
      } catch (a) {
        a?.name === "AbortError" && o(t), o(a);
      } finally {
        clearTimeout(i);
      }
    })();
  });
}
function Td() {
  return {
    current: 0,
    take() {
      return this.current++;
    },
    reset() {
      this.current = 0;
    }
  };
}
const ro = /* @__PURE__ */ Td();
function Nd(e, t = {}) {
  return {
    async request(n) {
      const { body: r, onRequest: s = t.onRequest, onResponse: o = t.onResponse, timeout: i = t.timeout ?? 1e4 } = n, a = {
        ...t.fetchOptions ?? {},
        ...n.fetchOptions ?? {}
      }, { headers: c, method: u, signal: d } = a;
      try {
        const f = await kd(async ({ signal: h }) => {
          const y = {
            ...a,
            body: Array.isArray(r) ? q(r.map((g) => ({
              jsonrpc: "2.0",
              id: g.id ?? ro.take(),
              ...g
            }))) : q({
              jsonrpc: "2.0",
              id: r.id ?? ro.take(),
              ...r
            }),
            headers: {
              "Content-Type": "application/json",
              ...c
            },
            method: u || "POST",
            signal: d || (i > 0 ? h : null)
          }, b = new Request(e, y), p = await s?.(b, y) ?? { ...y, url: e };
          return await fetch(p.url ?? e, p);
        }, {
          errorInstance: new Vs({ body: r, url: e }),
          timeout: i,
          signal: !0
        });
        o && await o(f);
        let l;
        if (f.headers.get("Content-Type")?.startsWith("application/json"))
          l = await f.json();
        else {
          l = await f.text();
          try {
            l = JSON.parse(l || "{}");
          } catch (h) {
            if (f.ok)
              throw h;
            l = { error: l };
          }
        }
        if (!f.ok)
          throw new Ke({
            body: r,
            details: q(l.error) || f.statusText,
            headers: f.headers,
            status: f.status,
            url: e
          });
        return l;
      } catch (f) {
        throw f instanceof Ke || f instanceof Vs ? f : new Ke({
          body: r,
          cause: f,
          url: e
        });
      }
    }
  };
}
function Od(e, t = {}) {
  const { batch: n, fetchOptions: r, key: s = "http", methods: o, name: i = "HTTP JSON-RPC", onFetchRequest: a, onFetchResponse: c, retryDelay: u, raw: d } = t;
  return ({ chain: f, retryCount: l, timeout: h }) => {
    const { batchSize: y = 1e3, wait: b = 0 } = typeof n == "object" ? n : {}, p = t.retryCount ?? l, m = h ?? t.timeout ?? 1e4, g = e, w = Nd(g, {
      fetchOptions: r,
      onRequest: a,
      onResponse: c,
      timeout: m
    });
    return Sd({
      key: s,
      methods: o,
      name: i,
      async request({ method: E, params: I }) {
        const B = { method: E, params: I }, { schedule: v } = Wi({
          id: g,
          wait: b,
          shouldSplitBatch(N) {
            return N.length > y;
          },
          fn: (N) => w.request({
            body: N
          }),
          sort: (N, O) => N.id - O.id
        }), A = async (N) => n ? v(N) : [
          await w.request({
            body: N
          })
        ], [{ error: P, result: C }] = await A(B);
        if (d)
          return { error: P, result: C };
        if (P)
          throw new Jr({
            body: B,
            error: P,
            url: g
          });
        return C;
      },
      retryCount: p,
      retryDelay: u,
      timeout: m,
      type: "http"
    }, {
      fetchOptions: r,
      url: g
    });
  };
}
function us(e, t) {
  if (!(e instanceof x))
    return !1;
  const n = e.walk((r) => r instanceof pr);
  return n instanceof pr ? !!(n.data?.errorName === "ResolverNotFound" || n.data?.errorName === "ResolverWildcardNotSupported" || n.data?.errorName === "ResolverNotContract" || n.data?.errorName === "ResolverError" || n.data?.errorName === "HttpError" || n.reason?.includes("Wildcard on non-extended resolvers is not supported") || t === "reverse" && n.reason === pi[50]) : !1;
}
function Yi(e) {
  if (e.length !== 66 || e.indexOf("[") !== 0 || e.indexOf("]") !== 65)
    return null;
  const t = `0x${e.slice(1, 65)}`;
  return ue(t) ? t : null;
}
function mn(e) {
  let t = new Uint8Array(32).fill(0);
  if (!e)
    return V(t);
  const n = e.split(".");
  for (let r = n.length - 1; r >= 0; r -= 1) {
    const s = Yi(n[r]), o = s ? $t(s) : G(We(n[r]), "bytes");
    t = G(we([t, o]), "bytes");
  }
  return V(t);
}
function Cd(e) {
  return `[${e.slice(2)}]`;
}
function Fd(e) {
  const t = new Uint8Array(32).fill(0);
  return e ? Yi(e) || G(We(e)) : V(t);
}
function Ln(e) {
  const t = e.replace(/^\.|\.$/gm, "");
  if (t.length === 0)
    return new Uint8Array(1);
  const n = new Uint8Array(We(t).byteLength + 2);
  let r = 0;
  const s = t.split(".");
  for (let o = 0; o < s.length; o++) {
    let i = We(s[o]);
    i.byteLength > 255 && (i = We(Cd(Fd(s[o])))), n[r] = i.length, n.set(i, r + 1), r += i.length + 1;
  }
  return n.byteLength !== r + 1 ? n.slice(0, r + 1) : n;
}
async function Rd(e, t) {
  const { blockNumber: n, blockTag: r, coinType: s, name: o, gatewayUrls: i, strict: a } = t, { chain: c } = e, u = (() => {
    if (t.universalResolverAddress)
      return t.universalResolverAddress;
    if (!c)
      throw new Error("client chain not configured. universalResolverAddress is required.");
    return Pt({
      blockNumber: n,
      chain: c,
      contract: "ensUniversalResolver"
    });
  })(), d = c?.ensTlds;
  if (d && !d.some((f) => o.endsWith(f)))
    return null;
  try {
    const f = pe({
      abi: eo,
      functionName: "addr",
      ...s != null ? { args: [mn(o), BigInt(s)] } : { args: [mn(o)] }
    }), l = {
      address: u,
      abi: Di,
      functionName: "resolve",
      args: [Ce(Ln(o)), f],
      blockNumber: n,
      blockTag: r
    }, h = R(e, Re, "readContract"), y = i ? await h({
      ...l,
      args: [...l.args, i]
    }) : await h(l);
    if (y[0] === "0x")
      return null;
    const b = rt({
      abi: eo,
      args: s != null ? [mn(o), BigInt(s)] : void 0,
      functionName: "addr",
      data: y[0]
    });
    return b === "0x" || Ze(b) === "0x00" ? null : b;
  } catch (f) {
    if (a)
      throw f;
    if (us(f, "resolve"))
      return null;
    throw f;
  }
}
class zd extends x {
  constructor({ data: t }) {
    super("Unable to extract image from metadata. The metadata may be malformed or invalid.", {
      metaMessages: [
        "- Metadata must be a JSON object with at least an `image`, `image_url` or `image_data` property.",
        "",
        `Provided data: ${JSON.stringify(t)}`
      ],
      name: "EnsAvatarInvalidMetadataError"
    });
  }
}
class Tt extends x {
  constructor({ reason: t }) {
    super(`ENS NFT avatar URI is invalid. ${t}`, {
      name: "EnsAvatarInvalidNftUriError"
    });
  }
}
class fs extends x {
  constructor({ uri: t }) {
    super(`Unable to resolve ENS avatar URI "${t}". The URI may be malformed, invalid, or does not respond with a valid image.`, { name: "EnsAvatarUriResolutionError" });
  }
}
class Md extends x {
  constructor({ namespace: t }) {
    super(`ENS NFT avatar namespace "${t}" is not supported. Must be "erc721" or "erc1155".`, { name: "EnsAvatarUnsupportedNamespaceError" });
  }
}
const Ld = /(?<protocol>https?:\/\/[^\/]*|ipfs:\/|ipns:\/|ar:\/)?(?<root>\/)?(?<subpath>ipfs\/|ipns\/)?(?<target>[\w\-.]+)(?<subtarget>\/.*)?/, Ud = /^(Qm[1-9A-HJ-NP-Za-km-z]{44,}|b[A-Za-z2-7]{58,}|B[A-Z2-7]{58,}|z[1-9A-HJ-NP-Za-km-z]{48,}|F[0-9A-F]{50,})(\/(?<target>[\w\-.]+))?(?<subtarget>\/.*)?$/, jd = /^data:([a-zA-Z\-/+]*);base64,([^"].*)/, _d = /^data:([a-zA-Z\-/+]*)?(;[a-zA-Z0-9].*?)?(,)/;
async function Hd(e) {
  try {
    const t = await fetch(e, { method: "HEAD" });
    return t.status === 200 ? t.headers.get("content-type")?.startsWith("image/") : !1;
  } catch (t) {
    return typeof t == "object" && typeof t.response < "u" || !globalThis.hasOwnProperty("Image") ? !1 : new Promise((n) => {
      const r = new Image();
      r.onload = () => {
        n(!0);
      }, r.onerror = () => {
        n(!1);
      }, r.src = e;
    });
  }
}
function so(e, t) {
  return e ? e.endsWith("/") ? e.slice(0, -1) : e : t;
}
function Ji({ uri: e, gatewayUrls: t }) {
  const n = jd.test(e);
  if (n)
    return { uri: e, isOnChain: !0, isEncoded: n };
  const r = so(t?.ipfs, "https://ipfs.io"), s = so(t?.arweave, "https://arweave.net"), o = e.match(Ld), { protocol: i, subpath: a, target: c, subtarget: u = "" } = o?.groups || {}, d = i === "ipns:/" || a === "ipns/", f = i === "ipfs:/" || a === "ipfs/" || Ud.test(e);
  if (e.startsWith("http") && !d && !f) {
    let h = e;
    return t?.arweave && (h = e.replace(/https:\/\/arweave.net/g, t?.arweave)), { uri: h, isOnChain: !1, isEncoded: !1 };
  }
  if ((d || f) && c)
    return {
      uri: `${r}/${d ? "ipns" : "ipfs"}/${c}${u}`,
      isOnChain: !1,
      isEncoded: !1
    };
  if (i === "ar:/" && c)
    return {
      uri: `${s}/${c}${u || ""}`,
      isOnChain: !1,
      isEncoded: !1
    };
  let l = e.replace(_d, "");
  if (l.startsWith("<svg") && (l = `data:image/svg+xml;base64,${btoa(l)}`), l.startsWith("data:") || l.startsWith("{"))
    return {
      uri: l,
      isOnChain: !0,
      isEncoded: !1
    };
  throw new fs({ uri: e });
}
function Xi(e) {
  if (typeof e != "object" || !("image" in e) && !("image_url" in e) && !("image_data" in e))
    throw new zd({ data: e });
  return e.image || e.image_url || e.image_data;
}
async function Dd({ gatewayUrls: e, uri: t }) {
  try {
    const n = await fetch(t).then((s) => s.json());
    return await ds({
      gatewayUrls: e,
      uri: Xi(n)
    });
  } catch {
    throw new fs({ uri: t });
  }
}
async function ds({ gatewayUrls: e, uri: t }) {
  const { uri: n, isOnChain: r } = Ji({ uri: t, gatewayUrls: e });
  if (r || await Hd(n))
    return n;
  throw new fs({ uri: t });
}
function Gd(e) {
  let t = e;
  t.startsWith("did:nft:") && (t = t.replace("did:nft:", "").replace(/_/g, "/"));
  const [n, r, s] = t.split("/"), [o, i] = n.split(":"), [a, c] = r.split(":");
  if (!o || o.toLowerCase() !== "eip155")
    throw new Tt({ reason: "Only EIP-155 supported" });
  if (!i)
    throw new Tt({ reason: "Chain ID not found" });
  if (!c)
    throw new Tt({
      reason: "Contract address not found"
    });
  if (!s)
    throw new Tt({ reason: "Token ID not found" });
  if (!a)
    throw new Tt({ reason: "ERC namespace not found" });
  return {
    chainID: Number.parseInt(i),
    namespace: a.toLowerCase(),
    contractAddress: c,
    tokenID: s
  };
}
async function qd(e, { nft: t }) {
  if (t.namespace === "erc721")
    return Re(e, {
      address: t.contractAddress,
      abi: [
        {
          name: "tokenURI",
          type: "function",
          stateMutability: "view",
          inputs: [{ name: "tokenId", type: "uint256" }],
          outputs: [{ name: "", type: "string" }]
        }
      ],
      functionName: "tokenURI",
      args: [BigInt(t.tokenID)]
    });
  if (t.namespace === "erc1155")
    return Re(e, {
      address: t.contractAddress,
      abi: [
        {
          name: "uri",
          type: "function",
          stateMutability: "view",
          inputs: [{ name: "_id", type: "uint256" }],
          outputs: [{ name: "", type: "string" }]
        }
      ],
      functionName: "uri",
      args: [BigInt(t.tokenID)]
    });
  throw new Md({ namespace: t.namespace });
}
async function Vd(e, { gatewayUrls: t, record: n }) {
  return /eip155:/i.test(n) ? Zd(e, { gatewayUrls: t, record: n }) : ds({ uri: n, gatewayUrls: t });
}
async function Zd(e, { gatewayUrls: t, record: n }) {
  const r = Gd(n), s = await qd(e, { nft: r }), { uri: o, isOnChain: i, isEncoded: a } = Ji({ uri: s, gatewayUrls: t });
  if (i && (o.includes("data:application/json;base64,") || o.startsWith("{"))) {
    const u = a ? (
      // if it is encoded, decode it
      atob(o.replace("data:application/json;base64,", ""))
    ) : (
      // if it isn't encoded assume it is a JSON string, but it could be anything (it will error if it is)
      o
    ), d = JSON.parse(u);
    return ds({ uri: Xi(d), gatewayUrls: t });
  }
  let c = r.tokenID;
  return r.namespace === "erc1155" && (c = c.replace("0x", "").padStart(64, "0")), Dd({
    gatewayUrls: t,
    uri: o.replace(/(?:0x)?{id}/, c)
  });
}
async function Qi(e, t) {
  const { blockNumber: n, blockTag: r, key: s, name: o, gatewayUrls: i, strict: a } = t, { chain: c } = e, u = (() => {
    if (t.universalResolverAddress)
      return t.universalResolverAddress;
    if (!c)
      throw new Error("client chain not configured. universalResolverAddress is required.");
    return Pt({
      blockNumber: n,
      chain: c,
      contract: "ensUniversalResolver"
    });
  })(), d = c?.ensTlds;
  if (d && !d.some((f) => o.endsWith(f)))
    return null;
  try {
    const f = {
      address: u,
      abi: Di,
      functionName: "resolve",
      args: [
        Ce(Ln(o)),
        pe({
          abi: Qs,
          functionName: "text",
          args: [mn(o), s]
        })
      ],
      blockNumber: n,
      blockTag: r
    }, l = R(e, Re, "readContract"), h = i ? await l({
      ...f,
      args: [...f.args, i]
    }) : await l(f);
    if (h[0] === "0x")
      return null;
    const y = rt({
      abi: Qs,
      functionName: "text",
      data: h[0]
    });
    return y === "" ? null : y;
  } catch (f) {
    if (a)
      throw f;
    if (us(f, "resolve"))
      return null;
    throw f;
  }
}
async function Wd(e, { blockNumber: t, blockTag: n, assetGatewayUrls: r, name: s, gatewayUrls: o, strict: i, universalResolverAddress: a }) {
  const c = await R(e, Qi, "getEnsText")({
    blockNumber: t,
    blockTag: n,
    key: "avatar",
    name: s,
    universalResolverAddress: a,
    gatewayUrls: o,
    strict: i
  });
  if (!c)
    return null;
  try {
    return await Vd(e, {
      record: c,
      gatewayUrls: r
    });
  } catch {
    return null;
  }
}
async function Kd(e, { address: t, blockNumber: n, blockTag: r, gatewayUrls: s, strict: o, universalResolverAddress: i }) {
  let a = i;
  if (!a) {
    if (!e.chain)
      throw new Error("client chain not configured. universalResolverAddress is required.");
    a = Pt({
      blockNumber: n,
      chain: e.chain,
      contract: "ensUniversalResolver"
    });
  }
  const c = `${t.toLowerCase().substring(2)}.addr.reverse`;
  try {
    const u = {
      address: a,
      abi: rd,
      functionName: "reverse",
      args: [Ce(Ln(c))],
      blockNumber: n,
      blockTag: r
    }, d = R(e, Re, "readContract"), [f, l] = s ? await d({
      ...u,
      args: [...u.args, s]
    }) : await d(u);
    return t.toLowerCase() !== l.toLowerCase() ? null : f;
  } catch (u) {
    if (o)
      throw u;
    if (us(u, "reverse"))
      return null;
    throw u;
  }
}
async function Yd(e, t) {
  const { blockNumber: n, blockTag: r, name: s } = t, { chain: o } = e, i = (() => {
    if (t.universalResolverAddress)
      return t.universalResolverAddress;
    if (!o)
      throw new Error("client chain not configured. universalResolverAddress is required.");
    return Pt({
      blockNumber: n,
      chain: o,
      contract: "ensUniversalResolver"
    });
  })(), a = o?.ensTlds;
  if (a && !a.some((u) => s.endsWith(u)))
    throw new Error(`${s} is not a valid ENS TLD (${a?.join(", ")}) for chain "${o.name}" (id: ${o.id}).`);
  const [c] = await R(e, Re, "readContract")({
    address: i,
    abi: [
      {
        inputs: [{ type: "bytes" }],
        name: "findResolver",
        outputs: [{ type: "address" }, { type: "bytes32" }],
        stateMutability: "view",
        type: "function"
      }
    ],
    functionName: "findResolver",
    args: [Ce(Ln(s))],
    blockNumber: n,
    blockTag: r
  });
  return c;
}
async function ea(e, t) {
  const { account: n = e.account, blockNumber: r, blockTag: s = "latest", blobs: o, data: i, gas: a, gasPrice: c, maxFeePerBlobGas: u, maxFeePerGas: d, maxPriorityFeePerGas: f, to: l, value: h, ...y } = t, b = n ? he(n) : void 0;
  try {
    nn(t);
    const m = (r ? F(r) : void 0) || s, g = e.chain?.formatters?.transactionRequest?.format, E = (g || Rn)({
      // Pick out extra data that might exist on the chain's transaction request type.
      ...Qr(y, { format: g }),
      from: b?.address,
      blobs: o,
      data: i,
      gas: a,
      gasPrice: c,
      maxFeePerBlobGas: u,
      maxFeePerGas: d,
      maxPriorityFeePerGas: f,
      to: l,
      value: h
    }), I = await e.request({
      method: "eth_createAccessList",
      params: [E, m]
    });
    return {
      accessList: I.accessList,
      gasUsed: BigInt(I.gasUsed)
    };
  } catch (p) {
    throw Vi(p, {
      ...t,
      account: b,
      chain: e.chain
    });
  }
}
async function Jd(e) {
  const t = Nn(e, {
    method: "eth_newBlockFilter"
  }), n = await e.request({
    method: "eth_newBlockFilter"
  });
  return { id: n, request: t(n), type: "block" };
}
async function ta(e, { address: t, args: n, event: r, events: s, fromBlock: o, strict: i, toBlock: a } = {}) {
  const c = s ?? (r ? [r] : void 0), u = Nn(e, {
    method: "eth_newFilter"
  });
  let d = [];
  c && (d = [c.flatMap((h) => Qt({
    abi: [h],
    eventName: h.name,
    args: n
  }))], r && (d = d[0]));
  const f = await e.request({
    method: "eth_newFilter",
    params: [
      {
        address: t,
        fromBlock: typeof o == "bigint" ? F(o) : o,
        toBlock: typeof a == "bigint" ? F(a) : a,
        ...d.length ? { topics: d } : {}
      }
    ]
  });
  return {
    abi: c,
    args: n,
    eventName: r ? r.name : void 0,
    fromBlock: o,
    id: f,
    request: u(f),
    strict: !!i,
    toBlock: a,
    type: "event"
  };
}
async function na(e) {
  const t = Nn(e, {
    method: "eth_newPendingTransactionFilter"
  }), n = await e.request({
    method: "eth_newPendingTransactionFilter"
  });
  return { id: n, request: t(n), type: "transaction" };
}
async function Xd(e) {
  const t = await e.request({
    method: "eth_blobBaseFee"
  });
  return BigInt(t);
}
async function Qd(e, { blockHash: t, blockNumber: n, blockTag: r = "latest" } = {}) {
  const s = n !== void 0 ? F(n) : void 0;
  let o;
  return t ? o = await e.request({
    method: "eth_getBlockTransactionCountByHash",
    params: [t]
  }, { dedupe: !0 }) : o = await e.request({
    method: "eth_getBlockTransactionCountByNumber",
    params: [s || r]
  }, { dedupe: !!s }), Oe(o);
}
async function oo(e, { address: t, blockNumber: n, blockTag: r = "latest" }) {
  const s = n !== void 0 ? F(n) : void 0, o = await e.request({
    method: "eth_getCode",
    params: [t, s || r]
  }, { dedupe: !!s });
  if (o !== "0x")
    return o;
}
function el(e) {
  return {
    baseFeePerGas: e.baseFeePerGas.map((t) => BigInt(t)),
    gasUsedRatio: e.gasUsedRatio,
    oldestBlock: BigInt(e.oldestBlock),
    reward: e.reward?.map((t) => t.map((n) => BigInt(n)))
  };
}
async function tl(e, { blockCount: t, blockNumber: n, blockTag: r = "latest", rewardPercentiles: s }) {
  const o = n ? F(n) : void 0, i = await e.request({
    method: "eth_feeHistory",
    params: [
      F(t),
      o || r,
      s
    ]
  }, { dedupe: !!o });
  return el(i);
}
async function nl(e, { filter: t }) {
  const n = t.strict ?? !1, s = (await t.request({
    method: "eth_getFilterLogs",
    params: [t.id]
  })).map((o) => Fe(o));
  return t.abi ? is({
    abi: t.abi,
    logs: s,
    strict: n
  }) : s;
}
class rl extends x {
  constructor({ callbackSelector: t, cause: n, data: r, extraData: s, sender: o, urls: i }) {
    super(n.shortMessage || "An error occurred while fetching for an offchain result.", {
      cause: n,
      metaMessages: [
        ...n.metaMessages || [],
        n.metaMessages?.length ? "" : [],
        "Offchain Gateway Call:",
        i && [
          "  Gateway URL(s):",
          ...i.map((a) => `    ${tn(a)}`)
        ],
        `  Sender: ${o}`,
        `  Data: ${r}`,
        `  Callback selector: ${t}`,
        `  Extra data: ${s}`
      ].flat(),
      name: "OffchainLookupError"
    });
  }
}
class sl extends x {
  constructor({ result: t, url: n }) {
    super("Offchain gateway response is malformed. Response data must be a hex value.", {
      metaMessages: [
        `Gateway URL: ${tn(n)}`,
        `Response: ${q(t)}`
      ],
      name: "OffchainLookupResponseMalformedError"
    });
  }
}
class ol extends x {
  constructor({ sender: t, to: n }) {
    super("Reverted sender address does not match target contract address (`to`).", {
      metaMessages: [
        `Contract address: ${n}`,
        `OffchainLookup sender address: ${t}`
      ],
      name: "OffchainLookupSenderMismatchError"
    });
  }
}
const il = "0x556f1830", ra = {
  name: "OffchainLookup",
  type: "error",
  inputs: [
    {
      name: "sender",
      type: "address"
    },
    {
      name: "urls",
      type: "string[]"
    },
    {
      name: "callData",
      type: "bytes"
    },
    {
      name: "callbackFunction",
      type: "bytes4"
    },
    {
      name: "extraData",
      type: "bytes"
    }
  ]
};
async function al(e, { blockNumber: t, blockTag: n, data: r, to: s }) {
  const { args: o } = mi({
    data: r,
    abi: [ra]
  }), [i, a, c, u, d] = o, { ccipRead: f } = e, l = f && typeof f?.request == "function" ? f.request : sa;
  try {
    if (!Ae(s, i))
      throw new ol({ sender: i, to: s });
    const h = await l({ data: c, sender: i, urls: a }), { data: y } = await rn(e, {
      blockNumber: t,
      blockTag: n,
      data: we([
        u,
        J([{ type: "bytes" }, { type: "bytes" }], [h, d])
      ]),
      to: s
    });
    return y;
  } catch (h) {
    throw new rl({
      callbackSelector: u,
      cause: h,
      data: r,
      extraData: d,
      sender: i,
      urls: a
    });
  }
}
async function sa({ data: e, sender: t, urls: n }) {
  let r = new Error("An unknown error occurred.");
  for (let s = 0; s < n.length; s++) {
    const o = n[s], i = o.includes("{data}") ? "GET" : "POST", a = i === "POST" ? { data: e, sender: t } : void 0, c = i === "POST" ? { "Content-Type": "application/json" } : {};
    try {
      const u = await fetch(o.replace("{sender}", t.toLowerCase()).replace("{data}", e), {
        body: JSON.stringify(a),
        headers: c,
        method: i
      });
      let d;
      if (u.headers.get("Content-Type")?.startsWith("application/json") ? d = (await u.json()).data : d = await u.text(), !u.ok) {
        r = new Ke({
          body: a,
          details: d?.error ? q(d.error) : u.statusText,
          headers: u.headers,
          status: u.status,
          url: o
        });
        continue;
      }
      if (!ue(d)) {
        r = new sl({
          result: d,
          url: o
        });
        continue;
      }
      return d;
    } catch (u) {
      r = new Ke({
        body: a,
        details: u.message,
        url: o
      });
    }
  }
  throw r;
}
const cl = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ccipRequest: sa,
  offchainLookup: al,
  offchainLookupAbiItem: ra,
  offchainLookupSignature: il
}, Symbol.toStringTag, { value: "Module" }));
function ul(e) {
  return {
    formatters: void 0,
    fees: void 0,
    serializers: void 0,
    ...e
  };
}
class fl extends x {
  constructor({ domain: t }) {
    super(`Invalid domain "${q(t)}".`, {
      metaMessages: ["Must be a valid EIP-712 domain."]
    });
  }
}
class dl extends x {
  constructor({ primaryType: t, types: n }) {
    super(`Invalid primary type \`${t}\` must be one of \`${JSON.stringify(Object.keys(n))}\`.`, {
      docsPath: "/api/glossary/Errors#typeddatainvalidprimarytypeerror",
      metaMessages: ["Check that the primary type is a key in `types`."]
    });
  }
}
class ll extends x {
  constructor({ type: t }) {
    super(`Struct type "${t}" is invalid.`, {
      metaMessages: ["Struct type must not be a Solidity type."],
      name: "InvalidStructTypeError"
    });
  }
}
function hl(e) {
  const { domain: t = {}, message: n, primaryType: r } = e, s = {
    EIP712Domain: gl({ domain: t }),
    ...e.types
  };
  yl({
    domain: t,
    message: n,
    primaryType: r,
    types: s
  });
  const o = ["0x1901"];
  return t && o.push(pl({
    domain: t,
    types: s
  })), r !== "EIP712Domain" && o.push(oa({
    data: n,
    primaryType: r,
    types: s
  })), G(we(o));
}
function pl({ domain: e, types: t }) {
  return oa({
    data: e,
    primaryType: "EIP712Domain",
    types: t
  });
}
function oa({ data: e, primaryType: t, types: n }) {
  const r = ia({
    data: e,
    primaryType: t,
    types: n
  });
  return G(r);
}
function ia({ data: e, primaryType: t, types: n }) {
  const r = [{ type: "bytes32" }], s = [bl({ primaryType: t, types: n })];
  for (const o of n[t]) {
    const [i, a] = ca({
      types: n,
      name: o.name,
      type: o.type,
      value: e[o.name]
    });
    r.push(i), s.push(a);
  }
  return J(r, s);
}
function bl({ primaryType: e, types: t }) {
  const n = Ce(ml({ primaryType: e, types: t }));
  return G(n);
}
function ml({ primaryType: e, types: t }) {
  let n = "";
  const r = aa({ primaryType: e, types: t });
  r.delete(e);
  const s = [e, ...Array.from(r).sort()];
  for (const o of s)
    n += `${o}(${t[o].map(({ name: i, type: a }) => `${a} ${i}`).join(",")})`;
  return n;
}
function aa({ primaryType: e, types: t }, n = /* @__PURE__ */ new Set()) {
  const s = e.match(/^\w*/u)?.[0];
  if (n.has(s) || t[s] === void 0)
    return n;
  n.add(s);
  for (const o of t[s])
    aa({ primaryType: o.type, types: t }, n);
  return n;
}
function ca({ types: e, name: t, type: n, value: r }) {
  if (e[n] !== void 0)
    return [
      { type: "bytes32" },
      G(ia({ data: r, primaryType: n, types: e }))
    ];
  if (n === "bytes")
    return r = `0x${(r.length % 2 ? "0" : "") + r.slice(2)}`, [{ type: "bytes32" }, G(r)];
  if (n === "string")
    return [{ type: "bytes32" }, G(Ce(r))];
  if (n.lastIndexOf("]") === n.length - 1) {
    const s = n.slice(0, n.lastIndexOf("[")), o = r.map((i) => ca({
      name: t,
      type: s,
      types: e,
      value: i
    }));
    return [
      { type: "bytes32" },
      G(J(o.map(([i]) => i), o.map(([, i]) => i)))
    ];
  }
  return [{ type: n }, r];
}
function yl(e) {
  const { domain: t, message: n, primaryType: r, types: s } = e, o = (i, a) => {
    for (const c of i) {
      const { name: u, type: d } = c, f = a[u], l = d.match(di);
      if (l && (typeof f == "number" || typeof f == "bigint")) {
        const [b, p, m] = l;
        F(f, {
          signed: p === "int",
          size: Number.parseInt(m) / 8
        });
      }
      if (d === "address" && typeof f == "string" && !de(f))
        throw new _e({ address: f });
      const h = d.match(zu);
      if (h) {
        const [b, p] = h;
        if (p && D(f) !== Number.parseInt(p))
          throw new Gc({
            expectedSize: Number.parseInt(p),
            givenSize: D(f)
          });
      }
      const y = s[d];
      y && (wl(d), o(y, f));
    }
  };
  if (s.EIP712Domain && t) {
    if (typeof t != "object")
      throw new fl({ domain: t });
    o(s.EIP712Domain, t);
  }
  if (r !== "EIP712Domain")
    if (s[r])
      o(s[r], n);
    else
      throw new dl({ primaryType: r, types: s });
}
function gl({ domain: e }) {
  return [
    typeof e?.name == "string" && { name: "name", type: "string" },
    e?.version && { name: "version", type: "string" },
    (typeof e?.chainId == "number" || typeof e?.chainId == "bigint") && {
      name: "chainId",
      type: "uint256"
    },
    e?.verifyingContract && {
      name: "verifyingContract",
      type: "address"
    },
    e?.salt && { name: "salt", type: "bytes32" }
  ].filter(Boolean);
}
function wl(e) {
  if (e === "address" || e === "bool" || e === "string" || e.startsWith("bytes") || e.startsWith("uint") || e.startsWith("int"))
    throw new ll({ type: e });
}
const xl = {
  "0x0": "reverted",
  "0x1": "success"
};
function vl(e) {
  const t = {
    ...e,
    blockNumber: e.blockNumber ? BigInt(e.blockNumber) : null,
    contractAddress: e.contractAddress ? e.contractAddress : null,
    cumulativeGasUsed: e.cumulativeGasUsed ? BigInt(e.cumulativeGasUsed) : null,
    effectiveGasPrice: e.effectiveGasPrice ? BigInt(e.effectiveGasPrice) : null,
    gasUsed: e.gasUsed ? BigInt(e.gasUsed) : null,
    logs: e.logs ? e.logs.map((n) => Fe(n)) : null,
    to: e.to ? e.to : null,
    transactionIndex: e.transactionIndex ? Oe(e.transactionIndex) : null,
    status: e.status ? xl[e.status] : null,
    type: e.type ? Si[e.type] || e.type : null
  };
  return e.blobGasPrice && (t.blobGasPrice = BigInt(e.blobGasPrice)), e.blobGasUsed && (t.blobGasUsed = BigInt(e.blobGasUsed)), t;
}
const El = `Ethereum Signed Message:
`;
function $l(e) {
  const t = typeof e == "string" ? Ct(e) : typeof e.raw == "string" ? e.raw : V(e.raw), n = Ct(`${El}${D(t)}`);
  return we([n, t]);
}
function ua(e, t) {
  return G($l(e), t);
}
const fa = "0x6492649264926492649264926492649264926492649264926492649264926492", Bl = "0x0000000000000000000000000000000000000000000000000000000000000000";
function Pl(e) {
  return fi(e, -32) === fa;
}
function Al(e) {
  const { address: t, data: n, signature: r, to: s = "hex" } = e, o = Jt([
    J([{ type: "address" }, { type: "bytes" }, { type: "bytes" }], [t, n, r]),
    fa
  ]);
  return s === "hex" ? o : fe(o);
}
class Il extends x {
  constructor({ value: t }) {
    super(`Number \`${t}\` is not a valid decimal number.`, {
      name: "InvalidDecimalNumberError"
    });
  }
}
function Sl(e, t) {
  if (!/^(-?)([0-9]*)\.?([0-9]*)$/.test(e))
    throw new Il({ value: e });
  let [n, r = "0"] = e.split(".");
  const s = n.startsWith("-");
  if (s && (n = n.slice(1)), r = r.replace(/(0+)$/, ""), t === 0)
    Math.round(+`.${r}`) === 1 && (n = `${BigInt(n) + 1n}`), r = "";
  else if (r.length > t) {
    const [o, i, a] = [
      r.slice(0, t - 1),
      r.slice(t - 1, t),
      r.slice(t)
    ], c = Math.round(+`${i}.${a}`);
    c > 9 ? r = `${BigInt(o) + BigInt(1)}0`.padStart(o.length + 1, "0") : r = `${o}${c}`, r.length > t && (r = r.slice(1), n = `${BigInt(n) + 1n}`), r = r.slice(0, t);
  } else
    r = r.padEnd(t, "0");
  return BigInt(`${s ? "-" : ""}${n}${r}`);
}
function da(e, t = "wei") {
  return Sl(e, gi[t]);
}
function kl(e) {
  return e.map((t) => ({
    ...t,
    value: BigInt(t.value)
  }));
}
function Tl(e) {
  return {
    ...e,
    balance: e.balance ? BigInt(e.balance) : void 0,
    nonce: e.nonce ? Oe(e.nonce) : void 0,
    storageProof: e.storageProof ? kl(e.storageProof) : void 0
  };
}
async function Nl(e, { address: t, blockNumber: n, blockTag: r, storageKeys: s }) {
  const o = r ?? "latest", i = n !== void 0 ? F(n) : void 0, a = await e.request({
    method: "eth_getProof",
    params: [t, s, i || o]
  });
  return Tl(a);
}
async function Ol(e, { address: t, blockNumber: n, blockTag: r = "latest", slot: s }) {
  const o = n !== void 0 ? F(n) : void 0;
  return await e.request({
    method: "eth_getStorageAt",
    params: [t, s, o || r]
  });
}
async function ls(e, { blockHash: t, blockNumber: n, blockTag: r, hash: s, index: o }) {
  const i = r || "latest", a = n !== void 0 ? F(n) : void 0;
  let c = null;
  if (s ? c = await e.request({
    method: "eth_getTransactionByHash",
    params: [s]
  }, { dedupe: !0 }) : t ? c = await e.request({
    method: "eth_getTransactionByBlockHashAndIndex",
    params: [t, F(o)]
  }, { dedupe: !0 }) : c = await e.request({
    method: "eth_getTransactionByBlockNumberAndIndex",
    params: [a || i, F(o)]
  }, { dedupe: !!a }), !c)
    throw new vi({
      blockHash: t,
      blockNumber: n,
      blockTag: i,
      hash: s,
      index: o
    });
  return (e.chain?.formatters?.transaction?.format || ki)(c);
}
async function Cl(e, { hash: t, transactionReceipt: n }) {
  const [r, s] = await Promise.all([
    R(e, on, "getBlockNumber")({}),
    t ? R(e, ls, "getTransaction")({ hash: t }) : void 0
  ]), o = n?.blockNumber || s?.blockNumber;
  return o ? r - o + 1n : 0n;
}
async function kr(e, { hash: t }) {
  const n = await e.request({
    method: "eth_getTransactionReceipt",
    params: [t]
  }, { dedupe: !0 });
  if (!n)
    throw new Ei({ hash: t });
  return (e.chain?.formatters?.transactionReceipt?.format || vl)(n);
}
async function Fl(e, t) {
  const { allowFailure: n = !0, batchSize: r, blockNumber: s, blockTag: o, multicallAddress: i, stateOverride: a } = t, c = t.contracts, u = r ?? (typeof e.batch?.multicall == "object" && e.batch.multicall.batchSize || 1024);
  let d = i;
  if (!d) {
    if (!e.chain)
      throw new Error("client chain not configured. multicallAddress is required.");
    d = Pt({
      blockNumber: s,
      chain: e.chain,
      contract: "multicall3"
    });
  }
  const f = [[]];
  let l = 0, h = 0;
  for (let p = 0; p < c.length; p++) {
    const { abi: m, address: g, args: w, functionName: E } = c[p];
    try {
      const I = pe({ abi: m, args: w, functionName: E });
      h += (I.length - 2) / 2, // Check if batching is enabled.
      u > 0 && // Check if the current size of the batch exceeds the size limit.
      h > u && // Check if the current chunk is not already empty.
      f[l].length > 0 && (l++, h = (I.length - 2) / 2, f[l] = []), f[l] = [
        ...f[l],
        {
          allowFailure: !0,
          callData: I,
          target: g
        }
      ];
    } catch (I) {
      const B = mt(I, {
        abi: m,
        address: g,
        args: w,
        docsPath: "/docs/contract/multicall",
        functionName: E
      });
      if (!n)
        throw B;
      f[l] = [
        ...f[l],
        {
          allowFailure: !0,
          callData: "0x",
          target: g
        }
      ];
    }
  }
  const y = await Promise.allSettled(f.map((p) => R(e, Re, "readContract")({
    abi: Br,
    address: d,
    args: [p],
    blockNumber: s,
    blockTag: o,
    functionName: "aggregate3",
    stateOverride: a
  }))), b = [];
  for (let p = 0; p < y.length; p++) {
    const m = y[p];
    if (m.status === "rejected") {
      if (!n)
        throw m.reason;
      for (let w = 0; w < f[p].length; w++)
        b.push({
          status: "failure",
          error: m.reason,
          result: void 0
        });
      continue;
    }
    const g = m.value;
    for (let w = 0; w < g.length; w++) {
      const { returnData: E, success: I } = g[w], { callData: B } = f[p][w], { abi: v, address: A, functionName: P, args: C } = c[b.length];
      try {
        if (B === "0x")
          throw new Kt();
        if (!I)
          throw new Cn({ data: E });
        const N = rt({
          abi: v,
          args: C,
          data: E,
          functionName: P
        });
        b.push(n ? { result: N, status: "success" } : N);
      } catch (N) {
        const O = mt(N, {
          abi: v,
          address: A,
          args: C,
          docsPath: "/docs/contract/multicall",
          functionName: P
        });
        if (!n)
          throw O;
        b.push({ error: O, result: void 0, status: "failure" });
      }
    }
  }
  if (b.length !== c.length)
    throw new x("multicall results mismatch");
  return b;
}
/*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) */
function Rl(e) {
  return e instanceof Uint8Array || ArrayBuffer.isView(e) && e.constructor.name === "Uint8Array";
}
function io(e) {
  if (!Number.isSafeInteger(e) || e < 0)
    throw new Error("positive integer expected, got " + e);
}
function Bn(e, ...t) {
  if (!Rl(e))
    throw new Error("Uint8Array expected");
  if (t.length > 0 && !t.includes(e.length))
    throw new Error("Uint8Array expected of length " + t + ", got length=" + e.length);
}
function ao(e, t = !0) {
  if (e.destroyed)
    throw new Error("Hash instance has been destroyed");
  if (t && e.finished)
    throw new Error("Hash#digest() has already been called");
}
function zl(e, t) {
  Bn(e);
  const n = t.outputLen;
  if (e.length < n)
    throw new Error("digestInto() expects output buffer of length at least " + n);
}
function Ml(e) {
  return new Uint32Array(e.buffer, e.byteOffset, Math.floor(e.byteLength / 4));
}
function la(...e) {
  for (let t = 0; t < e.length; t++)
    e[t].fill(0);
}
const Ll = new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68;
function Ul(e) {
  return e << 24 & 4278190080 | e << 8 & 16711680 | e >>> 8 & 65280 | e >>> 24 & 255;
}
function jl(e) {
  for (let t = 0; t < e.length; t++)
    e[t] = Ul(e[t]);
  return e;
}
const co = Ll ? (e) => e : jl;
function _l(e) {
  if (typeof e != "string")
    throw new Error("string expected");
  return new Uint8Array(new TextEncoder().encode(e));
}
function ha(e) {
  return typeof e == "string" && (e = _l(e)), Bn(e), e;
}
class Hl {
}
function Dl(e) {
  const t = (r) => e().update(ha(r)).digest(), n = e();
  return t.outputLen = n.outputLen, t.blockLen = n.blockLen, t.create = () => e(), t;
}
const Gl = "0.1.1";
function ql() {
  return Gl;
}
class j extends Error {
  constructor(t, n = {}) {
    const r = (() => {
      if (n.cause instanceof j) {
        if (n.cause.details)
          return n.cause.details;
        if (n.cause.shortMessage)
          return n.cause.shortMessage;
      }
      return n.cause?.message ? n.cause.message : n.details;
    })(), s = n.cause instanceof j && n.cause.docsPath || n.docsPath, i = `https://oxlib.sh${s ?? ""}`, a = [
      t || "An error occurred.",
      ...n.metaMessages ? ["", ...n.metaMessages] : [],
      ...r || s ? [
        "",
        r ? `Details: ${r}` : void 0,
        s ? `See: ${i}` : void 0
      ] : []
    ].filter((c) => typeof c == "string").join(`
`);
    super(a, n.cause ? { cause: n.cause } : void 0), Object.defineProperty(this, "details", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "docs", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "docsPath", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "shortMessage", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "cause", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "BaseError"
    }), Object.defineProperty(this, "version", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: `ox@${ql()}`
    }), this.cause = n.cause, this.details = r, this.docs = i, this.docsPath = s, this.shortMessage = t;
  }
  walk(t) {
    return pa(this, t);
  }
}
function pa(e, t) {
  return t?.(e) ? e : e && typeof e == "object" && "cause" in e && e.cause ? pa(e.cause, t) : t ? null : e;
}
const Vl = "#__bigint";
function Zl(e, t, n) {
  return JSON.stringify(e, (r, s) => typeof s == "bigint" ? s.toString() + Vl : s, n);
}
function Wl(e, t) {
  if (fo(e) > t)
    throw new s0({
      givenSize: fo(e),
      maxSize: t
    });
}
const $e = {
  zero: 48,
  nine: 57,
  A: 65,
  F: 70,
  a: 97,
  f: 102
};
function uo(e) {
  if (e >= $e.zero && e <= $e.nine)
    return e - $e.zero;
  if (e >= $e.A && e <= $e.F)
    return e - ($e.A - 10);
  if (e >= $e.a && e <= $e.f)
    return e - ($e.a - 10);
}
function Kl(e, t = {}) {
  const { dir: n, size: r = 32 } = t;
  if (r === 0)
    return e;
  if (e.length > r)
    throw new o0({
      size: e.length,
      targetSize: r,
      type: "Bytes"
    });
  const s = new Uint8Array(r);
  for (let o = 0; o < r; o++) {
    const i = n === "right";
    s[i ? o : r - o - 1] = e[i ? o : e.length - o - 1];
  }
  return s;
}
function hs(e, t) {
  if (ie(e) > t)
    throw new f0({
      givenSize: ie(e),
      maxSize: t
    });
}
function Yl(e, t) {
  if (typeof t == "number" && t > 0 && t > ie(e) - 1)
    throw new wa({
      offset: t,
      position: "start",
      size: ie(e)
    });
}
function Jl(e, t, n) {
  if (typeof t == "number" && typeof n == "number" && ie(e) !== n - t)
    throw new wa({
      offset: n,
      position: "end",
      size: ie(e)
    });
}
function ba(e, t = {}) {
  const { dir: n, size: r = 32 } = t;
  if (r === 0)
    return e;
  const s = e.replace("0x", "");
  if (s.length > r * 2)
    throw new d0({
      size: Math.ceil(s.length / 2),
      targetSize: r,
      type: "Hex"
    });
  return `0x${s[n === "right" ? "padEnd" : "padStart"](r * 2, "0")}`;
}
const Xl = /* @__PURE__ */ new TextEncoder();
function Ql(e) {
  return e instanceof Uint8Array ? e : typeof e == "string" ? t0(e) : e0(e);
}
function e0(e) {
  return e instanceof Uint8Array ? e : new Uint8Array(e);
}
function t0(e, t = {}) {
  const { size: n } = t;
  let r = e;
  n && (hs(e, n), r = tt(e, n));
  let s = r.slice(2);
  s.length % 2 && (s = `0${s}`);
  const o = s.length / 2, i = new Uint8Array(o);
  for (let a = 0, c = 0; a < o; a++) {
    const u = uo(s.charCodeAt(c++)), d = uo(s.charCodeAt(c++));
    if (u === void 0 || d === void 0)
      throw new j(`Invalid byte sequence ("${s[c - 2]}${s[c - 1]}" in "${s}").`);
    i[a] = u * 16 + d;
  }
  return i;
}
function n0(e, t = {}) {
  const { size: n } = t, r = Xl.encode(e);
  return typeof n == "number" ? (Wl(r, n), r0(r, n)) : r;
}
function r0(e, t) {
  return Kl(e, { dir: "right", size: t });
}
function fo(e) {
  return e.length;
}
let s0 = class extends j {
  constructor({ givenSize: t, maxSize: n }) {
    super(`Size cannot exceed \`${n}\` bytes. Given size: \`${t}\` bytes.`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Bytes.SizeOverflowError"
    });
  }
}, o0 = class extends j {
  constructor({ size: t, targetSize: n, type: r }) {
    super(`${r.charAt(0).toUpperCase()}${r.slice(1).toLowerCase()} size (\`${t}\`) exceeds padding size (\`${n}\`).`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Bytes.SizeExceedsPaddingSizeError"
    });
  }
};
const i0 = /* @__PURE__ */ new TextEncoder(), a0 = /* @__PURE__ */ Array.from({ length: 256 }, (e, t) => t.toString(16).padStart(2, "0"));
function c0(e, t = {}) {
  const { strict: n = !1 } = t;
  if (!e)
    throw new lo(e);
  if (typeof e != "string")
    throw new lo(e);
  if (n && !/^0x[0-9a-fA-F]*$/.test(e))
    throw new ho(e);
  if (!e.startsWith("0x"))
    throw new ho(e);
}
function xe(...e) {
  return `0x${e.reduce((t, n) => t + n.replace("0x", ""), "")}`;
}
function ma(e, t = {}) {
  const n = `0x${Number(e)}`;
  return typeof t.size == "number" ? (hs(n, t.size), et(n, t.size)) : n;
}
function ya(e, t = {}) {
  let n = "";
  for (let s = 0; s < e.length; s++)
    n += a0[e[s]];
  const r = `0x${n}`;
  return typeof t.size == "number" ? (hs(r, t.size), tt(r, t.size)) : r;
}
function Y(e, t = {}) {
  const { signed: n, size: r } = t, s = BigInt(e);
  let o;
  r ? n ? o = (1n << BigInt(r) * 8n - 1n) - 1n : o = 2n ** (BigInt(r) * 8n) - 1n : typeof e == "number" && (o = BigInt(Number.MAX_SAFE_INTEGER));
  const i = typeof o == "bigint" && n ? -o - 1n : 0;
  if (o && s > o || s < i) {
    const u = typeof e == "bigint" ? "n" : "";
    throw new ga({
      max: o ? `${o}${u}` : void 0,
      min: `${i}${u}`,
      signed: n,
      size: r,
      value: `${e}${u}`
    });
  }
  const c = `0x${(n && s < 0 ? (1n << BigInt(r * 8)) + BigInt(s) : s).toString(16)}`;
  return r ? et(c, r) : c;
}
function ps(e, t = {}) {
  return ya(i0.encode(e), t);
}
function et(e, t) {
  return ba(e, { dir: "left", size: t });
}
function tt(e, t) {
  return ba(e, { dir: "right", size: t });
}
function bs(e, t, n, r = {}) {
  const { strict: s } = r;
  Yl(e, t);
  const o = `0x${e.replace("0x", "").slice((t ?? 0) * 2, (n ?? e.length) * 2)}`;
  return s && Jl(o, t, n), o;
}
function ie(e) {
  return Math.ceil((e.length - 2) / 2);
}
function u0(e, t = {}) {
  const { strict: n = !1 } = t;
  try {
    return c0(e, { strict: n }), !0;
  } catch {
    return !1;
  }
}
class ga extends j {
  constructor({ max: t, min: n, signed: r, size: s, value: o }) {
    super(`Number \`${o}\` is not in safe${s ? ` ${s * 8}-bit` : ""}${r ? " signed" : " unsigned"} integer range ${t ? `(\`${n}\` to \`${t}\`)` : `(above \`${n}\`)`}`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Hex.IntegerOutOfRangeError"
    });
  }
}
class lo extends j {
  constructor(t) {
    super(`Value \`${typeof t == "object" ? Zl(t) : t}\` of type \`${typeof t}\` is an invalid hex type.`, {
      metaMessages: ['Hex types must be represented as `"0x${string}"`.']
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Hex.InvalidHexTypeError"
    });
  }
}
class ho extends j {
  constructor(t) {
    super(`Value \`${t}\` is an invalid hex value.`, {
      metaMessages: [
        'Hex values must start with `"0x"` and contain only hexadecimal characters (0-9, a-f, A-F).'
      ]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Hex.InvalidHexValueError"
    });
  }
}
class f0 extends j {
  constructor({ givenSize: t, maxSize: n }) {
    super(`Size cannot exceed \`${n}\` bytes. Given size: \`${t}\` bytes.`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Hex.SizeOverflowError"
    });
  }
}
class wa extends j {
  constructor({ offset: t, position: n, size: r }) {
    super(`Slice ${n === "start" ? "starting" : "ending"} at offset \`${t}\` is out-of-bounds (size: \`${r}\`).`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Hex.SliceOffsetOutOfBoundsError"
    });
  }
}
class d0 extends j {
  constructor({ size: t, targetSize: n, type: r }) {
    super(`${r.charAt(0).toUpperCase()}${r.slice(1).toLowerCase()} size (\`${t}\`) exceeds padding size (\`${n}\`).`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Hex.SizeExceedsPaddingSizeError"
    });
  }
}
function l0(e) {
  return {
    address: e.address,
    amount: Y(e.amount),
    index: Y(e.index),
    validatorIndex: Y(e.validatorIndex)
  };
}
function h0(e) {
  return {
    ...typeof e.baseFeePerGas == "bigint" && {
      baseFeePerGas: Y(e.baseFeePerGas)
    },
    ...typeof e.blobBaseFee == "bigint" && {
      blobBaseFee: Y(e.blobBaseFee)
    },
    ...typeof e.feeRecipient == "string" && {
      feeRecipient: e.feeRecipient
    },
    ...typeof e.gasLimit == "bigint" && {
      gasLimit: Y(e.gasLimit)
    },
    ...typeof e.number == "bigint" && {
      number: Y(e.number)
    },
    ...typeof e.prevRandao == "bigint" && {
      prevRandao: Y(e.prevRandao)
    },
    ...typeof e.time == "bigint" && {
      time: Y(e.time)
    },
    ...e.withdrawals && {
      withdrawals: e.withdrawals.map(l0)
    }
  };
}
async function Tr(e, t) {
  const { blockNumber: n, blockTag: r = "latest", blocks: s, returnFullTransactions: o, traceTransfers: i, validation: a } = t;
  try {
    const c = [];
    for (const l of s) {
      const h = l.blockOverrides ? h0(l.blockOverrides) : void 0, y = l.calls.map((p) => {
        const m = p, g = m.account ? he(m.account) : void 0, w = {
          ...m,
          data: m.abi ? pe(m) : m.data,
          from: m.from ?? g?.address
        };
        return nn(w), Rn(w);
      }), b = l.stateOverrides ? es(l.stateOverrides) : void 0;
      c.push({
        blockOverrides: h,
        calls: y,
        stateOverrides: b
      });
    }
    const d = (n ? F(n) : void 0) || r;
    return (await e.request({
      method: "eth_simulateV1",
      params: [
        { blockStateCalls: c, returnFullTransactions: o, traceTransfers: i, validation: a },
        d
      ]
    })).map((l, h) => ({
      ...Ti(l),
      calls: l.calls.map((y, b) => {
        const { abi: p, args: m, functionName: g, to: w } = s[h].calls[b], E = y.error?.data ?? y.returnData, I = BigInt(y.gasUsed), B = y.logs?.map((C) => Fe(C)), v = y.status === "0x1" ? "success" : "failure", A = p && v === "success" && E !== "0x" ? rt({
          abi: p,
          data: E,
          functionName: g
        }) : null, P = (() => {
          if (v === "success")
            return;
          let C;
          if (y.error?.data === "0x" ? C = new Kt() : y.error && (C = new Cn(y.error)), !!C)
            return mt(C, {
              abi: p ?? [],
              address: w,
              args: m,
              functionName: g ?? "<unknown>"
            });
        })();
        return {
          data: E,
          gasUsed: I,
          logs: B,
          status: v,
          ...v === "success" ? {
            result: A
          } : {
            error: P
          }
        };
      })
    }));
  } catch (c) {
    const u = c, d = Xr(u, {});
    throw d instanceof Fn ? u : d;
  }
}
const pn = /* @__PURE__ */ BigInt(2 ** 32 - 1), po = /* @__PURE__ */ BigInt(32);
function p0(e, t = !1) {
  return t ? { h: Number(e & pn), l: Number(e >> po & pn) } : { h: Number(e >> po & pn) | 0, l: Number(e & pn) | 0 };
}
function b0(e, t = !1) {
  const n = e.length;
  let r = new Uint32Array(n), s = new Uint32Array(n);
  for (let o = 0; o < n; o++) {
    const { h: i, l: a } = p0(e[o], t);
    [r[o], s[o]] = [i, a];
  }
  return [r, s];
}
const m0 = (e, t, n) => e << n | t >>> 32 - n, y0 = (e, t, n) => t << n | e >>> 32 - n, g0 = (e, t, n) => t << n - 32 | e >>> 64 - n, w0 = (e, t, n) => e << n - 32 | t >>> 64 - n, x0 = BigInt(0), Nt = BigInt(1), v0 = BigInt(2), E0 = BigInt(7), $0 = BigInt(256), B0 = BigInt(113), xa = [], va = [], Ea = [];
for (let e = 0, t = Nt, n = 1, r = 0; e < 24; e++) {
  [n, r] = [r, (2 * n + 3 * r) % 5], xa.push(2 * (5 * r + n)), va.push((e + 1) * (e + 2) / 2 % 64);
  let s = x0;
  for (let o = 0; o < 7; o++)
    t = (t << Nt ^ (t >> E0) * B0) % $0, t & v0 && (s ^= Nt << (Nt << /* @__PURE__ */ BigInt(o)) - Nt);
  Ea.push(s);
}
const $a = b0(Ea, !0), P0 = $a[0], A0 = $a[1], bo = (e, t, n) => n > 32 ? g0(e, t, n) : m0(e, t, n), mo = (e, t, n) => n > 32 ? w0(e, t, n) : y0(e, t, n);
function I0(e, t = 24) {
  const n = new Uint32Array(10);
  for (let r = 24 - t; r < 24; r++) {
    for (let i = 0; i < 10; i++)
      n[i] = e[i] ^ e[i + 10] ^ e[i + 20] ^ e[i + 30] ^ e[i + 40];
    for (let i = 0; i < 10; i += 2) {
      const a = (i + 8) % 10, c = (i + 2) % 10, u = n[c], d = n[c + 1], f = bo(u, d, 1) ^ n[a], l = mo(u, d, 1) ^ n[a + 1];
      for (let h = 0; h < 50; h += 10)
        e[i + h] ^= f, e[i + h + 1] ^= l;
    }
    let s = e[2], o = e[3];
    for (let i = 0; i < 24; i++) {
      const a = va[i], c = bo(s, o, a), u = mo(s, o, a), d = xa[i];
      s = e[d], o = e[d + 1], e[d] = c, e[d + 1] = u;
    }
    for (let i = 0; i < 50; i += 10) {
      for (let a = 0; a < 10; a++)
        n[a] = e[i + a];
      for (let a = 0; a < 10; a++)
        e[i + a] ^= ~n[(a + 2) % 10] & n[(a + 4) % 10];
    }
    e[0] ^= P0[r], e[1] ^= A0[r];
  }
  la(n);
}
class ms extends Hl {
  // NOTE: we accept arguments in bytes instead of bits here.
  constructor(t, n, r, s = !1, o = 24) {
    if (super(), this.pos = 0, this.posOut = 0, this.finished = !1, this.destroyed = !1, this.enableXOF = !1, this.blockLen = t, this.suffix = n, this.outputLen = r, this.enableXOF = s, this.rounds = o, io(r), !(0 < t && t < 200))
      throw new Error("only keccak-f1600 function is supported");
    this.state = new Uint8Array(200), this.state32 = Ml(this.state);
  }
  clone() {
    return this._cloneInto();
  }
  keccak() {
    co(this.state32), I0(this.state32, this.rounds), co(this.state32), this.posOut = 0, this.pos = 0;
  }
  update(t) {
    ao(this), t = ha(t), Bn(t);
    const { blockLen: n, state: r } = this, s = t.length;
    for (let o = 0; o < s; ) {
      const i = Math.min(n - this.pos, s - o);
      for (let a = 0; a < i; a++)
        r[this.pos++] ^= t[o++];
      this.pos === n && this.keccak();
    }
    return this;
  }
  finish() {
    if (this.finished)
      return;
    this.finished = !0;
    const { state: t, suffix: n, pos: r, blockLen: s } = this;
    t[r] ^= n, (n & 128) !== 0 && r === s - 1 && this.keccak(), t[s - 1] ^= 128, this.keccak();
  }
  writeInto(t) {
    ao(this, !1), Bn(t), this.finish();
    const n = this.state, { blockLen: r } = this;
    for (let s = 0, o = t.length; s < o; ) {
      this.posOut >= r && this.keccak();
      const i = Math.min(r - this.posOut, o - s);
      t.set(n.subarray(this.posOut, this.posOut + i), s), this.posOut += i, s += i;
    }
    return t;
  }
  xofInto(t) {
    if (!this.enableXOF)
      throw new Error("XOF is not possible for this instance");
    return this.writeInto(t);
  }
  xof(t) {
    return io(t), this.xofInto(new Uint8Array(t));
  }
  digestInto(t) {
    if (zl(t, this), this.finished)
      throw new Error("digest() was already called");
    return this.writeInto(t), this.destroy(), t;
  }
  digest() {
    return this.digestInto(new Uint8Array(this.outputLen));
  }
  destroy() {
    this.destroyed = !0, la(this.state);
  }
  _cloneInto(t) {
    const { blockLen: n, suffix: r, outputLen: s, rounds: o, enableXOF: i } = this;
    return t || (t = new ms(n, r, s, i, o)), t.state32.set(this.state32), t.pos = this.pos, t.posOut = this.posOut, t.finished = this.finished, t.rounds = o, t.suffix = r, t.outputLen = s, t.enableXOF = i, t.destroyed = this.destroyed, t;
  }
}
const S0 = (e, t, n) => Dl(() => new ms(t, e, n)), k0 = S0(1, 136, 256 / 8);
function Ba(e, t = {}) {
  const { as: n = typeof e == "string" ? "Hex" : "Bytes" } = t, r = k0(Ql(e));
  return n === "Bytes" ? r : ya(r);
}
class T0 extends Map {
  constructor(t) {
    super(), Object.defineProperty(this, "maxSize", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: void 0
    }), this.maxSize = t;
  }
  get(t) {
    const n = super.get(t);
    return super.has(t) && n !== void 0 && (this.delete(t), super.set(t, n)), n;
  }
  set(t, n) {
    if (super.set(t, n), this.maxSize && this.size > this.maxSize) {
      const r = this.keys().next().value;
      r && this.delete(r);
    }
    return this;
  }
}
const N0 = {
  checksum: /* @__PURE__ */ new T0(8192)
}, er = N0.checksum, O0 = /^0x[a-fA-F0-9]{40}$/;
function Un(e, t = {}) {
  const { strict: n = !0 } = t;
  if (!O0.test(e))
    throw new yo({
      address: e,
      cause: new F0()
    });
  if (n) {
    if (e.toLowerCase() === e)
      return;
    if (C0(e) !== e)
      throw new yo({
        address: e,
        cause: new R0()
      });
  }
}
function C0(e) {
  if (er.has(e))
    return er.get(e);
  Un(e, { strict: !1 });
  const t = e.substring(2).toLowerCase(), n = Ba(n0(t), { as: "Bytes" }), r = t.split("");
  for (let o = 0; o < 40; o += 2)
    n[o >> 1] >> 4 >= 8 && r[o] && (r[o] = r[o].toUpperCase()), (n[o >> 1] & 15) >= 8 && r[o + 1] && (r[o + 1] = r[o + 1].toUpperCase());
  const s = `0x${r.join("")}`;
  return er.set(e, s), s;
}
function Nr(e, t = {}) {
  const { strict: n = !0 } = t ?? {};
  try {
    return Un(e, { strict: n }), !0;
  } catch {
    return !1;
  }
}
class yo extends j {
  constructor({ address: t, cause: n }) {
    super(`Address "${t}" is invalid.`, {
      cause: n
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Address.InvalidAddressError"
    });
  }
}
class F0 extends j {
  constructor() {
    super("Address is not a 20 byte (40 hexadecimal character) value."), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Address.InvalidInputError"
    });
  }
}
class R0 extends j {
  constructor() {
    super("Address does not match its checksum counterpart."), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "Address.InvalidChecksumError"
    });
  }
}
function Or(e) {
  let t = !0, n = "", r = 0, s = "", o = !1;
  for (let i = 0; i < e.length; i++) {
    const a = e[i];
    if (["(", ")", ","].includes(a) && (t = !0), a === "(" && r++, a === ")" && r--, !!t) {
      if (r === 0) {
        if (a === " " && ["event", "function", "error", ""].includes(s))
          s = "";
        else if (s += a, a === ")") {
          o = !0;
          break;
        }
        continue;
      }
      if (a === " ") {
        e[i - 1] !== "," && n !== "," && n !== ",(" && (n = "", t = !1);
        continue;
      }
      s += a, n += a;
    }
  }
  if (!o)
    throw new j("Unable to normalize signature.");
  return s;
}
function Cr(e, t) {
  const n = typeof e, r = t.type;
  switch (r) {
    case "address":
      return Nr(e, { strict: !1 });
    case "bool":
      return n === "boolean";
    case "function":
      return n === "string";
    case "string":
      return n === "string";
    default:
      return r === "tuple" && "components" in t ? Object.values(t.components).every((s, o) => Cr(Object.values(e)[o], s)) : /^u?int(8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248|256)?$/.test(r) ? n === "number" || n === "bigint" : /^bytes([1-9]|1[0-9]|2[0-9]|3[0-2])?$/.test(r) ? n === "string" || e instanceof Uint8Array : /[a-z]+[1-9]{0,3}(\[[0-9]{0,}\])+$/.test(r) ? Array.isArray(e) && e.every((s) => Cr(s, {
        ...t,
        // Pop off `[]` or `[M]` from end of type
        type: r.replace(/(\[[0-9]{0,}\])$/, "")
      })) : !1;
  }
}
function Pa(e, t, n) {
  for (const r in e) {
    const s = e[r], o = t[r];
    if (s.type === "tuple" && o.type === "tuple" && "components" in s && "components" in o)
      return Pa(s.components, o.components, n[r]);
    const i = [s.type, o.type];
    if (i.includes("address") && i.includes("bytes20") ? !0 : i.includes("address") && i.includes("string") ? Nr(n[r], {
      strict: !1
    }) : i.includes("address") && i.includes("bytes") ? Nr(n[r], {
      strict: !1
    }) : !1)
      return i;
  }
}
function Aa(e, t = {}) {
  const { prepare: n = !0 } = t, r = Array.isArray(e) || typeof e == "string" ? Ts(e) : e;
  return {
    ...r,
    ...n ? { hash: ft(r) } : {}
  };
}
function z0(e, t, n) {
  const { args: r = [], prepare: s = !0 } = n ?? {}, o = u0(t, { strict: !1 }), i = e.filter((u) => o ? u.type === "function" || u.type === "error" ? Ia(u) === bs(t, 0, 4) : u.type === "event" ? ft(u) === t : !1 : "name" in u && u.name === t);
  if (i.length === 0)
    throw new Fr({ name: t });
  if (i.length === 1)
    return {
      ...i[0],
      ...s ? { hash: ft(i[0]) } : {}
    };
  let a;
  for (const u of i) {
    if (!("inputs" in u))
      continue;
    if (!r || r.length === 0) {
      if (!u.inputs || u.inputs.length === 0)
        return {
          ...u,
          ...s ? { hash: ft(u) } : {}
        };
      continue;
    }
    if (!u.inputs || u.inputs.length === 0 || u.inputs.length !== r.length)
      continue;
    if (r.every((f, l) => {
      const h = "inputs" in u && u.inputs[l];
      return h ? Cr(f, h) : !1;
    })) {
      if (a && "inputs" in a && a.inputs) {
        const f = Pa(u.inputs, a.inputs, r);
        if (f)
          throw new L0({
            abiItem: u,
            type: f[0]
          }, {
            abiItem: a,
            type: f[1]
          });
      }
      a = u;
    }
  }
  const c = (() => {
    if (a)
      return a;
    const [u, ...d] = i;
    return { ...u, overloads: d };
  })();
  if (!c)
    throw new Fr({ name: t });
  return {
    ...c,
    ...s ? { hash: ft(c) } : {}
  };
}
function Ia(e) {
  return bs(ft(e), 0, 4);
}
function M0(e) {
  const t = typeof e == "string" ? e : gn(e);
  return Or(t);
}
function ft(e) {
  return typeof e != "string" && "hash" in e && e.hash ? e.hash : Ba(ps(M0(e)));
}
class L0 extends j {
  constructor(t, n) {
    super("Found ambiguous types in overloaded ABI Items.", {
      metaMessages: [
        // TODO: abitype to add support for signature-formatted ABI items.
        `\`${t.type}\` in \`${Or(gn(t.abiItem))}\`, and`,
        `\`${n.type}\` in \`${Or(gn(n.abiItem))}\``,
        "",
        "These types encode differently and cannot be distinguished at runtime.",
        "Remove one of the ambiguous items in the ABI."
      ]
    }), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "AbiItem.AmbiguityError"
    });
  }
}
class Fr extends j {
  constructor({ name: t, data: n, type: r = "item" }) {
    const s = t ? ` with name "${t}"` : n ? ` with data "${n}"` : "";
    super(`ABI ${r}${s} not found.`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "AbiItem.NotFoundError"
    });
  }
}
const U0 = /^(.*)\[([0-9]*)\]$/, j0 = /^bytes([1-9]|1[0-9]|2[0-9]|3[0-2])?$/, Sa = /^(u?int)(8|16|24|32|40|48|56|64|72|80|88|96|104|112|120|128|136|144|152|160|168|176|184|192|200|208|216|224|232|240|248|256)?$/;
function _0({ checksumAddress: e, parameters: t, values: n }) {
  const r = [];
  for (let s = 0; s < t.length; s++)
    r.push(ys({
      checksumAddress: e,
      parameter: t[s],
      value: n[s]
    }));
  return r;
}
function ys({ checksumAddress: e = !1, parameter: t, value: n }) {
  const r = t, s = K0(r.type);
  if (s) {
    const [o, i] = s;
    return D0(n, {
      checksumAddress: e,
      length: o,
      parameter: {
        ...r,
        type: i
      }
    });
  }
  if (r.type === "tuple")
    return W0(n, {
      checksumAddress: e,
      parameter: r
    });
  if (r.type === "address")
    return H0(n, {
      checksum: e
    });
  if (r.type === "bool")
    return q0(n);
  if (r.type.startsWith("uint") || r.type.startsWith("int")) {
    const o = r.type.startsWith("int"), [, , i = "256"] = Sa.exec(r.type) ?? [];
    return V0(n, {
      signed: o,
      size: Number(i)
    });
  }
  if (r.type.startsWith("bytes"))
    return G0(n, { type: r.type });
  if (r.type === "string")
    return Z0(n);
  throw new Oa(r.type);
}
function gs(e) {
  let t = 0;
  for (let o = 0; o < e.length; o++) {
    const { dynamic: i, encoded: a } = e[o];
    i ? t += 32 : t += ie(a);
  }
  const n = [], r = [];
  let s = 0;
  for (let o = 0; o < e.length; o++) {
    const { dynamic: i, encoded: a } = e[o];
    i ? (n.push(Y(t + s, { size: 32 })), r.push(a), s += ie(a)) : n.push(a);
  }
  return xe(...n, ...r);
}
function H0(e, t) {
  const { checksum: n = !1 } = t;
  return Un(e, { strict: n }), {
    dynamic: !1,
    encoded: et(e.toLowerCase())
  };
}
function D0(e, t) {
  const { checksumAddress: n, length: r, parameter: s } = t, o = r === null;
  if (!Array.isArray(e))
    throw new J0(e);
  if (!o && e.length !== r)
    throw new Y0({
      expectedLength: r,
      givenLength: e.length,
      type: `${s.type}[${r}]`
    });
  let i = !1;
  const a = [];
  for (let c = 0; c < e.length; c++) {
    const u = ys({
      checksumAddress: n,
      parameter: s,
      value: e[c]
    });
    u.dynamic && (i = !0), a.push(u);
  }
  if (o || i) {
    const c = gs(a);
    if (o) {
      const u = Y(a.length, { size: 32 });
      return {
        dynamic: !0,
        encoded: a.length > 0 ? xe(u, c) : u
      };
    }
    if (i)
      return { dynamic: !0, encoded: c };
  }
  return {
    dynamic: !1,
    encoded: xe(...a.map(({ encoded: c }) => c))
  };
}
function G0(e, { type: t }) {
  const [, n] = t.split("bytes"), r = ie(e);
  if (!n) {
    let s = e;
    return r % 32 !== 0 && (s = tt(s, Math.ceil((e.length - 2) / 2 / 32) * 32)), {
      dynamic: !0,
      encoded: xe(et(Y(r, { size: 32 })), s)
    };
  }
  if (r !== Number.parseInt(n))
    throw new Ta({
      expectedSize: Number.parseInt(n),
      value: e
    });
  return { dynamic: !1, encoded: tt(e) };
}
function q0(e) {
  if (typeof e != "boolean")
    throw new j(`Invalid boolean value: "${e}" (type: ${typeof e}). Expected: \`true\` or \`false\`.`);
  return { dynamic: !1, encoded: et(ma(e)) };
}
function V0(e, { signed: t, size: n }) {
  if (typeof n == "number") {
    const r = 2n ** (BigInt(n) - (t ? 1n : 0n)) - 1n, s = t ? -r - 1n : 0n;
    if (e > r || e < s)
      throw new ga({
        max: r.toString(),
        min: s.toString(),
        signed: t,
        size: n / 8,
        value: e.toString()
      });
  }
  return {
    dynamic: !1,
    encoded: Y(e, {
      size: 32,
      signed: t
    })
  };
}
function Z0(e) {
  const t = ps(e), n = Math.ceil(ie(t) / 32), r = [];
  for (let s = 0; s < n; s++)
    r.push(tt(bs(t, s * 32, (s + 1) * 32)));
  return {
    dynamic: !0,
    encoded: xe(tt(Y(ie(t), { size: 32 })), ...r)
  };
}
function W0(e, t) {
  const { checksumAddress: n, parameter: r } = t;
  let s = !1;
  const o = [];
  for (let i = 0; i < r.components.length; i++) {
    const a = r.components[i], c = Array.isArray(e) ? i : a.name, u = ys({
      checksumAddress: n,
      parameter: a,
      value: e[c]
    });
    o.push(u), u.dynamic && (s = !0);
  }
  return {
    dynamic: s,
    encoded: s ? gs(o) : xe(...o.map(({ encoded: i }) => i))
  };
}
function K0(e) {
  const t = e.match(/^(.*)\[(\d+)?\]$/);
  return t ? (
    // Return `null` if the array is dynamic.
    [t[2] ? Number(t[2]) : null, t[1]]
  ) : void 0;
}
function ka(e, t, n) {
  const { checksumAddress: r = !1 } = {};
  if (e.length !== t.length)
    throw new Na({
      expectedLength: e.length,
      givenLength: t.length
    });
  const s = _0({
    checksumAddress: r,
    parameters: e,
    values: t
  }), o = gs(s);
  return o.length === 0 ? "0x" : o;
}
function Rr(e, t) {
  if (e.length !== t.length)
    throw new Na({
      expectedLength: e.length,
      givenLength: t.length
    });
  const n = [];
  for (let r = 0; r < e.length; r++) {
    const s = e[r], o = t[r];
    n.push(Rr.encode(s, o));
  }
  return xe(...n);
}
(function(e) {
  function t(n, r, s = !1) {
    if (n === "address") {
      const c = r;
      return Un(c), et(c.toLowerCase(), s ? 32 : 0);
    }
    if (n === "string")
      return ps(r);
    if (n === "bytes")
      return r;
    if (n === "bool")
      return et(ma(r), s ? 32 : 1);
    const o = n.match(Sa);
    if (o) {
      const [c, u, d = "256"] = o, f = Number.parseInt(d) / 8;
      return Y(r, {
        size: s ? 32 : f,
        signed: u === "int"
      });
    }
    const i = n.match(j0);
    if (i) {
      const [c, u] = i;
      if (Number.parseInt(u) !== (r.length - 2) / 2)
        throw new Ta({
          expectedSize: Number.parseInt(u),
          value: r
        });
      return tt(r, s ? 32 : 0);
    }
    const a = n.match(U0);
    if (a && Array.isArray(r)) {
      const [c, u] = a, d = [];
      for (let f = 0; f < r.length; f++)
        d.push(t(u, r[f], !0));
      return d.length === 0 ? "0x" : xe(...d);
    }
    throw new Oa(n);
  }
  e.encode = t;
})(Rr || (Rr = {}));
class Y0 extends j {
  constructor({ expectedLength: t, givenLength: n, type: r }) {
    super(`Array length mismatch for type \`${r}\`. Expected: \`${t}\`. Given: \`${n}\`.`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "AbiParameters.ArrayLengthMismatchError"
    });
  }
}
class Ta extends j {
  constructor({ expectedSize: t, value: n }) {
    super(`Size of bytes "${n}" (bytes${ie(n)}) does not match expected size (bytes${t}).`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "AbiParameters.BytesSizeMismatchError"
    });
  }
}
class Na extends j {
  constructor({ expectedLength: t, givenLength: n }) {
    super([
      "ABI encoding parameters/values length mismatch.",
      `Expected length (parameters): ${t}`,
      `Given length (values): ${n}`
    ].join(`
`)), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "AbiParameters.LengthMismatchError"
    });
  }
}
class J0 extends j {
  constructor(t) {
    super(`Value \`${t}\` is not a valid array.`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "AbiParameters.InvalidArrayError"
    });
  }
}
class Oa extends j {
  constructor(t) {
    super(`Type \`${t}\` is not a valid ABI Type.`), Object.defineProperty(this, "name", {
      enumerable: !0,
      configurable: !0,
      writable: !0,
      value: "AbiParameters.InvalidTypeError"
    });
  }
}
function X0(e, t) {
  const { bytecode: n, args: r } = t;
  return xe(n, e.inputs?.length && r?.length ? ka(e.inputs, r) : "0x");
}
function Q0(e) {
  return Aa(e);
}
function eh(e, ...t) {
  const { overloads: n } = e, r = n ? th([e, ...n], e.name, {
    args: t[0]
  }) : e, s = nh(r), o = t.length > 0 ? ka(r.inputs, t[0]) : void 0;
  return o ? xe(s, o) : s;
}
function at(e, t = {}) {
  return Aa(e, t);
}
function th(e, t, n) {
  const r = z0(e, t, n);
  if (r.type !== "function")
    throw new Fr({ name: t, type: "function" });
  return r;
}
function nh(e) {
  return Ia(e);
}
const rh = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", Q = "0x0000000000000000000000000000000000000000", sh = "0x6080604052348015600e575f80fd5b5061016d8061001c5f395ff3fe608060405234801561000f575f80fd5b5060043610610029575f3560e01c8063f8b2cb4f1461002d575b5f80fd5b610047600480360381019061004291906100db565b61005d565b604051610054919061011e565b60405180910390f35b5f8173ffffffffffffffffffffffffffffffffffffffff16319050919050565b5f80fd5b5f73ffffffffffffffffffffffffffffffffffffffff82169050919050565b5f6100aa82610081565b9050919050565b6100ba816100a0565b81146100c4575f80fd5b50565b5f813590506100d5816100b1565b92915050565b5f602082840312156100f0576100ef61007d565b5b5f6100fd848285016100c7565b91505092915050565b5f819050919050565b61011881610106565b82525050565b5f6020820190506101315f83018461010f565b9291505056fea26469706673582212203b9fe929fe995c7cf9887f0bdba8a36dd78e8b73f149b17d2d9ad7cd09d2dc6264736f6c634300081a0033";
async function oh(e, t) {
  const { blockNumber: n, blockTag: r, calls: s, stateOverrides: o, traceAssetChanges: i, traceTransfers: a, validation: c } = t, u = t.account ? he(t.account) : void 0;
  if (i && !u)
    throw new x("`account` is required when `traceAssetChanges` is true");
  const d = u ? X0(Q0("constructor(bytes, bytes)"), {
    bytecode: Gi,
    args: [
      sh,
      eh(at("function getBalance(address)"), [u.address])
    ]
  }) : void 0, f = i ? await Promise.all(t.calls.map(async (T) => {
    if (!T.data && !T.abi)
      return;
    const { accessList: L } = await ea(e, {
      account: u.address,
      ...T,
      data: T.abi ? pe(T) : T.data
    });
    return L.map(({ address: _, storageKeys: X }) => X.length > 0 ? _ : null);
  })).then((T) => T.flat().filter(Boolean)) : [], l = o?.map((T) => T.address === u?.address ? {
    ...T,
    nonce: 0
  } : T), h = await Tr(e, {
    blockNumber: n,
    blockTag: r,
    blocks: [
      ...i ? [
        // ETH pre balances
        {
          calls: [{ data: d }],
          stateOverrides: o
        },
        // Asset pre balances
        {
          calls: f.map((T, L) => ({
            abi: [
              at("function balanceOf(address) returns (uint256)")
            ],
            functionName: "balanceOf",
            args: [u.address],
            to: T,
            from: Q,
            nonce: L
          })),
          stateOverrides: [
            {
              address: Q,
              nonce: 0
            }
          ]
        }
      ] : [],
      {
        calls: [...s, {}].map((T, L) => ({
          ...T,
          from: u?.address,
          nonce: L
        })),
        stateOverrides: l
      },
      ...i ? [
        // ETH post balances
        {
          calls: [{ data: d }]
        },
        // Asset post balances
        {
          calls: f.map((T, L) => ({
            abi: [
              at("function balanceOf(address) returns (uint256)")
            ],
            functionName: "balanceOf",
            args: [u.address],
            to: T,
            from: Q,
            nonce: L
          })),
          stateOverrides: [
            {
              address: Q,
              nonce: 0
            }
          ]
        },
        // Decimals
        {
          calls: f.map((T, L) => ({
            to: T,
            abi: [
              at("function decimals() returns (uint256)")
            ],
            functionName: "decimals",
            from: Q,
            nonce: L
          })),
          stateOverrides: [
            {
              address: Q,
              nonce: 0
            }
          ]
        },
        // Token URI
        {
          calls: f.map((T, L) => ({
            to: T,
            abi: [
              at("function tokenURI(uint256) returns (string)")
            ],
            functionName: "tokenURI",
            args: [0n],
            from: Q,
            nonce: L
          })),
          stateOverrides: [
            {
              address: Q,
              nonce: 0
            }
          ]
        },
        // Symbols
        {
          calls: f.map((T, L) => ({
            to: T,
            abi: [at("function symbol() returns (string)")],
            functionName: "symbol",
            from: Q,
            nonce: L
          })),
          stateOverrides: [
            {
              address: Q,
              nonce: 0
            }
          ]
        }
      ] : []
    ],
    traceTransfers: a,
    validation: c
  }), y = i ? h[2] : h[0], [b, p, , m, g, w, E, I] = i ? h : [], { calls: B, ...v } = y, A = B.slice(0, -1) ?? [], P = b?.calls ?? [], C = p?.calls ?? [], N = [...P, ...C].map((T) => T.status === "success" ? ge(T.data) : null), O = m?.calls ?? [], U = g?.calls ?? [], $ = [...O, ...U].map((T) => T.status === "success" ? ge(T.data) : null), k = (w?.calls ?? []).map((T) => T.status === "success" ? T.result : null), S = (I?.calls ?? []).map((T) => T.status === "success" ? T.result : null), z = (E?.calls ?? []).map((T) => T.status === "success" ? T.result : null), M = [];
  for (const [T, L] of $.entries()) {
    const _ = N[T];
    if (typeof L != "bigint" || typeof _ != "bigint")
      continue;
    const X = k[T - 1], re = S[T - 1], K = z[T - 1], ve = T === 0 ? {
      address: rh,
      decimals: 18,
      symbol: "ETH"
    } : {
      address: f[T - 1],
      decimals: K || X ? Number(X ?? 1) : void 0,
      symbol: re ?? void 0
    };
    M.some((be) => be.token.address === ve.address) || M.push({
      token: ve,
      value: {
        pre: _,
        post: L,
        diff: L - _
      }
    });
  }
  return {
    assetChanges: M,
    block: v,
    results: A
  };
}
class Ca extends Gr {
  constructor(t, n) {
    super(), this.finished = !1, this.destroyed = !1, au(t);
    const r = Sn(n);
    if (this.iHash = t.create(), typeof this.iHash.update != "function")
      throw new Error("Expected instance of class which extends utils.Hash");
    this.blockLen = this.iHash.blockLen, this.outputLen = this.iHash.outputLen;
    const s = this.blockLen, o = new Uint8Array(s);
    o.set(r.length > s ? t.create().update(r).digest() : r);
    for (let i = 0; i < o.length; i++)
      o[i] ^= 54;
    this.iHash.update(o), this.oHash = t.create();
    for (let i = 0; i < o.length; i++)
      o[i] ^= 106;
    this.oHash.update(o), o.fill(0);
  }
  update(t) {
    return pt(this), this.iHash.update(t), this;
  }
  digestInto(t) {
    pt(this), Yt(t, this.outputLen), this.finished = !0, this.iHash.digestInto(t), this.oHash.update(t), this.oHash.digestInto(t), this.destroy();
  }
  digest() {
    const t = new Uint8Array(this.oHash.outputLen);
    return this.digestInto(t), t;
  }
  _cloneInto(t) {
    t || (t = Object.create(Object.getPrototypeOf(this), {}));
    const { oHash: n, iHash: r, finished: s, destroyed: o, blockLen: i, outputLen: a } = this;
    return t = t, t.finished = s, t.destroyed = o, t.blockLen = i, t.outputLen = a, t.oHash = n._cloneInto(t.oHash), t.iHash = r._cloneInto(t.iHash), t;
  }
  destroy() {
    this.destroyed = !0, this.oHash.destroy(), this.iHash.destroy();
  }
}
const Fa = (e, t, n) => new Ca(e, t).update(n).digest();
Fa.create = (e, t) => new Ca(e, t);
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const jn = /* @__PURE__ */ BigInt(0), _n = /* @__PURE__ */ BigInt(1), ih = /* @__PURE__ */ BigInt(2);
function nt(e) {
  return e instanceof Uint8Array || ArrayBuffer.isView(e) && e.constructor.name === "Uint8Array";
}
function an(e) {
  if (!nt(e))
    throw new Error("Uint8Array expected");
}
function yt(e, t) {
  if (typeof t != "boolean")
    throw new Error(e + " boolean expected, got " + t);
}
const ah = /* @__PURE__ */ Array.from({ length: 256 }, (e, t) => t.toString(16).padStart(2, "0"));
function gt(e) {
  an(e);
  let t = "";
  for (let n = 0; n < e.length; n++)
    t += ah[e[n]];
  return t;
}
function dt(e) {
  const t = e.toString(16);
  return t.length & 1 ? "0" + t : t;
}
function ws(e) {
  if (typeof e != "string")
    throw new Error("hex string expected, got " + typeof e);
  return e === "" ? jn : BigInt("0x" + e);
}
const Be = { _0: 48, _9: 57, A: 65, F: 70, a: 97, f: 102 };
function go(e) {
  if (e >= Be._0 && e <= Be._9)
    return e - Be._0;
  if (e >= Be.A && e <= Be.F)
    return e - (Be.A - 10);
  if (e >= Be.a && e <= Be.f)
    return e - (Be.a - 10);
}
function wt(e) {
  if (typeof e != "string")
    throw new Error("hex string expected, got " + typeof e);
  const t = e.length, n = t / 2;
  if (t % 2)
    throw new Error("hex string expected, got unpadded hex of length " + t);
  const r = new Uint8Array(n);
  for (let s = 0, o = 0; s < n; s++, o += 2) {
    const i = go(e.charCodeAt(o)), a = go(e.charCodeAt(o + 1));
    if (i === void 0 || a === void 0) {
      const c = e[o] + e[o + 1];
      throw new Error('hex string expected, got non-hex character "' + c + '" at index ' + o);
    }
    r[s] = i * 16 + a;
  }
  return r;
}
function Ye(e) {
  return ws(gt(e));
}
function xs(e) {
  return an(e), ws(gt(Uint8Array.from(e).reverse()));
}
function xt(e, t) {
  return wt(e.toString(16).padStart(t * 2, "0"));
}
function vs(e, t) {
  return xt(e, t).reverse();
}
function ch(e) {
  return wt(dt(e));
}
function ae(e, t, n) {
  let r;
  if (typeof t == "string")
    try {
      r = wt(t);
    } catch (o) {
      throw new Error(e + " must be hex string or Uint8Array, cause: " + o);
    }
  else if (nt(t))
    r = Uint8Array.from(t);
  else
    throw new Error(e + " must be hex string or Uint8Array");
  const s = r.length;
  if (typeof n == "number" && s !== n)
    throw new Error(e + " of length " + n + " expected, got " + s);
  return r;
}
function Wt(...e) {
  let t = 0;
  for (let r = 0; r < e.length; r++) {
    const s = e[r];
    an(s), t += s.length;
  }
  const n = new Uint8Array(t);
  for (let r = 0, s = 0; r < e.length; r++) {
    const o = e[r];
    n.set(o, s), s += o.length;
  }
  return n;
}
function uh(e, t) {
  if (e.length !== t.length)
    return !1;
  let n = 0;
  for (let r = 0; r < e.length; r++)
    n |= e[r] ^ t[r];
  return n === 0;
}
function fh(e) {
  if (typeof e != "string")
    throw new Error("string expected");
  return new Uint8Array(new TextEncoder().encode(e));
}
const tr = (e) => typeof e == "bigint" && jn <= e;
function Hn(e, t, n) {
  return tr(e) && tr(t) && tr(n) && t <= e && e < n;
}
function Je(e, t, n, r) {
  if (!Hn(t, n, r))
    throw new Error("expected valid " + e + ": " + n + " <= n < " + r + ", got " + t);
}
function Ra(e) {
  let t;
  for (t = 0; e > jn; e >>= _n, t += 1)
    ;
  return t;
}
function dh(e, t) {
  return e >> BigInt(t) & _n;
}
function lh(e, t, n) {
  return e | (n ? _n : jn) << BigInt(t);
}
const Es = (e) => (ih << BigInt(e - 1)) - _n, nr = (e) => new Uint8Array(e), wo = (e) => Uint8Array.from(e);
function za(e, t, n) {
  if (typeof e != "number" || e < 2)
    throw new Error("hashLen must be a number");
  if (typeof t != "number" || t < 2)
    throw new Error("qByteLen must be a number");
  if (typeof n != "function")
    throw new Error("hmacFn must be a function");
  let r = nr(e), s = nr(e), o = 0;
  const i = () => {
    r.fill(1), s.fill(0), o = 0;
  }, a = (...f) => n(s, r, ...f), c = (f = nr()) => {
    s = a(wo([0]), f), r = a(), f.length !== 0 && (s = a(wo([1]), f), r = a());
  }, u = () => {
    if (o++ >= 1e3)
      throw new Error("drbg: tried 1000 values");
    let f = 0;
    const l = [];
    for (; f < t; ) {
      r = a();
      const h = r.slice();
      l.push(h), f += r.length;
    }
    return Wt(...l);
  };
  return (f, l) => {
    i(), c(f);
    let h;
    for (; !(h = l(u())); )
      c();
    return i(), h;
  };
}
const hh = {
  bigint: (e) => typeof e == "bigint",
  function: (e) => typeof e == "function",
  boolean: (e) => typeof e == "boolean",
  string: (e) => typeof e == "string",
  stringOrUint8Array: (e) => typeof e == "string" || nt(e),
  isSafeInteger: (e) => Number.isSafeInteger(e),
  array: (e) => Array.isArray(e),
  field: (e, t) => t.Fp.isValid(e),
  hash: (e) => typeof e == "function" && Number.isSafeInteger(e.outputLen)
};
function cn(e, t, n = {}) {
  const r = (s, o, i) => {
    const a = hh[o];
    if (typeof a != "function")
      throw new Error("invalid validator function");
    const c = e[s];
    if (!(i && c === void 0) && !a(c, e))
      throw new Error("param " + String(s) + " is invalid. Expected " + o + ", got " + c);
  };
  for (const [s, o] of Object.entries(t))
    r(s, o, !1);
  for (const [s, o] of Object.entries(n))
    r(s, o, !0);
  return e;
}
const ph = () => {
  throw new Error("not implemented");
};
function zr(e) {
  const t = /* @__PURE__ */ new WeakMap();
  return (n, ...r) => {
    const s = t.get(n);
    if (s !== void 0)
      return s;
    const o = e(n, ...r);
    return t.set(n, o), o;
  };
}
const bh = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  aInRange: Je,
  abool: yt,
  abytes: an,
  bitGet: dh,
  bitLen: Ra,
  bitMask: Es,
  bitSet: lh,
  bytesToHex: gt,
  bytesToNumberBE: Ye,
  bytesToNumberLE: xs,
  concatBytes: Wt,
  createHmacDrbg: za,
  ensureBytes: ae,
  equalBytes: uh,
  hexToBytes: wt,
  hexToNumber: ws,
  inRange: Hn,
  isBytes: nt,
  memoized: zr,
  notImplemented: ph,
  numberToBytesBE: xt,
  numberToBytesLE: vs,
  numberToHexUnpadded: dt,
  numberToVarBytesBE: ch,
  utf8ToBytes: fh,
  validateObject: cn
}, Symbol.toStringTag, { value: "Module" }));
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const W = BigInt(0), H = BigInt(1), qe = /* @__PURE__ */ BigInt(2), mh = /* @__PURE__ */ BigInt(3), Mr = /* @__PURE__ */ BigInt(4), xo = /* @__PURE__ */ BigInt(5), vo = /* @__PURE__ */ BigInt(8);
function ee(e, t) {
  const n = e % t;
  return n >= W ? n : t + n;
}
function yh(e, t, n) {
  if (t < W)
    throw new Error("invalid exponent, negatives unsupported");
  if (n <= W)
    throw new Error("invalid modulus");
  if (n === H)
    return W;
  let r = H;
  for (; t > W; )
    t & H && (r = r * e % n), e = e * e % n, t >>= H;
  return r;
}
function oe(e, t, n) {
  let r = e;
  for (; t-- > W; )
    r *= r, r %= n;
  return r;
}
function Lr(e, t) {
  if (e === W)
    throw new Error("invert: expected non-zero number");
  if (t <= W)
    throw new Error("invert: expected positive modulus, got " + t);
  let n = ee(e, t), r = t, s = W, o = H;
  for (; n !== W; ) {
    const a = r / n, c = r % n, u = s - o * a;
    r = n, n = c, s = o, o = u;
  }
  if (r !== H)
    throw new Error("invert: does not exist");
  return ee(s, t);
}
function gh(e) {
  const t = (e - H) / qe;
  let n, r, s;
  for (n = e - H, r = 0; n % qe === W; n /= qe, r++)
    ;
  for (s = qe; s < e && yh(s, t, e) !== e - H; s++)
    if (s > 1e3)
      throw new Error("Cannot find square root: likely non-prime P");
  if (r === 1) {
    const i = (e + H) / Mr;
    return function(c, u) {
      const d = c.pow(u, i);
      if (!c.eql(c.sqr(d), u))
        throw new Error("Cannot find square root");
      return d;
    };
  }
  const o = (n + H) / qe;
  return function(a, c) {
    if (a.pow(c, t) === a.neg(a.ONE))
      throw new Error("Cannot find square root");
    let u = r, d = a.pow(a.mul(a.ONE, s), n), f = a.pow(c, o), l = a.pow(c, n);
    for (; !a.eql(l, a.ONE); ) {
      if (a.eql(l, a.ZERO))
        return a.ZERO;
      let h = 1;
      for (let b = a.sqr(l); h < u && !a.eql(b, a.ONE); h++)
        b = a.sqr(b);
      const y = a.pow(d, H << BigInt(u - h - 1));
      d = a.sqr(y), f = a.mul(f, y), l = a.mul(l, d), u = h;
    }
    return f;
  };
}
function wh(e) {
  if (e % Mr === mh) {
    const t = (e + H) / Mr;
    return function(r, s) {
      const o = r.pow(s, t);
      if (!r.eql(r.sqr(o), s))
        throw new Error("Cannot find square root");
      return o;
    };
  }
  if (e % vo === xo) {
    const t = (e - xo) / vo;
    return function(r, s) {
      const o = r.mul(s, qe), i = r.pow(o, t), a = r.mul(s, i), c = r.mul(r.mul(a, qe), i), u = r.mul(a, r.sub(c, r.ONE));
      if (!r.eql(r.sqr(u), s))
        throw new Error("Cannot find square root");
      return u;
    };
  }
  return gh(e);
}
const xh = [
  "create",
  "isValid",
  "is0",
  "neg",
  "inv",
  "sqrt",
  "sqr",
  "eql",
  "add",
  "sub",
  "mul",
  "pow",
  "div",
  "addN",
  "subN",
  "mulN",
  "sqrN"
];
function vh(e) {
  const t = {
    ORDER: "bigint",
    MASK: "bigint",
    BYTES: "isSafeInteger",
    BITS: "isSafeInteger"
  }, n = xh.reduce((r, s) => (r[s] = "function", r), t);
  return cn(e, n);
}
function Eh(e, t, n) {
  if (n < W)
    throw new Error("invalid exponent, negatives unsupported");
  if (n === W)
    return e.ONE;
  if (n === H)
    return t;
  let r = e.ONE, s = t;
  for (; n > W; )
    n & H && (r = e.mul(r, s)), s = e.sqr(s), n >>= H;
  return r;
}
function $h(e, t) {
  const n = new Array(t.length), r = t.reduce((o, i, a) => e.is0(i) ? o : (n[a] = o, e.mul(o, i)), e.ONE), s = e.inv(r);
  return t.reduceRight((o, i, a) => e.is0(i) ? o : (n[a] = e.mul(o, n[a]), e.mul(o, i)), s), n;
}
function Ma(e, t) {
  const n = t !== void 0 ? t : e.toString(2).length, r = Math.ceil(n / 8);
  return { nBitLength: n, nByteLength: r };
}
function La(e, t, n = !1, r = {}) {
  if (e <= W)
    throw new Error("invalid field: expected ORDER > 0, got " + e);
  const { nBitLength: s, nByteLength: o } = Ma(e, t);
  if (o > 2048)
    throw new Error("invalid field: expected ORDER of <= 2048 bytes");
  let i;
  const a = Object.freeze({
    ORDER: e,
    isLE: n,
    BITS: s,
    BYTES: o,
    MASK: Es(s),
    ZERO: W,
    ONE: H,
    create: (c) => ee(c, e),
    isValid: (c) => {
      if (typeof c != "bigint")
        throw new Error("invalid field element: expected bigint, got " + typeof c);
      return W <= c && c < e;
    },
    is0: (c) => c === W,
    isOdd: (c) => (c & H) === H,
    neg: (c) => ee(-c, e),
    eql: (c, u) => c === u,
    sqr: (c) => ee(c * c, e),
    add: (c, u) => ee(c + u, e),
    sub: (c, u) => ee(c - u, e),
    mul: (c, u) => ee(c * u, e),
    pow: (c, u) => Eh(a, c, u),
    div: (c, u) => ee(c * Lr(u, e), e),
    // Same as above, but doesn't normalize
    sqrN: (c) => c * c,
    addN: (c, u) => c + u,
    subN: (c, u) => c - u,
    mulN: (c, u) => c * u,
    inv: (c) => Lr(c, e),
    sqrt: r.sqrt || ((c) => (i || (i = wh(e)), i(a, c))),
    invertBatch: (c) => $h(a, c),
    // TODO: do we really need constant cmov?
    // We don't have const-time bigints anyway, so probably will be not very useful
    cmov: (c, u, d) => d ? u : c,
    toBytes: (c) => n ? vs(c, o) : xt(c, o),
    fromBytes: (c) => {
      if (c.length !== o)
        throw new Error("Field.fromBytes: expected " + o + " bytes, got " + c.length);
      return n ? xs(c) : Ye(c);
    }
  });
  return Object.freeze(a);
}
function Ua(e) {
  if (typeof e != "bigint")
    throw new Error("field order must be bigint");
  const t = e.toString(2).length;
  return Math.ceil(t / 8);
}
function ja(e) {
  const t = Ua(e);
  return t + Math.ceil(t / 2);
}
function Bh(e, t, n = !1) {
  const r = e.length, s = Ua(t), o = ja(t);
  if (r < 16 || r < o || r > 1024)
    throw new Error("expected " + o + "-1024 bytes of input, got " + r);
  const i = n ? xs(e) : Ye(e), a = ee(i, t - H) + H;
  return n ? vs(a, s) : xt(a, s);
}
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const Eo = BigInt(0), bn = BigInt(1);
function rr(e, t) {
  const n = t.negate();
  return e ? n : t;
}
function _a(e, t) {
  if (!Number.isSafeInteger(e) || e <= 0 || e > t)
    throw new Error("invalid window size, expected [1.." + t + "], got W=" + e);
}
function sr(e, t) {
  _a(e, t);
  const n = Math.ceil(t / e) + 1, r = 2 ** (e - 1);
  return { windows: n, windowSize: r };
}
function Ph(e, t) {
  if (!Array.isArray(e))
    throw new Error("array expected");
  e.forEach((n, r) => {
    if (!(n instanceof t))
      throw new Error("invalid point at index " + r);
  });
}
function Ah(e, t) {
  if (!Array.isArray(e))
    throw new Error("array of scalars expected");
  e.forEach((n, r) => {
    if (!t.isValid(n))
      throw new Error("invalid scalar at index " + r);
  });
}
const or = /* @__PURE__ */ new WeakMap(), Ha = /* @__PURE__ */ new WeakMap();
function ir(e) {
  return Ha.get(e) || 1;
}
function Ih(e, t) {
  return {
    constTimeNegate: rr,
    hasPrecomputes(n) {
      return ir(n) !== 1;
    },
    // non-const time multiplication ladder
    unsafeLadder(n, r, s = e.ZERO) {
      let o = n;
      for (; r > Eo; )
        r & bn && (s = s.add(o)), o = o.double(), r >>= bn;
      return s;
    },
    /**
     * Creates a wNAF precomputation window. Used for caching.
     * Default window size is set by `utils.precompute()` and is equal to 8.
     * Number of precomputed points depends on the curve size:
     * 2^(𝑊−1) * (Math.ceil(𝑛 / 𝑊) + 1), where:
     * - 𝑊 is the window size
     * - 𝑛 is the bitlength of the curve order.
     * For a 256-bit curve and window size 8, the number of precomputed points is 128 * 33 = 4224.
     * @param elm Point instance
     * @param W window size
     * @returns precomputed point tables flattened to a single array
     */
    precomputeWindow(n, r) {
      const { windows: s, windowSize: o } = sr(r, t), i = [];
      let a = n, c = a;
      for (let u = 0; u < s; u++) {
        c = a, i.push(c);
        for (let d = 1; d < o; d++)
          c = c.add(a), i.push(c);
        a = c.double();
      }
      return i;
    },
    /**
     * Implements ec multiplication using precomputed tables and w-ary non-adjacent form.
     * @param W window size
     * @param precomputes precomputed tables
     * @param n scalar (we don't check here, but should be less than curve order)
     * @returns real and fake (for const-time) points
     */
    wNAF(n, r, s) {
      const { windows: o, windowSize: i } = sr(n, t);
      let a = e.ZERO, c = e.BASE;
      const u = BigInt(2 ** n - 1), d = 2 ** n, f = BigInt(n);
      for (let l = 0; l < o; l++) {
        const h = l * i;
        let y = Number(s & u);
        s >>= f, y > i && (y -= d, s += bn);
        const b = h, p = h + Math.abs(y) - 1, m = l % 2 !== 0, g = y < 0;
        y === 0 ? c = c.add(rr(m, r[b])) : a = a.add(rr(g, r[p]));
      }
      return { p: a, f: c };
    },
    /**
     * Implements ec unsafe (non const-time) multiplication using precomputed tables and w-ary non-adjacent form.
     * @param W window size
     * @param precomputes precomputed tables
     * @param n scalar (we don't check here, but should be less than curve order)
     * @param acc accumulator point to add result of multiplication
     * @returns point
     */
    wNAFUnsafe(n, r, s, o = e.ZERO) {
      const { windows: i, windowSize: a } = sr(n, t), c = BigInt(2 ** n - 1), u = 2 ** n, d = BigInt(n);
      for (let f = 0; f < i; f++) {
        const l = f * a;
        if (s === Eo)
          break;
        let h = Number(s & c);
        if (s >>= d, h > a && (h -= u, s += bn), h === 0)
          continue;
        let y = r[l + Math.abs(h) - 1];
        h < 0 && (y = y.negate()), o = o.add(y);
      }
      return o;
    },
    getPrecomputes(n, r, s) {
      let o = or.get(r);
      return o || (o = this.precomputeWindow(r, n), n !== 1 && or.set(r, s(o))), o;
    },
    wNAFCached(n, r, s) {
      const o = ir(n);
      return this.wNAF(o, this.getPrecomputes(o, n, s), r);
    },
    wNAFCachedUnsafe(n, r, s, o) {
      const i = ir(n);
      return i === 1 ? this.unsafeLadder(n, r, o) : this.wNAFUnsafe(i, this.getPrecomputes(i, n, s), r, o);
    },
    // We calculate precomputes for elliptic curve point multiplication
    // using windowed method. This specifies window size and
    // stores precomputed values. Usually only base point would be precomputed.
    setWindowSize(n, r) {
      _a(r, t), Ha.set(n, r), or.delete(n);
    }
  };
}
function Sh(e, t, n, r) {
  if (Ph(n, e), Ah(r, t), n.length !== r.length)
    throw new Error("arrays of points and scalars must have equal length");
  const s = e.ZERO, o = Ra(BigInt(n.length)), i = o > 12 ? o - 3 : o > 4 ? o - 2 : o ? 2 : 1, a = (1 << i) - 1, c = new Array(a + 1).fill(s), u = Math.floor((t.BITS - 1) / i) * i;
  let d = s;
  for (let f = u; f >= 0; f -= i) {
    c.fill(s);
    for (let h = 0; h < r.length; h++) {
      const y = r[h], b = Number(y >> BigInt(f) & BigInt(a));
      c[b] = c[b].add(n[h]);
    }
    let l = s;
    for (let h = c.length - 1, y = s; h > 0; h--)
      y = y.add(c[h]), l = l.add(y);
    if (d = d.add(l), f !== 0)
      for (let h = 0; h < i; h++)
        d = d.double();
  }
  return d;
}
function Da(e) {
  return vh(e.Fp), cn(e, {
    n: "bigint",
    h: "bigint",
    Gx: "field",
    Gy: "field"
  }, {
    nBitLength: "isSafeInteger",
    nByteLength: "isSafeInteger"
  }), Object.freeze({
    ...Ma(e.n, e.nBitLength),
    ...e,
    p: e.Fp.ORDER
  });
}
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
function $o(e) {
  e.lowS !== void 0 && yt("lowS", e.lowS), e.prehash !== void 0 && yt("prehash", e.prehash);
}
function kh(e) {
  const t = Da(e);
  cn(t, {
    a: "field",
    b: "field"
  }, {
    allowedPrivateKeyLengths: "array",
    wrapPrivateKey: "boolean",
    isTorsionFree: "function",
    clearCofactor: "function",
    allowInfinityPoint: "boolean",
    fromBytes: "function",
    toBytes: "function"
  });
  const { endo: n, Fp: r, a: s } = t;
  if (n) {
    if (!r.eql(s, r.ZERO))
      throw new Error("invalid endomorphism, can only be defined for Koblitz curves that have a=0");
    if (typeof n != "object" || typeof n.beta != "bigint" || typeof n.splitScalar != "function")
      throw new Error("invalid endomorphism, expected beta: bigint and splitScalar: function");
  }
  return Object.freeze({ ...t });
}
const { bytesToNumberBE: Th, hexToBytes: Nh } = bh;
class Oh extends Error {
  constructor(t = "") {
    super(t);
  }
}
const Pe = {
  // asn.1 DER encoding utils
  Err: Oh,
  // Basic building block is TLV (Tag-Length-Value)
  _tlv: {
    encode: (e, t) => {
      const { Err: n } = Pe;
      if (e < 0 || e > 256)
        throw new n("tlv.encode: wrong tag");
      if (t.length & 1)
        throw new n("tlv.encode: unpadded data");
      const r = t.length / 2, s = dt(r);
      if (s.length / 2 & 128)
        throw new n("tlv.encode: long form length too big");
      const o = r > 127 ? dt(s.length / 2 | 128) : "";
      return dt(e) + o + s + t;
    },
    // v - value, l - left bytes (unparsed)
    decode(e, t) {
      const { Err: n } = Pe;
      let r = 0;
      if (e < 0 || e > 256)
        throw new n("tlv.encode: wrong tag");
      if (t.length < 2 || t[r++] !== e)
        throw new n("tlv.decode: wrong tlv");
      const s = t[r++], o = !!(s & 128);
      let i = 0;
      if (!o)
        i = s;
      else {
        const c = s & 127;
        if (!c)
          throw new n("tlv.decode(long): indefinite length not supported");
        if (c > 4)
          throw new n("tlv.decode(long): byte length is too big");
        const u = t.subarray(r, r + c);
        if (u.length !== c)
          throw new n("tlv.decode: length bytes not complete");
        if (u[0] === 0)
          throw new n("tlv.decode(long): zero leftmost byte");
        for (const d of u)
          i = i << 8 | d;
        if (r += c, i < 128)
          throw new n("tlv.decode(long): not minimal encoding");
      }
      const a = t.subarray(r, r + i);
      if (a.length !== i)
        throw new n("tlv.decode: wrong value length");
      return { v: a, l: t.subarray(r + i) };
    }
  },
  // https://crypto.stackexchange.com/a/57734 Leftmost bit of first byte is 'negative' flag,
  // since we always use positive integers here. It must always be empty:
  // - add zero byte if exists
  // - if next byte doesn't have a flag, leading zero is not allowed (minimal encoding)
  _int: {
    encode(e) {
      const { Err: t } = Pe;
      if (e < Ie)
        throw new t("integer: negative integers are not allowed");
      let n = dt(e);
      if (Number.parseInt(n[0], 16) & 8 && (n = "00" + n), n.length & 1)
        throw new t("unexpected DER parsing assertion: unpadded hex");
      return n;
    },
    decode(e) {
      const { Err: t } = Pe;
      if (e[0] & 128)
        throw new t("invalid signature integer: negative");
      if (e[0] === 0 && !(e[1] & 128))
        throw new t("invalid signature integer: unnecessary leading zero");
      return Th(e);
    }
  },
  toSig(e) {
    const { Err: t, _int: n, _tlv: r } = Pe, s = typeof e == "string" ? Nh(e) : e;
    an(s);
    const { v: o, l: i } = r.decode(48, s);
    if (i.length)
      throw new t("invalid signature: left bytes after parsing");
    const { v: a, l: c } = r.decode(2, o), { v: u, l: d } = r.decode(2, c);
    if (d.length)
      throw new t("invalid signature: left bytes after parsing");
    return { r: n.decode(a), s: n.decode(u) };
  },
  hexFromSig(e) {
    const { _tlv: t, _int: n } = Pe, r = t.encode(2, n.encode(e.r)), s = t.encode(2, n.encode(e.s)), o = r + s;
    return t.encode(48, o);
  }
}, Ie = BigInt(0), Z = BigInt(1);
BigInt(2);
const Bo = BigInt(3);
BigInt(4);
function Ch(e) {
  const t = kh(e), { Fp: n } = t, r = La(t.n, t.nBitLength), s = t.toBytes || ((b, p, m) => {
    const g = p.toAffine();
    return Wt(Uint8Array.from([4]), n.toBytes(g.x), n.toBytes(g.y));
  }), o = t.fromBytes || ((b) => {
    const p = b.subarray(1), m = n.fromBytes(p.subarray(0, n.BYTES)), g = n.fromBytes(p.subarray(n.BYTES, 2 * n.BYTES));
    return { x: m, y: g };
  });
  function i(b) {
    const { a: p, b: m } = t, g = n.sqr(b), w = n.mul(g, b);
    return n.add(n.add(w, n.mul(b, p)), m);
  }
  if (!n.eql(n.sqr(t.Gy), i(t.Gx)))
    throw new Error("bad generator point: equation left != right");
  function a(b) {
    return Hn(b, Z, t.n);
  }
  function c(b) {
    const { allowedPrivateKeyLengths: p, nByteLength: m, wrapPrivateKey: g, n: w } = t;
    if (p && typeof b != "bigint") {
      if (nt(b) && (b = gt(b)), typeof b != "string" || !p.includes(b.length))
        throw new Error("invalid private key");
      b = b.padStart(m * 2, "0");
    }
    let E;
    try {
      E = typeof b == "bigint" ? b : Ye(ae("private key", b, m));
    } catch {
      throw new Error("invalid private key, expected hex or " + m + " bytes, got " + typeof b);
    }
    return g && (E = ee(E, w)), Je("private key", E, Z, w), E;
  }
  function u(b) {
    if (!(b instanceof l))
      throw new Error("ProjectivePoint expected");
  }
  const d = zr((b, p) => {
    const { px: m, py: g, pz: w } = b;
    if (n.eql(w, n.ONE))
      return { x: m, y: g };
    const E = b.is0();
    p == null && (p = E ? n.ONE : n.inv(w));
    const I = n.mul(m, p), B = n.mul(g, p), v = n.mul(w, p);
    if (E)
      return { x: n.ZERO, y: n.ZERO };
    if (!n.eql(v, n.ONE))
      throw new Error("invZ was invalid");
    return { x: I, y: B };
  }), f = zr((b) => {
    if (b.is0()) {
      if (t.allowInfinityPoint && !n.is0(b.py))
        return;
      throw new Error("bad point: ZERO");
    }
    const { x: p, y: m } = b.toAffine();
    if (!n.isValid(p) || !n.isValid(m))
      throw new Error("bad point: x or y not FE");
    const g = n.sqr(m), w = i(p);
    if (!n.eql(g, w))
      throw new Error("bad point: equation left != right");
    if (!b.isTorsionFree())
      throw new Error("bad point: not in prime-order subgroup");
    return !0;
  });
  class l {
    constructor(p, m, g) {
      if (this.px = p, this.py = m, this.pz = g, p == null || !n.isValid(p))
        throw new Error("x required");
      if (m == null || !n.isValid(m))
        throw new Error("y required");
      if (g == null || !n.isValid(g))
        throw new Error("z required");
      Object.freeze(this);
    }
    // Does not validate if the point is on-curve.
    // Use fromHex instead, or call assertValidity() later.
    static fromAffine(p) {
      const { x: m, y: g } = p || {};
      if (!p || !n.isValid(m) || !n.isValid(g))
        throw new Error("invalid affine point");
      if (p instanceof l)
        throw new Error("projective point not allowed");
      const w = (E) => n.eql(E, n.ZERO);
      return w(m) && w(g) ? l.ZERO : new l(m, g, n.ONE);
    }
    get x() {
      return this.toAffine().x;
    }
    get y() {
      return this.toAffine().y;
    }
    /**
     * Takes a bunch of Projective Points but executes only one
     * inversion on all of them. Inversion is very slow operation,
     * so this improves performance massively.
     * Optimization: converts a list of projective points to a list of identical points with Z=1.
     */
    static normalizeZ(p) {
      const m = n.invertBatch(p.map((g) => g.pz));
      return p.map((g, w) => g.toAffine(m[w])).map(l.fromAffine);
    }
    /**
     * Converts hash string or Uint8Array to Point.
     * @param hex short/long ECDSA hex
     */
    static fromHex(p) {
      const m = l.fromAffine(o(ae("pointHex", p)));
      return m.assertValidity(), m;
    }
    // Multiplies generator point by privateKey.
    static fromPrivateKey(p) {
      return l.BASE.multiply(c(p));
    }
    // Multiscalar Multiplication
    static msm(p, m) {
      return Sh(l, r, p, m);
    }
    // "Private method", don't use it directly
    _setWindowSize(p) {
      y.setWindowSize(this, p);
    }
    // A point on curve is valid if it conforms to equation.
    assertValidity() {
      f(this);
    }
    hasEvenY() {
      const { y: p } = this.toAffine();
      if (n.isOdd)
        return !n.isOdd(p);
      throw new Error("Field doesn't support isOdd");
    }
    /**
     * Compare one point to another.
     */
    equals(p) {
      u(p);
      const { px: m, py: g, pz: w } = this, { px: E, py: I, pz: B } = p, v = n.eql(n.mul(m, B), n.mul(E, w)), A = n.eql(n.mul(g, B), n.mul(I, w));
      return v && A;
    }
    /**
     * Flips point to one corresponding to (x, -y) in Affine coordinates.
     */
    negate() {
      return new l(this.px, n.neg(this.py), this.pz);
    }
    // Renes-Costello-Batina exception-free doubling formula.
    // There is 30% faster Jacobian formula, but it is not complete.
    // https://eprint.iacr.org/2015/1060, algorithm 3
    // Cost: 8M + 3S + 3*a + 2*b3 + 15add.
    double() {
      const { a: p, b: m } = t, g = n.mul(m, Bo), { px: w, py: E, pz: I } = this;
      let B = n.ZERO, v = n.ZERO, A = n.ZERO, P = n.mul(w, w), C = n.mul(E, E), N = n.mul(I, I), O = n.mul(w, E);
      return O = n.add(O, O), A = n.mul(w, I), A = n.add(A, A), B = n.mul(p, A), v = n.mul(g, N), v = n.add(B, v), B = n.sub(C, v), v = n.add(C, v), v = n.mul(B, v), B = n.mul(O, B), A = n.mul(g, A), N = n.mul(p, N), O = n.sub(P, N), O = n.mul(p, O), O = n.add(O, A), A = n.add(P, P), P = n.add(A, P), P = n.add(P, N), P = n.mul(P, O), v = n.add(v, P), N = n.mul(E, I), N = n.add(N, N), P = n.mul(N, O), B = n.sub(B, P), A = n.mul(N, C), A = n.add(A, A), A = n.add(A, A), new l(B, v, A);
    }
    // Renes-Costello-Batina exception-free addition formula.
    // There is 30% faster Jacobian formula, but it is not complete.
    // https://eprint.iacr.org/2015/1060, algorithm 1
    // Cost: 12M + 0S + 3*a + 3*b3 + 23add.
    add(p) {
      u(p);
      const { px: m, py: g, pz: w } = this, { px: E, py: I, pz: B } = p;
      let v = n.ZERO, A = n.ZERO, P = n.ZERO;
      const C = t.a, N = n.mul(t.b, Bo);
      let O = n.mul(m, E), U = n.mul(g, I), $ = n.mul(w, B), k = n.add(m, g), S = n.add(E, I);
      k = n.mul(k, S), S = n.add(O, U), k = n.sub(k, S), S = n.add(m, w);
      let z = n.add(E, B);
      return S = n.mul(S, z), z = n.add(O, $), S = n.sub(S, z), z = n.add(g, w), v = n.add(I, B), z = n.mul(z, v), v = n.add(U, $), z = n.sub(z, v), P = n.mul(C, S), v = n.mul(N, $), P = n.add(v, P), v = n.sub(U, P), P = n.add(U, P), A = n.mul(v, P), U = n.add(O, O), U = n.add(U, O), $ = n.mul(C, $), S = n.mul(N, S), U = n.add(U, $), $ = n.sub(O, $), $ = n.mul(C, $), S = n.add(S, $), O = n.mul(U, S), A = n.add(A, O), O = n.mul(z, S), v = n.mul(k, v), v = n.sub(v, O), O = n.mul(k, U), P = n.mul(z, P), P = n.add(P, O), new l(v, A, P);
    }
    subtract(p) {
      return this.add(p.negate());
    }
    is0() {
      return this.equals(l.ZERO);
    }
    wNAF(p) {
      return y.wNAFCached(this, p, l.normalizeZ);
    }
    /**
     * Non-constant-time multiplication. Uses double-and-add algorithm.
     * It's faster, but should only be used when you don't care about
     * an exposed private key e.g. sig verification, which works over *public* keys.
     */
    multiplyUnsafe(p) {
      const { endo: m, n: g } = t;
      Je("scalar", p, Ie, g);
      const w = l.ZERO;
      if (p === Ie)
        return w;
      if (this.is0() || p === Z)
        return this;
      if (!m || y.hasPrecomputes(this))
        return y.wNAFCachedUnsafe(this, p, l.normalizeZ);
      let { k1neg: E, k1: I, k2neg: B, k2: v } = m.splitScalar(p), A = w, P = w, C = this;
      for (; I > Ie || v > Ie; )
        I & Z && (A = A.add(C)), v & Z && (P = P.add(C)), C = C.double(), I >>= Z, v >>= Z;
      return E && (A = A.negate()), B && (P = P.negate()), P = new l(n.mul(P.px, m.beta), P.py, P.pz), A.add(P);
    }
    /**
     * Constant time multiplication.
     * Uses wNAF method. Windowed method may be 10% faster,
     * but takes 2x longer to generate and consumes 2x memory.
     * Uses precomputes when available.
     * Uses endomorphism for Koblitz curves.
     * @param scalar by which the point would be multiplied
     * @returns New point
     */
    multiply(p) {
      const { endo: m, n: g } = t;
      Je("scalar", p, Z, g);
      let w, E;
      if (m) {
        const { k1neg: I, k1: B, k2neg: v, k2: A } = m.splitScalar(p);
        let { p: P, f: C } = this.wNAF(B), { p: N, f: O } = this.wNAF(A);
        P = y.constTimeNegate(I, P), N = y.constTimeNegate(v, N), N = new l(n.mul(N.px, m.beta), N.py, N.pz), w = P.add(N), E = C.add(O);
      } else {
        const { p: I, f: B } = this.wNAF(p);
        w = I, E = B;
      }
      return l.normalizeZ([w, E])[0];
    }
    /**
     * Efficiently calculate `aP + bQ`. Unsafe, can expose private key, if used incorrectly.
     * Not using Strauss-Shamir trick: precomputation tables are faster.
     * The trick could be useful if both P and Q are not G (not in our case).
     * @returns non-zero affine point
     */
    multiplyAndAddUnsafe(p, m, g) {
      const w = l.BASE, E = (B, v) => v === Ie || v === Z || !B.equals(w) ? B.multiplyUnsafe(v) : B.multiply(v), I = E(this, m).add(E(p, g));
      return I.is0() ? void 0 : I;
    }
    // Converts Projective point to affine (x, y) coordinates.
    // Can accept precomputed Z^-1 - for example, from invertBatch.
    // (x, y, z) ∋ (x=x/z, y=y/z)
    toAffine(p) {
      return d(this, p);
    }
    isTorsionFree() {
      const { h: p, isTorsionFree: m } = t;
      if (p === Z)
        return !0;
      if (m)
        return m(l, this);
      throw new Error("isTorsionFree() has not been declared for the elliptic curve");
    }
    clearCofactor() {
      const { h: p, clearCofactor: m } = t;
      return p === Z ? this : m ? m(l, this) : this.multiplyUnsafe(t.h);
    }
    toRawBytes(p = !0) {
      return yt("isCompressed", p), this.assertValidity(), s(l, this, p);
    }
    toHex(p = !0) {
      return yt("isCompressed", p), gt(this.toRawBytes(p));
    }
  }
  l.BASE = new l(t.Gx, t.Gy, n.ONE), l.ZERO = new l(n.ZERO, n.ONE, n.ZERO);
  const h = t.nBitLength, y = Ih(l, t.endo ? Math.ceil(h / 2) : h);
  return {
    CURVE: t,
    ProjectivePoint: l,
    normPrivateKeyToScalar: c,
    weierstrassEquation: i,
    isWithinCurveOrder: a
  };
}
function Fh(e) {
  const t = Da(e);
  return cn(t, {
    hash: "hash",
    hmac: "function",
    randomBytes: "function"
  }, {
    bits2int: "function",
    bits2int_modN: "function",
    lowS: "boolean"
  }), Object.freeze({ lowS: !0, ...t });
}
function Rh(e) {
  const t = Fh(e), { Fp: n, n: r } = t, s = n.BYTES + 1, o = 2 * n.BYTES + 1;
  function i($) {
    return ee($, r);
  }
  function a($) {
    return Lr($, r);
  }
  const { ProjectivePoint: c, normPrivateKeyToScalar: u, weierstrassEquation: d, isWithinCurveOrder: f } = Ch({
    ...t,
    toBytes($, k, S) {
      const z = k.toAffine(), M = n.toBytes(z.x), T = Wt;
      return yt("isCompressed", S), S ? T(Uint8Array.from([k.hasEvenY() ? 2 : 3]), M) : T(Uint8Array.from([4]), M, n.toBytes(z.y));
    },
    fromBytes($) {
      const k = $.length, S = $[0], z = $.subarray(1);
      if (k === s && (S === 2 || S === 3)) {
        const M = Ye(z);
        if (!Hn(M, Z, n.ORDER))
          throw new Error("Point is not on curve");
        const T = d(M);
        let L;
        try {
          L = n.sqrt(T);
        } catch (re) {
          const K = re instanceof Error ? ": " + re.message : "";
          throw new Error("Point is not on curve" + K);
        }
        const _ = (L & Z) === Z;
        return (S & 1) === 1 !== _ && (L = n.neg(L)), { x: M, y: L };
      } else if (k === o && S === 4) {
        const M = n.fromBytes(z.subarray(0, n.BYTES)), T = n.fromBytes(z.subarray(n.BYTES, 2 * n.BYTES));
        return { x: M, y: T };
      } else {
        const M = s, T = o;
        throw new Error("invalid Point, expected length of " + M + ", or uncompressed " + T + ", got " + k);
      }
    }
  }), l = ($) => gt(xt($, t.nByteLength));
  function h($) {
    const k = r >> Z;
    return $ > k;
  }
  function y($) {
    return h($) ? i(-$) : $;
  }
  const b = ($, k, S) => Ye($.slice(k, S));
  class p {
    constructor(k, S, z) {
      this.r = k, this.s = S, this.recovery = z, this.assertValidity();
    }
    // pair (bytes of r, bytes of s)
    static fromCompact(k) {
      const S = t.nByteLength;
      return k = ae("compactSignature", k, S * 2), new p(b(k, 0, S), b(k, S, 2 * S));
    }
    // DER encoded ECDSA signature
    // https://bitcoin.stackexchange.com/questions/57644/what-are-the-parts-of-a-bitcoin-transaction-input-script
    static fromDER(k) {
      const { r: S, s: z } = Pe.toSig(ae("DER", k));
      return new p(S, z);
    }
    assertValidity() {
      Je("r", this.r, Z, r), Je("s", this.s, Z, r);
    }
    addRecoveryBit(k) {
      return new p(this.r, this.s, k);
    }
    recoverPublicKey(k) {
      const { r: S, s: z, recovery: M } = this, T = B(ae("msgHash", k));
      if (M == null || ![0, 1, 2, 3].includes(M))
        throw new Error("recovery id invalid");
      const L = M === 2 || M === 3 ? S + t.n : S;
      if (L >= n.ORDER)
        throw new Error("recovery id 2 or 3 invalid");
      const _ = (M & 1) === 0 ? "02" : "03", X = c.fromHex(_ + l(L)), re = a(L), K = i(-T * re), ve = i(z * re), be = c.BASE.multiplyAndAddUnsafe(X, K, ve);
      if (!be)
        throw new Error("point at infinify");
      return be.assertValidity(), be;
    }
    // Signatures should be low-s, to prevent malleability.
    hasHighS() {
      return h(this.s);
    }
    normalizeS() {
      return this.hasHighS() ? new p(this.r, i(-this.s), this.recovery) : this;
    }
    // DER-encoded
    toDERRawBytes() {
      return wt(this.toDERHex());
    }
    toDERHex() {
      return Pe.hexFromSig({ r: this.r, s: this.s });
    }
    // padded bytes of r, then padded bytes of s
    toCompactRawBytes() {
      return wt(this.toCompactHex());
    }
    toCompactHex() {
      return l(this.r) + l(this.s);
    }
  }
  const m = {
    isValidPrivateKey($) {
      try {
        return u($), !0;
      } catch {
        return !1;
      }
    },
    normPrivateKeyToScalar: u,
    /**
     * Produces cryptographically secure private key from random of size
     * (groupLen + ceil(groupLen / 2)) with modulo bias being negligible.
     */
    randomPrivateKey: () => {
      const $ = ja(t.n);
      return Bh(t.randomBytes($), t.n);
    },
    /**
     * Creates precompute table for an arbitrary EC point. Makes point "cached".
     * Allows to massively speed-up `point.multiply(scalar)`.
     * @returns cached point
     * @example
     * const fast = utils.precompute(8, ProjectivePoint.fromHex(someonesPubKey));
     * fast.multiply(privKey); // much faster ECDH now
     */
    precompute($ = 8, k = c.BASE) {
      return k._setWindowSize($), k.multiply(BigInt(3)), k;
    }
  };
  function g($, k = !0) {
    return c.fromPrivateKey($).toRawBytes(k);
  }
  function w($) {
    const k = nt($), S = typeof $ == "string", z = (k || S) && $.length;
    return k ? z === s || z === o : S ? z === 2 * s || z === 2 * o : $ instanceof c;
  }
  function E($, k, S = !0) {
    if (w($))
      throw new Error("first arg must be private key");
    if (!w(k))
      throw new Error("second arg must be public key");
    return c.fromHex(k).multiply(u($)).toRawBytes(S);
  }
  const I = t.bits2int || function($) {
    if ($.length > 8192)
      throw new Error("input is too large");
    const k = Ye($), S = $.length * 8 - t.nBitLength;
    return S > 0 ? k >> BigInt(S) : k;
  }, B = t.bits2int_modN || function($) {
    return i(I($));
  }, v = Es(t.nBitLength);
  function A($) {
    return Je("num < 2^" + t.nBitLength, $, Ie, v), xt($, t.nByteLength);
  }
  function P($, k, S = C) {
    if (["recovered", "canonical"].some((De) => De in S))
      throw new Error("sign() legacy options not supported");
    const { hash: z, randomBytes: M } = t;
    let { lowS: T, prehash: L, extraEntropy: _ } = S;
    T == null && (T = !0), $ = ae("msgHash", $), $o(S), L && ($ = ae("prehashed msgHash", z($)));
    const X = B($), re = u(k), K = [A(re), A(X)];
    if (_ != null && _ !== !1) {
      const De = _ === !0 ? M(n.BYTES) : _;
      K.push(ae("extraEntropy", De));
    }
    const ve = Wt(...K), be = X;
    function Dn(De) {
      const st = I(De);
      if (!f(st))
        return;
      const Gn = a(st), At = c.BASE.multiply(st).toAffine(), Ge = i(At.x);
      if (Ge === Ie)
        return;
      const It = i(Gn * i(be + Ge * re));
      if (It === Ie)
        return;
      let ot = (At.x === Ge ? 0 : 2) | Number(At.y & Z), Is = It;
      return T && h(It) && (Is = y(It), ot ^= 1), new p(Ge, Is, ot);
    }
    return { seed: ve, k2sig: Dn };
  }
  const C = { lowS: t.lowS, prehash: !1 }, N = { lowS: t.lowS, prehash: !1 };
  function O($, k, S = C) {
    const { seed: z, k2sig: M } = P($, k, S), T = t;
    return za(T.hash.outputLen, T.nByteLength, T.hmac)(z, M);
  }
  c.BASE._setWindowSize(8);
  function U($, k, S, z = N) {
    const M = $;
    k = ae("msgHash", k), S = ae("publicKey", S);
    const { lowS: T, prehash: L, format: _ } = z;
    if ($o(z), "strict" in z)
      throw new Error("options.strict was renamed to lowS");
    if (_ !== void 0 && _ !== "compact" && _ !== "der")
      throw new Error("format must be compact or der");
    const X = typeof M == "string" || nt(M), re = !X && !_ && typeof M == "object" && M !== null && typeof M.r == "bigint" && typeof M.s == "bigint";
    if (!X && !re)
      throw new Error("invalid signature, expected Uint8Array, hex string or Signature instance");
    let K, ve;
    try {
      if (re && (K = new p(M.r, M.s)), X) {
        try {
          _ !== "compact" && (K = p.fromDER(M));
        } catch (ot) {
          if (!(ot instanceof Pe.Err))
            throw ot;
        }
        !K && _ !== "der" && (K = p.fromCompact(M));
      }
      ve = c.fromHex(S);
    } catch {
      return !1;
    }
    if (!K || T && K.hasHighS())
      return !1;
    L && (k = t.hash(k));
    const { r: be, s: Dn } = K, De = B(k), st = a(Dn), Gn = i(De * st), At = i(be * st), Ge = c.BASE.multiplyAndAddUnsafe(ve, Gn, At)?.toAffine();
    return Ge ? i(Ge.x) === be : !1;
  }
  return {
    CURVE: t,
    getPublicKey: g,
    getSharedSecret: E,
    sign: O,
    verify: U,
    ProjectivePoint: c,
    Signature: p,
    utils: m
  };
}
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
function zh(e) {
  return {
    hash: e,
    hmac: (t, ...n) => Fa(e, t, yu(...n)),
    randomBytes: gu
  };
}
function Mh(e, t) {
  const n = (r) => Rh({ ...e, ...zh(r) });
  return { ...n(t), create: n };
}
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const Ga = BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f"), Po = BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"), Lh = BigInt(1), Ur = BigInt(2), Ao = (e, t) => (e + t / Ur) / t;
function Uh(e) {
  const t = Ga, n = BigInt(3), r = BigInt(6), s = BigInt(11), o = BigInt(22), i = BigInt(23), a = BigInt(44), c = BigInt(88), u = e * e * e % t, d = u * u * e % t, f = oe(d, n, t) * d % t, l = oe(f, n, t) * d % t, h = oe(l, Ur, t) * u % t, y = oe(h, s, t) * h % t, b = oe(y, o, t) * y % t, p = oe(b, a, t) * b % t, m = oe(p, c, t) * p % t, g = oe(m, a, t) * b % t, w = oe(g, n, t) * d % t, E = oe(w, i, t) * y % t, I = oe(E, r, t) * u % t, B = oe(I, Ur, t);
  if (!jr.eql(jr.sqr(B), e))
    throw new Error("Cannot find square root");
  return B;
}
const jr = La(Ga, void 0, void 0, { sqrt: Uh }), $s = Mh({
  a: BigInt(0),
  // equation params: a, b
  b: BigInt(7),
  Fp: jr,
  // Field's prime: 2n**256n - 2n**32n - 2n**9n - 2n**8n - 2n**7n - 2n**6n - 2n**4n - 1n
  n: Po,
  // Curve order, total count of valid points in the field
  // Base point (x, y) aka generator point
  Gx: BigInt("55066263022277343669578718895168534326250603453777594175500187360389116729240"),
  Gy: BigInt("32670510020758816978083085130507043184471273380659243275938904335757337482424"),
  h: BigInt(1),
  // Cofactor
  lowS: !0,
  // Allow only low-S signatures by default in sign() and verify()
  endo: {
    // Endomorphism, see above
    beta: BigInt("0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee"),
    splitScalar: (e) => {
      const t = Po, n = BigInt("0x3086d221a7d46bcde86c90e49284eb15"), r = -Lh * BigInt("0xe4437ed6010e88286f547fa90abfe4c3"), s = BigInt("0x114ca50f7a8e2f3f657c1108d9d44cfd8"), o = n, i = BigInt("0x100000000000000000000000000000000"), a = Ao(o * e, t), c = Ao(-r * e, t);
      let u = ee(e - a * n - c * s, t), d = ee(-a * r - c * o, t);
      const f = u > i, l = d > i;
      if (f && (u = t - u), l && (d = t - d), u > i || d > i)
        throw new Error("splitScalar: Endomorphism failed, k=" + e);
      return { k1neg: f, k1: u, k2neg: l, k2: d };
    }
  }
}, Ri);
BigInt(0);
$s.ProjectivePoint;
const jh = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  secp256k1: $s
}, Symbol.toStringTag, { value: "Module" }));
function _h({ r: e, s: t, to: n = "hex", v: r, yParity: s }) {
  const o = (() => {
    if (s === 0 || s === 1)
      return s;
    if (r && (r === 27n || r === 28n || r >= 35n))
      return r % 2n === 0n ? 1 : 0;
    throw new Error("Invalid `v` or `yParity` value");
  })(), i = `0x${new $s.Signature(ge(e), ge(t)).toCompactHex()}${o === 0 ? "1b" : "1c"}`;
  return n === "hex" ? i : fe(i);
}
async function Bs(e, t) {
  const { address: n, factory: r, factoryData: s, hash: o, signature: i, universalSignatureVerifierAddress: a = e.chain?.contracts?.universalSignatureVerifier?.address, ...c } = t, u = ue(i) ? i : typeof i == "object" && "r" in i && "s" in i ? _h(i) : V(i), d = await (async () => !r && !s || Pl(u) ? u : Al({
    address: r,
    data: s,
    signature: u
  }))();
  try {
    const f = a ? {
      to: a,
      data: pe({
        abi: to,
        functionName: "isValidSig",
        args: [n, o, d]
      }),
      ...c
    } : {
      data: cs({
        abi: to,
        args: [n, o, d],
        bytecode: id
      }),
      ...c
    }, { data: l } = await R(e, rn, "call")(f);
    return eu(l ?? "0x0");
  } catch (f) {
    try {
      if (Ae(ii(n), await Bi({ hash: o, signature: i })))
        return !0;
    } catch {
    }
    if (f instanceof $i)
      return !1;
    throw f;
  }
}
async function Hh(e, { address: t, message: n, factory: r, factoryData: s, signature: o, ...i }) {
  const a = ua(n);
  return Bs(e, {
    address: t,
    factory: r,
    factoryData: s,
    hash: a,
    signature: o,
    ...i
  });
}
async function Dh(e, t) {
  const { address: n, factory: r, factoryData: s, signature: o, message: i, primaryType: a, types: c, domain: u, ...d } = t, f = hl({ message: i, primaryType: a, types: c, domain: u });
  return Bs(e, {
    address: n,
    factory: r,
    factoryData: s,
    hash: f,
    signature: o,
    ...d
  });
}
function qa(e, { emitOnBegin: t = !1, emitMissed: n = !1, onBlockNumber: r, onError: s, poll: o, pollingInterval: i = e.pollingInterval }) {
  const a = typeof o < "u" ? o : !(e.transport.type === "webSocket" || e.transport.type === "fallback" && e.transport.transports[0].config.type === "webSocket");
  let c;
  return a ? (() => {
    const f = q([
      "watchBlockNumber",
      e.uid,
      t,
      n,
      i
    ]);
    return He(f, { onBlockNumber: r, onError: s }, (l) => sn(async () => {
      try {
        const h = await R(e, on, "getBlockNumber")({ cacheTime: 0 });
        if (c) {
          if (h === c)
            return;
          if (h - c > 1 && n)
            for (let y = c + 1n; y < h; y++)
              l.onBlockNumber(y, c), c = y;
        }
        (!c || h > c) && (l.onBlockNumber(h, c), c = h);
      } catch (h) {
        l.onError?.(h);
      }
    }, {
      emitOnBegin: t,
      interval: i
    }));
  })() : (() => {
    const f = q([
      "watchBlockNumber",
      e.uid,
      t,
      n
    ]);
    return He(f, { onBlockNumber: r, onError: s }, (l) => {
      let h = !0, y = () => h = !1;
      return (async () => {
        try {
          const b = (() => {
            if (e.transport.type === "fallback") {
              const m = e.transport.transports.find((g) => g.config.type === "webSocket");
              return m ? m.value : e.transport;
            }
            return e.transport;
          })(), { unsubscribe: p } = await b.subscribe({
            params: ["newHeads"],
            onData(m) {
              if (!h)
                return;
              const g = ge(m.result?.number);
              l.onBlockNumber(g, c), c = g;
            },
            onError(m) {
              l.onError?.(m);
            }
          });
          y = p, h || y();
        } catch (b) {
          s?.(b);
        }
      })(), () => y();
    });
  })();
}
async function Gh(e, {
  confirmations: t = 1,
  hash: n,
  onReplaced: r,
  pollingInterval: s = e.pollingInterval,
  retryCount: o = 6,
  retryDelay: i = ({ count: c }) => ~~(1 << c) * 200,
  // exponential backoff
  timeout: a = 18e4
}) {
  const c = q(["waitForTransactionReceipt", e.uid, n]);
  let u, d, f, l = !1;
  const { promise: h, resolve: y, reject: b } = Zi(), p = a ? setTimeout(() => b(new hf({ hash: n })), a) : void 0, m = He(c, { onReplaced: r, resolve: y, reject: b }, (g) => {
    const w = R(e, qa, "watchBlockNumber")({
      emitMissed: !0,
      emitOnBegin: !0,
      poll: !0,
      pollingInterval: s,
      async onBlockNumber(E) {
        const I = (v) => {
          clearTimeout(p), w(), v(), m();
        };
        let B = E;
        if (!l)
          try {
            if (f) {
              if (t > 1 && (!f.blockNumber || B - f.blockNumber + 1n < t))
                return;
              I(() => g.resolve(f));
              return;
            }
            if (u || (l = !0, await Sr(async () => {
              u = await R(e, ls, "getTransaction")({ hash: n }), u.blockNumber && (B = u.blockNumber);
            }, {
              delay: i,
              retryCount: o
            }), l = !1), f = await R(e, kr, "getTransactionReceipt")({ hash: n }), t > 1 && (!f.blockNumber || B - f.blockNumber + 1n < t))
              return;
            I(() => g.resolve(f));
          } catch (v) {
            if (v instanceof vi || v instanceof Ei) {
              if (!u) {
                l = !1;
                return;
              }
              try {
                d = u, l = !0;
                const A = await Sr(() => R(e, ye, "getBlock")({
                  blockNumber: B,
                  includeTransactions: !0
                }), {
                  delay: i,
                  retryCount: o,
                  shouldRetry: ({ error: N }) => N instanceof Ii
                });
                l = !1;
                const P = A.transactions.find(({ from: N, nonce: O }) => N === d.from && O === d.nonce);
                if (!P || (f = await R(e, kr, "getTransactionReceipt")({
                  hash: P.hash
                }), t > 1 && (!f.blockNumber || B - f.blockNumber + 1n < t)))
                  return;
                let C = "replaced";
                P.to === d.to && P.value === d.value && P.input === d.input ? C = "repriced" : P.from === P.to && P.value === 0n && (C = "cancelled"), I(() => {
                  g.onReplaced?.({
                    reason: C,
                    replacedTransaction: d,
                    transaction: P,
                    transactionReceipt: f
                  }), g.resolve(f);
                });
              } catch (A) {
                I(() => g.reject(A));
              }
            } else
              I(() => g.reject(v));
          }
      }
    });
  });
  return h;
}
function qh(e, { blockTag: t = "latest", emitMissed: n = !1, emitOnBegin: r = !1, onBlock: s, onError: o, includeTransactions: i, poll: a, pollingInterval: c = e.pollingInterval }) {
  const u = typeof a < "u" ? a : !(e.transport.type === "webSocket" || e.transport.type === "fallback" && e.transport.transports[0].config.type === "webSocket"), d = i ?? !1;
  let f;
  return u ? (() => {
    const y = q([
      "watchBlocks",
      e.uid,
      t,
      n,
      r,
      d,
      c
    ]);
    return He(y, { onBlock: s, onError: o }, (b) => sn(async () => {
      try {
        const p = await R(e, ye, "getBlock")({
          blockTag: t,
          includeTransactions: d
        });
        if (p.number && f?.number) {
          if (p.number === f.number)
            return;
          if (p.number - f.number > 1 && n)
            for (let m = f?.number + 1n; m < p.number; m++) {
              const g = await R(e, ye, "getBlock")({
                blockNumber: m,
                includeTransactions: d
              });
              b.onBlock(g, f), f = g;
            }
        }
        // If no previous block exists, emit.
        (!f?.number || // If the block tag is "pending" with no block number, emit.
        t === "pending" && !p?.number || // If the next block number is greater than the previous block number, emit.
        // We don't want to emit blocks in the past.
        p.number && p.number > f.number) && (b.onBlock(p, f), f = p);
      } catch (p) {
        b.onError?.(p);
      }
    }, {
      emitOnBegin: r,
      interval: c
    }));
  })() : (() => {
    let y = !0, b = !0, p = () => y = !1;
    return (async () => {
      try {
        r && R(e, ye, "getBlock")({
          blockTag: t,
          includeTransactions: d
        }).then((w) => {
          y && b && (s(w, void 0), b = !1);
        });
        const m = (() => {
          if (e.transport.type === "fallback") {
            const w = e.transport.transports.find((E) => E.config.type === "webSocket");
            return w ? w.value : e.transport;
          }
          return e.transport;
        })(), { unsubscribe: g } = await m.subscribe({
          params: ["newHeads"],
          async onData(w) {
            if (!y)
              return;
            const E = await R(e, ye, "getBlock")({
              blockNumber: w.blockNumber,
              includeTransactions: d
            }).catch(() => {
            });
            y && (s(E, f), b = !1, f = E);
          },
          onError(w) {
            o?.(w);
          }
        });
        p = g, y || p();
      } catch (m) {
        o?.(m);
      }
    })(), () => p();
  })();
}
function Vh(e, { address: t, args: n, batch: r = !0, event: s, events: o, fromBlock: i, onError: a, onLogs: c, poll: u, pollingInterval: d = e.pollingInterval, strict: f }) {
  const l = typeof u < "u" ? u : typeof i == "bigint" ? !0 : !(e.transport.type === "webSocket" || e.transport.type === "fallback" && e.transport.transports[0].config.type === "webSocket"), h = f ?? !1;
  return l ? (() => {
    const p = q([
      "watchEvent",
      t,
      n,
      r,
      e.uid,
      s,
      d,
      i
    ]);
    return He(p, { onLogs: c, onError: a }, (m) => {
      let g;
      i !== void 0 && (g = i - 1n);
      let w, E = !1;
      const I = sn(async () => {
        if (!E) {
          try {
            w = await R(e, ta, "createEventFilter")({
              address: t,
              args: n,
              event: s,
              events: o,
              strict: h,
              fromBlock: i
            });
          } catch {
          }
          E = !0;
          return;
        }
        try {
          let B;
          if (w)
            B = await R(e, zn, "getFilterChanges")({ filter: w });
          else {
            const v = await R(e, on, "getBlockNumber")({});
            g && g !== v ? B = await R(e, as, "getLogs")({
              address: t,
              args: n,
              event: s,
              events: o,
              fromBlock: g + 1n,
              toBlock: v
            }) : B = [], g = v;
          }
          if (B.length === 0)
            return;
          if (r)
            m.onLogs(B);
          else
            for (const v of B)
              m.onLogs([v]);
        } catch (B) {
          w && B instanceof Qe && (E = !1), m.onError?.(B);
        }
      }, {
        emitOnBegin: !0,
        interval: d
      });
      return async () => {
        w && await R(e, Mn, "uninstallFilter")({ filter: w }), I();
      };
    });
  })() : (() => {
    let p = !0, m = () => p = !1;
    return (async () => {
      try {
        const g = (() => {
          if (e.transport.type === "fallback") {
            const B = e.transport.transports.find((v) => v.config.type === "webSocket");
            return B ? B.value : e.transport;
          }
          return e.transport;
        })(), w = o ?? (s ? [s] : void 0);
        let E = [];
        w && (E = [w.flatMap((v) => Qt({
          abi: [v],
          eventName: v.name,
          args: n
        }))], s && (E = E[0]));
        const { unsubscribe: I } = await g.subscribe({
          params: ["logs", { address: t, topics: E }],
          onData(B) {
            if (!p)
              return;
            const v = B.result;
            try {
              const { eventName: A, args: P } = os({
                abi: w ?? [],
                data: v.data,
                topics: v.topics,
                strict: h
              }), C = Fe(v, { args: P, eventName: A });
              c([C]);
            } catch (A) {
              let P, C;
              if (A instanceof Ot || A instanceof In) {
                if (f)
                  return;
                P = A.abiItem.name, C = A.abiItem.inputs?.some((O) => !("name" in O && O.name));
              }
              const N = Fe(v, {
                args: C ? [] : {},
                eventName: P
              });
              c([N]);
            }
          },
          onError(B) {
            a?.(B);
          }
        });
        m = I, p || m();
      } catch (g) {
        a?.(g);
      }
    })(), () => m();
  })();
}
function Zh(e, { batch: t = !0, onError: n, onTransactions: r, poll: s, pollingInterval: o = e.pollingInterval }) {
  return (typeof s < "u" ? s : e.transport.type !== "webSocket") ? (() => {
    const u = q([
      "watchPendingTransactions",
      e.uid,
      t,
      o
    ]);
    return He(u, { onTransactions: r, onError: n }, (d) => {
      let f;
      const l = sn(async () => {
        try {
          if (!f)
            try {
              f = await R(e, na, "createPendingTransactionFilter")({});
              return;
            } catch (y) {
              throw l(), y;
            }
          const h = await R(e, zn, "getFilterChanges")({ filter: f });
          if (h.length === 0)
            return;
          if (t)
            d.onTransactions(h);
          else
            for (const y of h)
              d.onTransactions([y]);
        } catch (h) {
          d.onError?.(h);
        }
      }, {
        emitOnBegin: !0,
        interval: o
      });
      return async () => {
        f && await R(e, Mn, "uninstallFilter")({ filter: f }), l();
      };
    });
  })() : (() => {
    let u = !0, d = () => u = !1;
    return (async () => {
      try {
        const { unsubscribe: f } = await e.transport.subscribe({
          params: ["newPendingTransactions"],
          onData(l) {
            if (!u)
              return;
            const h = l.result;
            r([h]);
          },
          onError(l) {
            n?.(l);
          }
        });
        d = f, u || d();
      } catch (f) {
        n?.(f);
      }
    })(), () => d();
  })();
}
function Wh(e) {
  const { scheme: t, statement: n, ...r } = e.match(Kh)?.groups ?? {}, { chainId: s, expirationTime: o, issuedAt: i, notBefore: a, requestId: c, ...u } = e.match(Yh)?.groups ?? {}, d = e.split("Resources:")[1]?.split(`
- `).slice(1);
  return {
    ...r,
    ...u,
    ...s ? { chainId: Number(s) } : {},
    ...o ? { expirationTime: new Date(o) } : {},
    ...i ? { issuedAt: new Date(i) } : {},
    ...a ? { notBefore: new Date(a) } : {},
    ...c ? { requestId: c } : {},
    ...d ? { resources: d } : {},
    ...t ? { scheme: t } : {},
    ...n ? { statement: n } : {}
  };
}
const Kh = /^(?:(?<scheme>[a-zA-Z][a-zA-Z0-9+-.]*):\/\/)?(?<domain>[a-zA-Z0-9+-.]*(?::[0-9]{1,5})?) (?:wants you to sign in with your Ethereum account:\n)(?<address>0x[a-fA-F0-9]{40})\n\n(?:(?<statement>.*)\n\n)?/, Yh = /(?:URI: (?<uri>.+))\n(?:Version: (?<version>.+))\n(?:Chain ID: (?<chainId>\d+))\n(?:Nonce: (?<nonce>[a-zA-Z0-9]+))\n(?:Issued At: (?<issuedAt>.+))(?:\nExpiration Time: (?<expirationTime>.+))?(?:\nNot Before: (?<notBefore>.+))?(?:\nRequest ID: (?<requestId>.+))?/;
function Jh(e) {
  const { address: t, domain: n, message: r, nonce: s, scheme: o, time: i = /* @__PURE__ */ new Date() } = e;
  if (n && r.domain !== n || s && r.nonce !== s || o && r.scheme !== o || r.expirationTime && i >= r.expirationTime || r.notBefore && i < r.notBefore)
    return !1;
  try {
    if (!r.address || t && !Ae(r.address, t))
      return !1;
  } catch {
    return !1;
  }
  return !0;
}
async function Xh(e, t) {
  const { address: n, domain: r, message: s, nonce: o, scheme: i, signature: a, time: c = /* @__PURE__ */ new Date(), ...u } = t, d = Wh(s);
  if (!d.address || !Jh({
    address: n,
    domain: r,
    message: d,
    nonce: o,
    scheme: i,
    time: c
  }))
    return !1;
  const l = ua(s);
  return Bs(e, {
    address: d.address,
    hash: l,
    signature: a,
    ...u
  });
}
function Qh(e) {
  return {
    call: (t) => rn(e, t),
    createAccessList: (t) => ea(e, t),
    createBlockFilter: () => Jd(e),
    createContractEventFilter: (t) => hi(e, t),
    createEventFilter: (t) => ta(e, t),
    createPendingTransactionFilter: () => na(e),
    estimateContractGas: (t) => ed(e, t),
    estimateGas: (t) => ss(e, t),
    getBalance: (t) => ji(e, t),
    getBlobBaseFee: () => Xd(e),
    getBlock: (t) => ye(e, t),
    getBlockNumber: (t) => on(e, t),
    getBlockTransactionCount: (t) => Qd(e, t),
    getBytecode: (t) => oo(e, t),
    getChainId: () => Li(e),
    getCode: (t) => oo(e, t),
    getContractEvents: (t) => _i(e, t),
    getEip712Domain: (t) => Ed(e, t),
    getEnsAddress: (t) => Rd(e, t),
    getEnsAvatar: (t) => Wd(e, t),
    getEnsName: (t) => Kd(e, t),
    getEnsResolver: (t) => Yd(e, t),
    getEnsText: (t) => Qi(e, t),
    getFeeHistory: (t) => tl(e, t),
    estimateFeesPerGas: (t) => Lf(e, t),
    getFilterChanges: (t) => zn(e, t),
    getFilterLogs: (t) => nl(e, t),
    getGasPrice: () => ns(e),
    getLogs: (t) => as(e, t),
    getProof: (t) => Nl(e, t),
    estimateMaxPriorityFeePerGas: (t) => Mf(e, t),
    getStorageAt: (t) => Ol(e, t),
    getTransaction: (t) => ls(e, t),
    getTransactionConfirmations: (t) => Cl(e, t),
    getTransactionCount: (t) => Oi(e, t),
    getTransactionReceipt: (t) => kr(e, t),
    multicall: (t) => Fl(e, t),
    prepareTransactionRequest: (t) => Ui(e, t),
    readContract: (t) => Re(e, t),
    sendRawTransaction: (t) => xd(e, t),
    simulate: (t) => Tr(e, t),
    simulateBlocks: (t) => Tr(e, t),
    simulateCalls: (t) => oh(e, t),
    simulateContract: (t) => ld(e, t),
    verifyMessage: (t) => Hh(e, t),
    verifySiweMessage: (t) => Xh(e, t),
    verifyTypedData: (t) => Dh(e, t),
    uninstallFilter: (t) => Mn(e, t),
    waitForTransactionReceipt: (t) => Gh(e, t),
    watchBlocks: (t) => qh(e, t),
    watchBlockNumber: (t) => qa(e, t),
    watchContractEvent: (t) => wd(e, t),
    watchEvent: (t) => Vh(e, t),
    watchPendingTransactions: (t) => Zh(e, t)
  };
}
function ep(e) {
  const { key: t = "public", name: n = "Public Client" } = e;
  return Bd({
    ...e,
    key: t,
    name: n,
    type: "publicClient"
  }).extend(Qh);
}
const tp = /* @__PURE__ */ ul({
  id: 56,
  name: "BNB Smart Chain",
  nativeCurrency: {
    decimals: 18,
    name: "BNB",
    symbol: "BNB"
  },
  rpcUrls: {
    default: { http: ["https://56.rpc.thirdweb.com"] }
  },
  blockExplorers: {
    default: {
      name: "BscScan",
      url: "https://bscscan.com",
      apiUrl: "https://api.bscscan.com/api"
    }
  },
  contracts: {
    multicall3: {
      address: "0xca11bde05977b3631167028862be2a173976ca11",
      blockCreated: 15921452
    }
  }
}), np = "dfp.language";
function rp() {
  try {
    return typeof window < "u" && window.localStorage.getItem(np) === "en" ? "en" : "zh-CN";
  } catch {
    return "zh-CN";
  }
}
rp();
const sp = "0xcd4e721Fc418f4D723C04c71e8d8EcCb75C3CD34", Io = "0xfA81C13f979f0dff4A40B68c4aba147fA0723333", op = "0x97f35B4631F4FFBF8050B17fAd6579D6F60A289D", ip = "0x76f91d77f19a305f7d87590baf1a12abd7b3ec071550fe4cee45b1f6040835db", ap = "0x95C086d7fE28AdD842ee220fef225a777474d781", Va = "0x1906c1d672b88cd1b9ac7593301ca990f94eae07", cp = "0xd9C500DfF816a1Da21A48A732d3498Bf09dc9AEB", So = da("650000000"), ko = "0xa0FfB9c1CE1Fe56963B0321B32E7A0302114058b", To = "0xd0737C9762912dD34c3271197E362Aa736Df0926", up = "0x3F7146D3D234Ed4C2021DE1A5B14da8754e6C577", ct = Te([
  "function listed() view returns (bool)",
  "function listingPending() view returns (bool)",
  "function bondingCurveSupply() view returns (uint256)",
  "function getBuyFeeRatios() view returns (uint256, uint256)",
  "function v4PoolId() view returns (bytes32)",
  "function decimals() view returns (uint8)"
]), No = Te([
  "function createdTokens(address token) view returns (bool)",
  "function getBuyAmountByValue(uint256 supply, uint256 value) view returns (uint256)"
]), un = "address currency0, address currency1, address hooks, address poolManager, uint24 fee, bytes32 parameters", fp = Te([
  `function poolIdToPoolKey(bytes32 id) view returns ((${un}))`
]), Oo = Ue(`(${un})`), _r = "address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks";
function dp(e, t, n) {
  const r = e.route;
  if (!r || t <= 0n || t > e.out || n <= 0n)
    throw new Error("Invalid direct buy");
  const { router: s, key: o, token: i, amount: a } = r, c = s === Va ? _r : un, [u] = en(Ue(`(${c})`), o), d = J(
    Ue(`((${c}),bool,uint128,uint128,bytes)`),
    [[u, !0, a, t, "0x"]]
  ), f = J(Ue("bytes,bytes[]"), [
    "0x060c0f",
    [
      d,
      J(Ue("address,uint256"), [
        Q,
        a
      ]),
      J(Ue("address,uint256"), [
        i,
        t
      ])
    ]
  ]);
  return {
    to: s,
    value: a,
    data: pe({
      abi: Te(["function execute(bytes,bytes[],uint256) payable"]),
      functionName: "execute",
      args: ["0x10", [f], n]
    })
  };
}
const lp = Ue(
  `(address quoter, (${un}) pool)`
), hp = Te([
  "function quoteBuy(address token, uint8 sourceType, bytes sourceData, uint256 amount) returns (uint256)"
]);
async function pp(e, t, n, r = !1) {
  const s = Ae(t, Io) ? op : sp, o = e.chain?.contracts?.multicall3;
  if (e.chain?.id !== 56 || o?.address.toLowerCase() !== "0xca11bde05977b3631167028862be2a173976ca11")
    throw new Error("BSC Multicall3 is required");
  const i = await e.getBlockNumber({ cacheTime: 0 });
  if (BigInt(o.blockCreated ?? 0) > i)
    throw new Error("Multicall3 is unavailable at the current block");
  const a = {
    blockNumber: i,
    multicallAddress: o.address,
    allowFailure: !1
  }, [
    c,
    u,
    d,
    f,
    l,
    [h, y],
    b
  ] = await e.multicall({
    ...a,
    contracts: [
      {
        address: s,
        abi: No,
        functionName: "createdTokens",
        args: [t]
      },
      { address: t, abi: ct, functionName: "listed" },
      { address: t, abi: ct, functionName: "listingPending" },
      { address: t, abi: ct, functionName: "decimals" },
      { address: t, abi: ct, functionName: "bondingCurveSupply" },
      { address: t, abi: ct, functionName: "getBuyFeeRatios" },
      { address: t, abi: ct, functionName: "v4PoolId" }
    ]
  });
  if (!c || d) throw new Error("Token market unavailable");
  if (r && !u) {
    if (!Ae(t, Io)) throw new Error("NO_EXTERNAL_POOL");
    const g = {
      currency0: Q,
      currency1: t,
      fee: 2500,
      tickSpacing: 25,
      hooks: Q
    }, w = J(Ue(`(${_r})`), [
      g
    ]);
    if (G(w) !== ip) throw new Error("Unexpected Uniswap pool");
    const [[E]] = await e.multicall({
      ...a,
      contracts: [
        {
          address: ap,
          abi: Te([
            `function quoteExactInputSingle(((${_r}),bool,uint128,bytes)) returns (uint256,uint256)`
          ]),
          functionName: "quoteExactInputSingle",
          args: [[g, !0, n, "0x"]]
        }
      ]
    });
    if (E <= 0n) throw new Error("Empty quote");
    return { out: E, decimals: f, route: { router: Va, key: w, token: t, amount: n } };
  }
  if (!u) {
    if (h + y >= 10000n || l >= So)
      throw new Error("Invalid curve state");
    const g = n - n * h / 10000n - n * y / 10000n, [w] = await e.multicall({
      ...a,
      contracts: [
        {
          address: s,
          abi: No,
          functionName: "getBuyAmountByValue",
          args: [l, g]
        }
      ]
    }), E = So - l;
    return { out: w < E ? w : E, decimals: f };
  }
  if (b === Bl) throw new Error("Missing token pool");
  const [p] = await e.multicall({
    ...a,
    contracts: [
      {
        address: ko,
        abi: fp,
        functionName: "poolIdToPoolKey",
        args: [b]
      }
    ]
  });
  if (!Ae(p.currency0, Q) || !Ae(p.currency1, t) || !Ae(p.poolManager, ko) || G(J(Oo, [p])) !== b)
    throw new Error("Token pool does not match the configured market");
  if (r) {
    const [[g]] = await e.multicall({
      ...a,
      contracts: [
        {
          address: To,
          abi: Te([
            `function quoteExactInputSingle(((${un}),bool,uint128,bytes)) returns (uint256,uint256)`
          ]),
          functionName: "quoteExactInputSingle",
          args: [[p, !0, n, "0x"]]
        }
      ]
    });
    if (g <= 0n) throw new Error("Empty quote");
    return {
      out: g,
      decimals: f,
      route: {
        router: cp,
        key: J(Oo, [p]),
        token: t,
        amount: n
      }
    };
  }
  const [m] = await e.multicall({
    ...a,
    contracts: [
      {
        address: up,
        abi: hp,
        functionName: "quoteBuy",
        args: [
          t,
          3,
          J(lp, [{ quoter: To, pool: p }]),
          n
        ]
      }
    ]
  });
  return { out: m, decimals: f };
}
const [bp, mp, Hr] = process.argv.slice(2), Ps = ii(bp);
if (![
  "0xfa81c13f979f0dff4a40b68c4aba147fa0723333",
  "0x935fb3d106c259840d4abe96351867fb63123333"
].includes(Ps.toLowerCase()))
  throw new Error("Unknown game token");
const Za = ep({
  chain: tp,
  transport: Od(process.env.BSC_RPC_URL || "https://bsc-rpc.publicnode.com")
});
if (await Za.getChainId() !== 56) throw new Error("Wrong chain");
const As = da(mp);
if (As <= 0n) throw new Error("Positive BNB required");
const yn = await pp(Za, Ps, As, !0), Wa = BigInt(Math.floor(Date.now() / 1e3) + 180), yp = Hr ? dp(yn, BigInt(Hr), Wa) : void 0;
console.log(
  JSON.stringify(
    {
      chainId: 56,
      token: Ps,
      amount: As,
      expectedOut: yn.out,
      decimals: yn.decimals,
      router: yn.route?.router,
      minimumRaw: Hr,
      deadline: Wa,
      transaction: yp
    },
    (e, t) => typeof t == "bigint" ? String(t) : t
  )
);
