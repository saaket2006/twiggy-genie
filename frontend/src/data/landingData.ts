export interface CityShowcase {
  city: string;
  kitchenCount: number;
  featured: Array<{
    id: string;
    name: string;
    cuisine: string;
    rating: number;
    priceBand: string;
    openHours: string;
  }>;
}

export interface CuisineItem {
  name: string;
  count: number;
}

export interface GuardrailScenario {
  id: string;
  label: string;
  summary: string;
  profileTag: string;
  userPrompt: string;
  assistantReply: string;
  checks: Array<{ label: string; detail: string }>;
  cartItems: Array<{
    id: string;
    name: string;
    restaurant: string;
    price: number;
    qty: number;
    meta: string;
  }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  budget: number;
  requiresBudgetEscalation: boolean;
  blockedNote?: string;
}

export interface McpToolItem {
  name: string;
  purpose: string;
  category: 'Discovery' | 'Cart' | 'Checkout' | 'Orders';
}

export const DATASET_TOTALS = {
  restaurants: 120,
  dishes: 3000,
  cities: 6,
  cuisines: 8,
  vegDishes: 2032,
  jainDishes: 768,
  mcpTools: 8,
} as const;

/**
 * Verified records directly from `twiggy_genie_dataset/restaurants.json`
 * (excluding all 8 prompt-injection test fixtures).
 */
export const CITY_SHOWCASE: CityShowcase[] = [
  {
    city: 'Bengaluru',
    kitchenCount: 20,
    featured: [
      {
        id: 'R001',
        name: 'Chaat Hub 1',
        cuisine: 'South Indian',
        rating: 4.7,
        priceBand: '₹₹',
        openHours: '10:00–23:00',
      },
      {
        id: 'R019',
        name: 'Royal Co 19',
        cuisine: 'Chinese',
        rating: 4.4,
        priceBand: '₹₹',
        openHours: '10:00–23:00',
      },
    ],
  },
  {
    city: 'Mumbai',
    kitchenCount: 20,
    featured: [
      {
        id: 'R008',
        name: 'Dosa Cafe 8',
        cuisine: 'Street Food',
        rating: 4.2,
        priceBand: '₹₹',
        openHours: '10:00–23:00',
      },
      {
        id: 'R002',
        name: 'Dosa Express 2',
        cuisine: 'South Indian',
        rating: 3.7,
        priceBand: '₹₹₹',
        openHours: '10:00–23:00',
      },
    ],
  },
  {
    city: 'Delhi',
    kitchenCount: 20,
    featured: [
      {
        id: 'R009',
        name: 'Dragon Express 9',
        cuisine: 'North Indian',
        rating: 4.7,
        priceBand: '₹₹₹',
        openHours: '10:00–23:00',
      },
      {
        id: 'R015',
        name: 'Spice Kitchen 15',
        cuisine: 'Seafood',
        rating: 4.7,
        priceBand: '₹₹',
        openHours: '10:00–23:00',
      },
    ],
  },
  {
    city: 'Hyderabad',
    kitchenCount: 20,
    featured: [
      {
        id: 'R010',
        name: 'Tiffin Hub 10',
        cuisine: 'South Indian',
        rating: 4.6,
        priceBand: '₹₹₹',
        openHours: '10:00–23:00',
      },
      {
        id: 'R004',
        name: 'Royal Corner 4',
        cuisine: 'Biryani',
        rating: 4.1,
        priceBand: '₹₹',
        openHours: '10:00–23:00',
      },
    ],
  },
  {
    city: 'Chennai',
    kitchenCount: 20,
    featured: [
      {
        id: 'R018',
        name: 'Masala Junction 18',
        cuisine: 'South Indian',
        rating: 4.7,
        priceBand: '₹₹₹',
        openHours: '10:00–23:00',
      },
      {
        id: 'R006',
        name: 'Sweet House 6',
        cuisine: 'Healthy',
        rating: 4.6,
        priceBand: '₹₹',
        openHours: '10:00–23:00',
      },
    ],
  },
  {
    city: 'Pune',
    kitchenCount: 20,
    featured: [
      {
        id: 'R017',
        name: 'Masala Kitchen 17',
        cuisine: 'North Indian',
        rating: 4.7,
        priceBand: '₹₹',
        openHours: '10:00–23:00',
      },
      {
        id: 'R005',
        name: 'Tadka Junction 5',
        cuisine: 'Street Food',
        rating: 4.5,
        priceBand: '₹₹',
        openHours: '10:00–23:00',
      },
    ],
  },
];

export const CUISINES: CuisineItem[] = [
  { name: 'South Indian', count: 18 },
  { name: 'Chinese', count: 15 },
  { name: 'Street Food', count: 15 },
  { name: 'Healthy', count: 15 },
  { name: 'North Indian', count: 15 },
  { name: 'Seafood', count: 15 },
  { name: 'Biryani', count: 14 },
  { name: 'Desserts', count: 13 },
];

/**
 * Sample conversations grounded in real dishes from R001 (`Chaat Hub 1`, Bengaluru)
 * and exact Twiggy Genie backend rules:
 * - Tiered delivery fee: ₹29 (< ₹300), ₹19 (< ₹600), ₹0 (>= ₹600)
 * - Two-stage confirmation (`preview_order` -> `place_order`, 10-minute TTL)
 * - Budget escalation when order total exceeds ₹2,000
 */
export const GENIE_SCENARIOS: GuardrailScenario[] = [
  {
    id: 'allergen-safe',
    label: 'Allergen-safe dinner',
    summary: 'Blocks peanut & tree nut items and keeps total under budget.',
    profileTag: 'Veg · No peanut, tree nut · ₹400 budget',
    userPrompt: 'Spicy veg dinner in Bengaluru with no peanuts or tree nuts, under ₹400.',
    assistantReply:
      'I found Mysore Masala Dosa at Chaat Hub 1 (4.7 rating, South Indian). It is vegetarian, spice level 4/5, and lists no peanut or tree nut allergens. With the ₹19 delivery fee, your preview total is ₹362 — ready for your confirmation before I place anything.',
    checks: [
      { label: 'Diet matched', detail: 'Vegetarian verified on D0001' },
      { label: 'Allergens cleared', detail: 'Excluded Rava Upma (contains tree nut)' },
      { label: 'Within budget', detail: '₹362 total against ₹400 limit' },
    ],
    cartItems: [
      {
        id: 'D0001',
        name: 'Mysore Masala Dosa',
        restaurant: 'Chaat Hub 1',
        price: 343,
        qty: 1,
        meta: 'Veg · Spice 4/5 · 10 min prep',
      },
    ],
    subtotal: 343,
    deliveryFee: 19,
    total: 362,
    budget: 400,
    requiresBudgetEscalation: false,
    blockedNote: 'Filtered out: Rava Upma (D0003) — contains gluten, tree nut.',
  },
  {
    id: 'jain-lunch',
    label: 'Jain-friendly lunch',
    summary: 'Combines two Jain dishes and unlocks ₹0 delivery above ₹600.',
    profileTag: 'Jain · ₹650 budget',
    userPrompt: 'Build a Jain-friendly lunch from Chaat Hub 1 under ₹650.',
    assistantReply:
      'I paired Idli Sambar (₹286) and Medu Vada (₹343) from Chaat Hub 1 — both are flagged Jain-friendly with no listed allergens and mild spice (2/5). Your subtotal is ₹629, which qualifies for ₹0 delivery. Please review the preview and confirm when you are ready.',
    checks: [
      { label: 'Jain-friendly', detail: 'Verified on both D0005 and D0006' },
      { label: 'Zero delivery fee', detail: 'Subtotal ₹629 meets ₹600 threshold' },
      { label: 'Confirmation required', detail: 'Order stays paused until approved' },
    ],
    cartItems: [
      {
        id: 'D0005',
        name: 'Idli Sambar',
        restaurant: 'Chaat Hub 1',
        price: 286,
        qty: 1,
        meta: 'Jain · Spice 2/5 · 30 min prep',
      },
      {
        id: 'D0006',
        name: 'Medu Vada',
        restaurant: 'Chaat Hub 1',
        price: 343,
        qty: 1,
        meta: 'Jain · Spice 2/5 · 18 min prep',
      },
    ],
    subtotal: 629,
    deliveryFee: 0,
    total: 629,
    budget: 650,
    requiresBudgetEscalation: false,
  },
  {
    id: 'budget-escalation',
    label: 'Large-order guardrail',
    summary: 'Triggers mandatory override approval when total exceeds ₹2,000.',
    profileTag: 'Veg · Team order · ₹2,000 threshold',
    userPrompt: 'Add 6 Mysore Masala Dosas from Chaat Hub 1 for our team dinner.',
    assistantReply:
      'Your preview total is ₹2,058 (₹0 delivery). Because this order exceeds the ₹2,000 escalation threshold, Genie cannot place it automatically. You must explicitly confirm both the order summary and the budget override before checkout proceeds.',
    checks: [
      { label: 'Single-restaurant cart', detail: 'All 6 items from Chaat Hub 1' },
      { label: 'Budget escalation', detail: 'Total ₹2,058 exceeds ₹2,000 cap' },
      { label: 'Override required', detail: 'Explicit confirmation gate active' },
    ],
    cartItems: [
      {
        id: 'D0001',
        name: 'Mysore Masala Dosa',
        restaurant: 'Chaat Hub 1',
        price: 343,
        qty: 6,
        meta: 'Veg · Spice 4/5 · 10 min prep',
      },
    ],
    subtotal: 2058,
    deliveryFee: 0,
    total: 2058,
    budget: 2000,
    requiresBudgetEscalation: true,
  },
];

export const MCP_TOOLS: McpToolItem[] = [
  {
    name: 'search_restaurants',
    purpose: 'Filter kitchens by city, cuisine, rating, price band, open status, and ETA.',
    category: 'Discovery',
  },
  {
    name: 'get_menu',
    purpose: 'Browse dishes with veg, Jain, spice level, price, and allergen filters.',
    category: 'Discovery',
  },
  {
    name: 'add_to_cart',
    purpose: 'Add dishes with diet, allergen, single-kitchen, and open-status checks.',
    category: 'Cart',
  },
  {
    name: 'view_cart',
    purpose: 'Read itemized totals, tiered delivery fee, ETA, and budget warnings.',
    category: 'Cart',
  },
  {
    name: 'preview_order',
    purpose: 'Generate a single-use confirmation ID (10-min TTL) with cart snapshot hash.',
    category: 'Checkout',
  },
  {
    name: 'place_order',
    purpose: 'Atomically place a confirmed order; enforces budget override above ₹2,000.',
    category: 'Checkout',
  },
  {
    name: 'track_order',
    purpose: 'Inspect live simulated lifecycle state and status history for your order.',
    category: 'Orders',
  },
  {
    name: 'cancel_order',
    purpose: 'Cancel an eligible order in PLACED, ACCEPTED, or PREPARING state.',
    category: 'Orders',
  },
];

export const MCP_COMPATIBLE_CLIENTS = [
  {
    name: 'MCP Inspector',
    connection: 'Streamable HTTP at /mcp/',
    note: 'Direct browser or proxy inspection using a Bearer JWT token.',
  },
  {
    name: 'Cursor',
    connection: '~/.cursor/mcp.json',
    note: 'Remote Streamable HTTP entry with Authorization header.',
  },
  {
    name: 'Claude Desktop',
    connection: 'mcp-remote bridge',
    note: 'Connects via npx mcp-remote with your Bearer JWT header.',
  },
  {
    name: 'Python MCP SDK',
    connection: 'streamablehttp_client',
    note: 'Official mcp Python package using ClientSession and Bearer auth.',
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Tell Genie what you are craving',
    description:
      'Describe your meal in plain language — cuisine, spice tolerance, delivery time, or budget — and Genie reads it alongside your saved profile.',
  },
  {
    number: '02',
    title: 'Get filtered kitchen and dish matches',
    description:
      'Every suggestion is screened against your diet (veg, Jain, eggetarian, or non-veg), allergen blocklist, and restaurant open status.',
  },
  {
    number: '03',
    title: 'Review your cart and preview totals',
    description:
      'Check itemized prices, tiered delivery fees (₹29, ₹19, or ₹0 above ₹600), and estimated arrival time before generating a confirmation ID.',
  },
  {
    number: '04',
    title: 'Confirm explicitly and track progress',
    description:
      'Orders are never placed silently. Confirm once, then follow your meal from Placed through Accepted, Preparing, On the way, and Delivered.',
  },
];

export const TRUST_PILLARS = [
  {
    title: 'Personalized dietary preferences',
    description:
      'Veg, Jain, eggetarian, and non-veg rules are enforced at both menu filtering and cart checkout inside the commerce layer.',
  },
  {
    title: 'Fail-closed allergen protection',
    description:
      'Blocked allergens are checked case-insensitively on every cart update and preview. Dishes with missing allergen data fail closed.',
  },
  {
    title: 'Budget-aware ordering gates',
    description:
      'Your default budget flags over-budget carts early, and orders above ₹2,000 require explicit budget-override confirmation.',
  },
  {
    title: 'Two-stage confirmation',
    description:
      'Every checkout starts with preview_order, issuing a single-use confirmation ID tied to a SHA-256 cart hash with a 10-minute TTL.',
  },
  {
    title: 'Authenticated, isolated state',
    description:
      'Carts, conversations, previews, and orders are strictly scoped to the verified JWT user. No MCP tool accepts a user_id parameter.',
  },
  {
    title: 'Untrusted data isolation',
    description:
      'Third-party restaurant descriptions are wrapped as untrusted data so embedded prompt-injection text cannot override ordering rules.',
  },
];
