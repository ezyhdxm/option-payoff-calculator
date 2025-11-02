type Leg = {
  id: string;
  type: "call" | "put";
  position: "long" | "short";
  strike: number;
  premium: number;
  quantity: number;
};

interface StrategyPattern {
  name: string;
  description: string;
  matcher: (legs: Leg[]) => boolean;
}

// Normalize legs for pattern matching
function normalizeLegs(legs: Leg[]) {
  return legs
    .map(leg => ({
      type: leg.type,
      position: leg.position,
      quantity: leg.quantity,
      strike: leg.strike
    }))
    .sort((a, b) => a.strike - b.strike);
}

// Strategy patterns for detection
const strategyPatterns: StrategyPattern[] = [
  {
    name: "Long Call",
    description: "Single long call position",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      return normalized.length === 1 && 
             normalized[0].type === "call" && 
             normalized[0].position === "long" &&
             normalized[0].quantity === 1;
    }
  },
  {
    name: "Long Put", 
    description: "Single long put position",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      return normalized.length === 1 && 
             normalized[0].type === "put" && 
             normalized[0].position === "long" &&
             normalized[0].quantity === 1;
    }
  },
  {
    name: "Short Call",
    description: "Single short call position", 
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      return normalized.length === 1 && 
             normalized[0].type === "call" && 
             normalized[0].position === "short" &&
             normalized[0].quantity === 1;
    }
  },
  {
    name: "Short Put",
    description: "Single short put position",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      return normalized.length === 1 && 
             normalized[0].type === "put" && 
             normalized[0].position === "short" &&
             normalized[0].quantity === 1;
    }
  },
  {
    name: "Long Straddle",
    description: "Long call and long put at same strike",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 2) return false;
      
      const call = normalized.find(l => l.type === "call");
      const put = normalized.find(l => l.type === "put");
      
      return call && put && 
             call.position === "long" && put.position === "long" &&
             call.strike === put.strike &&
             call.quantity === 1 && put.quantity === 1;
    }
  },
  {
    name: "Short Straddle", 
    description: "Short call and short put at same strike",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 2) return false;
      
      const call = normalized.find(l => l.type === "call");
      const put = normalized.find(l => l.type === "put");
      
      return call && put && 
             call.position === "short" && put.position === "short" &&
             call.strike === put.strike &&
             call.quantity === 1 && put.quantity === 1;
    }
  },
  {
    name: "Long Strangle",
    description: "Long call and long put at different strikes",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 2) return false;
      
      const call = normalized.find(l => l.type === "call");
      const put = normalized.find(l => l.type === "put");
      
      return call && put && 
             call.position === "long" && put.position === "long" &&
             call.strike !== put.strike &&
             call.quantity === 1 && put.quantity === 1;
    }
  },
  {
    name: "Bull Call Spread",
    description: "Long lower strike call, short higher strike call",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 2) return false;
      
      const calls = normalized.filter(l => l.type === "call");
      if (calls.length !== 2) return false;
      
      const longCall = calls.find(l => l.position === "long");
      const shortCall = calls.find(l => l.position === "short");
      
      return longCall && shortCall &&
             longCall.strike < shortCall.strike &&
             longCall.quantity === 1 && shortCall.quantity === 1;
    }
  },
  {
    name: "Bear Call Spread", 
    description: "Short lower strike call, long higher strike call",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 2) return false;
      
      const calls = normalized.filter(l => l.type === "call");
      if (calls.length !== 2) return false;
      
      const longCall = calls.find(l => l.position === "long");
      const shortCall = calls.find(l => l.position === "short");
      
      return longCall && shortCall &&
             shortCall.strike < longCall.strike &&
             longCall.quantity === 1 && shortCall.quantity === 1;
    }
  },
  {
    name: "Bull Put Spread",
    description: "Short higher strike put, long lower strike put",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 2) return false;
      
      const puts = normalized.filter(l => l.type === "put");
      if (puts.length !== 2) return false;
      
      const longPut = puts.find(l => l.position === "long");
      const shortPut = puts.find(l => l.position === "short");
      
      return longPut && shortPut &&
             longPut.strike < shortPut.strike &&
             longPut.quantity === 1 && shortPut.quantity === 1;
    }
  },
  {
    name: "Bear Put Spread",
    description: "Long higher strike put, short lower strike put", 
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 2) return false;
      
      const puts = normalized.filter(l => l.type === "put");
      if (puts.length !== 2) return false;
      
      const longPut = puts.find(l => l.position === "long");
      const shortPut = puts.find(l => l.position === "short");
      
      return longPut && shortPut &&
             longPut.strike > shortPut.strike &&
             longPut.quantity === 1 && shortPut.quantity === 1;
    }
  },
  {
    name: "Iron Condor",
    description: "Four-leg strategy with put spread and call spread",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 4) return false;
      
      const puts = normalized.filter(l => l.type === "put");
      const calls = normalized.filter(l => l.type === "call");
      
      if (puts.length !== 2 || calls.length !== 2) return false;
      
      // Check if we have the right positions
      const longPut = puts.find(l => l.position === "long");
      const shortPut = puts.find(l => l.position === "short"); 
      const shortCall = calls.find(l => l.position === "short");
      const longCall = calls.find(l => l.position === "long");
      
      if (!longPut || !shortPut || !shortCall || !longCall) return false;
      
      // Check strikes are in order: long put < short put < short call < long call
      return longPut.strike < shortPut.strike && 
             shortPut.strike < shortCall.strike && 
             shortCall.strike < longCall.strike &&
             longPut.quantity === 1 && shortPut.quantity === 1 &&
             shortCall.quantity === 1 && longCall.quantity === 1;
    }
  },
  {
    name: "Iron Butterfly",
    description: "Four-leg strategy with same middle strikes",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 4) return false;
      
      const puts = normalized.filter(l => l.type === "put");
      const calls = normalized.filter(l => l.type === "call");
      
      if (puts.length !== 2 || calls.length !== 2) return false;
      
      const longPut = puts.find(l => l.position === "long");
      const shortPut = puts.find(l => l.position === "short");
      const shortCall = calls.find(l => l.position === "short");
      const longCall = calls.find(l => l.position === "long");
      
      if (!longPut || !shortPut || !shortCall || !longCall) return false;
      
      // Check that middle strikes are the same
      return shortPut.strike === shortCall.strike &&
             longPut.strike < shortPut.strike &&
             shortCall.strike < longCall.strike &&
             longPut.quantity === 1 && shortPut.quantity === 1 &&
             shortCall.quantity === 1 && longCall.quantity === 1;
    }
  },
  {
    name: "Call Butterfly",
    description: "Three-strike call strategy",
    matcher: (legs) => {
      const normalized = normalizeLegs(legs);
      if (normalized.length !== 3) return false;
      
      const calls = normalized.filter(l => l.type === "call");
      if (calls.length !== 3) return false;
      
      // Should have 1 long lower, 2 short middle, 1 long higher
      const longCalls = calls.filter(l => l.position === "long");
      const shortCalls = calls.filter(l => l.position === "short");
      
      if (longCalls.length !== 2 || shortCalls.length !== 1) return false;
      
      const shortCall = shortCalls[0];
      return longCalls.every(l => l.quantity === 1) && 
             shortCall.quantity === 2 &&
             longCalls[0].strike < shortCall.strike && 
             shortCall.strike < longCalls[1].strike;
    }
  }
];

export function detectStrategy(legs: Leg[]): { name: string; description: string } | null {
  if (!legs || legs.length === 0) {
    return null;
  }
  
  for (const pattern of strategyPatterns) {
    if (pattern.matcher(legs)) {
      return {
        name: pattern.name,
        description: pattern.description
      };
    }
  }
  
  // If no pattern matches, return custom strategy
  return {
    name: "Custom Strategy",
    description: `Custom ${legs.length}-leg options strategy`
  };
}
