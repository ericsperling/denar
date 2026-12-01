// Icons für Kategorien. In der Datenbank steht nur der kurze Name (z. B. 'cart'),
// hier wird er dem passenden Lucide-Icon zugeordnet.
import {
  Beer, Briefcase, CircleHelp, Coffee, Dumbbell, Ellipsis, Fuel, Gamepad2, Gift, GraduationCap,
  HandCoins, HeartPulse, House, Plane, Repeat, Shirt, ShoppingBag, ShoppingCart,
  Smartphone, Sparkles, Train, UtensilsCrossed, type LucideIcon,
} from 'lucide-react'

export const categoryIcons: Record<string, LucideIcon> = {
  cart: ShoppingCart,
  food: UtensilsCrossed,
  coffee: Coffee,
  train: Train,
  fuel: Fuel,
  bag: ShoppingBag,
  shirt: Shirt,
  house: House,
  repeat: Repeat,
  phone: Smartphone,
  health: HeartPulse,
  sport: Dumbbell,
  game: Gamepad2,
  beer: Beer,
  plane: Plane,
  gift: Gift,
  education: GraduationCap,
  more: Ellipsis,
  salary: Briefcase,
  handcoins: HandCoins,
  sparkles: Sparkles,
  question: CircleHelp,
}

export function iconFor(name: string | undefined): LucideIcon {
  return (name && categoryIcons[name]) || Ellipsis
}
