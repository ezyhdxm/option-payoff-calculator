import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { TrendingUp, TrendingDown, Activity, BarChart3, Zap, Clock } from "lucide-react";

type StrategyCategory = "basic" | "spreads" | "straddles" | "condors" | "butterflies" | "calendars";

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
  category: StrategyCategory;
  description: string;
  riskLevel: "Low" | "Medium" | "High";
  marketOutlook: "Bullish" | "Bearish" | "Neutral" | "High Volatility" | "Low Volatility";
};

const categoryIcons = {
  basic: Activity,
  spreads: TrendingUp,
  straddles: BarChart3,
  condors: TrendingDown,
  butterflies: Zap,
  calendars: Clock,
};

const categoryDescriptions = {
  basic: "Simple single-option positions",
  spreads: "Two-leg strategies with limited risk",
  straddles: "Volatility-based strategies",
  condors: "Range-bound strategies",
  butterflies: "Neutral income strategies",
  calendars: "Time decay strategies",
};

const presets: Preset[] = [
  // Basic Strategies
  { 
    name: "Long Call", 
    category: "basic",
    description: "Bullish strategy with unlimited upside potential",
    riskLevel: "Medium",
    marketOutlook: "Bullish",
    legs: [{ type: "call", position: "long", strike: 100, premium: 5, quantity: 1 }] 
  },
  { 
    name: "Long Put", 
    category: "basic",
    description: "Bearish strategy with high profit potential",
    riskLevel: "Medium",
    marketOutlook: "Bearish",
    legs: [{ type: "put", position: "long", strike: 100, premium: 5, quantity: 1 }] 
  },
  { 
    name: "Short Call", 
    category: "basic",
    description: "Bearish strategy with limited profit potential",
    riskLevel: "High",
    marketOutlook: "Bearish",
    legs: [{ type: "call", position: "short", strike: 110, premium: 3, quantity: 1 }] 
  },
  { 
    name: "Short Put", 
    category: "basic",
    description: "Bullish strategy with limited profit potential",
    riskLevel: "High",
    marketOutlook: "Bullish",
    legs: [{ type: "put", position: "short", strike: 90, premium: 3, quantity: 1 }] 
  },

  // Spreads
  {
    name: "Bull Call Spread",
    category: "spreads",
    description: "Limited risk, limited reward bullish strategy",
    riskLevel: "Low",
    marketOutlook: "Bullish",
    legs: [
      { type: "call", position: "long", strike: 100, premium: 7, quantity: 1 },
      { type: "call", position: "short", strike: 110, premium: 3, quantity: 1 },
    ],
  },
  {
    name: "Bear Call Spread",
    category: "spreads", 
    description: "Limited risk, limited reward bearish strategy",
    riskLevel: "Low",
    marketOutlook: "Bearish",
    legs: [
      { type: "call", position: "short", strike: 100, premium: 7, quantity: 1 },
      { type: "call", position: "long", strike: 110, premium: 3, quantity: 1 },
    ],
  },
  {
    name: "Bull Put Spread",
    category: "spreads",
    description: "Limited risk, limited reward bullish strategy using puts",
    riskLevel: "Low",
    marketOutlook: "Bullish",
    legs: [
      { type: "put", position: "short", strike: 100, premium: 6, quantity: 1 },
      { type: "put", position: "long", strike: 90, premium: 2, quantity: 1 },
    ],
  },
  {
    name: "Bear Put Spread",
    category: "spreads",
    description: "Limited risk, limited reward bearish strategy using puts",
    riskLevel: "Low",
    marketOutlook: "Bearish",
    legs: [
      { type: "put", position: "long", strike: 100, premium: 6, quantity: 1 },
      { type: "put", position: "short", strike: 90, premium: 2, quantity: 1 },
    ],
  },

  // Straddles and Strangles
  {
    name: "Long Straddle",
    category: "straddles",
    description: "High volatility strategy, profits from large price moves",
    riskLevel: "Medium",
    marketOutlook: "High Volatility",
    legs: [
      { type: "call", position: "long", strike: 100, premium: 6, quantity: 1 },
      { type: "put", position: "long", strike: 100, premium: 6, quantity: 1 },
    ],
  },
  {
    name: "Short Straddle",
    category: "straddles",
    description: "Low volatility strategy, profits from sideways movement",
    riskLevel: "High",
    marketOutlook: "Low Volatility",
    legs: [
      { type: "call", position: "short", strike: 100, premium: 6, quantity: 1 },
      { type: "put", position: "short", strike: 100, premium: 6, quantity: 1 },
    ],
  },
  {
    name: "Long Strangle",
    category: "straddles",
    description: "High volatility strategy with different strikes",
    riskLevel: "Medium",
    marketOutlook: "High Volatility",
    legs: [
      { type: "call", position: "long", strike: 110, premium: 3, quantity: 1 },
      { type: "put", position: "long", strike: 90, premium: 3, quantity: 1 },
    ],
  },

  // Iron Condors
  {
    name: "Iron Condor",
    category: "condors",
    description: "Range-bound strategy with limited risk and reward",
    riskLevel: "Low",
    marketOutlook: "Neutral",
    legs: [
      { type: "put", position: "long", strike: 80, premium: 1, quantity: 1 },
      { type: "put", position: "short", strike: 90, premium: 3, quantity: 1 },
      { type: "call", position: "short", strike: 110, premium: 3, quantity: 1 },
      { type: "call", position: "long", strike: 120, premium: 1, quantity: 1 },
    ],
  },
  {
    name: "Iron Butterfly",
    category: "condors",
    description: "Neutral strategy with maximum profit at center strike",
    riskLevel: "Medium",
    marketOutlook: "Neutral",
    legs: [
      { type: "put", position: "long", strike: 90, premium: 2, quantity: 1 },
      { type: "put", position: "short", strike: 100, premium: 6, quantity: 1 },
      { type: "call", position: "short", strike: 100, premium: 6, quantity: 1 },
      { type: "call", position: "long", strike: 110, premium: 2, quantity: 1 },
    ],
  },

  // Butterflies
  {
    name: "Call Butterfly",
    category: "butterflies",
    description: "Limited risk, limited reward neutral strategy",
    riskLevel: "Low",
    marketOutlook: "Neutral",
    legs: [
      { type: "call", position: "long", strike: 90, premium: 8, quantity: 1 },
      { type: "call", position: "short", strike: 100, premium: 5, quantity: 2 },
      { type: "call", position: "long", strike: 110, premium: 2, quantity: 1 },
    ],
  },

  // Calendar Spreads
  {
    name: "Call Calendar Spread",
    category: "calendars",
    description: "Time decay strategy (simulated with different premiums)",
    riskLevel: "Medium",
    marketOutlook: "Neutral",
    legs: [
      { type: "call", position: "short", strike: 100, premium: 3, quantity: 1 },
      { type: "call", position: "long", strike: 100, premium: 5, quantity: 1 },
    ],
  },
];

interface StrategySelectorProps {
  onSelectStrategy: (preset: Preset) => void;
}

export default function StrategySelector({ onSelectStrategy }: StrategySelectorProps) {
  const [selectedCategory, setSelectedCategory] = useState<StrategyCategory>('basic');

  const filteredPresets = presets.filter(p => p.category === selectedCategory);

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case "Low": return "bg-green-100 text-green-800 border-green-200";
      case "Medium": return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "High": return "bg-red-100 text-red-800 border-red-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getOutlookColor = (outlook: string) => {
    switch (outlook) {
      case "Bullish": return "bg-green-100 text-green-700";
      case "Bearish": return "bg-red-100 text-red-700";
      case "Neutral": return "bg-blue-100 text-blue-700";
      case "High Volatility": return "bg-purple-100 text-purple-700";
      case "Low Volatility": return "bg-orange-100 text-orange-700";
      default: return "bg-gray-100 text-gray-700";
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Selection */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold">Select Strategy Category</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {Object.entries(categoryIcons).map(([category, IconComponent]) => (
            <Button
              key={category}
              variant={selectedCategory === category ? "default" : "outline"}
              onClick={() => setSelectedCategory(category as StrategyCategory)}
              className="flex flex-col h-auto p-4 space-y-2"
            >
              <IconComponent className="h-6 w-6" />
              <span className="text-sm font-medium capitalize">{category}</span>
              <span className="text-xs text-muted-foreground text-center">
                {categoryDescriptions[category as StrategyCategory]}
              </span>
            </Button>
          ))}
        </div>
      </div>

      {/* Strategy Cards */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold capitalize">
          {selectedCategory} Strategies ({filteredPresets.length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPresets.map((preset) => (
            <Card key={preset.name} className="cursor-pointer hover:shadow-lg transition-all duration-200 border-2 hover:border-blue-200">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <CardTitle className="text-lg">{preset.name}</CardTitle>
                  <div className="flex gap-1">
                    <Badge 
                      variant="outline" 
                      className={`text-xs ${getRiskColor(preset.riskLevel)}`}
                    >
                      {preset.riskLevel} Risk
                    </Badge>
                  </div>
                </div>
                <p className="text-sm text-gray-600 mt-2">{preset.description}</p>
              </CardHeader>
              <CardContent className="pt-0 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Badge className={`text-xs ${getOutlookColor(preset.marketOutlook)}`}>
                    {preset.marketOutlook}
                  </Badge>
                  <Badge variant="secondary" className="text-xs">
                    {preset.legs.length} Leg{preset.legs.length > 1 ? 's' : ''}
                  </Badge>
                </div>
                
                <div className="space-y-1">
                  <div className="text-xs font-medium text-gray-700">Legs:</div>
                  {preset.legs.map((leg, index) => (
                    <div key={index} className="text-xs text-gray-600 bg-gray-50 rounded px-2 py-1">
                      {leg.position.toUpperCase()} {leg.type.toUpperCase()} @ ${leg.strike} (${leg.premium})
                    </div>
                  ))}
                </div>
                
                <Button 
                  onClick={() => onSelectStrategy(preset)}
                  className="w-full mt-3"
                  size="sm"
                >
                  Load Strategy
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
