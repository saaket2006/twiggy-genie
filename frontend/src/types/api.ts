export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType = 'veg' | 'egg' | 'nonveg';

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface User {
  id: string;
  name: string;
  email: string;
  city: string;
  delivery_address: string;
  lat?: number | null;
  lng?: number | null;
  diet: DietType;
  allergens: string[];
  default_budget: number;
  created_at?: string;
  updated_at?: string;
}

export interface AuthResponse {
  token: string;
  access_token?: string;
  token_type?: string;
  user?: User;
}

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  city: string;
  delivery_address: string;
  diet: DietType;
  allergens: string[];
  default_budget: number;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface EvalTokenPayload {
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number;
}

export interface EvalTokenResponse {
  token: string;
}

export interface ProfileUpdatePayload {
  name?: string;
  city?: string;
  delivery_address?: string;
  diet?: DietType;
  allergens?: string[];
  default_budget?: number;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat?: number;
  lng?: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  eta_minutes?: number | null;
  distance_km?: number | null;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[] | null;
  allergen_info_missing?: boolean;
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes?: number | null;
  allowed?: boolean;
  blocked_reason?: string | null;
  blocked_code?: string | null;
}

export interface MenuResponse {
  restaurant?: Restaurant;
  dishes?: Dish[];
  items?: Dish[];
  filtered_out?: Dish[];
  count?: number;
  filtered_out_count?: number;
  user_diet?: DietType;
  user_allergens?: string[];
  total_count?: number;
}

export interface CartItem {
  dish_id: string;
  name?: string;
  dish_name?: string;
  veg_type?: VegType;
  jain_friendly?: boolean;
  spice_level?: number;
  allergens?: string[] | null;
  unit_price?: number;
  price?: number;
  quantity: number;
  line_total: number;
  prep_minutes?: number;
}

export interface CartSummary {
  restaurant?: {
    id: string;
    name: string;
    city?: string;
    cuisine?: string;
    is_open?: boolean;
  } | null;
  restaurant_id?: string | null;
  restaurant_name?: string | null;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_minutes?: number | null;
  budget?: number | null;
  budget_warning?: string | boolean | null;
  requires_budget_escalation?: boolean;
  active_confirmation_id?: string | null;
  item_count?: number;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  restaurant?: {
    id: string;
    name: string;
    city?: string;
  } | null;
  restaurant_id?: string;
  restaurant_name?: string;
  delivery_address?: string;
  items: Array<{
    dish_id: string;
    dish_name?: string;
    name?: string;
    unit_price?: number;
    price?: number;
    quantity: number;
    line_total: number;
  }>;
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_minutes?: number | null;
  budget?: number | null;
  budget_warning?: string | boolean | null;
  requires_budget_escalation: boolean;
  cart_snapshot_hash?: string;
}

export interface OrderItemSnapshot {
  dish_id: string;
  dish_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  note?: string;
  created_at: string;
}

export interface OrderSummary {
  id: string;
  order_id?: string;
  restaurant_id: string;
  restaurant_name?: string;
  status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_minutes?: number | null;
  delivery_address?: string;
  items?: OrderItemSnapshot[];
  history?: OrderStatusEvent[];
  status_history?: OrderStatusEvent[];
  created_at: string;
  updated_at?: string;
}

export interface ToolTraceEntry {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  status: 'running' | 'ok' | 'error';
  summary?: string;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  statusSteps?: string[];
  toolTrace?: ToolTraceEntry[];
  preview?: OrderPreview | null;
  mode?: string;
  error?: string;
  isStreaming?: boolean;
}

export interface SSEEvent {
  event: string;
  data: Record<string, unknown>;
}
