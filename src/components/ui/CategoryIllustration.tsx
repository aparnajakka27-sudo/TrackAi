import {
  BookOpen,
  Briefcase,
  CreditCard,
  Dumbbell,
  FileText,
  Glasses,
  KeyRound,
  Laptop,
  Package,
  Shirt,
  Watch,
} from 'lucide-react';

export function CategoryIllustration({
  category,
  variant = 'card',
}: {
  category: string;
  variant?: 'card' | 'thumb';
}) {
  const Icon = getCategoryIcon(category);
  const tint = getCategoryTint(category);

  if (variant === 'thumb') {
    return (
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
        style={{
          backgroundColor: `color-mix(in srgb, ${tint} 11%, var(--surface))`,
          borderColor: `color-mix(in srgb, ${tint} 22%, var(--border))`,
          color: tint,
        }}
      >
        <Icon className="h-5 w-5" />
      </div>
    );
  }

  return (
    <div
      className="relative flex h-44 w-full items-center justify-center overflow-hidden border-b"
      style={{
        borderColor: 'var(--border)',
        background: `radial-gradient(circle at 50% 45%, color-mix(in srgb, ${tint} 15%, var(--surface)) 0%, var(--surface-muted) 100%)`,
      }}
    >
      <div
        className="flex h-16 w-16 items-center justify-center rounded-2xl border shadow-sm"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: `color-mix(in srgb, ${tint} 28%, var(--border))`,
          color: tint,
        }}
      >
        <Icon className="h-8 w-8" />
      </div>
      <span
        className="absolute bottom-2.5 right-3 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase"
        style={{
          backgroundColor: 'var(--surface)',
          color: 'var(--muted)',
          border: '1px solid var(--border)',
        }}
      >
        {category}
      </span>
    </div>
  );
}

function getCategoryIcon(category: string) {
  switch (category) {
    case 'Electronics':
      return Laptop;
    case 'Wallets & Cards':
      return CreditCard;
    case 'Keys & Access Badges':
      return KeyRound;
    case 'Bags & Luggage':
      return Briefcase;
    case 'Jewelry & Watches':
      return Watch;
    case 'Eyewear':
      return Glasses;
    case 'Documents & IDs':
      return FileText;
    case 'Clothing & Accessories':
      return Shirt;
    case 'Books & Stationery':
      return BookOpen;
    case 'Sports & Personal Gear':
      return Dumbbell;
    default:
      return Package;
  }
}

function getCategoryTint(category: string): string {
  switch (category) {
    case 'Electronics':
      return 'var(--primary)';
    case 'Wallets & Cards':
    case 'Documents & IDs':
      return 'var(--accent)';
    case 'Keys & Access Badges':
    case 'Jewelry & Watches':
      return 'var(--warning)';
    case 'Bags & Luggage':
    case 'Sports & Personal Gear':
      return 'var(--success)';
    default:
      return 'var(--secondary)';
  }
}
