import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { X, Plus, RefreshCcw } from "lucide-react";
import {
  LineChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

// Types
type Leg = {
  id: string;
  type: "call" | "put";
  position: "long" | "short";
  strike: number;
  premium: number;
  quantity: number;
};

// Utilities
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

function round2(x: number) {
  return Number.isFinite(x) ? Number((Math.round(x * 100) / 100).toFixed(2)) : x;
}

// Presets
type Preset = { name: string; legs: Omit<Leg, "id">[] };

function makeLeg(partial: Omit<Leg, "id">): Leg {
  return { id: newId(), ...partial };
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
    name: "Straddle",
    legs: [
      { type: "call", position: "long", strike: 100, premium: 6, quantity: 1 },
      { type: "put", position: "long", strike: 100, premium: 6, quantity: 1 },
    ],
  },
];

export default function SimpleOptionCalculator() {
  const [legs, setLegs] = useState<Leg[]>([
    makeLeg({ type: "call", position: "long", strike: 100, premium: 5, quantity: 1 }),
  ]);
  const [includePremium, setIncludePremium] = useState(true);
  const [sMin, setSMin] = useState(50);
  const [sMax, setSMax] = useState(150);
  const [steps, setSteps] = useState(101);

  const xs = useMemo(() => linspace(sMin, sMax, steps), [sMin, sMax, steps]);
  const ys = useMemo(() => xs.map((s) => sumPayoff(s, legs, includePremium)), [xs, legs, includePremium]);
  const data = useMemo(() => xs.map((s, i) => ({ S: s, PnL: ys[i] })), [xs, ys]);

  const stats = useMemo(() => {
    const max = Math.max(...ys);
    const min = Math.min(...ys);
    return { max, min };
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
    setSteps(101);
  }

  return (
    <div className="min-h-screen w-full bg-gray-50 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-gray-900">Option Payoff Calculator</h1>
          <Button variant="outline" onClick={resetAll} className="gap-2">
            <RefreshCcw className="h-4 w-4"/>Reset
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Controls */}
          <div className="lg:col-span-1 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Min Price</Label>
                    <Input type="number" value={sMin} onChange={(e) => setSMin(Number(e.target.value))} />
                  </div>
                  <div>
                    <Label>Max Price</Label>
                    <Input type="number" value={sMax} onChange={(e) => setSMax(Number(e.target.value))} />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <Label>Include Premiums</Label>
                  <input 
                    type="checkbox" 
                    checked={includePremium} 
                    onChange={(e) => setIncludePremium(e.target.checked)}
                    className="h-4 w-4"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Option Legs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {legs.map((leg) => (
                  <div key={leg.id} className="border rounded-lg p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Leg</span>
                      <Button variant="ghost" size="icon" onClick={() => removeLeg(leg.id)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label>Type</Label>
                        <select 
                          value={leg.type} 
                          onChange={(e) => updateLeg(leg.id, { type: e.target.value as "call" | "put" })}
                          className="w-full p-2 border rounded"
                        >
                          <option value="call">Call</option>
                          <option value="put">Put</option>
                        </select>
                      </div>
                      <div>
                        <Label>Position</Label>
                        <select 
                          value={leg.position} 
                          onChange={(e) => updateLeg(leg.id, { position: e.target.value as "long" | "short" })}
                          className="w-full p-2 border rounded"
                        >
                          <option value="long">Long</option>
                          <option value="short">Short</option>
                        </select>
                      </div>
                      <div>
                        <Label>Strike</Label>
                        <Input type="number" value={leg.strike} onChange={(e) => updateLeg(leg.id, { strike: Number(e.target.value) })} />
                      </div>
                      <div>
                        <Label>Premium</Label>
                        <Input type="number" value={leg.premium} onChange={(e) => updateLeg(leg.id, { premium: Number(e.target.value) })} />
                      </div>
                      <div className="col-span-2">
                        <Label>Quantity</Label>
                        <Input type="number" value={leg.quantity} onChange={(e) => updateLeg(leg.id, { quantity: Number(e.target.value) })} />
                      </div>
                    </div>
                  </div>
                ))}
                <Button variant="secondary" className="w-full gap-2" onClick={addLeg}>
                  <Plus className="h-4 w-4"/>Add Leg
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Presets</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {PRESETS.map((p) => (
                  <Button key={p.name} variant="outline" className="w-full" onClick={() => loadPreset(p)}>
                    {p.name}
                  </Button>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Right: Chart & Stats */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Payoff Chart</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[400px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="S" tickFormatter={(v) => String(round2(v))} />
                      <YAxis tickFormatter={(v) => String(round2(v))} />
                      <Tooltip formatter={(v: any) => round2(Number(v))} />
                      <ReferenceLine y={0} strokeDasharray="4 2" />
                      <Line type="monotone" dataKey="PnL" stroke="#2563eb" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-green-50 p-4 rounded-lg">
                    <div className="text-sm text-gray-600">Max Profit</div>
                    <div className="text-2xl font-bold text-green-600">{round2(stats.max)}</div>
                  </div>
                  <div className="bg-red-50 p-4 rounded-lg">
                    <div className="text-sm text-gray-600">Max Loss</div>
                    <div className="text-2xl font-bold text-red-600">{round2(stats.min)}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
