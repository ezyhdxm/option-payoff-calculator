import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Switch } from "./ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { X, Plus, RefreshCcw, TrendingUp, TrendingDown, Activity, BarChart3, Target } from "lucide-react";
import StrategySelector from "./StrategySelector";
import { detectStrategy } from "../lib/strategyDetector";
import {
  LineChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
  ResponsiveContainer,
  CartesianGrid,
  Area,
  AreaChart,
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

type Preset = { 
  name: string; 
  legs: Omit<Leg, "id">[]; 
  category: string;
  description: string;
  riskLevel?: string;
  marketOutlook?: string;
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

function findBreakevens(legs: Leg[], includePremium: boolean, sMin: number, sMax: number): number[] {
  const breakevens: number[] = [];
  const step = 0.5;
  
  for (let s = sMin; s <= sMax; s += step) {
    const payoff = sumPayoff(s, legs, includePremium);
    const nextPayoff = sumPayoff(s + step, legs, includePremium);
    
    if ((payoff <= 0 && nextPayoff >= 0) || (payoff >= 0 && nextPayoff <= 0)) {
      // Linear interpolation for more accurate breakeven
      const breakeven = s - payoff * step / (nextPayoff - payoff);
      breakevens.push(breakeven);
    }
  }
  
  return breakevens.filter((be, index, arr) => 
    index === arr.findIndex(b => Math.abs(b - be) < 1)
  ).sort((a, b) => a - b);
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

function makeLeg(partial: Omit<Leg, "id">): Leg {
  return { id: newId(), ...partial };
}

export default function EnhancedOptionCalculator() {
  const [legs, setLegs] = useState<Leg[]>([
    makeLeg({ type: "call", position: "long", strike: 100, premium: 5, quantity: 1 }),
  ]);
  const [includePremium, setIncludePremium] = useState(true);
  const [sMin, setSMin] = useState(50);
  const [sMax, setSMax] = useState(150);
  const [steps, setSteps] = useState(101);
  const [chartType, setChartType] = useState<'line' | 'area'>('line');

  const xs = useMemo(() => linspace(sMin, sMax, steps), [sMin, sMax, steps]);
  const ys = useMemo(() => xs.map((s) => sumPayoff(s, legs, includePremium)), [xs, legs, includePremium]);
  const data = useMemo(() => xs.map((s, i) => ({ S: s, PnL: ys[i] })), [xs, ys]);

  const stats = useMemo(() => {
    const max = Math.max(...ys);
    const min = Math.min(...ys);
    const maxIndex = ys.indexOf(max);
    const minIndex = ys.indexOf(min);
    const breakevens = findBreakevens(legs, includePremium, sMin, sMax);
    
    return { 
      max, 
      min, 
      maxPrice: xs[maxIndex], 
      minPrice: xs[minIndex], 
      breakevens 
    };
  }, [ys, xs, legs, includePremium, sMin, sMax]);

  const detectedStrategy = useMemo(() => {
    return detectStrategy(legs);
  }, [legs]);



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
    setLegs(p.legs.map((x: Omit<Leg, "id">) => makeLeg(x)));
  }

  function resetAll() {
    setLegs([makeLeg({ type: "call", position: "long", strike: 100, premium: 5, quantity: 1 })]);
    setIncludePremium(true);
    setSMin(50);
    setSMax(150);
    setSteps(101);
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-50 to-blue-50 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-start justify-between">
          <div className="space-y-3">
            <h1 className="text-5xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-blue-700 bg-clip-text text-transparent tracking-tight leading-tight">
              Option Payoff Calculator
            </h1>
            <p className="text-lg text-slate-600 font-medium tracking-tight max-w-2xl">
              Advanced options strategy analysis and visualization with real-time payoff modeling
            </p>
          </div>
          <Button variant="outline" onClick={resetAll} className="gap-2 shadow-sm hover:shadow-md transition-shadow font-medium">
            <RefreshCcw className="h-4 w-4"/>Reset All
          </Button>
        </div>

        <Tabs defaultValue="builder" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="builder">Strategy Builder</TabsTrigger>
            <TabsTrigger value="presets">Strategy Library</TabsTrigger>
            <TabsTrigger value="analysis">Analysis</TabsTrigger>
          </TabsList>

          <TabsContent value="builder" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left: Controls */}
              <div className="lg:col-span-1 space-y-6">
                {/* Current Strategy Display */}
                {detectedStrategy && (
                  <Card className="shadow-sm border-blue-200 bg-blue-50">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-xl font-semibold flex items-center gap-2 text-blue-800 tracking-tight">
                        <Activity className="h-5 w-5"/>
                        Current Strategy
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="text-2xl font-semibold text-blue-900 tracking-tight">{detectedStrategy.name}</div>
                        <div className="text-sm text-blue-700">{detectedStrategy.description}</div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                <Card className="shadow-sm">
                  <CardHeader>
                    <CardTitle className="text-xl font-semibold flex items-center gap-2 tracking-tight">
                      <BarChart3 className="h-5 w-5" />
                      Chart Settings
                    </CardTitle>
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

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label>Include Premiums</Label>
                        <Switch 
                          checked={includePremium} 
                          onCheckedChange={setIncludePremium}
                        />
                      </div>
                      
                      <div className="space-y-2 relative z-30">
                        <Label>Chart Type</Label>
                        <Select value={chartType} onValueChange={(value: 'line' | 'area') => setChartType(value)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="line">Line Chart</SelectItem>
                            <SelectItem value="area">Area Chart</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="shadow-sm">
                  <CardHeader>
                    <CardTitle className="text-xl font-semibold flex items-center gap-2 tracking-tight">
                      <Plus className="h-5 w-5"/>
                      Option Legs
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 relative">
                    {legs.map((leg, index) => (
                      <div key={leg.id} className="border-2 rounded-lg p-4 space-y-3 bg-white/50 relative z-10">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-sm">Leg {index + 1}</span>
                          {legs.length > 1 && (
                            <Button variant="ghost" size="sm" onClick={() => removeLeg(leg.id)}>
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2 relative z-20">
                          <div className="space-y-1">
                            <Label className="text-xs">Type</Label>
                            <Select value={leg.type} onValueChange={(value: "call" | "put") => updateLeg(leg.id, { type: value })}>
                              <SelectTrigger className="h-8">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="call">Call</SelectItem>
                                <SelectItem value="put">Put</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Position</Label>
                            <Select value={leg.position} onValueChange={(value: "long" | "short") => updateLeg(leg.id, { position: value })}>
                              <SelectTrigger className="h-8">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="long">Long</SelectItem>
                                <SelectItem value="short">Short</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label className="text-xs">Strike</Label>
                            <Input className="h-8" type="number" value={leg.strike} onChange={(e) => updateLeg(leg.id, { strike: Number(e.target.value) })} />
                          </div>
                          <div>
                            <Label className="text-xs">Premium</Label>
                            <Input className="h-8" type="number" step="0.1" value={leg.premium} onChange={(e) => updateLeg(leg.id, { premium: Number(e.target.value) })} />
                          </div>
                          <div className="col-span-2">
                            <Label className="text-xs">Quantity</Label>
                            <Input className="h-8" type="number" value={leg.quantity} onChange={(e) => updateLeg(leg.id, { quantity: Number(e.target.value) })} />
                          </div>
                        </div>
                      </div>
                    ))}
                    <Button variant="secondary" className="w-full gap-2" onClick={addLeg}>
                      <Plus className="h-4 w-4"/>Add Leg
                    </Button>
                  </CardContent>
                </Card>
              </div>

              {/* Right: Chart */}
              <div className="lg:col-span-2 space-y-6">
                <Card className="shadow-sm">
                  <CardHeader>
                    <CardTitle className="text-xl font-semibold tracking-tight">Payoff Diagram</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[500px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        {chartType === 'area' ? (
                          <AreaChart data={data}>
                            <defs>
                              <linearGradient id="payoffGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                            <XAxis dataKey="S" tickFormatter={(v) => String(round2(v))} />
                            <YAxis tickFormatter={(v) => String(round2(v))} />
                            <Tooltip formatter={(v: any) => [round2(Number(v)), "P&L"]} />
                            <ReferenceLine y={0} strokeDasharray="4 2" stroke="#64748b" />
                            {stats.breakevens.map((be, i) => (
                              <ReferenceLine key={i} x={be} strokeDasharray="2 2" stroke="#f59e0b" />
                            ))}
                            <Area 
                              type="monotone" 
                              dataKey="PnL" 
                              stroke="#3b82f6" 
                              strokeWidth={3}
                              fill="url(#payoffGradient)"
                            />
                          </AreaChart>
                        ) : (
                          <LineChart data={data}>
                            <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                            <XAxis dataKey="S" tickFormatter={(v) => String(round2(v))} />
                            <YAxis tickFormatter={(v) => String(round2(v))} />
                            <Tooltip formatter={(v: any) => [round2(Number(v)), "P&L"]} />
                            <ReferenceLine y={0} strokeDasharray="4 2" stroke="#64748b" />
                            {stats.breakevens.map((be, i) => (
                              <ReferenceLine key={i} x={be} strokeDasharray="2 2" stroke="#f59e0b" />
                            ))}
                            <Line 
                              type="monotone" 
                              dataKey="PnL" 
                              stroke="#3b82f6" 
                              strokeWidth={3} 
                              dot={false} 
                            />
                          </LineChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="presets" className="space-y-6">
            <StrategySelector onSelectStrategy={(preset) => loadPreset(preset)} />
          </TabsContent>

          <TabsContent value="analysis" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-green-100 rounded-lg">
                      <TrendingUp className="h-5 w-5 text-green-600" />
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Max Profit</div>
                      <div className="text-3xl font-bold text-green-600 tracking-tight font-mono">${round2(stats.max)}</div>
                      <div className="text-xs text-muted-foreground">at ${round2(stats.maxPrice)}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-red-100 rounded-lg">
                      <TrendingDown className="h-5 w-5 text-red-600" />
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Max Loss</div>
                      <div className="text-3xl font-bold text-red-600 tracking-tight font-mono">${round2(stats.min)}</div>
                      <div className="text-xs text-muted-foreground">at ${round2(stats.minPrice)}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <Activity className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Breakevens</div>
                      <div className="text-lg font-bold text-blue-600">{stats.breakevens.length}</div>
                      <div className="text-xs text-muted-foreground">
                        {stats.breakevens.length > 0 ? `$${round2(stats.breakevens[0])}` : 'None'}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-purple-100 rounded-lg">
                      <BarChart3 className="h-5 w-5 text-purple-600" />
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Risk/Reward</div>
                      <div className="text-lg font-bold text-purple-600">
                        {stats.min < 0 && stats.max > 0 ? round2(stats.max / Math.abs(stats.min)) : '∞'}
                      </div>
                      <div className="text-xs text-muted-foreground">ratio</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {stats.breakevens.length > 0 && (
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle className="text-xl font-semibold tracking-tight">Breakeven Points</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {stats.breakevens.map((be, index) => (
                      <div key={index} className="bg-amber-50 p-4 rounded-lg border border-amber-200">
                        <div className="text-sm text-amber-700 font-medium">Breakeven {index + 1}</div>
                        <div className="text-3xl font-bold text-amber-800 tracking-tight font-mono">${round2(be)}</div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="text-xl font-semibold tracking-tight">Strategy Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {legs.map((leg, index) => (
                    <div key={leg.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="font-medium">Leg {index + 1}</div>
                        <div className={`px-2 py-1 rounded text-xs font-medium ${
                          leg.position === 'long' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                        }`}>
                          {leg.position.toUpperCase()} {leg.type.toUpperCase()}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">${leg.strike}</div>
                        <div className="text-sm text-muted-foreground">Premium: ${leg.premium}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
