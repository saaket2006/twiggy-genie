import type { DietType, OrderStatus } from '../types/api';

export const CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Chennai',
  'Pune',
] as const;

export const DIET_OPTIONS: Array<{
  value: DietType;
  label: string;
  description: string;
}> = [
  { value: 'veg', label: 'Vegetarian', description: 'Strictly plant & dairy' },
  { value: 'jain', label: 'Jain', description: 'No onion, garlic, or root veg' },
  { value: 'eggetarian', label: 'Eggetarian', description: 'Vegetarian plus egg dishes' },
  { value: 'nonveg', label: 'Non-Veg', description: 'All cuisines and proteins' },
];

export const COMMON_ALLERGENS = [
  'dairy',
  'gluten',
  'peanut',
  'tree_nut',
  'soy',
  'egg',
  'shellfish',
] as const;

export const ALLERGEN_LABELS: Record<string, string> = {
  dairy: 'Dairy',
  gluten: 'Gluten',
  peanut: 'Peanut',
  tree_nut: 'Tree Nut',
  soy: 'Soy',
  egg: 'Egg',
  shellfish: 'Shellfish',
};

export const ORDER_STEPS: Array<{ status: OrderStatus; label: string; hint: string }> = [
  { status: 'PLACED', label: 'Placed', hint: 'Order received' },
  { status: 'ACCEPTED', label: 'Accepted', hint: 'Kitchen confirmed' },
  { status: 'PREPARING', label: 'Preparing', hint: 'Cooking fresh' },
  { status: 'OUT_FOR_DELIVERY', label: 'On the way', hint: 'Partner nearby' },
  { status: 'DELIVERED', label: 'Delivered', hint: 'Enjoy your meal' },
];

export const QUICK_GENIE_PROMPTS = [
  'Spicy veg under ₹300 in 30 min',
  'Light Jain lunch',
  'High-protein dinner under ₹500',
  'Show my cart',
  'Track my last order',
] as const;

export const CUISINE_SUGGESTIONS = [
  'South Indian',
  'North Indian',
  'Biryani',
  'Street Food',
  'Coastal',
  'Mughlai',
  'Indo-Chinese',
  'Desserts',
] as const;

export const BUDGET_ESCALATION_THRESHOLD = 2000;
