import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { X, Plus, RefreshCcw, Copy } from "lucide-react";
import {
  LineChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceArea,
  ReferenceDot,
} from "recharts";

// ---------- Types ----------

type Leg = {
  id: string;
  type: "call" | "put";
  position: "long" | "short";
  strike: number; // K
  premium: number; // option price
  quantity: number; // contracts; payoff scaled linearly
};

type BEPoint = { kind: "point"; x: number };
type BEInterval = { kind: "interval"; a: number; b: number };
export type BE = BEPoint | BEInterval;

// ---------- Utilities ----------

const newId = () => Math.random().toString(36).slice(2, 9);

function payoffForLeg(spot: number, leg: Leg, includePremium: boolean) {
  const sign = leg.position === "long" ? 1 : -1;
  const intrinsic = leg.type === "call" ? Math.max(spot - leg.strike, 0) : Math.max(leg.strike - spot, 0);
  const premiumAdj = includePremium ? (leg.position === "long" ? -leg.premium : leg.premium) : 0;
  return (sign * intrinsic + premiumAdj) * leg.quantity;
}

function sumPayoff(spot: number, legs: Leg[], includePremium: boolean) {
  return legs.reduce((acc, leg) => acc + payoffForLeg(spot, leg, includePremium), 0);
}

function linspace(start: number, end: number, n: number) {
  const arr: number[] = [];
  const step = (end - start) / Math.max(1, n - 1);
  for (let i = 0; i < n; i++) arr.push(start + i * step);
  return arr;
}

function breakevenSetsFromGrid(xs: number[], ys: number[], tolMult: number): BE[] {
  const out: BE[] = [];
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return out;

  const yAbsMax = ys.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const baseTol = Math.max(1e-6, 0.001 * (yAbsMax + 1)); // adaptive base tolerance
  const tol = Math.max(1e-6, tolMult * baseTol); // user-widened tolerance

  const interpXAtY = (x1: number, y1: number, x2: number, y2: number, yTarget = 0) => {
    const dy = y2 - y1;
    if (Math.abs(dy) < 1e-12) return (x1 + x2) / 2;
    const t = (yTarget - y1) / dy;
    return x1 + t * (x2 - x1);
  };

  // 1) sign-change points (always detect regardless of tol)
  for (let i = 1; i < n; i++) {
    const y1 = ys[i - 1];
    const y2 = ys[i];
    if ((y1 < 0 && y2 > 0) || (y1 > 0 && y2 < 0)) {
      const x0 = interpXAtY(xs[i - 1], y1, xs[i], y2, 0);
      out.push({ kind: "point", x: Number(x0.toFixed(6)) });
    }
  }

  // 2) near-zero intervals |y| <= tol
  let i = 0;
  while (i < n) {
    if (Math.abs(ys[i]) <= tol) {
      let j = i;
      while (j + 1 < n && Math.abs(ys[j + 1]) <= tol) j++;
      let a = xs[i];
      if (i > 0) a = interpXAtY(xs[i - 1], ys[i - 1], xs[i], ys[i], 0);
      let b = xs[j];
      if (j + 1 < n) b = interpXAtY(xs[j], ys[j], xs[j + 1], ys[j + 1], 0);
      if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
        out.push({ kind: "interval", a: Number(a.toFixed(6)), b: Number(b.toFixed(6)) });
      }
      i = j + 1;
    } else {
      i++;
    }
  }

  // 3) merge/clean
  out.sort((p, q) => {
    const ax = p.kind === "point" ? p.x : p.a;
    const bx = q.kind === "point" ? q.x : q.a;
    return ax - bx;
  });

  const merged: BE[] = [];
  const close = (a: number, b: number) => Math.abs(a - b) <= 1e-3 * (1 + Math.max(Math.abs(a), Math.abs(b)));

  for (const item of out) {
    const last = merged[merged.length - 1];
    if (!last) { merged.push(item); continue; }

    if (last.kind === "interval" && item.kind === "interval") {
      if (close(last.b, item.a) || item.a <= last.b) last.b = Math.max(last.b, item.b); else merged.push(item);
    } else if (last.kind === "interval" && item.kind === "point") {
      if (item.x >= last.a && item.x <= last.b) { /* absorb */ }
      else if (close(item.x, last.b)) last.b = item.x;
      else if (close(item.x, last.a)) last.a = item.x;
      else merged.push(item);
    } else if (last.kind === "point" && item.kind === "interval") {
      const lx = last.x;
      if (item.a <= lx && lx <= item.b) merged[merged.length - 1] = item;
      else if (close(lx, item.a) || close(lx, item.b)) merged[merged.length - 1] = item;
      else merged.push(item);
    } else {
      // point-point
      if (!close(last.x, (item as BEPoint).x)) merged.push(item);
    }
  }

  return merged;
}

function round2(x: number) {
  return Number.isFinite(x) ? Number((Math.round(x * 100) / 100).toFixed(2)) : x;
}

// ---------- Presets ----------

type Preset = { name: string; legs: Omit<Leg, "id">[] };

function makeLeg(partial: Omit<Leg, "id">): Leg {
  return { id: newId(), ...partial } as Leg;
}

const PRESETS: Preset[] = [
  { name: "Long Call", legs: [{ type: "call", position: "long", strike: 100, premium: 5, quantity: 1 }] },
  { name: "Long Put", legs: [{ type: "put", position: "long", strike: 100, premium: 5, quantity: 1 }] },
  {
    name: "Bull Call Spread",
    legs: [
      { type: "call", position: "long", strike: 100, premium: 7, quantity: 1 },
      { type: "call", position: "short", strike: 110, premium: 3, quantity: 1 },
    ],
  },
  {
    name: "Bear Put Spread",
    legs: [
      { type: "put", position: "long", strike: 110, premium: 8, quantity: 1 },
      { type: "put", position: "short", strike: 100, premium: 4, quantity: 1 },
    ],
  },
  {
    name: "Straddle",
    legs: [
      { type: "call", position: "long", strike: 100, premium: 6, quantity: 1 },
      { type: "put", position: "long", strike: 100, premium: 6, quantity: 1 },
    ],
  },
  {
    name: "Strangle",
    legs: [
      { type: "call", position: "long", strike: 105, premium: 4, quantity: 1 },
      { type: "put", position: "long", strike: 95, premium: 4, quantity: 1 },
    ],
  },
  {
    name: "Butterfly (Calls)",
    legs: [
      { type: "call", position: "long", strike: 95, premium: 7, quantity: 1 },
      { type: "call", position: "short", strike: 100, premium: 5, quantity: 2 },
      { type: "call", position: "long", strike: 105, premium: 3, quantity: 1 },
    ],
  },
  {
    name: "Iron Condor",
    legs: [
      { type: "put", position: "short", strike: 95, premium: 3, quantity: 1 },
      { type: "put", position: "long", strike: 90, premium: 1, quantity: 1 },
      { type: "call", position: "short", strike: 105, premium: 3, quantity: 1 },
      { type: "call", position: "long", strike: 110, premium: 1, quantity: 1 },
    ],
  },
  {
    name: "Box Spread",
    legs: [
      { type: "call", position: "long", strike: 100, premium: 7, quantity: 1 },
      { type: "call", position: "short", strike: 110, premium: 4, quantity: 1 },
      { type: "put", position: "long", strike: 110, premium: 6, quantity: 1 },
      { type: "put", position: "short", strike: 100, premium: 3, quantity: 1 },
    ],
  },
];

// ---------- Main Component ----------

export default function OptionPayoffPractice() {
  const [legs, setLegs] = useState<Leg[]>([
    makeLeg({ type: "call", position: "long", strike: 100, premium: 5, quantity: 1 }),
  ]);
  const [includePremium, setIncludePremium] = useState(true);
  const [sMin, setSMin] = useState(50);
  const [sMax, setSMax] = useState(150);
  const [steps, setSteps] = useState(201);
  const [spotMarker, setSpotMarker] = useState<number | null>(100);
  // New: user controls
  const [beTolMult, setBeTolMult] = useState<number>(3); // widen tolerance (1 = old base)
  const [beSummaryLimit, setBeSummaryLimit] = useState<number>(2); // show first N items in Summary

  const xs = useMemo(() => linspace(sMin, sMax, steps), [sMin, sMax, steps]);
  const ys = useMemo(() => xs.map((s) => sumPayoff(s, legs, includePremium)), [xs, legs, includePremium]);
  const breakevens = useMemo(() => breakevenSetsFromGrid(xs, ys, beTolMult), [xs, ys, beTolMult]);
  const data = useMemo(() => xs.map((s, i) => ({ S: s, PnL: ys[i] })), [xs, ys]);

  const beIntervals = useMemo(() => breakevens.filter(b => b.kind === "interval") as BEInterval[], [breakevens]);
  const bePoints = useMemo(() => breakevens.filter(b => b.kind === "point") as BEPoint[], [breakevens]);
  const uniqueStrikes = useMemo(() => Array.from(new Set(legs.map(l => l.strike))), [legs]);

  const stats = useMemo(() => {
    const max = Math.max(...ys);
    const min = Math.min(...ys);
    const upRef = ys[Math.floor(ys.length * 0.8)] ?? 0;
    const dnRef = ys[Math.floor(ys.length * 0.2)] ?? 0;
    const isUnboundedUp = ys[ys.length - 1] > upRef + Math.abs(upRef) * 0.5;
    const isUnboundedDown = ys[0] < dnRef - Math.abs(dnRef) * 0.5;
    return { max, min, isUnboundedUp, isUnboundedDown };
  }, [ys]);

  function updateLeg(id: string, patch: Partial<Leg>) {
    setLegs((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  function addLeg() {
    setLegs((prev) => [
      ...prev,
      makeLeg({ type: "call", position: "long", strike: 100, premium: 5, quantity: 1 }),
    ]);
  }

  function removeLeg(id: string) {
    setLegs((prev) => prev.filter((l) => l.id !== id));
  }

  function loadPreset(p: Preset) {
    setLegs(p.legs.map((x) => makeLeg(x)));
  }

  function resetAll() {
    setLegs([makeLeg({ type: "call", position: "long", strike: 100, premium: 5, quantity: 1 })]);
    setIncludePremium(true);
    setSMin(50);
    setSMax(150);
    setSteps(201);
    setSpotMarker(100);
    setBeTolMult(3);
    setBeSummaryLimit(2);
  }

  function copyStateToClipboard() {
    const payload = { includePremium, sMin, sMax, steps, spotMarker, legs, beTolMult, beSummaryLimit };
    if (navigator.clipboard && (navigator.clipboard as any).writeText) {
      (navigator.clipboard as any).writeText(JSON.stringify(payload, null, 2));
    }
  }

  // ---------- Lightweight in-app tests ----------
  type TestRes = { name: string; pass: boolean; note?: string };
  const tests: TestRes[] = useMemo(() => {
    const res: TestRes[] = [];
    try {
      // 1) Long call payoff with premiums
      const lc: Leg = { id: "t1", type: "call", position: "long", strike: 100, premium: 5, quantity: 1 };
      const p1 = payoffForLeg(120, lc, true);
      res.push({ name: "Long call payoff @120 (K=100, prem=5)", pass: Math.abs(p1 - 15) < 1e-9, note: "got " + p1 });

      // 2) Short put qty=2 receives premium
      const sp: Leg = { id: "t2", type: "put", position: "short", strike: 100, premium: 4, quantity: 2 };
      const p2 = payoffForLeg(120, sp, true);
      res.push({ name: "Short put x2 payoff @120 (prem=4)", pass: Math.abs(p2 - 8) < 1e-9, note: "got " + p2 });

      // 3) Bull call spread intrinsic cap (ignore premium)
      const l1: Leg = { id: "t3a", type: "call", position: "long", strike: 100, premium: 7, quantity: 1 };
      const s1: Leg = { id: "t3b", type: "call", position: "short", strike: 110, premium: 3, quantity: 1 };
      const p3 = sumPayoff(200, [l1, s1], false);
      res.push({ name: "Bull call spread intrinsic cap", pass: Math.abs(p3 - 10) < 1e-9, note: "got " + p3 });

      // 4) Breakeven point for long call with premium (should be ~105)
      const xs4 = linspace(80, 130, 51);
      const ys4 = xs4.map((S) => sumPayoff(S, [lc], true));
      const be4All = breakevenSetsFromGrid(xs4, ys4, 3);
      const be4Pts = be4All.filter(b => b.kind === "point") as BEPoint[];
      const pass4 = be4Pts.length === 1 && Math.abs(be4Pts[0].x - 105) < 1e-6;
      res.push({ name: "BE point for long call (K=100,p=5)", pass: pass4, note: "got " + be4Pts.map(b=>b.x.toFixed(2)).join(",") });

      // 5) Breakeven interval for zero net payoff across range (long and short same call, ignore premiums)
      const xs5 = linspace(80, 120, 41);
      const ys5 = xs5.map((S) => sumPayoff(S, [
        { id: "a", type: "call", position: "long", strike: 100, premium: 0, quantity: 1 },
        { id: "b", type: "call", position: "short", strike: 100, premium: 0, quantity: 1 },
      ], false));
      const be5All = breakevenSetsFromGrid(xs5, ys5, 3);
      const be5Ints = be5All.filter(b => b.kind === "interval") as BEInterval[];
      const pass5 = be5Ints.length >= 1 && be5Ints.some(iv => iv.a <= 80.5 && iv.b >= 119.5);
      res.push({ name: "BE interval when payoff === 0", pass: pass5, note: be5Ints.map(iv=>"[" + iv.a.toFixed(1) + "-" + iv.b.toFixed(1) + "]").join(" ") });

      // 6) Straddle BE should be two points around K
      const stradLegs: Leg[] = [
        { id: "s1", type: "call", position: "long", strike: 100, premium: 6, quantity: 1 },
        { id: "s2", type: "put", position: "long", strike: 100, premium: 6, quantity: 1 },
      ];
      const xs6 = linspace(60, 140, 81);
      const ys6 = xs6.map(S => sumPayoff(S, stradLegs, true));
      const be6All = breakevenSetsFromGrid(xs6, ys6, 3);
      const be6Pts = be6All.filter(b => b.kind === "point") as BEPoint[];
      const p6 = be6Pts.length === 2 &&
        be6Pts.some(b => Math.abs(b.x - 88) < 1e-6) &&
        be6Pts.some(b => Math.abs(b.x - 112) < 1e-6);
      res.push({ name: "Straddle BE points (K=100, prem=6+6)", pass: p6, note: "got " + be6Pts.map(b=>b.x.toFixed(2)).join(",") });

      // 7) Interval merge sanity: whole range zero -> single merged interval
      const xs7 = [0, 1, 2, 3, 4, 5, 6];
      const ys7 = [0, 0, 0, 0, 0, 0, 0];
      const be7All = breakevenSetsFromGrid(xs7, ys7, 3);
      const be7Ints = be7All.filter(b => b.kind === "interval") as BEInterval[];
      const p7 = be7Ints.length === 1 && be7Ints[0].a <= 0 && be7Ints[0].b >= 6;
      res.push({ name: "Interval merge (full zero)", pass: p7, note: be7Ints.length ? "[" + be7Ints[0].a + "-" + be7Ints[0].b + "]" : "none" });

      // 8) Iron Condor max profit sanity (net credit)
      const icLegs: Leg[] = [
        { id: "ic1", type: "put", position: "short", strike: 95, premium: 3, quantity: 1 },
        { id: "ic2", type: "put", position: "long", strike: 90, premium: 1, quantity: 1 },
        { id: "ic3", type: "call", position: "short", strike: 105, premium: 3, quantity: 1 },
        { id: "ic4", type: "call", position: "long", strike: 110, premium: 1, quantity: 1 },
      ];
      const xs8 = linspace(80, 120, 41);
      const ys8 = xs8.map(S => sumPayoff(S, icLegs, true));
      const max8 = Math.max(...ys8);
      const ok8 = Math.abs(max8 - 4) < 1e-9; // 3-1 + 3-1 = 4
      res.push({ name: "Iron Condor max profit equals net credit", pass: ok8, note: "got " + max8 });
    } catch (e: any) {
      res.push({ name: "Tests crashed", pass: false, note: String(e?.message || e) });
    }
    return res;
  }, []);

  const allPass = tests.every(t => t.pass);

  // Summary text: show first N items, then "+k more"
  const beSummaryList = useMemo(() => breakevens.slice(0, Math.max(0, beSummaryLimit)), [breakevens, beSummaryLimit]);
  const beSummaryMore = Math.max(0, breakevens.length - Math.max(0, beSummaryLimit));

  return (
    <div className="min-h-screen w-full bg-neutral-50 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">Option Payoff Practice</h1>
          <div className="flex gap-2">
            <Button variant="outline" onClick={resetAll} className="gap-2"><RefreshCcw className="h-4 w-4"/>Reset</Button>
            <Button variant="outline" onClick={copyStateToClipboard} className="gap-2"><Copy className="h-4 w-4"/>Copy setup</Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Controls */}
          <div className="lg:col-span-1 space-y-6">
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">Price Range & Settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Spot min (S_min)</Label>
                    <Input type="number" value={sMin} onChange={(e) => setSMin(Number(e.target.value))} />
                  </div>
                  <div>
                    <Label>Spot max (S_max)</Label>
                    <Input type="number" value={sMax} onChange={(e) => setSMax(Number(e.target.value))} />
                  </div>
                  <div>
                    <Label>Grid steps</Label>
                    <Input type="number" value={steps} onChange={(e) => setSteps(Number(e.target.value))} />
                  </div>
                  <div>
                    <Label>Spot marker</Label>
                    <Input type="number" value={spotMarker ?? ""} placeholder="optional" onChange={(e) => setSpotMarker(e.target.value === "" ? null : Number(e.target.value))} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>BE tolerance multiplier</Label>
                    <Input type="number" min={1} step={0.5} value={beTolMult} onChange={(e) => setBeTolMult(Math.max(1, Number(e.target.value)))} />
                    <div className="text-xs text-muted-foreground mt-1">Larger = wider near-zero interval detection.</div>
                  </div>
                  <div>
                    <Label>Summary: show first N BE</Label>
                    <Input type="number" min={0} step={1} value={beSummaryLimit} onChange={(e) => setBeSummaryLimit(Math.max(0, Math.floor(Number(e.target.value))))} />
                    <div className="text-xs text-muted-foreground mt-1">Chart shows all. Summary truncates to N.</div>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border p-3">
                  <div className="space-y-1">
                    <div className="text-sm font-medium">Include premiums in P&L</div>
                    <div className="text-xs text-muted-foreground">Toggle to add/subtract premiums from payoff.</div>
                  </div>
                  <Switch checked={includePremium} onCheckedChange={setIncludePremium} />
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">Add / Edit Legs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {legs.map((leg) => (
                  <div key={leg.id} className="rounded-2xl border p-3 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-sm font-medium">Leg</div>
                      <Button variant="ghost" size="icon" onClick={() => removeLeg(leg.id)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label>Type</Label>
                        <Select value={leg.type} onValueChange={(v) => updateLeg(leg.id, { type: v as any })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="call">Call</SelectItem>
                            <SelectItem value="put">Put</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Position</Label>
                        <Select value={leg.position} onValueChange={(v) => updateLeg(leg.id, { position: v as any })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="long">Long</SelectItem>
                            <SelectItem value="short">Short</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Strike (K)</Label>
                        <Input type="number" value={leg.strike} onChange={(e) => updateLeg(leg.id, { strike: Number(e.target.value) })} />
                      </div>
                      <div>
                        <Label>Premium</Label>
                        <Input type="number" value={leg.premium} onChange={(e) => updateLeg(leg.id, { premium: Number(e.target.value) })} />
                      </div>
                      <div>
                        <Label>Quantity</Label>
                        <Input type="number" value={leg.quantity} onChange={(e) => updateLeg(leg.id, { quantity: Number(e.target.value) })} />
                      </div>
                    </div>
                  </div>
                ))}
                <Button variant="secondary" className="w-full gap-2" onClick={addLeg}><Plus className="h-4 w-4"/>Add leg</Button>
              </CardContent>
            </Card>

            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">Quick Presets</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PRESETS.map((p) => (
                  <Button key={p.name} variant="outline" onClick={() => loadPreset(p)}>{p.name}</Button>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Right: Chart & Stats */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">Payoff at Expiration</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[420px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data} margin={{ left: 12, right: 24, top: 12, bottom: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="S" type="number" domain={[sMin, sMax]} tickCount={10} tickFormatter={(v) => String(round2(v))} />
                      <YAxis tickFormatter={(v) => String(round2(v))} />
                      <Tooltip formatter={(v: any) => round2(Number(v))} labelFormatter={(x: any) => "S = " + String(round2(Number(x)))} />
                      <ReferenceLine y={0} strokeDasharray="4 2" />
                      {spotMarker !== null ? <ReferenceLine x={spotMarker} strokeDasharray="4 2" /> : null}
                      {/* Mark all strikes */}
                      {uniqueStrikes.map((k) => (
                        <ReferenceLine key={"K-" + k} x={k} strokeOpacity={0.2} />
                      ))}
                      {/* Shade breakeven intervals */}
                      {beIntervals.map((b, idx) => (
                        <ReferenceArea key={"be-int-" + idx} x1={b.a} x2={b.b} y1={Number.NEGATIVE_INFINITY} y2={Number.POSITIVE_INFINITY} opacity={0.05} />
                      ))}
                      {/* Point markers */}
                      {bePoints.map((b, idx) => (
                        <React.Fragment key={"be-pt-" + idx}>
                          <ReferenceLine x={b.x} strokeDasharray="2 2" strokeOpacity={0.6} />
                          <ReferenceDot x={b.x} y={0} r={3} isFront />
                        </React.Fragment>
                      ))}
                      <Line type="monotone" dataKey="PnL" dot={false} strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Tabs defaultValue="summary">
              <TabsList>
                <TabsTrigger value="summary">Summary</TabsTrigger>
                <TabsTrigger value="legs">Leg details</TabsTrigger>
                <TabsTrigger value="formulas">Formulas</TabsTrigger>
                <TabsTrigger value="tests">Tests</TabsTrigger>
              </TabsList>
              <TabsContent value="summary">
                <Card className="shadow-sm">
                  <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-2xl border p-3">
                      <div className="text-xs text-muted-foreground">Breakeven(s)</div>
                      <div className="mt-1 text-lg font-semibold">
                        {beSummaryList.length ? beSummaryList.map((b) => b.kind === "point" ? (b as BEPoint).x.toFixed(2) : "[" + (b as BEInterval).a.toFixed(2) + "-" + (b as BEInterval).b.toFixed(2) + "]").join(", ") : "-"}
                        {beSummaryMore > 0 ? " +" + beSummaryMore + " more" : ""}
                      </div>
                    </div>
                    <div className="rounded-2xl border p-3">
                      <div className="text-xs text-muted-foreground">Max Profit</div>
                      <div className="mt-1 text-lg font-semibold">{stats.isUnboundedUp ? "Unbounded Up" : round2(stats.max)}</div>
                    </div>
                    <div className="rounded-2xl border p-3">
                      <div className="text-xs text-muted-foreground">Max Loss</div>
                      <div className="mt-1 text-lg font-semibold">{stats.isUnboundedDown ? "Unbounded Down" : round2(stats.min)}</div>
                    </div>
                    <div className="rounded-2xl border p-3">
                      <div className="text-xs text-muted-foreground">Current P&L @ Spot</div>
                      <div className="mt-1 text-lg font-semibold">{spotMarker !== null ? round2(sumPayoff(spotMarker, legs, includePremium)) : "-"}</div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
              <TabsContent value="legs">
                <Card className="shadow-sm">
                  <CardContent className="p-4 space-y-2">
                    {legs.map((l, i) => (
                      <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
                        <div className="text-sm font-medium">{(i + 1) + ". " + l.position.toUpperCase() + " " + l.type.toUpperCase()}</div>
                        <div className="text-sm text-muted-foreground">{"K = " + l.strike + ", premium = " + l.premium + ", qty = " + l.quantity}</div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </TabsContent>
              <TabsContent value="formulas">
                <Card className="shadow-sm">
                  <CardContent className="p-4 space-y-3 text-sm leading-6">
                    <div><b>Single Call:</b> long: max(S - K, 0) - premium; short: -max(S - K, 0) + premium.</div>
                    <div><b>Single Put:</b> long: max(K - S, 0) - premium; short: -max(K - S, 0) + premium.</div>
                    <div><b>Bull Call Spread:</b> long C(K1) + short C(K2).</div>
                    <div><b>Bear Put Spread:</b> long P(K2) + short P(K1).</div>
                    <div><b>Straddle:</b> long C(K) + long P(K).</div>
                    <div><b>Strangle:</b> long C(K2) + long P(K1), K1 &lt; K2.</div>
                    <div><b>Butterfly (calls):</b> long C(K1) - 2*short C(K2) + long C(K3).</div>
                    <div><b>Iron Condor:</b> short P(K2) + long P(K1) + short C(K3) + long C(K4).</div>
                    <div><b>Box Spread:</b> bull call + bear put &#8594; constant payoff = K2 - K1 (excluding discounting).</div>
                  </CardContent>
                </Card>
              </TabsContent>
              <TabsContent value="tests">
                <Card className="shadow-sm">
                  <CardHeader>
                    <CardTitle className="text-base">Built-in Tests {allPass ? "PASS" : "FAIL"}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 space-y-2 text-sm">
                    {tests.map((t, idx) => {
                      const cls = "rounded-xl border p-3 " + (t.pass ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200");
                      return (
                        <div key={idx} className={cls}>
                          <div className="font-medium">{(t.pass ? "PASS" : "FAIL") + " - " + t.name}</div>
                          {t.note ? <div className="text-xs text-muted-foreground mt-1">{t.note}</div> : null}
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </div>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">How to use</CardTitle>
          </CardHeader>
          <CardContent className="prose max-w-none text-sm">
            <ul className="list-disc pl-5">
              <li>Choose <b>Quick Presets</b> or build legs in <b>Add / Edit Legs</b>.</li>
              <li>Toggle <b>Include premiums</b> to include or exclude premiums in P&L.</li>
              <li>Set price range and steps. Use <b>Spot marker</b> to read instant P&L at a price.</li>
              <li>Set <b>BE tolerance multiplier</b> to widen or narrow near-zero intervals. Chart always shows all BEs.</li>
              <li>Set <b>Summary: first N BE</b> to keep the summary concise; the chart shows all points/intervals.</li>
              <li>Open <b>Tests</b> for built-in checks. If behavior differs from your expectation, tell me the exact expected behavior and I will align logic & tests.</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
